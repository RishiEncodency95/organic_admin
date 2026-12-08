"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BrainCircuit,
  CalendarClock,
  Clock3,
  Cpu,
  ExternalLink,
  IndianRupee,
  Loader2,
  Mic,
  Pause,
  Phone,
  PhoneForwarded,
  PhoneIncoming,
  PhoneOutgoing,
  Play,
  Trash2,
  UserRoundX,
  X,
  type LucideIcon,
} from "lucide-react";
import { callingApi, type Caller, type CallerDetail } from "@/lib/callingApi";

/*
 * AI Calling → Callers → View: one caller in full — how often they called and were called (and when), how long they
 * talked, what it cost (the phone line, Organic Mitra's AI, and both), their recordings (played here) and transfers to the team.
 */

const RING_SHADOW = "rgba(0, 0, 0, 0.02) 0px 1px 3px 0px, rgba(27, 31, 35, 0.15) 0px 0px 0px 1px";
const rupees = (n: number) => `₹${(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const duration = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`);
const fmt = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) : "—";
const compact = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 10_000 ? `${(n / 1000).toFixed(1)}K` : n.toLocaleString("en-IN"));
const phoneOf = (customer: string) => (/^[6-9]\d{9}$/.test(customer) ? `+91 ${customer.slice(0, 5)} ${customer.slice(5)}` : customer);

const STATUS_TONE: Record<string, string> = {
  completed: "border-[#a5d6a7] bg-[#e8f5e9] text-[#23714a]",
  "in-progress": "border-[#b9dcc3] bg-[#e8f5ec] text-[#166b40]",
  ringing: "border-[#b9dcc3] bg-[#e8f5ec] text-[#166b40]",
};

/** One recording, played in place (fetched only when asked for) */
const RecordingButton = ({ callId }: { callId: string }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  if (url) return <audio src={url} controls autoPlay className="h-[28px] w-[210px]" />;
  return (
    <button
      type="button"
      disabled={loading}
      title={error || "Play the recording"}
      onClick={async () => {
        setLoading(true);
        setError("");
        try {
          setUrl(await callingApi.recordingUrl(callId));
        } catch (e) {
          setError((e as Error).message || "Couldn't load the recording");
        } finally {
          setLoading(false);
        }
      }}
      className={`flex h-[24px] items-center gap-[4px] rounded-[5px] border px-[7px] text-[10.4px] font-semibold transition ${
        error ? "border-red-300 bg-red-50 text-red-700" : "border-[#f6d27a] bg-[#fdf6e3] text-[#15633a] hover:bg-[#ffe8d5]"
      }`}
    >
      {loading ? <Loader2 className="h-[11px] w-[11px] animate-spin" /> : error ? <Pause className="h-[11px] w-[11px]" /> : <Play className="h-[11px] w-[11px]" />}
      {error ? "Retry" : "Play"}
    </button>
  );
};

export default function CallerModal({
  caller,
  detail,
  loading,
  busy,
  onClose,
  onForget,
  onDelete,
}: {
  caller: Caller;
  detail: CallerDetail | null;
  loading: boolean;
  busy: boolean;
  onClose: () => void;
  onForget: () => void;
  onDelete: () => void;
}) {
  // Esc closes it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const t = detail?.customer === caller.customer ? detail.totals : null;
  const name = caller.name || `Caller XXXXXX${caller.customer.slice(-4)}`;

  const cards: { icon: LucideIcon; label: string; value: string; sub: string; tone: string }[] = t
    ? [
        { icon: Phone, label: "Total Calls", value: String(t.calls), sub: `${t.inbound} called us · ${t.outbound} we called · ${t.missed} not answered`, tone: "text-[#15633a]" },
        { icon: Clock3, label: "Talked", value: duration(t.seconds), sub: `≈ ${duration(t.averageSeconds)} per answered call`, tone: "text-[#166b40]" },
        { icon: IndianRupee, label: "Total Cost", value: rupees(t.cost.totalInr), sub: `≈ ${rupees(t.cost.perMinuteInr)} per minute talked`, tone: "text-[#15633a]" },
        { icon: Phone, label: "Phone Line (Plivo)", value: rupees(t.cost.plivoInr), sub: "Call charges of the line", tone: "text-[#15633a]" },
        {
          icon: Cpu,
          label: "Organic Mitra's AI",
          value: rupees(t.cost.aiInr),
          sub: `Reply ${rupees(t.cost.aiParts.replyInr)} · Hearing ${rupees(t.cost.aiParts.hearingInr)} · Voice ${rupees(t.cost.aiParts.voiceInr)}`,
          tone: "text-[#7c3aed]",
        },
        { icon: Mic, label: "Recordings", value: String(t.recordings), sub: t.recordings ? `${duration(t.recordedSeconds)} recorded` : "No recording", tone: "text-[#15633a]" },
        { icon: PhoneForwarded, label: "To The Team", value: String(t.transfers), sub: `${t.transfersAnswered} picked up by a senior`, tone: "text-[#be123c]" },
        { icon: CalendarClock, label: "Last Call", value: fmt(t.lastAt).split(",")[0], sub: `${fmt(t.lastAt).split(", ")[1] || ""} · first ${fmt(t.firstAt)}`, tone: "text-[#15633a]" },
      ]
    : [];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0d2418]/55 p-[16px] backdrop-blur-[2px]" onClick={onClose} role="dialog" aria-modal="true">
      <div className="flex max-h-[92vh] w-full max-w-[980px] flex-col overflow-hidden rounded-[12px] bg-white" style={{ boxShadow: RING_SHADOW }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center gap-[12px] border-b border-[#e2e8e4] bg-[#fafafa] px-[18px] py-[12px]">
          <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full bg-[#15633a] text-[13px] font-bold text-white">
            {(caller.name || "C")
              .split(/\s+/)
              .map((w) => w[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[16px] font-bold text-[#15633a]">{name}</h2>
            <p className="mt-[1px] flex flex-wrap items-center gap-[8px] text-[11.2px] text-[#6c7587]">
              <span className="font-mono font-semibold text-[#15633a]">{phoneOf(caller.customer)}</span>
              {caller.known ? (
                <span className="inline-flex items-center gap-[3px] font-semibold text-[#15633a]">
                  <BrainCircuit className="h-[11px] w-[11px]" /> Organic Mitra remembers them
                </span>
              ) : (
                <span className="font-semibold">Organic Mitra has forgotten them</span>
              )}
              {caller.callback && <span className="font-semibold text-[#be123c]">· Asked for a call back</span>}
            </p>
          </div>
          {loading && <Loader2 className="h-[16px] w-[16px] animate-spin text-[#6c7587]" />}
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-[30px] w-[30px] place-items-center rounded-[7px] border border-[#e5e6e2] text-[#334155] transition hover:bg-slate-100">
            <X className="h-[15px] w-[15px]" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-[18px] py-[14px]">
          {!t ? (
            <p className="py-[40px] text-center text-[12.2px] text-[#6c7587]">{loading ? "Loading their calls…" : "Couldn't load this caller."}</p>
          ) : (
            <>
              {/* Totals and cost */}
              <div className="grid grid-cols-2 gap-[8px] md:grid-cols-4">
                {cards.map((c) => (
                  <div key={c.label} className="min-w-0 rounded-[8px] border border-[#e4e7eb] bg-[#f8fafc] px-[10px] py-[8px]">
                    <p className="flex items-center gap-[4px] text-[10.4px] font-bold uppercase tracking-wide text-[#94a3b8]">
                      <c.icon className="h-[11px] w-[11px]" /> {c.label}
                    </p>
                    <p className={`mt-[3px] truncate text-[18px] font-bold leading-tight ${c.tone}`}>{c.value}</p>
                    <p className="mt-[2px] truncate text-[10.4px] text-[#6c7587]" title={c.sub}>
                      {c.sub}
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-[6px] text-[10.4px] text-[#94a3b8]">
                ₹ at today&apos;s rate (₹{t.cost.rate.toFixed(2)} / US$) where a call&apos;s own rate isn&apos;t kept · Organic Mitra&apos;s AI: {compact(t.usage.tokens)} AI tokens, {t.usage.hearingMinutes} min heard,{" "}
                {compact(t.usage.voiceChars)} characters spoken
              </p>

              {caller.summary && (
                <div className="mt-[10px] rounded-[8px] border border-[#f6d27a] bg-[#fff8f2] px-[12px] py-[8px] text-[11.2px] leading-snug text-[#7c2d12]">
                  <b>What Organic Mitra remembers:</b> {caller.summary}
                </div>
              )}

              {/* Every call */}
              <p className="mt-[14px] text-[11.2px] font-bold uppercase tracking-wide text-[#15633a]">Calls ({t.calls})</p>
              <div className="mt-[6px] overflow-x-auto rounded-[8px] border border-[#e2e8e4]">
                <table className="w-full min-w-[760px] border-collapse text-left">
                  <thead>
                    <tr className="bg-[#15633a]">
                      {["Date & Time", "Direction", "Talked", "Status", "Team", "Cost", "Recording", ""].map((h) => (
                        <th key={h} className="whitespace-nowrap px-[10px] py-[7px] text-[10.4px] font-bold uppercase tracking-wide text-white">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f0ec]">
                    {(detail?.calls || []).map((call) => (
                      <tr key={call._id} className="hover:bg-slate-50/80">
                        <td className="whitespace-nowrap px-[10px] py-[7px] text-[11.2px] font-semibold text-[#172f22]">{fmt(call.at)}</td>
                        <td className="whitespace-nowrap px-[10px] py-[7px] text-[11.2px]">
                          {call.direction === "inbound" ? (
                            <span className="inline-flex items-center gap-[4px] font-semibold text-[#23714a]">
                              <PhoneIncoming className="h-[12px] w-[12px]" /> Called us
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-[4px] font-semibold text-[#166b40]">
                              <PhoneOutgoing className="h-[12px] w-[12px]" /> We called
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-[10px] py-[7px] text-[11.2px] font-semibold text-[#334155]">{call.seconds ? duration(call.seconds) : "—"}</td>
                        <td className="whitespace-nowrap px-[10px] py-[7px]">
                          <span
                            title={call.hangupCause || undefined}
                            className={`inline-flex h-[20px] items-center rounded-[4px] border px-[7px] text-[10px] font-bold capitalize ${STATUS_TONE[call.status] || "border-[#cbd5e1] bg-[#f1f5f9] text-[#475569]"}`}
                          >
                            {call.status || "—"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-[10px] py-[7px] text-[11.2px] text-[#334155]">{call.transfer ? (call.transfer === "answered" ? "Senior talked" : `Transfer: ${call.transfer}`) : "—"}</td>
                        <td className="whitespace-nowrap px-[10px] py-[7px] text-[11.2px] font-semibold text-[#15633a]">{call.costInr ? rupees(call.costInr) : "—"}</td>
                        <td className="whitespace-nowrap px-[10px] py-[7px]">{call.recorded ? <RecordingButton callId={call._id} /> : <span className="text-[11.2px] text-[#94a3b8]">—</span>}</td>
                        <td className="whitespace-nowrap px-[10px] py-[7px] text-right">
                          <Link href={`/calling/calls/${call._id}`} className="inline-flex items-center gap-[3px] text-[10.4px] font-semibold text-[#166b40] hover:underline">
                            Details <ExternalLink className="h-[10px] w-[10px]" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-[6px] text-[10.4px] text-[#94a3b8]">The Cost column is each call&apos;s phone line; Organic Mitra&apos;s AI is counted for the caller as a whole (above).</p>
            </>
          )}
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-end gap-[8px] border-t border-[#e2e8e4] bg-[#fafafa] px-[18px] py-[10px]">
          <button
            type="button"
            disabled={busy || !caller.known}
            onClick={onForget}
            className="flex h-[32px] items-center gap-[5px] rounded-[6px] border border-[#f6d27a] bg-[#fdf6e3] px-[12px] text-[11.2px] font-semibold text-[#15633a] transition hover:bg-[#ffe8d5] disabled:opacity-50"
          >
            <UserRoundX className="h-[13px] w-[13px]" /> {caller.known ? "Forget Caller" : "Already Forgotten"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onDelete}
            className="flex h-[32px] items-center gap-[5px] rounded-[6px] border border-red-300 bg-red-50 px-[12px] text-[11.2px] font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
          >
            <Trash2 className="h-[13px] w-[13px]" /> Delete Data
          </button>
          <button type="button" onClick={onClose} className="flex h-[32px] items-center rounded-[6px] bg-[#15633a] px-[16px] text-[11.2px] font-semibold text-white transition hover:bg-[#0f3220]">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
