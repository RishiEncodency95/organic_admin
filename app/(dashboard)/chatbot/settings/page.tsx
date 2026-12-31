"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Bot, Check, Clock3, ImageUp, IndianRupee, MessageCircleQuestion, Mic, Palette, PhoneCall, RotateCcw, Save, Settings2, Volume2 } from "lucide-react";
import typography from "../../pages/PagesTypography.module.css";
import {
  chatbotApi,
  type BudgetLevel,
  type ChatBackground,
  type ChatbotBudget,
  type ChatbotFairUse,
  type ChatbotOffTopicBlock,
  type ChatbotSettingsUpdate,
  type ChatbotSiteSettings,
} from "@/lib/chatbotApi";
import { uploadApi } from "@/lib/uploadApi";
import { PageHeader, PanelHeader, mutedText, outlineBtn, panel, primaryBtn, ringShadow, rowText } from "@/components/chatbot/chatbotTheme";

/*
 * Admin → Chatbot Settings: the chatbot's name and avatar, its voice, how long it waits before answering in a call, the
 * call limits and the callback's OTP. Saved changes show on the website at once (no publish needed); the name and avatar
 * are the same ones as Chatbot Manager → Settings. Anything never saved here comes from the backend .env.
 */

// The built-in picture the website shows while no avatar is uploaded
const DEFAULT_AVATAR = "/images/chatbot/organic-mitra-avatar-namaste.webp";
// "Hear this voice" lines until the backend sends the AI Training greeting
const SAMPLE_HI = "नमो गंगे नमस्कार। मैं अवनी, आपकी ऑर्गेनिक मित्र। भारत ऑर्गेनिक एक्सपो की ओर से आपका स्वागत करती हूँ।";
const SAMPLE_EN = "Namo Gange Namaskar. I'm Avani, your Organic Mitra. Welcome to Bharat Organic Expo. How may I address you?";

/* What the settings are when the backend sends nothing for them. An older backend (not redeployed yet) answers with
   only part of the settings: the page fills in the rest from here instead of crashing, and says so. */
const BUILT_IN_VOICE: ChatbotSiteSettings["voice"] = {
  provider: "elevenlabs",
  elevenVoiceId: "",
  elevenVoiceName: "",
  elevenSpeed: 1,
  elevenStability: 0.5,
  elevenSimilarity: 0.75,
  sarvamSpeaker: "sanchita_hi_ads_formal",
  sarvamPace: 1,
  sarvamPitch: 0,
  sarvamLoudness: 1,
  cartesiaVoiceId: "",
  cartesiaVoiceName: "",
  cartesiaSpeed: 1,
  cartesiaVolume: 1,
  cartesiaEmotion: "",
};
const BUILT_IN_CALLS: ChatbotSiteSettings["calls"] = { maxCallMinutes: 20, dailyMinutes: 240, idleSeconds: 120, holdAfterSeconds: 30 };
const BUILT_IN_CALLBACK: ChatbotSiteSettings["callback"] = { otp: true, idleMinutes: 10 };
// Avani's Module 31 pilot figures (until the team saves its own)
const BUILT_IN_BUDGET: ChatbotBudget = { monthlyInr: 30000, reserveInr: 6000, alertEmails: [] };
const BUILT_IN_FAIR_USE: ChatbotFairUse = { repliesPerDay: 25, generalPerDay: 10 };
// Off-topic: 5 allowed in a chat, then the next one pauses it for 30 minutes (the team's wish, 26 Nov 2026)
const BUILT_IN_OFFTOPIC_BLOCK: ChatbotOffTopicBlock = { after: 5, minutes: 30 };
const BUILT_IN_DEFAULTS: ChatbotSiteSettings["defaults"] = {
  name: "Avani",
  nameHi: "अवनी",
  holdMinutes: 3,
  voice: BUILT_IN_VOICE,
  endpointingMs: 600,
  separateVoices: false,
  calls: BUILT_IN_CALLS,
  callback: BUILT_IN_CALLBACK,
  generalLimit: 2,
  background: "default",
  chatbotOn: true,
  budget: BUILT_IN_BUDGET,
  fairUse: BUILT_IN_FAIR_USE,
  offTopicBlock: BUILT_IN_OFFTOPIC_BLOCK,
};
/** True when the backend sent only part of the settings (it is older than this page) */
const partial = (s: Partial<ChatbotSiteSettings>) => !s.defaults || !s.voice || !s.calls || !s.callback || s.generalLimit === undefined;
const complete = (s: Partial<ChatbotSiteSettings>): ChatbotSiteSettings => {
  const defaults = { ...BUILT_IN_DEFAULTS, ...s.defaults };
  return {
    name: s.name || defaults.name,
    nameHi: s.nameHi || defaults.nameHi,
    avatar: s.avatar || "",
    holdMinutes: s.holdMinutes ?? defaults.holdMinutes,
    voice: { ...BUILT_IN_VOICE, ...defaults.voice, ...s.voice },
    endpointingMs: s.endpointingMs ?? defaults.endpointingMs,
    separateVoices: s.separateVoices ?? defaults.separateVoices ?? false,
    calls: { ...BUILT_IN_CALLS, ...defaults.calls, ...s.calls },
    callback: { ...BUILT_IN_CALLBACK, ...defaults.callback, ...s.callback },
    generalLimit: s.generalLimit ?? defaults.generalLimit,
    background: s.background === "white" ? "white" : "default",
    chatbotOn: s.chatbotOn !== false,
    budget: { ...BUILT_IN_BUDGET, ...defaults.budget, ...s.budget },
    fairUse: { ...BUILT_IN_FAIR_USE, ...defaults.fairUse, ...s.fairUse },
    offTopicBlock: { ...BUILT_IN_OFFTOPIC_BLOCK, ...defaults.offTopicBlock, ...s.offTopicBlock },
    budgetStatus: s.budgetStatus ?? null,
    defaults: {
      ...defaults,
      voice: { ...BUILT_IN_VOICE, ...defaults.voice },
      calls: { ...BUILT_IN_CALLS, ...defaults.calls },
      callback: { ...BUILT_IN_CALLBACK, ...defaults.callback },
      budget: { ...BUILT_IN_BUDGET, ...defaults.budget },
      fairUse: { ...BUILT_IN_FAIR_USE, ...defaults.fairUse },
      offTopicBlock: { ...BUILT_IN_OFFTOPIC_BLOCK, ...defaults.offTopicBlock },
    },
    available: { elevenlabs: true, sarvam: true, deepgram: true, ...s.available },
    sarvamSpeakers: s.sarvamSpeakers || [],
    samples: { hi: s.samples?.hi || SAMPLE_HI, en: s.samples?.en || SAMPLE_EN },
  };
};
const field =
  "h-[34px] w-full rounded-[6px] border border-[#e2e8e4] bg-white px-[10px] text-[9px] font-medium text-[#1e293b] outline-none transition placeholder:text-[#94a3b8] focus:border-[#166b40]/40 focus:ring-2 focus:ring-[#166b40]/10 disabled:bg-[#f8fafc] disabled:text-[#94a3b8]";
const label = "mb-[5px] block text-[8.5px] font-bold text-[#15633a]";

// 0 = unlimited
const CALL_LENGTHS = [5, 10, 15, 20, 30, 45, 60, 0];
const DAILY_MINUTES = [60, 120, 240, 480, 1000, 2000, 0];
const IDLE_SECONDS = [60, 120, 180, 300, 600];
// 0 = never on hold by itself
const HOLD_AFTER_SECONDS = [15, 20, 30, 45, 60, 90, 120, 180, 300, 0];
const holdAfterLabel = (sec: number) => (sec === 0 ? "Never (only when the visitor taps Hold)" : sec % 60 === 0 ? minutes(sec / 60) : `${sec} seconds`);
const WAIT_MS: { value: number; label: string }[] = [
  { value: 300, label: "0.3 sec — very quick (may cut people off)" },
  { value: 400, label: "0.4 sec — quick" },
  { value: 500, label: "0.5 sec" },
  { value: 600, label: "0.6 sec — normal" },
  { value: 800, label: "0.8 sec — patient" },
  { value: 1000, label: "1 sec — very patient" },
  { value: 1200, label: "1.2 sec — for slow speakers" },
];
const CALLBACK_IDLE = [5, 10, 15, 30, 60];
const GENERAL_LIMITS = [0, 1, 2, 3, 4, 5, 6, 8, 10];
// Off-topic messages allowed before the chat is paused (0 = never), and for how long (minutes)
const OFFTOPIC_ALLOWED = [0, 3, 5, 8, 10, 15, 20];
const OFFTOPIC_MINUTES = [10, 15, 30, 60, 120, 240, 1440];
// A visitor's day in the typed chat (0 = no daily limit)
const REPLIES_PER_DAY = [10, 15, 20, 25, 30, 40, 50, 100, 0];
const GENERAL_PER_DAY = [3, 5, 10, 15, 20, 30, 0];
const perDay = (n: number, what: string) => (n === 0 ? "No daily limit" : `${n} ${what}`);
const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
// What the chatbot does at each level of the month's spend (Avani's Module 31)
const LEVELS: Record<BudgetLevel, { text: string; tone: string }> = {
  off: { text: "No monthly limit", tone: "bg-[#f1f5f9] text-[#475569]" },
  ok: { text: "Normal", tone: "bg-[#e8f5e9] text-[#23714a]" },
  watch: { text: "50% used — being watched", tone: "bg-amber-50 text-amber-800" },
  alert: { text: "75% used — team alerted", tone: "bg-amber-50 text-amber-800" },
  reduce: { text: "90% used — general questions paused", tone: "bg-green-50 text-green-800" },
  reserve: { text: "Ordinary budget used — reserve for genuine needs only", tone: "bg-red-50 text-red-700" },
  stopped: { text: "Whole budget used — helpline only", tone: "bg-red-50 text-red-700" },
};

const minutes = (m: number) => (m === 0 ? "Unlimited" : `${m} ${m === 1 ? "minute" : "minutes"}`);
const withChoice = (choices: number[], value: number) => [...new Set([...choices, value])].sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));

const formOf = (s: ChatbotSiteSettings): ChatbotSettingsUpdate => ({
  name: s.name,
  nameHi: s.nameHi,
  avatar: s.avatar,
  holdMinutes: s.holdMinutes,
  endpointingMs: s.endpointingMs,
  separateVoices: s.separateVoices,
  calls: { ...s.calls },
  callback: { ...s.callback },
  generalLimit: s.generalLimit,
  background: s.background,
  chatbotOn: s.chatbotOn !== false,
  budget: { ...BUILT_IN_BUDGET, ...s.budget, alertEmails: [...(s.budget?.alertEmails || [])] },
  fairUse: { ...BUILT_IN_FAIR_USE, ...s.fairUse },
  offTopicBlock: { ...BUILT_IN_OFFTOPIC_BLOCK, ...s.offTopicBlock },
});

/* The website's chat window, small (the same colours and artwork as frontend/components/chatbot/Chatbot.tsx): how a
   voice call looks with the background chosen */
function ChatWindowPreview({ background, name, nameHi, avatar }: { background: ChatBackground; name: string; nameHi: string; avatar: string }) {
  const white = background === "white";
  const body = white ? "#ffffff" : "#f5faf1";
  return (
    <div className="w-full max-w-[230px] overflow-hidden rounded-[16px] shadow-[0_14px_30px_-12px_rgba(15,50,30,0.45),0_0_0_1px_rgba(22,107,64,0.14)]" style={{ background: body }}>
      <div className="relative bg-[linear-gradient(135deg,#0f3a22_0%,#1f6b3a_55%,#1f6b3a_100%)] px-[10px] pt-[10px] pb-[14px] text-white">
        <div className="relative flex items-center gap-[7px]">
          <span className="h-[30px] w-[30px] shrink-0 overflow-hidden rounded-full bg-[#eef7e8] ring-2 ring-[#e8b85a]">
            <Image src={avatar || DEFAULT_AVATAR} alt="" width={60} height={60} unoptimized={!!avatar} className="h-full w-full object-cover" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[11px] font-bold leading-tight">{name || "Avani"}</span>
            <span className="block truncate text-[7.5px] font-semibold text-[#fcd98a]">On call · listening</span>
          </span>
        </div>
        <svg aria-hidden viewBox="0 0 360 20" preserveAspectRatio="none" className="absolute -bottom-px left-0 h-[10px] w-full">
          <path d="M0 20V12C80 24 190 -2 360 8V20Z" fill={body} />
          <path d="M0 12C80 24 190 -2 360 8" fill="none" stroke="#e1aa4b" strokeWidth="2.4" />
        </svg>
      </div>
      <div className={`relative h-[190px] overflow-hidden ${white ? "bg-white" : "bg-[linear-gradient(#f5faf1,#ecf5e6)]"}`}>
        {!white && (
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute -top-8 -left-10 h-28 w-28 bg-contain bg-no-repeat opacity-35" style={{ backgroundImage: "url(/images/chatbot/mandala.svg)" }} />
            <div className="absolute top-0 right-0 h-[46px] w-[48%] bg-contain bg-right-top bg-no-repeat opacity-75" style={{ backgroundImage: "url(/images/chatbot/leaves-top.svg)" }} />
            <span aria-hidden="true" className="absolute top-[30%] left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none select-none bg-contain bg-center bg-no-repeat opacity-[0.08]" style={{ width: 90, height: 90, backgroundImage: "url(/organic-mitra-logo.png)" }} />
            <div className="absolute inset-x-0 bottom-0 h-[62%] bg-bottom bg-no-repeat [background-size:100%_auto]" style={{ backgroundImage: "url(/images/chatbot/bg.svg)" }} />
          </div>
        )}
        <div className="relative space-y-[6px] px-[9px] pt-[6px]">
          <p className="text-center text-[7.5px] font-semibold tracking-[0.06em] text-[#8a4b16]/80">🌿 For a Healthier People, A Greener Planet 🌿</p>
          <p className="max-w-[85%] rounded-[10px] rounded-tl-[3px] border border-[#d5e6cc] bg-white px-[7px] py-[5px] text-[7.5px] leading-[1.45] text-[#1e3326] shadow-[0_2px_6px_-3px_rgba(20,60,35,0.25)]">
            नमो गंगे नमस्कार। मैं {nameHi || "अवनी"}, आपकी ऑर्गेनिक मित्र। मैं आपको किस नाम से संबोधित करूँ?
          </p>
          <p className="ml-auto max-w-[70%] rounded-[10px] rounded-tr-[3px] bg-[linear-gradient(135deg,#1f6b3a,#166b40)] px-[7px] py-[5px] text-[7.5px] leading-[1.45] text-white">मेरा नाम राहुल है।</p>
        </div>
      </div>
    </div>
  );
}

function Section({ icon, iconBg, title, sub, children }: { icon: typeof Bot; iconBg?: string; title: string; sub: string; children: ReactNode }) {
  return (
    <section className={panel} style={ringShadow}>
      <PanelHeader icon={icon} iconBg={iconBg} title={title} sub={sub} />
      <div className="space-y-[14px] p-[14px]">{children}</div>
    </section>
  );
}

export default function ChatbotSettingsPage() {
  const [saved, setSaved] = useState<ChatbotSiteSettings | null>(null);
  const [form, setForm] = useState<ChatbotSettingsUpdate | null>(null);
  const [hiTouched, setHiTouched] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  // The backend answered with only part of the settings: it is older than this page and must be redeployed
  const [outdated, setOutdated] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const fill = (reply: Partial<ChatbotSiteSettings>) => {
    const s = complete(reply || {});
    setOutdated(partial(reply || {}));
    setSaved(s);
    setForm(formOf(s));
    setHiTouched(false);
  };

  useEffect(() => {
    chatbotApi
      .settings()
      .then(fill)
      .catch((e: Error) => setMessage({ tone: "error", text: e.message || "Could not load the chatbot settings." }));
  }, []);

  const set = <K extends keyof ChatbotSettingsUpdate>(key: K, value: ChatbotSettingsUpdate[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));
  const setCalls = (patch: Partial<ChatbotSettingsUpdate["calls"]>) => setForm((f) => (f ? { ...f, calls: { ...f.calls, ...patch } } : f));
  const setCallback = (patch: Partial<ChatbotSettingsUpdate["callback"]>) => setForm((f) => (f ? { ...f, callback: { ...f.callback, ...patch } } : f));
  const setBudget = (patch: Partial<ChatbotBudget>) => setForm((f) => (f ? { ...f, budget: { ...BUILT_IN_BUDGET, ...f.budget, ...patch } } : f));
  const setFairUse = (patch: Partial<ChatbotFairUse>) => setForm((f) => (f ? { ...f, fairUse: { ...BUILT_IN_FAIR_USE, ...f.fairUse, ...patch } } : f));
  const setOffTopicBlock = (patch: Partial<ChatbotOffTopicBlock>) =>
    setForm((f) => (f ? { ...f, offTopicBlock: { ...BUILT_IN_OFFTOPIC_BLOCK, ...f.offTopicBlock, ...patch } } : f));

  const changed = !!saved && !!form && JSON.stringify(form) !== JSON.stringify(formOf(saved));

  const save = async () => {
    if (!form) return;
    if (!form.name.trim()) {
      setMessage({ tone: "error", text: "Enter the chatbot's name." });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      fill(await chatbotApi.saveSettings({ ...form, name: form.name.trim(), nameHi: form.nameHi.trim() }));
      setMessage({ tone: "ok", text: "Saved. The website chat uses the new settings within a minute." });
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error && e.message ? e.message : "Could not save the settings." });
    } finally {
      setSaving(false);
    }
  };

  const upload = async (file: File) => {
    setUploading(true);
    setMessage(null);
    try {
      const { url } = await uploadApi.file(file, "bharat-organic-expo/chatbot");
      set("avatar", url);
      setMessage({ tone: "ok", text: "Avatar uploaded — click Save to show it on the website." });
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error && e.message ? e.message : "Could not upload the avatar." });
    } finally {
      setUploading(false);
    }
  };

  const maxHold = form && form.calls.maxCallMinutes > 0 ? form.calls.maxCallMinutes : 60;
  const holdChoices = form ? withChoice([1, 2, 3, 4, 5, 7, 10, 15, 20, 30, 60].filter((m) => m <= maxHold), form.holdMinutes) : [];

  return (
    <div className={`${typography.pages} min-h-[calc(100vh-100px)] w-full bg-white text-[#0f172a]`}>
      <div className="flex min-h-full flex-col px-[16px] pb-[16px] pt-[10px]">
        <PageHeader icon={Settings2} title="Chatbot Settings" sub="Name, avatar, voice and call settings — saved changes show on the website at once">
          {saved && changed && (
            <button type="button" onClick={() => fill(saved)} disabled={saving} className={outlineBtn}>
              <RotateCcw className="h-[12px] w-[12px]" /> Undo changes
            </button>
          )}
          <button type="button" onClick={save} disabled={!changed || saving || uploading || outdated} className={primaryBtn}>
            <Save className="h-[12px] w-[12px]" /> {saving ? "Saving…" : "Save"}
          </button>
        </PageHeader>

        {outdated && (
          <div className="mb-[10px] rounded-[7px] border border-amber-300 bg-amber-50 px-[12px] py-[8px] text-[9px] font-medium text-amber-800">
            The backend this admin is connected to is an older version, so these settings can&apos;t be read or saved yet (the page
            shows the built-in values). Deploy the latest backend, then reload this page.
          </div>
        )}

        {message && (
          <div
            className={`mb-[10px] rounded-[7px] border px-[12px] py-[8px] text-[9px] font-medium ${
              message.tone === "ok" ? "border-[#a5d6a7] bg-[#e8f5e9] text-[#23714a]" : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {message.text}
          </div>
        )}

        {!form || !saved ? (
          !message && <p className={`py-[24px] text-center ${mutedText}`}>Loading settings…</p>
        ) : (
          <div className="grid max-w-[1100px] items-start gap-[12px] lg:grid-cols-2">
            {/* Two columns, each stacked on its own: a tall section on one side leaves no gap on the other */}
            <div className="space-y-[12px]">
              {/* IDENTITY */}
              <Section icon={Bot} title="Chatbot Identity" sub="How the chatbot appears to visitors">
                {/* The chatbot on the website at all (as Moksha Voyage's: off, it is gone from the website) */}
                <label
                  className={`flex cursor-pointer items-start gap-[10px] rounded-[8px] border px-[10px] py-[8px] ${form.chatbotOn !== false ? "border-[#bbf7d0] bg-[#f0fdf4]" : "border-[#fecaca] bg-[#fef2f2]"}`}
                >
                  <input
                    type="checkbox"
                    checked={form.chatbotOn !== false}
                    onChange={(e) => set("chatbotOn", e.target.checked)}
                    className="mt-[2px] h-[14px] w-[14px] accent-[#16a34a]"
                  />
                  <span>
                    <span className={`block ${rowText}`}>{form.chatbotOn !== false ? "Chatbot is on the website" : "Chatbot is off — hidden from the website"}</span>
                    <span className={mutedText}>
                      Off: the corner Avani and the chat window are gone from every page of the website (phone calls are not affected). Turn it on to
                      bring them back. Saved with &quot;Save&quot; at the top.
                    </span>
                  </span>
                </label>
                <div>
                  <span className={label}>Chatbot avatar</span>
                  <div className="flex items-center gap-[14px]">
                    <span className="grid h-[72px] w-[72px] shrink-0 place-items-center overflow-hidden rounded-full border-[3px] border-[#d4a64a] bg-[#fdf6ec] shadow-sm">
                      <Image src={form.avatar || DEFAULT_AVATAR} alt="Chatbot avatar" width={144} height={144} unoptimized={!!form.avatar} className="h-full w-full object-cover" />
                    </span>
                    <div className="flex flex-col items-start gap-[6px]">
                      <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading || saving} className={outlineBtn}>
                        <ImageUp className="h-[12px] w-[12px]" /> {uploading ? "Uploading…" : "Change Avatar"}
                      </button>
                      {form.avatar && !uploading && (
                        <button type="button" onClick={() => set("avatar", "")} className="text-[8px] font-medium text-[#64748b] hover:text-[#dc2626] hover:underline">
                          Use the default Avani picture
                        </button>
                      )}
                      <p className={mutedText}>PNG, JPG or WebP · a square picture looks best</p>
                    </div>
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void upload(file);
                    }}
                  />
                </div>

                <div>
                  <label htmlFor="bot-name" className={label}>
                    Chatbot name <span className="text-[#15633a]">*</span>
                  </label>
                  <input
                    id="bot-name"
                    value={form.name}
                    maxLength={40}
                    onChange={(e) => {
                      const next = e.target.value;
                      setForm((f) => (f ? { ...f, name: next, nameHi: hiTouched ? f.nameHi : next.trim() === saved.name ? saved.nameHi : "" } : f));
                    }}
                    placeholder={saved.defaults.name}
                    className={field}
                  />
                  <p className={`mt-[4px] ${mutedText}`}>
                    Shown in the chat header, and the name the chatbot introduces itself with everywhere (chat, voice call, greetings, WhatsApp alerts).
                  </p>
                </div>

                <div>
                  <label htmlFor="bot-name-hi" className={label}>
                    Name in Hindi (Devanagari)
                  </label>
                  <input
                    id="bot-name-hi"
                    value={form.nameHi}
                    maxLength={40}
                    onChange={(e) => {
                      set("nameHi", e.target.value);
                      setHiTouched(true);
                    }}
                    placeholder="Written for you from the name above when you save"
                    className={field}
                  />
                  <p className={`mt-[4px] ${mutedText}`}>
                    Used in the Hindi lines, e.g. &quot;मैं {form.nameHi.trim() || "…"}, आपकी ऑर्गेनिक मित्र&quot; and &quot;{form.nameHi.trim() || "…"} से बात कीजिए&quot;. Leave it empty
                    to have it written for you.
                  </p>
                </div>
              </Section>

              {/* CHAT WINDOW */}
              <Section icon={Palette} iconBg="bg-[#166b40]" title="Chat Window" sub="The background visitors see in the chat and voice call">
                <label className="flex cursor-pointer items-start gap-[10px]">
                  <input
                    type="checkbox"
                    checked={form.background === "white"}
                    onChange={(e) => set("background", e.target.checked ? "white" : "default")}
                    className="mt-[2px] h-[14px] w-[14px] accent-[#2f8a4c]"
                  />
                  <span>
                    <span className={`block ${rowText}`}>White background</span>
                    <span className={mutedText}>On: a plain white chat window. Off: the default design — cream with the mandala, temple and ghat artwork.</span>
                  </span>
                </label>
                <div className="grid grid-cols-2 gap-[12px]">
                  {(
                    [
                      ["default", "Default (template)"],
                      ["white", "White"],
                    ] as const
                  ).map(([value, text]) => {
                    const chosen = form.background === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => set("background", value)}
                        aria-pressed={chosen}
                        className={`flex flex-col items-center gap-[6px] rounded-[10px] border-2 p-[8px] transition ${chosen ? "border-[#2f8a4c] bg-[#fff8f1]" : "border-[#e2e8e4] bg-[#fafafa] hover:border-[#166b40]/40"}`}
                      >
                        <ChatWindowPreview background={value} name={form.name.trim() || saved.name} nameHi={form.nameHi.trim() || saved.nameHi} avatar={form.avatar} />
                        <span className={`flex items-center gap-[4px] text-[8.5px] font-bold ${chosen ? "text-[#15633a]" : "text-[#334155]"}`}>
                          {chosen && <Check className="h-[11px] w-[11px]" />} {text}
                          {value === "default" ? " (default)" : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className={mutedText}>The preview shows a voice call; the typed chat uses the same background. Saved changes show on the website at once.</p>
              </Section>

              {/* VOICE CALL */}
              <Section icon={PhoneCall} iconBg="bg-[#15633a]" title="Voice Call" sub="Call length, hold and silence">
                <div className="grid gap-[12px] sm:grid-cols-2">
                  <div>
                    <label htmlFor="call-length" className={label}>
                      Length of one call
                    </label>
                    <select id="call-length" value={form.calls.maxCallMinutes} onChange={(e) => setCalls({ maxCallMinutes: Number(e.target.value) })} className={field}>
                      {withChoice(CALL_LENGTHS, form.calls.maxCallMinutes).map((m) => (
                        <option key={m} value={m}>
                          {minutes(m)}
                          {m === saved.defaults.calls.maxCallMinutes ? " (default)" : ""}
                        </option>
                      ))}
                    </select>
                    <p className={`mt-[4px] ${mutedText}`}>
                      After this a casual call is closed politely; the visitor can start a new one. A call about a real need (a death, a complaint, an
                      enquiry about our services) gets 10 more minutes at a time near the end, up to 6 times (Module 31).
                    </p>
                  </div>
                  <div>
                    <label htmlFor="daily-minutes" className={label}>
                      Call minutes per day (whole website)
                    </label>
                    <select id="daily-minutes" value={form.calls.dailyMinutes} onChange={(e) => setCalls({ dailyMinutes: Number(e.target.value) })} className={field}>
                      {withChoice(DAILY_MINUTES, form.calls.dailyMinutes).map((m) => (
                        <option key={m} value={m}>
                          {minutes(m)}
                          {m === saved.defaults.calls.dailyMinutes ? " (default)" : ""}
                        </option>
                      ))}
                    </select>
                    <p className={`mt-[4px] ${mutedText}`}>All visitors together. When used up, calls stop for the day and visitors type instead.</p>
                  </div>
                  <div>
                    <label htmlFor="hold-minutes" className={label}>
                      Hold time
                    </label>
                    <select id="hold-minutes" value={form.holdMinutes} onChange={(e) => set("holdMinutes", Number(e.target.value))} className={field}>
                      {holdChoices.map((m) => (
                        <option key={m} value={m}>
                          {minutes(m)}
                          {m === saved.defaults.holdMinutes ? " (default)" : ""}
                        </option>
                      ))}
                    </select>
                    <p className={`mt-[4px] ${mutedText}`}>A call on hold ends after this, unless the visitor taps Resume.</p>
                  </div>
                  <div>
                    <label htmlFor="hold-after" className={label}>
                      Put a silent call on hold after
                    </label>
                    <select
                      id="hold-after"
                      value={form.calls.holdAfterSeconds}
                      onChange={(e) => setCalls({ holdAfterSeconds: Number(e.target.value) })}
                      className={field}
                    >
                      {withChoice(HOLD_AFTER_SECONDS, form.calls.holdAfterSeconds).map((sec) => (
                        <option key={sec} value={sec}>
                          {holdAfterLabel(sec)}
                          {sec === saved.defaults.calls.holdAfterSeconds ? " (default)" : ""}
                        </option>
                      ))}
                    </select>
                    <p className={`mt-[4px] ${mutedText}`}>
                      When the visitor says nothing for this long, the call goes on hold (halfway, the chatbot asks once whether they are still there). Then
                      Hold time applies.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="idle-seconds" className={label}>
                      End a silent call after
                    </label>
                    <select id="idle-seconds" value={form.calls.idleSeconds} onChange={(e) => setCalls({ idleSeconds: Number(e.target.value) })} className={field}>
                      {withChoice(IDLE_SECONDS, form.calls.idleSeconds).map((sec) => (
                        <option key={sec} value={sec}>
                          {sec % 60 === 0 ? minutes(sec / 60) : `${sec} seconds`}
                          {sec === saved.defaults.calls.idleSeconds ? " (default)" : ""}
                        </option>
                      ))}
                    </select>
                    <p className={`mt-[4px] ${mutedText}`}>When nobody speaks for this long, the call ends (saves cost).</p>
                  </div>
                </div>
              </Section>

              {/* GENERAL QUESTIONS */}
              <Section icon={MessageCircleQuestion} iconBg="bg-[#b45309]" title="Other Questions" sub="Questions outside Bharat Organic Expo">
                <div>
                  <label htmlFor="general-limit" className={label}>
                    General questions answered per chat
                  </label>
                  <select id="general-limit" value={form.generalLimit} onChange={(e) => set("generalLimit", Number(e.target.value))} className={field}>
                    {withChoice(GENERAL_LIMITS, form.generalLimit)
                      .sort((a, b) => a - b)
                      .map((n) => (
                        <option key={n} value={n}>
                          {n === 0 ? "None — always politely decline" : `${n} ${n === 1 ? "question" : "questions"}`}
                          {n === saved.defaults.generalLimit ? " (default)" : ""}
                        </option>
                      ))}
                  </select>
                  <p className={`mt-[4px] ${mutedText}`}>
                    Questions like who the PM or CM is, a recipe, maths or cricket get a brief answer this many times in a chat, with a gentle question
                    about our services (Avani&apos;s Module 31). After that the chatbot doesn&apos;t answer them: it says it is Bharat Organic Expo&apos;s
                    assistant and that the chat may be paused if they go on — in the typed chat and the voice chat. Questions about the expo and its
                    subjects (organic farming and products, stalls, registration, buyers…) are never limited. Requests for code and questions about the
                    chatbot&apos;s own system (its AI, keys, code) are never answered — they get a fixed line — and count here too.
                  </p>
                </div>
                <div className="grid gap-[10px] sm:grid-cols-2">
                  <div>
                    <label htmlFor="offtopic-after" className={label}>
                      Off-topic messages allowed per chat
                    </label>
                    <select
                      id="offtopic-after"
                      value={form.offTopicBlock?.after ?? BUILT_IN_OFFTOPIC_BLOCK.after}
                      onChange={(e) => setOffTopicBlock({ after: Number(e.target.value) })}
                      className={field}
                    >
                      {withChoice(OFFTOPIC_ALLOWED, form.offTopicBlock?.after ?? BUILT_IN_OFFTOPIC_BLOCK.after).map((n) => (
                        <option key={n} value={n}>
                          {n === 0 ? "Never pause the chat" : `${n} ${n === 1 ? "message" : "messages"}`}
                          {n === (saved.defaults.offTopicBlock?.after ?? BUILT_IN_OFFTOPIC_BLOCK.after) ? " (default)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="offtopic-minutes" className={label}>
                      Then pause the chat for
                    </label>
                    <select
                      id="offtopic-minutes"
                      value={form.offTopicBlock?.minutes ?? BUILT_IN_OFFTOPIC_BLOCK.minutes}
                      onChange={(e) => setOffTopicBlock({ minutes: Number(e.target.value) })}
                      disabled={(form.offTopicBlock?.after ?? BUILT_IN_OFFTOPIC_BLOCK.after) === 0}
                      className={field}
                    >
                      {withChoice(OFFTOPIC_MINUTES, form.offTopicBlock?.minutes ?? BUILT_IN_OFFTOPIC_BLOCK.minutes).map((m) => (
                        <option key={m} value={m}>
                          {m >= 60 && m % 60 === 0 ? `${m / 60} ${m === 60 ? "hour" : "hours"}` : `${m} minutes`}
                          {m === (saved.defaults.offTopicBlock?.minutes ?? BUILT_IN_OFFTOPIC_BLOCK.minutes) ? " (default)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className={`sm:col-span-2 ${mutedText}`}>
                    Off-topic: general questions, requests for code, letters or messages to write, questions about the chatbot&apos;s own system,
                    flirting, nonsense (&quot;blah blah&quot;). Once a chat — typed or voice — has had this many, the next off-topic message pauses it for
                    the time set (only that visitor&apos;s chat, with a polite line and the helpline; a voice call ends; the website shows when it
                    opens again). The message before that warns them it will be paused. Abusive words have their own warnings
                    (AI Training → Warning messages), and questions about our services are never off-topic. The team can lift a pause in Chat
                    Visitors or Off-topic Alerts.
                  </p>
                </div>
              </Section>

              {/* BUDGET & FAIR USE (Avani's Module 31) */}
              <Section icon={IndianRupee} iconBg="bg-[#15803d]" title="Budget & Fair Use" sub="Monthly AI cost limit and each visitor's daily allowance">
                {saved.budgetStatus && (
                  <div className="rounded-[7px] border border-[#e2e8e4] bg-[#fafafa] p-[10px]">
                    <div className="flex flex-wrap items-center justify-between gap-[6px]">
                      <span className={rowText}>
                        This month: {rupees(saved.budgetStatus.spentInr)} spent
                        {saved.budgetStatus.monthlyInr > 0 && ` of ${rupees(saved.budgetStatus.ordinaryInr)} (ordinary budget)`}
                      </span>
                      <span className={`rounded-full px-[8px] py-[2px] text-[7.5px] font-bold ${LEVELS[saved.budgetStatus.level]?.tone || LEVELS.ok.tone}`}>
                        {LEVELS[saved.budgetStatus.level]?.text || saved.budgetStatus.level}
                      </span>
                    </div>
                    {saved.budgetStatus.monthlyInr > 0 && (
                      <div className="relative mt-[8px] h-[6px] overflow-hidden rounded-full bg-[#e2e8f0]" aria-hidden>
                        <span
                          className={`absolute inset-y-0 left-0 rounded-full ${saved.budgetStatus.ordinaryShare >= 1 ? "bg-red-500" : saved.budgetStatus.ordinaryShare >= 0.75 ? "bg-amber-500" : "bg-[#16a34a]"}`}
                          style={{ width: `${Math.min(100, Math.round(saved.budgetStatus.ordinaryShare * 100))}%` }}
                        />
                      </div>
                    )}
                    <p className={`mt-[6px] ${mutedText}`}>
                      The estimate from Chatbot Usage (OpenAI, speech-to-text and the voice at list prices, for the website and AI Calling; telephony not
                      included).
                      {saved.budgetStatus.alerts.length > 0 &&
                        ` Alerts this month: ${saved.budgetStatus.alerts.map((a) => (/^\d+$/.test(a.threshold) ? `${a.threshold}%` : a.threshold)).join(", ")}.`}
                    </p>
                  </div>
                )}
                <div className="grid gap-[12px] sm:grid-cols-2">
                  <div>
                    <label htmlFor="budget-monthly" className={label}>
                      Monthly budget (₹)
                    </label>
                    <input
                      id="budget-monthly"
                      type="number"
                      min={0}
                      step={1000}
                      value={form.budget?.monthlyInr ?? 0}
                      onChange={(e) => setBudget({ monthlyInr: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                      className={field}
                    />
                    <p className={`mt-[4px] ${mutedText}`}>
                      All the chatbot&apos;s AI and voice cost in a month. 0 = no limit.
                      {saved.defaults.budget && ` Module 31 suggests ${rupees(saved.defaults.budget.monthlyInr)}.`}
                    </p>
                  </div>
                  <div>
                    <label htmlFor="budget-reserve" className={label}>
                      Protected reserve (₹)
                    </label>
                    <input
                      id="budget-reserve"
                      type="number"
                      min={0}
                      step={500}
                      value={form.budget?.reserveInr ?? 0}
                      onChange={(e) => setBudget({ reserveInr: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                      className={field}
                    />
                    <p className={`mt-[4px] ${mutedText}`}>Part of the budget kept for deaths, emergencies, complaints and questions about our services.</p>
                  </div>
                  <div>
                    <label htmlFor="replies-per-day" className={label}>
                      Ordinary replies per visitor per day
                    </label>
                    <select
                      id="replies-per-day"
                      value={form.fairUse?.repliesPerDay ?? BUILT_IN_FAIR_USE.repliesPerDay}
                      onChange={(e) => setFairUse({ repliesPerDay: Number(e.target.value) })}
                      className={field}
                    >
                      {withChoice(REPLIES_PER_DAY, form.fairUse?.repliesPerDay ?? BUILT_IN_FAIR_USE.repliesPerDay).map((n) => (
                        <option key={n} value={n}>
                          {perDay(n, "replies")}
                          {n === saved.defaults.fairUse?.repliesPerDay ? " (default)" : ""}
                        </option>
                      ))}
                    </select>
                    <p className={`mt-[4px] ${mutedText}`}>Casual talk in the typed chat. After this, a polite fair-use line with the helpline.</p>
                  </div>
                  <div>
                    <label htmlFor="general-per-day" className={label}>
                      General questions per visitor per day
                    </label>
                    <select
                      id="general-per-day"
                      value={form.fairUse?.generalPerDay ?? BUILT_IN_FAIR_USE.generalPerDay}
                      onChange={(e) => setFairUse({ generalPerDay: Number(e.target.value) })}
                      className={field}
                    >
                      {withChoice(GENERAL_PER_DAY, form.fairUse?.generalPerDay ?? BUILT_IN_FAIR_USE.generalPerDay).map((n) => (
                        <option key={n} value={n}>
                          {perDay(n, "questions")}
                          {n === saved.defaults.fairUse?.generalPerDay ? " (default)" : ""}
                        </option>
                      ))}
                    </select>
                    <p className={`mt-[4px] ${mutedText}`}>Across all their chats in a day, on top of the per-chat limit above.</p>
                  </div>
                </div>
                <div>
                  <label htmlFor="budget-emails" className={label}>
                    Alert emails
                  </label>
                  <input
                    id="budget-emails"
                    value={(form.budget?.alertEmails || []).join(", ")}
                    onChange={(e) => setBudget({ alertEmails: e.target.value.split(",").map((s) => s.trimStart()) })}
                    placeholder="admin@example.com, finance@example.com"
                    className={field}
                  />
                  <p className={`mt-[4px] ${mutedText}`}>Up to 5, separated by commas. Empty: the site&apos;s admin email from the server settings.</p>
                </div>
                <p className={mutedText}>
                  At 50% and 75% of the ordinary budget the team is emailed. At 90%, general questions are paused. When the ordinary budget is used up,
                  only genuine needs get AI replies (others get a fair-use line with the helpline) and new website voice calls pause. When the whole budget
                  is used, the chat gives only the helpline and emergency numbers. A death, an emergency or a complaint is never limited before that, and
                  calls already going on are never cut.
                </p>
              </Section>

              {/* LISTENING */}
              <Section icon={Mic} iconBg="bg-[#0f766e]" title="Listening" sub="When the chatbot answers in a call">
                <div>
                  <label htmlFor="wait-ms" className={label}>
                    Wait before answering
                  </label>
                  <select id="wait-ms" value={form.endpointingMs} onChange={(e) => set("endpointingMs", Number(e.target.value))} className={field} disabled={!saved.available.deepgram}>
                    {(WAIT_MS.some((w) => w.value === form.endpointingMs) ? WAIT_MS : [...WAIT_MS, { value: form.endpointingMs, label: `${form.endpointingMs / 1000} sec` }])
                      .sort((a, b) => a.value - b.value)
                      .map((w) => (
                        <option key={w.value} value={w.value}>
                          {w.label}
                          {w.value === saved.defaults.endpointingMs ? " (default)" : ""}
                        </option>
                      ))}
                  </select>
                  <p className={`mt-[4px] ${mutedText}`}>
                    How long the visitor is quiet before the chatbot starts to answer. Shorter answers faster but may cut them off mid-sentence.
                    {!saved.available.deepgram && " (DEEPGRAM_API_KEY is not set in the .env)"}
                  </p>
                </div>
                <label className="mt-[12px] flex cursor-pointer items-start gap-[8px]">
                  <input
                    type="checkbox"
                    className="mt-[3px] h-[15px] w-[15px] shrink-0 accent-[#0f766e]"
                    checked={Boolean(form.separateVoices)}
                    onChange={(e) => set("separateVoices", e.target.checked)}
                    disabled={!saved.available.deepgram}
                  />
                  <span>
                    <span className={label}>Leave out other voices in the room</span>
                    <span className={`mt-[2px] block ${mutedText}`}>
                      Off by default. On, the website&apos;s voice call tries to tell the visitor&apos;s voice from others nearby (a TV,
                      family) and ignores the others. In Hindi it can take the visitor&apos;s own words for another voice, so keep it off
                      unless calls pick up a lot of background talk.
                    </span>
                  </span>
                </label>
              </Section>
            </div>
            <div className="space-y-[12px]">
              {/* VOICE: its own page since 27 Nov 2026 */}
              <Section icon={Volume2} iconBg="bg-[#7c3aed]" title="Voice" sub="How the chatbot sounds in a voice call">
                <p className={rowText}>
                  Speaking now:{" "}
                  {saved.voice.provider === "elevenlabs"
                    ? `ElevenLabs${saved.voice.elevenVoiceName ? ` · ${saved.voice.elevenVoiceName}` : ""}`
                    : saved.voice.provider === "cartesia"
                      ? `Cartesia${saved.voice.cartesiaVoiceName ? ` · ${saved.voice.cartesiaVoiceName}` : ""}`
                      : "Sarvam"}
                </p>
                <p className={mutedText}>
                  Who speaks (ElevenLabs, Cartesia or Sarvam), the voice of each, its speed and the rest, and &quot;Hear this voice&quot; are in
                  Voice Studio.
                </p>
                <Link href="/chatbot/voice" className={`${outlineBtn} w-fit`}>
                  <Volume2 className="h-[12px] w-[12px]" /> Open Voice Studio →
                </Link>
              </Section>

              {/* CALLBACK */}
              <Section icon={Clock3} iconBg="bg-[#166b40]" title="Callback" sub="When a visitor asks for a call back, or to talk now">
                <label className="flex cursor-pointer items-start gap-[10px]">
                  <input type="checkbox" checked={form.callback.otp} onChange={(e) => setCallback({ otp: e.target.checked })} className="mt-[2px] h-[14px] w-[14px] accent-[#2f8a4c]" />
                  <span>
                    <span className={`block ${rowText}`}>Confirm the number with a WhatsApp OTP</span>
                    <span className={mutedText}>For call backs and for &quot;call me now&quot;. Off (unticked): the callback is noted, and the call placed, on the number given without an OTP (a callback is shown yellow in Chatbot Leads).</span>
                  </span>
                </label>
                <div>
                  <label htmlFor="callback-idle" className={label}>
                    Send an unfinished callback to the team after
                  </label>
                  <select id="callback-idle" value={form.callback.idleMinutes} onChange={(e) => setCallback({ idleMinutes: Number(e.target.value) })} className={field}>
                    {withChoice(CALLBACK_IDLE, form.callback.idleMinutes).map((m) => (
                      <option key={m} value={m}>
                        {minutes(m)}
                        {m === saved.defaults.callback.idleMinutes ? " (default)" : ""}
                      </option>
                    ))}
                  </select>
                  <p className={`mt-[4px] ${mutedText}`}>
                    A visitor who leaves after confirming the number but before giving the time or language is still sent to the team (and WhatsApp)
                    after this. With the OTP on, one who never gave it is not: no callback without it (closed as not arranged).
                  </p>
                </div>
              </Section>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
