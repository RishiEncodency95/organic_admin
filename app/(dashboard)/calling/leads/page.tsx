"use client";

import { useEffect, useState } from "react";
import { ClipboardCheck, Download, Eye, Hourglass, Loader2, PhoneCall, PhoneOutgoing, RefreshCw, Search, Send, UserCheck, UserPlus } from "lucide-react";
import Pager from "@/components/ui/Pager";
import { BADGE, KpiCard, PageHeader, actionBtn, badge, iconBtn, mutedText, panel, primaryBtn, ringShadow, rowText, searchInput, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import { rangeFileTag, rangeLabel, resolveRange, type DateRange } from "@/components/chatbot/DateRangeFilter";
import { downloadCsv, toCsvDate } from "@/components/chatbot/chatbotUtils";
import PeriodSelect, { periodTitle, periodWords } from "@/components/calling/PeriodSelect";
import { CallDetailModal, CallNowModal, DirectionBadge, Notice, Toggle, dateTime, duration, errorText, phone } from "@/components/calling/callingUi";
import { callingApi, type CallLead, type CallLeadStats } from "@/lib/callingApi";

/*
 * Phone Leads & Callbacks (Call Leads until 27 Nov 2026) — people the agents spoke to on the phone who gave their name or need, or asked for a call back: what
 * they need, their call back request, their calls; the last call opens with its recording and what was said.
 */

const CALLBACK: Record<string, { label: string; tone: keyof typeof BADGE }> = {
  otp: { label: "Confirming number", tone: "amber" },
  details: { label: "Asked for a call back", tone: "orange" },
  confirm: { label: "Confirming what it is for", tone: "orange" },
  done: { label: "Sent to the team", tone: "green" },
  // (no callback without the number confirmed by the OTP: 26 Nov 2026)
  unverified: { label: "Not arranged — OTP not confirmed", tone: "amber" },
};

export default function CallLeadsPage() {
  const [leads, setLeads] = useState<CallLead[] | null>(null);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [onlyCallbacks, setOnlyCallbacks] = useState(false);
  // The period: the leads on a call in it (all time to start; the cards say how many are new today)
  const [range, setRange] = useState<DateRange>({ key: "all" });
  const [stats, setStats] = useState<CallLeadStats | null>(null);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState("");
  const [openCall, setOpenCall] = useState<string | null>(null);
  const [callBack, setCallBack] = useState<string | null>(null);
  const queryKey = [page, onlyCallbacks, q, range.key, range.fromDate, range.toDate, reloadKey].join("|");
  const [loadedKey, setLoadedKey] = useState("");
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    callingApi
      .leads({ page, q, callback: onlyCallbacks, ...resolveRange(range) })
      .then((r) => {
        if (cancelled) return;
        setLeads(r.leads);
        setTotal(r.total);
        setStats(r.stats || null);
        setPages(Math.max(1, r.pages));
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load the leads.")))
      .finally(() => !cancelled && setLoadedKey(queryKey));
    return () => {
      cancelled = true;
    };
  }, [page, q, onlyCallbacks, range, queryKey]);

  const period = periodTitle(range);

  /* Export CSV (the team, 7 Dec 2026): every lead of the list as it is filtered now (period, search, only call backs),
     all its pages, with a heading naming the list and the dates */
  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      const all: CallLead[] = [];
      for (let p = 1; p <= 100; p++) {
        const r = await callingApi.leads({ page: p, q, callback: onlyCallbacks, ...resolveRange(range) });
        all.push(...r.leads);
        if (p >= r.pages) break;
      }
      downloadCsv(`phone-leads-${onlyCallbacks ? "callbacks-" : ""}${rangeFileTag(range)}.csv`, [
        ["S.No", "Last Call", "Name", "Mobile Number", "Need", "Summary", "Next Step", "Call Back", "Call Back Time", "Call Back Language", "Follow-up", "Calls", "Talk Time", "Last Call Was"],
        ...all.map((l, i) => [
          i + 1,
          toCsvDate(l.lastCallAt),
          l.name || "",
          l.phone || "",
          l.need || "",
          l.summary || "",
          l.nextAction || "",
          l.callback ? CALLBACK[l.callback.status]?.label || l.callback.status : "",
          l.callback?.preferredTime || "",
          l.callback?.language || "",
          l.followUp || "New",
          l.calls,
          l.seconds ? duration(l.seconds) : "",
          l.lastDirection === "outbound" ? "Outgoing" : l.lastDirection === "inbound" ? "Incoming" : "",
        ]),
      ], { title: `Bharat Organic Expo — Phone Leads & Callbacks${onlyCallbacks ? " (call back requests)" : ""}`, period: rangeLabel(range) });
    } catch (e) {
      setError(errorText(e, "Couldn't export the leads."));
    } finally {
      setExporting(false);
    }
  };
  const waiting = loading && !stats;

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader
        icon={UserCheck}
        title="Phone Leads & Callbacks"
        sub={`People Organic Mitra spoke to on a phone call who gave their name or need, or asked for a call back — ${total} ${periodWords(range)}`.trim()}
      >
        <button type="button" onClick={() => setReloadKey((k) => k + 1)} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
        </button>
      </PageHeader>

      <div className="mb-[12px] grid shrink-0 grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard size="sm" title={`Leads · ${period}`} value={stats ? String(stats.leads) : "—"} icon={UserCheck} tone="navy" footer={stats ? `${stats.all} in all` : undefined} loading={waiting} />
        <KpiCard size="sm" title="New today" value={stats ? String(stats.today) : "—"} icon={UserPlus} tone="green" footer="First call today" loading={waiting} />
        <KpiCard size="sm" title={`Call back requests · ${period}`} value={stats ? String(stats.callbacks) : "—"} icon={PhoneCall} tone="orange" footer="Asked the team to call them" loading={waiting} />
        <KpiCard size="sm" title="Sent to the team" value={stats ? String(stats.sentToTeam) : "—"} icon={Send} tone="green" footer="Call back noted, team told" loading={waiting} />
        <KpiCard size="sm" title="Call back not finished" value={stats ? String(stats.pending) : "—"} icon={Hourglass} tone="red" footer="Time or details still to come" loading={waiting} />
        <KpiCard size="sm" title="Team followed up" value={stats ? String(stats.followedUp) : "—"} icon={ClipboardCheck} tone="blue" footer="In progress, assigned or resolved" loading={waiting} />
      </div>

      <div className="mb-[10px] flex flex-wrap items-center gap-[12px]">
        <PeriodSelect
          value={range}
          onChange={(r) => {
            setRange(r);
            setPage(1);
          }}
        />
        <div className="relative min-w-[220px] flex-1 sm:max-w-[280px]">
          <Search className="absolute left-[9px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 text-[#94a3b8]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a name or mobile number" className={searchInput} />
        </div>
        <div className="w-[210px]">
          <Toggle
            checked={onlyCallbacks}
            onChange={(v) => {
              setOnlyCallbacks(v);
              setPage(1);
            }}
            label="Only call back requests"
          />
        </div>
        <button type="button" onClick={() => void exportCsv()} disabled={exporting || !total} className={primaryBtn} title={`Download the ${total} leads shown as a CSV (opens in Excel)`}>
          {exporting ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Download className="h-[12px] w-[12px]" />} Export CSV ({total})
        </button>
      </div>

      {error && (
        <div className="mb-[10px]">
          <Notice tone="red">{error}</Notice>
        </div>
      )}

      <section className={`${panel} mb-[12px]`} style={ringShadow}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left">
            <thead>
              <tr className={theadRow}>
                <th className={th}>Person</th>
                <th className={th}>Need</th>
                <th className={th}>Call back</th>
                <th className={th}>Follow-up</th>
                <th className={th}>Calls</th>
                <th className={th}>Last call</th>
                <th className={`${th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className={tbody}>
              {(leads || []).length === 0 && (
                <tr>
                  <td colSpan={7} className={`px-[12px] py-[18px] text-center ${mutedText}`}>
                    {loading ? "Loading…" : range.key !== "all" ? `No leads ${periodWords(range)} — choose “All time” to see the others.` : "No leads from calls yet."}
                  </td>
                </tr>
              )}
              {(leads || []).map((l) => {
                const cb = l.callback ? CALLBACK[l.callback.status] : null;
                return (
                  <tr key={l.sessionId} className={tr}>
                    <td className="px-[12px] py-[7px]">
                      <p className={rowText}>{l.name || "Name not given"}</p>
                      <p className={mutedText}>{phone(l.phone)}</p>
                    </td>
                    <td className="max-w-[280px] px-[12px] py-[7px]">
                      <p className={`truncate ${rowText}`} title={l.need || ""}>
                        {l.need || "—"}
                      </p>
                      {l.summary && (
                        <p className={`truncate ${mutedText}`} title={l.summary}>
                          {l.summary}
                        </p>
                      )}
                    </td>
                    <td className="px-[12px] py-[7px]">
                      {cb ? (
                        <>
                          <span className={`${badge} ${BADGE[cb.tone]}`}>{cb.label}</span>
                          {(l.callback?.preferredTime || l.callback?.language) && (
                            <p className={`mt-[2px] ${mutedText}`}>{[l.callback?.preferredTime, l.callback?.language].filter(Boolean).join(" · ")}</p>
                          )}
                        </>
                      ) : (
                        <span className={mutedText}>—</span>
                      )}
                    </td>
                    <td className={`px-[12px] py-[7px] ${rowText}`}>{l.followUp || <span className={mutedText}>New</span>}</td>
                    <td className="px-[12px] py-[7px]">
                      <p className={rowText}>{l.calls}</p>
                      <p className={mutedText}>{duration(l.seconds)}</p>
                    </td>
                    <td className="whitespace-nowrap px-[12px] py-[7px]">
                      <p className={rowText}>{dateTime(l.lastCallAt)}</p>
                      {l.lastDirection && <DirectionBadge direction={l.lastDirection} />}
                    </td>
                    <td className="px-[12px] py-[7px]">
                      <div className="flex items-center justify-end gap-[6px]">
                        {l.lastCallId && (
                          <button type="button" onClick={() => setOpenCall(l.lastCallId)} className={actionBtn("blue")}>
                            <Eye className="h-[12px] w-[12px]" /> Last call
                          </button>
                        )}
                        {l.phone && (
                          <button type="button" onClick={() => setCallBack(l.phone)} className={actionBtn("green")}>
                            <PhoneOutgoing className="h-[12px] w-[12px]" /> Call back
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="border-t border-[#e2e8e4] px-[12px] py-[8px]">
            <Pager page={page} pages={pages} onPage={setPage} />
          </div>
        )}
      </section>
      <p className={`mb-[16px] ${mutedText}`}>
        Call back requests from calls also reach the team on WhatsApp and appear in Chatbot Leads, like the website chat&apos;s. &quot;Call back&quot; here makes the agent call them.
      </p>

      <CallDetailModal id={openCall} onClose={() => setOpenCall(null)} />
      <CallNowModal open={Boolean(callBack)} onClose={() => setCallBack(null)} defaultTo={callBack || undefined} title="Call back" />
    </div>
  );
}
