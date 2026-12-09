import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProfilesFromAccounts, createSeedAccounts } from "@/lib/accounts";
import { loadAppData, saveAppData, scheduleSaveAppData } from "@/lib/storage";
import type { AppData } from "@/types/domain";

const STORAGE_KEY = "bdtt-progress-demo-v4";

const createStorage = (): Storage => {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, value)
  };
};

const buildData = (marker: string): AppData => {
  const accounts = createSeedAccounts();
  return {
    accounts,
    profiles: createProfilesFromAccounts(accounts),
    tasks: [],
    progress: [],
    dailySnapshots: [{ snapshotDate: marker } as unknown as AppData["dailySnapshots"][number]],
    offlineQueue: [],
    activeUserId: null
  };
};

const storedMarker = (storage: Storage): string | undefined =>
  (JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}") as Partial<AppData>).dailySnapshots?.[0]
    ?.snapshotDate;

let storage: Storage;

beforeEach(() => {
  vi.useFakeTimers();
  storage = createStorage();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: storage, sessionStorage: createStorage() }
  });
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(globalThis, "window");
});

describe("ghi localStorage trễ", () => {
  it("ghi khi tới lượt rảnh", () => {
    scheduleSaveAppData(buildData("remote"));
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    vi.runAllTimers();
    expect(storedMarker(storage)).toBe("remote");
  });

  it("lần ghi ngay huỷ lần ghi trễ cũ, không ghi đè bản mới hơn", () => {
    scheduleSaveAppData(buildData("remote-cu"));
    saveAppData(buildData("nguoi-dung-moi"));
    vi.runAllTimers();
    expect(storedMarker(storage)).toBe("nguoi-dung-moi");
  });

  it("đọc dữ liệu thì ghi xong bản đang chờ trước", () => {
    scheduleSaveAppData(buildData("remote"));
    loadAppData();
    expect(storedMarker(storage)).toBe("remote");
  });
});
