"use client";

import { useEffect, useState } from "react";
import { Alert, Badge, Button } from "@/components/ui";
import { fetchJson } from "@/components/xuong/leave/shared";
import type { Tone } from "@/lib/xuong/weekly/compute";
import type { WeeklyXuongResponse } from "@/lib/xuong/weekly/view";
import { weekLabel } from "@/lib/xuong/weekly/week";
import { Box, Columns, fmtDate, fmtDateTime, HBars, LineMini, Loading, Meter, SectionNo, TableView, ToneBadge, vn, weekShort, WeeklyStatusBadge } from "./parts";
import s from "./weekly.module.css";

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

  useEffect(() => {
    let alive = true;
    void fetchJson<WeeklyXuongResponse>(`/api/xuong/bao-cao-tuan/xuong${week ? `?tuan=${week}` : ""}`).then((r) => {
      if (alive) setState(r.ok ? { status: "ready", data: r.data } : { status: "error", error: r.error });
    });
    return () => {
      alive = false;
    };
  }, [week]);

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") return <Alert tone="danger">{state.error}</Alert>;
  const d = state.data;
  const v = d.view;
  const m = Number(v.month.slice(5));
  const teamName = (id: string | null): string => d.teams.find((t) => t.unitId === id)?.name ?? id ?? "";

  return (
    <div className={s.dash}>
      <div className={`flex flex-wrap items-center gap-2 ${s.noPrint}`}>
        <label className="flex w-full items-center gap-2 text-sm font-semibold sm:w-auto">
          <span className="whitespace-nowrap">Tuần</span>
          <select className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-base" onChange={(e) => onWeek(e.target.value)} value={d.week}>
            {d.weeks.map((w) => (
              <option key={w} value={w}>
                {weekLabel(w)}
                {w === d.currentWeek ? " · tuần này" : ""}
              </option>
            ))}
          </select>
        </label>
        <span className="flex-1" />
        <Button onClick={() => window.print()} size="sm" variant="secondary">
          In
        </Button>
      </div>
      <div className={s.band}>
        <div>
          <div className={s.eyebrow}>Báo cáo công việc Xưởng · {weekLabel(d.week)}</div>
          <h2 className={s.headline}>{v.headline}</h2>
          <div className={s.subline}>{v.subline}</div>
        </div>
      </div>
      {v.missing.length ? <Alert tone="warning">Chưa nộp / chưa được tính: {v.missing.join(", ")}. Các số dưới đây chỉ gồm đội đã gửi.</Alert> : null}

      <div className={s.row1}>
        <div className={s.tile}>
          <div className={s.lb}>
            <SectionNo no={1} />
            BDĐK Xưởng tháng {m}
          </div>
          <div className={s.v}>{vn(v.bddk.pct)}%</div>
          <Meter big label={`BDĐK Xưởng ${vn(v.bddk.pct)}%`} marker={v.bddk.expected} pct={v.bddk.pct} />
          <div className={s.hx}>
            <ToneBadge tone={v.bddk.pace.tone}>{v.bddk.pace.label}</ToneBadge>
            <span className={s.mut}>
              {vn(v.bddk.th, 0)} / {vn(v.bddk.kh, 0)} WO · chưa thực hiện {vn(v.bddk.notDone, 0)}
            </span>
          </div>
          <div className={`${s.mut} ${s.sm}`} style={{ marginTop: 6 }}>
            Ngày chốt:{" "}
            {new Set(v.bddk.cutoffs.map((c) => c.cutoff)).size === 1 && v.bddk.cutoffs.length > 1
              ? `${fmtDate(v.bddk.cutoffs[0].cutoff)} (cả ${v.bddk.cutoffs.length} đội)`
              : v.bddk.cutoffs.map((c) => `${teamName(c.unitId)} ${fmtDate(c.cutoff) || "—"}`).join(" · ") || "—"}
          </div>
        </div>
        <div className={s.tile}>
          <div className={s.lb}>
            <SectionNo no={4} />
            SCĐX đạt tuần
          </div>
          <div className={s.v}>{v.scdx.pct === null ? "—" : `${vn(v.scdx.pct)}%`}</div>
          <div className={`${s.mut} ${s.sm}`}>
            {v.scdx.dat}/{v.scdx.total} đạt · {v.scdx.theoDoi} theo dõi
          </div>
        </div>
        <div className={`${s.tile} ${v.notOk.length ? s.tileAlert : ""}`}>
          <div className={s.lb}>
            <SectionNo no={6} />
            Chưa đạt
          </div>
          <div className={s.v}>{v.notOk.length}</div>
          {v.notOk.length ? <ToneBadge tone="crit">Cần xử lý</ToneBadge> : <ToneBadge tone="good">Không có</ToneBadge>}
        </div>
        <div className={s.tile}>
          <div className={s.lb}>
            <SectionNo no={3} />
            Tồn đọng BDĐK
          </div>
          <div className={s.v}>{v.backlog.total} mục</div>
          <div className={`${s.mut} ${s.sm}`}>{v.backlog.old ? `${v.backlog.old} mục quá 1 tháng` : "Không có mục tồn lâu"}</div>
        </div>
        <div className={s.tile}>
          <div className={s.lb}>Đội đã gửi</div>
          <div className={s.v}>
            {v.counted.length}/{d.teams.length}
          </div>
          <Meter label={`${v.counted.length}/${d.teams.length} đội đã gửi`} pct={(v.counted.length / Math.max(1, d.teams.length)) * 100} />
        </div>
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
                  <Badge tone={x.kind === "de_xuat" ? "info" : "neutral"}>{x.kind === "de_xuat" ? "Đề xuất" : "Dự án"}</Badge> <b>{x.title}</b>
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
                    <td>{row.v.hang_muc_tag}</td>
                    <td className={s.pre}>{row.v.noi_dung}</td>
                    <td className={s.pre}>{row.v.tinh_hinh}</td>
                    <td className={s.r}>{row.pct ?? "—"}</td>
                    <td>
                      {(row.v.phu_trach ?? "")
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
    </div>
  );
};
