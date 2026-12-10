"use client";

import { useCallback, useEffect, useState } from "react";
import { getLoginUsername } from "@/lib/accounts";
import { normalizeStoredAppData } from "@/lib/appDataMigration";
import { loadWithCampaignFallback } from "@/lib/campaignFallback";
import {
  createDailySnapshot,
  flushOfflineQueue,
  loadAppData,
  logoutAccount,
  queueCancelTaskUpdate,
  queueProgressUpdate,
  replaceTasks,
  saveAppData,
  scheduleSaveAppData,
  setAccountMustChangePassword,
  setAuthenticatedAccount,
  setTaskCancelled,
  upsertProgress
} from "@/lib/storage";
import type {
  AppData,
  AuthAccount,
  Profile,
  ProgressModifiedField,
  ProgressPercent,
  Task
} from "@/types/domain";

interface ProgressUpdate {
  readonly taskId: string;
  readonly userId: string;
  readonly reportDate: string;
  readonly percent: ProgressPercent;
  readonly note: string;
  readonly photoPath?: string;
  readonly photoPaths?: readonly string[];
  readonly modifiedFields?: readonly ProgressModifiedField[];
  readonly confirmProgressRegression?: boolean;
  readonly trialRunId?: string | null;
  readonly campaignId?: string;
  readonly campaignVersion?: number;
}

interface UseAppDataResult {
  readonly data: AppData | null;
  readonly currentAccount: AuthAccount | null;
  readonly currentProfile: Profile | null;
  readonly login: (
    username: string,
    password: string,
    rememberLogin: boolean
  ) => Promise<AuthAccount>;
  readonly logout: () => void;
  readonly changePassword: (nextPassword: string) => Promise<void>;
  readonly setImportedTasks: (tasks: readonly Task[]) => void;
  readonly cancelTask: (taskId: string, cancelReason: string) => void;
  readonly updateProgress: (update: ProgressUpdate) => void;
  readonly queueProgress: (update: ProgressUpdate) => void;
  readonly queueCancelTask: (
    taskId: string,
    userId: string,
    cancelReason: string,
    trialRunId?: string | null
  ) => void;
  readonly flushQueue: (syncedItemIds?: readonly string[]) => void;
  readonly createSnapshot: (reportDate: string) => void;
  /** background: lần làm mới định kỳ, gửi với ưu tiên mạng thấp. */
  readonly refreshRemoteData: (options?: { readonly background?: boolean }) => Promise<void>;
  readonly selectCampaign: (campaignId: string) => Promise<void>;
}

interface RemoteAppDataResponse {
  readonly ok?: boolean;
  readonly data?: AppData;
  readonly meta?: {
    readonly source?: string;
    readonly taskCount?: number;
    readonly progressCount?: number;
  };
}

interface AuthApiAccount {
  readonly username: string;
  readonly role: AuthAccount["role"];
  readonly mustChangePassword: boolean;
  readonly canLogin: boolean;
}

interface AuthApiResponse {
  readonly ok?: boolean;
  readonly account?: AuthApiAccount;
  readonly error?: string;
}

interface RemoteAppDataResult {
  readonly data: AppData | null;
  readonly unauthorized: boolean;
  readonly unavailable: boolean;
  /** Nội dung JSON gốc, dùng để nhận ra lần làm mới không có gì thay đổi. */
  readonly text?: string;
}

/**
 * Lần dữ liệu máy chủ gần nhất đã đưa vào state. Khi lần làm mới định kỳ trả về
 * đúng nội dung cũ và state vẫn là bản đã dựng từ nội dung đó, bỏ qua việc dựng lại,
 * ghi localStorage và render lại toàn trang.
 */
let lastAppliedRemote: { readonly text: string; readonly data: AppData } | null = null;

/** Bản app-data đã nhận theo từng URL kèm ETag, để gửi If-None-Match và dùng lại khi máy chủ trả 304. */
const remoteEtagCache = new Map<
  string,
  { readonly etag: string; readonly text: string; readonly data: AppData }
>();

/**
 * Dữ liệu đầy đủ đã được máy chủ xác minh trong phiên tab này, giữ trong bộ nhớ
 * để chuyển trang (client-side) hiện ngay thay vì chờ tải lại toàn bộ.
 * Không ghi ra đĩa; tải lại trang (F5) là mất. Xóa khi đăng xuất hoặc máy chủ báo
 * phiên không hợp lệ (data.activeUserId = null).
 */
const MEMORY_FRESH_MS = 20_000;
let memoryAppData: AppData | null = null;
let memoryRemoteAt = 0;

const markRemoteApplied = (data: AppData, text: string | undefined): void => {
  lastAppliedRemote = text === undefined ? null : { text, data };
  memoryRemoteAt = Date.now();
};

/** Dữ liệu chỉ có phiên (scope=session): tasks/progress là bản lưu máy, không dùng để tính. */
const sessionOnlyAppData = new WeakSet<AppData>();

export const isSessionOnlyAppData = (data: AppData | null): boolean =>
  Boolean(data && sessionOnlyAppData.has(data));

interface UseAppDataOptions {
  /** Chỉ cần biết ai đang đăng nhập (trang chủ, đăng nhập): không tải tasks/progress. */
  readonly sessionOnly?: boolean;
}

const shouldUseRemoteData = (localData: AppData, remoteData: AppData): boolean => {
  if (remoteData.activeUserId) return true;
  if (localData.activeUserId && remoteData.activeUserId === localData.activeUserId) {
    return true;
  }
  if (remoteData.tasks.length === 0) return false;
  if (remoteData.tasks.length >= localData.tasks.length) return true;
  return localData.tasks.length <= 50;
};

const mergeRemoteAppData = (localData: AppData, remoteData: AppData): AppData => {
  return normalizeStoredAppData({
    ...remoteData,
    progress: remoteData.progress,
    dailySnapshots: localData.dailySnapshots,
    offlineQueue: localData.offlineQueue,
    activeUserId: remoteData.activeUserId
  });
};

const fetchRemoteAppData = async (
  campaignId?: string | null,
  sessionOnly = false,
  priority: RequestPriority = "auto"
): Promise<RemoteAppDataResult> => {
  try {
    const params = new URLSearchParams();
    if (campaignId) params.set("campaignId", campaignId);
    if (sessionOnly) params.set("scope", "session");
    const query = params.size > 0 ? `?${params.toString()}` : "";
    const url = `/api/app-data${query}`;
    const cached = remoteEtagCache.get(url);
    const response = await fetch(url, {
      cache: "no-store",
      priority,
      headers: cached ? { "if-none-match": cached.etag } : undefined
    });
    if (response.status === 401) {
      remoteEtagCache.clear();
      return { data: null, unauthorized: true, unavailable: false };
    }
    // 304: máy chủ xác nhận dữ liệu không đổi, dùng lại bản đã nhận.
    if (response.status === 304 && cached) {
      return { data: cached.data, unauthorized: false, unavailable: false, text: cached.text };
    }
    if (!response.ok) return { data: null, unauthorized: false, unavailable: true };

    const text = await response.text();
    const payload = JSON.parse(text) as RemoteAppDataResponse;
    const data = payload.ok && payload.data ? payload.data : null;
    const etag = response.headers.get("etag");
    if (data && etag) remoteEtagCache.set(url, { etag, text, data });
    return {
      data,
      unauthorized: false,
      unavailable: false,
      text
    };
  } catch (error) {
    console.warn("[useAppData.fetchRemoteAppData]", error);
    return { data: null, unauthorized: false, unavailable: true };
  }
};

const readAuthError = async (response: Response): Promise<string> => {
  try {
    const payload = (await response.json()) as AuthApiResponse;
    return payload.error || "Khong xac thuc duoc tai khoan.";
  } catch {
    return "Khong xac thuc duoc tai khoan.";
  }
};

const postAuthJson = async <TBody,>(
  url: string,
  body: TBody
): Promise<AuthApiResponse> => {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    throw new Error(await readAuthError(response));
  }

  return (await response.json()) as AuthApiResponse;
};

const withAccountPasswordState = (
  data: AppData,
  accountId: string,
  mustChangePassword: boolean
): AppData => ({
  ...data,
  accounts: data.accounts.map((account) =>
    account.id === accountId ? { ...account, mustChangePassword } : account
  ),
  profiles: data.profiles.map((profile) =>
    profile.id === accountId ? { ...profile, mustChangePassword } : profile
  )
});

export const useAppData = ({ sessionOnly = false }: UseAppDataOptions = {}): UseAppDataResult => {
  const [data, setData] = useState<AppData | null>(() => memoryAppData);
  const currentAccount =
    data?.accounts.find((account) => account.id === data.activeUserId) ?? null;
  const currentProfile =
    data?.profiles.find((profile) => profile.id === data.activeUserId) ?? null;

  useEffect(() => {
    // Giữ bản đầy đủ đã xác minh để trang sau dùng ngay; xóa khi phiên kết thúc.
    if (!data) return;
    if (!data.activeUserId) {
      memoryAppData = null;
      return;
    }
    if (!sessionOnlyAppData.has(data)) {
      memoryAppData = data;
    } else if (memoryAppData && memoryAppData.activeUserId !== data.activeUserId) {
      memoryAppData = null;
    }
  }, [data]);

  useEffect(() => {
    // Vừa tải từ máy chủ trong 20 giây qua: dùng luôn dữ liệu trong bộ nhớ, không gọi lại.
    const memoryAtMount = memoryAppData;
    if (memoryAtMount && Date.now() - memoryRemoteAt < MEMORY_FRESH_MS) return;

    let cancelled = false;
    const timerId = window.setTimeout(() => {
      const localData = loadAppData();
      if (cancelled) return;
      const campaignId = memoryAtMount?.selectedCampaign?.id ?? localData.selectedCampaign?.id;

      void fetchRemoteAppData(campaignId, sessionOnly).then(async (initialResult) => {
        const remoteResult =
          !initialResult.data && campaignId
            ? await fetchRemoteAppData(undefined, sessionOnly)
            : initialResult;
        if (cancelled) return;
        if (remoteResult.unauthorized) {
          memoryAppData = null;
          setData(localData.activeUserId ? logoutAccount(localData) : localData);
          return;
        }
        if (!remoteResult.data) {
          // Cache local chỉ là dữ liệu hỗ trợ offline, không phải bằng chứng đăng nhập.
          // Khi máy chủ không xác minh được cookie, tuyệt đối không dựng phiên từ localStorage.
          memoryAppData = null;
          setData({ ...localData, activeUserId: null });
          return;
        }
        const remoteData = remoteResult.data;
        const remoteText = remoteResult.text;
        setData((current) => {
          const base = current ?? localData;

          if (sessionOnly) {
            // Phiên vẫn của cùng người: giữ bản đầy đủ đang có trong bộ nhớ.
            if (current && current === memoryAtMount && current.activeUserId === remoteData.activeUserId) {
              return current;
            }
            if (!shouldUseRemoteData(base, remoteData)) return base;
            // Không ghi localStorage: bản này không có tasks/progress mới.
            const merged = mergeRemoteAppData(base, remoteData);
            const nextData: AppData = { ...merged, tasks: base.tasks, progress: base.progress };
            sessionOnlyAppData.add(nextData);
            return nextData;
          }

          if (
            current &&
            remoteText !== undefined &&
            lastAppliedRemote?.data === current &&
            lastAppliedRemote.text === remoteText
          ) {
            memoryRemoteAt = Date.now();
            return current;
          }
          if (!shouldUseRemoteData(base, remoteData)) return base;

          const nextData = mergeRemoteAppData(base, remoteData);
          scheduleSaveAppData(nextData);
          markRemoteApplied(nextData, remoteText);
          return nextData;
        });
      });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
    // Chỉ chạy khi gắn trang; sessionOnly cố định theo trang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (
    username: string,
    password: string,
    rememberLogin: boolean
  ): Promise<AuthAccount> => {
    const base = data ?? loadAppData();
    const payload = await postAuthJson("/api/auth/login", {
      username,
      password,
      rememberLogin
    });
    const authAccount = payload.account;
    if (!authAccount) {
      throw new Error("Khong doc duoc thong tin tai khoan sau khi dang nhap.");
    }

    const normalizedUsername = getLoginUsername(authAccount.username);
    const localAccount = base.accounts.find(
      (account) => getLoginUsername(account.username) === normalizedUsername
    );
    if (!localAccount) {
      throw new Error(`Tai khoan ${authAccount.username} chua co trong danh sach noi bo.`);
    }
    if (!localAccount.canLogin || !authAccount.canLogin) {
      throw new Error("Tai khoan tam chua duoc kich hoat.");
    }

    const nextData = setAuthenticatedAccount(
      withAccountPasswordState(base, localAccount.id, authAccount.mustChangePassword),
      localAccount.id,
      rememberLogin
    );
    // Đợt lưu trên máy có thể không hợp lệ (máy mới chỉ có đợt demo): thử lại với đợt mặc định.
    const remoteResult = await loadWithCampaignFallback(base.selectedCampaign?.id, (campaignId) =>
      fetchRemoteAppData(campaignId)
    );
    if (!remoteResult.data) {
      void fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
      throw new Error("Đã xác thực tài khoản nhưng chưa tải được dữ liệu theo quyền. Vui lòng thử lại.");
    }
    const verifiedData = mergeRemoteAppData(nextData, remoteResult.data);
    saveAppData(verifiedData);
    markRemoteApplied(verifiedData, remoteResult.text);
    setData(verifiedData);
    return (
      verifiedData.accounts.find((account) => account.id === localAccount.id) ??
      localAccount
    );
  };

  const logout = (): void => {
    memoryAppData = null;
    lastAppliedRemote = null;
    remoteEtagCache.clear();
    void fetch("/api/auth/logout", { method: "POST" }).catch((error) => {
      console.warn("[useAppData.logout]", error);
    });
    setData((current) => logoutAccount(current ?? loadAppData()));
  };

  const changePassword = async (nextPassword: string): Promise<void> => {
    if (!currentAccount) {
      throw new Error("Bạn cần đăng nhập trước khi đổi mật khẩu.");
    }
    await postAuthJson("/api/auth/change-password", { nextPassword });
    const nextData = setAccountMustChangePassword(
      data ?? loadAppData(),
      currentAccount.id,
      false
    );
    setData(nextData);
  };

  const setImportedTasks = (tasks: readonly Task[]): void => {
    setData((current) => {
      const base = current ?? loadAppData();
      return replaceTasks(base, tasks);
    });
  };

  const cancelTask = (taskId: string, cancelReason: string): void => {
    setData((current) => {
      const base = current ?? loadAppData();
      return setTaskCancelled(base, taskId, true, cancelReason);
    });
  };

  const updateProgress = (update: ProgressUpdate): void => {
    setData((current) => {
      const base = current ?? loadAppData();
      return upsertProgress(base, {
        ...update,
        campaignId: update.campaignId ?? base.selectedCampaign?.id,
        campaignVersion: update.campaignVersion ?? base.selectedCampaign?.version
      });
    });
  };

  const queueProgress = (update: ProgressUpdate): void => {
    setData((current) => {
      const base = current ?? loadAppData();
      return queueProgressUpdate(base, {
        ...update,
        campaignId: update.campaignId ?? base.selectedCampaign?.id,
        campaignVersion: update.campaignVersion ?? base.selectedCampaign?.version
      });
    });
  };

  const queueCancelTask = (
    taskId: string,
    userId: string,
    cancelReason: string,
    trialRunId?: string | null
  ): void => {
    setData((current) => {
      const base = current ?? loadAppData();
      return queueCancelTaskUpdate(base, {
        taskId,
        userId,
        cancelReason,
        trialRunId,
        campaignId: base.selectedCampaign?.id,
        campaignVersion: base.selectedCampaign?.version
      });
    });
  };

  const flushQueue = (syncedItemIds?: readonly string[]): void => {
    setData((current) => flushOfflineQueue(current ?? loadAppData(), syncedItemIds));
  };

  const createSnapshot = (reportDate: string): void => {
    setData((current) => createDailySnapshot(current ?? loadAppData(), reportDate));
  };

  const refreshRemoteData = useCallback(async (
    options?: { readonly background?: boolean }
  ): Promise<void> => {
    const remoteResult = await fetchRemoteAppData(
      data?.selectedCampaign?.id,
      false,
      options?.background ? "low" : "auto"
    );
    if (!remoteResult.data) {
      throw new Error("Không tải lại được dữ liệu mới nhất từ máy chủ.");
    }
    const remoteData = remoteResult.data;
    const remoteText = remoteResult.text;
    setData((current) => {
      if (
        current &&
        remoteText !== undefined &&
        lastAppliedRemote?.data === current &&
        lastAppliedRemote.text === remoteText
      ) {
        memoryRemoteAt = Date.now();
        return current;
      }
      const base = current ?? loadAppData();
      const nextData = mergeRemoteAppData(base, remoteData);
      scheduleSaveAppData(nextData);
      markRemoteApplied(nextData, remoteText);
      return nextData;
    });
  }, [data?.selectedCampaign?.id]);

  const selectCampaign = useCallback(async (campaignId: string): Promise<void> => {
    const remoteResult = await fetchRemoteAppData(campaignId);
    if (!remoteResult.data) {
      throw new Error("Không tải được dữ liệu của đợt BDTT đã chọn.");
    }
    setData((current) => {
      const base = current ?? loadAppData();
      const nextData = mergeRemoteAppData(base, remoteResult.data as AppData);
      scheduleSaveAppData(nextData);
      markRemoteApplied(nextData, remoteResult.text);
      return nextData;
    });
  }, []);

  return {
    data,
    currentAccount,
    currentProfile,
    login,
    logout,
    changePassword,
    setImportedTasks,
    cancelTask,
    updateProgress,
    queueProgress,
    queueCancelTask,
    flushQueue,
    createSnapshot,
    refreshRemoteData,
    selectCampaign
  };
};
