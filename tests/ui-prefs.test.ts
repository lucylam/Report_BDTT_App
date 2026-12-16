import { describe, expect, it } from "vitest";
import {
  DEFAULT_UI_PREFS,
  isUiPrefsRoute,
  parseUiPrefs,
  resolveStartPage
} from "@/lib/uiPrefs";

describe("Cài đặt giao diện (lib/uiPrefs)", () => {
  it("đọc JSON hỏng hoặc rỗng thì dùng mặc định", () => {
    expect(parseUiPrefs(null)).toEqual(DEFAULT_UI_PREFS);
    expect(parseUiPrefs("{khong-phai-json")).toEqual(DEFAULT_UI_PREFS);
    expect(parseUiPrefs("42")).toEqual(DEFAULT_UI_PREFS);
  });

  it("giữ giá trị hợp lệ, bỏ giá trị lạ", () => {
    expect(
      parseUiPrefs(JSON.stringify({ fontScale: "xl", motion: "reduce", sidebar: "collapsed", startPage: "zzz" }))
    ).toEqual({ fontScale: "xl", motion: "reduce", sidebar: "collapsed", startPage: "home" });
  });

  it("chỉ áp cho trang Xưởng, không áp BDTT", () => {
    expect(isUiPrefsRoute("/xuong")).toBe(true);
    expect(isUiPrefsRoute("/xuong/nghi-phep")).toBe(true);
    expect(isUiPrefsRoute("/xuong/bdtt")).toBe(false);
    expect(isUiPrefsRoute("/xuong/bdtt/abc")).toBe(false);
    expect(isUiPrefsRoute("/admin")).toBe(false);
    expect(isUiPrefsRoute("/worker")).toBe(false);
    expect(isUiPrefsRoute("/xuongx")).toBe(false);
  });

  it("trang mở đầu: đổi khi đích là Tổng quan, FI cần có quyền", () => {
    expect(resolveStartPage("/xuong", { startPage: "leave" }, [])).toBe("/xuong/nghi-phep");
    expect(resolveStartPage("/xuong", { startPage: "weekly" }, [])).toBe("/xuong/bao-cao-tuan");
    expect(resolveStartPage("/xuong", { startPage: "fi" }, ["xuong"])).toBe("/xuong");
    expect(resolveStartPage("/xuong", { startPage: "fi" }, ["xuong", "fi"])).toBe("/xuong/fi");
    expect(resolveStartPage("/xuong/khac", { startPage: "leave" }, [])).toBe("/xuong/khac");
  });
});
