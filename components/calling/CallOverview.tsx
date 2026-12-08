"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowLeft,
  Bot,
  CalendarClock,
  Check,
  CircleStop,
  ClipboardList,
  Headset,
  Loader2,
  MessageCircle,
  Mic,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  Printer,
  RefreshCw,
  Send,
  Sparkles,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { BADGE, badge } from "@/components/chatbot/chatbotTheme";
import {
  CallNowModal,
  DirectionBadge,
  RecordingPlayer,
  StatusBadge,
  TRANSFER_STATE,
  TransferBadge,
  agentShort,
  callCost,
  callerName,
  confirmAction,
  dateTime,
  duration,
  errorText,
  lineOf,
  phone,
  toast,
  transferState,
} from "@/components/calling/callingUi";
import { callingApi, type CallDetail, type PhoneCallView, type WhatsAppSent } from "@/lib/callingApi";

/*
 * One call, as a full page (AI Calling → Call Details / Recordings → Details), laid out like the CityCalls admin's
 * Registration Overview: a top bar, the call at a glance, its details two to a row, then the summary and conclusion,
 * who talked (the agent, the team after a transfer), the WhatsApp sent after it, what happened when, the recording and
 * what was said.
 */

/* ── The overview's building blocks (label / value grid, section headings) ── */

function DetailTable({ children }: { children: ReactNode }) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full border-collapse border border-[#e2e7ef]">
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Th({ children }: { children: ReactNode }) {
  return <th className="w-1/4 border border-[#e2e7ef] bg-[#f4f7fc] px-[12px] py-[9px] text-left align-middle text-[10px] font-bold text-[#475569]">{children}</th>;
}

function Td({ children, colSpan, className = "", style }: { children?: ReactNode; colSpan?: number; className?: string; style?: CSSProperties }) {
  const empty = children === undefined || children === null || children === "" || children === false;
  return (
    <td colSpan={colSpan} style={style} className={`w-1/4 border border-[#e2e7ef] bg-white px-[12px] py-[9px] text-left align-middle text-[10px] text-[#1e293b] ${className}`}>
      {empty ? <span className="text-[#94a3b8]">—</span> : children}
    </td>
  );
}

function SectionHeading({ children, action, id }: { children: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div id={id} className="mb-[12px] flex scroll-mt-[80px] flex-col justify-between gap-[10px] sm:flex-row sm:items-center">
      <div className="flex items-center gap-[10px]">
        <div className="h-[18px] w-[4px] rounded-full bg-[#2f8a4c]" />
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#15633a]">{children}</h2>
      </div>
      {action}
    </div>
  );
}

const time = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true }) : "";

/* ── WhatsApp after the call ── */

function SentCell({ s, waiting }: { s?: WhatsAppSent; waiting: boolean }) {
  if (!s)
    return (
      <span className="text-[#94a3b8]">{waiting ? "Sent a few seconds after the call ends" : "Not sent (the call ended before this was added)"}</span>
    );
  return s.sent ? (
    <span className="flex flex-wrap items-center gap-[6px]">
      <span className={`${badge} ${BADGE.green}`}>
        <Check className="h-[10px] w-[10px]" /> Sent
      </span>
      <span className="font-semibold">{s.to}</span>
      {s.at && <span className="text-[#64748b]">{dateTime(s.at)}</span>}
    </span>
  ) : (
    <span className="flex flex-wrap items-center gap-[6px]">
      <span className={`${badge} ${BADGE.grey}`}>
        <X className="h-[10px] w-[10px]" /> Not sent
      </span>
      <span className="text-[#64748b]">{s.note || ""}</span>
    </span>
  );
}

/* ── What happened when ── */

type Step = { at: string; title: string; note?: string; icon: LucideIcon; tone: "navy" | "green" | "orange" | "red" | "grey" };
const STEP_TONE: Record<Step["tone"], { dot: string; card: string }> = {
  navy: { dot: "bg-[#15633a]", card: "border-[#cfe9d6] bg-[#ebf6ee]/60" },
  green: { dot: "bg-[#23714a]", card: "border-[#a5d6a7] bg-[#e8f5e9]/60" },
  orange: { dot: "bg-[#2f8a4c]", card: "border-[#f6d27a] bg-[#fff8f1]" },
  red: { dot: "bg-[#c62828]", card: "border-[#ef9a9a] bg-[#ffebee]/60" },
  grey: { dot: "bg-[#94a3b8]", card: "border-[#e2e8f0] bg-[#f8fafc]" },
};

const stepsOf = (d: CallDetail): Step[] => {
  const c = d.call;
  const agent = agentShort(c);
  const steps: Step[] = [];
  steps.push(
    c.direction === "inbound"
      ? { at: c.createdAt, title: "Call came in", note: `${callerName(c)} (${phone(c.customer)}) called ${phone(lineOf(c))}`, icon: PhoneIncoming, tone: "navy" }
      : {
          at: c.createdAt,
          title: "Call placed",
          note: `${agent} called ${callerName(c)} (${phone(c.customer)})${c.placedBy ? ` — placed by ${c.placedBy}` : ""}${c.purpose ? ` · ${c.purpose}` : ""}`,
          icon: PhoneOutgoing,
          tone: "orange",
        }
  );
  if (c.answeredAt) steps.push({ at: c.answeredAt, title: `Answered — ${agent} (AI) talking`, icon: Bot, tone: "navy" });
  const cb = d.callback;
  if (cb?.status && cb.requestedAt && new Date(cb.requestedAt).getTime() >= new Date(c.answeredAt || c.createdAt).getTime() - 5000)
    steps.push({
      at: cb.requestedAt,
      title: "Call back requested",
      note: [cb.preferredTime && `When: ${cb.preferredTime}`, cb.language && `Language: ${cb.language}`].filter(Boolean).join(" · ") || undefined,
      icon: CalendarClock,
      tone: "orange",
    });
  if (c.transfer?.at) {
    const s = transferState(c);
    steps.push({
      at: c.transfer.at,
      title: "Handed to the team",
      note: `${c.transferName ? `${c.transferName} · ` : ""}${phone(c.transfer.to)} — ${TRANSFER_STATE[s].label}${c.transfer.seconds ? `, talked ${duration(c.transfer.seconds)}` : ""}`,
      icon: Headset,
      tone: s === "answered" ? "green" : s === "connecting" ? "orange" : "red",
    });
  }
  if (c.endedAt)
    steps.push({
      at: c.endedAt,
      title: "Call ended",
      note: [`Talk time ${duration(c.durationSec)}`, c.hangupCause && `${c.hangupCause}${c.hangupSource ? ` (${c.hangupSource})` : ""}`, c.cost && `cost ${callCost(c)}`].filter(Boolean).join(" · "),
      icon: CircleStop,
      tone: c.status === "completed" ? "grey" : "red",
    });
  if (c.recording?.at) steps.push({ at: c.recording.at, title: "Recording saved", note: duration(c.recording.durationSec), icon: Mic, tone: "grey" });
  if (c.report?.at) steps.push({ at: c.report.at, title: "Summary written by the AI", icon: Sparkles, tone: "navy" });
  for (const [who, s] of [
    ["the caller", c.whatsapp?.customer],
    ["the team", c.whatsapp?.team],
  ] as const) {
    if (s?.at) steps.push({ at: s.at, title: `WhatsApp to ${who} ${s.sent ? "sent" : "not sent"}`, note: s.sent ? s.to : s.note, icon: MessageCircle, tone: s.sent ? "green" : "red" });
  }
  return steps.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
};

function Timeline({ steps }: { steps: Step[] }) {
  return (
    <ol className="relative ml-[12px] space-y-[12px] border-l-2 border-[#e2e8f0] pl-[22px]">
      {steps.map((s, i) => {
        const tone = STEP_TONE[s.tone];
        const Icon = s.icon;
        return (
          <li key={`${s.title}-${i}`} className="relative">
            <span className={`absolute -left-[33px] top-[6px] flex h-[22px] w-[22px] items-center justify-center rounded-full text-white ring-4 ring-white ${tone.dot}`}>
              <Icon className="h-[12px] w-[12px]" />
            </span>
            <div className={`border px-[12px] py-[8px] ${tone.card}`}>
              <div className="flex flex-wrap items-center justify-between gap-[8px]">
                <p className="text-[10px] font-bold text-[#1e293b]">{s.title}</p>
                <p className="text-[9px] font-semibold text-[#64748b]">{dateTime(s.at)}</p>
              </div>
              {s.note && <p className="mt-[3px] text-[10px] leading-relaxed text-[#334155]">{s.note}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* ── The page ── */

export default function CallOverview({
  detail,
  onChange,
  onRefresh,
  refreshing,
  justEnded = false,
}: {
  detail: CallDetail;
  onChange: (call: PhoneCallView) => void;
  onRefresh: () => void;
  refreshing?: boolean;
  /** Ended a moment ago: its summary and WhatsApp are on their way */
  justEnded?: boolean;
}) {
  const router = useRouter();
  const c = detail.call;
  const [calling, setCalling] = useState(false);
  const [busy, setBusy] = useState<"" | "summary" | "whatsapp">("");
  const agent = agentShort(c);
  const inbound = c.direction === "inbound";
  const DirIcon = inbound ? PhoneIncoming : PhoneOutgoing;
  const r = c.report;
  // Talk time with the agent: until the handover, else the whole call
  const agentSeconds =
    c.transfer?.at && c.answeredAt ? Math.max(0, Math.round((new Date(c.transfer.at).getTime() - new Date(c.answeredAt).getTime()) / 1000)) : c.durationSec;
  const listPath = inbound ? "/calling/inbound" : "/calling/outbound";
  const waiting = justEnded && !c.afterCallAt;
  const cb = detail.callback;

  const writeSummary = async () => {
    setBusy("summary");
    try {
      const res = await callingApi.writeSummary(c._id);
      onChange(res.call);
      toast("success", "Summary written");
    } catch (e) {
      toast("error", errorText(e, "Couldn't write the summary"));
    } finally {
      setBusy("");
    }
  };

  const sendAgain = async () => {
    if (
      !(await confirmAction({
        title: "Send the WhatsApp again?",
        text: `The call's summary goes to ${callerName(c)} (${phone(c.customer)}) and to the team's number(s) again.`,
        confirm: "Send",
      }))
    )
      return;
    setBusy("whatsapp");
    try {
      const res = await callingApi.resendSummary(c._id);
      onChange(res.call);
      const w = res.call.whatsapp;
      toast(w?.customer?.sent || w?.team?.sent ? "success" : "warning", w?.customer?.sent || w?.team?.sent ? "WhatsApp sent" : "WhatsApp not sent — see the reasons below");
    } catch (e) {
      toast("error", errorText(e, "Couldn't send the WhatsApp"));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="min-h-full w-full bg-[#f4f6fa] p-[14px] pb-[28px] print:bg-white print:p-0">
      {/* Top bar */}
      <div className="mb-[16px] flex flex-col gap-[10px] bg-[#15633a] px-[16px] py-[10px] text-white shadow-sm sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="flex items-center gap-[8px] text-[10.5px] font-medium">
          <button type="button" onClick={() => router.back()} className="transition-opacity hover:opacity-80" aria-label="Back">
            <ArrowLeft className="h-[15px] w-[15px]" />
          </button>
          <span>
            <Link href="/calling/overview" className="hover:underline">
              AI Calling
            </Link>{" "}
            /{" "}
            <Link href="/calling/calls" className="hover:underline">
              Call Details
            </Link>{" "}
            / {callerName(c)}
          </span>
        </div>
        <div className="flex items-center gap-[8px]">
          <button type="button" onClick={() => window.print()} className="flex items-center gap-[6px] bg-white px-[14px] py-[6px] text-[10px] font-bold text-[#1e293b] shadow-sm transition-colors hover:bg-[#f1f5f9]">
            <Printer className="h-[13px] w-[13px]" /> Print
          </button>
          {c.customer && (
            <button type="button" onClick={() => setCalling(true)} className="flex items-center gap-[6px] bg-[#2f8a4c] px-[14px] py-[6px] text-[10px] font-bold text-white shadow-sm transition-colors hover:bg-[#15633a]">
              <PhoneCall className="h-[13px] w-[13px]" /> Call back
            </button>
          )}
          <button type="button" onClick={() => router.push(listPath)} className="flex items-center gap-[6px] bg-[#c62828] px-[14px] py-[6px] text-[10px] font-bold text-white shadow-sm transition-colors hover:bg-[#b71c1c]">
            <ArrowLeft className="h-[13px] w-[13px]" /> Back
          </button>
        </div>
      </div>

      <div className="border-2 border-[#e2e7ef] bg-white p-[20px] shadow-sm">
        <SectionHeading
          action={
            <div className="flex flex-wrap items-center gap-[8px]">
              <DirectionBadge direction={c.direction} />
              <StatusBadge status={c.status} />
              <span className="border border-[#15633a]/25 bg-[#15633a]/[0.07] px-[10px] py-[3px] text-[9px] font-bold uppercase tracking-wider text-[#15633a]">AI Calling</span>
            </div>
          }
        >
          Call Overview
        </SectionHeading>

        {/* The call at a glance */}
        <div className="mb-[20px] flex flex-col items-start justify-between gap-[14px] border-2 border-[#cfe9d6] bg-[#ebf6ee] p-[14px] md:flex-row md:items-center">
          <div className="flex items-center gap-[14px]">
            <div className="flex h-[56px] w-[56px] shrink-0 items-center justify-center border-2 border-[#15633a] bg-white shadow-sm">
              <DirIcon className="h-[24px] w-[24px] text-[#15633a]" />
            </div>
            <div>
              <div className="mb-[4px] flex flex-wrap items-center gap-[8px]">
                <UserRound className="h-[14px] w-[14px] text-[#166b40]" />
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-[#15633a]">{callerName(c)}</h3>
                <span className="text-[11px] font-semibold text-[#334155]">{phone(c.customer)}</span>
              </div>
              <p className="mb-[6px] flex items-center gap-[6px] text-[10px] font-medium text-[#166b40]">
                <CalendarClock className="h-[12px] w-[12px]" />
                {dateTime(c.answeredAt || c.createdAt)} · talk time {duration(c.durationSec)}
              </p>
              <div className="flex items-center gap-[8px]">
                <span className="text-[9.5px] font-bold text-[#475569]">Call ID:</span>
                <span className="border border-[#cfe9d6] bg-white px-[8px] py-[2px] font-mono text-[10px] font-extrabold tracking-wider text-[#15633a] shadow-xs">{c._id.slice(-8).toUpperCase()}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-[10px]">
            <div className="flex items-center gap-[8px] border-2 border-dashed border-[#2f8a4c]/50 bg-white px-[14px] py-[8px]">
              <span className="text-[16px] font-extrabold text-[#15633a]">₹</span>
              <div>
                <p className="text-[8.5px] font-bold uppercase tracking-wide text-[#64748b]">Call cost</p>
                <p className="font-mono text-[13px] font-extrabold tracking-wider text-[#15633a]">{callCost(c)}</p>
                {c.cost?.amount ? (
                  <p className="text-[8px] font-semibold text-[#94a3b8]">
                    ${c.cost.amount.toFixed(4)}
                    {c.cost.rate ? ` · ₹${c.cost.rate.toFixed(2)}/USD` : ""}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-[8px] border-2 border-dashed border-[#166b40]/40 bg-white px-[14px] py-[8px]">
              <Headset className="h-[18px] w-[18px] text-[#166b40]" />
              <div>
                <p className="text-[8.5px] font-bold uppercase tracking-wide text-[#64748b]">Handled by</p>
                <p className="text-[11px] font-extrabold text-[#15633a]">
                  {agent} (AI){c.transfer?.to ? ` → ${c.transferName || "Team"}` : ""}
                </p>
                {c.transfer?.to && <p className="text-[8px] font-semibold text-[#94a3b8]">{TRANSFER_STATE[transferState(c)].label}</p>}
              </div>
            </div>
          </div>
        </div>

        <DetailTable>
          <tr>
            <Th>Caller&apos;s Name</Th>
            <Td className="text-[11px] font-semibold">{callerName(c)}</Td>
            <Th>Mobile Number</Th>
            <Td className="font-semibold">{phone(c.customer)}</Td>
          </tr>
          <tr>
            <Th>Date &amp; Time</Th>
            <Td className="font-semibold">{dateTime(c.answeredAt || c.createdAt)}</Td>
            <Th>Type</Th>
            <Td>
              <DirectionBadge direction={c.direction} />
            </Td>
          </tr>
          <tr>
            <Th>{inbound ? "Called On" : "Called From"}</Th>
            <Td className="font-semibold">{phone(lineOf(c))}</Td>
            <Th>Agent</Th>
            <Td className="font-semibold">{c.agentName || "Organic Mitra"}</Td>
          </tr>
          <tr>
            <Th>Talk Time</Th>
            <Td className="font-semibold">
              {duration(c.durationSec)}
              {c.transfer?.to && (
                <span className="ml-[8px] text-[9px] font-medium text-[#64748b]">
                  ({agent} {duration(agentSeconds)}
                  {c.transfer.seconds ? ` · team ${duration(c.transfer.seconds)}` : ""})
                </span>
              )}
            </Td>
            <Th>Call Cost</Th>
            <Td className="font-semibold">
              {callCost(c)}
              {c.cost?.amount ? <span className="ml-[8px] text-[9px] font-medium text-[#64748b]">(${c.cost.amount.toFixed(4)})</span> : null}
            </Td>
          </tr>
          <tr>
            <Th>Status</Th>
            <Td>
              <StatusBadge status={c.status} />
            </Td>
            <Th>How It Ended</Th>
            <Td>{c.hangupCause ? `${c.hangupCause}${c.hangupSource ? ` (${c.hangupSource})` : ""}` : ""}</Td>
          </tr>
          <tr>
            <Th>Need</Th>
            <Td className="font-semibold">{r?.need || c.need || ""}</Td>
            <Th>Call Back</Th>
            <Td>
              {cb?.status
                ? `${cb.status}${cb.preferredTime ? ` · ${cb.preferredTime}` : ""}${cb.language ? ` · ${cb.language}` : ""}`
                : ""}
            </Td>
          </tr>
          {!inbound && (
            <tr>
              <Th>Placed By</Th>
              <Td className="font-semibold">{c.placedBy || ""}</Td>
              <Th>Why We Called</Th>
              <Td>{c.purpose || ""}</Td>
            </tr>
          )}
          <tr>
            <Th>Recording</Th>
            <Td>{c.recording ? `${duration(c.recording.durationSec)} — below` : c.recordingDeletedAt ? "Deleted" : ""}</Td>
            <Th>Call Reference</Th>
            <Td className="font-mono text-[9px]">{c.callUuid || ""}</Td>
          </tr>
        </DetailTable>

        {/* Summary & conclusion */}
        <div className="mt-[28px]">
          <SectionHeading
            action={
              <button
                type="button"
                onClick={writeSummary}
                disabled={busy !== "" || !detail.transcript.length}
                className="flex items-center gap-[6px] border border-[#cfe9d6] bg-white px-[12px] py-[5px] text-[9.5px] font-bold text-[#15633a] transition-colors hover:bg-[#ebf6ee] disabled:opacity-50 print:hidden"
              >
                {busy === "summary" ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Sparkles className="h-[12px] w-[12px]" />}
                {r?.summary ? "Write again" : "Write summary"}
              </button>
            }
          >
            Call Summary &amp; Conclusion
          </SectionHeading>
          {r?.summary ? (
            <DetailTable>
              <tr>
                <Th>Summary</Th>
                <Td colSpan={3} className="whitespace-pre-wrap leading-relaxed">
                  {r.summary}
                </Td>
              </tr>
              <tr>
                <Th>Conclusion</Th>
                <Td colSpan={3} className="font-semibold leading-relaxed text-[#15633a]">
                  {r.conclusion}
                </Td>
              </tr>
              <tr>
                <Th>Next Step</Th>
                <Td colSpan={3} className="leading-relaxed">
                  {r.nextStep}
                </Td>
              </tr>
              <tr>
                <Th>Told the Caller</Th>
                <Td colSpan={3} className="leading-relaxed">
                  {r.customerNote}
                </Td>
              </tr>
              <tr>
                <Th>Caller&apos;s Language</Th>
                <Td>{r.language}</Td>
                <Th>Written</Th>
                <Td>{r.at ? dateTime(r.at) : ""}</Td>
              </tr>
            </DetailTable>
          ) : (
            <p className="border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-[12px] py-[10px] text-[10px] italic text-[#64748b]">
              {waiting
                ? "The AI writes this call's summary a few seconds after it ends — refresh in a moment."
                : detail.transcript.length
                  ? "No summary yet for this call. “Write summary” makes one from what was said (nothing is sent)."
                  : "Nothing was said in this call."}
              {detail.memory?.summary && (
                <span className="mt-[6px] block not-italic text-[#334155]">
                  <b>Case notes (all of this caller&apos;s chats and calls):</b> {detail.memory.summary}
                </span>
              )}
            </p>
          )}
        </div>

        {/* Who talked */}
        <div className="mt-[28px]">
          <SectionHeading>Who Talked</SectionHeading>
          <DetailTable>
            <tr>
              <Th>AI Agent</Th>
              <Td className="font-semibold">
                <span className="flex items-center gap-[6px]">
                  <Bot className="h-[13px] w-[13px] text-[#15633a]" /> {c.agentName || "Organic Mitra"}
                </span>
              </Td>
              <Th>Talked With the Agent</Th>
              <Td className="font-semibold">{duration(agentSeconds)}</Td>
            </tr>
            {c.transfer?.to ? (
              <>
                <tr>
                  <Th>Transferred To</Th>
                  <Td className="font-semibold">
                    <span className="flex flex-wrap items-center gap-[6px]">
                      <Headset className="h-[13px] w-[13px] text-[#15633a]" />
                      {c.transferName ? `${c.transferName} · ` : ""}
                      {phone(c.transfer.to)}
                    </span>
                  </Td>
                  <Th>Result</Th>
                  <Td>
                    <TransferBadge call={c} />
                  </Td>
                </tr>
                <tr>
                  <Th>Transferred At</Th>
                  <Td>{c.transfer.at ? dateTime(c.transfer.at) : ""}</Td>
                  <Th>Talked With the Team</Th>
                  <Td className="font-semibold">{c.transfer.seconds ? duration(c.transfer.seconds) : transferState(c) === "answered" ? "—" : "Didn't connect"}</Td>
                </tr>
              </>
            ) : (
              <tr>
                <Th>Transfer</Th>
                <Td colSpan={3} className="text-[#64748b]">
                  Not transferred — {agent} handled the whole call.
                </Td>
              </tr>
            )}
          </DetailTable>
        </div>

        {/* WhatsApp after the call */}
        <div className="mt-[28px]">
          <SectionHeading
            action={
              <button
                type="button"
                onClick={sendAgain}
                disabled={busy !== "" || c.status !== "completed"}
                className="flex items-center gap-[6px] bg-[#23714a] px-[12px] py-[5px] text-[9.5px] font-bold text-white transition-colors hover:bg-[#1b5e3c] disabled:opacity-50 print:hidden"
              >
                {busy === "whatsapp" ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Send className="h-[12px] w-[12px]" />}
                {c.whatsapp ? "Send again" : "Send now"}
              </button>
            }
          >
            WhatsApp After the Call
          </SectionHeading>
          <DetailTable>
            <tr>
              <Th>To the Caller</Th>
              <Td colSpan={3}>
                <SentCell s={c.whatsapp?.customer} waiting={waiting} />
              </Td>
            </tr>
            <tr>
              <Th>To the Team</Th>
              <Td colSpan={3}>
                <SentCell s={c.whatsapp?.team} waiting={waiting} />
              </Td>
            </tr>
            {cb?.status && (
              <tr>
                <Th>Call-back WhatsApp</Th>
                <Td colSpan={3}>
                  <span className="flex flex-wrap items-center gap-[6px]">
                    <span className={`${badge} ${cb.whatsappVisitor ? BADGE.green : BADGE.grey}`}>
                      {cb.whatsappVisitor ? <Check className="h-[10px] w-[10px]" /> : <X className="h-[10px] w-[10px]" />} To the caller
                    </span>
                    <span className={`${badge} ${cb.whatsappAdmin ? BADGE.green : BADGE.grey}`}>
                      {cb.whatsappAdmin ? <Check className="h-[10px] w-[10px]" /> : <X className="h-[10px] w-[10px]" />} To the admin
                    </span>
                    <span className="text-[#64748b]">
                      {cb.whatsappVisitor || cb.whatsappAdmin ? "the call back's details (time, language)" : "sent once the call back's time and language are known"}
                    </span>
                  </span>
                </Td>
              </tr>
            )}
          </DetailTable>
          <p className="mt-[6px] text-[9px] text-[#64748b] print:hidden">
            The messages&apos; wording, the team&apos;s number(s) and on / off:{" "}
            <Link href="/message-templates" className="font-bold text-[#15633a] hover:underline">
              Message Templates → WhatsApp → AI Calling
            </Link>
            .
          </p>
        </div>

        {/* What happened when */}
        <div className="mt-[28px]">
          <SectionHeading>Call Activity</SectionHeading>
          <Timeline steps={stepsOf(detail)} />
        </div>

        {/* Recording */}
        <div className="mt-[28px]">
          <SectionHeading id="recording">Recording</SectionHeading>
          <RecordingPlayer call={c} onDeleted={() => onChange({ ...c, recording: null, recordingDeletedAt: new Date().toISOString() })} />
        </div>

        {/* What was said */}
        <div className="mt-[28px]">
          <SectionHeading>Conversation</SectionHeading>
          <div className="space-y-[8px] border border-[#e2e7ef] bg-[#fbfcfe] p-[12px]">
            {detail.transcript.length === 0 && <p className="text-[10px] italic text-[#64748b]">Nothing was said in this call (or it hasn&apos;t been saved yet).</p>}
            {detail.transcript.map((line, i) => {
              const ai = line.role === "assistant";
              return (
                <div key={i} className={`flex gap-[8px] ${ai ? "" : "flex-row-reverse"}`}>
                  <span className={`grid h-[24px] w-[24px] shrink-0 place-items-center rounded-full text-white ${ai ? "bg-[#15633a]" : "bg-[#2f8a4c]"}`}>
                    {ai ? <Bot className="h-[13px] w-[13px]" /> : <UserRound className="h-[13px] w-[13px]" />}
                  </span>
                  <div className={`max-w-[78%] rounded-[8px] px-[10px] py-[7px] ${ai ? "bg-[#ebf6ee]" : "bg-[#fdf6e3]"}`}>
                    <p className="text-[10px] font-medium leading-[1.5] text-[#183a28]">{line.text}</p>
                    <p className="mt-[3px] text-[8px] font-medium text-[#68758d]">
                      {ai ? c.agentName || "Organic Mitra" : callerName(c)} · {time(line.at)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-[18px] flex items-center gap-[6px] text-[9px] text-[#94a3b8] print:hidden">
          <ClipboardList className="h-[12px] w-[12px]" />
          The whole conversation with this caller (chats and calls) is in{" "}
          <Link href="/chatbot/conversations" className="font-bold text-[#15633a] hover:underline">
            Chat Conversations
          </Link>
          .
          <button type="button" onClick={onRefresh} className="ml-[8px] flex items-center gap-[4px] font-bold text-[#166b40] hover:underline">
            <RefreshCw className={`h-[11px] w-[11px] ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      <CallNowModal open={calling} onClose={() => setCalling(false)} defaultTo={c.customer} defaultName={c.name || c.contactName || ""} title="Call back" />
    </div>
  );
}
