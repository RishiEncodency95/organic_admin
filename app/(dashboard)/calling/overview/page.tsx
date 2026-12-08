"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  Clock3,
  Headset,
  IndianRupee,
  MessageCircle,
  Mic,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  RefreshCw,
  Settings2,
  Timer,
  TrendingUp,
  UserRound,
  XCircle,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { daysInRange, resolveRange, type RangeKey } from "@/components/chatbot/DateRangeFilter";
import { KpiCard, PageHeader, PanelHeader, iconBtn, mutedText, panel, primaryBtn, ringShadow, rowText } from "@/components/chatbot/chatbotTheme";
import CallsTable from "@/components/calling/CallsTable";
import { CallNowModal, STATUS_LABELS, duration, rupees } from "@/components/calling/callingUi";
import { callingApi, type CallStatus, type CallingOverview, type CallingStatus, type PhoneCallView } from "@/lib/callingApi";

/*
 * Calling Overview — Organic Mitra on phone calls (Plivo): live numbers from /admin/calling/overview, the latest calls and
 * whether the phone line is set up. Styled like Chatbot Overview (components/chatbot/chatbotTheme).
 */

const RANGES = [
  { label: "Today", key: "today" },
  { label: "Yesterday", key: "yesterday" },
  { label: "Last 7 Days", key: "7d" },
  { label: "Last 30 Days", key: "30d" },
  { label: "All Time", key: "all" },
] as const satisfies readonly { label: string; key: RangeKey }[];

const OUTCOME_ORDER: CallStatus[] = ["completed", "no-answer", "busy", "failed", "cancelled", "in-progress", "ringing", "queued"];
const OUTCOME_BAR: Partial<Record<CallStatus, string>> = {
  completed: "bg-[#23714a]",
  "no-answer": "bg-[#2f8a4c]",
  busy: "bg-[#f2b632]",
  failed: "bg-[#c62828]",
  cancelled: "bg-[#94a3b8]",
  "in-progress": "bg-[#166b40]",
  ringing: "bg-[#b45309]",
  queued: "bg-[#cbd5e1]",
};

export default function CallingOverviewPage() {
  const [range, setRange] = useState<RangeKey>("7d");
  const [reloadKey, setReloadKey] = useState(0);
  const queryKey = `${range}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const spin = loadedKey !== queryKey;
  const [overview, setOverview] = useState<CallingOverview | null>(null);
  const [recent, setRecent] = useState<PhoneCallView[] | null>(null);
  const [status, setStatus] = useState<CallingStatus | null>(null);
  const [error, setError] = useState("");
  const [calling, setCalling] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const q = resolveRange({ key: range });
    Promise.all([callingApi.overview(q), callingApi.list({ ...q, limit: 10 }, true), callingApi.status()])
      .then(([o, list, s]) => {
        if (cancelled) return;
        setOverview(o);
        setRecent(list.calls);
        setStatus(s);
        setError("");
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Couldn't load the calls."))
      .finally(() => !cancelled && setLoadedKey(queryKey));
    return () => {
      cancelled = true;
    };
  }, [range, queryKey]);

  const refresh = () => setReloadKey((k) => k + 1);
  const o = overview;
  const v = (n?: number) => (o ? String(n ?? 0) : "—");

  const byDay = new Map((o?.days || []).map((d) => [d.date, d]));
  const daily = daysInRange({ key: range }, o?.days?.[0]?.date).map((date) => ({
    day: new Date(`${date}T00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
    Incoming: byDay.get(date)?.inbound || 0,
    Outgoing: byDay.get(date)?.outbound || 0,
  }));

  const outcomes = OUTCOME_ORDER.map((s) => ({ status: s, count: o?.outcomes?.[s] || 0 })).filter((x) => x.count > 0);
  const outcomeMax = Math.max(1, ...outcomes.map((x) => x.count));

  const checks = [
    { label: `Plivo connected${status?.configs ? ` · ${status.configs} configuration${status.configs === 1 ? "" : "s"} in Telephony` : " (server settings)"}`, ok: status?.plivo },
    { label: `Phone number${status?.number ? ` · ${status.number}` : ""}`, ok: Boolean(status?.number) },
    { label: `Voice agents${status ? ` · ${status.agents || "none yet — Organic Mitra as she is"}` : ""}`, ok: Boolean(status?.agents) },
    { label: "Organic Mitra's voice (Deepgram · OpenAI · ElevenLabs / Sarvam)", ok: status?.voicePipeline },
    { label: "Taking calls now (today's minutes not used up)", ok: status?.available },
    { label: "Calls recorded", ok: status?.recording },
  ];

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={PhoneCall} title="Calling Overview" sub="Phone calls with the AI agents — incoming & outgoing, with the chatbot's knowledge">
        <div className="flex items-center gap-[2px] rounded-[6px] border border-[#e2e8e4] bg-[#fafafa] p-[3px]" style={ringShadow}>
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRange(r.key)}
              className={`whitespace-nowrap rounded-[5px] px-[9px] py-[4px] text-[8.5px] font-semibold transition ${
                range === r.key ? "bg-[#15633a] text-white shadow-[0_3px_8px_rgba(21,99,58,0.25)]" : "text-[#334155] hover:bg-white"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={refresh} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${spin ? "animate-spin" : ""}`} />
        </button>
        <button type="button" onClick={() => setCalling(true)} className={primaryBtn}>
          <PhoneOutgoing className="h-[12px] w-[12px]" /> Call now
        </button>
      </PageHeader>

      {error && <p className="mb-[10px] rounded-[6px] border border-[#ef9a9a] bg-[#ffebee] px-[10px] py-[6px] text-[8.5px] font-semibold text-[#c62828]">{error}</p>}

      <div className="grid shrink-0 grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard title="Total Calls" value={v(o?.calls)} icon={PhoneCall} tone="navy" footer="View call details" href="/calling/calls" loading={spin && !o} />
        <KpiCard title="Incoming" value={v(o?.inbound)} icon={PhoneIncoming} tone="blue" footer="Inbound calls" href="/calling/inbound" loading={spin && !o} />
        <KpiCard title="Outgoing" value={v(o?.outbound)} icon={PhoneOutgoing} tone="orange" footer="Outbound calls" href="/calling/outbound" loading={spin && !o} />
        <KpiCard title="Answered" value={v(o?.answered)} icon={CheckCircle2} tone="green" footer="Calls that connected" href="/calling/calls?status=completed" loading={spin && !o} />
        <KpiCard title="Missed / Not Answered" value={v(o?.missed)} icon={PhoneMissed} tone="red" footer="No answer, busy, failed" href="/calling/calls?status=no-answer" loading={spin && !o} />
        <KpiCard title="Leads (Callbacks)" value={v(o?.leads)} icon={UserRound} tone="orange" footer="Phone leads & callbacks" href="/calling/leads" loading={spin && !o} />
      </div>
      <div className="mt-2 grid shrink-0 grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
        <KpiCard title="Minutes Talked" value={o ? String(o.minutes) : "—"} icon={Clock3} tone="navy" loading={spin && !o} />
        <KpiCard title="Avg. Call Length" value={o ? duration(o.avgSeconds) : "—"} icon={Timer} tone="blue" loading={spin && !o} />
        {/* No footers in this row: the cards stay as low as Minutes Talked (the details are on Call Recordings) */}
        <KpiCard title="Call Cost (₹)" value={o ? rupees(o.cost.inr) : "—"} icon={IndianRupee} tone="green" loading={spin && !o} />
        <KpiCard title="Transferred to Team" value={v(o?.transferred)} icon={Headset} tone="orange" loading={spin && !o} />
        <KpiCard title="WhatsApp Sent" value={v(o?.whatsappCustomer)} icon={MessageCircle} tone="green" loading={spin && !o} />
        <KpiCard title="Recordings" value={v(o?.recorded)} icon={Mic} tone="orange" href="/calling/recordings" loading={spin && !o} />
        <KpiCard title="Live Now" value={v(o?.live)} icon={Activity} tone="red" loading={spin && !o} />
      </div>

      <div className="mt-[14px] grid gap-[14px] xl:grid-cols-[1.6fr_1fr]">
        <section className={panel} style={ringShadow}>
          <PanelHeader icon={TrendingUp} title="Day-wise Calls" sub="Incoming and outgoing calls per day" />
          <div className="h-[230px] px-[10px] pb-[6px] pt-[10px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={daily} margin={{ top: 10, right: 14, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="callIn" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#166b40" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#166b40" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="callOut" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2f8a4c" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#2f8a4c" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#eef0f4" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 10, fill: "#68758d" }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#68758d" }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
                <Area type="monotone" dataKey="Incoming" stroke="#166b40" strokeWidth={2} fill="url(#callIn)" />
                <Area type="monotone" dataKey="Outgoing" stroke="#2f8a4c" strokeWidth={2} fill="url(#callOut)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className={panel} style={ringShadow}>
          <PanelHeader icon={PhoneCall} iconBg="bg-[#2f8a4c]" title="Call Outcomes" sub={o ? `${o.calls} calls` : undefined} />
          <div className="space-y-[9px] px-[14px] py-[12px]">
            {outcomes.length === 0 && <p className={mutedText}>No calls in this period yet.</p>}
            {outcomes.map((x) => (
              <div key={x.status}>
                <div className="mb-[3px] flex items-center justify-between">
                  <span className={rowText}>{STATUS_LABELS[x.status]?.label || x.status}</span>
                  <span className={rowText}>{x.count}</span>
                </div>
                <div className="h-[6px] overflow-hidden rounded-full bg-[#f1f5f9]">
                  <div className={`h-full rounded-full ${OUTCOME_BAR[x.status] || "bg-[#15633a]"}`} style={{ width: `${(x.count / outcomeMax) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className={`${panel} mt-[14px]`} style={ringShadow}>
        <PanelHeader icon={PhoneCall} title="Recent Calls" sub="Who talked, talk time, cost and the WhatsApp sent after each call" link={{ href: "/calling/calls", label: "All calls" }} />
        <CallsTable calls={recent} loading={spin} empty="No calls in this period yet." />
      </section>

      <div className="mb-[16px] mt-[14px] grid gap-[14px] xl:grid-cols-2">
        <section className={panel} style={ringShadow}>
          <PanelHeader icon={Settings2} iconBg="bg-[#166b40]" title="Phone Line Setup" link={{ href: "/calling/telephony", label: "Telephony" }} />
          <div className="space-y-[8px] px-[14px] py-[12px]">
            {checks.map((c) => (
              <div key={c.label} className="flex items-center gap-[8px]">
                {status ? (
                  c.ok ? (
                    <CheckCircle2 className="h-[15px] w-[15px] shrink-0 text-[#23714a]" />
                  ) : (
                    <XCircle className="h-[15px] w-[15px] shrink-0 text-[#c62828]" />
                  )
                ) : (
                  <span className="h-[15px] w-[15px] shrink-0 rounded-full bg-[#e2e8f0]" />
                )}
                <span className={rowText}>{c.label}</span>
              </div>
            ))}
            <p className={`pt-[4px] ${mutedText}`}>
              Agents use the same knowledge (AI Training) as the website chatbot, plus their own files (Knowledge Base) and voice (Voice Agents). Every call&apos;s conversation is saved in{" "}
              <Link href="/chatbot/conversations" className="font-bold text-[#15633a] hover:underline">
                Chat Conversations
              </Link>
              .
            </p>
          </div>
        </section>

        <section className={panel} style={ringShadow}>
          <PanelHeader icon={MessageCircle} iconBg="bg-[#23714a]" title="After Every Call" link={{ href: "/message-templates", label: "Message Templates" }} />
          <div className="space-y-[8px] px-[14px] py-[12px]">
            {[
              ["Call report", "The AI reads what was said and writes the summary, conclusion, need and next step (on the call's page)."],
              ["WhatsApp to the caller", "What they asked about and what happens next, in their language, with the talk time and their call back."],
              ["WhatsApp to the team", "Who talked (agent / team after a transfer), talk time, cost in ₹, summary and a link to the call."],
              ["Call back", "When they ask for one, the callback's own WhatsApp goes to them and to the admin as well."],
            ].map(([title, text]) => (
              <div key={title} className="flex items-start gap-[8px]">
                <CheckCircle2 className="mt-[1px] h-[14px] w-[14px] shrink-0 text-[#23714a]" />
                <p className={rowText}>
                  {title} <span className={`${mutedText} !font-medium`}>— {text}</span>
                </p>
              </div>
            ))}
            <p className={`pt-[4px] ${mutedText}`}>
              The wording, the team&apos;s number(s) and on / off are in{" "}
              <Link href="/message-templates" className="font-bold text-[#15633a] hover:underline">
                Message Templates → WhatsApp → AI Calling
              </Link>
              .
            </p>
          </div>
        </section>
      </div>

      <CallNowModal open={calling} onClose={() => setCalling(false)} onCalled={refresh} />
    </div>
  );
}
