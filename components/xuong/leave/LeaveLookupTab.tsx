"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, Input, Textarea, Widget } from "@/components/ui";
import { WEEKDAY_SHORT } from "@/lib/xuong/leave/calendar";
import type { LeaveLookupDay, LeaveLookupPerson, LeaveLookupResult } from "@/lib/xuong/leave/view";
import { fetchJson, normalizeSearch, Toast, useToast } from "./shared";
import styles from "./leave.module.css";

const localIso = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const addDaysIso = (iso: string, days: number): string => {
  const [y, m, d] = iso.split("-").map(Number);
  return localIso(new Date(y, m - 1, d + days));
};

const shortDate = (iso: string): string => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${WEEKDAY_SHORT[new Date(y, m - 1, d).getDay()]} ${d}/${m}`;
};

const fmt = (value: number | null): string => (value === null ? "—" : String(value).replace(".", ","));

const dayVerdict = (day: LeaveLookupDay): { tone: string; text: string } => {
  const label = day.code ? `${day.code}${day.codeName ? ` · ${day.codeName}` : ""}` : "trống";
  if (!day.planStatus) return { tone: styles.resultNo, text: "Chưa có kế hoạch tháng này" };
  const draft = day.planStatus !== "approved" ? " (bảng chưa duyệt)" : "";
  if (day.away && day.adjusted) return { tone: styles.resultAdjusted, text: `Đã điều chỉnh: ${label}${draft}` };
  if (day.away) return { tone: styles.resultOk, text: `Có trong kế hoạch: ${label}${draft}` };
  return { tone: styles.resultNo, text: `Không có trong kế hoạch, kế hoạch ghi "${day.code || "trống"}"${draft}` };
};

/** Tra cứu khi duyệt đơn trên app công ty (docs/03 mục 7) — tối ưu điện thoại, ≤ 10 giây. */
export const LeaveLookupTab = (): React.ReactElement => {
  const today = useMemo(() => localIso(new Date()), []);
  const [people, setPeople] = useState<readonly LeaveLookupPerson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [term, setTerm] = useState("");
  const [person, setPerson] = useState<LeaveLookupPerson | null>(null);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState("");
  const [result, setResult] = useState<LeaveLookupResult | null>(null);
  const [resultError, setResultError] = useState<string | null>(null);
  const [adhocNote, setAdhocNote] = useState("");
  const [adhocOpen, setAdhocOpen] = useState(false);
  const toast = useToast();

  useEffect(() => {
    const id = window.setTimeout(async () => {
      const response = await fetchJson<{ people: LeaveLookupPerson[] }>(`/api/xuong/nghi-phep/tra-cuu?tu=${today}`);
      if (!response.ok) setError(response.error);
      else setPeople(response.data.people);
    }, 0);
    return () => window.clearTimeout(id);
  }, [today]);

  const matches = useMemo(() => {
    if (!people) return [];
    const q = normalizeSearch(term.trim());
    if (!q) return [];
    return people.filter((item) => normalizeSearch(`${item.fullName} ${item.id}`).includes(q)).slice(0, 8);
  }, [people, term]);

  const lookup = useCallback(async (who: LeaveLookupPerson, dayFrom: string, dayTo: string): Promise<void> => {
    setResultError(null);
    const query = new URLSearchParams({ nv: who.id, tu: dayFrom, den: dayTo && dayTo >= dayFrom ? dayTo : dayFrom });
    const response = await fetchJson<LeaveLookupResult>(`/api/xuong/nghi-phep/tra-cuu?${query.toString()}`);
    if (!response.ok) {
      setResult(null);
      setResultError(response.error);
      return;
    }
    setResult(response.data);
  }, []);

  useEffect(() => {
    if (!person) return;
    const id = window.setTimeout(() => void lookup(person, from, to), 0);
    return () => window.clearTimeout(id);
  }, [from, lookup, person, to]);

  const choose = (item: LeaveLookupPerson): void => {
    setPerson(item);
    setTerm("");
    setAdhocOpen(false);
  };

  const logAdhoc = async (): Promise<void> => {
    if (!person) return;
    const response = await fetchJson("/api/xuong/nghi-phep/dot-xuat", {
      method: "POST",
      body: JSON.stringify({ employeeId: person.id, day: from, note: adhocNote })
    });
    if (!response.ok) {
      toast.show(response.error);
      return;
    }
    toast.show("Đã ghi nhận nghỉ đột xuất");
    setAdhocNote("");
    setAdhocOpen(false);
    await lookup(person, from, to);
  };

  if (error) return <Alert tone="warning">{error}</Alert>;

  const single = result && result.days.length === 1 ? result.days[0] : null;
  const verdict = single ? dayVerdict(single) : null;
  const personAdhoc = result ? result.adhoc.filter((item) => item.employeeId === result.person.id) : [];

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
      <Widget className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Người nghỉ</span>
          <Input
            aria-label="Gõ tên hoặc mã nhân viên"
            autoComplete="off"
            className="h-12 text-base"
            inputMode="search"
            onChange={(event) => setTerm(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && matches[0]) {
                event.preventDefault();
                choose(matches[0]);
              }
            }}
            placeholder={person ? `${person.fullName} · ${person.id} (gõ để đổi)` : "Gõ tên hoặc mã, không dấu được"}
            value={term}
          />
        </label>
        {matches.length ? (
          <ul aria-label="Kết quả tìm người" className="flex flex-col gap-1">
            {matches.map((item) => (
              <li key={item.id}>
                <button
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-[var(--line)] px-3 py-2 text-left hover:bg-[var(--surface-muted)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
                  onClick={() => choose(item)}
                  type="button"
                >
                  <span>
                    <b>{item.fullName}</b>
                    <span className="block text-xs text-[var(--text-muted)]">
                      {item.id} · {item.title} · {item.unitName}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : term.trim() && people ? (
          <p className="text-sm text-[var(--text-muted)]">Không thấy ai khớp “{term}”.</p>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">Từ ngày</span>
            <Input className="h-12 text-base" onChange={(event) => setFrom(event.target.value || today)} type="date" value={from} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">Đến ngày (nếu nhiều)</span>
            <Input className="h-12 text-base" min={from} onChange={(event) => setTo(event.target.value)} type="date" value={to} />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-11" onClick={() => { setFrom(today); setTo(""); }} variant="secondary">
            Hôm nay
          </Button>
          <Button className="min-h-11" onClick={() => { setFrom(addDaysIso(today, 1)); setTo(""); }} variant="secondary">
            Ngày mai
          </Button>
          {to ? (
            <Button className="min-h-11" onClick={() => setTo("")} variant="ghost">
              Bỏ “đến ngày”
            </Button>
          ) : null}
        </div>
      </Widget>

      {resultError ? <Alert tone="warning">{resultError}</Alert> : null}

      {result ? (
        <Widget className="flex flex-col gap-3" >
          <div>
            <b className="text-lg">{result.person.fullName}</b>
            <span className="block text-sm text-[var(--text-muted)]">
              {result.person.id} · {result.person.title} · {result.person.unitName}
            </span>
          </div>

          {verdict && single ? (
            <div aria-live="polite" className={`${styles.bigResult} ${verdict.tone}`} role="status">
              <small className="block text-sm font-semibold opacity-80">{shortDate(single.day)}</small>
              {verdict.text}
            </div>
          ) : (
            <ul aria-live="polite" className="flex flex-col gap-1.5">
              {result.days.map((day) => {
                const v = dayVerdict(day);
                return (
                  <li className={`${styles.bigResult} ${v.tone} !text-base`} key={day.day}>
                    <small className="block text-sm font-semibold opacity-80">{shortDate(day.day)}</small>
                    {v.text}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl border border-[var(--line)] p-2">
              <small className="block text-xs font-semibold text-[var(--text-muted)]">Phép còn lại (hết tháng)</small>
              <b className="text-2xl tabular-nums">{fmt(result.phepCon)}</b>
            </div>
            <div className="rounded-xl border border-[var(--line)] p-2">
              <small className="block text-xs font-semibold text-[var(--text-muted)]">Giờ nghỉ bù còn lại</small>
              <b className="text-2xl tabular-nums">{fmt(result.gioNbCon)}</b>
            </div>
          </div>

          <div>
            <small className="text-xs font-semibold text-[var(--text-muted)]">Lý do, nơi nghỉ đã khai</small>
            <p className="whitespace-pre-line text-sm">{result.note || "— chưa khai —"}</p>
          </div>

          <div aria-label="Kế hoạch 7 ngày quanh ngày tra" className={styles.strip}>
            {result.strip.map((day) => (
              <div className={day.day === result.from ? styles.stripCurrent : undefined} key={day.day}>
                <small>{shortDate(day.day).split(" ")[0]}</small>
                <small>{shortDate(day.day).split(" ")[1]}</small>
                <b>{day.code || "·"}</b>
              </div>
            ))}
          </div>

          {result.canLogAdhoc ? (
            adhocOpen ? (
              <div className="flex flex-col gap-2">
                <Textarea
                  aria-label="Ghi chú nghỉ đột xuất"
                  className="min-h-20 text-base"
                  onChange={(event) => setAdhocNote(event.target.value)}
                  placeholder="Ghi chú: lý do, số đơn trên app công ty…"
                  value={adhocNote}
                />
                <div className="flex gap-2">
                  <Button className="min-h-11 flex-1" disabled={!adhocNote.trim()} onClick={() => void logAdhoc()}>
                    Ghi nhận {shortDate(from)}
                  </Button>
                  <Button className="min-h-11" onClick={() => setAdhocOpen(false)} variant="secondary">
                    Hủy
                  </Button>
                </div>
              </div>
            ) : (
              <Button className="min-h-11" onClick={() => setAdhocOpen(true)} variant="secondary">
                Ghi nhận nghỉ đột xuất
              </Button>
            )
          ) : null}

          {personAdhoc.length ? (
            <div>
              <small className="text-xs font-semibold text-[var(--text-muted)]">
                Nghỉ ngoài kế hoạch tháng này: {personAdhoc.length} lần
              </small>
              <ul className="mt-1 flex flex-col gap-1 text-sm">
                {personAdhoc.map((item) => (
                  <li key={item.id}>
                    {shortDate(item.day)} · {item.note ?? ""}
                    {item.loggedByName ? <span className="text-[var(--text-muted)]"> · ghi bởi {item.loggedByName}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Widget>
      ) : !person ? (
        <p className="text-center text-sm text-[var(--text-muted)]">Chọn người để xem kế hoạch nghỉ.</p>
      ) : null}
      <Toast message={toast.message} />
    </div>
  );
};
