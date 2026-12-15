import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  canUseTestRuntime,
  enterTestAccountSession,
  isTestAccountSession,
  isTestFeatureEnabled,
  isTestModeActive
} from "@/components/xuong/XuongTestBar";
import { TEST_ACCOUNT_KEY, TEST_MODE_KEY } from "@/lib/xuong/testStore";

const createMemoryStorage = (): Storage => {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => Array.from(store.keys())[index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, value);
    }
  };
};

describe("Khóa tài khoản test/test trên production", () => {
  const storage = createMemoryStorage();
  const assign = vi.fn();

  beforeEach(() => {
    storage.clear();
    assign.mockClear();
    vi.stubGlobal("window", {
      localStorage: storage,
      location: { assign },
      fetch: vi.fn()
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("production không bật cờ: khóa localStorage còn sót không mở được Chế độ Test", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_XUONG_TEST_MODE", "");
    storage.setItem(TEST_ACCOUNT_KEY, "1");
    storage.setItem(TEST_MODE_KEY, "1");

    expect(isTestFeatureEnabled()).toBe(false);
    expect(isTestAccountSession()).toBe(false);
    expect(canUseTestRuntime()).toBe(false);
    expect(isTestModeActive()).toBe(false);
  });

  it("production không bật cờ: enterTestAccountSession không làm gì", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_XUONG_TEST_MODE", "");

    enterTestAccountSession();

    expect(storage.getItem(TEST_ACCOUNT_KEY)).toBeNull();
    expect(storage.getItem(TEST_MODE_KEY)).toBeNull();
    expect(assign).not.toHaveBeenCalled();
  });

  it("bật NEXT_PUBLIC_XUONG_TEST_MODE=1: tài khoản test/test vào Chế độ Test như cũ", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_XUONG_TEST_MODE", "1");

    enterTestAccountSession();

    expect(storage.getItem(TEST_ACCOUNT_KEY)).toBe("1");
    expect(isTestAccountSession()).toBe(true);
    expect(isTestModeActive()).toBe(true);
    expect(assign).toHaveBeenCalledWith("/xuong");
  });
});
