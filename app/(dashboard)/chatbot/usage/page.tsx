"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock3, Eye, IndianRupee, MessagesSquare, Mic, RefreshCw, Search, Sparkles, UserRound, Users, Wallet } from "lucide-react";
import Pager from "@/components/ui/Pager";
import { resolveRange, type RangeKey } from "@/components/chatbot/DateRangeFilter";
import { KpiCard, PageHeader, PanelHeader, actionBtn, iconBtn, mutedText, panel, ringShadow, rowText, searchInput, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import { dateTime, duration, longDuration, phone, rupees } from "@/components/calling/callingUi";
import { chatbotApi, type ChatbotBudgetStatus, type ChatUsageRow, type ChatUsageTotals } from "@/lib/chatbotApi";

// This month against the budget (Organic Mitra's Module 31): what the chatbot does at each level
const LEVEL_TEXT: Record<ChatbotBudgetStatus["level"], string> = {
  off: "No monthly limit set",
  ok: "Normal",
  watch: "50% used — being watched",
  alert: "75% used — team alerted",
  reduce: "90% used — general questions paused",
  reserve: "Ordinary budget used — the reserve answers genuine needs only; website calls paused",
  stopped: "Whole budget used — the chat gives the helpline only",
};

/*
 * Chatbot Usage — how much the website chatbot was used and what it cost: visitors, chats, messages, time spent chatting,
 * voice calls on the website, and the AI and voice services' cost in rupees (OpenAI, speech-to-text, her voice), for the
 * period and chat by chat. Phone calls with the AI Calling agents are in AI Calling. Costs are kept from 17 Nov 2026 on,
 * at the providers' list prices (an estimate).
 */

const RANGES: { label: string; key: RangeKey }[] = [
  { label: "Today", key: "today" },
  { label: "Yesterday", key: "yesterday" },
  { label: "Last 7 Days", key: "7d" },
  { label: "Last 30 Days", key: "30d" },
  { label: "All Time", key: "all" },
];

const visitorOf = (c: ChatUsageRow) => c.name || (c.phone ? phone(c.phone) : "Website visitor");

export default function ChatbotUsagePage() {
  const [range, setRange] = useState<RangeKey>("7d");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [rows, setRows] = useState<ChatUsageRow[] | null>(null);
  const [totals, setTotals] = useState<ChatUsageTotals | null>(null);
  const [budget, setBudget] = useState<ChatbotBudgetStatus | null>(null);
  const [pages, setPages] = useState(1);
  const [error, setError] = useState("");
  const queryKey = [range, q, page, reloadKey].join("|");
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
    chatbotApi
      .usage({ ...resolveRange({ key: range }), search: q || undefined, page })
      .then((res) => {
        if (cancelled) return;
        setRows(res.chats);
        setTotals(res.totals);
        setBudget(res.budget ?? null);
        setPages(Math.max(1, res.pages));
        setError("");
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Couldn't load the usage."))
      .finally(() => !cancelled && setLoadedKey(queryKey));
    return () => {
      cancelled = true;
    };
  }, [range, q, page, queryKey]);

  const t = totals;
  const waiting = loading && !t;
  const since = t?.trackedSince ? new Date(t.trackedSince).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "17 Nov 2026";
  const parts = t
    ? [
        { label: "AI replies & notes (OpenAI)", inr: t.cost.llmInr, note: `${(t.tokens.in / 1000).toFixed(1)}k tokens in · ${(t.tokens.out / 1000).toFixed(1)}k out`, color: "bg-[#15633a]" },
        { label: "Speech-to-text (Deepgram / Sarvam)", inr: t.cost.sttInr, note: `${t.sttMinutes} min heard`, color: "bg-[#2f8a4c]" },
        { label: "Her voice (ElevenLabs / Sarvam)", inr: t.cost.ttsInr, note: `${t.ttsChars.toLocaleString("en-IN")} characters spoken`, color: "bg-[#23714a]" },
      ]
    : [];
  const partMax = Math.max(0.01, ...parts.map((p) => p.inr));

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={Wallet} title="Chatbot Usage" sub="The website chatbot: visitors, chat time, voice calls and what the AI cost">
        <div className="flex items-center gap-[2px] rounded-[6px] border border-[#e2e8e4] bg-[#fafafa] p-[3px]" style={ringShadow}>
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => {
                setRange(r.key);
                setPage(1);
              }}
              className={`whitespace-nowrap rounded-[5px] px-[9px] py-[4px] text-[8.5px] font-semibold transition ${
                range === r.key ? "bg-[#15633a] text-white shadow-[0_3px_8px_rgba(21,99,58,0.25)]" : "text-[#334155] hover:bg-white"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setReloadKey((k) => k + 1)} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
        </button>
      </PageHeader>

      {error && <p className="mb-[10px] rounded-[6px] border border-[#ef9a9a] bg-[#ffebee] px-[10px] py-[6px] text-[8.5px] font-semibold text-[#c62828]">{error}</p>}

      <div className="grid shrink-0 grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
        <KpiCard title="Visitors" value={t ? String(t.visitors) : "—"} icon={Users} tone="navy" loading={waiting} />
        <KpiCard title="Chats" value={t ? String(t.chats) : "—"} icon={MessagesSquare} tone="blue" href="/chatbot/conversations" loading={waiting} />
        <KpiCard title="Visitor Messages" value={t ? String(t.visitorMessages) : "—"} icon={UserRound} tone="blue" loading={waiting} />
        <KpiCard title="Chat Time" value={t ? longDuration(t.chatSeconds) : "—"} icon={Clock3} tone="orange" loading={waiting} />
        <KpiCard title="Voice Calls" value={t ? `${t.calls} · ${longDuration(t.callSeconds)}` : "—"} icon={Mic} tone="orange" loading={waiting} />
        <KpiCard title="AI Cost (₹)" value={t ? rupees(t.cost.inr) : "—"} icon={IndianRupee} tone="green" loading={waiting} />
        <KpiCard title="Avg. Cost per Chat" value={t ? rupees(t.cost.perChatInr) : "—"} icon={Sparkles} tone="green" loading={waiting} />
      </div>

      {budget && (
        <section className={`${panel} mt-[14px]`} style={ringShadow}>
          <PanelHeader
            icon={Wallet}
            iconBg="bg-[#15803d]"
            title="This Month's Budget"
            sub={`${budget.month} · the website and AI Calling together · ${LEVEL_TEXT[budget.level] || budget.level}`}
          />
          <div className="space-y-[6px] px-[14px] py-[12px]">
            <div className="flex flex-wrap items-center justify-between gap-[10px]">
              <span className={rowText}>
                {rupees(budget.spentInr)} spent
                {budget.monthlyInr > 0 ? ` of ${rupees(budget.ordinaryInr)} ordinary budget (${Math.round(budget.ordinaryShare * 100)}%)` : ""}
              </span>
              {budget.monthlyInr > 0 && (
                <span className={mutedText}>
                  Monthly budget {rupees(budget.monthlyInr)}, of which {rupees(budget.reserveInr)} is kept for genuine needs
                </span>
              )}
            </div>
            {budget.monthlyInr > 0 && (
              <div className="h-[6px] overflow-hidden rounded-full bg-[#f1f5f9]">
                <div
                  className={`h-full rounded-full ${budget.ordinaryShare >= 1 ? "bg-red-500" : budget.ordinaryShare >= 0.75 ? "bg-amber-500" : "bg-[#23714a]"}`}
                  style={{ width: `${Math.min(100, Math.round(budget.ordinaryShare * 100))}%` }}
                />
              </div>
            )}
            <p className={mutedText}>
              Organic Mitra&apos;s Module 31: the team is emailed at 50% and 75%; general questions pause at 90%; past the ordinary budget only genuine needs
              get AI replies.{" "}
              <Link href="/chatbot/settings" className="font-bold text-[#15633a] hover:underline">
                Change the budget
              </Link>
              {budget.alerts.length > 0 && ` · Alerts this month: ${budget.alerts.map((a) => (/^\d+$/.test(a.threshold) ? `${a.threshold}%` : a.threshold)).join(", ")}`}
            </p>
          </div>
        </section>
      )}

      <section className={`${panel} mt-[14px]`} style={ringShadow}>
        <PanelHeader icon={IndianRupee} iconBg="bg-[#23714a]" title="Where the Money Went" sub={t ? `${rupees(t.cost.inr)} · $${t.cost.usd.toFixed(4)} · 1 USD = ₹${t.rate.toFixed(2)}` : undefined} />
        <div className="space-y-[9px] px-[14px] py-[12px]">
          {parts.map((p) => (
            <div key={p.label}>
              <div className="mb-[3px] flex items-center justify-between gap-[10px]">
                <span className={rowText}>
                  {p.label} <span className={`${mutedText} !font-medium`}>· {p.note}</span>
                </span>
                <span className={rowText}>{rupees(p.inr)}</span>
              </div>
              <div className="h-[6px] overflow-hidden rounded-full bg-[#f1f5f9]">
                <div className={`h-full rounded-full ${p.color}`} style={{ width: `${(p.inr / partMax) * 100}%` }} />
              </div>
            </div>
          ))}
          <p className={`pt-[2px] ${mutedText}`}>
            Estimated at the providers&apos; list prices, kept from {since} on (older chats show &ldquo;—&rdquo;).
            {t && t.cost.unattachedInr > 0 ? ` ${rupees(t.cost.unattachedInr)} of it isn't tied to one chat (replies read out, voice messages).` : ""} Phone calls with the AI Calling agents are in{" "}
            <Link href="/calling/overview" className="font-bold text-[#15633a] hover:underline">
              AI Calling
            </Link>
            .
          </p>
        </div>
      </section>

      <div className="mb-[10px] mt-[14px] flex flex-wrap items-center gap-[8px]">
        <div className="relative min-w-[200px] flex-1 sm:max-w-[280px]">
          <Search className="absolute left-[9px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 text-[#94a3b8]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a name, mobile or what was said" className={searchInput} />
        </div>
        <span className={mutedText}>Chat time counts the gaps between messages; a pause longer than five minutes counts as five.</span>
      </div>

      <section className={`${panel} mb-[16px]`} style={ringShadow}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left">
            <thead>
              <tr className={theadRow}>
                <th className={th}>Date &amp; Time</th>
                <th className={th}>Visitor</th>
                <th className={th}>Messages</th>
                <th className={th}>Chat time</th>
                <th className={th}>Voice call</th>
                <th className={th}>AI cost</th>
                <th className={`${th} text-right`}>Chat</th>
              </tr>
            </thead>
            <tbody className={tbody}>
              {(rows || []).length === 0 && (
                <tr>
                  <td colSpan={7} className={`px-[12px] py-[18px] text-center ${mutedText}`}>
                    {loading ? "Loading…" : "No chats in this period."}
                  </td>
                </tr>
              )}
              {(rows || []).map((c) => (
                <tr key={c._id} className={tr}>
                  <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`}>{dateTime(c.createdAt)}</td>
                  <td className="px-[12px] py-[7px]">
                    <p className={rowText}>{visitorOf(c)}</p>
                    <p className={mutedText}>{c.phone ? phone(c.phone) : c.ip || ""}</p>
                  </td>
                  <td className={`px-[12px] py-[7px] ${rowText}`}>
                    {c.messages} <span className={mutedText}>({c.visitorMessages} from the visitor)</span>
                  </td>
                  <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`}>{duration(c.chatSeconds)}</td>
                  <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`}>
                    {c.calls ? (
                      <>
                        {c.calls} · {duration(c.callSeconds)}
                      </>
                    ) : (
                      <span className={mutedText}>—</span>
                    )}
                  </td>
                  <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`}>
                    {c.cost ? (
                      <span title={`OpenAI $${c.cost.llmUsd.toFixed(4)} · speech-to-text $${c.cost.sttUsd.toFixed(4)} · voice $${c.cost.ttsUsd.toFixed(4)}`}>{rupees(c.cost.inr)}</span>
                    ) : (
                      <span className={mutedText} title="From before the cost was kept">
                        —
                      </span>
                    )}
                  </td>
                  <td className="px-[12px] py-[7px] text-right">
                    <Link href={`/chatbot/conversations?id=${c._id}`} className={actionBtn("blue")}>
                      <Eye className="h-[12px] w-[12px]" /> View chat
                    </Link>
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
    </div>
  );
}
