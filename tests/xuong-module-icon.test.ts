import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { XuongModuleIcon } from "@/components/xuong/XuongModuleIcon";

const renderIcon = (
  moduleKey: string,
  options?: { readonly size?: "sm" | "md" | "lg"; readonly disabled?: boolean }
): string => renderToStaticMarkup(createElement(XuongModuleIcon, { moduleKey, ...options }));

const extractGlyphContent = (markup: string): string => {
  const afterShell = markup.split('stroke-width="1.2"/>')[1] ?? markup;
  return afterShell.replace(/url\(#[^)]+\)/g, "url(#ID)").replace(/id="[^"]+"/g, 'id="ID"');
};

describe("XuongModuleIcon", () => {
  const keys = ["weekly", "module-bdtt", "module-am", "people", "leave", "access", "audit", "wo", "khmt", "unknown-key"] as const;

  it("render đầy đủ SVG 64x64 cho mọi module key và fallback (đủ Bộ A sáng & Bộ B tối)", () => {
    for (const key of keys) {
      const html = renderIcon(key);
      expect(html).toContain('viewBox="0 0 64 64"');
      expect(html).toContain(`data-module-key="${key}"`);
      expect(html).toContain("v10-mi-light");
      expect(html).toContain("v10-mi-dark");
      expect(html).toContain("<svg");
    }
  });

  it("tạo hình học riêng biệt cho BDTT, AM và Nghỉ phép (không trùng icon)", () => {
    const bdttGlyph = extractGlyphContent(renderIcon("module-bdtt"));
    const amGlyph = extractGlyphContent(renderIcon("module-am"));
    const leaveGlyph = extractGlyphContent(renderIcon("leave"));

    expect(bdttGlyph).not.toBe(amGlyph);
    expect(amGlyph).not.toBe(leaveGlyph);
    expect(bdttGlyph).not.toBe(leaveGlyph);
  });

  it("hỗ trợ kích thước sm/md/lg và trạng thái disabled", () => {
    const smHtml = renderIcon("weekly", { size: "sm" });
    const mdHtml = renderIcon("weekly", { size: "md" });
    const lgHtml = renderIcon("weekly", { size: "lg", disabled: true });

    expect(smHtml).toContain("h-10 w-10");
    expect(mdHtml).toContain("h-14 w-14");
    expect(lgHtml).toContain("h-[62px] w-[62px]");
    expect(lgHtml).toContain("v10-module-icon-disabled");
  });
});
