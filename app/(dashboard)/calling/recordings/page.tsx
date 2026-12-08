"use client";

import { useEffect, useState } from "react";
import { Clock3, Headset, IndianRupee, Lock, MessageCircle, Mic, PhoneIncoming, PhoneOutgoing, RefreshCw, Search } from "lucide-react";
import Pager from "@/components/ui/Pager";
import { resolveRange, type RangeKey } from "@/components/chatbot/DateRangeFilter";
import { KpiCard, PageHeader, iconBtn, mutedText, panel, ringShadow, searchInput } from "@/components/chatbot/chatbotTheme";
import CallsTable from "@/components/calling/CallsTable";
import { longDuration, rupees } from "@/components/calling/callingUi";
import { callingApi, type CallTotals, type PhoneCallView } from "@/lib/callingApi";

/*
 * Call Recordings — the recordings of the agents' phone calls: totals for the period (recordings, talk time, incoming /
 * outgoing, handed to the team, cost in rupees, WhatsApp sent after the calls) and each call with who talked, its cost
 * and its recording. Recordings stay with Plivo and play here only through the backend with the admin's login.
 */

const PAGE_SIZE = 20;
const RANGES: { label: string; key: RangeKey }[] = [
  { label: "All time", key: "all" },
  { label: "Today", key: "today" },
  { label: "Yesterday", key: "yesterday" },
  { label: "Last 7 days", key: "7d" },
  { label: "Last 30 days", key: "30d" },
];

export default function CallRecordingsPage() {
  const [range, setRange] = useState<RangeKey>("all");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [calls, setCalls] = useState<PhoneCallView[] | null>(null);
  const [totals, setTotals] = useState<CallTotals | null>(null);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [error, setError] = useState("");
  // Loading = the list on screen isn't for the current filters yet
  const queryKey = [page, q, range, reloadKey].join("|");
  const [loadedKey, setLoadedKey] = useState("");
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search.replace(/\D/g, ""));
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    callingApi
      .list({ page, limit: PAGE_SIZE, recorded: true, q, ...resolveRange({ key: range }) }, true)
      .then((res) => {
        if (cancelled) return;
        setCalls(res.calls);
        setTotals(res.totals || null);
        setTotal(res.total);
        setPages(Math.max(1, res.pages));
        setError("");
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Couldn't load the recordings."))
      .finally(() => !cancelled && setLoadedKey(queryKey));
    return () => {
      cancelled = true;
    };
  }, [page, q, range, queryKey]);

  const t = totals;
  const waiting = loading && !t;
  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={Mic} title="Call Recordings" sub={`The agents' phone calls, recorded — ${total} recording${total === 1 ? "" : "s"}`}>
        <button type="button" onClick={() => setReloadKey((k) => k + 1)} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
        </button>
      </PageHeader>

      <div className="mb-[12px] grid shrink-0 grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
        <KpiCard title="Recordings" value={t ? String(t.recorded) : "—"} icon={Mic} tone="navy" footer={t ? `${t.calls} call${t.calls === 1 ? "" : "s"}` : undefined} loading={waiting} />
        <KpiCard title="Total Talk Time" value={t ? longDuration(t.seconds) : "—"} icon={Clock3} tone="blue" footer={t ? `${longDuration(t.recordedSeconds)} recorded` : undefined} loading={waiting} />
        <KpiCard title="Incoming" value={t ? String(t.inbound) : "—"} icon={PhoneIncoming} tone="blue" footer="Inbound calls" href="/calling/inbound" loading={waiting} />
        <KpiCard title="Outgoing" value={t ? String(t.outbound) : "—"} icon={PhoneOutgoing} tone="orange" footer="Outbound calls" href="/calling/outbound" loading={waiting} />
        <KpiCard
          title="Transferred to Team"
          value={t ? String(t.transferred) : "—"}
          icon={Headset}
          tone="orange"
          footer={t ? `${t.transferAnswered} answered · ${longDuration(t.teamSeconds)}` : undefined}
          loading={waiting}
        />
        <KpiCard
          title="Total Cost (₹)"
          value={t ? rupees(t.inr) : "—"}
          icon={IndianRupee}
          tone="green"
          footer={t ? `$${t.usd.toFixed(2)} · 1 USD = ₹${t.rate.toFixed(2)}` : undefined}
          loading={waiting}
        />
        <KpiCard
          title="WhatsApp Sent"
          value={t ? String(t.whatsappCustomer) : "—"}
          icon={MessageCircle}
          tone="green"
          footer={t ? `to callers · ${t.whatsappTeam} team report${t.whatsappTeam === 1 ? "" : "s"}` : undefined}
          loading={waiting}
        />
      </div>

      <div className="mb-[10px] flex flex-wrap items-center gap-[8px]">
        <select
          value={range}
          onChange={(e) => {
            setRange(e.target.value as RangeKey);
            setPage(1);
          }}
          className="h-[32px] rounded-[6px] border border-[#e2e8e4] bg-white px-[8px] text-[8.5px] font-semibold text-[#334155] outline-none focus:border-[#166b40]/40"
          aria-label="Period"
        >
          {RANGES.map((r) => (
            <option key={r.key} value={r.key}>
              {r.label}
            </option>
          ))}
        </select>
        <div className="relative min-w-[200px] flex-1 sm:max-w-[260px]">
          <Search className="absolute left-[9px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 text-[#94a3b8]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a mobile number" inputMode="tel" className={searchInput} />
        </div>
        <span className={`inline-flex items-center gap-[5px] ${mutedText}`}>
          <Lock className="h-[11px] w-[11px]" /> Recordings play only here, after login — never as a public link. Costs are Plivo&apos;s, in rupees at the day&apos;s rate.
        </span>
      </div>

      {error && <p className="mb-[10px] rounded-[6px] border border-[#ef9a9a] bg-[#ffebee] px-[10px] py-[6px] text-[8.5px] font-semibold text-[#c62828]">{error}</p>}

      <section className={`${panel} mb-[16px]`} style={ringShadow}>
        <CallsTable calls={calls} loading={loading} empty="No recordings yet." onRecordingDeleted={() => setReloadKey((k) => k + 1)} />
        {pages > 1 && (
          <div className="border-t border-[#e2e8e4] px-[12px] py-[8px]">
            <Pager page={page} pages={pages} onPage={setPage} />
          </div>
        )}
      </section>
    </div>
  );
}
