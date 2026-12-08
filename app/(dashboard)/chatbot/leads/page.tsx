"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Eye, FileText, Inbox, MessageCircleQuestion, Phone, PhoneCall, RefreshCw, Search, Send, UserCheck, Users, X } from "lucide-react";
import typography from "../../pages/PagesTypography.module.css";
import DateRangeFilter, { rangeLabel, resolveRange, type DateRange } from "@/components/chatbot/DateRangeFilter";
import { avatarColor, downloadCsv, initials, pagePath, toCsvDate, whatsappLink } from "@/components/chatbot/chatbotUtils";
import { chatbotApi, type ChatSummary } from "@/lib/chatbotApi";
import { BADGE, KpiCard, PageHeader, PanelHeader, actionBtn, badge, iconBtn, mutedText, panel, primaryBtn, ringShadow, rowText, searchInput, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";

const PAGE_SIZE = 15;

/** Whether the number to call is confirmed with the WhatsApp OTP (in the chat or the details form), and if not, why */
const numberCheck = (r: ChatSummary): { verified: boolean; label: string } => {
  const cb = r.callback;
  if (cb?.verifiedAt || (r.phoneVerifiedAt && (!cb?.phone || cb.phone === r.lead?.phone))) return { verified: true, label: "Verified with WhatsApp OTP" };
  // (no callback without the number confirmed by the OTP: 26 Nov 2026)
  if (cb?.status === "unverified") return { verified: false, label: "Not verified — callback not arranged (OTP not confirmed)" };
  if (cb?.status === "otp" && cb.otpDeclines) return { verified: false, label: "Not verified — visitor did not share the OTP; callback waits for it" };
  if (cb?.status === "otp") return { verified: false, label: "Not verified — OTP sent, not entered yet" };
  if (cb?.otpSkipped === "declined") return { verified: false, label: "Not verified — visitor did not share the OTP" };
  if (cb?.otpSkipped === "failed") return { verified: false, label: "Not verified — OTP could not be confirmed" };
  if (cb?.otpSkipped === "off") return { verified: false, label: "Not verified — OTP is switched off (Chatbot Settings)" };
  return { verified: false, label: "Not verified" };
};

/** The number in green (verified) or yellow (not verified) */
const NUMBER_TONE = {
  verified: "border-[#a5d6a7] bg-[#e8f5e9] text-[#15803d]",
  unverified: "border-[#fde68a] bg-[#fef9c3] text-[#a16207]",
};
const numberPill = "inline-flex items-center whitespace-nowrap rounded-[4px] border px-[6px] py-[1px] text-[8.5px] font-bold tabular-nums";

/** "14 Nov 2026" and "12:00 pm" (India time): a date on top and its time underneath */
const dayOf = (value?: string) =>
  value ? new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—";
const timeOf = (value?: string) =>
  value ? new Date(value).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "";

/** What the call is about: the callback's reason and summary, else Organic Mitra's case notes */
const callAbout = (r: ChatSummary) => ({
  reason: r.callback?.reason || r.memory?.need || "",
  summary: r.callback?.summary || r.memory?.summary || "",
});

const CALLBACK_STAGE: Record<string, string> = {
  otp: "Waiting for OTP",
  details: "Asking time / language",
  confirm: "Confirming what it is for",
  unverified: "Not arranged — OTP not confirmed",
};

export default function ChatbotLeadsPage() {
  const [range, setRange] = useState<DateRange>({ key: "30d" });
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [rows, setRows] = useState<ChatSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  // The lead whose "Call About" details are open
  const [viewing, setViewing] = useState<ChatSummary | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  // Loading = the rows on screen are not for the current filter yet
  const queryKey = JSON.stringify([range, debounced, reloadKey]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    let cancelled = false;
    chatbotApi
      .list({ ...resolveRange(range), search: debounced, limit: 1000 })
      .then((res) => {
        if (cancelled) return;
        setRows(res.chats.filter((c) => c.lead?.phone || c.lead?.email));
        setPage(1);
        setError(null);
      })
      .catch((e: Error) => !cancelled && setError(e.message || "Could not load leads"))
      .finally(() => !cancelled && setLoadedKey(queryKey));
    return () => {
      cancelled = true;
    };
  }, [range, debounced, queryKey]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pageRows = useMemo(() => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [rows, page]);
  const engaged = rows.filter((r) => r.questionCount > 0).length;
  const callbacks = rows.filter((r) => r.callback?.phone).length;
  const whatsapp = rows.filter((r) => r.whatsappSentAt).length;

  const exportCsv = () => {
    downloadCsv(`chatbot-leads-${new Date().toISOString().slice(0, 10)}.csv`, [
      [
        "Date",
        "Name",
        "Email",
        "Phone",
        "Number Check",
        "Callback Number",
        "Callback Time",
        "Call At",
        "Language",
        "Call About",
        "Conversation Summary",
        "Visitor IP",
        "Page",
        "Questions",
        "First Question",
        "WhatsApp Sent",
      ],
      ...rows.map((r) => [
        toCsvDate(r.createdAt),
        r.lead?.name || "",
        r.lead?.email || "",
        r.lead?.phone || "",
        numberCheck(r).label,
        r.callback?.phone || "",
        r.callback?.preferredTime || (r.callback?.status ? CALLBACK_STAGE[r.callback.status] || "" : ""),
        r.callback?.callbackAt ? toCsvDate(r.callback.callbackAt) : "",
        r.callback?.language || "",
        callAbout(r).reason,
        callAbout(r).summary,
        r.visitor?.ip || "",
        pagePath(r.pageUrl),
        r.questionCount,
        r.firstQuestion?.content || "",
        r.whatsappSentAt ? "Yes" : "No",
      ]),
    ], { title: "Bharat Organic Expo — Chatbot Leads", period: rangeLabel(range) });
  };

  return (
    <div className={`${typography.pages} min-h-[calc(100vh-100px)] w-full bg-white text-[#0f172a]`}>
      <div className="flex min-h-full flex-col px-[16px] pb-[16px] pt-[10px]">
        <PageHeader
          icon={UserCheck}
          title="Chatbot Leads"
          sub={
            <>
              Visitors who shared their details with Organic Mitra · <span className="font-semibold text-[#15633a]">{rangeLabel(range)}</span>
            </>
          }
        >
          <DateRangeFilter value={range} onChange={setRange} />
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} aria-label="Refresh" className={iconBtn}>
            <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
          </button>
        </PageHeader>

        {error && (
          <div className="mb-[10px] rounded-[7px] border border-red-200 bg-red-50 px-[12px] py-[8px] text-[10px] font-medium text-red-700">{error}</div>
        )}

        {/* KPI CARDS */}
        <div className="mb-[14px] grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard title="Total Leads" value={rows.length} icon={Users} tone="navy" loading={loading && !rows.length} />
          <KpiCard title="Callback Requests" value={callbacks} icon={PhoneCall} tone="green" loading={loading && !rows.length} />
          <KpiCard title="Asked a Question" value={engaged} icon={MessageCircleQuestion} tone="orange" loading={loading && !rows.length} />
          <KpiCard title="WhatsApp Sent" value={whatsapp} icon={Send} tone="blue" loading={loading && !rows.length} />
        </div>

        {/* TABLE */}
        <section className={`${panel} flex-1`} style={ringShadow}>
          <PanelHeader icon={UserCheck} iconBg="bg-[#166b40]" title="All Leads" sub={`${rows.length} ${rows.length === 1 ? "lead" : "leads"}`}>
            {/* What the number colours mean */}
            <div className={`flex flex-wrap items-center gap-[10px] ${mutedText}`}>
              <span className="inline-flex items-center gap-[4px]">
                <span className={`h-[9px] w-[9px] rounded-[2px] border ${NUMBER_TONE.verified}`} /> Green number = verified (OTP)
              </span>
              <span className="inline-flex items-center gap-[4px]">
                <span className={`h-[9px] w-[9px] rounded-[2px] border ${NUMBER_TONE.unverified}`} /> Yellow number = not verified
              </span>
            </div>
            <div className="ml-auto flex min-w-[260px] flex-1 items-center justify-end gap-[8px]">
              <div className="relative w-full max-w-[360px]">
                <Search className="pointer-events-none absolute left-[9px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 text-[#94a3b8]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, email, phone or question..."
                  className={searchInput}
                />
              </div>
              <button type="button" onClick={exportCsv} disabled={!rows.length} className={primaryBtn}>
                <Download className="h-[12px] w-[12px]" /> Export CSV
              </button>
            </div>
          </PanelHeader>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] border-collapse text-left">
              <thead>
                <tr className={theadRow}>
                  <th className={th}>Visitor</th>
                  <th className={th}>Contact</th>
                  <th className={th}>Call About</th>
                  <th className={th}>Callback Time</th>
                  <th className={th}>Language</th>
                  <th className={`${th} text-center`}>Questions</th>
                  <th className={th}>Page</th>
                  <th className={th} title="The day this enquiry came in">Enquiry Received</th>
                  <th className={`${th} text-center`}>WhatsApp</th>
                  <th className={`${th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className={tbody}>
                {loading && !rows.length ? (
                  <tr>
                    <td colSpan={10} className={`px-[12px] py-[24px] text-center ${mutedText}`}>
                      Loading leads...
                    </td>
                  </tr>
                ) : pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-[34px]">
                      <div className="flex flex-col items-center gap-[6px] text-center">
                        <Inbox className="h-[24px] w-[24px] text-[#cbd5e1]" />
                        <p className={mutedText}>No leads in this period</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  pageRows.map((r) => (
                    <tr key={r._id} className={`${tr} align-middle`}>
                      <td className="px-[12px] py-[8px]">
                        <span className="flex min-w-0 items-center gap-[10px]">
                          <span
                            className="grid h-[28px] w-[28px] shrink-0 place-items-center rounded-full text-[7.5px] font-bold text-white"
                            style={{ background: avatarColor(r.lead?.phone || r._id) }}
                          >
                            {initials(r.lead?.name)}
                          </span>
                          <span className={`truncate ${rowText}`}>{r.lead?.name || "—"}</span>
                        </span>
                      </td>
                      <td className="px-[12px] py-[8px]">
                        {r.callback?.phone || r.lead?.phone ? (
                          <span title={numberCheck(r).label} className={`${numberPill} ${numberCheck(r).verified ? NUMBER_TONE.verified : NUMBER_TONE.unverified}`}>
                            {r.callback?.phone || r.lead?.phone}
                          </span>
                        ) : (
                          <p className={rowText}>—</p>
                        )}
                        {r.lead?.email && <p className={`mt-[2px] max-w-[180px] truncate ${mutedText}`}>{r.lead.email}</p>}
                      </td>
                      <td className={`max-w-[220px] px-[12px] py-[8px] ${rowText}`}>
                        <p className="truncate" title={callAbout(r).reason || r.firstQuestion?.content || ""}>
                          {callAbout(r).reason || r.firstQuestion?.content || <span className="italic text-[#94a3b8]">No question yet</span>}
                        </p>
                        <button type="button" onClick={() => setViewing(r)} className="mt-[2px] inline-flex items-center gap-[3px] text-[7.5px] font-bold text-[#166b40] hover:underline">
                          <FileText className="h-[10px] w-[10px]" /> View details
                        </button>
                      </td>
                      <td className="max-w-[160px] px-[12px] py-[8px]">
                        {r.callback?.phone ? (
                          <>
                            <p className={rowText}>{r.callback.preferredTime || (r.callback.status === "done" ? "Not given" : "—")}</p>
                            {r.callback.callbackAt && (
                              <p className={mutedText}>
                                {dayOf(r.callback.callbackAt)} · {timeOf(r.callback.callbackAt)}
                              </p>
                            )}
                            {r.callback.status && r.callback.status !== "done" && (
                              <span className={`${badge} ${BADGE.amber} mt-[3px]`}>{CALLBACK_STAGE[r.callback.status]}</span>
                            )}
                          </>
                        ) : (
                          <span className={mutedText}>No callback</span>
                        )}
                      </td>
                      <td className="px-[12px] py-[8px]">
                        {r.callback?.language ? <span className={`${badge} ${BADGE.navy}`}>{r.callback.language}</span> : <span className={mutedText}>—</span>}
                      </td>
                      <td className="px-[12px] py-[8px] text-center">
                        <span className={`${badge} ${BADGE.orange}`}>{r.questionCount}</span>
                      </td>
                      <td className={`max-w-[160px] truncate px-[12px] py-[8px] ${mutedText}`}>{pagePath(r.pageUrl)}</td>
                      <td className="whitespace-nowrap px-[12px] py-[8px]">
                        <p className={rowText}>{dayOf(r.createdAt)}</p>
                        <p className={mutedText}>{timeOf(r.createdAt)}</p>
                      </td>
                      <td className="px-[12px] py-[8px] text-center">
                        <span className={`${badge} ${r.whatsappSentAt ? BADGE.green : BADGE.grey}`}>{r.whatsappSentAt ? "Sent" : "Not sent"}</span>
                      </td>
                      <td className="px-[12px] py-[8px]">
                        <div className="flex items-center justify-end gap-[5px]">
                          <Link href={`/chatbot/conversations?id=${r._id}`} title="View chat" className={actionBtn("blue")}>
                            <Eye className="h-[12px] w-[12px]" /> View
                          </Link>
                          {(r.callback?.phone || r.lead?.phone) && (
                            <>
                              <a href={`tel:${r.callback?.phone || r.lead?.phone}`} title="Call" aria-label="Call" className={actionBtn("blue")}>
                                <Phone className="h-[12px] w-[12px]" />
                              </a>
                              <a href={whatsappLink(r.callback?.phone || r.lead?.phone || "")} target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="WhatsApp" className={actionBtn("green")}>
                                <Send className="h-[12px] w-[12px]" />
                              </a>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* PAGINATION */}
          {rows.length > PAGE_SIZE && (
            <div className={`flex items-center justify-between border-t border-[#e2e8e4] bg-[#fafafa] px-[14px] py-[8px] ${mutedText}`}>
              <span>
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, rows.length)} of {rows.length}
              </span>
              <div className="flex items-center gap-[4px]">
                <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} aria-label="Previous page" className={`${iconBtn} disabled:opacity-40`}>
                  <ChevronLeft className="h-[12px] w-[12px]" />
                </button>
                <span className="grid h-[26px] min-w-[26px] place-items-center rounded-[6px] bg-[#15633a] px-[8px] text-[8.5px] font-bold text-white">
                  {page} / {totalPages}
                </span>
                <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} aria-label="Next page" className={`${iconBtn} disabled:opacity-40`}>
                  <ChevronRight className="h-[12px] w-[12px]" />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {viewing && <LeadDetails lead={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}

/** "View details": what the call is about, the conversation's summary and the callback, for one lead */
function LeadDetails({ lead, onClose }: { lead: ChatSummary; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const about = callAbout(lead);
  const number = lead.callback?.phone || lead.lead?.phone;
  const check = numberCheck(lead);
  const cb = lead.callback;
  const rows: [string, React.ReactNode][] = [
    [
      "Number",
      number ? (
        <span key="n" className="inline-flex flex-wrap items-center gap-[6px]">
          <span className={`${numberPill} ${check.verified ? NUMBER_TONE.verified : NUMBER_TONE.unverified}`}>{number}</span>
          <span className={mutedText}>{check.label}</span>
        </span>
      ) : (
        "—"
      ),
    ],
    ["Callback time", cb?.phone ? `${cb.preferredTime || "Not given"}${cb.callbackAt ? ` (${dayOf(cb.callbackAt)} · ${timeOf(cb.callbackAt)})` : ""}` : "No callback asked for"],
    ["Language", cb?.language || "—"],
    ["Enquiry received", `${dayOf(lead.createdAt)} · ${timeOf(lead.createdAt)}`],
    ["Page", pagePath(lead.pageUrl)],
  ];

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0f172a]/40 p-[16px]" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Details of ${lead.lead?.name || "this lead"}`}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-[520px] overflow-y-auto rounded-[10px] bg-white shadow-[0_20px_50px_rgba(15,23,42,0.25)]"
      >
        <div className="flex items-center justify-between border-b border-[#e2e8e4] bg-[#fafafa] px-[14px] py-[10px]">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold text-[#15633a]">{lead.lead?.name || "Website visitor"}</p>
            <p className={mutedText}>Call about &amp; conversation summary</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={iconBtn}>
            <X className="h-[12px] w-[12px]" />
          </button>
        </div>

        <div className="space-y-[12px] p-[14px]">
          <div>
            <p className="mb-[3px] text-[7.5px] font-bold uppercase tracking-wider text-[#15633a]">Call about</p>
            <p className={`${rowText} leading-[1.5]`}>{about.reason || lead.firstQuestion?.content || "—"}</p>
          </div>
          <div>
            <p className="mb-[3px] text-[7.5px] font-bold uppercase tracking-wider text-[#15633a]">Conversation summary</p>
            <p className="text-[8.5px] font-medium leading-[1.6] text-[#334155]">{about.summary || "No summary yet."}</p>
          </div>
          <dl className="grid grid-cols-[110px_1fr] gap-x-[10px] gap-y-[6px] rounded-[7px] border border-[#e2e8e4] bg-[#fafafa] p-[10px]">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className={mutedText}>{k}</dt>
                <dd className={rowText}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex justify-end gap-[6px] border-t border-[#e2e8e4] px-[14px] py-[10px]">
          <Link href={`/chatbot/conversations?id=${lead._id}`} className={actionBtn("blue")}>
            <Eye className="h-[12px] w-[12px]" /> Open full chat
          </Link>
        </div>
      </div>
    </div>
  );
}
