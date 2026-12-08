"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AudioLines, Bot, Clock3, Download, Ear, Eye, IndianRupee, Loader2, Mic, MicOff, PhoneCall, PhoneIncoming, PhoneOutgoing, RefreshCw, Search, Trash2, Volume2, type LucideIcon } from "lucide-react";
import Pager from "@/components/ui/Pager";
import DateRangeFilter, { rangeFileTag, rangeLabel, resolveRange, type DateRange } from "@/components/chatbot/DateRangeFilter";
import { downloadCsv, toCsvDate } from "@/components/chatbot/chatbotUtils";
import { periodTitle, periodWords as periodWordsOf } from "@/components/calling/PeriodSelect";
import { BADGE, KpiCard, PageHeader, actionBtn, badge, iconBtn, mutedText, panel, primaryBtn, ringShadow, rowText, searchInput, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import {
  CallNowModal,
  DirectionBadge,
  HandledBy,
  STATUS_LABELS,
  StatusBadge,
  TRANSFER_STATE,
  transferState,
  callCost,
  callerName,
  confirmAction,
  dateTime,
  duration,
  errorText,
  lineOf,
  longDuration,
  phone,
  rupees,
  selectCls,
  toast,
} from "@/components/calling/callingUi";
import { callingApi, type CallDirection, type CallStatus, type CallTotals, type PhoneCallView, type VoiceAgentView } from "@/lib/callingApi";

/*
 * The calls table of Call Details (all calls), Inbound Calls and Outbound Calls: filters, the calls (who talked — the agent,
 * the team after a transfer — talk time and cost in rupees), a call's page (/calling/calls/[id]), and "Call now".
 * Above them, cards for the calls the filters show (27 Nov 2026): how many, the talk time, and what they cost — the phone
 * line (Plivo) and the AI (Deepgram, Sarvam, ElevenLabs, OpenAI). Inbound and Outbound Calls open on today.
 */

const PAGE_SIZE = 20;
const DIRECTIONS: { label: string; value: CallDirection | "" }[] = [
  { label: "All calls", value: "" },
  { label: "Incoming", value: "inbound" },
  { label: "Outgoing", value: "outbound" },
];
const STATUSES = Object.keys(STATUS_LABELS) as CallStatus[];
const LIVE = new Set<CallStatus>(["queued", "ringing", "in-progress"]);

/* A call's cost in the list (28 Nov 2026): the phone line (Plivo) and its AI (OpenAI, Deepgram, Sarvam, her voice) together,
   and each on hover — before, only the phone line's was shown, unsaid */
const lineInr = (c: PhoneCallView) => (c.cost?.inr !== undefined ? c.cost.inr : c.cost?.amount && c.cost.rate ? c.cost.amount * c.cost.rate : 0);
const fullCost = (c: PhoneCallView) => (c.cost || c.aiCost ? rupees(lineInr(c) + (c.aiCost?.total || 0)) : callCost(c));
const costSplit = (c: PhoneCallView) => {
  const ai = c.aiCost;
  const parts = [`Phone line (Plivo) ${rupees(lineInr(c))}`];
  if (ai)
    parts.push(
      `OpenAI ${rupees(ai.openai)}`,
      `Deepgram ${rupees(ai.deepgram)}`,
      `Sarvam ${rupees(ai.sarvam)}`,
      `Voice ${rupees(ai.elevenlabs + (ai.cartesia || 0))}`,
      ...(ai.older ? [`Voice before 26 Nov ${rupees(ai.older)}`] : [])
    );
  return parts.join(" · ");
};

export default function CallsList({
  direction: fixed,
  icon,
  title,
  sub,
  intro,
  beside,
}: {
  /** Only incoming / only outgoing calls (no direction filter then) */
  direction?: CallDirection;
  icon: LucideIcon;
  title: string;
  /** `period`: "today", "in the last 7 days", "from 20 Nov to 27 Nov", "" for all time */
  sub: (total: number, period: string) => string;
  /** Shown above the filters */
  intro?: ReactNode;
  /** Shown in the header, beside the title (Inbound Calls: the numbers that take incoming calls) */
  beside?: ReactNode;
}) {
  // Filters from a link (Calling Overview's cards): ?direction=inbound, ?status=completed, ?agent=…
  const params = useSearchParams();
  const [direction, setDirection] = useState<CallDirection | "">(() => {
    if (fixed) return fixed;
    const d = params.get("direction");
    return d === "inbound" || d === "outbound" ? d : "";
  });
  const [status, setStatus] = useState<CallStatus | "">(() => {
    const s = params.get("status");
    return s && (STATUSES as string[]).includes(s) ? (s as CallStatus) : "";
  });
  const [agentId, setAgentId] = useState(() => params.get("agent") || "");
  const campaignId = params.get("campaign") || "";
  const [range, setRange] = useState<DateRange>({ key: fixed ? "today" : "all" });
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [calls, setCalls] = useState<PhoneCallView[] | null>(null);
  const [total, setTotal] = useState(0);
  const [totals, setTotals] = useState<CallTotals | null>(null);
  const [pages, setPages] = useState(1);
  const [error, setError] = useState("");
  const [agents, setAgents] = useState<VoiceAgentView[]>([]);
  const [calling, setCalling] = useState(false);
  // Loading = the list on screen isn't for the current filters yet
  const queryKey = [page, direction, status, agentId, campaignId, q, range.key, range.fromDate, range.toDate, reloadKey].join("|");
  const [loadedKey, setLoadedKey] = useState("");
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    let cancelled = false;
    callingApi.agents
      .list()
      .then((r) => !cancelled && setAgents(r.agents))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // The number search waits for typing to stop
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
      .list({ page, limit: PAGE_SIZE, direction, status, agentId: agentId || undefined, campaignId: campaignId || undefined, q, ...resolveRange(range) }, true)
      .then((res) => {
        if (cancelled) return;
        setCalls(res.calls);
        setTotal(res.total);
        setTotals(res.totals || null);
        setPages(Math.max(1, res.pages));
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load the calls.")))
      .finally(() => !cancelled && setLoadedKey(queryKey));
    return () => {
      cancelled = true;
    };
  }, [page, direction, status, agentId, campaignId, q, range, queryKey]);

  // A call going on: the list refreshes itself until it has ended
  const anyLive = (calls || []).some((c) => LIVE.has(c.status));
  useEffect(() => {
    if (!anyLive) return;
    const timer = setInterval(() => setReloadKey((k) => k + 1), 10000);
    return () => clearInterval(timer);
  }, [anyLive]);

  const refresh = () => setReloadKey((k) => k + 1);
  // A call out of the logs, with its recording (asked first)
  const [deleting, setDeleting] = useState("");
  const deleteCall = async (c: PhoneCallView) => {
    const ok = await confirmAction({
      title: "Delete this call?",
      text: `${callerName(c)} (${phone(c.customer)}), ${dateTime(c.answeredAt || c.createdAt)}: the call${c.recording ? " and its recording" : ""} go from the logs. What was said stays in the caller's conversation.`,
      confirm: "Delete",
      danger: true,
    });
    if (!ok) return;
    setDeleting(c._id);
    try {
      await callingApi.deleteCall(c._id);
      toast("success", "Call deleted");
      refresh();
    } catch (e) {
      toast("error", errorText(e, "Couldn't delete the call."));
    } finally {
      setDeleting("");
    }
  };
  const outboundOnly = fixed === "outbound";
  const inboundOnly = fixed === "inbound";

  /* Export CSV (the team, 7 Dec 2026): every call of the list as it is filtered now (dates, status, agent, number), all its
     pages, with a heading naming the list and the dates */
  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      const query = { direction, status, agentId: agentId || undefined, campaignId: campaignId || undefined, q, ...resolveRange(range) };
      const all: PhoneCallView[] = [];
      for (let p = 1; p <= 50; p++) {
        const res = await callingApi.list({ ...query, page: p, limit: 100 }, true);
        all.push(...res.calls);
        if (p >= res.pages) break;
      }
      const title = inboundOnly ? "Inbound Calls" : outboundOnly ? "Outbound Calls" : "Call Details";
      downloadCsv(`${title.toLowerCase().replace(/ /g, "-")}-${rangeFileTag(range)}.csv`, [
        ["S.No", "Date & Time", "Type", "Name", "Mobile Number", "Our Number", "Handled by (AI)", "Team Member", "Transfer", "Talk Time", "Status", "Cost (line + AI)", "Need", "Summary", "Why / Placed by", "Recording"],
        ...all.map((c, i) => [
          i + 1,
          toCsvDate(c.createdAt),
          c.direction === "inbound" ? "Incoming" : "Outgoing",
          c.name && c.name !== "Visitor" ? c.name : c.contactName || "",
          c.customer || "",
          lineOf(c) || "",
          c.agentName || "",
          c.transfer?.to ? c.transferName || c.transfer.to : "",
          c.transfer?.to ? TRANSFER_STATE[transferState(c)].label : "",
          c.durationSec ? duration(c.durationSec) : "",
          STATUS_LABELS[c.status]?.label || c.status,
          fullCost(c),
          c.need || "",
          c.summary || "",
          [c.purpose, c.placedBy].filter(Boolean).join(" · "),
          c.recording ? "Yes" : "No",
        ]),
      ], { title: `Bharat Organic Expo — ${title}`, period: rangeLabel(range) });
    } catch (e) {
      toast("error", errorText(e, "Couldn't export the calls."));
    } finally {
      setExporting(false);
    }
  };
  const columns = 9 + (fixed ? 0 : 1);
  // The cards: for the calls the filters show (the period's label in their titles)
  const t = totals;
  const ai = t?.ai;
  const waiting = loading && !t;
  // (the period in the cards' titles; "Custom dates": the dates chosen) …and in the subtitle and an empty list
  const period = periodTitle(range);
  const periodWords = periodWordsOf(range);
  const answeredAvg = t && t.answered ? Math.round(t.seconds / t.answered) : 0;

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={icon} title={title} sub={sub(total, periodWords).trim()}>
        {/* Call Details: both kinds of calls are here — how many of each, a link to each page */}
        {!fixed && (
          <div className={`${panel} !flex-row flex-wrap items-center gap-[6px] px-[9px] py-[5px]`} style={ringShadow}>
            <span className={`${mutedText} !font-bold uppercase tracking-wide`}>Shows both</span>
            <Link href="/calling/inbound" className={`${badge} ${BADGE.green} hover:brightness-95`} title="Calls people made to our number — Inbound Calls">
              <PhoneIncoming className="h-[10px] w-[10px]" /> Incoming{t ? ` · ${t.inbound}` : ""}
            </Link>
            <Link href="/calling/outbound" className={`${badge} ${BADGE.orange} hover:brightness-95`} title="Calls Organic Mitra made — Outbound Calls">
              <PhoneOutgoing className="h-[10px] w-[10px]" /> Outgoing{t ? ` · ${t.outbound}` : ""}
            </Link>
          </div>
        )}
        {beside}
        <button type="button" onClick={refresh} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
        </button>
        {!inboundOnly && (
          <button type="button" onClick={() => setCalling(true)} className={primaryBtn}>
            <PhoneOutgoing className="h-[12px] w-[12px]" /> Call now
          </button>
        )}
      </PageHeader>

      {intro && <div className="mb-[10px]">{intro}</div>}

      {/* The period, in sight (28 Nov 2026: a dropdown in the filters' row was missed): Today, Yesterday, Last 7 days, This
          month, Custom… — the cards and the list are for it */}
      <div className="mb-[10px] flex flex-wrap items-center justify-between gap-[8px]">
        <DateRangeFilter
          value={range}
          onChange={(r) => {
            setRange(r);
            setPage(1);
          }}
        />
        <span className={mutedText}>{range.key === "all" ? "All time" : `Calls ${periodWords}`} · cards and list</span>
      </div>

      <div className="mb-[12px] grid shrink-0 grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
        <KpiCard
          size="sm"
          title={`${inboundOnly ? "Incoming calls" : outboundOnly ? "Outgoing calls" : "Calls"} · ${period}`}
          value={t ? String(t.calls) : "—"}
          icon={inboundOnly ? PhoneIncoming : outboundOnly ? PhoneOutgoing : PhoneCall}
          tone="navy"
          footer={t ? `${t.answered} answered · ${t.missed} missed` : undefined}
          loading={waiting}
        />
        <KpiCard
          size="sm"
          title={`Talk time · ${period}`}
          value={t ? longDuration(t.seconds) : "—"}
          icon={Clock3}
          tone="blue"
          footer={t ? (t.transferred ? `${t.transferAnswered} sent to the team · ${longDuration(t.teamSeconds)}` : `avg ${duration(answeredAvg)} a call`) : undefined}
          loading={waiting}
        />
        <KpiCard
          size="sm"
          title="Plivo (phone line)"
          value={t ? rupees(t.inr) : "—"}
          icon={PhoneCall}
          tone="orange"
          footer={t ? `$${t.usd.toFixed(2)} · ₹${t.rate.toFixed(2)} a dollar` : undefined}
          loading={waiting}
        />
        <KpiCard size="sm" title="Deepgram (hears)" value={ai ? rupees(ai.deepgram) : "—"} icon={Ear} tone="blue" footer="Caller's words to text" loading={waiting} />
        <KpiCard size="sm" title="Sarvam" value={ai ? rupees(ai.sarvam) : "—"} icon={AudioLines} tone="green" footer="Names, numbers · Indian voice" loading={waiting} />
        {/* Her voice: ElevenLabs and Cartesia in one card, each on hover (Sarvam's voice is in Sarvam's card) */}
        <div className="group/voice relative" tabIndex={0} aria-describedby="voice-split">
          <KpiCard size="sm" title="Voice" value={ai ? rupees(ai.elevenlabs + (ai.cartesia || 0)) : "—"} icon={Volume2} tone="orange" footer="Hover for each service" loading={waiting} />
          {ai && (
            <div
              id="voice-split"
              role="tooltip"
              className="pointer-events-none absolute left-1/2 top-full z-20 mt-[6px] hidden w-[190px] -translate-x-1/2 rounded-[8px] border border-[#e2e8f0] bg-white p-[9px] text-[8.5px] shadow-[0_10px_24px_rgba(15,23,42,0.14)] group-hover/voice:block group-focus/voice:block"
            >
              <p className="mb-[4px] font-bold text-[#15633a]">Organic Mitra&apos;s voice · {period}</p>
              <p className="flex justify-between text-[#334155]">
                <span>ElevenLabs</span>
                <span className="font-semibold tabular-nums">{rupees(ai.elevenlabs)}</span>
              </p>
              <p className="flex justify-between text-[#334155]">
                <span>Cartesia</span>
                <span className="font-semibold tabular-nums">{rupees(ai.cartesia || 0)}</span>
              </p>
              <p className="mt-[4px] border-t border-[#f1f5f9] pt-[4px] text-[7.5px] text-[#6c7587]">Sarvam&apos;s voice is in the Sarvam card.</p>
            </div>
          )}
        </div>
        <KpiCard size="sm" title="OpenAI (replies)" value={ai ? rupees(ai.openai) : "—"} icon={Bot} tone="navy" footer="Organic Mitra's thinking, call reports" loading={waiting} />
        <KpiCard
          size="sm"
          title={`Total cost · ${period}`}
          value={t ? rupees(t.inr + (ai?.total || 0)) : "—"}
          icon={IndianRupee}
          tone="green"
          footer={ai?.older ? `incl. ${rupees(ai.older)} voice before 26 Nov` : "Phone line + AI"}
          loading={waiting}
        />
      </div>

      <div className="mb-[10px] flex flex-wrap items-center gap-[8px]">
        {!fixed && (
          <div className="flex items-center gap-[2px] rounded-[6px] border border-[#e2e8e4] bg-[#fafafa] p-[3px]" style={ringShadow}>
            {DIRECTIONS.map((d) => (
              <button
                key={d.label}
                type="button"
                onClick={() => {
                  setDirection(d.value);
                  setPage(1);
                }}
                className={`whitespace-nowrap rounded-[5px] px-[9px] py-[4px] text-[8.5px] font-semibold transition ${
                  direction === d.value ? "bg-[#15633a] text-white shadow-[0_3px_8px_rgba(21,99,58,0.25)]" : "text-[#334155] hover:bg-white"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        )}
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as CallStatus | "");
            setPage(1);
          }}
          className={selectCls}
          aria-label="Status"
        >
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s].label}
            </option>
          ))}
        </select>
        <select
          value={agentId}
          onChange={(e) => {
            setAgentId(e.target.value);
            setPage(1);
          }}
          className={selectCls}
          aria-label="Agent"
        >
          <option value="">Any agent</option>
          {agents.map((a) => (
            <option key={a._id} value={a._id}>
              {a.name}
            </option>
          ))}
        </select>
        <div className="relative min-w-[200px] flex-1 sm:max-w-[260px]">
          <Search className="absolute left-[9px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 text-[#94a3b8]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a mobile number" inputMode="tel" className={searchInput} />
        </div>
        <button type="button" onClick={() => void exportCsv()} disabled={exporting || !total} className={primaryBtn} title={`Download the ${total} calls shown as a CSV (opens in Excel)`}>
          {exporting ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Download className="h-[12px] w-[12px]" />} Export CSV ({total})
        </button>
      </div>

      {error && <p className="mb-[10px] rounded-[6px] border border-[#ef9a9a] bg-[#ffebee] px-[10px] py-[6px] text-[8.5px] font-semibold text-[#c62828]">{error}</p>}

      <section className={`${panel} mb-[16px]`} style={ringShadow}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-left">
            <thead>
              <tr className={theadRow}>
                <th className={th}>{outboundOnly ? "Person called" : "Caller"}</th>
                {!fixed && <th className={th}>Type</th>}
                <th className={th}>{inboundOnly ? "Called on" : outboundOnly ? "Called from" : "Our number"}</th>
                <th className={th}>Handled by</th>
                <th className={th}>Date &amp; Time</th>
                <th className={th}>Talk time</th>
                <th className={th} title="Phone line (Plivo) + AI (OpenAI, Deepgram, Sarvam, voice) for the call — hover a cost for each">
                  Cost <span className="font-medium normal-case opacity-80">(line + AI)</span>
                </th>
                <th className={th}>Status</th>
                <th className={th}>{outboundOnly ? "Why / Placed by" : "Need / Summary"}</th>
                <th className={`${th} text-right`}>Action</th>
              </tr>
            </thead>
            <tbody className={tbody}>
              {(calls || []).length === 0 && (
                <tr>
                  <td colSpan={columns} className={`px-[12px] py-[18px] text-center ${mutedText}`}>
                    {loading ? "Loading…" : range.key !== "all" ? `No calls ${periodWords} — choose “All time” to see the older ones.` : "No calls match these filters."}
                  </td>
                </tr>
              )}
              {(calls || []).map((c) => (
                <tr key={c._id} className={tr}>
                  <td className="px-[12px] py-[7px]">
                    <p className={rowText}>{callerName(c)}</p>
                    <p className="whitespace-nowrap text-[7px] font-medium text-[#68758d]">{phone(c.customer)}</p>
                  </td>
                  {!fixed && (
                    <td className="px-[12px] py-[7px]">
                      <DirectionBadge direction={c.direction} />
                    </td>
                  )}
                  <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`}>{phone(lineOf(c))}</td>
                  <td className="px-[12px] py-[7px]">
                    <HandledBy call={c} />
                  </td>
                  <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`}>{dateTime(c.answeredAt || c.createdAt)}</td>
                  <td className={`px-[12px] py-[7px] ${rowText}`}>{duration(c.durationSec)}</td>
                  <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`} title={costSplit(c)}>
                    {fullCost(c)}
                  </td>
                  <td className="px-[12px] py-[7px]">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="max-w-[260px] px-[12px] py-[7px]">
                    {outboundOnly ? (
                      <>
                        <p className={`truncate ${rowText}`} title={c.purpose || ""}>
                          {c.purpose || c.need || "—"}
                        </p>
                        <p className={`truncate ${mutedText}`}>{c.placedBy || ""}</p>
                      </>
                    ) : (
                      <p className={`truncate ${rowText}`} title={c.summary || c.need || ""}>
                        {c.need || c.summary || c.purpose || "—"}
                      </p>
                    )}
                  </td>
                  <td className="px-[12px] py-[7px]">
                    <div className="flex items-center justify-end gap-[5px]">
                      {c.recording ? (
                        <Link href={`/calling/calls/${c._id}#recording`} className={actionBtn("green")} title={`Listen · ${duration(c.recording.durationSec)}`} aria-label="Listen to the recording">
                          <Mic className="h-[12px] w-[12px]" />
                        </Link>
                      ) : (
                        <span className={`${actionBtn("blue")} cursor-not-allowed opacity-40`} title="No recording" aria-label="No recording">
                          <MicOff className="h-[12px] w-[12px]" />
                        </span>
                      )}
                      <Link href={`/calling/calls/${c._id}`} className={actionBtn("blue")} title="View the call" aria-label="View the call">
                        <Eye className="h-[12px] w-[12px]" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => void deleteCall(c)}
                        disabled={deleting === c._id}
                        className={`${actionBtn("red")} disabled:opacity-50`}
                        title="Delete the call"
                        aria-label="Delete the call"
                      >
                        <Trash2 className="h-[12px] w-[12px]" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="border-t border-[#e2e8e4] px-[12px] py-[8px]">
            <Pager page={page} pages={pages} onPage={setPage} />
          </div>
        )}
      </section>

      <CallNowModal open={calling} onClose={() => setCalling(false)} onCalled={refresh} />
    </div>
  );
}
