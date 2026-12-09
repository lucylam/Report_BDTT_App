"use client";

import { useCallback, useEffect, useState } from "react";
import { getLoginUsername } from "@/lib/accounts";
import { normalizeStoredAppData } from "@/lib/appDataMigration";
import {
  createDailySnapshot,
  flushOfflineQueue,
  loadAppData,
  logoutAccount,
  queueCancelTaskUpdate,
  queueProgressUpdate,
  replaceTasks,
  saveAppData,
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
  readonly refreshRemoteData: () => Promise<void>;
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

const fetchRemoteAppData = async (campaignId?: string | null): Promise<RemoteAppDataResult> => {
  try {
    const query = campaignId ? `?campaignId=${encodeURIComponent(campaignId)}` : "";
    const response = await fetch(`/api/app-data${query}`, { cache: "no-store" });
    if (response.status === 401) {
      return { data: null, unauthorized: true, unavailable: false };
    }
    if (!response.ok) return { data: null, unauthorized: false, unavailable: true };

    const text = await response.text();
    const payload = JSON.parse(text) as RemoteAppDataResponse;
    return {
      data: payload.ok && payload.data ? payload.data : null,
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

export const useAppData = (): UseAppDataResult => {
  const [data, setData] = useState<AppData | null>(null);
  const currentAccount =
    data?.accounts.find((account) => account.id === data.activeUserId) ?? null;
  const currentProfile =
    data?.profiles.find((profile) => profile.id === data.activeUserId) ?? null;

  useEffect(() => {
    let cancelled = false;
    const timerId = window.setTimeout(() => {
      const localData = loadAppData();
      if (cancelled) return;

      void fetchRemoteAppData(localData.selectedCampaign?.id).then(async (initialResult) => {
        const remoteResult =
          !initialResult.data && localData.selectedCampaign?.id
            ? await fetchRemoteAppData()
            : initialResult;
        if (cancelled) return;
        if (remoteResult.unauthorized) {
          setData(localData.activeUserId ? logoutAccount(localData) : localData);
          return;
        }
        if (!remoteResult.data) {
          // Cache local chỉ là dữ liệu hỗ trợ offline, không phải bằng chứng đăng nhập.
          // Khi máy chủ không xác minh được cookie, tuyệt đối không dựng phiên từ localStorage.
          setData({ ...localData, activeUserId: null });
          return;
        }
        const remoteData = remoteResult.data;
        setData((current) => {
          const base = current ?? localData;
          if (!shouldUseRemoteData(base, remoteData)) return base;

          const nextData = mergeRemoteAppData(base, remoteData);
          saveAppData(nextData);
          lastAppliedRemote =
            remoteResult.text === undefined ? null : { text: remoteResult.text, data: nextData };
          return nextData;
        });
      });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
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
    const remoteResult = await fetchRemoteAppData(base.selectedCampaign?.id);
    if (!remoteResult.data) {
      void fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
      throw new Error("Đã xác thực tài khoản nhưng chưa tải được dữ liệu theo quyền. Vui lòng thử lại.");
    }
    const verifiedData = mergeRemoteAppData(nextData, remoteResult.data);
    saveAppData(verifiedData);
    setData(verifiedData);
    return (
      verifiedData.accounts.find((account) => account.id === localAccount.id) ??
      localAccount
    );
  };

  const logout = (): void => {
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

  const refreshRemoteData = useCallback(async (): Promise<void> => {
    const remoteResult = await fetchRemoteAppData(data?.selectedCampaign?.id);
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
        return current;
      }
      const base = current ?? loadAppData();
      const nextData = mergeRemoteAppData(base, remoteData);
      saveAppData(nextData);
      lastAppliedRemote = remoteText === undefined ? null : { text: remoteText, data: nextData };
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
      saveAppData(nextData);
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
