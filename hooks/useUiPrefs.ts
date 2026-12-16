"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  DEFAULT_UI_PREFS,
  readUiPrefs,
  UI_PREFS_EVENT,
  UI_PREFS_KEY,
  writeUiPrefs,
  type UiPrefs
} from "@/lib/uiPrefs";

let cachedRaw: string | null | undefined;
let cachedPrefs: UiPrefs = DEFAULT_UI_PREFS;

const getSnapshot = (): UiPrefs => {
  const raw = window.localStorage.getItem(UI_PREFS_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedPrefs = readUiPrefs();
  }
  return cachedPrefs;
};

const subscribe = (onChange: () => void): (() => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(UI_PREFS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(UI_PREFS_EVENT, onChange);
  };
};

/** Đọc/ghi cài đặt giao diện lưu trên máy. */
export const useUiPrefs = (): readonly [UiPrefs, (patch: Partial<UiPrefs>) => void] => {
  const prefs = useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_UI_PREFS);
  const update = useCallback((patch: Partial<UiPrefs>) => {
    writeUiPrefs({ ...readUiPrefs(), ...patch });
  }, []);
  return [prefs, update] as const;
};
