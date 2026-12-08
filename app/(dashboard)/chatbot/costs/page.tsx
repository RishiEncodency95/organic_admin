"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BadgeCheck, BarChart3, BookOpen, CalendarClock, Coins, Eye, Globe, KeyRound, PhoneCall, PieChart, RefreshCw, TableProperties, Trophy } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Rectangle, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toInputDate } from "@/components/chatbot/DateRangeFilter";
import { PageHeader, PanelHeader, iconBtn, mutedText, panel, ringShadow } from "@/components/chatbot/chatbotTheme";
import { costingApi, serviceKeysApi, type CostingView, type CostService, type CostSplitInr, type ServiceView } from "@/lib/chatbotApi";

/*
 * Cost Analytics (AI Chatbot, 26 Nov 2026): what the website chatbot and the AI phone calls cost, service by service —
 * OpenAI, Deepgram, Sarvam, ElevenLabs and Plivo — in rupees: today / yesterday / this month, a period day by day, what
 * each service did (tokens, minutes, characters, calls) at its rate, a plain guide to what a minute or a reply costs, how
 * exact it is, and each service's credits (/admin/chatbot/costs, /admin/service-keys). Styled like Calling Overview.
 *
 * The chart: one stacked bar a day, a segment per service, in the validated categorical order (dataviz reference
 * palette, slots 1–6: adjacent CVD ΔE ≥ 11.8, normal-vision ≥ 20.5). Four of the hues sit under 3:1 on white, so the
 * legend, the hover card and the day-wise table carry every value (the relief rule). A colour follows its service always.
 */

const SERIES: { key: CostService; name: string; color: string }[] = [
  { key: "openai", name: "OpenAI", color: "#2a78d6" },
  { key: "deepgram", name: "Deepgram", color: "#eb6834" },
  { key: "sarvam", name: "Sarvam", color: "#1baf7a" },
  { key: "elevenlabs", name: "ElevenLabs", color: "#eda100" },
  { key: "cartesia", name: "Cartesia", color: "#4a3aa7" },
  { key: "plivo", name: "Plivo", color: "#e87ba4" },
  { key: "older", name: "Other speech (before 26 Nov · Chariot)", color: "#008300" },
];
// What each service is for, in plain words
const WHAT: Record<CostService, string> = {
  openai: "Organic Mitra's brain: reads each question with her rules and knowledge, and writes the reply",
  deepgram: "Listens in website voice calls: turns the caller's speech into text, live",
  sarvam: "Listens again for Hindi names and numbers; can also speak in an Indian voice",
  elevenlabs: "Organic Mitra's voice in calls (Tripti)",
  cartesia: "Organic Mitra's voice in calls, when Cartesia is chosen (Sindhu…)",
  plivo: "The phone line for AI calls, incoming and outgoing",
  older:
    "Listening and speaking not kept under a service: before 26 Nov 2026 (Deepgram / Sarvam hearing, ElevenLabs / Sarvam voice — one figure then), and Chariot, the voice tried on 27 Nov and removed",
};

type RangeKey = "today" | "yesterday" | "7d" | "month" | "custom";
const RANGES: { key: RangeKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "7d", label: "Last 7 Days" },
  { key: "month", label: "This Month" },
  { key: "custom", label: "Custom" },
];

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** The period's first and last day (India: the admin's own clock) */
const periodOf = (key: RangeKey, custom: { from: string; to: string }) => {
  const today = new Date();
  if (key === "today") return { from: toInputDate(today), to: toInputDate(today) };
  if (key === "yesterday") return { from: toInputDate(addDays(today, -1)), to: toInputDate(addDays(today, -1)) };
  if (key === "7d") return { from: toInputDate(addDays(today, -6)), to: toInputDate(today) };
  if (key === "month") return { from: toInputDate(new Date(today.getFullYear(), today.getMonth(), 1)), to: toInputDate(today) };
  return custom;
};

/** ₹ to the paisa (below ₹1: three places, so a few paise still show) */
const rupees = (inr: number) =>
  `₹${inr > 0 && inr < 1 ? inr.toFixed(3) : inr.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** A rate: as many places as it needs (₹0.522, ₹4.62, ₹69.26) */
const rate = (inr: number) => `₹${inr < 1 ? Number(inr.toFixed(4)) : Number(inr.toFixed(2)).toLocaleString("en-IN")}`;
/** An amount in Indian words: 1.56 crore, 4.2 lakh, 12,345 */
const amount = (n: number) =>
  n >= 1e7 ? `${(n / 1e7).toFixed(2)} crore` : n >= 1e5 ? `${(n / 1e5).toFixed(2)} lakh` : Math.round(n).toLocaleString("en-IN");
const dayLabel = (day: string) => new Date(`${day}T00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
// A column's total on its cap: short (₹43, ₹9.4, ₹1.2K)
const capRupees = (inr: number) => `₹${inr >= 1000 ? `${(inr / 1000).toFixed(1)}K` : inr.toFixed(inr < 10 ? 1 : 0)}`;
// The day chosen against the other: up or down, in words and an arrow (never a colour alone)
const change = (now: number, before: number) =>
  before <= 0 ? (now > 0 ? "new" : "—") : `${now >= before ? "▲" : "▼"} ${Math.abs(((now - before) / before) * 100).toFixed(0)}%`;
// A stacked segment: the top one of its column gets the 4px rounded end (square at the baseline) and, with few
// columns, the column's total on its cap; a 2px surface gap between segments
type Segment = { x?: number; y?: number; width?: number; height?: number; fill?: string; payload?: { __top?: string; total?: number } };
const segmentFor = (key: CostService, withTotal: boolean) =>
  function CostSegment(props: Segment) {
    const { x = 0, y = 0, width = 0, height = 0, fill, payload } = props;
    const top = payload?.__top === key;
    return (
      <g>
        <Rectangle x={x} y={y} width={width} height={height} fill={fill} stroke="#ffffff" strokeWidth={2} radius={top ? [4, 4, 0, 0] : 0} />
        {top && withTotal && (
          <text x={x + width / 2} y={y - 7} textAnchor="middle" fontSize={10} fontWeight={600} fill="#334155">
            {capRupees(payload?.total || 0)}
          </text>
        )}
      </g>
    );
  };

const share = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(part / whole < 0.1 ? 1 : 0)}%` : "0%");
// While she speaks, about this many characters a minute (Hindi or English); on a call she speaks about half of it
const CHARS_PER_CALL_MINUTE = 400;
const REPLIES_PER_CALL_MINUTE = 2;

/** The hover card of a day's bar: every service that day, in the chart's order, and the day's total */
function CostTooltip({
  active,
  label,
  rows,
  series,
}: {
  active?: boolean;
  label?: string | number;
  rows: Map<string, CostSplitInr & { day: string }>;
  series: typeof SERIES;
}) {
  const row = active && label !== undefined ? rows.get(String(label)) : undefined;
  if (!row) return null;
  return (
    <div className="min-w-[180px] rounded-[7px] border border-[#e5e6e2] bg-white px-[10px] py-[8px] text-[9px] shadow-[0_8px_20px_rgba(15,23,42,0.14)]">
      <p className="mb-[5px] font-bold text-[#15633a]">
        {new Date(`${row.day}T00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" })}
      </p>
      {series.map((s) => (
        <p key={s.key} className="flex items-center justify-between gap-[12px] py-[1px] font-semibold text-[#334155]">
          <span className="flex items-center gap-[5px]">
            <span className="h-[8px] w-[8px] rounded-[2px]" style={{ backgroundColor: s.color }} />
            {s.name}
          </span>
          <span className="tabular-nums text-[#0f172a]">{rupees(row[s.key])}</span>
        </p>
      ))}
      <p className="mt-[4px] flex items-center justify-between border-t border-[#eef0f4] pt-[4px] font-bold text-[#15633a]">
        <span>Total</span>
        <span className="tabular-nums">{rupees(row.total)}</span>
      </p>
    </div>
  );
}

const STATE_TONE: Record<string, string> = {
  ok: "border-[#a5d6a7] bg-[#e8f5e9] text-[#23714a]",
  low: "border-[#fde68a] bg-[#fef9c3] text-[#a16207]",
  empty: "border-[#ef9a9a] bg-[#ffebee] text-[#c62828]",
  error: "border-[#ef9a9a] bg-[#ffebee] text-[#c62828]",
  unknown: "border-[#e4e7eb] bg-[#f8fafc] text-[#475569]",
};

export default function CostAnalyticsPage() {
  const [range, setRange] = useState<RangeKey>("month");
  const today = toInputDate(new Date());
  const [custom, setCustom] = useState({ from: toInputDate(addDays(new Date(), -29)), to: today });
  const period = periodOf(range, custom);
  const [reloadKey, setReloadKey] = useState(0);
  const queryKey = `${period.from}|${period.to}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const spin = loadedKey !== queryKey;
  const [data, setData] = useState<CostingView | null>(null);
  const [error, setError] = useState("");
  const [credits, setCredits] = useState<ServiceView[] | null>(null);
  /* One day chosen (Today, Yesterday, a single custom day): the chart shows the day next to it as well, to compare
     (28 Nov 2026) — Yesterday with today, any other day with the day before it. The cards stay the day chosen. */
  const chartPeriod = useMemo(() => {
    if (!period.from || period.from !== period.to) return { from: period.from, to: period.to };
    const day = new Date(`${period.from}T00:00:00`);
    return range === "yesterday" ? { from: period.from, to: toInputDate(addDays(day, 1)) } : { from: toInputDate(addDays(day, -1)), to: period.to };
  }, [period.from, period.to, range]);
  const comparing = chartPeriod.from !== period.from || chartPeriod.to !== period.to;
  const [chartData, setChartData] = useState<CostingView | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!period.from || !period.to || period.from > period.to) return;
    costingApi
      .get(period.from, period.to)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Couldn't load the costs."))
      .finally(() => !cancelled && setLoadedKey(queryKey));
    return () => {
      cancelled = true;
    };
  }, [period.from, period.to, queryKey]);

  // (the two days compared: their own request; the state only in its callbacks)
  useEffect(() => {
    let cancelled = false;
    if (!comparing || !chartPeriod.from || chartPeriod.from > chartPeriod.to) return;
    costingApi
      .get(chartPeriod.from, chartPeriod.to)
      .then((d) => !cancelled && setChartData(d))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [comparing, chartPeriod.from, chartPeriod.to, reloadKey]);
  const chartSource = comparing ? chartData : data;

  // Each service's credits, as the services report them (Service Keys & Credits)
  useEffect(() => {
    let cancelled = false;
    serviceKeysApi
      .get(reloadKey > 0)
      .then((v) => !cancelled && setCredits(v.services))
      .catch(() => !cancelled && setCredits([]));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const t = data?.totals;
  // The services shown: all five always; the cost from before the split only while the period has some
  const series = useMemo(() => SERIES.filter((s) => s.key !== "older" || (t?.older || 0) > 0), [t?.older]);
  const chartRows = useMemo(
    () => (chartSource?.days || []).map((d) => ({ ...d, label: `${dayLabel(d.day)}${comparing && d.day === period.from ? " · chosen" : ""}` })),
    [chartSource, comparing, period.from]
  );
  const byLabel = useMemo(() => new Map(chartRows.map((r) => [r.label, r])), [chartRows]);
  const chartSeries = useMemo(() => SERIES.filter((s) => s.key !== "older" || (chartSource?.totals.older || 0) > 0), [chartSource?.totals.older]);
  const stackRows = useMemo(
    () => chartRows.map((r) => ({ ...r, __top: [...chartSeries].reverse().find((s) => (r[s.key] || 0) > 0)?.key || "" })),
    [chartRows, chartSeries]
  );
  // (a cap label on every column only while they fit: up to two weeks)
  const capTotals = stackRows.length <= 14;
  const compare = useMemo(() => {
    if (!comparing || !chartSource || chartSource.days.length !== 2) return null;
    const chosen = chartSource.days.find((d) => d.day === period.from);
    const other = chartSource.days.find((d) => d.day !== period.from);
    if (!chosen || !other) return null;
    const rows = chartSeries.filter((s) => (chosen[s.key] || 0) > 0 || (other[s.key] || 0) > 0);
    const max = Math.max(0.0001, ...rows.flatMap((s) => [chosen[s.key] || 0, other[s.key] || 0]));
    return { chosen, other, rows, max };
  }, [comparing, chartSource, chartSeries, period.from]);
  const ranked = useMemo(() => [...series].sort((a, b) => (t?.[b.key] || 0) - (t?.[a.key] || 0)), [series, t]);
  const rankMax = Math.max(0.0001, ...ranked.map((s) => t?.[s.key] || 0));
  const u = data?.used;
  const r = data?.rates;

  // What each service did, in a line
  const usedLine: Record<CostService, string> = {
    openai: u ? `${amount(u.openai.tokensIn)} tokens read · ${amount(u.openai.tokensOut)} written` : "",
    deepgram: u ? `${u.deepgram.minutes} min heard` : "",
    sarvam: u ? `${u.sarvam.minutes} min heard · ${amount(u.sarvam.chars)} chars spoken` : "",
    elevenlabs: u ? `${amount(u.elevenlabs.chars)} characters spoken` : "",
    cartesia: u ? `${amount(u.cartesia?.chars || 0)} characters spoken` : "",
    plivo: u ? `${u.plivo.calls} call${u.plivo.calls === 1 ? "" : "s"} · ${u.plivo.minutes} min` : "",
    older: u ? `${u.older.minutes} min heard · ${amount(u.older.chars)} chars spoken` : "",
  };
  // …and its rate
  const rateLine: Record<CostService, string> = {
    openai: r
      ? `${rate(r.openai.inPer1M)} per 10 lakh tokens read (${rate(r.openai.inPer1M / 1000)} per 1,000) · ${rate(r.openai.cachedPer1M)} if cached · ${rate(r.openai.outPer1M)} per 10 lakh written (${rate(r.openai.outPer1M / 1000)} per 1,000)`
      : "",
    deepgram: r ? `${rate(r.deepgram.perMin)} a minute heard` : "",
    sarvam: r ? `${rate(r.sarvam.sttPerMin)} a minute heard · ${rate(r.sarvam.ttsPer1KChars)} per 1,000 characters spoken` : "",
    elevenlabs: r ? `${rate(r.elevenlabs.ttsPer1KChars)} per 1,000 characters spoken` : "",
    cartesia: r?.cartesia ? `${rate(r.cartesia.ttsPer1KChars)} per 1,000 characters spoken (its Pro plan)` : "",
    plivo: r ? (r.plivo.perMin !== null ? `Plivo's own charge per call · ${rate(r.plivo.perMin)} a minute on average` : "Plivo's own charge per call") : "",
    older: "—",
  };
  // A minute of a website voice call, roughly: listening + her voice + her replies
  const callMinute = r
    ? {
        listen: r.deepgram.perMin,
        voice: (CHARS_PER_CALL_MINUTE / 1000) * r.elevenlabs.ttsPer1KChars,
        think: data?.perReply !== null && data?.perReply !== undefined ? REPLIES_PER_CALL_MINUTE * data.perReply : null,
      }
    : null;

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] pb-[20px] text-[#0f172a]">
      <PageHeader icon={Coins} title="Cost Analytics" sub="What the chatbot and the AI phone calls cost, in rupees — OpenAI, Deepgram, Sarvam, ElevenLabs and Plivo">
        <div className="flex items-center gap-[2px] rounded-[6px] border border-[#e2e8e4] bg-[#fafafa] p-[3px]" style={ringShadow}>
          {RANGES.map((x) => (
            <button
              key={x.key}
              type="button"
              onClick={() => setRange(x.key)}
              className={`whitespace-nowrap rounded-[5px] px-[9px] py-[4px] text-[8.5px] font-semibold transition ${
                range === x.key ? "bg-[#15633a] text-white shadow-[0_3px_8px_rgba(21,99,58,0.25)]" : "text-[#334155] hover:bg-white"
              }`}
            >
              {x.label}
            </button>
          ))}
        </div>
        {range === "custom" && (
          <div className="flex items-center gap-[5px] text-[8.5px] font-semibold text-[#334155]">
            <label className="flex items-center gap-[4px]">
              From
              <input
                type="date"
                value={custom.from}
                max={custom.to || today}
                onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
                className="h-[26px] rounded-[5px] border border-[#e2e8e4] px-[6px] text-[8.5px]"
              />
            </label>
            <label className="flex items-center gap-[4px]">
              To
              <input
                type="date"
                value={custom.to}
                min={custom.from}
                max={today}
                onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
                className="h-[26px] rounded-[5px] border border-[#e2e8e4] px-[6px] text-[8.5px]"
              />
            </label>
          </div>
        )}
        <button type="button" onClick={() => setReloadKey((k) => k + 1)} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${spin ? "animate-spin" : ""}`} />
        </button>
      </PageHeader>

      {error && <p className="mb-[10px] rounded-[6px] border border-[#ef9a9a] bg-[#ffebee] px-[10px] py-[6px] text-[8.5px] font-semibold text-[#c62828]">{error}</p>}

      {/* ── Today, yesterday, this month (whatever the period) ── */}
      <div className="mb-2 grid grid-cols-3 gap-2">
        {(
          [
            ["Today so far", data?.quick.today],
            ["Yesterday", data?.quick.yesterday],
            ["This month", data?.quick.month],
          ] as [string, number | undefined][]
        ).map(([label, inr]) => (
          <div key={label} className="flex items-center justify-between gap-[8px] rounded-[9px] border border-[#cfe9d6] bg-[#ebf6ee] px-[12px] py-[8px]" style={ringShadow}>
            <span className="flex items-center gap-[6px] text-[8.5px] font-bold uppercase tracking-wide text-[#15633a]">
              <CalendarClock className="h-[12px] w-[12px]" /> {label}
            </span>
            <span className="text-[15px] font-semibold tabular-nums text-[#15633a]">{inr === undefined ? (spin ? "…" : "—") : rupees(inr)}</span>
          </div>
        ))}
      </div>

      {/* ── The period: the total, and each service ── */}
      <div className="grid shrink-0 grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
        <div className="relative flex min-h-[96px] flex-col justify-between overflow-hidden rounded-[11px] border border-[#c6e2cd] bg-gradient-to-br from-[#15633a] to-[#166b40] p-[10px] text-white" style={ringShadow}>
          <p className="text-[8.5px] font-semibold uppercase tracking-[0.02em] text-white/80">Total cost · {RANGES.find((x) => x.key === range)?.label}</p>
          <p className="text-[24px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{t ? rupees(t.total) : spin ? "…" : "—"}</p>
          <p className="text-[7.5px] font-medium text-white/75">{data ? `${data.chats} chats & calls · avg ${rupees(data.avgPerChat)} each` : " "}</p>
        </div>
        {/* (hovered or focused: the whole of it below the card, where the card cuts its name and its line short — 28 Nov 2026) */}
        {series.map((s) => (
          <div
            key={s.key}
            tabIndex={0}
            className="group relative flex min-h-[96px] flex-col justify-between rounded-[11px] border border-[#e2e8e4] bg-white p-[10px] outline-none focus-visible:ring-2 focus-visible:ring-[#166b40]/40"
            style={ringShadow}
          >
            <span className="absolute inset-x-0 top-0 h-[3px] rounded-t-[11px]" style={{ backgroundColor: s.color }} />
            <p className="flex items-center gap-[5px] text-[8.5px] font-semibold uppercase tracking-[0.02em] text-[#0f172a]">
              <span className="h-[8px] w-[8px] shrink-0 rounded-[2px]" style={{ backgroundColor: s.color }} />
              <span className="truncate">{s.name}</span>
            </p>
            <p className="text-[20px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[#15633a]">{t ? rupees(t[s.key]) : spin ? "…" : "—"}</p>
            <p className="truncate text-[7.5px] font-medium text-[#6c7587]">
              {t ? `${share(t[s.key], t.total)} · ` : ""}
              {usedLine[s.key]}
            </p>
            <div
              role="tooltip"
              className="pointer-events-none invisible absolute inset-x-0 top-full z-30 mt-[6px] rounded-[9px] border border-[#e4e7eb] bg-white px-[10px] py-[8px] opacity-0 shadow-[0_8px_24px_rgba(15,23,42,0.16)] transition-opacity group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100"
            >
              <p className="flex items-center gap-[5px] text-[9px] font-bold text-[#0f172a]">
                <span className="h-[8px] w-[8px] shrink-0 rounded-[2px]" style={{ backgroundColor: s.color }} />
                {s.name}
              </p>
              <p className="mt-[3px] text-[11px] font-semibold tabular-nums text-[#15633a]">
                {t ? `${rupees(t[s.key])} · ${share(t[s.key], t.total)} of ${rupees(t.total)}` : "—"}
              </p>
              {usedLine[s.key] && <p className="mt-[3px] text-[8px] font-medium leading-[1.45] text-[#334155]">{usedLine[s.key]}</p>}
              <p className="mt-[3px] text-[8px] leading-[1.45] text-[#6c7587]">{WHAT[s.key]}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Day by day, and the share of each service ── */}
      <div className="mt-[14px] grid gap-[14px] xl:grid-cols-[1.7fr_1fr]">
        <section className={`${panel} flex flex-col`} style={ringShadow}>
          <PanelHeader
            icon={BarChart3}
            title="Day-wise cost by service"
            sub={
              chartSource
                ? `${dayLabel(chartSource.from)} – ${dayLabel(chartSource.to)}${comparing ? " · the day chosen beside the day next to it" : ""} · hover a day for every service`
                : undefined
            }
          />
          {/* Legend: always, above the plot (the hues alone never carry the names) */}
          <div className="flex flex-wrap gap-x-[12px] gap-y-[4px] px-[14px] pt-[10px]">
            {chartSeries.map((s) => (
              <span key={s.key} className="flex items-center gap-[5px] text-[8px] font-semibold text-[#334155]">
                <span className="h-[9px] w-[9px] rounded-[2px]" style={{ backgroundColor: s.color }} />
                {s.name}
              </span>
            ))}
          </div>
          {/* (the plot takes the panel's height: no empty band under it when the column beside is taller) */}
          <div className="min-h-[260px] flex-1 px-[10px] pb-[6px] pt-[6px]">
            {stackRows.length > 0 && (chartSource?.totals.total || 0) > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stackRows} margin={{ top: 22, right: 14, left: 4, bottom: 0 }} barCategoryGap="28%">
                  <CartesianGrid stroke="#eef0f4" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#68758d" }} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10, fill: "#68758d" }} tickLine={false} axisLine={false} width={52} tickFormatter={(v: number) => capRupees(v)} />
                  <Tooltip content={<CostTooltip rows={byLabel} series={chartSeries} />} cursor={{ fill: "rgba(21,99,58,0.05)", radius: 6 }} />
                  {chartSeries.map((s) => (
                    <Bar key={s.key} dataKey={s.key} name={s.name} stackId="cost" fill={s.color} maxBarSize={24} shape={segmentFor(s.key, capTotals)} isAnimationActive={false} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className={`grid h-full place-items-center ${mutedText}`}>{spin ? "Loading…" : "No cost in this period."}</p>
            )}
          </div>
          {/* Two days compared: each service, the day chosen (its colour) against the other (gray), and the change */}
          {compare && (
            <div className="border-t border-[#eef0f4] px-[14px] pb-[12px] pt-[10px]">
              <div className="mb-[8px] flex flex-wrap items-center justify-between gap-[8px]">
                <p className="text-[8.5px] font-bold text-[#15633a]">
                  Service by service · {dayLabel(compare.chosen.day)} vs {dayLabel(compare.other.day)}
                  {compare.other.day === today ? " (so far today)" : ""}
                </p>
                <p className="text-[8.5px] font-semibold tabular-nums text-[#334155]">
                  {rupees(compare.chosen.total)} vs {rupees(compare.other.total)} · {change(compare.chosen.total, compare.other.total)}
                </p>
              </div>
              <div className="space-y-[7px]">
                {compare.rows.map((s) => {
                  const a = compare.chosen[s.key] || 0;
                  const b = compare.other[s.key] || 0;
                  return (
                    <div key={s.key} className="grid grid-cols-[minmax(0,120px)_1fr_auto] items-center gap-[10px]">
                      <span className="flex min-w-0 items-center gap-[5px] text-[8px] font-semibold text-[#334155]">
                        <span className="h-[8px] w-[8px] shrink-0 rounded-[2px]" style={{ backgroundColor: s.color }} />
                        <span className="truncate">{s.name}</span>
                      </span>
                      <div className="space-y-[3px]">
                        <div className="h-[6px] rounded-full bg-[#f1f5f9]">
                          <div className="h-full rounded-full" style={{ width: `${(a / compare.max) * 100}%`, backgroundColor: s.color }} />
                        </div>
                        <div className="h-[6px] rounded-full bg-[#f1f5f9]">
                          <div className="h-full rounded-full bg-[#cbd5e1]" style={{ width: `${(b / compare.max) * 100}%` }} />
                        </div>
                      </div>
                      <span className="whitespace-nowrap text-right text-[8px] tabular-nums text-[#6c7587]">
                        <span className="font-semibold text-[#0f172a]">{rupees(a)}</span> · {rupees(b)} · {change(a, b)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-[8px] flex items-center gap-[12px] text-[7.5px] text-[#6c7587]">
                <span className="flex items-center gap-[4px]">
                  <span className="h-[6px] w-[14px] rounded-full bg-[#15633a]" /> {dayLabel(compare.chosen.day)} (chosen) — in each service&apos;s colour
                </span>
                <span className="flex items-center gap-[4px]">
                  <span className="h-[6px] w-[14px] rounded-full bg-[#cbd5e1]" /> {dayLabel(compare.other.day)}
                </span>
              </p>
            </div>
          )}
        </section>

        <div className="flex flex-col gap-[14px]">
          <section className={panel} style={ringShadow}>
            <PanelHeader icon={PieChart} iconBg="bg-[#2f8a4c]" title="Share by service" sub={t ? `${rupees(t.total)} in all` : undefined} />
            <div className="space-y-[9px] px-[14px] py-[12px]">
              {ranked.map((s) => (
                <div key={s.key}>
                  <div className="mb-[3px] flex items-center justify-between gap-[8px] text-[8.5px] font-semibold text-[#334155]">
                    <span className="flex min-w-0 items-center gap-[5px]">
                      <span className="h-[8px] w-[8px] shrink-0 rounded-[2px]" style={{ backgroundColor: s.color }} />
                      <span className="truncate">{s.name}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-[#0f172a]">
                      {rupees(t?.[s.key] || 0)} <span className="text-[#6c7587]">· {share(t?.[s.key] || 0, t?.total || 0)}</span>
                    </span>
                  </div>
                  <div className="h-[7px] overflow-hidden rounded-full bg-[#f1f5f9]">
                    <div className="h-full rounded-full" style={{ width: `${((t?.[s.key] || 0) / rankMax) * 100}%`, backgroundColor: s.color }} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className={panel} style={ringShadow}>
            <PanelHeader icon={Globe} title="Where it went" sub="The website chatbot and the AI phone calls" />
            <div className="grid grid-cols-2 gap-[8px] px-[14px] py-[12px]">
              {(
                [
                  [
                    Globe,
                    "Website chatbot",
                    data?.sources.website,
                    u ? `${u.website.calls} voice call${u.website.calls === 1 ? "" : "s"} · ${u.website.minutes} min, and the typed chat` : "",
                    data?.sourceSplit?.website,
                  ],
                  [PhoneCall, "AI phone calls", data?.sources.phone, u ? `${u.plivo.calls} call${u.plivo.calls === 1 ? "" : "s"} · ${u.plivo.minutes} min (with Plivo)` : "", data?.sourceSplit?.phone],
                ] as [typeof Globe, string, number | undefined, string, CostSplitInr | undefined][]
              ).map(([Icon, label, inr, note, split]) => (
                <div key={label} className="rounded-[8px] border border-[#e4e7eb] bg-[#f8fafc] px-[10px] py-[8px]">
                  <p className="flex items-center gap-[4px] text-[7.5px] font-bold uppercase tracking-wide text-[#6c7587]">
                    <Icon className="h-[10px] w-[10px]" /> {label}
                  </p>
                  <p className="mt-[3px] text-[15px] font-semibold tabular-nums text-[#15633a]">{inr === undefined ? "—" : rupees(inr)}</p>
                  <p className="mt-[1px] text-[7px] text-[#6c7587]">{note}</p>
                  {/* What it was made of, service by service (the ones with a cost, the largest first) */}
                  {split && (
                    <div className="mt-[6px] space-y-[2px] border-t border-[#e4e7eb] pt-[5px]">
                      {SERIES.filter((s) => (split[s.key] || 0) > 0)
                        .sort((a, b) => (split[b.key] || 0) - (split[a.key] || 0))
                        .map((s) => (
                          <p key={s.key} className="flex items-center justify-between gap-[6px] text-[7.5px] font-semibold text-[#334155]">
                            <span className="flex min-w-0 items-center gap-[4px]">
                              <span className="h-[6px] w-[6px] shrink-0 rounded-[2px]" style={{ backgroundColor: s.color }} />
                              <span className="truncate">{s.name}</span>
                            </span>
                            <span className="shrink-0 tabular-nums text-[#0f172a]">{rupees(split[s.key] || 0)}</span>
                          </p>
                        ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* ── What each service did, at what rate, for how much ── */}
      <section className={`mt-[14px] ${panel}`} style={ringShadow}>
        <PanelHeader icon={TableProperties} title="Usage & rates" sub={data ? `This period · every rate in ₹ (dollar prices at ₹${data.usdInr} per US$ today)` : undefined} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <thead>
              <tr className="h-[30px] bg-[#15633a]">
                {["Service", "What it does", "Used in this period", "Rate (₹)", "Cost"].map((h, i) => (
                  <th key={h} className={`whitespace-nowrap px-[12px] text-[7.5px] font-bold uppercase tracking-wide text-white ${i === 4 ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0ec] text-[8.5px]">
              {series.map((s) => (
                <tr key={s.key} className="align-top hover:bg-slate-50/80">
                  <td className="whitespace-nowrap px-[12px] py-[8px] font-bold text-[#15633a]">
                    <span className="flex items-center gap-[5px]">
                      <span className="h-[8px] w-[8px] rounded-[2px]" style={{ backgroundColor: s.color }} />
                      {s.name}
                    </span>
                    {s.key === "openai" && r?.openai.model && <span className="mt-[2px] block text-[7px] font-semibold text-[#6c7587]">{r.openai.model}</span>}
                  </td>
                  <td className="max-w-[240px] px-[12px] py-[8px] text-[#334155]">{WHAT[s.key]}</td>
                  <td className="max-w-[260px] px-[12px] py-[8px] text-[#334155]">
                    {s.key === "openai" && u ? (
                      <>
                        {amount(u.openai.tokensIn)} tokens read ({amount(u.openai.tokensCached)} cached) · {amount(u.openai.tokensOut)} written
                        {u.openai.replies ? ` · ${amount(u.openai.replies)} replies` : ""}
                      </>
                    ) : (
                      usedLine[s.key]
                    )}
                  </td>
                  <td className="max-w-[300px] px-[12px] py-[8px] text-[#334155]">{rateLine[s.key]}</td>
                  <td className="whitespace-nowrap px-[12px] py-[8px] text-right font-bold tabular-nums text-[#15633a]">{rupees(t?.[s.key] || 0)}</td>
                </tr>
              ))}
              {t && (
                <tr className="bg-[#f8fafc] font-bold">
                  <td className="px-[12px] py-[8px] text-[#15633a]" colSpan={4}>
                    Total
                  </td>
                  <td className="px-[12px] py-[8px] text-right tabular-nums text-[#15633a]">{rupees(t.total)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className={`px-[14px] py-[8px] ${mutedText}`}>
          OpenAI&apos;s rate shown is for the model in use now{r?.openai.model ? ` (${r.openai.model})` : ""}; every reply was priced at the model it
          used, so days on another model cost at that model&apos;s rate.
        </p>
      </section>

      <div className="mt-[14px] grid gap-[14px] xl:grid-cols-2">
        {/* ── In plain words: what a minute, a reply, a thousand tokens cost ── */}
        <section className={panel} style={ringShadow}>
          <PanelHeader icon={BookOpen} title="Quick guide" sub="What things cost, in plain words" />
          <div className="space-y-[7px] px-[14px] py-[12px] text-[8.5px] leading-snug text-[#334155]">
            {callMinute && (
              <p>
                <b className="text-[#15633a]">1 minute of a website voice call ≈ {rupees(callMinute.listen + callMinute.voice + (callMinute.think || 0))}</b>
                {" "}— listening {rupees(callMinute.listen)} (Deepgram) + Organic Mitra speaking about {CHARS_PER_CALL_MINUTE} characters {rupees(callMinute.voice)} (ElevenLabs)
                {callMinute.think !== null ? ` + about ${REPLIES_PER_CALL_MINUTE} replies ${rupees(callMinute.think)} (OpenAI)` : " + her replies (OpenAI)"}. A phone call adds
                Plivo{r?.plivo.perMin !== null && r?.plivo.perMin !== undefined ? ` (about ${rate(r.plivo.perMin)} a minute)` : ""}.
              </p>
            )}
            <p>
              <b className="text-[#15633a]">1 reply from Organic Mitra</b> ≈ {data?.perReply !== null && data?.perReply !== undefined ? rupees(data.perReply) : "— (counted from 26 Nov)"} on average
              (OpenAI). Each reply reads her rules, the knowledge for the question and the conversation, so most of the tokens are read, not written.
            </p>
            {r && (
              <p>
                <b className="text-[#15633a]">Tokens</b>: a token is a small piece of a word (about ¾ of an English word; Hindi takes more per word).
                1,000 tokens read cost {rate(r.openai.inPer1M / 1000)}, 1,000 written {rate(r.openai.outPer1M / 1000)}; tokens read again soon after
                (cached) cost only {rate(r.openai.cachedPer1M / 1000)} per 1,000.
              </p>
            )}
            {r && (
              <p>
                <b className="text-[#15633a]">Voice</b>: about 1,000 characters is a minute of Organic Mitra speaking — {rate(r.elevenlabs.ttsPer1KChars)} on ElevenLabs,{" "}
                {rate(r.sarvam.ttsPer1KChars)} on Sarvam. <b className="text-[#15633a]">Listening</b>: {rate(r.deepgram.perMin)} a minute (Deepgram), and{" "}
                {rate(r.sarvam.sttPerMin)} a minute when Sarvam listens again.
              </p>
            )}
            <p className="text-[#6c7587]">Each visitor&apos;s own cost is in Chat Visitors (AI Cost).</p>
          </div>
        </section>

        {/* ── How exact it is ── */}
        <section className={panel} style={ringShadow}>
          <PanelHeader icon={BadgeCheck} iconBg="bg-[#23714a]" title="How exact is this?" sub="What is counted exactly, and what can differ" />
          <ul className="space-y-[6px] px-[14px] py-[12px] text-[8.5px] leading-snug text-[#334155]">
            <li>
              <b className="text-[#23714a]">Exact — Plivo:</b> the amount Plivo charged for each call (in rupees at that day&apos;s rate).
            </li>
            <li>
              <b className="text-[#23714a]">Exact amounts:</b> every token (as OpenAI reports it), every second heard and every character spoken is counted as it
              happens, chat by chat.
            </li>
            <li>
              <b className="text-[#a16207]">Prices are the services&apos; public rates:</b> OpenAI&apos;s matches its bill (within a few percent). Deepgram and
              Sarvam match if your plan has these rates. ElevenLabs on a monthly plan is really the plan&apos;s fee — the characters use up its quota (see
              Credits below).
            </li>
            <li>
              <b className="text-[#a16207]">Not counted:</b> the AI Training search (a few paise a day), and the cost before 17 Nov 2026, when counting began.
            </li>
            <li>
              <b className="text-[#c62828]">Not included:</b> GST (18%), and the bank&apos;s foreign-exchange charge (about 2–3.5%) on the services billed in
              dollars (OpenAI, Deepgram, ElevenLabs, Plivo) — the bank statement can be about 20% more for those.
            </li>
          </ul>
        </section>
      </div>

      {/* ── Credits and balances, as each service reports them ── */}
      <section className={`mt-[14px] ${panel}`} style={ringShadow}>
        <PanelHeader icon={KeyRound} title="Credits & balances" sub="As each service reports them now (Service Keys & Credits)" />
        <div className="grid gap-[8px] px-[14px] py-[12px] md:grid-cols-2 xl:grid-cols-5">
          {credits === null && <p className={mutedText}>Loading…</p>}
          {credits?.length === 0 && <p className={mutedText}>Couldn&apos;t read the services&apos; credits.</p>}
          {(credits || []).map((c) => (
            <div key={c.id} className={`rounded-[8px] border px-[10px] py-[8px] ${STATE_TONE[c.credits.state] || STATE_TONE.unknown}`}>
              <p className="text-[8.5px] font-bold">{c.name}</p>
              <p className="mt-[3px] text-[8px] font-medium leading-snug">{c.credits.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Day by day, in numbers (the chart's table view) ── */}
      <section className={`mt-[14px] ${panel}`} style={ringShadow}>
        <PanelHeader icon={TableProperties} title="Day-wise breakdown" sub="Every day of the period, by service (₹)" />
        <div className="max-h-[320px] overflow-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="sticky top-0">
              <tr className="h-[30px] bg-[#15633a]">
                {["Date", ...series.map((s) => s.name), "Total"].map((h, i) => (
                  <th key={h} className={`whitespace-nowrap px-[12px] text-[7.5px] font-bold uppercase tracking-wide text-white ${i ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0ec] text-[8.5px]">
              {[...(data?.days || [])].reverse().map((d) => (
                <tr key={d.day} className="h-[28px] hover:bg-slate-50/80">
                  <td className="whitespace-nowrap px-[12px] font-semibold text-[#334155]">
                    {new Date(`${d.day}T00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" })}
                  </td>
                  {series.map((s) => (
                    <td key={s.key} className={`px-[12px] text-right tabular-nums ${d[s.key] ? "text-[#334155]" : "text-[#cbd5e1]"}`}>
                      {d[s.key] ? rupees(d[s.key]) : "—"}
                    </td>
                  ))}
                  <td className="px-[12px] text-right font-bold tabular-nums text-[#15633a]">{rupees(d.total)}</td>
                </tr>
              ))}
              {t && (
                <tr className="h-[30px] bg-[#f8fafc] font-bold">
                  <td className="px-[12px] text-[#15633a]">Total</td>
                  {series.map((s) => (
                    <td key={s.key} className="px-[12px] text-right tabular-nums text-[#15633a]">
                      {rupees(t[s.key])}
                    </td>
                  ))}
                  <td className="px-[12px] text-right tabular-nums text-[#15633a]">{rupees(t.total)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── The chats and calls that cost the most ── */}
      <section className={`mt-[14px] ${panel}`} style={ringShadow}>
        <PanelHeader icon={Trophy} iconBg="bg-[#2f8a4c]" title="Costliest chats & calls" sub="Their AI services in this period (Plivo is per call, in the day's figure)" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="h-[30px] bg-[#15633a]">
                {["Visitor", "Where", "OpenAI", "Deepgram", "Sarvam", "Voice (ElevenLabs / Cartesia)", "Total", ""].map((h, i) => (
                  <th key={`${h}${i}`} className={`whitespace-nowrap px-[12px] text-[7.5px] font-bold uppercase tracking-wide text-white ${i >= 2 ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0ec] text-[8.5px]">
              {(data?.top || []).length === 0 && (
                <tr>
                  <td colSpan={8} className={`py-[18px] text-center ${mutedText}`}>
                    {spin ? "Loading…" : "No chats with a cost in this period."}
                  </td>
                </tr>
              )}
              {(data?.top || []).map((c) => (
                <tr key={c.sessionId} className="h-[32px] hover:bg-slate-50/80">
                  <td className="px-[12px]">
                    <span className="block font-bold text-[#15633a]">{c.name}</span>
                    <span className="block text-[7px] text-[#6c7587]">{c.phone || c.ip || "—"}</span>
                  </td>
                  <td className="whitespace-nowrap px-[12px] font-semibold text-[#334155]">{c.source === "phone" ? "Phone call" : "Website"}</td>
                  {(["openai", "deepgram", "sarvam", "elevenlabs"] as CostService[]).map((k) => {
                    // (her voice: ElevenLabs and Cartesia together)
                    const inr = k === "elevenlabs" ? (c.elevenlabs || 0) + (c.cartesia || 0) : c[k];
                    return (
                      <td key={k} className={`px-[12px] text-right tabular-nums ${inr ? "text-[#334155]" : "text-[#cbd5e1]"}`}>
                        {inr ? rupees(inr) : "—"}
                      </td>
                    );
                  })}
                  <td className="px-[12px] text-right font-bold tabular-nums text-[#15633a]">{rupees(c.total)}</td>
                  <td className="px-[12px] text-right">
                    {c.chatId && (
                      <Link
                        href={`/chatbot/conversations?id=${c.chatId}`}
                        title="Open the conversation"
                        className="inline-grid h-[22px] w-[22px] place-items-center rounded-[5px] border border-[#15633a]/25 bg-[#15633a]/10 text-[#15633a] hover:bg-[#15633a]/20"
                      >
                        <Eye className="h-[11px] w-[11px]" />
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
