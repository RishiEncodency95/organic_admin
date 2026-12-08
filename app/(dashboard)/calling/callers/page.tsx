"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import {
  ArrowRight,
  BrainCircuit,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Eye,
  Mic,
  Phone,
  PhoneForwarded,
  PhoneIncoming,
  PhoneOutgoing,
  RefreshCw,
  Search,
  Trash2,
  UserRoundX,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import typography from "../../pages/PagesTypography.module.css";
import { callersApi, type Caller, type CallerCounts, type CallerDetail, type CallerFilter } from "@/lib/callingApi";
import DateRangeFilter, { rangeLabel, resolveRange, type DateRange } from "@/components/chatbot/DateRangeFilter";
import CallerModal from "./CallerModal";

/*
 * AI Calling → Callers: everyone Organic Mitra has talked with on the phone, one row per number (as Chat Visitors is for the
 * website chat): their name, their calls in and out, the last one, and whether Organic Mitra remembers them. The team can make
 * her forget a caller (on their next call she asks their name again; the call details and recordings stay) or delete all
 * of their data (calls, recordings — from Plivo too — and conversations).
 */

const NAVY = "#15633a";
const ORANGE = "#2f8a4c";
const RING_SHADOW = "rgba(0, 0, 0, 0.02) 0px 1px 3px 0px, rgba(27, 31, 35, 0.15) 0px 0px 0px 1px";
const PER_PAGE = 10;

const fmt = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) : "—";

const ago = (iso?: string) => {
  if (!iso) return "";
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} hr ago`;
  const d = Math.round(m / 1440);
  return d === 1 ? "Yesterday" : `${d} days ago`;
};

const duration = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`);
/** "+91 98765 43210" for an Indian mobile, the digits as they are otherwise */
const phoneOf = (customer: string) => (/^[6-9]\d{9}$/.test(customer) ? `+91 ${customer.slice(0, 5)} ${customer.slice(5)}` : customer);
const displayName = (c: Pick<Caller, "name" | "customer">) => c.name || `Caller XXXXXX${c.customer.slice(-4)}`;
const initials = (c: Pick<Caller, "name">) =>
  c.name
    ? c.name
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "C";
const AVATARS = ["bg-[#15633a]", "bg-[#2f8a4c]", "bg-[#166b40]", "bg-[#15633a]"];
const avatarOf = (key: string) => AVATARS[[...key].reduce((h, ch) => h + ch.charCodeAt(0), 0) % AVATARS.length];

/* ── KPI cards (as on Chat Visitors) ── */
const KPI: { key: keyof CallerCounts; filter?: CallerFilter; title: string; footer: string; icon: LucideIcon; tone: string; tint: string; border: string; num: string }[] = [
  { key: "all", filter: "all", title: "TOTAL CALLERS", footer: "View all callers", icon: UsersRound, tone: "bg-[#ebf6ee] text-[#15633a] ring-[#cfe9d6]", tint: "#d6e2f5", border: "#c6e2cd", num: NAVY },
  { key: "inbound", filter: "inbound", title: "CALLED US (INBOUND)", footer: "View inbound callers", icon: PhoneIncoming, tone: "bg-emerald-50 text-emerald-700 ring-emerald-200", tint: "#c9f5d9", border: "#a7e8be", num: "#15803d" },
  { key: "outbound", filter: "outbound", title: "WE CALLED (OUTBOUND)", footer: "View outbound callers", icon: PhoneOutgoing, tone: "bg-[#e8f5ec] text-[#166b40] ring-[#bfe0c8]", tint: "#d3ecd9", border: "#b9dcc3", num: "#166b40" },
  { key: "known", filter: "known", title: "ORGANIC MITRA REMEMBERS", footer: "Greeted by name next time", icon: BrainCircuit, tone: "bg-[#fdf6e3] text-[#15633a] ring-[#f6d27a]", tint: "#ffdcbf", border: "#f6d27a", num: "#15633a" },
  { key: "today", filter: "today", title: "CALLED TODAY", footer: "Last call today", icon: CalendarClock, tone: "bg-[#fdf6e3] text-[#15633a] ring-[#f6d27a]", tint: "#ffdcbf", border: "#f6d27a", num: "#15633a" },
  { key: "leads", title: "CALLBACK LEADS", footer: "Asked for a call back", icon: PhoneForwarded, tone: "bg-rose-50 text-rose-700 ring-rose-200", tint: "#fecdd3", border: "#fda4af", num: "#be123c" },
];

const FILTER_OPTIONS: { value: CallerFilter; label: string }[] = [
  { value: "all", label: "All Callers" },
  { value: "inbound", label: "Called Us" },
  { value: "outbound", label: "We Called" },
  { value: "known", label: "Organic Mitra Remembers" },
  { value: "today", label: "Called Today" },
];

const DirectionPill = ({ c }: { c: Pick<Caller, "inbound" | "outbound"> }) => (
  <span className="flex flex-nowrap gap-[4px] whitespace-nowrap">
    {c.inbound > 0 && (
      <span className="inline-flex h-[20px] shrink-0 items-center gap-[3px] whitespace-nowrap rounded-[4px] border border-[#a5d6a7] bg-[#e8f5e9] px-[6px] text-[7px] font-bold text-[#23714a] shadow-xs">
        <PhoneIncoming className="h-[10px] w-[10px]" /> In {c.inbound}
      </span>
    )}
    {c.outbound > 0 && (
      <span className="inline-flex h-[20px] shrink-0 items-center gap-[3px] whitespace-nowrap rounded-[4px] border border-[#b9dcc3] bg-[#e8f5ec] px-[6px] text-[7px] font-bold text-[#166b40] shadow-xs">
        <PhoneOutgoing className="h-[10px] w-[10px]" /> Out {c.outbound}
      </span>
    )}
  </span>
);

const MemoryPill = ({ known }: { known: boolean }) =>
  known ? (
    <span className="inline-flex h-[20px] items-center gap-[4px] rounded-[4px] border border-[#f6d27a] bg-[#fdf6e3] px-[7px] text-[7px] font-bold text-[#15633a] shadow-xs">
      <BrainCircuit className="h-[10px] w-[10px]" /> Remembers
    </span>
  ) : (
    <span className="inline-flex h-[20px] items-center rounded-[4px] border border-[#cbd5e1] bg-[#f1f5f9] px-[7px] text-[7px] font-bold text-[#475569] shadow-xs">Forgotten</span>
  );

const iconBtn = "flex h-[25px] w-[25px] items-center justify-center rounded-[6px] border backdrop-blur-md transition-all disabled:cursor-not-allowed disabled:opacity-35";
const confirmColors = { confirmButtonColor: NAVY, cancelButtonColor: "#94a3b8" };

export default function CallersPage() {
  const [callers, setCallers] = useState<Caller[]>([]);
  const [counts, setCounts] = useState<CallerCounts>({ all: 0, inbound: 0, outbound: 0, known: 0, today: 0, leads: 0 });
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CallerFilter>("all");
  // The period: Today, Yesterday, Last 7 days, This month, Custom… (All time unless chosen)
  const [range, setRange] = useState<DateRange>({ key: "all" });
  const inPeriod = range.key !== "all";
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [detail, setDetail] = useState<CallerDetail | null>(null);
  const [busy, setBusy] = useState(false);
  // View: the caller's full details, their cost and calls, in a modal
  const [viewing, setViewing] = useState(false);

  // Search waits for the typing to pause
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  // Loading = the list on screen is not for the current search / filter / refresh yet
  const listKey = `${query}|${filter}|${JSON.stringify(range)}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = loadedKey !== listKey;

  useEffect(() => {
    let cancelled = false;
    callersApi
      .list({ search: query, filter, ...resolveRange(range) })
      .then((r) => {
        if (cancelled) return;
        setCallers(r.callers);
        setCounts(r.counts);
        setError("");
      })
      .catch((e: Error) => !cancelled && setError(e.message || "Could not load callers"))
      .finally(() => !cancelled && setLoadedKey(listKey));
    return () => {
      cancelled = true;
    };
  }, [query, filter, range, listKey]);

  const reload = () => setReloadKey((k) => k + 1);

  // The details panel shows the selected caller, or the first one in the list
  const selected = useMemo(() => callers.find((c) => c.customer === selectedKey) ?? callers[0] ?? null, [callers, selectedKey]);
  const detailKey = selected ? `${selected.customer}|${reloadKey}` : "";
  const [detailLoadedKey, setDetailLoadedKey] = useState("");
  const detailLoading = Boolean(selected) && detailLoadedKey !== detailKey;

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    callersApi
      .get(selected.customer)
      .then((d) => !cancelled && setDetail(d))
      .catch(() => !cancelled && setDetail(null))
      .finally(() => !cancelled && setDetailLoadedKey(detailKey));
    return () => {
      cancelled = true;
    };
  }, [selected, detailKey]);

  const pageCount = Math.max(1, Math.ceil(callers.length / PER_PAGE));
  const current = Math.min(page, pageCount);
  const rows = callers.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  // Ticked in the list (by number), for deleting several at once
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  const allTicked = rows.length > 0 && rows.every((c) => ticked.has(c.customer));
  const tick = (customer: string) =>
    setTicked((was) => {
      const next = new Set(was);
      if (next.has(customer)) next.delete(customer);
      else next.add(customer);
      return next;
    });
  const tickAll = () =>
    setTicked((was) => {
      const next = new Set(was);
      for (const c of rows) {
        if (allTicked) next.delete(c.customer);
        else next.add(c.customer);
      }
      return next;
    });

  const toast = (title: string, icon: "success" | "error" = "success") => Swal.fire({ toast: true, position: "bottom", icon, title, showConfirmButton: false, timer: 2400 });

  const run = useCallback(async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      toast(done);
      setReloadKey((k) => k + 1);
    } catch (e) {
      toast((e as Error).message || "Something went wrong", "error");
    } finally {
      setBusy(false);
    }
  }, []);

  const forget = async (c: Caller) => {
    const res = await Swal.fire({
      title: `Make Organic Mitra forget ${displayName(c)}?`,
      html: `On their next call Organic Mitra treats <b>${phoneOf(c.customer)}</b> as a new caller and asks their name again. Their call details, recordings and conversations stay here for the team.`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Forget Caller",
      ...confirmColors,
      confirmButtonColor: ORANGE,
    });
    if (res.isConfirmed) run(() => callersApi.forget(c.customer), "Organic Mitra will ask their name again");
  };

  const remove = async (c: Caller) => {
    const res = await Swal.fire({
      title: `Delete data of ${displayName(c)}?`,
      html:
        `Deletes the calls of <b>${phoneOf(c.customer)}</b> and their conversations with Organic Mitra. On their next call she asks their name again. This cannot be undone.` +
        (c.recordings
          ? `<br/><br/>They have <b>${c.recordings}</b> call recording${c.recordings === 1 ? "" : "s"}. Tick below to delete ${c.recordings === 1 ? "it" : "them"} too (from Plivo as well); left unticked, the calls with a recording stay, with ${c.recordings === 1 ? "it" : "them"}, in Call Recordings.` +
            // Their recordings: deleted only when ticked (a plain checkbox in the dialog's own colours, above the buttons)
            `<label style="display:flex;align-items:center;justify-content:center;gap:9px;margin-top:16px;cursor:pointer;font-size:14px;font-weight:700;color:inherit">` +
            `<input id="caller-delete-recordings" type="checkbox" style="width:17px;height:17px;margin:0;cursor:pointer;accent-color:#c62828" />` +
            `Also delete the call recording${c.recordings === 1 ? "" : "s"} (from Plivo too)</label>`
          : ""),
      icon: "warning",
      preConfirm: () => (document.getElementById("caller-delete-recordings") as HTMLInputElement | null)?.checked === true,
      showCancelButton: true,
      confirmButtonText: "Delete",
      ...confirmColors,
      confirmButtonColor: "#c62828",
    });
    if (!res.isConfirmed) return;
    setViewing(false);
    const withRecordings = !c.recordings || res.value === true;
    if (selectedKey === c.customer) setSelectedKey(null);
    run(
      async () => {
        const r = await callersApi.remove(c.customer, withRecordings);
        if (r.recordingsKept) toast(`${r.recordingsKept} recording(s) couldn't be deleted from Plivo`, "error");
      },
      withRecordings ? "Caller's data deleted" : "Deleted — the calls with a recording are kept"
    );
  };

  // The ticked callers' data, at once (their recordings only when ticked in the dialog)
  const removeTicked = async () => {
    const chosen = callers.filter((c) => ticked.has(c.customer));
    if (!chosen.length) return;
    const n = chosen.length;
    const recordings = chosen.reduce((sum, c) => sum + (c.recordings || 0), 0);
    const res = await Swal.fire({
      title: `Delete data of ${n} caller${n === 1 ? "" : "s"}?`,
      html:
        `Deletes the calls of the <b>${n}</b> ticked caller${n === 1 ? "" : "s"} and their conversations with Organic Mitra. On their next call she asks their name again. This cannot be undone.` +
        (recordings
          ? `<br/><br/>They have <b>${recordings}</b> call recording${recordings === 1 ? "" : "s"} in all. Tick below to delete ${recordings === 1 ? "it" : "them"} too (from Plivo as well); left unticked, the calls with a recording stay, with ${recordings === 1 ? "it" : "them"}.` +
            `<label style="display:flex;align-items:center;justify-content:center;gap:9px;margin-top:16px;cursor:pointer;font-size:14px;font-weight:700;color:inherit">` +
            `<input id="callers-delete-recordings" type="checkbox" style="width:17px;height:17px;margin:0;cursor:pointer;accent-color:#c62828" />` +
            `Also delete the call recordings (from Plivo too)</label>`
          : ""),
      icon: "warning",
      preConfirm: () => (document.getElementById("callers-delete-recordings") as HTMLInputElement | null)?.checked === true,
      showCancelButton: true,
      confirmButtonText: `Delete ${n}`,
      ...confirmColors,
      confirmButtonColor: "#c62828",
    });
    if (!res.isConfirmed) return;
    const withRecordings = !recordings || res.value === true;
    setViewing(false);
    if (selectedKey && ticked.has(selectedKey)) setSelectedKey(null);
    await run(
      async () => {
        const r = await callersApi.removeMany(
          chosen.map((c) => c.customer),
          withRecordings
        );
        if (r.recordingsKept) toast(`${r.recordingsKept} recording(s) couldn't be deleted from Plivo`, "error");
      },
      `${n} caller${n === 1 ? "" : "s"} deleted${withRecordings ? "" : " — the calls with a recording are kept"}`
    );
    setTicked(new Set());
  };

  const copyNumber = (customer: string) => navigator.clipboard?.writeText(phoneOf(customer)).then(() => toast("Number copied"));

  const clearFilters = () => {
    setSearch("");
    setFilter("all");
    setPage(1);
  };

  return (
    <div className={`${typography.pages} min-h-[calc(100vh-100px)] w-full bg-white text-[#172f22]`}>
      <div className="flex min-h-full flex-col px-[18px] pb-[16px] pt-[14px]">
        {/* ── Header ── */}
        <div className="mb-[14px] flex flex-wrap items-start justify-between gap-[10px] border-b-[2px] border-[#22804b] pb-[10px]">
          <div>
            <h1 className="text-[19px] font-bold leading-[1.15] tracking-[-0.018em] text-[#15633a]">Caller History</h1>
            <p className="mt-0.5 text-[9px] font-medium text-[#6c7587]">
              Everyone Organic Mitra has talked with on the phone — their calls in and out, what she remembers, and controls to make her forget a caller or delete their data.
            </p>
          </div>
          <div className="flex items-center gap-[10px]">
            <button
              type="button"
              onClick={reload}
              className="flex h-[30px] items-center gap-[5px] rounded-[6px] border border-[#cfe9d6] bg-[#ebf6ee] px-[14px] text-[8.5px] font-semibold text-[#15633a] shadow-sm transition hover:bg-[#e2eaf6]"
            >
              <RefreshCw className={`h-[12px] w-[12px] ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
            <Link
              href="/calling/calls"
              className="flex h-[30px] items-center gap-[5px] rounded-[6px] bg-[#2f8a4c] px-[14px] text-[8.5px] font-semibold text-white shadow-[0_5px_12px_rgba(47,138,76,0.3)] transition hover:bg-[#15633a]"
            >
              Call Details <ArrowRight className="h-[12px] w-[12px]" />
            </Link>
          </div>
        </div>

        {/* ── The period (28 Nov 2026): who called when — Today, Yesterday, Last 7 days, This month, Custom… ── */}
        <div className="mb-[10px] flex flex-wrap items-center justify-between gap-[8px]">
          <DateRangeFilter value={range} onChange={setRange} />
          <span className="text-[8.5px] font-semibold text-[#6c7587]">{inPeriod ? `Callers with a call: ${rangeLabel(range)}` : "All time"}</span>
        </div>

        {/* ── KPI cards ── */}
        <div className="mb-[12px] grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          {KPI.map((kpi) => {
            // (in a period: "called today" becomes the callers new in it — their first call ever was then)
            const k = inPeriod && kpi.key === "today" ? { ...kpi, key: "newCallers" as const, filter: undefined, title: "NEW CALLERS", footer: "First call in this period" } : kpi;
            const Icon = k.icon;
            const active = k.filter && filter === k.filter && k.key !== "all";
            return (
              <button
                key={k.key}
                type="button"
                onClick={() => {
                  if (!k.filter) return;
                  setFilter(k.filter);
                  setPage(1);
                }}
                className={`group relative flex h-[82px] flex-col overflow-hidden rounded-[10px] border p-1.5 !pb-4.5 text-left transition-all hover:translate-y-[-1px] ${active ? "ring-2 ring-[#2f8a4c]" : ""} ${
                  k.filter ? "cursor-pointer" : "cursor-default"
                }`}
                style={{ background: `linear-gradient(135deg, #ffffff 0%, #ffffff 42%, ${k.tint} 100%)`, borderColor: k.border, boxShadow: RING_SHADOW }}
              >
                <span className="flex items-start gap-1.5">
                  <span className={`grid h-[24px] w-[24px] shrink-0 place-items-center rounded-full bg-white/80 shadow-xs ring-1 ${k.tone}`}>
                    <Icon className="h-3 w-3" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[7px] !font-semibold tracking-[0.01em]" style={{ fontWeight: 600, color: "#0f172a" }}>
                      {k.title}
                    </span>
                    <span className="mt-1 block text-[16px] !font-semibold leading-none tracking-[-0.04em]" style={{ color: k.num, fontWeight: 600 }}>
                      {loading && !callers.length ? "—" : (counts[k.key] ?? 0)}
                    </span>
                  </span>
                </span>
                <span className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-center gap-1 text-[7px] font-semibold text-[#2d4a38] transition group-hover:text-[#15633a]">
                  {k.footer}
                  {k.filter && <ArrowRight className="h-2.5 w-2.5" />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid min-h-0 flex-1 items-start gap-[14px] xl:grid-cols-[minmax(0,1fr)_360px]">
          {/* ── Table ── */}
          <div className="flex min-w-0 flex-col overflow-hidden rounded-[7px] border border-[#e2e8e4] bg-white" style={{ boxShadow: RING_SHADOW }}>
            <div className="flex flex-wrap items-center gap-[8px] border-b border-[#f0f0ec] px-[16px] py-[10px]">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-[9px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 text-[#9aa0aa]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search callers by name, number or what they called about..."
                  className="h-[30px] w-full rounded-[5px] border border-[#e5e6e2] bg-white pl-[26px] pr-[9px] text-[9.5px] font-medium text-[#414b5e] outline-none placeholder:text-[#9aa0aa] focus:border-[#15633a]"
                />
              </div>
              <select
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value as CallerFilter);
                  setPage(1);
                }}
                aria-label="Filter"
                className="h-[30px] cursor-pointer rounded-[5px] border border-[#e5e6e2] bg-white px-[9px] text-[9.5px] font-medium text-[#414b5e] outline-none focus:border-[#15633a]"
              >
                {FILTER_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={clearFilters}
                disabled={!search && filter === "all"}
                className="h-[30px] rounded-[5px] border border-[#e5e6e2] bg-white px-[12px] text-[9.5px] font-semibold text-[#15633a] transition hover:border-[#15633a] disabled:opacity-40"
              >
                Clear
              </button>
              {ticked.size > 0 && (
                <>
                  <button
                    type="button"
                    onClick={removeTicked}
                    disabled={busy}
                    className="inline-flex h-[30px] items-center gap-[5px] rounded-[5px] border border-[#c62828] bg-[#c62828] px-[12px] text-[9.5px] font-semibold text-white transition hover:bg-[#a51f1f] disabled:opacity-50"
                  >
                    <Trash2 className="h-[12px] w-[12px]" /> Delete selected ({ticked.size})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTicked(new Set())}
                    className="h-[30px] rounded-[5px] border border-[#e5e6e2] bg-white px-[10px] text-[9.5px] font-semibold text-[#6c7587] transition hover:border-[#15633a]"
                  >
                    Untick all
                  </button>
                </>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left">
                <thead>
                  <tr className="h-[32px] border-b border-[#e2e8e4] bg-[#15633a]">
                    {["S.No", "Caller", "Number", "Calls", "Talked", "About", "Last Call", "Organic Mitra", "Actions"].map((h, i, all) => (
                      <th key={h} className={`whitespace-nowrap px-[12px] py-[6px] text-[7.5px] font-bold uppercase tracking-wide text-white ${i === all.length - 1 ? "text-right" : ""}`}>
                        {i === 0 ? (
                          <label className="inline-flex cursor-pointer items-center gap-[6px]">
                            <input
                              type="checkbox"
                              checked={allTicked}
                              onChange={tickAll}
                              aria-label="Tick every caller on this page"
                              className="h-[12px] w-[12px] cursor-pointer accent-[#2f8a4c]"
                            />
                            {h}
                          </label>
                        ) : (
                          h
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f0ec]">
                  {loading && !callers.length ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-[10px] text-[#6c7587]">
                        Loading callers…
                      </td>
                    </tr>
                  ) : error ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-[10px] font-semibold text-red-600">
                        {error}
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-[10px] text-[#6c7587]">
                        {search || filter !== "all" ? "No callers match these filters." : "Nobody has talked with Organic Mitra on the phone yet."}
                      </td>
                    </tr>
                  ) : (
                    rows.map((c, i) => {
                      const isSelected = selected?.customer === c.customer;
                      return (
                        <tr key={c.customer} onClick={() => setSelectedKey(c.customer)} className={`cursor-pointer transition ${isSelected ? "bg-[#fff8f2]" : "hover:bg-slate-50/80"}`}>
                          <td className="px-[12px] py-[8px] text-[8px] font-semibold text-[#6c7587]" onClick={(e) => e.stopPropagation()}>
                            <label className="inline-flex cursor-pointer items-center gap-[6px]">
                              <input
                                type="checkbox"
                                checked={ticked.has(c.customer)}
                                onChange={() => tick(c.customer)}
                                aria-label={`Tick ${phoneOf(c.customer)}`}
                                className="h-[12px] w-[12px] cursor-pointer accent-[#2f8a4c]"
                              />
                              {(current - 1) * PER_PAGE + i + 1}
                            </label>
                          </td>
                          <td className="px-[12px] py-[8px]">
                            <span className="flex min-w-[160px] items-center gap-[9px]">
                              <span className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full text-[7.5px] font-bold text-white ${avatarOf(c.customer)}`}>{initials(c)}</span>
                              <span className="min-w-0 leading-tight">
                                <span className="block truncate text-[8px] font-bold text-[#15633a]">{displayName(c)}</span>
                                <span className="block truncate text-[7px] text-[#6c7587]">{c.callback ? "Asked for a call back" : c.name ? "Name known" : "Name not given"}</span>
                              </span>
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-[12px] py-[8px]">
                            <span className="inline-flex items-center rounded-[4px] border border-[#cfe9d6] bg-[#ebf6ee] px-[6px] py-[1px] font-mono text-[7.5px] font-semibold text-[#15633a]">{phoneOf(c.customer)}</span>
                          </td>
                          <td className="whitespace-nowrap px-[12px] py-[8px]">
                            <DirectionPill c={c} />
                          </td>
                          <td className="whitespace-nowrap px-[12px] py-[8px] text-[8px] font-bold text-[#334155]">{duration(c.seconds)}</td>
                          <td className="max-w-[220px] px-[12px] py-[8px]" title={c.summary}>
                            <span className="block truncate text-[8px] font-medium text-[#334155]">{c.summary || "—"}</span>
                          </td>
                          <td className="whitespace-nowrap px-[12px] py-[8px]">
                            <span className="block text-[7.5px] font-semibold text-[#334155]">{fmt(c.lastAt)}</span>
                            <span className="block text-[7px] text-[#6c7587]">
                              {ago(c.lastAt)} · {c.lastDirection === "inbound" ? "in" : "out"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-[12px] py-[8px]">
                            <MemoryPill known={c.known} />
                          </td>
                          <td className="px-[12px] py-[8px]" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                title="View details, cost and calls"
                                onClick={() => {
                                  setSelectedKey(c.customer);
                                  setViewing(true);
                                }}
                                className={`${iconBtn} border-[#15633a]/25 bg-[#15633a]/10 text-[#15633a] shadow-[0_2px_6px_rgba(21,99,58,0.12)] hover:bg-[#15633a]/20`}
                              >
                                <Eye className="h-[12px] w-[12px]" />
                              </button>
                              <button
                                type="button"
                                title={c.known ? "Make Organic Mitra forget them (she asks their name again)" : "Organic Mitra has already forgotten them"}
                                disabled={busy || !c.known}
                                onClick={() => forget(c)}
                                className={`${iconBtn} border-green-400/30 bg-green-500/10 text-green-600 shadow-[0_2px_6px_rgba(249,115,22,0.12)] hover:bg-green-500/20`}
                              >
                                <UserRoundX className="h-[12px] w-[12px]" />
                              </button>
                              <button
                                type="button"
                                title="Delete their data (call recordings only if you tick it)"
                                disabled={busy}
                                onClick={() => remove(c)}
                                className={`${iconBtn} border-red-400/30 bg-red-500/10 text-red-600 shadow-[0_2px_6px_rgba(220,38,38,0.12)] hover:bg-red-500/20`}
                              >
                                <Trash2 className="h-[12px] w-[12px]" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8e4] bg-[#fafafa] px-[12px] py-[8px] text-[8px]">
              <span className="font-semibold text-[#5f6a7c]">
                Total Callers: {callers.length}
                {callers.length > 0 && ` (Showing ${(current - 1) * PER_PAGE + 1}–${Math.min(current * PER_PAGE, callers.length)} of ${callers.length})`}
              </span>
              <div className="flex items-center gap-[4px]">
                <button
                  type="button"
                  onClick={() => setPage(Math.max(1, current - 1))}
                  disabled={current === 1}
                  aria-label="Previous page"
                  className="flex h-[22px] w-[22px] items-center justify-center rounded-[4px] border border-[#d8dce2] bg-white text-[#334155] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPage(n)}
                    className={`flex h-[22px] min-w-[22px] items-center justify-center rounded-[4px] border px-1.5 text-[8px] font-bold transition ${
                      n === current ? "border-[#15633a] bg-[#15633a] text-white" : "border-[#d8dce2] bg-white text-[#334155] hover:bg-slate-50"
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setPage(Math.min(pageCount, current + 1))}
                  disabled={current === pageCount}
                  aria-label="Next page"
                  className="flex h-[22px] w-[22px] items-center justify-center rounded-[4px] border border-[#d8dce2] bg-white text-[#334155] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
                <span className="ml-[6px] font-semibold text-[#5f6a7c]">{PER_PAGE} / page</span>
              </div>
            </div>
          </div>

          {/* ── Caller details ── */}
          <aside className="flex min-h-0 flex-col overflow-hidden rounded-[7px] border border-[#e2e8e4] bg-white xl:sticky xl:top-2" style={{ boxShadow: RING_SHADOW }}>
            <div className="flex h-[38px] shrink-0 items-center justify-between border-b border-[#e2e8e4] bg-[#fafafa] px-[14px]">
              <h2 className="text-[10px] font-bold uppercase tracking-wide text-[#15633a]">Caller Details</h2>
              {detailLoading && <RefreshCw className="h-[12px] w-[12px] animate-spin text-[#6c7587]" />}
            </div>

            {!selected ? (
              <p className="px-[14px] py-[24px] text-center text-[9px] text-[#6c7587]">Select a caller to see their calls.</p>
            ) : (
              <>
                <div className="flex items-center gap-[10px] px-[14px] pt-[12px]">
                  <span className={`grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full text-[9px] font-bold text-white ${avatarOf(selected.customer)}`}>{initials(selected)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[9.5px] font-bold text-[#15633a]">{displayName(selected)}</p>
                    <button
                      type="button"
                      onClick={() => copyNumber(selected.customer)}
                      title="Copy number"
                      className="mt-[2px] inline-flex items-center gap-[4px] rounded-[4px] border border-[#cfe9d6] bg-[#ebf6ee] px-[6px] py-[1px] font-mono text-[7.5px] font-semibold text-[#15633a] hover:bg-[#e2eaf6]"
                    >
                      {phoneOf(selected.customer)} <Copy className="h-[10px] w-[10px]" />
                    </button>
                  </div>
                  <MemoryPill known={selected.known} />
                </div>

                <dl className="mx-[14px] mt-[10px] grid grid-cols-2 gap-[6px]">
                  {(
                    [
                      [Phone, "Calls", `${selected.calls} (${selected.answered} answered)`],
                      [Clock3, "Talked", duration(selected.seconds)],
                      [PhoneIncoming, "Called Us", String(selected.inbound)],
                      [PhoneOutgoing, "We Called", String(selected.outbound)],
                      [Mic, "Recordings", String(selected.recordings)],
                      [PhoneForwarded, "To The Team", String(selected.transfers)],
                      [CalendarClock, "First Call", fmt(selected.firstAt)],
                      [CalendarClock, "Last Call", fmt(selected.lastAt)],
                    ] as [LucideIcon, string, string][]
                  ).map(([Icon, label, value]) => (
                    <div key={label} className="min-w-0 rounded-[4px] border border-[#e4e7eb] bg-[#f8fafc] px-[8px] py-[5px]">
                      <dt className="flex items-center gap-1 text-[7px] font-bold uppercase tracking-wide text-[#94a3b8]">
                        <Icon className="h-2.5 w-2.5" /> {label}
                      </dt>
                      <dd className="mt-[1px] truncate text-[7.5px] font-semibold text-[#172f22]" title={value}>
                        {value}
                      </dd>
                    </div>
                  ))}
                  {selected.summary && (
                    <div className="col-span-2 rounded-[4px] border border-[#f6d27a] bg-[#fff8f2] px-[8px] py-[5px] text-[7.5px] font-medium leading-snug text-[#7c2d12]">
                      <b>What Organic Mitra remembers:</b> {selected.summary}
                    </div>
                  )}
                </dl>

                {/* Calls */}
                <p className="mx-[14px] mt-[12px] text-[7.5px] font-bold uppercase tracking-wide text-[#15633a]">Calls</p>
                <div className="mx-[14px] mt-[6px] max-h-[150px] overflow-y-auto rounded-[8px] border border-[#e3eee6]">
                  {!detail || detail.customer !== selected.customer ? (
                    <p className="py-[14px] text-center text-[8px] text-[#6c7587]">{detailLoading ? "Loading calls…" : "No calls."}</p>
                  ) : (
                    detail.calls.map((call) => (
                      <Link
                        key={call._id}
                        href={`/calling/calls/${call._id}`}
                        className="flex items-center gap-[8px] border-b border-[#eef1f6] px-[8px] py-[5px] text-[7.5px] last:border-b-0 hover:bg-slate-50"
                      >
                        {call.direction === "inbound" ? <PhoneIncoming className="h-[11px] w-[11px] shrink-0 text-[#23714a]" /> : <PhoneOutgoing className="h-[11px] w-[11px] shrink-0 text-[#166b40]" />}
                        <span className="min-w-0 flex-1 truncate font-semibold text-[#172f22]">
                          {fmt(call.at)} · {duration(call.seconds)}
                          {call.transfer ? ` · to the team (${call.transfer})` : ""}
                        </span>
                        {call.recorded && <Mic className="h-[10px] w-[10px] shrink-0 text-[#15633a]" />}
                        <span className="shrink-0 text-[7px] font-bold uppercase text-[#94a3b8]">{call.status}</span>
                      </Link>
                    ))
                  )}
                </div>

                {/* Conversations */}
                <p className="mx-[14px] mt-[12px] text-[7.5px] font-bold uppercase tracking-wide text-[#15633a]">Conversations</p>
                <div className="mx-[14px] mt-[6px] max-h-[300px] min-h-[100px] overflow-y-auto rounded-[8px] border border-[#e3eee6] bg-[#f3f9f4] p-[8px]">
                  {!detail || detail.customer !== selected.customer ? (
                    <p className="py-[20px] text-center text-[8px] text-[#6c7587]">{detailLoading ? "Loading…" : "No conversations."}</p>
                  ) : detail.chats.length === 0 ? (
                    <p className="py-[20px] text-center text-[8px] text-[#6c7587]">No conversations saved.</p>
                  ) : (
                    detail.chats.map((chat) => (
                      <div key={chat._id} className="mb-[10px] last:mb-0">
                        <div className="mb-[6px] flex items-center gap-[6px]">
                          <span className="h-px flex-1 bg-[#d6e8da]" />
                          <span className="text-[7px] font-semibold text-[#6c7587]">
                            {fmt(chat.createdAt)} {chat.closed && <b className="text-[#475569]">· Forgotten{chat.closedBy ? ` by ${chat.closedBy}` : ""}</b>}
                          </span>
                          <span className="h-px flex-1 bg-[#d6e8da]" />
                        </div>
                        <div className="space-y-[5px]">
                          {chat.messages.map((m, i) =>
                            m.role === "user" ? (
                              <div key={i} className="flex justify-end">
                                <p className="max-w-[85%] whitespace-pre-line rounded-[12px] rounded-tr-[4px] bg-gradient-to-br from-[#166b40] to-[#15633a] px-[9px] py-[5px] text-[7.5px] leading-snug text-white">{m.content}</p>
                              </div>
                            ) : (
                              <div key={i} className="flex justify-start">
                                <p className="max-w-[85%] whitespace-pre-line rounded-[12px] rounded-tl-[4px] bg-white px-[9px] py-[5px] text-[7.5px] leading-snug text-[#1f3a2c] shadow-[0_1px_3px_rgba(10,30,74,0.10)]">
                                  {m.content}
                                </p>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Controls */}
                <div className="mt-[12px] grid grid-cols-2 gap-[6px] border-t border-[#e2e8e4] bg-[#fafafa] px-[14px] py-[10px]">
                  <button
                    type="button"
                    disabled={busy || !selected.known}
                    onClick={() => forget(selected)}
                    title="On their next call Organic Mitra asks their name again"
                    className="flex h-[30px] items-center justify-center gap-[5px] rounded-[6px] border border-[#f6d27a] bg-[#fdf6e3] text-[8.5px] font-semibold text-[#15633a] transition hover:bg-[#ffe8d5] disabled:opacity-50"
                  >
                    <UserRoundX className="h-[12px] w-[12px]" /> {selected.known ? "Forget Caller" : "Already Forgotten"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => remove(selected)}
                    className="flex h-[30px] items-center justify-center gap-[5px] rounded-[6px] bg-[#15633a] text-[8.5px] font-semibold text-white shadow-[0_5px_12px_rgba(21,99,58,0.25)] transition hover:bg-[#0f3220] disabled:opacity-50"
                  >
                    <Trash2 className="h-[12px] w-[12px]" /> Delete Data
                  </button>
                </div>
              </>
            )}
          </aside>
        </div>
      </div>
      {viewing && selected && (
        <CallerModal
          caller={selected}
          detail={detail}
          loading={detailLoading}
          busy={busy}
          onClose={() => setViewing(false)}
          onForget={() => forget(selected)}
          onDelete={() => remove(selected)}
        />
      )}
    </div>
  );
}
