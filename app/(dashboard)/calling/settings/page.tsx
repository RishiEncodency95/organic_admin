"use client";

import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import Link from "next/link";
import {
  ArrowRight,
  BrainCircuit,
  PhoneOutgoing,
  CheckCircle2,
  Copy,
  ListOrdered,
  Loader2,
  Mic,
  PhoneForwarded,
  Save,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  XCircle,
} from "lucide-react";
import {
  BADGE,
  PageHeader,
  PanelHeader,
  badge,
  mutedText,
  panel,
  primaryBtn,
  ringShadow,
  rowText,
  tbody,
  th,
  theadRow,
} from "@/components/chatbot/chatbotTheme";
import {
  CopyText,
  FormField,
  Notice,
  Toggle,
  dateTime,
  errorText,
  inputCls,
  selectCls,
  toast,
} from "@/components/calling/callingUi";
import {
  callingApi,
  type CallingSettingsResponse,
  type CallingSettingsView,
  type CallingStatus,
} from "@/lib/callingApi";
import HoldMusicPanel from "./HoldMusicPanel";
import { BulkCapacityCard } from "@/components/calling/bulkUi";

/*
 * Calling Settings — whether the phone line is set up (telephony, number, agents, voice, recording), the steps to set
 * it up, the server account's Plivo URLs, and how to send a SIM number's calls to the agent (call forwarding).
 */

const FORWARDING = [
  {
    when: "Busy (the team rejects the call)",
    airtel: "**67*08031931931#",
    jio: "*405*08031931931",
    result: "The agent at once",
  },
  {
    when: "Not answered (after 5 seconds)",
    airtel: "**61*08031931931*11*5#",
    jio: "*403*08031931931",
    result: "The agent after 5 s",
  },
  {
    when: "Phone off / no network",
    airtel: "**62*08031931931#",
    jio: "*409*08031931931",
    result: "The agent at once",
  },
  {
    when: "Always (every call, e.g. at night)",
    airtel: "**21*08031931931#",
    jio: "*401*08031931931",
    result: "The agent answers all",
  },
  {
    when: "Switch all forwarding off",
    airtel: "##002#",
    jio: "*402 · *404 · *406 · *410",
    result: "Calls ring the SIM again",
  },
];

const STEPS = [
  {
    title: "Telephony",
    text: "Add the Plivo account (Auth ID, Auth Token) and import its number.",
    href: "/calling/telephony",
  },
  {
    title: "Voice Agents",
    text: "Create an agent: greeting, instructions, knowledge files, voice — or keep Organic Mitra as she is.",
    href: "/calling/agents",
  },
  {
    title: "Phone Numbers",
    text: "Choose the agent on the number and press “Set up incoming”.",
    href: "/calling/numbers",
  },
  {
    title: "Test",
    text: "Call the number, or “Call now” from Outbound Calls; check the call in Call Details.",
    href: "/calling/outbound",
  },
];

// On hold for a senior who doesn't pick up: how long, and how often Organic Mitra asks them to wait
const HOLD_MINUTES = [
  { value: 0, label: "Don't hold — note a call back at once" },
  { value: 1, label: "1 minute" },
  { value: 2, label: "2 minutes" },
  { value: 3, label: "3 minutes" },
  { value: 5, label: "5 minutes (recommended)" },
  { value: 10, label: "10 minutes" },
  { value: 15, label: "15 minutes" },
];
const HOLD_WAIT = [10, 15, 20, 30, 45, 60];
// "Call me now" from the chat: minutes between two calls from one chat, and calls a day to one number
const CALL_GAPS = [1, 2, 3, 5, 10, 15, 30, 60];
const CALLS_PER_DAY = [1, 2, 3, 4, 5, 6, 8, 10];
// …in a day: calls from one chat (3), WhatsApp OTPs from one chat (5) and to one number (6) — 28 Nov 2026
const CALLS_PER_CHAT = [1, 2, 3, 4, 5, 10];
const OTPS_PER_CHAT = [2, 3, 4, 5, 6, 8, 10];
const OTPS_PER_DAY = [3, 4, 5, 6, 8, 10, 15, 20];
const inList = (list: number[], v: unknown, fallback: number) => (list.includes(Number(v)) ? Number(v) : fallback);
// Hours of the day for "call me now" custom hours: 0 = 12 AM … 24 = midnight (the end of the day)
const HOURS = Array.from({ length: 25 }, (_, h) => h);
const hourLabel = (h: number) =>
  h === 0 || h === 24
    ? "12 AM (midnight)"
    : h === 12
      ? "12 PM (noon)"
      : h < 12
        ? `${h} AM`
        : `${h - 12} PM`;

const RETENTION = [
  { value: 0, label: "Keep always" },
  { value: 30, label: "30 days" },
  { value: 60, label: "60 days" },
  { value: 90, label: "90 days" },
  { value: 180, label: "180 days" },
  { value: 365, label: "1 year" },
];

type SettingsForm = Omit<CallingSettingsView, "updatedAt" | "updatedBy">;
const formOf = (s: CallingSettingsView): SettingsForm => ({
  transferNumber: s.transferNumber,
  recordCalls: s.recordCalls,
  recordingConsent: s.recordingConsent ?? false,
  announceRecording: s.announceRecording,
  recordingNotice: s.recordingNotice,
  retentionDays: s.retentionDays,
  outboundHoursOnly: s.outboundHoursOnly,
  noiseCancellation: s.noiseCancellation ?? true,
  noiseLevel: s.noiseLevel ?? 75,
  stayOnTransfer: s.stayOnTransfer ?? true,
  holdMinutes: s.holdMinutes ?? 5,
  holdWaitSeconds: s.holdWaitSeconds ?? 20,
  callFromChat: s.callFromChat ?? true,
  // (3 minutes and 4 calls a day unless set: a value not in the lists shows its default)
  chatCallGapMinutes: CALL_GAPS.includes(Number(s.chatCallGapMinutes))
    ? Number(s.chatCallGapMinutes)
    : 3,
  chatCallsPerDay: CALLS_PER_DAY.includes(Number(s.chatCallsPerDay))
    ? Number(s.chatCallsPerDay)
    : 4,
  chatCallsPerChat: inList(CALLS_PER_CHAT, s.chatCallsPerChat, 3),
  chatOtpsPerChat: inList(OTPS_PER_CHAT, s.chatOtpsPerChat, 5),
  chatOtpsPerDay: inList(OTPS_PER_DAY, s.chatOtpsPerDay, 6),
  chatCallHours:
    s.chatCallHours === "always" || s.chatCallHours === "custom"
      ? s.chatCallHours
      : "outgoing",
  chatCallFrom: Number.isFinite(Number(s.chatCallFrom))
    ? Number(s.chatCallFrom)
    : 9,
  chatCallTo: Number.isFinite(Number(s.chatCallTo)) ? Number(s.chatCallTo) : 21,
  // (set in Transfer Team → Transfer Settings; kept as they are when this form is saved)
  ringSeconds: s.ringSeconds,
  ringGapSeconds: s.ringGapSeconds,
});

export default function CallingSettingsPage() {
  const [status, setStatus] = useState<CallingStatus | null>(null);
  const [saved, setSaved] = useState<CallingSettingsResponse | null>(null);
  const [form, setForm] = useState<SettingsForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    callingApi
      .status()
      .then(setStatus)
      .catch((e) => setError(errorText(e, "Couldn't load the settings.")));
    callingApi
      .settings()
      .then((r) => {
        setSaved(r);
        setForm(formOf(r.settings));
      })
      .catch((e) => setError(errorText(e, "Couldn't load the settings.")));
  }, []);

  const set = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));
  const dirty = Boolean(
    form &&
    saved &&
    JSON.stringify(form) !== JSON.stringify(formOf(saved.settings)),
  );

  /* A test call for the noise filter: Organic Mitra calls the number given, with the strength as saved; Call Details shows what
     she heard (the number is remembered in this browser) */
  const [testing, setTesting] = useState(false);
  const testNoise = async () => {
    if (dirty) {
      toast(
        "error",
        "Save the settings first: the test call uses the saved strength",
      );
      return;
    }
    let last = "";
    try {
      last = localStorage.getItem("calling-test-number") || "";
    } catch {
      // no storage: asked each time
    }
    const res = await Swal.fire({
      title: "Test the noise filter",
      html: `Organic Mitra calls this number with strength <b>${form?.noiseLevel}</b>. Talk to her normally — with a TV, music or traffic behind you, and once softly — then see in Call Details whether she heard you right.`,
      input: "tel",
      inputValue: last,
      inputPlaceholder: "Your 10-digit mobile number",
      showCancelButton: true,
      confirmButtonText: "Call me",
      confirmButtonColor: "#15633a",
      inputValidator: (v) =>
        /^(?:\+?91)?[6-9]\d{9}$/.test(String(v).replace(/[\s-]/g, ""))
          ? undefined
          : "Enter a 10-digit Indian mobile number",
    });
    if (!res.isConfirmed) return;
    const to = String(res.value).replace(/[\s-]/g, "");
    try {
      localStorage.setItem("calling-test-number", to);
    } catch {
      // not remembered
    }
    setTesting(true);
    try {
      await callingApi.call({
        to,
        purpose:
          "a short test call from the Bharat Organic Expo team, to check how clearly you are heard",
      });
      toast("success", "Calling you now — pick up and talk to Organic Mitra");
    } catch (e) {
      toast("error", (e as Error).message || "The test call couldn't be made");
    } finally {
      setTesting(false);
    }
  };

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const r = await callingApi.saveSettings(form);
      setSaved(r);
      setForm(formOf(r.settings));
      setStatus((s) =>
        s
          ? {
              ...s,
              recording: r.settings.recordCalls,
              transfer: Boolean(r.settings.transferNumber),
            }
          : s,
      );
      toast("success", "Calling settings saved");
    } catch (e) {
      toast("error", errorText(e, "The settings couldn't be saved"));
    } finally {
      setSaving(false);
    }
  };

  const checks = [
    {
      label: `Telephony connected${status?.configs ? ` (${status.configs} configuration${status.configs === 1 ? "" : "s"})` : ""}`,
      ok: status?.plivo,
      hint: "A Plivo configuration in Telephony (or PLIVO_AUTH_ID / PLIVO_AUTH_TOKEN on the server) and CALLING_PUBLIC_URL",
    },
    {
      label: `Phone number${status?.number ? `: ${status.number}` : ""}`,
      ok: Boolean(status?.number),
      hint: "A number in Telephony (the default caller), or PLIVO_NUMBER on the server",
    },
    {
      label: `Voice agents${status?.agents ? `: ${status.agents}` : ""}`,
      ok: Boolean(status?.agents),
      hint: "None: calls are answered by Organic Mitra with the chatbot's greeting and voice",
    },
    {
      label: "Voice ready",
      ok: status?.voicePipeline,
      hint: "Deepgram, OpenAI and Sarvam / ElevenLabs keys (the same as the website call)",
    },
    {
      label: "Taking calls now",
      ok: status?.available,
      hint: "Off when today's call minutes are used up (Chatbot Settings → call limits)",
    },
    {
      label: "Calls recorded",
      ok: status?.recording,
      hint: "Call Handling & Recording above",
    },
    {
      label: "Hand calls to the team",
      ok: status?.transfer,
      hint: "A transfer number above; without one, callers who want a person get a call back",
    },
  ];

  const urls = status?.urls
    ? [
        { label: "Answer URL (POST)", value: status.urls.answer },
        { label: "Hangup URL (POST)", value: status.urls.hangup },
        {
          label: "Recording callback (set by the backend on each call)",
          value: status.urls.recording,
        },
      ]
    : [];

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader
        icon={Settings2}
        title="Calling Settings"
        sub="The phone line: telephony, agents, voice, knowledge and recordings"
      />

      {error && (
        <p className="mb-[10px] rounded-[6px] border border-[#ef9a9a] bg-[#ffebee] px-[10px] py-[6px] text-[8.5px] font-semibold text-[#c62828]">
          {error}
        </p>
      )}

      <section className={`${panel} mb-[14px]`} style={ringShadow}>
        <PanelHeader
          icon={ListOrdered}
          iconBg="bg-[#2f8a4c]"
          title="Set Up in 4 Steps"
        />
        <div className="grid gap-[8px] p-[12px] md:grid-cols-4">
          {STEPS.map((s, i) => (
            <Link
              key={s.title}
              href={s.href}
              className="group flex gap-[8px] rounded-[7px] border border-[#e2e8e4] bg-[#fafafa] p-[9px] transition hover:border-[#2f8a4c]"
            >
              <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-[#15633a] text-[9px] font-bold text-white">
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className={`flex items-center gap-[4px] ${rowText}`}>
                  {s.title}{" "}
                  <ArrowRight className="h-[11px] w-[11px] text-[#15633a] transition group-hover:translate-x-0.5" />
                </span>
                <span className={`block ${mutedText}`}>{s.text}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className={`${panel} mb-[14px]`} style={ringShadow}>
        <PanelHeader
          icon={SlidersHorizontal}
          title="Call Handling & Recording"
          sub={
            saved?.settings.updatedAt
              ? `saved ${dateTime(saved.settings.updatedAt)}${saved.settings.updatedBy ? ` by ${saved.settings.updatedBy}` : ""}`
              : undefined
          }
        >
          <div className="flex items-center gap-[6px]">
            {dirty && (
              <span className={`${badge} ${BADGE.amber}`}>Unsaved changes</span>
            )}
            <button
              type="button"
              onClick={save}
              disabled={!dirty || saving}
              className={primaryBtn}
            >
              {saving ? (
                <Loader2 className="h-[12px] w-[12px] animate-spin" />
              ) : (
                <Save className="h-[12px] w-[12px]" />
              )}{" "}
              Save
            </button>
          </div>
        </PanelHeader>
        {!form ? (
          <div className={`flex items-center gap-2 p-[14px] ${rowText}`}>
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : (
          <div className="grid gap-[14px] p-[14px] lg:grid-cols-2">
            <div className="space-y-[10px]">
              <FormField
                label="Fallback transfer number"
                hint={
                  <>
                    Calls are handed to the people in{" "}
                    <Link
                      href="/calling/team"
                      className="font-bold text-[#15633a] hover:underline"
                    >
                      Transfer Team
                    </Link>{" "}
                    level by level (Tier 1 → Tier 2 → Tier 3 → HOD → Super HOD →
                    Admin). This number is used only when no one there is on
                    duty, e.g. 98765 43210.
                  </>
                }
              >
                <input
                  value={form.transferNumber}
                  onChange={(e) => set("transferNumber", e.target.value)}
                  inputMode="tel"
                  placeholder="98765 43210"
                  className={inputCls}
                />
              </FormField>
              {form.transferNumber.trim() && (
                <Notice tone="amber">
                  Don&apos;t use a number that forwards its calls to the Plivo
                  number (like the helpline SIM with call forwarding on): the
                  call would come back to the agent.
                </Notice>
              )}
              <Toggle
                checked={form.stayOnTransfer}
                onChange={(v) => set("stayOnTransfer", v)}
                label="Agent stays on the call after a transfer (3-way call, beta)"
                sub="She introduces the case when the senior picks up, then listens; she answers when someone says “Organic Mitra” and notes what the senior asks. Not picked up: she takes a call back herself. Off: she leaves once the senior's phone rings. If the 3-way call can't be set up, the plain transfer is used."
              />
              <div className="rounded-[7px] border border-[#f6d27a] bg-[#fff8f1] p-[10px]">
                <p className="text-[11.2px] font-bold text-[#9a3412]">
                  When the senior is busy or doesn&apos;t pick up
                </p>
                <div className="mt-[6px] grid gap-[8px] sm:grid-cols-2">
                  <FormField label="Keep the caller on hold for">
                    <select
                      value={form.holdMinutes}
                      onChange={(e) =>
                        set("holdMinutes", Number(e.target.value))
                      }
                      className={`${selectCls} h-[34px] w-full`}
                    >
                      {HOLD_MINUTES.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField label="Organic Mitra says “please wait” every">
                    <select
                      value={form.holdWaitSeconds}
                      onChange={(e) =>
                        set("holdWaitSeconds", Number(e.target.value))
                      }
                      className={`${selectCls} h-[34px] w-full`}
                    >
                      {HOLD_WAIT.map((s) => (
                        <option key={s} value={s}>
                          {s} seconds{s === 20 ? " (recommended)" : ""}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
                <p className={`mt-[6px] ${mutedText}`}>
                  {form.holdMinutes > 0 ? (
                    <>
                      The call isn&apos;t cut: Organic Mitra says &quot;हमारे सभी अधिकारी
                      इस समय दूसरी कॉल पर व्यस्त हैं। कृपया लाइन पर बने रहिए…&quot;,
                      the music plays, and every{" "}
                      {form.holdWaitSeconds} seconds she asks them (in different
                      words) to stay on the line while the senior&apos;s phone
                      is rung again. The caller can hang up any time — a call
                      back is noted for the team. After {form.holdMinutes}{" "}
                      minute{form.holdMinutes === 1 ? "" : "s"} she says sorry
                      and notes a call back
                      {form.stayOnTransfer
                        ? " (on a 3-way call she then keeps talking with them)"
                        : ""}
                      .
                    </>
                  ) : (
                    <>
                      Organic Mitra says all the officers are busy helping other
                      families and notes a call back at once; the senior
                      isn&apos;t rung again.
                    </>
                  )}
                </p>
              </div>
              <Toggle
                checked={form.outboundHoursOnly}
                onChange={(v) => set("outboundHoursOnly", v)}
                label="Outgoing calls only 9 AM – 9 PM (IST)"
                sub={`TRAI's hours for calling customers — Call now, Bulk Calling and the API. Off: those calls at any hour (24×7). “Call me now” in the chat has its own hours (in its box).${saved && !saved.inCallingHours ? " It is outside those hours now." : ""}`}
              />
              <Toggle
                checked={form.noiseCancellation}
                onChange={(v) => set("noiseCancellation", v)}
                label="Noise cancellation"
                sub="Plivo filters the noise around the caller (TV, traffic, people talking) before the agent hears it. Plivo charges a little extra per minute."
              />
              {form.noiseCancellation && (
                <FormField label={`Strength: ${form.noiseLevel}`}>
                  <input
                    type="range"
                    min={60}
                    max={100}
                    step={5}
                    value={form.noiseLevel}
                    onChange={(e) => set("noiseLevel", Number(e.target.value))}
                    className="w-full accent-[#2f8a4c]"
                  />
                  {/* Which strength for which place: the band the slider is in is lit, 75 marked as the best for most */}
                  <div className="mt-[8px] grid grid-cols-3 gap-[6px]">
                    {(
                      [
                        {
                          from: 60,
                          to: 70,
                          title: "60–70 · Quiet places",
                          text: "Home, office, a quiet room",
                          tone: "border-emerald-300 bg-emerald-50 text-emerald-800",
                          ring: "ring-emerald-400",
                        },
                        {
                          from: 71,
                          to: 85,
                          title: "70–85 · Some noise",
                          text: "TV on, people nearby — ★ 75 is best for most callers, soft voices too",
                          tone: "border-[#f6d27a] bg-[#fdf6e3] text-[#9a3412]",
                          ring: "ring-[#2f8a4c]",
                        },
                        {
                          from: 86,
                          to: 100,
                          title: "85–100 · Very noisy",
                          text: "Road, market, crowd — voices may sound cut or robotic",
                          tone: "border-rose-300 bg-rose-50 text-rose-800",
                          ring: "ring-rose-400",
                        },
                      ] as const
                    ).map((band) => {
                      const here =
                        form.noiseLevel >= band.from &&
                        form.noiseLevel <= band.to;
                      return (
                        <div
                          key={band.title}
                          className={`rounded-[6px] border px-[8px] py-[6px] ${band.tone} ${here ? `ring-2 ${band.ring}` : "opacity-70"}`}
                        >
                          <p className="text-[11.2px] font-bold leading-tight">
                            {band.title}
                          </p>
                          <p className="mt-[2px] text-[10.4px] leading-snug">
                            {band.text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                  <p className={`mt-[6px] ${mutedText}`}>
                    If Organic Mitra mishears callers, or their voices sound cut, lower
                    it (70–75). If the noise behind them still comes through,
                    raise it a little (80).
                  </p>
                  {/* Hear the strength for yourself: the agent calls you with it (as saved); Call Details then shows what she heard */}
                  <div className="mt-[8px] flex flex-wrap items-center gap-[8px]">
                    <button
                      type="button"
                      onClick={testNoise}
                      disabled={testing}
                      className="flex h-[30px] items-center gap-[6px] rounded-[6px] border border-[#f6d27a] bg-[#fdf6e3] px-[12px] text-[11.2px] font-semibold text-[#15633a] transition hover:bg-[#ffe8d5] disabled:opacity-50"
                    >
                      {testing ? (
                        <Loader2 className="h-[13px] w-[13px] animate-spin" />
                      ) : (
                        <PhoneOutgoing className="h-[13px] w-[13px]" />
                      )}{" "}
                      Test with a call
                    </button>
                    <span className={mutedText}>
                      Organic Mitra calls your phone with the saved strength: talk with
                      a TV or traffic behind you, then check in Call Details what
                      she heard.
                    </span>
                  </div>
                </FormField>
              )}
            </div>
            <div className="space-y-[10px]">
              <Toggle
                checked={form.recordCalls}
                onChange={(v) => set("recordCalls", v)}
                label="Record calls"
                sub="Played only here after login (Call Recordings)."
              />
              <Toggle
                checked={form.recordingConsent}
                onChange={(v) => set("recordingConsent", v)}
                disabled={!form.recordCalls}
                label="Ask before recording (Organic Mitra's manual)"
                sub="Off (default): every call is recorded from the start. On: right after their name she asks “क्या आप इस कॉल की ऑडियो रिकॉर्डिंग की अनुमति देते हैं?” and records only on a yes."
              />
              <Toggle
                checked={form.announceRecording}
                onChange={(v) => set("announceRecording", v)}
                disabled={!form.recordCalls || form.recordingConsent}
                label="Tell callers the call is recorded"
                sub={
                  form.recordingConsent
                    ? "Not needed: she asks their permission."
                    : "Said right after the greeting."
                }
              />
              {form.recordCalls &&
                form.announceRecording &&
                !form.recordingConsent && (
                  <FormField
                    label="What she says"
                    hint="In Devanagari Hindi, one short sentence."
                  >
                    <input
                      value={form.recordingNotice}
                      onChange={(e) => set("recordingNotice", e.target.value)}
                      placeholder={saved?.defaults.recordingNotice}
                      className={inputCls}
                    />
                  </FormField>
                )}
              <FormField
                label="Keep recordings"
                hint="Older recordings are deleted automatically, from Plivo too (checked every 6 hours)."
              >
                <select
                  value={form.retentionDays}
                  onChange={(e) => set("retentionDays", Number(e.target.value))}
                  className={`${selectCls} h-[34px] w-full`}
                >
                  {RETENTION.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </FormField>
              {/* "Call me now" from the website chat: on or off, and its limits */}
              <div className="rounded-[7px] border border-[#cfe9d6] bg-[#ebf6ee] p-[10px]">
                <Toggle
                  checked={form.callFromChat}
                  onChange={(v) => set("callFromChat", v)}
                  label="“Call me now” in the website chat"
                  sub="Organic Mitra offers “अभी कॉल करें / कॉल-बैक” when someone wants a person; their phone (verified with the WhatsApp OTP) is called at once and handed to the Transfer Team."
                />
                {form.callFromChat && (
                  <div className="mt-[6px] grid gap-[8px] sm:grid-cols-2">
                    <FormField
                      label="One call from a chat every"
                      hint="Pressing the button again sooner: “please wait”"
                    >
                      <select
                        value={form.chatCallGapMinutes}
                        onChange={(e) =>
                          set("chatCallGapMinutes", Number(e.target.value))
                        }
                        className={`${selectCls} h-[34px] w-full`}
                      >
                        {CALL_GAPS.map((m) => (
                          <option key={m} value={m}>
                            {m} minute{m === 1 ? "" : "s"}
                            {m === 3 ? " (recommended)" : ""}
                          </option>
                        ))}
                      </select>
                    </FormField>
                    <FormField
                      label="Calls a day to one number, at most"
                      hint="After that the chat offers a call back"
                    >
                      <select
                        value={form.chatCallsPerDay}
                        onChange={(e) =>
                          set("chatCallsPerDay", Number(e.target.value))
                        }
                        className={`${selectCls} h-[34px] w-full`}
                      >
                        {CALLS_PER_DAY.map((n) => (
                          <option key={n} value={n}>
                            {n} call{n === 1 ? "" : "s"}
                            {n === 4 ? " (recommended)" : ""}
                          </option>
                        ))}
                      </select>
                    </FormField>
                  </div>
                )}
                {/* A day's limits for one chat and one number: calls, and the WhatsApp OTPs (each a paid message) */}
                {form.callFromChat && (
                  <div className="mt-[8px] grid gap-[8px] sm:grid-cols-3">
                    <FormField
                      label="Calls from one chat in a day, at most"
                      hint="After that: the 24×7 helpline"
                    >
                      <select
                        value={form.chatCallsPerChat}
                        onChange={(e) =>
                          set("chatCallsPerChat", Number(e.target.value))
                        }
                        className={`${selectCls} h-[34px] w-full`}
                      >
                        {CALLS_PER_CHAT.map((n) => (
                          <option key={n} value={n}>
                            {n} call{n === 1 ? "" : "s"}
                            {n === 3 ? " (recommended)" : ""}
                          </option>
                        ))}
                      </select>
                    </FormField>
                    <FormField
                      label="WhatsApp OTPs from one chat in a day"
                      hint="Call now and call back together; then no more"
                    >
                      <select
                        value={form.chatOtpsPerChat}
                        onChange={(e) =>
                          set("chatOtpsPerChat", Number(e.target.value))
                        }
                        className={`${selectCls} h-[34px] w-full`}
                      >
                        {OTPS_PER_CHAT.map((n) => (
                          <option key={n} value={n}>
                            {n} OTPs{n === 5 ? " (recommended)" : ""}
                          </option>
                        ))}
                      </select>
                    </FormField>
                    <FormField
                      label="WhatsApp OTPs to one number in a day"
                      hint="From every chat together"
                    >
                      <select
                        value={form.chatOtpsPerDay}
                        onChange={(e) =>
                          set("chatOtpsPerDay", Number(e.target.value))
                        }
                        className={`${selectCls} h-[34px] w-full`}
                      >
                        {OTPS_PER_DAY.map((n) => (
                          <option key={n} value={n}>
                            {n} OTPs{n === 6 ? " (recommended)" : ""}
                          </option>
                        ))}
                      </select>
                    </FormField>
                  </div>
                )}
                {/* When the button is offered: as outgoing calls, 24×7, or custom hours */}
                {form.callFromChat && (
                  <div className="mt-[8px] grid gap-[8px] sm:grid-cols-3">
                    <FormField label="Call hours">
                      <select
                        value={form.chatCallHours}
                        onChange={(e) =>
                          set(
                            "chatCallHours",
                            e.target.value as SettingsForm["chatCallHours"],
                          )
                        }
                        className={`${selectCls} h-[34px] w-full`}
                      >
                        <option value="outgoing">
                          Same as outgoing calls (9 AM – 9 PM)
                        </option>
                        <option value="always">24×7 — any time</option>
                        <option value="custom">Custom hours</option>
                      </select>
                    </FormField>
                    {form.chatCallHours === "custom" && (
                      <>
                        <FormField label="From">
                          <select
                            value={form.chatCallFrom}
                            onChange={(e) =>
                              set("chatCallFrom", Number(e.target.value))
                            }
                            className={`${selectCls} h-[34px] w-full`}
                          >
                            {HOURS.slice(0, 24).map((h) => (
                              <option key={h} value={h}>
                                {hourLabel(h)}
                              </option>
                            ))}
                          </select>
                        </FormField>
                        <FormField label="To">
                          <select
                            value={form.chatCallTo}
                            onChange={(e) =>
                              set("chatCallTo", Number(e.target.value))
                            }
                            className={`${selectCls} h-[34px] w-full`}
                          >
                            {HOURS.slice(1).map((h) => (
                              <option key={h} value={h}>
                                {hourLabel(h)}
                              </option>
                            ))}
                          </select>
                        </FormField>
                      </>
                    )}
                  </div>
                )}
                <p className={`mt-[6px] ${mutedText}`}>
                  {!form.callFromChat
                    ? "Off: Organic Mitra offers only a call back in the chat."
                    : form.chatCallHours === "always"
                      ? "The button shows at any hour, day and night (the customer asks for the call, so TRAI's 9–9 rule for calling customers doesn't stop it). At night make sure someone in Transfer Team is on duty, or the caller waits on hold and gets a call back."
                      : form.chatCallHours === "custom"
                        ? `The button shows from ${hourLabel(form.chatCallFrom)} to ${hourLabel(form.chatCallTo)} (IST)${form.chatCallFrom > form.chatCallTo ? ", through the night" : ""}; outside them Organic Mitra offers a call back.`
                        : `The button shows ${form.outboundHoursOnly ? "9 AM – 9 PM (as “Outgoing calls only 9 AM – 9 PM”)" : "at any hour (“Outgoing calls only 9 AM – 9 PM” is off)"}; outside it Organic Mitra offers a call back.`}{" "}
                  Can&apos;t be placed (no one on duty, limit reached): the chat
                  offers a call back instead.
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Bulk Calling: how many calls at once without Organic Mitra slowing down, and how long a list takes (5 Dec 2026) */}
      <BulkCapacityCard />

      {saved?.holdMusic && (
        <HoldMusicPanel
          initial={saved.holdMusic}
          noTransfer={!saved.settings.transferNumber.trim()}
        />
      )}

      <div className="grid gap-[14px] xl:grid-cols-2">
        <section className={panel} style={ringShadow}>
          <PanelHeader icon={ShieldCheck} title="Phone Line Status" />
          <div className="space-y-[9px] px-[14px] py-[12px]">
            {checks.map((c) => (
              <div key={c.label} className="flex items-start gap-[8px]">
                {status ? (
                  c.ok ? (
                    <CheckCircle2 className="mt-[1px] h-[15px] w-[15px] shrink-0 text-[#23714a]" />
                  ) : (
                    <XCircle className="mt-[1px] h-[15px] w-[15px] shrink-0 text-[#c62828]" />
                  )
                ) : (
                  <span className="mt-[1px] h-[15px] w-[15px] shrink-0 rounded-full bg-[#e2e8f0]" />
                )}
                <div>
                  <p className={rowText}>{c.label}</p>
                  <p className={mutedText}>{c.hint}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className={panel} style={ringShadow}>
          <PanelHeader
            icon={Copy}
            iconBg="bg-[#166b40]"
            title="Server Account URLs"
            sub="For the server's own Plivo account (PLIVO_* settings)"
          />
          <div className="space-y-[9px] px-[14px] py-[12px]">
            {!status?.urls && (
              <p className={mutedText}>
                CALLING_PUBLIC_URL isn&apos;t set on the server yet.
              </p>
            )}
            {urls.map((u) => (
              <div key={u.label}>
                <p className={mutedText}>{u.label}</p>
                <CopyText value={u.value} />
              </div>
            ))}
            <p className={mutedText}>
              Numbers added in{" "}
              <Link
                href="/calling/telephony"
                className="font-bold text-[#15633a] hover:underline"
              >
                Telephony
              </Link>{" "}
              are set up with one click (&quot;Set up incoming&quot;) and have
              their own URLs on their configuration&apos;s page. These are only
              for a number set up by hand in the Plivo console (Voice →
              Applications, method POST).
            </p>
          </div>
        </section>

        <section className={panel} style={ringShadow}>
          <PanelHeader
            icon={Mic}
            iconBg="bg-[#2f8a4c]"
            title="Agents, Voice & Knowledge"
          />
          <div className="space-y-[9px] px-[14px] py-[12px]">
            <p className={rowText}>
              Every agent is the website chatbot&apos;s Organic Mitra — her persona and
              rules — with its own greeting, instructions, files and voice.
            </p>
            <ul className={`list-disc space-y-[4px] pl-[16px] ${mutedText}`}>
              <li>
                Who answers and calls, what they say, their voice:{" "}
                <Link
                  href="/calling/agents"
                  className="font-bold text-[#15633a] hover:underline"
                >
                  Voice Agents
                </Link>
              </li>
              <li>
                Files the agents look things up in:{" "}
                <Link
                  href="/calling/knowledge"
                  className="font-bold text-[#15633a] hover:underline"
                >
                  Knowledge Base
                </Link>
              </li>
              <li>
                What Organic Mitra knows (website, notes, files):{" "}
                <Link
                  href="/chatbot/training"
                  className="font-bold text-[#15633a] hover:underline"
                >
                  AI Training
                </Link>
              </li>
              <li>
                The chatbot&apos;s voice (agents without their own), speed and
                call limits:{" "}
                <Link
                  href="/chatbot/settings"
                  className="font-bold text-[#15633a] hover:underline"
                >
                  Chatbot Settings
                </Link>
              </li>
              <li>
                What callers said, and their call backs:{" "}
                <Link
                  href="/chatbot/conversations"
                  className="font-bold text-[#15633a] hover:underline"
                >
                  Chat Conversations
                </Link>{" "}
                ·{" "}
                <Link
                  href="/calling/leads"
                  className="font-bold text-[#15633a] hover:underline"
                >
                  Phone Leads &amp; Callbacks
                </Link>
              </li>
              <li>
                On a phone call the agent never asks for an OTP: the number the
                caller rings from is taken as theirs.
              </li>
            </ul>
            <div className="flex items-center gap-[6px] rounded-[6px] border border-[#cfe9d6] bg-[#ebf6ee] px-[10px] py-[7px]">
              <BrainCircuit className="h-[14px] w-[14px] shrink-0 text-[#15633a]" />
              <p className={mutedText}>
                Teach once in AI Training: the chatbot and the phone agents both
                use it.
              </p>
            </div>
          </div>
        </section>

        <section className={panel} style={ringShadow}>
          <PanelHeader
            icon={ShieldCheck}
            iconBg="bg-[#23714a]"
            title="Rules (India)"
          />
          <ul
            className={`list-disc space-y-[5px] py-[12px] pl-[30px] pr-[14px] ${mutedText}`}
          >
            <li>
              Outgoing calls only to people who asked Bharat Organic Expo for help or
              are customers; never to bought lists (TRAI / DND).
            </li>
            <li>
              Call between 9 AM and 9 PM (Bulk Calling keeps each list within
              its hours).
            </li>
            <li>
              Calls are recorded: recordings play only here after login; set how
              long they are kept above (DPDP Act).
            </li>
            <li>
              The Plivo trial calls only verified numbers: upgrade the account
              before real customers.
            </li>
            <li>
              API keys can start calls: keep them secret and archive any that
              may have leaked.
            </li>
          </ul>
        </section>
      </div>

      <section className={`${panel} mb-[16px] mt-[14px]`} style={ringShadow}>
        <PanelHeader
          icon={PhoneForwarded}
          title="A SIM Number's Calls to the Agent"
          sub="Call forwarding from the helpline SIM to the Plivo number 080 3193 1931"
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead>
              <tr className={theadRow}>
                <th className={th}>When</th>
                <th className={th}>Airtel / Vi (dial)</th>
                <th className={th}>Jio (dial)</th>
                <th className={th}>Result</th>
              </tr>
            </thead>
            <tbody className={tbody}>
              {FORWARDING.map((f) => (
                <tr key={f.when}>
                  <td className={`px-[12px] py-[7px] ${rowText}`}>{f.when}</td>
                  <td className="px-[12px] py-[7px]">
                    <code className="rounded-[4px] bg-[#fafafa] px-[6px] py-[2px] text-[8.5px] text-[#15633a]">
                      {f.airtel}
                    </code>
                  </td>
                  <td className="px-[12px] py-[7px]">
                    <code className="rounded-[4px] bg-[#fafafa] px-[6px] py-[2px] text-[8.5px] text-[#15633a]">
                      {f.jio}
                    </code>
                  </td>
                  <td className={`px-[12px] py-[7px] ${mutedText}`}>
                    {f.result}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={`px-[14px] py-[8px] ${mutedText}`}>
          Best combination: Busy + Not answered (5 s) + Phone off — the team
          answers when it can, the agent takes every other call. Airtel may ask
          to confirm forwarding (&quot;Tap YES&quot;); check with *#21#.
        </p>
      </section>
    </div>
  );
}
