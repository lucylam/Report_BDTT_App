import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Bảng có nhiều khóa ngoại tới core_employees (employee_id, created_by, updated_by – docs/13 mục 2)
 * nên PostgREST không tự chọn được quan hệ khi nhúng: phải ghi rõ khóa, vd core_employees!<bảng>_employee_id_fkey(...).
 */
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
  });

describe("nhúng core_employees trong select", () => {
  it("luôn ghi rõ khóa ngoại", () => {
    const bad = ["lib/xuong", "app/api/xuong"].flatMap(files).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .map((line, i) => ({ file, line: i + 1, text: line }))
        .filter((l) => /[\s,"'`]core_employees\(/.test(l.text))
    );
    expect(bad).toEqual([]);
  });
});
