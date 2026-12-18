"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button } from "@/components/ui";
import { V10DonutCard, V10KpiCard, V10RoundedBarChart, V10WorkflowStepper, type V10WorkflowStep } from "@/components/v10/V10Visuals";
import { fetchJson, Toast, useToast } from "@/components/xuong/leave/shared";
import type { Tone } from "@/lib/xuong/weekly/compute";
import { WeeklyReportExport, xuongEmailReport } from "./WeeklyReportExport";
import { exportXuongWeeklyXlsx } from "@/lib/xuong/weekly/export";
import { PR_STATUS_LABELS, type PrReportStatus } from "@/lib/xuong/weekly/types";
import type { WeeklyXuongResponse } from "@/lib/xuong/weekly/view";
import { weekLabel } from "@/lib/xuong/weekly/week";
import { Box, Columns, fmtDate, fmtDateTime, HBars, LineMini, Loading, TableView, ToneBadge, vn, weekShort, WeeklyStatusBadge } from "./parts";
import s from "./weekly.module.css";

const PR_TONE: Readonly<Record<PrReportStatus, "neutral" | "info" | "success">> = {
  nhap: "neutral",
  cho_qd: "info",
  da_gui: "success"
};

/** Tổng quan Xưởng (docs/07 mục 2): tự cộng từ báo cáo đội đã gửi; người tổng hợp không gõ lại số. */
export const WeeklyXuongTab = ({
  week,
  onWeek,
  onOpenTeam
}: {
  readonly week: string | null;
  readonly onWeek: (week: string) => void;
  readonly onOpenTeam: (unitId: string, week: string) => void;
}): React.ReactElement => {
  const [state, setState] = useState<{ status: "loading" } | { status: "error"; error: string } | { status: "ready"; data: WeeklyXuongResponse }>({ status: "loading" });
  const [backlogText, setBacklogText] = useState("");
  const [highlights, setHighlights] = useState("");
  const [qdComment, setQdComment] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const load = useCallback(async () => {
    const r = await fetchJson<WeeklyXuongResponse>(`/api/xuong/bao-cao-tuan/xuong${week ? `?tuan=${week}` : ""}`);
    if (r.ok) {
      setState({ status: "ready", data: r.data });
      setBacklogText(r.data.prReport?.backlogText || r.data.view.backlog.sentence);
      setHighlights(r.data.prReport?.highlights || "");
      setQdComment(r.data.prReport?.qdComment || "");
    } else {
      setState({ status: "error", error: r.error });
    }
  }, [week]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") return <Alert tone="danger">{state.error}</Alert>;
  const d = state.data;
  const v = d.view;
  const pr = d.prReport ?? null;
  const prStatus: PrReportStatus = pr?.status ?? "nhap";
  const m = Number(v.month.slice(5));
  const historical = Boolean(v.archive?.selected);
  const hasPm = !historical || Boolean(v.archive?.hasPm);
  const teamName = (id: string | null): string => id === "xdk" ? "Xưởng Điều khiển" : d.teams.find((t) => t.unitId === id)?.name ?? id ?? "";

  const saveDraft = async (): Promise<void> => {
    setBusy(true);
    const r = await fetchJson<{ ok: true }>("/api/xuong/bao-cao-tuan/xuong", {
      method: "PUT",
      body: JSON.stringify({ tuan: d.week, backlogText, highlights, qdComment })
    });
    setBusy(false);
    toast.show(r.ok ? "Đã lưu bản soạn Báo cáo Xưởng" : r.error);
    if (r.ok) await load();
  };

  const actPr = async (action: "chuyen_qd" | "duyet" | "tra_lai"): Promise<void> => {
    setBusy(true);
    const r = await fetchJson<{ ok: true }>("/api/xuong/bao-cao-tuan/xuong", {
      method: "POST",
      body: JSON.stringify({ tuan: d.week, action })
    });
    setBusy(false);
    toast.show(
      r.ok
        ? action === "chuyen_qd"
          ? "Đã chuyển duyệt cuối"
          : action === "duyet"
            ? "Đã duyệt & chốt Báo cáo Xưởng"
            : "Đã mở lại để chỉnh sửa"
        : r.error
    );
    if (r.ok) await load();
  };

  const counted = v.counted.length;
  const totalTeams = d.teams.length;
  const allTeamsSent = totalTeams > 0 && counted === totalTeams;
  const xuongWorkflowSteps: readonly V10WorkflowStep[] = [
    {
      key: "teams",
      label: "Các đội gửi",
      meta: `${counted}/${totalTeams} đội`,
      state: allTeamsSent || prStatus !== "nhap" ? "done" : "current"
    },
    {
      key: "review",
      label: "Tổng hợp rà soát",
      state: prStatus === "cho_qd" || prStatus === "da_gui" || Boolean(pr?.frozen) ? "done" : allTeamsSent ? "current" : "upcoming"
    },
    {
      key: "approve",
      label: "Duyệt cuối & khóa",
      state: prStatus === "da_gui" || Boolean(pr?.frozen) ? "done" : prStatus === "cho_qd" ? "current" : "upcoming"
    }
  ];

  return (
    <div className={s.dash}>
      <div className={`v10-toolbar justify-between ${s.noPrint}`}>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 text-[12.5px] font-medium">
            <span className="v10-nowrap text-[var(--text-muted)]">Tuần</span>
            <select className="v10-select min-h-8 px-3 text-[12.5px]" onChange={(e) => onWeek(e.target.value)} value={d.week}>
              {d.weeks.map((w) => (
                <option key={w} value={w}>
                  {weekLabel(w)}
                  {w === d.currentWeek ? " · tuần này" : ""}
                </option>
              ))}
            </select>
          </label>
          <Badge tone={historical ? "info" : PR_TONE[prStatus]}>{historical ? "Lịch sử từ Excel" : PR_STATUS_LABELS[prStatus]}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button onClick={() => exportXuongWeeklyXlsx(d.week, d.teams, v, pr, d.names)} size="sm" variant="secondary">
            Xuất Excel
          </Button>
          <WeeklyReportExport fileName={`bao-cao-xuong-${d.week}`} report={xuongEmailReport(d.week, PR_STATUS_LABELS[prStatus], d.teams, v, backlogText)} />
        </div>
      </div>
      {!historical ? <V10WorkflowStepper steps={xuongWorkflowSteps} /> : null}
      <div className={s.band}>
        <div>
          <div className={s.eyebrow}>Báo cáo công việc Xưởng · {weekLabel(d.week)}</div>
          <h2 className={s.headline}>{v.headline}</h2>
          <div className={s.subline}>{v.subline}</div>
        </div>
      </div>
      {!historical && v.missing.length ? <Alert tone="warning">Chưa nộp / chưa được tính trong tuần: {v.missing.join(", ")}.</Alert> : null}
      {pr?.frozen ? (
        <Alert tone="info">
          Báo cáo Xưởng tuần này đã được {pr.approvedByName ?? "Quản đốc"} duyệt &amp; chốt lúc {fmtDateTime(pr.approvedAt)}.
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <V10KpiCard
          deltaLabel={historical ? "Số liệu từ Excel" : v.bddk.pace.label}
          deltaTone={v.bddk.pace.tone === "good" ? "positive" : v.bddk.pace.tone === "warn" ? "warning" : "danger"}
          icon="chart"
          index={0}
          label={`BDĐK Xưởng tháng ${m}`}
          sparkline={v.weeksInMonth.map((w) => w.cum)}
          subValue={hasPm ? `${vn(v.bddk.th, 0)}/${vn(v.bddk.kh, 0)} WO` : undefined}
          value={hasPm ? `${vn(v.bddk.pct)}%` : "—"}
        />
        <V10KpiCard
          deltaLabel={`${v.scdx.dat}/${v.scdx.total} đạt${v.archive?.scBreakdownKnown === false ? "" : ` · ${v.scdx.theoDoi} theo dõi`}`}
          deltaTone={v.notOk.length > 0 ? "warning" : "positive"}
          icon="check"
          index={1}
          label="SCĐX đạt tuần"
          sparkline={v.scdxTrend.map((w) => w.dat)}
          value={v.scdx.pct === null ? "—" : `${vn(v.scdx.pct)}%`}
        />
        <V10KpiCard
          deltaLabel={historical ? v.archive?.pmNote ?? "Chưa có chi tiết trong Excel" : v.backlog.old ? `${v.backlog.old} mục quá 1 tháng` : "Không có tồn lâu"}
          deltaTone={v.backlog.total > 5 ? "warning" : "positive"}
          icon="list"
          index={2}
          label="Tồn đọng BDĐK"
          value={historical ? "—" : `${v.backlog.total} mục`}
        />
        <V10KpiCard
          deltaLabel={historical ? "Lịch sử từ Excel" : PR_STATUS_LABELS[prStatus]}
          deltaTone={v.counted.length === d.teams.length ? "positive" : "neutral"}
          icon="workorder"
          index={3}
          label="Đội đã gửi"
          value={historical ? "—" : `${v.counted.length}/${d.teams.length}`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <V10RoundedBarChart
          className="xl:col-span-7"
          points={v.year.months.map((row) => ({ label: `T${Number(row.thang.slice(5))}`, primary: row.th, secondary: row.kh }))}
          primaryLabel="Thực hiện"
          secondaryLabel="Kế hoạch"
          subtitle={v.year.months.length ? `KH ${vn(v.year.kh, 0)} · TH ${vn(v.year.th, 0)} WO · đạt ${vn(v.year.pct)}%` : "Chưa có dữ liệu năm từ báo cáo đã gửi"}
          title="BDĐK lũy kế năm"
        />
        <V10DonutCard
          className="xl:col-span-5"
          slices={v.archive?.scBreakdownKnown === false ? [
            { name: "Đạt", value: v.scdx.dat, color: "#10b981" },
            { name: "Còn lại", value: v.scdx.total - v.scdx.dat, color: "#f59e0b" }
          ] : [
            { name: "Đạt", value: v.scdx.dat - (v.archive?.monitoringIncluded ? v.scdx.theoDoi : 0), color: "#10b981" },
            { name: "Theo dõi", value: v.scdx.theoDoi, color: "#f59e0b" },
            { name: "Chưa đạt", value: v.notOk.length, color: "#ef4444" }
          ]}
          subtitle="Tổng hợp sự cố đột xuất toàn Xưởng"
          title="Cơ cấu xử lý SCĐX tuần"
          totalLabel="Tổng SCĐX"
          totalValue={v.scdx.total}
        />
      </div>

      <div className="v10-card flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-xs text-[var(--text-muted)]">
        <span>
          <b className="text-[var(--foreground)]">Chưa thực hiện:</b> {vn(v.bddk.notDone, 0)} WO
        </span>
        {v.bddk.expected !== null ? (
          <span>
            <b className="text-[var(--foreground)]">Nhịp đều kỳ vọng:</b> {vn(v.bddk.expected)}%
          </span>
        ) : null}
        <span>
          <b className="text-[var(--foreground)]">Ngày còn lại trong tháng:</b> {v.bddk.daysLeft ?? "—"}
        </span>
        <span>
          <b className="text-[var(--foreground)]">Tồn đọng/phát sinh đã xử lý:</b> {v.counted.length ? vn(v.scdx.resolvedBacklog, 0) : "—"}
        </span>
        <span>
          <b className="text-[var(--foreground)]">Ngày chốt:</b>{" "}
          {new Set(v.bddk.cutoffs.map((c) => c.cutoff)).size === 1 && v.bddk.cutoffs.length > 1
            ? `${fmtDate(v.bddk.cutoffs[0].cutoff)} (cả ${v.bddk.cutoffs.length} đội)`
            : v.bddk.cutoffs.map((c) => `${teamName(c.unitId)} ${fmtDate(c.cutoff) || "—"}`).join(" · ") || "—"}
        </span>
      </div>

      <div className={s.teamStrip}>
        {d.teams.map((t) => (
          <button className={s.teamCard} key={t.unitId} onClick={() => onOpenTeam(t.unitId, d.week)} type="button">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b>{t.name}</b>
              <WeeklyStatusBadge status={t.status} />
            </div>
            <div className="flex items-baseline gap-2">
              <span className={s.big}>{t.bddkPct === null ? "—" : `${vn(t.bddkPct)}%`}</span>
              {t.paceLabel && t.bddkPct !== null ? <ToneBadge tone={(t.paceTone ?? "info") as Tone}>{t.paceLabel}</ToneBadge> : null}
            </div>
            <span className={`${s.mut} ${s.sm}`}>
              SCĐX đạt {t.scdxPct === null ? "—" : `${vn(t.scdxPct)}%`} · chưa đạt {t.notOk} · tồn đọng {t.backlog} · chốt {fmtDate(t.cutoff) || "—"}
            </span>
            <span className={`${s.mut} ${s.sm}`}>{t.sentAt ? `Gửi ${fmtDateTime(t.sentAt)}${t.lateMinutes ? ` · trễ ${t.lateMinutes} phút` : ""}` : "Chưa gửi"} ›</span>
          </button>
        ))}
      </div>

      <div className={s.row2}>
        <Box aside={`${v.attention.length} việc · bấm để mở báo cáo đội`} title="Cần chú ý">
          {v.attention.length ? (
            <ul className={s.att}>
              {v.attention.map((a, i) => (
                <li key={`${a.label}-${i}`}>
                  <button className={s.attBtn} disabled={!a.unitId} onClick={() => a.unitId && onOpenTeam(a.unitId, d.week)} type="button">
                    <ToneBadge tone={a.tone}>{a.label}</ToneBadge>
                    <span>
                      <b>{a.title}</b>
                      <span className={`${s.mut} ${s.sm} ${s.pre}`}>
                        {a.unitId && a.label !== "Chưa gửi" ? `${teamName(a.unitId)} · ` : ""}
                        {a.detail}
                      </span>
                    </span>
                    <span aria-hidden="true" className={s.mut}>
                      ›
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ToneBadge tone="good">Không có việc cần chú ý</ToneBadge>
          )}
        </Box>
        <div className={s.stack}>
          <Box aside="cộng 3 đội" no={1} title="BDĐK theo tuần trong tháng">
            {v.weeksInMonth.length ? (
              <>
                <Columns
                  items={v.weeksInMonth.map((w) => ({ key: w.week, label: weekShort(w.week), value: w.done, current: w.week === d.week, title: `${weekLabel(w.week)}: thực hiện ${w.done}, lũy kế ${w.cum}` }))}
                  label="BDĐK Xưởng thực hiện theo tuần"
                />
                <TableView>
                  <table className={s.t}>
                    <thead>
                      <tr>
                        <th>Tuần</th>
                        <th className={s.r}>Thực hiện</th>
                        <th className={s.r}>Lũy kế</th>
                      </tr>
                    </thead>
                    <tbody>
                      {v.weeksInMonth.map((w) => (
                        <tr key={w.week}>
                          <td>{weekLabel(w.week)}</td>
                          <td className={s.r}>{w.done}</td>
                          <td className={s.r}>{w.cum}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableView>
              </>
            ) : (
              <p className={`${s.mut} ${s.sm}`}>Chưa có số.</p>
            )}
          </Box>
          <Box no={4} title="SCĐX theo tuần (Xưởng)">
            {v.scdxTrend.length ? (
              <Columns
                items={v.scdxTrend.map((w) => ({ key: w.week, label: weekShort(w.week), value: w.total, current: w.week === d.week, title: `Tuần ${w.week.slice(6)}: ${w.total} hạng mục, đạt ${w.dat}` }))}
                label="SCĐX Xưởng theo tuần"
              />
            ) : (
              <p className={`${s.mut} ${s.sm}`}>Chưa có số.</p>
            )}
          </Box>
        </div>
      </div>

      <div className={s.row3}>
        <Box aside={`${v.backlog.total} mục`} no={3} title="Tồn đọng BDĐK theo lý do">
          <p className={s.sm} style={{ marginTop: 0 }}>
            {v.backlog.sentence}
          </p>
          <HBars rows={v.backlog.byReason} unit="mục" />
        </Box>
        <Box aside={`${vn(v.year.pct)}% · ${vn(v.year.th, 0)}/${vn(v.year.kh, 0)} WO`} no={2} title="Lũy kế năm BDĐK">
          <LineMini label="Đường % BDĐK Xưởng theo tháng đã chốt" points={v.year.months.filter((x) => x.thang < v.month).map((x) => ({ x: x.thang.slice(5), y: x.pct }))} />
          <p className={`${s.mut} ${s.sm}`} style={{ margin: "4px 0 0" }}>
            Tháng {m} đang thực hiện ({vn(v.bddk.pct)}%), chưa vẽ vào đường.
          </p>
          <TableView>
            <table className={s.t}>
              <thead>
                <tr>
                  <th>Tháng</th>
                  <th className={s.r}>KH</th>
                  <th className={s.r}>TH</th>
                  <th className={s.r}>%</th>
                </tr>
              </thead>
              <tbody>
                {v.year.months.map((x) => (
                  <tr key={x.thang}>
                    <td>{`${x.thang.slice(5)}/${x.thang.slice(0, 4)}`}</td>
                    <td className={s.r}>{vn(x.kh, 0)}</td>
                    <td className={s.r}>{vn(x.th, 0)}</td>
                    <td className={s.r}>{vn(x.pct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableView>
        </Box>
        <Box aside={`${v.toXuong.length} mục`} no={7} title="Đưa lên Xưởng">
          {v.toXuong.length ? (
            <ul className={s.issues}>
              {v.toXuong.map((x, i) => (
                <li key={i}>
                  <Badge tone={x.kind === "proposal" ? "info" : "neutral"}>{x.kind === "proposal" ? "Đề xuất" : "Dự án"}</Badge> <b>{x.title}</b>
                  {x.pct !== null ? ` · ${vn(x.pct, 0)}%` : ""}
                  <div className={`${s.mut} ${s.sm}`}>{teamName(x.unitId)}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className={`${s.mut} ${s.sm}`}>Không có.</p>
          )}
        </Box>
      </div>

      <Box title="SCĐX lũy kế năm" aside={v.archive?.through ? `Có số liệu lịch sử từ Excel` : `${v.scdxAnnual.reports}/${v.scdxAnnual.expectedReports} báo cáo đội-tuần có số liệu`}>
        <div className="grid gap-3 lg:grid-cols-2">
          {v.scdxAnnual.total !== null ? (
            <>
              <V10RoundedBarChart points={v.scdxAnnual.months.filter(x => x.total !== null).map(x => ({ label: `T${Number(x.thang.slice(5))}`, primary: x.dat ?? 0, secondary: x.total ?? 0 }))}
                primaryLabel="Đạt" secondaryLabel="Tổng hạng mục" title="SCĐX theo tháng" subtitle={`Tổng ${vn(v.scdxAnnual.total, 0)} · đạt ${vn(v.scdxAnnual.pct)}%`} />
              <div className="v10-subcard p-3">
                <LineMini label="% SCĐX đạt theo tháng" points={v.scdxAnnual.months.filter(x => x.pct !== null).map(x => ({ x: x.thang.slice(5), y: x.pct! }))} />
                <p className={s.sm}>{v.archive?.through ? "Số lịch sử theo báo cáo Xưởng. Số tuần sau mốc Excel được cộng từ các báo cáo đội đã gửi." : "Chỉ tổng hợp các báo cáo tuần đã gửi có số liệu hợp lệ."}</p>
              </div>
            </>
          ) : <p className={s.mut}>Chưa có báo cáo tuần đã gửi có đủ số liệu SCĐX để tính lũy kế năm.</p>}
        </div>
      </Box>

      <Box aside={`${v.notOk.length} hạng mục`} no={6} title="Hạng mục SCĐX chưa đạt">
        {v.notOk.length ? (
          <div className={s.scroll}>
            <table className={s.t}>
              <thead>
                <tr>
                  <th>Đội</th>
                  <th>Hạng mục</th>
                  <th>Nội dung</th>
                  <th>Tình hình</th>
                  <th className={s.r}>%</th>
                  <th>Phụ trách</th>
                </tr>
              </thead>
              <tbody>
                {v.notOk.map(({ unitId, row }) => (
                  <tr key={`${unitId}-${row.id}`}>
                    <td className={s.nw}>{teamName(unitId)}</td>
                    <td>{row.v.item_tag}</td>
                    <td className={s.pre}>{row.v.content}</td>
                    <td className={s.pre}>{row.v.status_note}</td>
                    <td className={s.r}>{row.pct ?? "—"}</td>
                    <td>
                      {(row.v.owner ?? "")
                        .split(",")
                        .map((c) => c.trim())
                        .filter(Boolean)
                        .map((c) => d.names[c] ?? c)
                        .join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ToneBadge tone="good">Không có hạng mục chưa đạt</ToneBadge>
        )}
      </Box>
      <Box title="Kế hoạch tuần tới" aside={`${v.nextWeek.length} hạng mục`}>
        {v.nextWeek.length ? <ul className={s.issues}>{v.nextWeek.map(({unitId,row}) => (
          <li key={`${unitId}/${row.id}`}><b>{row.v.content}</b><div className={s.mut}>{teamName(unitId)} · {fmtDate(row.v.timing) || "—"}</div></li>
        ))}</ul> : <p className={s.mut}>Chưa có kế hoạch từ các đội đã gửi.</p>}
      </Box>
      <Box title="Chi tiết các hạng mục tồn đọng và phát sinh đã xử lý" aside={`${v.resolvedWork.length} hạng mục`}>
        {v.resolvedWork.length ? <div className={s.row2}>{v.resolvedWork.map(({unitId,row,kind}) => (
          <article className="v10-subcard min-w-0 break-words p-3" key={`${unitId}/${kind}/${row.id}`}>
            <b>{kind === "pm_backlog" ? row.v.wo_tag : row.v.item}</b> <small>{teamName(unitId)}</small>
            <p className={s.pre}>{kind === "pm_backlog" ? row.v.reason : row.v.content}</p>
            {row.v.cause ? <p className={s.pre}>{row.v.cause}</p> : null}
            <p className={s.pre}>{row.v.status_note || row.v.action_plan}</p>
            <p className={s.pre}>{row.v.resolution || row.v.result || row.v.note}</p>
          </article>
        ))}</div> : <p className={s.mut}>Chưa có hạng mục đã xử lý.</p>}
      </Box>
      <Box
        aside={
          <div className={`flex flex-wrap gap-1.5 ${s.noPrint}`}>
            {d.permissions.composeXuong && prStatus !== "da_gui" ? (
              <Button disabled={busy} onClick={() => void saveDraft()} size="sm" variant="secondary">
                Lưu nháp
              </Button>
            ) : null}
            {d.permissions.composeXuong && prStatus === "nhap" ? (
              <Button disabled={busy} onClick={() => void actPr("chuyen_qd")} size="sm" variant="secondary">
                Chuyển duyệt cuối
              </Button>
            ) : null}
            {d.permissions.approveXuong && prStatus !== "da_gui" ? (
              <Button disabled={busy} onClick={() => void actPr("duyet")} size="sm">
                Duyệt &amp; chốt Xưởng
              </Button>
            ) : null}
            {d.permissions.approveXuong && prStatus !== "nhap" ? (
              <Button disabled={busy} onClick={() => void actPr("tra_lai")} size="sm" variant="danger">
                Mở lại
              </Button>
            ) : null}
          </div>
        }
        title="Tổng hợp & Duyệt Báo cáo tuần Xưởng"
      >
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-[12.5px] font-medium text-[var(--text-muted)]">
            Câu tóm tắt tồn đọng BDĐK (tự sinh, có thể chỉnh)
            <textarea
              className="v10-textarea mt-1.5 min-h-24 w-full p-2.5 text-[13.5px] font-normal"
              disabled={!d.permissions.composeXuong || prStatus === "da_gui"}
              onChange={(e) => setBacklogText(e.target.value)}
              value={backlogText}
            />
          </label>
          <label className="text-[12.5px] font-medium text-[var(--text-muted)]">
            Điểm nổi bật / công tác trọng tâm tuần
            <textarea
              className="v10-textarea mt-1.5 min-h-24 w-full p-2.5 text-[13.5px] font-normal"
              disabled={!d.permissions.composeXuong || prStatus === "da_gui"}
              onChange={(e) => setHighlights(e.target.value)}
              placeholder="Ghi ngắn các sự cố lớn, hạng mục nổi bật…"
              value={highlights}
            />
          </label>
          <label className="text-[12.5px] font-medium text-[var(--text-muted)]">
            Nhận xét của người duyệt cuối
            <textarea
              className="v10-textarea mt-1.5 min-h-24 w-full p-2.5 text-[13.5px] font-normal"
              disabled={!d.permissions.approveXuong || prStatus === "da_gui"}
              onChange={(e) => setQdComment(e.target.value)}
              placeholder="Nhận xét sau khi rà soát dashboard…"
              value={qdComment}
            />
          </label>
        </div>
      </Box>
      <Toast message={toast.message} />
    </div>
  );
};
