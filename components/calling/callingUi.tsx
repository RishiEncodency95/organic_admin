"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Swal from "sweetalert2";
import { ArrowRight, Bot, Check, Copy, Download, Eye, EyeOff, Headset, Loader2, PhoneCall, PhoneIncoming, PhoneOutgoing, Play, Trash2, UserRound, X } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { BADGE, badge, mutedText, outlineBtn, primaryBtn, rowText } from "@/components/chatbot/chatbotTheme";
import {
  callingApi,
  type AgentDirection,
  type CallDetail,
  type CallDirection,
  type CallStatus,
  type CampaignStatus,
  type CampaignView,
  type ContactStatus,
  type NumberOption,
  type PhoneCallView,
  type VoiceAgentView,
} from "@/lib/callingApi";

/* ── Formatting ── */

/** 192 → "3m 12s", 45 → "45s", 0 → "—" */
export const duration = (seconds?: number) => {
  const s = Math.round(seconds || 0);
  if (!s) return "—";
  const m = Math.floor(s / 60);
  return m ? `${m}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`;
};

/** "9876543210" → "+91 98765 43210", "918031931931" → "+91 80 3193 1931"; other numbers as they are */
export const phone = (n?: string | null) => {
  const d = String(n || "").replace(/\D/g, "");
  const ten = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
  if (/^[6-9]\d{9}$/.test(ten)) return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
  if (ten.length === 10 && (d.length === 12 || d.length === 11)) return `+91 ${ten.slice(0, 2)} ${ten.slice(2, 6)} ${ten.slice(6)}`;
  return n ? (String(n).startsWith("+") || d.length < 11 ? String(n) : `+${d}`) : "—";
};

/** "16 Nov 2026, 1:35 pm" */
export const dateTime = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true })
    : "—";

/** "16 Nov 2026" */
export const dateOnly = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");

/** Rupees with paise: 1.5 → "₹1.50", 1234.5 → "₹1,234.50" */
export const rupees = (n?: number | null) =>
  typeof n === "number" && !Number.isNaN(n) ? `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—";

/** A call's cost in rupees (at its day's rate) */
export const callCost = (c: Pick<PhoneCallView, "cost">) =>
  c.cost?.inr !== undefined ? rupees(c.cost.inr) : c.cost?.amount && c.cost.rate ? rupees(c.cost.amount * c.cost.rate) : "—";

/** A long total: 4380 → "1h 13m", 714 → "11m 54s" */
export const longDuration = (seconds?: number) => {
  const s = Math.round(seconds || 0);
  if (s < 3600) return duration(s);
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
};

/** The agent's short name ("Organic Mitra — Moksha Helpline" → "Organic Mitra") */
export const agentShort = (c: Pick<PhoneCallView, "agentName">) => (c.agentName || "Organic Mitra").replace(/\s+—.*$/, "");

export const callerName = (c: Pick<PhoneCallView, "name">) => (c.name && c.name !== "Visitor" ? c.name : "Unknown caller");

/** Our number on the call: the one called (incoming) or the one shown (outgoing) */
export const lineOf = (c: Pick<PhoneCallView, "direction" | "from" | "to">) => (c.direction === "inbound" ? c.to : c.from);

export const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export const toast = (icon: "success" | "error" | "info" | "warning", title: string) =>
  void Swal.fire({ toast: true, position: "bottom", icon, title, showConfirmButton: false, timer: icon === "error" ? 3500 : 2500 });

/** "Are you sure?" — true when confirmed */
export const confirmAction = async (o: { title: string; text?: string; confirm: string; danger?: boolean }) =>
  (
    await Swal.fire({
      title: o.title,
      text: o.text,
      icon: o.danger ? "warning" : "question",
      showCancelButton: true,
      confirmButtonText: o.confirm,
      confirmButtonColor: o.danger ? "#c62828" : "#15633a",
      cancelButtonText: "Cancel",
      reverseButtons: true,
    })
  ).isConfirmed;

/* ── Form pieces ── */

export const inputCls =
  "h-[34px] w-full rounded-[6px] border border-[#e2e8e4] bg-white px-[10px] text-[9px] font-medium text-[#1e293b] outline-none transition placeholder:text-[#94a3b8] focus:border-[#166b40]/40 focus:ring-2 focus:ring-[#166b40]/10 disabled:bg-[#f8fafc] disabled:text-[#94a3b8]";
export const textareaCls =
  "w-full rounded-[6px] border border-[#e2e8e4] bg-white px-[10px] py-[7px] text-[9px] font-medium leading-[1.5] text-[#1e293b] outline-none transition placeholder:text-[#94a3b8] focus:border-[#166b40]/40 focus:ring-2 focus:ring-[#166b40]/10";
export const selectCls =
  "h-[32px] rounded-[6px] border border-[#e2e8e4] bg-white px-[8px] text-[8.5px] font-semibold text-[#334155] outline-none focus:border-[#166b40]/40";

export function FormField({ label, hint, required, children }: { label: ReactNode; hint?: ReactNode; required?: boolean; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className={`${rowText} mb-[4px] block`}>
        {label}
        {required && <span className="text-[#c62828]"> *</span>}
      </span>
      {children}
      {hint && <span className={`mt-[3px] block ${mutedText}`}>{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label, sub, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; sub?: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-start gap-[8px] rounded-[6px] text-left disabled:opacity-50"
    >
      <span className={`relative mt-[1px] h-[16px] w-[28px] shrink-0 rounded-full transition ${checked ? "bg-[#16a34a]" : "bg-[#cbd5e1]"}`}>
        <span className={`absolute top-[2px] h-[12px] w-[12px] rounded-full bg-white shadow transition-all ${checked ? "left-[14px]" : "left-[2px]"}`} />
      </span>
      <span className="min-w-0">
        <span className={`block ${rowText}`}>{label}</span>
        {sub && <span className={`block ${mutedText}`}>{sub}</span>}
      </span>
    </button>
  );
}

/** A value with a copy button (and a show / hide eye for secrets) */
export function CopyText({ value, secret = false, mono = true }: { value: string; secret?: boolean; mono?: boolean }) {
  const [shown, setShown] = useState(!secret);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast("error", "Couldn't copy — select the text and copy it");
    }
  };
  return (
    <div className="flex min-w-0 items-center gap-[6px]">
      <code
        className={`min-w-0 flex-1 truncate rounded-[5px] border border-[#e2e8e4] bg-[#f8fafc] px-[8px] py-[6px] text-[8px] text-[#183a28] ${mono ? "font-mono" : "font-semibold"}`}
        title={shown ? value : undefined}
      >
        {shown ? value : "•".repeat(Math.min(32, Math.max(12, value.length)))}
      </code>
      {secret && (
        <button type="button" onClick={() => setShown((s) => !s)} className={outlineBtn} aria-label={shown ? "Hide" : "Show"}>
          {shown ? <EyeOff className="h-[12px] w-[12px]" /> : <Eye className="h-[12px] w-[12px]" />}
        </button>
      )}
      <button type="button" onClick={copy} className={outlineBtn} aria-label="Copy">
        {copied ? <Check className="h-[12px] w-[12px] text-[#16a34a]" /> : <Copy className="h-[12px] w-[12px]" />}
      </button>
    </div>
  );
}

export function Notice({ tone = "navy", children }: { tone?: "navy" | "orange" | "red" | "green" | "amber"; children: ReactNode }) {
  const tones = {
    navy: "border-[#cfe9d6] bg-[#ebf6ee] text-[#15633a]",
    orange: "border-[#f6d27a] bg-[#fff8f1] text-[#9a3c04]",
    red: "border-[#ef9a9a] bg-[#ffebee] text-[#c62828]",
    green: "border-[#a5d6a7] bg-[#e8f5e9] text-[#23714a]",
    amber: "border-[#fde68a] bg-[#fffbeb] text-[#92400e]",
  };
  return <div className={`rounded-[7px] border px-[10px] py-[7px] text-[8.5px] font-semibold leading-[1.5] ${tones[tone]}`}>{children}</div>;
}

/* ── Badges ── */

const STATUS: Record<CallStatus, { label: string; tone: keyof typeof BADGE }> = {
  queued: { label: "Queued", tone: "grey" },
  ringing: { label: "Ringing", tone: "amber" },
  "in-progress": { label: "In progress", tone: "blue" },
  completed: { label: "Completed", tone: "green" },
  "no-answer": { label: "No answer", tone: "orange" },
  busy: { label: "Busy", tone: "orange" },
  failed: { label: "Failed", tone: "red" },
  cancelled: { label: "Cancelled", tone: "grey" },
};

export function StatusBadge({ status }: { status: CallStatus }) {
  const s = STATUS[status] || STATUS.failed;
  return <span className={`${badge} ${BADGE[s.tone]}`}>{s.label}</span>;
}

export function DirectionBadge({ direction }: { direction: CallDirection }) {
  const inbound = direction === "inbound";
  const Icon = inbound ? PhoneIncoming : PhoneOutgoing;
  return (
    <span className={`${badge} ${inbound ? BADGE.navy : BADGE.orange}`}>
      <Icon className="h-[11px] w-[11px]" /> {inbound ? "Incoming" : "Outgoing"}
    </span>
  );
}

export const STATUS_LABELS = STATUS;

/* ── Who talked: the agent, and the team member a call was handed to ── */

export type TransferState = "connecting" | "answered" | "no-answer" | "busy" | "failed" | "not-connected" | "declined";
export const TRANSFER_STATE: Record<TransferState, { label: string; tone: keyof typeof BADGE }> = {
  answered: { label: "Answered", tone: "green" },
  "no-answer": { label: "Not answered", tone: "orange" },
  busy: { label: "Busy", tone: "orange" },
  failed: { label: "Failed", tone: "red" },
  connecting: { label: "Connecting", tone: "amber" },
  "not-connected": { label: "Not connected", tone: "red" },
  // On hold, the caller asked not to be put through (the server's "declined"; 7 Dec 2026: missing here, it broke the page)
  declined: { label: "Caller declined", tone: "orange" },
};

/** How the handover went; still "connecting" once the call is over means it never got through */
export const transferState = (c: Pick<PhoneCallView, "transfer" | "endedAt">): TransferState => {
  const status = c.transfer?.status;
  if (status === "connecting" || !status) return c.endedAt ? "not-connected" : "connecting";
  // (a status this page doesn't know yet is shown as not connected, never a broken page)
  return status in TRANSFER_STATE ? (status as TransferState) : "not-connected";
};

export function TransferBadge({ call }: { call: Pick<PhoneCallView, "transfer" | "endedAt"> }) {
  const s = TRANSFER_STATE[transferState(call)];
  return <span className={`${badge} ${BADGE[s.tone]}`}>{s.label}</span>;
}

/** The agent (AI), then — when the call was handed over — the team member, how it went and how long they talked */
export function HandledBy({ call }: { call: Pick<PhoneCallView, "agentName" | "transfer" | "transferName" | "endedAt"> }) {
  return (
    <div className="min-w-0 space-y-[3px]">
      <p className={`flex items-center gap-[4px] whitespace-nowrap ${rowText}`}>
        <Bot className="h-[11px] w-[11px] shrink-0 text-[#15633a]" /> {agentShort(call)} <span className={mutedText}>(AI)</span>
      </p>
      {call.transfer?.to && (
        <p className={`flex flex-wrap items-center gap-[4px] ${rowText}`}>
          <ArrowRight className="h-[10px] w-[10px] shrink-0 text-[#94a3b8]" />
          <Headset className="h-[11px] w-[11px] shrink-0 text-[#15633a]" />
          <span className="whitespace-nowrap">{call.transferName || phone(call.transfer.to)}</span>
          <TransferBadge call={call} />
          {call.transfer.seconds ? <span className={mutedText}>{duration(call.transfer.seconds)}</span> : null}
        </p>
      )}
    </div>
  );
}

/** The WhatsApp sent after the call: to the caller, to the team */
export function WhatsAppMarks({ call }: { call: Pick<PhoneCallView, "whatsapp" | "afterCallAt" | "status"> }) {
  const w = call.whatsapp;
  if (!w?.customer && !w?.team) return <span className={mutedText}>{call.afterCallAt ? "—" : call.status === "completed" ? "Not sent" : "—"}</span>;
  const mark = (label: string, s?: { sent?: boolean; note?: string; to?: string }) => (
    <span
      title={s?.sent ? `Sent to ${s.to || ""}` : s?.note || "Not sent"}
      className={`${badge} ${s?.sent ? BADGE.green : BADGE.grey}`}
    >
      {s?.sent ? <Check className="h-[10px] w-[10px]" /> : <X className="h-[10px] w-[10px]" />} {label}
    </span>
  );
  return (
    <div className="flex flex-wrap gap-[4px]">
      {mark("Caller", w?.customer)}
      {mark("Team", w?.team)}
    </div>
  );
}

export const AGENT_DIRECTIONS: Record<AgentDirection, string> = { inbound: "Incoming calls", outbound: "Outgoing calls", both: "Incoming & outgoing" };

/** "ElevenLabs · Riya", "Sarvam · ishita", or the chatbot's voice */
export const voiceLabel = (a: { voice?: { provider?: string; voiceId?: string; voiceName?: string } }) =>
  a.voice?.provider === "elevenlabs"
    ? `ElevenLabs · ${a.voice.voiceName || a.voice.voiceId}`
    : a.voice?.provider === "sarvam"
      ? `Sarvam · ${a.voice.voiceId}`
      : "Chatbot's voice (Chatbot Settings)";

export function AgentDirectionBadge({ direction }: { direction: AgentDirection }) {
  const tone = direction === "inbound" ? BADGE.navy : direction === "outbound" ? BADGE.orange : BADGE.blue;
  return <span className={`${badge} ${tone}`}>{AGENT_DIRECTIONS[direction] || AGENT_DIRECTIONS.both}</span>;
}

export const CAMPAIGN_STATUS: Record<CampaignStatus, { label: string; tone: keyof typeof BADGE }> = {
  draft: { label: "Not started", tone: "grey" },
  running: { label: "Running", tone: "blue" },
  paused: { label: "Paused", tone: "amber" },
  completed: { label: "Completed", tone: "green" },
  cancelled: { label: "Cancelled", tone: "red" },
};

export function CampaignStatusBadge({ status }: { status: CampaignStatus }) {
  const s = CAMPAIGN_STATUS[status] || CAMPAIGN_STATUS.draft;
  return <span className={`${badge} ${BADGE[s.tone]}`}>{s.label}</span>;
}

/** A list's progress: called so far, answered, not answered, failed, on a call now */
export const progressOf = (c: Pick<CampaignView, "counts" | "total">) => {
  const n = (k: keyof CampaignView["counts"]) => c.counts[k] || 0;
  const waiting = n("pending") + n("calling");
  const done = Math.max(0, c.total - waiting);
  return { done, waiting, answered: n("answered"), unanswered: n("no-answer") + n("busy"), failed: n("failed"), calling: n("calling"), pct: c.total ? Math.round((done / c.total) * 100) : 0 };
};

/** The list's progress bar: answered (green), not answered (amber), failed (red), on a call (blue) */
export function ProgressBar({ c }: { c: Pick<CampaignView, "counts" | "total"> }) {
  const p = progressOf(c);
  const seg = (count: number) => `${c.total ? (count / c.total) * 100 : 0}%`;
  return (
    <div className="min-w-[160px]">
      <div className="flex h-[7px] overflow-hidden rounded-full bg-[#eef2f7]">
        <span className="bg-[#16a34a]" style={{ width: seg(p.answered) }} />
        <span className="bg-[#f59e0b]" style={{ width: seg(p.unanswered) }} />
        <span className="bg-[#dc2626]" style={{ width: seg(p.failed) }} />
        <span className="bg-[#3b82f6]" style={{ width: seg(p.calling) }} />
      </div>
      <p className={`mt-[3px] ${mutedText}`}>
        {p.done} of {c.total} called · {p.answered} answered{p.calling ? ` · ${p.calling} on a call` : ""}
      </p>
    </div>
  );
}

export const CONTACT_STATUS: Record<ContactStatus, { label: string; tone: keyof typeof BADGE }> = {
  pending: { label: "Waiting", tone: "grey" },
  calling: { label: "Calling", tone: "blue" },
  answered: { label: "Answered", tone: "green" },
  "no-answer": { label: "No answer", tone: "orange" },
  busy: { label: "Busy", tone: "orange" },
  failed: { label: "Failed", tone: "red" },
};

export function ContactStatusBadge({ status }: { status: ContactStatus }) {
  const s = CONTACT_STATUS[status] || CONTACT_STATUS.pending;
  return <span className={`${badge} ${BADGE[s.tone]}`}>{s.label}</span>;
}

/* ── Recording player: loaded with the admin's token on demand, never a public link ── */

export function RecordingPlayer({
  call,
  compact = false,
  onDeleted,
}: {
  call: Pick<PhoneCallView, "_id" | "recording" | "createdAt" | "customer" | "recordingDeletedAt">;
  compact?: boolean;
  /** Shows a delete button; called once the recording is deleted */
  onDeleted?: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const current = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (current.current) URL.revokeObjectURL(current.current);
    },
    []
  );

  if (!call.recording) return <span className={mutedText}>{call.recordingDeletedAt ? `Recording deleted ${dateOnly(call.recordingDeletedAt)}` : "No recording"}</span>;

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const next = await callingApi.recordingUrl(call._id);
      current.current = next;
      setUrl(next);
    } catch (e) {
      setError(errorText(e, "The recording couldn't be loaded."));
    } finally {
      setLoading(false);
    }
  };

  const download = () => {
    const day = new Date(call.createdAt).toISOString().slice(0, 10);
    void callingApi.downloadRecording(call._id, `call-${day}-${String(call.customer || "").slice(-4)}.mp3`).catch((e) => toast("error", errorText(e, "Download failed")));
  };

  const remove = async () => {
    if (!(await confirmAction({ title: "Delete this recording?", text: "It is deleted from Plivo too and can't be played again. What was said stays in the call's transcript.", confirm: "Delete", danger: true })))
      return;
    try {
      await callingApi.deleteRecording(call._id);
      toast("success", "Recording deleted");
      onDeleted?.();
    } catch (e) {
      toast("error", errorText(e, "Couldn't delete the recording"));
    }
  };

  return (
    <div className="flex min-w-0 items-center gap-[6px]">
      {url ? (
        <audio src={url} controls autoPlay className={compact ? "h-[30px] w-[210px]" : "h-[34px] w-full max-w-[420px]"} />
      ) : (
        <button type="button" onClick={load} disabled={loading} className={outlineBtn} title="Play the recording">
          {loading ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Play className="h-[12px] w-[12px]" />}
          {compact ? "Play" : `Play recording${call.recording.durationSec ? ` (${duration(call.recording.durationSec)})` : ""}`}
        </button>
      )}
      <button type="button" onClick={download} className={outlineBtn} title="Download the recording">
        <Download className="h-[12px] w-[12px]" />
      </button>
      {onDeleted && (
        <button type="button" onClick={remove} className={outlineBtn} title="Delete the recording">
          <Trash2 className="h-[12px] w-[12px]" />
        </button>
      )}
      {error && <span className="text-[7.5px] font-semibold text-[#c62828]">{error}</span>}
    </div>
  );
}

/* ── One call: details, recording, what was said, case notes ── */

const Fact = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="min-w-0">
    <p className={mutedText}>{label}</p>
    <div className={`mt-[2px] truncate ${rowText}`}>{value}</div>
  </div>
);

export function CallDetailModal({ id, onClose }: { id: string | null; onClose: () => void }) {
  // What was loaded, and for which call (another call's details are never shown while this one loads)
  const [loaded, setLoaded] = useState<{ id: string; detail?: CallDetail; error?: string } | null>(null);
  const detail = loaded && loaded.id === id ? loaded.detail : undefined;
  const error = loaded && loaded.id === id ? loaded.error || "" : "";

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    callingApi
      .get(id)
      .then((d) => !cancelled && setLoaded({ id, detail: d }))
      .catch((e) => !cancelled && setLoaded({ id, error: errorText(e, "The call couldn't be loaded.") }));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const c = detail?.call;
  const notes = detail?.memory;
  return (
    <Modal isOpen={Boolean(id)} onClose={onClose} title={c ? `${callerName(c)} · ${phone(c.customer)}` : "Call"} size="lg">
      {error && <p className="text-[8.5px] font-semibold text-[#c62828]">{error}</p>}
      {!c && !error && (
        <div className="flex items-center gap-2 py-6 text-[8.5px] font-semibold text-[#334155]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading the call…
        </div>
      )}
      {c && (
        <div className="space-y-[12px]">
          <div className="grid grid-cols-2 gap-[10px] rounded-[7px] border border-[#e2e8e4] bg-[#fafafa] p-[10px] md:grid-cols-4">
            <Fact label="Direction" value={<DirectionBadge direction={c.direction} />} />
            <Fact label="Status" value={<StatusBadge status={c.status} />} />
            <Fact label="Date & time" value={dateTime(c.answeredAt || c.createdAt)} />
            <Fact label="Duration" value={duration(c.durationSec)} />
            <Fact label={c.direction === "inbound" ? "Caller's number" : "Number called"} value={phone(c.customer)} />
            <Fact label={c.direction === "inbound" ? "Called on" : "Called from"} value={phone(lineOf(c))} />
            <Fact label="Agent" value={c.agentName || "Organic Mitra"} />
            <Fact label="Need" value={c.need || notes?.need || "—"} />
            <Fact label="Callback" value={detail?.callback?.status ? `${detail.callback.status}${detail.callback.preferredTime ? ` · ${detail.callback.preferredTime}` : ""}` : "—"} />
            <Fact label="Cost" value={callCost(c)} />
            {c.purpose && <Fact label="Why Organic Mitra called" value={c.purpose} />}
            {c.placedBy && <Fact label="Placed by" value={c.placedBy} />}
            {c.hangupCause && <Fact label="Ended" value={`${c.hangupCause}${c.hangupSource ? ` (${c.hangupSource})` : ""}`} />}
            {c.transfer?.to && (
              <Fact
                label="Handed to the team"
                value={`${c.transferName ? `${c.transferName} · ` : ""}${phone(c.transfer.to)} · ${TRANSFER_STATE[transferState(c)].label}${c.transfer.seconds ? ` · ${duration(c.transfer.seconds)}` : ""}`}
              />
            )}
          </div>

          <div>
            <p className={`mb-[4px] ${mutedText}`}>Recording</p>
            <RecordingPlayer
              call={c}
              onDeleted={() =>
                setLoaded((l) => (l?.detail ? { ...l, detail: { ...l.detail, call: { ...l.detail.call, recording: null, recordingDeletedAt: new Date().toISOString() } } } : l))
              }
            />
          </div>

          {(notes?.summary || notes?.nextAction) && (
            <div className="rounded-[7px] border border-[#f6d27a] bg-[#fff8f1] p-[10px]">
              <p className="text-[8.5px] font-bold uppercase tracking-wide text-[#15633a]">Organic Mitra&apos;s case notes</p>
              {notes?.summary && <p className={`mt-[4px] ${rowText} !font-medium`}>{notes.summary}</p>}
              {notes?.nextAction && (
                <p className={`mt-[4px] ${mutedText}`}>
                  <b>Next:</b> {notes.nextAction}
                </p>
              )}
            </div>
          )}

          <div>
            <p className={`mb-[4px] ${mutedText}`}>What was said</p>
            <div className="max-h-[320px] space-y-[6px] overflow-y-auto rounded-[7px] border border-[#e2e8e4] bg-white p-[10px]">
              {detail.transcript.length === 0 && <p className={mutedText}>Nothing was said in this call (or it hasn&apos;t been saved yet).</p>}
              {detail.transcript.map((line, i) => {
                const saumya = line.role === "assistant";
                return (
                  <div key={i} className={`flex gap-[6px] ${saumya ? "" : "flex-row-reverse"}`}>
                    <span className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full text-white ${saumya ? "bg-[#15633a]" : "bg-[#2f8a4c]"}`}>
                      {saumya ? <Bot className="h-[12px] w-[12px]" /> : <UserRound className="h-[12px] w-[12px]" />}
                    </span>
                    <div className={`max-w-[80%] rounded-[8px] px-[9px] py-[6px] ${saumya ? "bg-[#ebf6ee]" : "bg-[#fdf6e3]"}`}>
                      <p className="text-[8.5px] font-medium leading-[1.45] text-[#183a28]">{line.text}</p>
                      <p className="mt-[2px] text-[7px] font-medium text-[#68758d]">
                        {saumya ? c.agentName || "Organic Mitra" : callerName(c)} ·{" "}
                        {new Date(line.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true })}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ── Agents and numbers to choose from (Call now, Bulk Calling) ── */

/** The active agents that make outgoing calls, and the numbers calls can go out from; loaded while `open` */
export function useCallChoices(open: boolean) {
  const [choices, setChoices] = useState<{ agents: VoiceAgentView[]; numbers: NumberOption[] } | null>(null);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.all([callingApi.agents.list().catch(() => ({ agents: [] as VoiceAgentView[] })), callingApi.telephony.numbers().catch(() => ({ numbers: [] as NumberOption[] }))]).then(
      ([a, n]) => !cancelled && setChoices({ agents: a.agents.filter((x) => x.active && x.direction !== "inbound"), numbers: n.numbers })
    );
    return () => {
      cancelled = true;
    };
  }, [open]);
  return choices;
}

export function AgentSelect({ agents, value, onChange }: { agents: VoiceAgentView[]; value: string; onChange: (id: string) => void }) {
  const fallback = agents.find((a) => a.isDefault);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={`${selectCls} h-[34px] w-full`}>
      <option value="">{fallback ? `Default agent (${fallback.name})` : "Organic Mitra (no agent set up)"}</option>
      {agents.map((a) => (
        <option key={a._id} value={a._id}>
          {a.name}
          {a.isDefault ? " · default" : ""}
        </option>
      ))}
    </select>
  );
}

export function NumberSelect({ numbers, value, onChange }: { numbers: NumberOption[]; value: string; onChange: (id: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={`${selectCls} h-[34px] w-full`}>
      <option value="">Default caller number</option>
      {numbers.map((n) => (
        <option key={n._id} value={n._id}>
          {phone(n.number)}
          {n.label ? ` · ${n.label}` : ""}
          {n.isDefaultCaller ? " · default" : ""}
        </option>
      ))}
    </select>
  );
}

/* ── "Call now": Organic Mitra calls a number ── */

export function CallNowModal({
  open,
  onClose,
  onCalled,
  agentId: fixedAgent,
  agentDirection,
  title,
  defaultTo,
  defaultName,
  defaultPurpose,
  defaultContext,
  preferPreset,
}: {
  open: boolean;
  onClose: () => void;
  onCalled?: (call: PhoneCallView) => void;
  /** Call as this agent (its page's "Phone Call" test) */
  agentId?: string;
  /** That agent's calls: an incoming-calls agent is tested as if they had called the helpline */
  agentDirection?: AgentDirection;
  title?: string;
  /** Filled in when it opens: the number ("Call back"), and for a website form its name, reason and details */
  defaultTo?: string;
  defaultName?: string;
  defaultPurpose?: string;
  defaultContext?: string;
  /** The ready-made agent chosen at first (e.g. "form-followup") */
  preferPreset?: string;
}) {
  const [to, setTo] = useState("");
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [context, setContext] = useState("");
  const [agentId, setAgentId] = useState("");
  const [numberId, setNumberId] = useState("");
  const [asIncoming, setAsIncoming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState(false);
  const choices = useCallChoices(open);
  // Opened (again): what it was opened for is filled in
  const openKey = open ? `open|${defaultTo || ""}|${defaultName || ""}|${defaultPurpose || ""}|${defaultContext || ""}` : "closed";
  const [seenKey, setSeenKey] = useState(openKey);
  if (seenKey !== openKey) {
    setSeenKey(openKey);
    if (open) {
      setTo(defaultTo || "");
      setName(defaultName || "");
      setPurpose(defaultPurpose || "");
      setContext(defaultContext || "");
      setAsIncoming(agentDirection === "inbound");
      setPicked(false);
    }
  }
  // The agents are here: the ready-made one asked for is chosen
  if (open && choices && !picked) {
    setPicked(true);
    const preset = preferPreset ? choices.agents.find((a) => a.preset === preferPreset) : undefined;
    setAgentId(preset?._id || "");
  }
  const valid = /^[6-9]\d{9}$/.test(to.replace(/\D/g, "").replace(/^(91|0)(?=[6-9]\d{9}$)/, ""));
  const testAsIncoming = Boolean(fixedAgent) && (agentDirection === "inbound" || (agentDirection === "both" && asIncoming));

  const close = () => {
    setError("");
    onClose();
  };

  const call = async () => {
    setBusy(true);
    setError("");
    try {
      const { call: placed } = await callingApi.call({
        to,
        purpose: testAsIncoming ? undefined : purpose.trim() || undefined,
        agentId: fixedAgent || agentId || undefined,
        numberId: numberId || undefined,
        name: name.trim() || undefined,
        context: context.trim() || undefined,
        ...(testAsIncoming ? { testAs: "inbound" as const } : {}),
      });
      toast("success", `Calling ${phone(placed.customer)}…`);
      setTo("");
      setPurpose("");
      setContext("");
      onCalled?.(placed);
      close();
    } catch (e) {
      setError(errorText(e, "The call couldn't be placed."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={close}
      title={title || "Call now"}
      size="md"
      footer={
        <div className="flex justify-end gap-[8px]">
          <button type="button" onClick={close} className={outlineBtn}>
            Cancel
          </button>
          <button type="button" onClick={call} disabled={!valid || busy} className={primaryBtn}>
            {busy ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <PhoneCall className="h-[12px] w-[12px]" />} Call now
          </button>
        </div>
      }
    >
      <div className="space-y-[10px]">
        <div className="grid gap-[10px] sm:grid-cols-2">
          <FormField label="Mobile number" required>
            <input value={to} onChange={(e) => setTo(e.target.value)} inputMode="tel" placeholder="98765 43210" className={inputCls} />
          </FormField>
          <FormField label="Name (optional)" hint="She greets them by it">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Rahul" className={inputCls} />
          </FormField>
        </div>
        {fixedAgent && agentDirection === "both" && (
          <Toggle checked={asIncoming} onChange={setAsIncoming} label="Talk as on an incoming call" sub="Off: as on a call she makes (with its reason)." />
        )}
        {testAsIncoming && (
          <Notice tone="navy">The agent calls this number and talks as if you had called the helpline — its incoming greeting and rules — so you can hear it on your phone.</Notice>
        )}
        <div className={`grid gap-[10px] ${fixedAgent ? "" : "sm:grid-cols-2"}`}>
          {!fixedAgent && (
            <FormField label="Agent">
              <AgentSelect agents={choices?.agents || []} value={agentId} onChange={setAgentId} />
            </FormField>
          )}
          <FormField label="Call from">
            <NumberSelect numbers={choices?.numbers || []} value={numberId} onChange={setNumberId} />
          </FormField>
        </div>
        {!testAsIncoming && (
          <FormField label="Why the agent is calling (optional, said after the greeting, in Hindi)">
            <textarea
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              rows={2}
              placeholder="आपने हमारी वेबसाइट पर प्री-बुकिंग के बारे में पूछा था, उसी के लिए कॉल किया है।"
              className={textareaCls}
            />
          </FormField>
        )}
        <FormField label="What the agent should know about them (optional)" hint="e.g. the website form they filled: the service, city, when, their message. She uses it and never reads it out.">
          <textarea value={context} onChange={(e) => setContext(e.target.value)} rows={3} placeholder="Book a Stand form, 14 Nov: organic spices, Jaipur, wants a call in the evening." className={textareaCls} />
        </FormField>
        <p className={mutedText}>
          Call only people who asked Bharat Organic Expo for help or are customers, between 9 AM and 9 PM (TRAI rules). The conversation is saved in Chat Conversations and Call Logs.
        </p>
        {error && <p className="text-[8.5px] font-semibold text-[#c62828]">{error}</p>}
      </div>
    </Modal>
  );
}

/* ── "AI Call" on a website form (Contact Us, Pre-Booking, Services Enquiry) ── */

export function FormCallButton({
  phone: number,
  name,
  purpose,
  context,
  className,
}: {
  phone: string;
  name?: string;
  /** Why she is calling, in Hindi (said after her greeting) */
  purpose: string;
  /** What the form says, for the agent */
  context: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        title="AI call: the Website Form Follow-up agent calls them about this form"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className={
          className ||
          "flex h-[25px] w-[25px] items-center justify-center rounded-[6px] border border-[#166b40]/30 bg-[#166b40]/10 text-[#166b40] shadow-[0_2px_6px_rgba(22,107,64,0.12)] transition-all hover:scale-105 hover:bg-[#166b40]/20 active:scale-95"
        }
      >
        <Bot className="h-[12px] w-[12px]" />
      </button>
      <CallNowModal
        open={open}
        onClose={() => setOpen(false)}
        title="AI call about this form"
        defaultTo={number}
        defaultName={name}
        defaultPurpose={purpose}
        defaultContext={context}
        preferPreset="form-followup"
      />
    </>
  );
}
