import { computeScdxAnnual, pctOf, type ScdxAnnualSample, type XuongWeekView } from "@/lib/xuong/weekly/compute";
import type { WeeklyRow } from "@/lib/xuong/weekly/types";
import { daysInMonthOf, weekMonth, type IsoWeek } from "@/lib/xuong/weekly/week";

export const WORKSHOP_HISTORY_UNIT = "xdk";

export interface WorkshopHistory {
  readonly week: IsoWeek;
  readonly cutoff: string | null;
  readonly source: string;
  readonly pm: { planned: number; done: number; weeklyDone: number; note: string } | null;
  readonly sc: { total: number; passed: number; failed: number | null; monitoring: number | null; monitoringIncluded: boolean };
  readonly notOk: readonly WeeklyRow[];
  readonly resolved: readonly WeeklyRow[];
  readonly projects: readonly WeeklyRow[];
  readonly plan: readonly WeeklyRow[];
  readonly annualPm?: readonly { month: string; planned: number; done: number }[];
  readonly annualScdx?: readonly { month: string; total: number; passed: number }[];
  readonly annualBacklog?: number;
  readonly annualResolved?: number;
}

export function withWorkshopHistory(view: XuongWeekView, history: readonly WorkshopHistory[], liveScdx: readonly ScdxAnnualSample[]): XuongWeekView {
  if (!history.length) return view;
  const baseline = history.find(item => item.annualPm && item.annualScdx);
  const historical = history.find(item => item.week === view.week);
  const past = history.filter(item => item.week <= view.week);
  if (!past.length && !baseline) return view;
  const currentPM = historical?.pm;
  const pmByMonth = new Map(view.year.months.map(m => [m.thang, m]));
  for (const row of baseline?.annualPm ?? []) {
    if (row.month < view.month || (row.month === view.month && view.week >= baseline!.week && !view.counted.length && !currentPM)) {
      pmByMonth.set(row.month, { thang: row.month, kh: row.planned, th: row.done, pct: pctOf(row.done, row.planned) });
    }
  }
  if (currentPM) pmByMonth.set(view.month, { thang: view.month, kh: currentPM.planned, th: currentPM.done, pct: pctOf(currentPM.done, currentPM.planned) });
  const pmMonths = [...pmByMonth.values()].sort((a, b) => a.thang.localeCompare(b.thang));
  const kh = pmMonths.reduce((sum, m) => sum + m.kh, 0);
  const th = pmMonths.reduce((sum, m) => sum + m.th, 0);

  // Each historical month is already a Xưởng-wide total. Only periods after the source cutoff are additive.
  const remainingScdx = computeScdxAnnual(view.week, baseline ? liveScdx.filter(item => item.week > baseline.week) : liveScdx);
  const scdxMonths = remainingScdx.months.map(live => {
    const official = baseline?.annualScdx?.find(m => m.month === live.thang);
    const selectedOpenMonth = baseline && live.thang === view.month && view.week < baseline.week;
    const entries = selectedOpenMonth ? past.filter(item => weekMonth(item.week) === live.thang) : [];
    const base = selectedOpenMonth ? (entries.length ? { total: entries.reduce((n, a) => n + a.sc.total, 0), passed: entries.reduce((n, a) => n + a.sc.passed, 0) } : undefined) : official;
    if (!base || live.thang > view.month) return live;
    const total = base.total + (selectedOpenMonth ? 0 : live.total ?? 0);
    const dat = base.passed + (selectedOpenMonth ? 0 : live.dat ?? 0);
    return { thang: live.thang, total, dat, pct: total ? pctOf(dat, total) : null };
  });
  const total = scdxMonths.some(m => m.total != null) ? scdxMonths.reduce((sum, m) => sum + (m.total ?? 0), 0) : null;
  const sumPassed = scdxMonths.some(m => m.dat != null) ? scdxMonths.reduce((sum, m) => sum + (m.dat ?? 0), 0) : null;
  const dat = baseline?.annualResolved != null && view.week >= baseline.week ? baseline.annualResolved + (remainingScdx.dat ?? 0) : sumPassed;

  const pmWeeks = new Map(view.weeksInMonth.map(row => [row.week, row]));
  const scWeeks = new Map(view.scdxTrend.map(row => [row.week, row]));
  for (const item of past) {
    if (weekMonth(item.week) !== view.month) continue;
    if (item.pm) pmWeeks.set(item.week, { week: item.week, done: item.pm.weeklyDone, cum: item.pm.done });
    scWeeks.set(item.week, { week: item.week, total: item.sc.total, dat: item.sc.passed });
  }
  const bddk = currentPM ? { ...view.bddk, kh: currentPM.planned, th: currentPM.done, pct: pctOf(currentPM.done, currentPM.planned),
    notDone: Math.max(0, currentPM.planned - currentPM.done), daysLeft: historical?.cutoff ? daysInMonthOf(historical.cutoff) - Number(historical.cutoff.slice(8, 10)) : null } : view.bddk;
  const scdx = historical ? { total: historical.sc.total, dat: historical.sc.passed, chuaDat: historical.sc.failed ?? 0, theoDoi: historical.sc.monitoring ?? 0,
    pct: historical.sc.total ? pctOf(historical.sc.passed, historical.sc.total) : null, resolvedBacklog: historical.resolved.length } : view.scdx;
  const scoped = (row: WeeklyRow) => ({ unitId: WORKSHOP_HISTORY_UNIT, row });
  return {
    ...view, bddk, scdx,
    year: { months: pmMonths, kh, th, pct: pctOf(th, kh) },
    scdxAnnual: { ...remainingScdx, months: scdxMonths, total, dat, pct: total && dat != null ? pctOf(dat, total) : null },
    weeksInMonth: [...pmWeeks.values()].sort((a,b) => a.week.localeCompare(b.week)),
    scdxTrend: [...scWeeks.values()].sort((a,b) => a.week.localeCompare(b.week)),
    ...(historical ? {
      notOk: historical.notOk.map(scoped),
      nextWeek: historical.plan.map(scoped),
      resolvedWork: historical.resolved.map(row => ({ ...scoped(row), kind: "adhoc" as const })),
      toXuong: historical.projects.map(row => ({ unitId: WORKSHOP_HISTORY_UNIT, kind: "project" as const, title: row.v.title, detail: row.v.status_note, content: row.v.content,
        owner: row.v.owner, milestone: row.v.milestone, pct: row.pct, rowId: row.id })),
      headline: currentPM ? `BDĐK Xưởng tháng ${Number(view.month.slice(-2))} đạt ${bddk.pct.toLocaleString("vi-VN")}%` : "Báo cáo Xưởng lưu từ Excel",
      subline: "Số liệu lịch sử cấp Xưởng",
      attention: [],
    } : {}),
    archive: { through: baseline?.week ?? null, selected: Boolean(historical), hasPm: Boolean(currentPM), pmNote: currentPM?.note,
      monitoringIncluded: Boolean(historical?.sc.monitoringIncluded), scBreakdownKnown: !historical || historical.sc.failed !== null,
      annualBacklog: historical?.annualBacklog ?? null },
  };
}
