"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Download,
  Info,
  Star,
  Tag,
  ThumbsDown,
  ThumbsUp,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { chatbotApi, type ChatStats, type ChatSummary } from "@/lib/chatbotApi";
import { INBOX_TEAMS } from "../inbox/ReassignEnquiryModal";
import { resolveRange, type RangeKey } from "@/components/chatbot/DateRangeFilter";
import { questionTopic } from "@/components/chatbot/chatbotUtils";
import { BADGE, KpiCard, PageHeader, PanelHeader, actionBtn, badge, mutedText, panel, primaryBtn, ringShadow, rowText, tbody, th, theadRow, tr, type KpiTone } from "@/components/chatbot/chatbotTheme";

/*
 * Chatbot Reports — all live from /admin/chats: leads, quotations, WhatsApp follow-ups and
 * feedback from the chats; bookings from Book a Stand registrations made with a lead's number
 * (confirmed once paid); resolved / overdue, complaints and team figures from the Inbox & Leads
 * workflow (owner, team, status, follow-ups and replies saved on each record).
 *
 * Styled like the Design House admin's Chatbot Overview (components/chatbot/chatbotTheme): gradient KPI cards,
 * panels with a #fafafa header bar and navy table headers.
 */

// ─── Data ────────────────────────────────────────────────────────────────────

const DATE_RANGES = ["Today", "Last 7 Days", "Last 30 Days", "This Month", "All Time"] as const;
const TEAMS = ["All Teams", ...INBOX_TEAMS] as const;
const TOPICS = ["All Topics", "Stall Booking", "Visitor Registration", "Buyer–Seller Meet", "Sponsorship & Partnership", "MSME / PMS Support", "Event Information", "Other"] as const;
const TABS = ["Enquiry Outcomes", "Team Performance", "Feedback & Complaints"] as const;
const RANGE_KEY: Record<(typeof DATE_RANGES)[number], RangeKey> = {
  Today: "today",
  "Last 7 Days": "7d",
  "Last 30 Days": "30d",
  "This Month": "month",
  "All Time": "all",
};

type Topic = Exclude<(typeof TOPICS)[number], "All Topics">;

/** Topic of a chat from its first question (a callback / quotation request counts as Stall Booking) */
const topicOf = (c: ChatSummary): Topic => {
  const topic = questionTopic(c.firstQuestion?.content);
  if ((TOPICS as readonly string[]).includes(topic)) return topic as Topic;
  if (c.requests?.length) return "Stall Booking";
  return "Other";
};

const ExclamationIcon = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" className={className} aria-hidden="true">
    <path d="M12 6v8M12 18.5h.01" />
  </svg>
);

type SummaryKey = "leads" | "bookings" | "resolved" | "overdue";

const SUMMARY: { key: SummaryKey; title: string; icon: LucideIcon; tone: KpiTone; footer: string }[] = [
  { key: "leads", title: "Leads Captured", icon: Users, tone: "navy", footer: "View leads" },
  { key: "bookings", title: "Bookings Linked", icon: CalendarDays, tone: "blue", footer: "View bookings" },
  { key: "resolved", title: "Resolved Requests", icon: Check, tone: "green", footer: "View resolved" },
  { key: "overdue", title: "Overdue Requests", icon: Clock3, tone: "orange", footer: "Follow up now" },
];

type OutcomeRow = { topic: string; leads: number; contacted: number; quotations: number | null; bookings: number | null };

/** Leads = chat leads with a mobile number, Contacted = WhatsApp follow-up sent, Quotations = quotation requests */
const liveOutcomes = (chats: ChatSummary[]): OutcomeRow[] =>
  (TOPICS.filter((t) => t !== "All Topics") as Topic[]).map((topic) => {
    const leads = chats.filter((c) => c.lead?.phone && topicOf(c) === topic);
    const quotations = leads.reduce((n, c) => n + (c.requests || []).filter((r) => r.type === "stall-quotation").length, 0);
    return {
      topic,
      leads: leads.length,
      contacted: leads.filter((c) => c.whatsappSentAt).length,
      quotations: topic === "Stall Booking" ? quotations : null,
      // Book a Stand registrations made with the lead's number and paid
      bookings: leads.filter((c) => c.booking?.paid).length,
    };
  });

/** First reply the team recorded on a record (Inbox & Leads), in minutes after it came in */
const firstReplyMinutes = (c: ChatSummary) => {
  const reply = c.workflow?.activity?.find((a) => a.kind === "reply" && a.at);
  return reply ? Math.max(0, (new Date(reply.at!).getTime() - new Date(c.createdAt).getTime()) / 60_000) : null;
};
const isResolved = (c: ChatSummary) => c.workflow?.status === "Resolved";
const isOverdue = (c: ChatSummary, now: number) =>
  !isResolved(c) && c.workflow?.followUpKind === "date" && !!c.workflow.followUpAt && new Date(c.workflow.followUpAt).getTime() < now;
const minutesText = (m: number | null) => (m == null ? "—" : m < 60 ? `${Math.round(m)} min` : m < 1440 ? `${(m / 60).toFixed(1)} hr` : `${(m / 1440).toFixed(1)} days`);

/** A first reply within this many minutes counts as "within target" */
const REPLY_TARGET_MIN = 60;
const TEAM_COLORS = ["bg-[#2563eb]", "bg-[#9333ea]", "bg-[#ea7a0c]", "bg-[#0f766e]", "bg-[#db2777]", "bg-[#475569]"];

type TeamRow = { team: string; color: string; assigned: number; withinTarget: number | null; avgReply: string; resolved: number; overdue: number };

/** Team figures from the records routed or assigned to each team */
const teamRows = (records: ChatSummary[], now: number): TeamRow[] =>
  INBOX_TEAMS.map((team, i) => {
    const mine = records.filter((c) => c.workflow?.team === team);
    const replies = mine.map(firstReplyMinutes).filter((m): m is number => m != null);
    return {
      team,
      color: TEAM_COLORS[i % TEAM_COLORS.length],
      assigned: mine.length,
      withinTarget: replies.length ? Math.round((replies.filter((m) => m <= REPLY_TARGET_MIN).length / replies.length) * 100) : null,
      avgReply: minutesText(replies.length ? replies.reduce((a, b) => a + b, 0) / replies.length : null),
      resolved: mine.filter(isResolved).length,
      overdue: mine.filter((c) => isOverdue(c, now)).length,
    };
  });

/** Per-person figures for the Team Performance tab */
const ownerRows = (records: ChatSummary[], now: number) => {
  const owners = [...new Set(records.map((c) => c.workflow?.assignedTo).filter((o): o is string => !!o && o !== "Unassigned"))].sort();
  return owners.map((owner) => {
    const mine = records.filter((c) => c.workflow?.assignedTo === owner);
    const replies = mine.map(firstReplyMinutes).filter((m): m is number => m != null);
    return {
      owner,
      teams: [...new Set(mine.map((c) => c.workflow?.team).filter(Boolean))].join(", ") || "—",
      open: mine.filter((c) => !isResolved(c)).length,
      resolved: mine.filter(isResolved).length,
      overdue: mine.filter((c) => isOverdue(c, now)).length,
      avgReply: minutesText(replies.length ? replies.reduce((a, b) => a + b, 0) / replies.length : null),
    };
  });
};

// ─── Small pieces ────────────────────────────────────────────────────────────

const selectClass =
  "h-[30px] w-full cursor-pointer appearance-none rounded-[6px] border border-[#e2e8e4] bg-white pl-[28px] pr-[26px] text-[8.5px] font-semibold text-[#334155] shadow-sm outline-none transition hover:border-[#2f8a4c] focus:border-[#166b40]/50";

const LiveChip = () => (
  <span
    title="All figures are live: chats and the Inbox & Leads follow-up."
    className="inline-flex shrink-0 items-center gap-[5px] whitespace-nowrap rounded-[4px] border border-[#cfe9d6] bg-[#ebf6ee] px-[8px] py-[2px] text-[7.5px] font-bold text-[#15633a] shadow-xs"
  >
    <span className="h-[6px] w-[6px] rounded-full bg-[#2f8a4c]" /> Live data <Info className="h-[11px] w-[11px]" />
  </span>
);

function FilterSelect<T extends string>({ icon: Icon, value, options, onChange, label }: { icon: LucideIcon; value: T; options: readonly T[]; onChange: (v: T) => void; label: string }) {
  return (
    <label className="relative block w-[150px]">
      <Icon className="pointer-events-none absolute left-[9px] top-1/2 h-[13px] w-[13px] -translate-y-1/2 text-[#15633a]" />
      <select value={value} onChange={(e) => onChange(e.target.value as T)} aria-label={label} className={selectClass}>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-[8px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 text-[#64748b]" />
    </label>
  );
}

function MiniStat({ label, value, icon, iconClass, valueClass }: { label: string; value: number; icon: React.ReactNode; iconClass: string; valueClass: string }) {
  return (
    <div className="flex items-center gap-[9px] rounded-[8px] border border-[#e2e8e4] bg-white px-[9px] py-[6px]" style={ringShadow}>
      <span className={`grid h-[28px] w-[28px] shrink-0 place-items-center rounded-full ${iconClass}`}>{icon}</span>
      <span className="min-w-0">
        <span className={`block truncate ${mutedText}`}>{label}</span>
        <span className={`block text-[14px] font-semibold leading-none ${valueClass}`}>{value}</span>
      </span>
    </div>
  );
}

const dash = (n: number | null) => (n == null ? "-" : n);
const td = `px-[12px] py-[8px] ${rowText}`;

// ─── Page ────────────────────────────────────────────────────────────────────

export default function ChatbotReportsPage() {
  const [range, setRange] = useState<(typeof DATE_RANGES)[number]>("Last 30 Days");
  const [team, setTeam] = useState<(typeof TEAMS)[number]>("All Teams");
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>("All Topics");
  const [tab, setTab] = useState<(typeof TABS)[number]>("Enquiry Outcomes");

  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [stats, setStats] = useState<ChatStats | null>(null);
  // When the data was loaded: the "overdue" cut-off
  const [now, setNow] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const q = resolveRange({ key: RANGE_KEY[range] });
    Promise.all([chatbotApi.list({ ...q, limit: 1000, source: "nophone" }), chatbotApi.stats(q)])
      .then(([list, st]) => {
        if (cancelled) return;
        setChats(list.chats.filter((c) => !c.workflow?.spam));
        setStats(st);
        setNow(Date.now());
      })
      .catch(() => {
        if (cancelled) return;
        setChats(null);
        setStats(null);
      });
    return () => {
      cancelled = true;
    };
  }, [range]);

  // Zeros (not sample numbers) if the API cannot be reached
  const records = chats || [];
  const websiteChats = records.filter((c) => c.source !== "manual");
  const outcomes = liveOutcomes(websiteChats);
  const rows = topic === "All Topics" ? outcomes : outcomes.filter((r) => r.topic === topic);
  const totals = stats?.totals;
  const helpful = totals?.feedbackYes ?? 0;
  const notHelpful = totals?.feedbackNo ?? 0;
  const ratings = helpful + notHelpful;
  const helpfulPct = ratings ? Math.round((helpful / ratings) * 100) : 0;
  const complaints = records.filter((c) => c.manual?.category === "complaint");
  const summaryValue = (key: SummaryKey) =>
    key === "leads"
      ? rows.reduce((n, r) => n + r.leads, 0)
      : key === "bookings"
        ? rows.reduce((n, r) => n + (r.bookings ?? 0), 0)
        : key === "resolved"
          ? records.filter(isResolved).length
          : records.filter((c) => isOverdue(c, now)).length;
  const sum = (key: "leads" | "contacted" | "quotations" | "bookings") => rows.reduce((t, r) => t + (r[key] ?? 0), 0);
  const allTeams = teamRows(records, now);
  const teams = team === "All Teams" ? allTeams.filter((r) => r.assigned > 0) : allTeams.filter((r) => r.team === team);
  const owners = ownerRows(team === "All Teams" ? records : records.filter((c) => c.workflow?.team === team), now);
  const notHelpfulChats = websiteChats.filter((c) => c.feedback === "no");

  const exportCsv = () => {
    const header = ["Topic", "Leads Captured", "Contacted", "Quotations Sent", "Confirmed Bookings"];
    const lines = [...rows.map((r) => [r.topic, r.leads, r.contacted, dash(r.quotations), dash(r.bookings)]), ["Total", sum("leads"), sum("contacted"), sum("quotations"), sum("bookings")]];
    const csv = [header, ...lines].map((l) => l.join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `chatbot-report-${range.toLowerCase().replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const panelClass = (name: string) => `[grid-area:1/1] ${tab === name ? "" : "invisible pointer-events-none"}`;
  const panelProps = (name: string) => ({ "aria-hidden": tab !== name, inert: tab !== name });

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      {/* ── Header ── */}
      <PageHeader
        icon={BarChart3}
        title={
          <span className="flex items-center gap-[10px]">
            Reports <LiveChip />
          </span>
        }
        sub="Organic Mitra — enquiry outcomes, team response and visitor feedback"
      >
        <FilterSelect icon={CalendarDays} value={range} options={DATE_RANGES} onChange={setRange} label="Date range" />
        <FilterSelect icon={UserRound} value={team} options={TEAMS} onChange={setTeam} label="Team" />
        <FilterSelect icon={Tag} value={topic} options={TOPICS} onChange={setTopic} label="Topic" />
        <button type="button" onClick={exportCsv} className={primaryBtn}>
          <Download className="h-[12px] w-[12px]" /> Export Report
        </button>
      </PageHeader>

      {/* ── Tabs ── */}
      <div className="mb-[12px] flex w-fit items-center gap-[2px] rounded-[6px] border border-[#e2e8e4] bg-[#fafafa] p-[3px]" style={ringShadow}>
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`whitespace-nowrap rounded-[5px] px-[12px] py-[5px] text-[8.5px] font-semibold transition ${
              tab === t ? "bg-[#15633a] text-white shadow-[0_3px_8px_rgba(21,99,58,0.25)]" : "text-[#334155] hover:bg-white"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Tab panels share one grid cell, so switching tabs keeps the page height */}
      <div className="grid">
        <div {...panelProps(TABS[0])} className={`${panelClass(TABS[0])} flex flex-col`}>
          {/* Summary cards */}
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            {SUMMARY.map((s) => (
              <KpiCard key={s.key} title={s.title} value={chats ? summaryValue(s.key) : 0} icon={s.icon} tone={s.tone} footer={s.footer} href="/chatbot/inbox" />
            ))}
          </div>
          <p className={`mt-[4px] ${mutedText}`}>Bookings are counted only when linked to confirmed booking records.</p>

          <div className="mt-[12px] grid gap-[14px] xl:grid-cols-[1.6fr_1fr]">
            {/* Lead outcomes */}
            <section className={panel} style={ringShadow}>
              <PanelHeader icon={Tag} iconBg="bg-[#15633a]" title="Lead Outcomes by Topic" sub="Enquiries and conversion by topic" link={{ href: "/chatbot/inbox", label: "View Matching Leads" }} />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] border-collapse text-left">
                  <thead>
                    <tr className={theadRow}>
                      <th className={th}>Topic</th>
                      <th className={`${th} text-center`}>Leads Captured</th>
                      <th className={`${th} text-center`}>Contacted</th>
                      <th className={`${th} text-center`}>Quotations Sent</th>
                      <th className={`${th} text-center`}>Confirmed Bookings</th>
                    </tr>
                  </thead>
                  <tbody className={tbody}>
                    {rows.map((r) => (
                      <tr key={r.topic} className={tr}>
                        <td className={td}>{r.topic}</td>
                        <td className={`${td} text-center`}>{r.leads}</td>
                        <td className={`${td} text-center`}>{r.contacted}</td>
                        <td className={`${td} text-center`}>{dash(r.quotations)}</td>
                        <td className={`${td} text-center !text-[#23714a]`}>{dash(r.bookings)}</td>
                      </tr>
                    ))}
                    <tr className="bg-[#ebf6ee]">
                      <td className={`${td} !font-bold !text-[#15633a]`}>Total</td>
                      <td className={`${td} text-center !font-bold !text-[#15633a]`}>{sum("leads")}</td>
                      <td className={`${td} text-center !font-bold !text-[#15633a]`}>{sum("contacted")}</td>
                      <td className={`${td} text-center !font-bold !text-[#15633a]`}>{sum("quotations")}</td>
                      <td className={`${td} text-center !font-bold !text-[#15633a]`}>{sum("bookings")}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* Visitor feedback */}
            <section className={panel} style={ringShadow}>
              <PanelHeader icon={ThumbsUp} iconBg="bg-[#2f8a4c]" title="Visitor Feedback" sub="Ratings and complaints" />
              <div className="flex flex-1 flex-col gap-[8px] px-[12px] py-[10px]">
                <div className="grid grid-cols-3 gap-[8px]">
                  <MiniStat label="Helpful" value={helpful} icon={<ThumbsUp className="h-[13px] w-[13px] text-[#23714a]" />} iconClass="bg-[#e8f5e9]" valueClass="text-[#23714a]" />
                  <MiniStat label="Not Helpful" value={notHelpful} icon={<ThumbsDown className="h-[13px] w-[13px] text-[#c62828]" />} iconClass="bg-[#ffebee]" valueClass="text-[#c62828]" />
                  <MiniStat label="Total Ratings" value={ratings} icon={<Star className="h-[13px] w-[13px] text-[#15633a]" />} iconClass="bg-[#fdf6e3]" valueClass="text-[#15633a]" />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <span className={rowText}>Feedback Composition</span>
                    <span className="text-[8.5px] font-bold text-[#23714a]">{helpfulPct}% Helpful</span>
                  </div>
                  <div className="mt-[4px] h-[7px] overflow-hidden rounded-full bg-[#eef5f0]">
                    <div className="h-full rounded-full bg-[#166b40]" style={{ width: `${helpfulPct}%` }} />
                  </div>
                  <div className={`mt-[4px] flex items-center justify-between ${mutedText}`}>
                    <span className="flex items-center gap-[6px]">
                      <span className="h-[8px] w-[8px] rounded-full bg-[#166b40]" /> {helpfulPct}% Helpful ({helpful})
                    </span>
                    <span className="flex items-center gap-[6px]">
                      <span className="h-[8px] w-[8px] rounded-full bg-[#cbd5e1]" /> {ratings ? 100 - helpfulPct : 0}% Not Helpful ({notHelpful})
                    </span>
                  </div>
                </div>
                <div className="border-t border-[#f0f0ec] pt-[6px]">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#15633a]">Complaints</p>
                  <p className={mutedText}>Visitor complaints received and resolution status</p>
                </div>
                <div className="grid grid-cols-3 gap-[8px]">
                  <MiniStat label="Received" value={complaints.length} icon={<ExclamationIcon className="h-[16px] w-[16px] rounded-full bg-[#c62828] p-[3px] text-white" />} iconClass="bg-[#ffebee]" valueClass="text-[#c62828]" />
                  <MiniStat label="Resolved" value={complaints.filter(isResolved).length} icon={<Check className="h-[16px] w-[16px] rounded-full bg-[#23714a] p-[3px] text-white" strokeWidth={3} />} iconClass="bg-[#e8f5e9]" valueClass="text-[#23714a]" />
                  <MiniStat label="Open" value={complaints.filter((c) => !isResolved(c)).length} icon={<Clock3 className="h-[14px] w-[14px] text-[#15633a]" />} iconClass="bg-[#fdf6e3]" valueClass="text-[#15633a]" />
                </div>
                <div className="mt-auto flex items-center justify-between pt-[2px]">
                  <Link href="/chatbot/inbox" className="inline-flex items-center gap-1 text-[8.5px] font-bold text-[#15633a] hover:underline">
                    Review Feedback <ArrowRight className="h-[11px] w-[11px]" />
                  </Link>
                  <Link href="/chatbot/inbox" className="inline-flex items-center gap-1 text-[8.5px] font-bold text-[#15633a] hover:underline">
                    Open Complaints <ArrowRight className="h-[11px] w-[11px]" />
                  </Link>
                </div>
              </div>
            </section>
          </div>

          {/* Team response */}
          <section className={`${panel} mt-[14px]`} style={ringShadow}>
            <PanelHeader icon={Users} iconBg="bg-[#166b40]" title="Team Response & Resolution" sub="Human team replies · selected period" />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-left">
                <thead>
                  <tr className={theadRow}>
                    <th className={th}>Team</th>
                    <th className={`${th} text-center`}>Assigned</th>
                    <th className={`${th} text-center`} title={`First reply recorded within ${REPLY_TARGET_MIN} minutes`}>
                      First Reply Within 1 Hour
                    </th>
                    <th className={`${th} text-center`}>Avg First Reply</th>
                    <th className={`${th} text-center`}>Resolved</th>
                    <th className={`${th} text-center`}>Overdue</th>
                    <th className={`${th} text-right`}>Action</th>
                  </tr>
                </thead>
                <tbody className={tbody}>
                  {teams.length === 0 && (
                    <tr>
                      <td colSpan={7} className={`px-[12px] py-[10px] ${mutedText}`}>
                        No records are routed to {team === "All Teams" ? "a team" : team} in this period yet. Teams come from Forms &amp; Routing and from assigning in Inbox &amp; Leads.
                      </td>
                    </tr>
                  )}
                  {teams.map((r) => (
                    <tr key={r.team} className={tr}>
                      <td className={td}>
                        <span className="flex items-center gap-[10px]">
                          <span className={`grid h-[24px] w-[24px] place-items-center rounded-full text-white ${r.color}`}>
                            <Users className="h-[12px] w-[12px]" />
                          </span>
                          {r.team}
                        </span>
                      </td>
                      <td className={`${td} text-center`}>{r.assigned}</td>
                      <td className={`${td} text-center`}>{r.withinTarget == null ? "—" : <span className={`${badge} ${BADGE.green}`}>{r.withinTarget}%</span>}</td>
                      <td className={`${td} text-center`}>{r.avgReply}</td>
                      <td className={`${td} text-center`}>{r.resolved}</td>
                      <td className={`${td} text-center !text-[#c62828]`}>{r.overdue}</td>
                      <td className="px-[12px] py-[8px] text-right">
                        <Link href="/chatbot/inbox" className={actionBtn("blue")}>
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Team Performance: one row per person */}
        <section {...panelProps(TABS[1])} className={`${panelClass(TABS[1])} ${panel} self-start`} style={ringShadow}>
          <PanelHeader
            icon={UserRound}
            iconBg="bg-[#15633a]"
            title="Team Performance"
            sub={`Records assigned to each person in Inbox & Leads${team === "All Teams" ? "" : ` · ${team}`}`}
            link={{ href: "/chatbot/inbox", label: "Open Inbox & Leads" }}
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] border-collapse text-left">
              <thead>
                <tr className={theadRow}>
                  <th className={th}>Owner</th>
                  <th className={th}>Teams</th>
                  <th className={`${th} text-center`}>Open</th>
                  <th className={`${th} text-center`}>Resolved</th>
                  <th className={`${th} text-center`}>Overdue</th>
                  <th className={`${th} text-center`}>Avg First Reply</th>
                </tr>
              </thead>
              <tbody className={tbody}>
                {owners.length === 0 && (
                  <tr>
                    <td colSpan={6} className={`px-[12px] py-[10px] ${mutedText}`}>
                      Nobody has records assigned in this period yet.
                    </td>
                  </tr>
                )}
                {owners.map((o) => (
                  <tr key={o.owner} className={tr}>
                    <td className={td}>
                      <span className="flex items-center gap-[8px]">
                        <UserRound className="h-[14px] w-[14px] text-[#15633a]" /> {o.owner}
                      </span>
                    </td>
                    <td className={`px-[12px] py-[8px] ${mutedText}`}>{o.teams}</td>
                    <td className={`${td} text-center`}>{o.open}</td>
                    <td className={`${td} text-center`}>{o.resolved}</td>
                    <td className={`${td} text-center !text-[#c62828]`}>{o.overdue}</td>
                    <td className={`${td} text-center`}>{o.avgReply}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Feedback & Complaints: the records behind the numbers */}
        <div {...panelProps(TABS[2])} className={`${panelClass(TABS[2])} grid gap-[14px] self-start lg:grid-cols-2`}>
          {(
            [
              { title: "Not Helpful Ratings", sub: "Chats a visitor rated 👎", icon: ThumbsDown, list: notHelpfulChats, empty: "No 👎 ratings in this period." },
              { title: "Complaints", sub: "Complaints added in Inbox & Leads", icon: Clock3, list: complaints, empty: "No complaints in this period." },
            ] as const
          ).map((box) => (
            <section key={box.title} className={panel} style={ringShadow}>
              <PanelHeader icon={box.icon} iconBg="bg-[#2f8a4c]" title={box.title} sub={box.sub} link={{ href: "/chatbot/inbox", label: "Review in Inbox" }} />
              <div className="max-h-[420px] divide-y divide-[#f0f0ec] overflow-y-auto">
                {box.list.length === 0 && <p className={`px-[12px] py-[10px] ${mutedText}`}>{box.empty}</p>}
                {box.list.map((c) => (
                  <div key={c._id} className="flex items-center gap-[10px] px-[12px] py-[7px] transition hover:bg-slate-50/80">
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate ${rowText}`}>{c.lead?.name || c.visitorName || "Visitor"}</span>
                      <span className={`block truncate ${mutedText}`}>{c.manual?.detail || c.firstQuestion?.content || "Browsed the chatbot"}</span>
                    </span>
                    <span className={`${badge} ${isResolved(c) ? BADGE.green : BADGE.amber}`}>{c.workflow?.status || "New"}</span>
                    <span className={`w-[60px] shrink-0 text-right ${mutedText}`}>{new Date(c.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

      {/* ── Status bar ── */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 pb-[8px] pt-[10px]">
        <span className={`flex flex-wrap items-center gap-[12px] ${mutedText}`}>
          <span>
            <span className="font-semibold text-[#183a28]">Source:</span> Organic Mitra conversations and the Inbox &amp; Leads follow-up
          </span>
          <span className="h-[14px] w-px bg-[#cbd5e1]" />
          <LiveChip />
        </span>
        <span className={`text-right ${mutedText}`}>Response times use configured working hours. Feedback reflects submitted ratings only.</span>
      </div>
    </div>
  );
}
