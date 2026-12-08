"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AudioLines, Check, KeyRound, Play, RefreshCw, Save, Sparkles, Square, Volume2, type LucideIcon } from "lucide-react";
import typography from "../../pages/PagesTypography.module.css";
import { cartesiaKeysApi, chatbotApi, serviceKeysApi, type CartesiaKeysView, type ChatbotSiteSettings, type ChatbotVoice, type ElevenVoiceOption, type ServiceView } from "@/lib/chatbotApi";
import { PageHeader, PanelHeader, iconBtn, mutedText, outlineBtn, panel, primaryBtn, ringShadow, rowText } from "@/components/chatbot/chatbotTheme";
import { Toggle } from "@/components/calling/callingUi";
import { SarvamSpeakerPicker } from "@/components/chatbot/SarvamSpeakerPicker";

/*
 * AI Chatbot → Voice Studio (27 Nov 2026): who speaks for Organic Mitra in voice calls and in which voice — ElevenLabs,
 * Cartesia, or Sarvam (the backup) — with each one's key and credits, a switch for the one that speaks (only one at a
 * time: switching one on switches the others off; off leaves Sarvam), each service's voice and how it speaks, and "Hear
 * this voice" before saving. Before, the voice was a part of Chatbot Settings.
 */

type ProviderId = ChatbotVoice["provider"];

const SERVICES: { id: ProviderId; name: string; tagline: string; icon: LucideIcon; tint: string }[] = [
  { id: "elevenlabs", name: "ElevenLabs", tagline: "Most natural voice · Tripti", icon: Volume2, tint: "bg-[#fff7ed] text-[#ea580c]" },
  { id: "cartesia", name: "Cartesia", tagline: "Sonic voices · Sindhu and other Hindi ones", icon: Sparkles, tint: "bg-[#ecfdf5] text-[#047857]" },
  { id: "sarvam", name: "Sarvam", tagline: "Indian voices · the backup, always ready", icon: AudioLines, tint: "bg-[#fdf2f8] text-[#db2777]" },
];

// What the voice is when the backend sends nothing for a field (an older backend, or never saved)
const BUILT_IN: ChatbotVoice = {
  provider: "sarvam",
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
// Cartesia's emotions that suit Organic Mitra ("" = the voice reads the feeling from the words itself)
const CARTESIA_EMOTIONS: { value: string; label: string }[] = [
  { value: "", label: "Its own — read from the words" },
  { value: "calm", label: "Calm" },
  { value: "content", label: "Content (warm)" },
  { value: "neutral", label: "Neutral" },
  { value: "happy", label: "Happy" },
  { value: "sad", label: "Sad (soft)" },
];
const SAMPLE_HI = "नमो गंगे नमस्कार। मैं ऑर्गेनिक मित्र हूँ। भारत ऑर्गेनिक एक्सपो की ओर से आपका स्वागत करती हूँ। आपको किस नाम से बुलाऊँ?";
const SAMPLE_EN = "Namo Gange Namaskar. I'm Organic Mitra. I welcome you on behalf of Bharat Organic Expo. What may I call you?";

const field =
  "h-[34px] w-full rounded-[6px] border border-[#e2e8e4] bg-white px-[10px] text-[9px] font-medium text-[#1e293b] outline-none transition placeholder:text-[#94a3b8] focus:border-[#166b40]/40 focus:ring-2 focus:ring-[#166b40]/10 disabled:bg-[#f8fafc] disabled:text-[#94a3b8]";
const label = "mb-[5px] block text-[8.5px] font-bold text-[#15633a]";
const CREDIT_TONE: Record<string, string> = {
  ok: "text-[#15803d]",
  low: "text-[#b45309]",
  empty: "text-[#b91c1c]",
  error: "text-[#b91c1c]",
  unknown: "text-[#475569]",
};

/** A labelled slider with its value */
function Slider({ id, text, value, min, max, step, onChange, hint }: { id: string; text: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void; hint?: string }) {
  return (
    <div>
      <label htmlFor={id} className={`${label} flex items-center justify-between`}>
        <span>{text}</span>
        <span className="tabular-nums text-[#15633a]">{value.toFixed(2)}</span>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[#2f8a4c]" />
      {hint && <p className={mutedText}>{hint}</p>}
    </div>
  );
}

/** A voice picked from a list, with "✓ in use" by the one saved */
function VoicePicker({
  id,
  value,
  name,
  voices,
  groups,
  savedId,
  onPick,
}: {
  id: string;
  value: string;
  name: string;
  voices: ElevenVoiceOption[];
  groups: { title: string; list: ElevenVoiceOption[] }[];
  savedId: string;
  onPick: (v: { id: string; name: string }) => void;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => {
        const v = voices.find((x) => x.id === e.target.value);
        onPick({ id: e.target.value, name: v?.name || "" });
      }}
      className={field}
    >
      {!value && <option value="">Choose a voice…</option>}
      {value && !voices.some((v) => v.id === value) && <option value={value}>{name || value}</option>}
      {groups
        .filter((g) => g.list.length)
        .map((g) => (
          <optgroup key={g.title} label={`${g.title} · ${g.list.length}`}>
            {g.list.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
                {v.labels ? ` · ${v.labels}` : ""}
                {v.id === savedId ? "  ✓ in use" : ""}
              </option>
            ))}
          </optgroup>
        ))}
    </select>
  );
}

/** The Cartesia accounts in the line (Cartesia Keys), on Cartesia's card: the one speaking, then the next ones in turn */
function CartesiaLine({ view }: { view: CartesiaKeysView }) {
  const n = (x: number) => Math.round(x).toLocaleString("en-IN");
  const speaking = view.accounts.find((a) => a.status === "in_use");
  const queued = view.accounts.filter((a) => a.status === "queued");
  const waiting = queued.reduce((sum, a) => sum + a.left, 0);
  const usedUp = view.accounts.filter((a) => a.status === "used_up" || a.status === "refused").length;
  return (
    <div className="mt-[6px] rounded-[7px] border border-[#e2e8f0] bg-white/80 p-[7px]">
      <ol className="space-y-[3px]">
        {speaking && (
          <li className="flex items-center justify-between gap-[6px] text-[8px]">
            <span className="flex min-w-0 items-center gap-[5px]">
              <span className="h-[6px] w-[6px] shrink-0 rounded-full bg-[#22a447]" />
              <span className="truncate font-bold text-[#15633a]" title={speaking.name}>
                {speaking.name}
              </span>
              <span className="shrink-0 rounded-full bg-[#dcfce7] px-[5px] text-[7px] font-bold text-[#15803d]">speaking</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-[#15803d]">{n(speaking.left)} left</span>
          </li>
        )}
        {queued.slice(0, 3).map((a, i) => (
          <li key={a.id} className="flex items-center justify-between gap-[6px] text-[8px]">
            <span className="flex min-w-0 items-center gap-[5px]">
              <span className="h-[6px] w-[6px] shrink-0 rounded-full bg-[#166b40]" />
              <span className="truncate font-semibold text-[#334155]" title={a.name}>
                {a.name}
              </span>
              {i === 0 && <span className="shrink-0 rounded-full bg-[#ebf6ee] px-[5px] text-[7px] font-bold text-[#15633a]">next</span>}
            </span>
            <span className="shrink-0 tabular-nums text-[#475569]">{n(a.left)}</span>
          </li>
        ))}
        {queued.length > 3 && <li className="text-[7.5px] text-[#6c7587]">+ {queued.length - 3} more in the line</li>}
        {!speaking && <li className="text-[8px] font-semibold text-[#b91c1c]">No account with credits: Sarvam speaks</li>}
      </ol>
      <p className="mt-[5px] flex flex-wrap items-center justify-between gap-[4px] border-t border-[#f1f5f9] pt-[5px] text-[7.5px] text-[#6c7587]">
        <span>
          {queued.length ? `${queued.length} in the line · ${n(waiting)} credits waiting` : speaking ? "No account after it — then Sarvam" : ""}
          {usedUp ? ` · ${usedUp} used up` : ""}
        </span>
        <Link href="/chatbot/cartesia-keys" className="font-semibold text-[#166b40] hover:underline">
          Cartesia Keys →
        </Link>
      </p>
    </div>
  );
}

export default function VoiceStudioPage() {
  const [settings, setSettings] = useState<ChatbotSiteSettings | null>(null);
  const [saved, setSaved] = useState<ChatbotVoice | null>(null);
  const [form, setForm] = useState<ChatbotVoice | null>(null);
  // The service whose voice is being set (the one speaking, to start with)
  const [tab, setTab] = useState<ProviderId>("sarvam");
  const [lists, setLists] = useState<{ eleven: ElevenVoiceOption[]; cartesia: ElevenVoiceOption[]; errors: Record<string, string> }>({
    eleven: [],
    cartesia: [],
    errors: {},
  });
  const [keys, setKeys] = useState<ServiceView[]>([]);
  // Cartesia Keys: the accounts lined up for Cartesia (shown on its card: who speaks, whose turn is next)
  const [line, setLine] = useState<CartesiaKeysView | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState<ProviderId | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [testText, setTestText] = useState({ hi: "", en: "" });
  const [playing, setPlaying] = useState<{ which: "hi" | "en" | "both"; state: "loading" | "playing" } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // (the state only in the answers' callbacks: never set right inside the effect)
  const fetchAll = useCallback((fresh: boolean, first = false) => {
    Promise.all([
      chatbotApi.settings(),
      chatbotApi.voices().catch(() => null),
      serviceKeysApi.get(fresh).catch(() => null),
      cartesiaKeysApi.list(fresh).catch(() => null),
    ])
      .then(([s, v, k, c]) => {
        const voice = { ...BUILT_IN, ...s.voice };
        setSettings(s);
        setSaved(voice);
        setForm(voice);
        if (first) setTab(voice.provider);
        setTestText((t) => ({ hi: t.hi || s.samples?.hi || SAMPLE_HI, en: t.en || s.samples?.en || SAMPLE_EN }));
        if (v)
          setLists({
            eleven: v.elevenlabs || [],
            cartesia: v.cartesia || [],
            errors: { elevenlabs: v.error || "", cartesia: v.cartesiaError || "" },
          });
        if (k) setKeys(k.services);
        if (c) setLine(c);
      })
      .catch((e: Error) => setMessage({ tone: "error", text: e.message || "Couldn't load the voices." }))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    fetchAll(false, true);
    return () => audioRef.current?.pause();
  }, [fetchAll]);
  const refresh = () => {
    setLoading(true);
    fetchAll(true);
  };

  const setV = (patch: Partial<ChatbotVoice>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const changed = !!saved && !!form && JSON.stringify({ ...form, provider: "" }) !== JSON.stringify({ ...saved, provider: "" });
  const active = saved?.provider || "sarvam";
  const keyOf = (id: ProviderId) => keys.find((k) => k.id === id);
  const hasKey = (id: ProviderId) => (settings ? Boolean(settings.available[id]) : false) || Boolean(keyOf(id)?.key.masked);

  /* Which service speaks: ElevenLabs or Cartesia, only one; switching it off leaves Sarvam. Saved at once. */
  const switchTo = async (id: ProviderId, on: boolean) => {
    setSwitching(id);
    setMessage(null);
    try {
      const r = await chatbotApi.setVoiceProvider(on ? id : "sarvam");
      const voice = { ...BUILT_IN, ...r.voice };
      setSaved((s) => (s ? { ...s, ...voice } : voice));
      // (the voice picked for a service turned on for the first time; other changes not saved yet stay)
      setForm((f) =>
        f
          ? {
              ...f,
              provider: voice.provider,
              cartesiaVoiceId: f.cartesiaVoiceId || voice.cartesiaVoiceId,
              cartesiaVoiceName: f.cartesiaVoiceName || voice.cartesiaVoiceName,
            }
          : f
      );
      if (on) setTab(id);
      const name = SERVICES.find((s) => s.id === voice.provider)?.name || voice.provider;
      const which = voice.provider === "cartesia" ? voice.cartesiaVoiceName : voice.provider === "elevenlabs" ? voice.elevenVoiceName : "";
      setMessage({ tone: "ok", text: `Organic Mitra speaks with ${name}${which ? ` (${which})` : ""} now.` });
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error && e.message ? e.message : "Couldn't change the voice service." });
    } finally {
      setSwitching(null);
    }
  };

  const save = async () => {
    if (!form) return;
    setSaving(true);
    setMessage(null);
    try {
      const { provider: _provider, ...rest } = form;
      void _provider;
      const r = await chatbotApi.saveVoice(rest);
      const voice = { ...BUILT_IN, ...r.voice };
      setSaved(voice);
      setForm(voice);
      setMessage({ tone: "ok", text: "Voice saved. Calls use it from their next line." });
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error && e.message ? e.message : "Couldn't save the voice." });
    } finally {
      setSaving(false);
    }
  };

  const playBlob = (blob: Blob) =>
    new Promise<void>((resolve, reject) => {
      audioRef.current?.pause();
      const audio = new Audio(URL.createObjectURL(blob));
      audioRef.current = audio;
      audio.onended = () => resolve();
      audio.onpause = () => (audio.ended ? undefined : resolve());
      audio.play().catch(reject);
    });

  // "Hear this voice": the voice being set (the tab's service), even before it is saved or switched on
  const hear = async (which: "hi" | "en" | "both") => {
    if (!form) return;
    if (playing?.state === "playing") {
      audioRef.current?.pause();
      setPlaying(null);
      if (playing.which === which) return;
    }
    setMessage(null);
    const lines = which === "both" ? [testText.hi, testText.en] : [testText[which]];
    try {
      setPlaying({ which, state: "loading" });
      const blobs = await Promise.all(lines.map((text) => chatbotApi.tryVoice({ ...form, provider: tab }, text.trim() || undefined)));
      setPlaying({ which, state: "playing" });
      for (const blob of blobs) {
        await playBlob(blob);
        if (audioRef.current && !audioRef.current.ended) break;
      }
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error && e.message ? e.message : "Couldn't play this voice." });
    } finally {
      setPlaying((p) => (p?.which === which ? null : p));
    }
  };

  const service = SERVICES.find((s) => s.id === tab)!;
  const sample = (list: ElevenVoiceOption[], id: string) => list.find((v) => v.id === id)?.preview;

  return (
    <div className={`${typography.pages} min-h-[calc(100vh-100px)] w-full bg-white text-[#0f172a]`}>
      <div className="w-full px-[16px] pt-[10px]">
        <PageHeader icon={AudioLines} title="Voice Studio" sub="Who speaks for Organic Mitra in voice calls, in which voice and how — hear it before you save">
          <Link href="/chatbot/keys" className={outlineBtn}>
            <KeyRound className="h-[12px] w-[12px]" /> Service Keys &amp; Credits
          </Link>
          <button type="button" onClick={refresh} aria-label="Refresh" className={iconBtn}>
            <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
          </button>
        </PageHeader>

        {message && (
          <p
            className={`mb-[10px] rounded-[6px] border px-[10px] py-[6px] text-[8.5px] font-semibold ${
              message.tone === "ok" ? "border-[#a5d6a7] bg-[#e8f5e9] text-[#23714a]" : "border-[#ef9a9a] bg-[#ffebee] text-[#c62828]"
            }`}
          >
            {message.text}
          </p>
        )}

        {/* Who speaks */}
        <section className={`${panel} mb-[12px]`} style={ringShadow}>
          <PanelHeader icon={Volume2} iconBg="bg-[#7c3aed]" title="Who speaks" sub="Only one speaks; Sarvam stands in whenever it can't" />
          <div className="grid gap-[10px] p-[12px] sm:grid-cols-2 xl:grid-cols-3">
            {SERVICES.map((s) => {
              const k = keyOf(s.id);
              const speaking = active === s.id;
              const ready = hasKey(s.id);
              return (
                <div
                  key={s.id}
                  className={`flex flex-col rounded-[10px] border p-[10px] transition ${
                    tab === s.id ? "border-[#2f8a4c] ring-2 ring-[#2f8a4c]/15" : speaking ? "border-[#86efac]" : "border-[#e2e8f0]"
                  } ${speaking ? "bg-[#f0fdf4]" : "bg-white"}`}
                >
                  <div className="flex items-start gap-[8px]">
                    <span className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[8px] ${s.tint}`}>
                      <s.icon className="h-[15px] w-[15px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-[6px] text-[11px] font-bold text-[#15633a]">
                        {s.name}
                        {speaking && (
                          <span className="inline-flex items-center gap-[3px] rounded-full bg-[#16a34a] px-[6px] py-[1px] text-[7.5px] font-bold text-white">
                            <Check className="h-[9px] w-[9px]" /> Speaking now
                          </span>
                        )}
                      </p>
                      <p className={mutedText}>{s.tagline}</p>
                    </div>
                  </div>
                  <p className={`mt-[6px] text-[8px] font-semibold ${ready ? CREDIT_TONE[k?.credits.state || "unknown"] : "text-[#b91c1c]"}`}>
                    {!ready ? "No key yet — add it in Service Keys & Credits" : k?.credits.short || k?.credits.text || "Key set"}
                  </p>
                  {/* Cartesia: its accounts in the line — the one speaking, whose turn is next, and the credits waiting */}
                  {s.id === "cartesia" && line && line.accounts.length > 0 && <CartesiaLine view={line} />}
                  <div className="mt-[8px] flex-1">
                    {s.id === "sarvam" ? (
                      <p className={mutedText}>{speaking ? "Speaking now: the others are off." : "Speaks when the service switched on fails, and when all are off."}</p>
                    ) : (
                      <Toggle
                        checked={speaking}
                        disabled={!ready || switching !== null}
                        onChange={(on) => void switchTo(s.id, on)}
                        label={switching === s.id ? "Changing…" : speaking ? "On — Organic Mitra speaks with it" : "Off"}
                        sub={speaking ? "Turn off to go back to Sarvam" : "Turning it on switches the others off"}
                      />
                    )}
                  </div>
                  <button type="button" onClick={() => setTab(s.id)} className={`mt-[8px] ${outlineBtn} justify-center`}>
                    {tab === s.id ? "Setting its voice ↓" : "Set its voice"}
                  </button>
                </div>
              );
            })}
          </div>
          <p className={`px-[12px] pb-[10px] ${mutedText}`}>
            Switching ElevenLabs or Cartesia on switches the other one off; switching it off leaves Sarvam. If the one on fails (its
            credits used up, a wrong voice), Sarvam (then OpenAI) says that line, so a call is never silent.
          </p>
        </section>

        {form && settings && (
          <div className="mb-[16px] grid gap-[12px] lg:grid-cols-[1.25fr_1fr]">
            {/* The voice of the service being set */}
            <section className={panel} style={ringShadow}>
              <PanelHeader icon={service.icon} iconBg="bg-[#15633a]" title={`${service.name} voice`} sub={active === tab ? "Speaking now" : "Not speaking now — switch it on above to use it"} />
              <div className="space-y-[14px] p-[14px]">
                {tab === "elevenlabs" && (
                  <>
                    <div>
                      <label htmlFor="eleven-voice" className={label}>
                        ElevenLabs voice
                      </label>
                      <VoicePicker
                        id="eleven-voice"
                        value={form.elevenVoiceId}
                        name={form.elevenVoiceName}
                        voices={lists.eleven}
                        savedId={saved?.elevenVoiceId || ""}
                        groups={[
                          { title: "Your voices (added in ElevenLabs)", list: lists.eleven.filter((v) => v.category !== "premade") },
                          { title: "ElevenLabs default voices", list: lists.eleven.filter((v) => v.category === "premade") },
                        ]}
                        onPick={(v) => setV({ elevenVoiceId: v.id, elevenVoiceName: v.name })}
                      />
                      {lists.errors.elevenlabs && <p className={`mt-[4px] ${mutedText}`}>{lists.errors.elevenlabs}</p>}
                      {sample(lists.eleven, form.elevenVoiceId) && (
                        <audio src={sample(lists.eleven, form.elevenVoiceId)} controls preload="none" className="mt-[6px] h-[30px] w-full" aria-label="ElevenLabs' sample of this voice" />
                      )}
                    </div>
                    <div className="grid gap-[10px] sm:grid-cols-2">
                      <div>
                        <label htmlFor="eleven-id" className={label}>
                          Or paste a voice ID
                        </label>
                        <input id="eleven-id" value={form.elevenVoiceId} onChange={(e) => setV({ elevenVoiceId: e.target.value.trim() })} className={field} />
                      </div>
                      <div>
                        <label htmlFor="eleven-name" className={label}>
                          Voice name
                        </label>
                        <input id="eleven-name" value={form.elevenVoiceName} maxLength={80} onChange={(e) => setV({ elevenVoiceName: e.target.value })} placeholder="e.g. Tripti" className={field} />
                      </div>
                    </div>
                    <Slider id="eleven-speed" text="Speaking speed" value={form.elevenSpeed} min={0.7} max={1.2} step={0.05} onChange={(n) => setV({ elevenSpeed: n })} hint="1.00 = normal · lower is slower and calmer" />
                    <Slider id="eleven-stability" text="Stability" value={form.elevenStability} min={0} max={1} step={0.05} onChange={(n) => setV({ elevenStability: n })} hint="Higher = steadier and calmer · lower = more expressive" />
                    <Slider id="eleven-similarity" text="Similarity" value={form.elevenSimilarity} min={0} max={1} step={0.05} onChange={(n) => setV({ elevenSimilarity: n })} hint="How closely it keeps to the original voice" />
                    <p className={mutedText}>Flow: each part of a reply is made knowing the line said just before it, so a reply sounds like one take.</p>
                  </>
                )}

                {tab === "cartesia" && (
                  <>
                    <div>
                      <label htmlFor="cartesia-voice" className={label}>
                        Cartesia voice
                      </label>
                      <VoicePicker
                        id="cartesia-voice"
                        value={form.cartesiaVoiceId}
                        name={form.cartesiaVoiceName}
                        voices={lists.cartesia}
                        savedId={saved?.cartesiaVoiceId || ""}
                        groups={[
                          { title: "Your voices (made in Cartesia)", list: lists.cartesia.filter((v) => v.category === "yours") },
                          { title: "Hindi voices — women", list: lists.cartesia.filter((v) => v.category === "female") },
                          { title: "Hindi voices — men and others", list: lists.cartesia.filter((v) => v.category !== "yours" && v.category !== "female") },
                        ]}
                        onPick={(v) => setV({ cartesiaVoiceId: v.id, cartesiaVoiceName: v.name })}
                      />
                      {lists.errors.cartesia && <p className={`mt-[4px] ${mutedText}`}>{lists.errors.cartesia}</p>}
                      {sample(lists.cartesia, form.cartesiaVoiceId) && (
                        <audio src={sample(lists.cartesia, form.cartesiaVoiceId)} controls preload="none" className="mt-[6px] h-[30px] w-full" aria-label="Cartesia's sample of this voice" />
                      )}
                    </div>
                    <div className="grid gap-[10px] sm:grid-cols-2">
                      <div>
                        <label htmlFor="cartesia-id" className={label}>
                          Or paste a voice ID
                        </label>
                        <input
                          id="cartesia-id"
                          value={form.cartesiaVoiceId}
                          onChange={(e) => setV({ cartesiaVoiceId: e.target.value.trim() })}
                          placeholder="From play.cartesia.ai (the voice's id)"
                          className={field}
                        />
                      </div>
                      <div>
                        <label htmlFor="cartesia-name" className={label}>
                          Voice name
                        </label>
                        <input id="cartesia-name" value={form.cartesiaVoiceName} maxLength={80} onChange={(e) => setV({ cartesiaVoiceName: e.target.value })} placeholder="e.g. Sindhu" className={field} />
                      </div>
                    </div>
                    <Slider id="cartesia-speed" text="Speaking speed" value={form.cartesiaSpeed} min={0.6} max={1.5} step={0.05} onChange={(n) => setV({ cartesiaSpeed: n })} hint="1.00 = normal · lower is slower and calmer" />
                    <Slider id="cartesia-volume" text="Volume" value={form.cartesiaVolume} min={0.5} max={2} step={0.05} onChange={(n) => setV({ cartesiaVolume: n })} hint="1.00 = as the voice is" />
                    <div>
                      <label htmlFor="cartesia-emotion" className={label}>
                        Emotion
                      </label>
                      <select id="cartesia-emotion" value={form.cartesiaEmotion} onChange={(e) => setV({ cartesiaEmotion: e.target.value })} className={field}>
                        {CARTESIA_EMOTIONS.map((e) => (
                          <option key={e.value} value={e.value}>
                            {e.label}
                          </option>
                        ))}
                      </select>
                      <p className={`mt-[4px] ${mutedText}`}>In a sad moment she speaks a little slower and calm by herself, whatever is set here.</p>
                    </div>
                    <p className={mutedText}>
                      Flow: a reply&apos;s first sentence starts at once and the rest follows in one take. Cartesia&apos;s free plan isn&apos;t for commercial use
                      (its Pro plan is), and takes two lines at a time — the rest wait their turn.
                    </p>
                  </>
                )}

                {tab === "sarvam" && (
                  <>
                    <div>
                      <label htmlFor="sarvam-speaker" className={label}>
                        Sarvam speaker
                      </label>
                      <SarvamSpeakerPicker
                        id="sarvam-speaker"
                        value={form.sarvamSpeaker}
                        speakers={settings.sarvamSpeakers}
                        onChange={(sp) => setV({ sarvamSpeaker: sp })}
                        selectClass={field}
                        inputClass={field}
                      />
                      <p className={`mt-[4px] ${mutedText}`}>
                        Sarvam&apos;s name: <span className="font-mono font-semibold text-[#334155]">{form.sarvamSpeaker || "—"}</span> · pick from the list, or
                        &quot;Another Sarvam speaker&quot; to type one. Shubh is a male voice.
                      </p>
                    </div>
                    <Slider id="sarvam-pace" text="Speaking pace" value={form.sarvamPace} min={0.5} max={2} step={0.05} onChange={(n) => setV({ sarvamPace: n })} hint="1.00 = normal" />
                    {/* (as in Sarvam's playground: loudness and pitch, 28 Nov 2026) */}
                    <Slider id="sarvam-loudness" text="Loudness" value={form.sarvamLoudness} min={0.5} max={2} step={0.05} onChange={(n) => setV({ sarvamLoudness: n })} hint="1.00 = the voice's own" />
                    <Slider id="sarvam-pitch" text="Pitch" value={form.sarvamPitch} min={-1} max={1} step={0.05} onChange={(n) => setV({ sarvamPitch: n })} hint="0.00 = the voice's own · lower is deeper, higher is lighter" />
                    <p className={mutedText}>In a sad moment (a loss, an accident) she speaks a little slower by herself.</p>
                    <p className={mutedText}>
                      Sarvam is the backup: it says a line whenever the service switched on can&apos;t. Its sample rate stays 24k, the one calls are
                      made for.
                    </p>
                  </>
                )}

                <div className="flex flex-wrap items-center gap-[8px] border-t border-[#f0f0ec] pt-[12px]">
                  <button type="button" onClick={() => void save()} disabled={!changed || saving} className={primaryBtn}>
                    <Save className="h-[12px] w-[12px]" /> {saving ? "Saving…" : "Save voice settings"}
                  </button>
                  {changed && (
                    <button type="button" onClick={() => saved && setForm(saved)} disabled={saving} className={outlineBtn}>
                      Undo changes
                    </button>
                  )}
                  <span className={mutedText}>{changed ? "Not saved yet — hear it first if you like." : "All saved."}</span>
                </div>
              </div>
            </section>

            {/* Hear it */}
            <section className={panel} style={ringShadow}>
              <PanelHeader icon={Play} iconBg="bg-[#15633a]" title="Hear this voice" sub={`${service.name}, as set on the left — even before you save it`} />
              <div className="space-y-[10px] p-[14px]">
                <button type="button" onClick={() => void hear("both")} disabled={playing?.state === "loading"} className={`${outlineBtn} w-full justify-center`}>
                  {playing?.which === "both" && playing.state === "playing" ? <Square className="h-[12px] w-[12px]" /> : <Play className="h-[12px] w-[12px]" />}
                  {playing?.which === "both" ? (playing.state === "loading" ? "Making…" : "Stop") : "Play Hindi + English"}
                </button>
                {(
                  [
                    { key: "hi", title: "Hindi" },
                    { key: "en", title: "English" },
                  ] as const
                ).map(({ key, title }) => (
                  <div key={key}>
                    <label htmlFor={`test-${key}`} className={`${mutedText} mb-[3px] block font-bold`}>
                      {title}
                    </label>
                    <div className="flex items-start gap-[6px]">
                      <textarea
                        id={`test-${key}`}
                        rows={3}
                        value={testText[key]}
                        maxLength={300}
                        onChange={(e) => setTestText((t) => ({ ...t, [key]: e.target.value }))}
                        className={`${field} h-auto resize-none py-[6px] leading-[1.45]`}
                      />
                      <button type="button" onClick={() => void hear(key)} disabled={playing?.state === "loading"} className={`${outlineBtn} h-[34px]`}>
                        {playing?.which === key && playing.state === "playing" ? <Square className="h-[12px] w-[12px]" /> : <Play className="h-[12px] w-[12px]" />}
                        {playing?.which === key ? (playing.state === "loading" ? "Making…" : "Stop") : "Play"}
                      </button>
                    </div>
                  </div>
                ))}
                <p className={mutedText}>
                  The chatbot&apos;s call greeting (AI Training). Each play uses that service&apos;s credits.{" "}
                  <button
                    type="button"
                    onClick={() => setTestText({ hi: settings.samples?.hi || SAMPLE_HI, en: settings.samples?.en || SAMPLE_EN })}
                    className="font-bold text-[#166b40] hover:underline"
                  >
                    Reset text
                  </button>
                </p>
                <p className={`rounded-[6px] bg-[#f8fafc] px-[8px] py-[6px] ${rowText}`}>
                  Speaking now: {SERVICES.find((s) => s.id === active)?.name}
                  {active === "elevenlabs" && saved?.elevenVoiceName ? ` · ${saved.elevenVoiceName}` : ""}
                  {active === "cartesia" && saved?.cartesiaVoiceName ? ` · ${saved.cartesiaVoiceName}` : ""}
                </p>
              </div>
            </section>
          </div>
        )}
        {!form && <p className={`py-[24px] text-center ${mutedText}`}>{loading ? "Loading the voices…" : "Couldn't load the voices."}</p>}
      </div>
    </div>
  );
}
