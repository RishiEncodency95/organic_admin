"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Bot,
  BrainCircuit,
  Cpu,
  Hash,
  Loader2,
  MessageCircle,
  MessageSquareQuote,
  PhoneCall,
  PhoneForwarded,
  Play,
  Save,
  ScrollText,
  Square,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { BADGE, PageHeader, PanelHeader, badge, mutedText, outlineBtn, panel as panelCls, primaryBtn, ringShadow, rowText } from "@/components/chatbot/chatbotTheme";
import AgentCanvas, { type AgentPanel } from "@/components/calling/AgentCanvas";
import AgentTestChat from "@/components/calling/AgentTestChat";
import { SarvamSpeakerPicker } from "@/components/chatbot/SarvamSpeakerPicker";
import { AGENT_DIRECTIONS, CallNowModal, FormField, Notice, Toggle, confirmAction, errorText, inputCls, phone, selectCls, textareaCls, toast, voiceLabel } from "@/components/calling/callingUi";
import {
  callingApi,
  type AgentDirection,
  type AgentVoiceProvider,
  type CallingSettingsView,
  type KnowledgeDoc,
  type TelephonyList,
  type VoiceAgentInput,
  type VoiceAgentView,
} from "@/lib/callingApi";
import { chatbotApi, type ChatbotSiteSettings, type ChatbotVoice, type ElevenVoiceOption } from "@/lib/chatbotApi";

/*
 * One voice agent (or a new one), as a workflow like AI Training: the canvas shows the call from greeting to goodbye,
 * a click on a node opens its settings — the agent, greetings, instructions, knowledge, voice, numbers, transfers,
 * models. Test Chat (typed, beside the canvas) and Phone Call (the agent calls your phone) try it out.
 */

const EMPTY: VoiceAgentInput = {
  name: "",
  description: "",
  direction: "both",
  greeting: "",
  greetingAgain: "",
  outboundGreeting: "",
  instructions: "",
  useAiTraining: true,
  documentIds: [],
  voice: { provider: "chatbot", voiceId: "", voiceName: "", speed: null },
  active: true,
  isDefault: false,
};

const TEMPLATES: { label: string; agent: Partial<VoiceAgentInput> }[] = [
  {
    label: "Helpline (incoming calls)",
    agent: {
      name: "Organic Mitra — Helpline",
      description: "Answers calls to the Bharat Organic Expo helpline",
      direction: "inbound",
      greeting: "नमो गंगे नमस्कार। मैं ऑर्गेनिक मित्र हूँ, भारत ऑर्गेनिक एक्सपो की सहायक। आपको किस नाम से बुलाऊँ?",
      greetingAgain: "नमो गंगे नमस्कार {name} जी, मैं ऑर्गेनिक मित्र, भारत ऑर्गेनिक एक्सपो से। बताइए, आज मैं आपकी क्या सहायता कर सकती हूँ?",
      instructions:
        "You answer the Bharat Organic Expo helpline. Find out who they are for the expo (visitor, exhibitor, buyer, sponsor) and what they need (dates and venue, free visitor registration, a stall and its rate, a buyer pass, MSME support), answer from the knowledge, and when they want to go ahead or talk to the team, connect them or take a call back request.",
    },
  },
  {
    label: "Website form follow-up (outgoing calls)",
    agent: {
      name: "Organic Mitra — Form follow-up",
      description: "Calls people who filled a form on the website",
      direction: "outbound",
      outboundGreeting: "नमो गंगे नमस्कार {name} जी, मैं ऑर्गेनिक मित्र, भारत ऑर्गेनिक एक्सपो से बात कर रही हूँ। {purpose} क्या अभी दो मिनट बात हो सकती है?",
      instructions:
        "You call people who filled a form on the Bharat Organic Expo website. First ask if it is a good time; if not, ask when to call back and end politely. If yes, say in one line what they asked about, answer their questions from the knowledge, and offer a call back from the team to book a stall or go ahead. Never push.",
    },
  },
  {
    label: "Exhibitor outreach (outgoing calls)",
    agent: {
      name: "Organic Mitra — Exhibitor outreach",
      description: "Invites organic brands, farmers' groups and startups to exhibit",
      direction: "outbound",
      outboundGreeting: "नमो गंगे नमस्कार {name} जी, मैं ऑर्गेनिक मित्र, भारत ऑर्गेनिक एक्सपो से। 19 से 21 फ़रवरी 2027 को भारत मंडपम, नई दिल्ली में होने वाले एक्सपो के बारे में एक छोटी जानकारी देनी थी — क्या अभी दो मिनट बात हो सकती है?",
      instructions:
        "You call organic brands, farmer producer groups and startups to invite them to exhibit at Bharat Organic Expo 2027. Explain briefly who visits and why exhibit (from the knowledge), the stall options and MSME support, answer questions, and if they are interested take a call back request so the sales team can share rates and book. Never push.",
    },
  },
];

const PANELS: { key: AgentPanel; label: string; icon: typeof Bot }[] = [
  { key: "agent", label: "Agent", icon: Bot },
  { key: "greeting", label: "Greeting", icon: MessageSquareQuote },
  { key: "instructions", label: "Instructions", icon: ScrollText },
  { key: "knowledge", label: "Knowledge", icon: BookOpen },
  { key: "voice", label: "Voice", icon: Volume2 },
  { key: "numbers", label: "Numbers", icon: Hash },
  { key: "handling", label: "Transfer & call back", icon: PhoneForwarded },
  { key: "model", label: "Models", icon: Cpu },
];

const ELEVEN_SPEEDS = [0.7, 0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2];
const SARVAM_PACES = [0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.5];

const fromAgent = (a: VoiceAgentView): VoiceAgentInput => ({
  name: a.name,
  description: a.description || "",
  direction: a.direction,
  greeting: a.greeting || "",
  greetingAgain: a.greetingAgain || "",
  outboundGreeting: a.outboundGreeting || "",
  instructions: a.instructions || "",
  useAiTraining: a.useAiTraining !== false,
  documentIds: (a.documentIds || []).map(String),
  voice: { provider: a.voice?.provider || "chatbot", voiceId: a.voice?.voiceId || "", voiceName: a.voice?.voiceName || "", speed: a.voice?.speed ?? null },
  active: a.active !== false,
  isDefault: Boolean(a.isDefault),
});

const kb = (bytes: number) => (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export default function VoiceAgentPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const isNew = id === "new";

  const [loaded, setLoaded] = useState<{ id: string; agent?: VoiceAgentView; error?: string } | null>(null);
  const [form, setForm] = useState<VoiceAgentInput>(EMPTY);
  const [savedForm, setSavedForm] = useState<VoiceAgentInput>(EMPTY);
  const [formFor, setFormFor] = useState("");
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [settings, setSettings] = useState<ChatbotSiteSettings | null>(null);
  const [calling, setCalling] = useState<CallingSettingsView | null>(null);
  const [eleven, setEleven] = useState<{ voices: ElevenVoiceOption[]; error: string } | null>(null);
  const [telephony, setTelephony] = useState<TelephonyList | null>(null);
  const [panel, setPanel] = useState<AgentPanel>("agent");
  const [testOpen, setTestOpen] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [playing, setPlaying] = useState<"loading" | "playing" | null>(null);
  const [docsKey, setDocsKey] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const agent = loaded?.id === id ? loaded.agent : undefined;
  const loadError = loaded?.id === id ? loaded.error || "" : "";

  // The saved agent (or an empty one) fills the form once it is here
  if (formFor !== id && (isNew || agent)) {
    const next = agent ? fromAgent(agent) : EMPTY;
    setFormFor(id);
    setForm(next);
    setSavedForm(next);
  }

  useEffect(() => {
    if (isNew) return;
    let cancelled = false;
    callingApi.agents
      .get(id)
      .then((r) => !cancelled && setLoaded({ id, agent: r.agent }))
      .catch((e) => !cancelled && setLoaded({ id, error: errorText(e, "Couldn't load this agent.") }));
    return () => {
      cancelled = true;
    };
  }, [id, isNew]);

  useEffect(() => {
    let cancelled = false;
    chatbotApi
      .settings()
      .then((s) => !cancelled && setSettings(s))
      .catch(() => undefined);
    chatbotApi
      .voices()
      .then((v) => !cancelled && setEleven({ voices: v.elevenlabs || [], error: v.error || "" }))
      .catch((e) => !cancelled && setEleven({ voices: [], error: errorText(e, "Couldn't load the ElevenLabs voices") }));
    callingApi.telephony
      .list()
      .then((t) => !cancelled && setTelephony(t))
      .catch(() => undefined);
    callingApi
      .settings()
      .then((r) => !cancelled && setCalling(r.settings))
      .catch(() => undefined);
    return () => {
      cancelled = true;
      audio.current?.pause();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    callingApi.knowledge
      .list()
      .then((r) => !cancelled && setDocs(r.documents))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [docsKey]);

  // A file still being read: the list checks again until it is ready
  const processing = docs.some((d) => d.status === "processing");
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => setDocsKey((k) => k + 1), 4000);
    return () => clearInterval(timer);
  }, [processing]);

  const set = <K extends keyof VoiceAgentInput>(key: K, value: VoiceAgentInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setVoice = (v: Partial<VoiceAgentInput["voice"]>) => setForm((f) => ({ ...f, voice: { ...f.voice, ...v } }));
  const dirty = JSON.stringify(form) !== JSON.stringify(savedForm);

  const open = (next: AgentPanel) => {
    setPanel(next);
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const applyTemplate = async (index: number) => {
    const t = TEMPLATES[index];
    if (!t) return;
    if (
      (form.instructions || form.greeting || form.outboundGreeting) &&
      !(await confirmAction({ title: "Use this template?", text: "It replaces the name, greetings and instructions written here.", confirm: "Use template" }))
    )
      return;
    setForm((f) => ({ ...f, greeting: "", greetingAgain: "", outboundGreeting: "", ...t.agent }));
  };

  const save = async () => {
    setSaving(true);
    try {
      const body = { ...form, name: form.name.trim() };
      if (isNew) {
        const { agent: created } = await callingApi.agents.create(body);
        toast("success", "Agent created");
        setLoaded({ id: created._id, agent: created });
        router.replace(`/calling/agents/${created._id}`);
      } else {
        const { agent: saved } = await callingApi.agents.update(id, body);
        const next = fromAgent(saved);
        setLoaded({ id, agent: saved });
        setForm(next);
        setSavedForm(next);
        toast("success", "Agent saved — the next call uses it");
      }
    } catch (e) {
      toast("error", errorText(e, "The agent couldn't be saved"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!(await confirmAction({ title: `Delete ${form.name || "this agent"}?`, text: "Numbers answered by it go to the default agent. Its calls stay in the logs.", confirm: "Delete", danger: true }))) return;
    try {
      await callingApi.agents.remove(id);
      toast("success", "Agent deleted");
      router.push("/calling/agents");
    } catch (e) {
      toast("error", errorText(e, "Couldn't delete it"));
    }
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const { document } = await callingApi.knowledge.upload(file);
      setForm((f) => ({ ...f, documentIds: [...f.documentIds, document._id] }));
      setDocsKey((k) => k + 1);
      toast("success", `${document.title} uploaded — save the agent to keep it`);
    } catch (e) {
      toast("error", errorText(e, "The file couldn't be uploaded"));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  /** The voice this agent speaks with, as Chatbot Settings' "hear this voice" takes it */
  const previewVoice = (): ChatbotVoice | null => {
    const base = settings?.voice;
    if (!base) return null;
    const v = form.voice;
    if (v.provider === "elevenlabs" && v.voiceId) return { ...base, provider: "elevenlabs", elevenVoiceId: v.voiceId, elevenVoiceName: v.voiceName, ...(v.speed ? { elevenSpeed: v.speed } : {}) };
    if (v.provider === "sarvam" && v.voiceId) return { ...base, provider: "sarvam", sarvamSpeaker: v.voiceId, ...(v.speed ? { sarvamPace: v.speed } : {}) };
    return base;
  };

  /** Says a line in the agent's voice (again: stops it) */
  const speak = async (line: string) => {
    if (playing) {
      audio.current?.pause();
      setPlaying(null);
      return;
    }
    const voice = previewVoice();
    const text = line.replace(/\{name\}/g, "राहुल").replace(/\{purpose\}/g, "").replace(/\[[^\]]*\]/g, "").trim();
    if (!voice || !text) return;
    setPlaying("loading");
    try {
      const blob = await chatbotApi.tryVoice(voice, text);
      const url = URL.createObjectURL(blob);
      const player = new Audio(url);
      audio.current = player;
      player.onended = () => {
        URL.revokeObjectURL(url);
        setPlaying(null);
      };
      await player.play();
      setPlaying("playing");
    } catch (e) {
      setPlaying(null);
      toast("error", errorText(e, "Couldn't play this voice"));
    }
  };

  const numbers = (telephony?.configs || []).flatMap((c) => c.numbers);
  const answering = numbers.filter((n) => n.inboundAgentId === id || (!n.inboundAgentId && agent?.isDefault));
  const handlesIn = form.direction !== "outbound";
  const handlesOut = form.direction !== "inbound";
  const sarvamOk = settings?.available?.sarvam !== false;
  const elevenOk = settings?.available?.elevenlabs !== false;
  const mainGreeting = (form.direction === "outbound" ? form.outboundGreeting : form.greeting) || form.greeting || form.outboundGreeting;

  if (!isNew && loadError)
    return (
      <div className="px-[16px] pt-[10px]">
        <Notice tone="red">{loadError}</Notice>
        <Link href="/calling/agents" className={`${outlineBtn} mt-[10px] w-fit`}>
          <ArrowLeft className="h-[12px] w-[12px]" /> All agents
        </Link>
      </div>
    );

  if (formFor !== id)
    return (
      <div className={`flex items-center gap-2 px-[16px] py-8 ${rowText}`}>
        <Loader2 className="h-4 w-4 animate-spin" /> Loading the agent…
      </div>
    );

  const chosenDocs = docs.filter((d) => form.documentIds.includes(d._id)).length;

  return (
    <div className={`flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a] transition-[padding] ${testOpen ? "lg:pr-[416px]" : ""}`}>
      <PageHeader
        icon={Bot}
        title={isNew ? "Create agent" : form.name || "Agent"}
        sub={isNew ? "Organic Mitra with her own greeting, instructions, knowledge and voice for these calls · click a node to change it" : `${AGENT_DIRECTIONS[form.direction]}${agent?.isDefault ? " · default agent" : ""} · click a node to change it`}
      >
        <Link href="/calling/agents" className={outlineBtn}>
          <ArrowLeft className="h-[12px] w-[12px]" /> All agents
        </Link>
        {!isNew && (
          <button type="button" onClick={remove} className={outlineBtn}>
            <Trash2 className="h-[12px] w-[12px]" /> Delete
          </button>
        )}
        <span className={`${badge} ${dirty ? BADGE.amber : isNew ? BADGE.grey : BADGE.green}`}>{dirty ? "Unsaved changes" : isNew ? "Not saved yet" : "Saved"}</span>
        <button
          type="button"
          onClick={() => setTestOpen(true)}
          className="flex h-[30px] items-center gap-[6px] rounded-full bg-[#2f8a4c] px-[13px] text-[9.5px] font-bold text-white shadow-[0_4px_10px_rgba(47,138,76,0.35)] transition hover:bg-[#15633a]"
        >
          <MessageCircle className="h-[13px] w-[13px]" /> Test Chat
        </button>
        {!isNew && (
          <button type="button" onClick={() => setPhoneOpen(true)} disabled={dirty || !form.active} className={outlineBtn} title={dirty ? "Save first" : !form.active ? "Switch the agent on first" : "The agent calls your phone"}>
            <PhoneCall className="h-[12px] w-[12px]" /> Phone Call
          </button>
        )}
        <button type="button" onClick={save} disabled={saving || !form.name.trim() || (!dirty && !isNew)} className={primaryBtn}>
          {saving ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Save className="h-[12px] w-[12px]" />} {isNew ? "Create agent" : "Save"}
        </button>
      </PageHeader>

      <AgentCanvas
        info={{
          name: form.name,
          direction: form.direction,
          greeting: mainGreeting,
          voice: voiceLabel(form),
          model: "",
          instructions: form.instructions.split("\n").filter((l) => l.trim()).length,
          files: chosenDocs,
          aiTraining: form.useAiTraining,
          numbers: answering.length,
          transfer: Boolean(calling?.transferNumber),
          active: form.active,
        }}
        panel={panel}
        busy={thinking}
        onOpen={open}
        onTest={() => setTestOpen(true)}
        onPhone={!isNew && !dirty && form.active ? () => setPhoneOpen(true) : undefined}
      />

      <div ref={panelRef} className="mt-[14px] scroll-mt-[90px] pb-[18px]">
        <div className="mb-[10px] flex flex-wrap gap-[6px]">
          {PANELS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setPanel(key)}
              className={`flex h-[32px] items-center gap-[6px] rounded-full border px-[13px] text-[10px] font-semibold transition ${
                panel === key ? "border-[#15633a] bg-[#15633a] text-white" : "border-[#e2e8f0] bg-white text-[#475569] hover:border-[#166b40]/40"
              }`}
            >
              <Icon className="h-[13px] w-[13px]" /> {label}
              {key === "knowledge" && (chosenDocs > 0 || form.useAiTraining) && (
                <span className={`grid h-[16px] min-w-[16px] place-items-center rounded-full px-[4px] text-[8px] font-bold ${panel === key ? "bg-white text-[#15633a]" : "bg-[#2f8a4c] text-white"}`}>
                  {chosenDocs + (form.useAiTraining ? 1 : 0)}
                </span>
              )}
            </button>
          ))}
        </div>

        {panel === "agent" && (
          <section className={panelCls} style={ringShadow}>
            <PanelHeader icon={Bot} title="Agent">
              <select onChange={(e) => void applyTemplate(Number(e.target.value))} value="" className={selectCls} aria-label="Start from a template">
                <option value="" disabled>
                  Start from a template…
                </option>
                {TEMPLATES.map((t, i) => (
                  <option key={t.label} value={i}>
                    {t.label}
                  </option>
                ))}
              </select>
            </PanelHeader>
            <div className="grid gap-[10px] p-[12px] md:grid-cols-2">
              <FormField label="Name" required>
                <input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Organic Mitra — Helpline" className={inputCls} />
              </FormField>
              <FormField label="Description" hint="For the team; the caller never hears it">
                <input value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Answers calls to the helpline" className={inputCls} />
              </FormField>
              <div className="md:col-span-2">
                <p className={`${rowText} mb-[4px]`}>Calls it handles</p>
                <div className="flex w-fit flex-wrap items-center gap-[2px] rounded-[6px] border border-[#e2e8e4] bg-[#fafafa] p-[3px]" style={ringShadow}>
                  {(Object.keys(AGENT_DIRECTIONS) as AgentDirection[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => set("direction", d)}
                      className={`whitespace-nowrap rounded-[5px] px-[10px] py-[5px] text-[8.5px] font-semibold transition ${
                        form.direction === d ? "bg-[#15633a] text-white shadow-[0_3px_8px_rgba(21,99,58,0.25)]" : "text-[#334155] hover:bg-white"
                      }`}
                    >
                      {AGENT_DIRECTIONS[d]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-[8px] rounded-[7px] border border-[#e2e8e4] bg-[#fafafa] p-[10px] md:col-span-2 md:grid-cols-2">
                <Toggle checked={form.active} onChange={(v) => set("active", v)} label="Active" sub="Off: its numbers are answered by the default agent." />
                <Toggle
                  checked={form.isDefault}
                  onChange={(v) => set("isDefault", v)}
                  disabled={Boolean(agent?.isDefault)}
                  label="Default agent"
                  sub="Answers numbers without their own agent, and makes outgoing calls with no agent chosen."
                />
              </div>
            </div>
          </section>
        )}

        {panel === "greeting" && (
          <section className={panelCls} style={ringShadow}>
            <PanelHeader icon={MessageSquareQuote} iconBg="bg-[#2f8a4c]" title="Greeting" sub="Her first line" />
            <div className="space-y-[10px] p-[12px]">
              {handlesIn && (
                <>
                  <FormField label="When someone calls" hint="Empty: Organic Mitra's own call greeting (AI Training → Greeting). Ask for their name here: she needs it first.">
                    <div className="flex items-start gap-[6px]">
                      <textarea value={form.greeting} onChange={(e) => set("greeting", e.target.value)} rows={2} placeholder="नमो गंगे नमस्कार, मैं ऑर्गेनिक मित्र, आपकी ऑर्गेनिक मित्र…" className={textareaCls} />
                      <button type="button" onClick={() => void speak(form.greeting)} disabled={!form.greeting} className={outlineBtn} title="Hear it">
                        <Volume2 className="h-[12px] w-[12px]" />
                      </button>
                    </div>
                  </FormField>
                  <FormField label="When a caller she knows calls again" hint="{name} = their name. Empty: the line above.">
                    <div className="flex items-start gap-[6px]">
                      <textarea value={form.greetingAgain} onChange={(e) => set("greetingAgain", e.target.value)} rows={2} placeholder="नमो गंगे नमस्कार {name} जी, …" className={textareaCls} />
                      <button type="button" onClick={() => void speak(form.greetingAgain)} disabled={!form.greetingAgain} className={outlineBtn} title="Hear it">
                        <Volume2 className="h-[12px] w-[12px]" />
                      </button>
                    </div>
                  </FormField>
                </>
              )}
              {handlesOut && (
                <FormField
                  label="When she calls someone"
                  hint="{name} = the person's name when known (a bulk list's name column, a form's name). {purpose} = why she is calling (the call's reason, e.g. the website form). Empty: her greeting with the reason."
                >
                  <div className="flex items-start gap-[6px]">
                    <textarea
                      value={form.outboundGreeting}
                      onChange={(e) => set("outboundGreeting", e.target.value)}
                      rows={2}
                      placeholder="नमो गंगे नमस्कार {name} जी, मैं ऑर्गेनिक मित्र, भारत ऑर्गेनिक एक्सपो से बात कर रही हूँ। {purpose} क्या अभी दो मिनट बात हो सकती है?"
                      className={textareaCls}
                    />
                    <button type="button" onClick={() => void speak(form.outboundGreeting)} disabled={!form.outboundGreeting} className={outlineBtn} title="Hear it">
                      <Volume2 className="h-[12px] w-[12px]" />
                    </button>
                  </div>
                </FormField>
              )}
              <p className={mutedText}>Write greetings in Devanagari Hindi: the voice reads it with a natural accent. The ending line comes from AI Training → Ending message.</p>
            </div>
          </section>
        )}

        {panel === "instructions" && (
          <section className={panelCls} style={ringShadow}>
            <PanelHeader icon={ScrollText} title="Instructions" sub="What this agent does on its calls" />
            <div className="space-y-[8px] p-[12px]">
              <textarea
                value={form.instructions}
                onChange={(e) => set("instructions", e.target.value)}
                rows={14}
                placeholder="e.g. You call people who made an enquiry on the website. First ask if it is a good time to talk… Answer from the knowledge, offer a call back from the team for bookings, never push."
                className={textareaCls}
              />
              <p className={mutedText}>
                Added to Organic Mitra&apos;s own rules (persona, Hindi style, prices, grief tone, call back requests, transfer, ending the call) — write only what is special about these calls. Plain
                words work best; English or Hindi. Try it in Test Chat — it uses what is written here before you save.
              </p>
            </div>
          </section>
        )}

        {panel === "knowledge" && (
          <section className={panelCls} style={ringShadow}>
            <PanelHeader icon={BookOpen} iconBg="bg-[#23714a]" title="Knowledge" sub="What the agent can look up during a call">
              <div className="flex items-center gap-[6px]">
                <input ref={fileInput} type="file" accept=".pdf,.docx,.txt,.md" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
                <button type="button" onClick={() => fileInput.current?.click()} disabled={uploading} className={outlineBtn}>
                  {uploading ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Upload className="h-[12px] w-[12px]" />} Upload a file
                </button>
              </div>
            </PanelHeader>
            <div className="space-y-[10px] p-[12px]">
              <Toggle
                checked={form.useAiTraining}
                onChange={(v) => set("useAiTraining", v)}
                label={
                  <span className="inline-flex items-center gap-[5px]">
                    <BrainCircuit className="h-[12px] w-[12px] text-[#166b40]" /> Use AI Training (the chatbot&apos;s knowledge)
                  </span>
                }
                sub="Packages, prices, services and everything taught in AI Training — as on the website chat."
              />
              <div>
                <p className={`${rowText} mb-[4px]`}>Knowledge files for this agent</p>
                {docs.length === 0 && (
                  <p className={mutedText}>
                    No files yet. Upload a PDF, Word (.docx), .txt or .md — e.g. a price list or a call script — or add them in{" "}
                    <Link href="/calling/knowledge" className="font-bold text-[#166b40] hover:underline">
                      Knowledge Base
                    </Link>
                    .
                  </p>
                )}
                <div className="divide-y divide-[#f0f0ec] rounded-[7px] border border-[#e2e8e4]">
                  {docs.map((d) => {
                    const checked = form.documentIds.includes(d._id);
                    return (
                      <label key={d._id} className="flex cursor-pointer items-center gap-[8px] px-[10px] py-[7px] hover:bg-slate-50/80">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => set("documentIds", checked ? form.documentIds.filter((x) => x !== d._id) : [...form.documentIds, d._id])}
                          className="h-[13px] w-[13px] accent-[#15633a]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate ${rowText}`}>{d.title}</span>
                          <span className={`block truncate ${mutedText}`}>
                            {d.fileName} · {kb(d.size)}
                          </span>
                        </span>
                        <span className={`${badge} ${d.status === "ready" ? BADGE.green : d.status === "failed" ? BADGE.red : BADGE.amber}`} title={d.error || undefined}>
                          {d.status === "processing" && <Loader2 className="h-[10px] w-[10px] animate-spin" />}
                          {d.status === "ready" ? "Ready" : d.status === "failed" ? "Failed" : "Reading…"}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {panel === "voice" && (
          <section className={panelCls} style={ringShadow}>
            <PanelHeader icon={Volume2} iconBg="bg-[#2f8a4c]" title="Voice" sub="What the caller hears" />
            <div className="grid gap-[12px] p-[12px] lg:grid-cols-2">
              <div className="space-y-[6px]">
                {(
                  [
                    {
                      value: "chatbot",
                      label: "Chatbot's voice",
                      sub: settings ? `As in Chatbot Settings (${settings.voice.provider === "elevenlabs" ? `ElevenLabs · ${settings.voice.elevenVoiceName || "voice"}` : `Sarvam · ${settings.voice.sarvamSpeaker}`})` : "As in Chatbot Settings",
                      ok: true,
                    },
                    { value: "elevenlabs", label: "ElevenLabs", sub: elevenOk ? "A voice from the ElevenLabs account" : "ELEVENLABS_API_KEY isn't set on the server", ok: elevenOk },
                    { value: "sarvam", label: "Sarvam", sub: sarvamOk ? "An Indian voice (Bulbul)" : "SARVAM_API_KEY isn't set on the server", ok: sarvamOk },
                  ] as { value: AgentVoiceProvider; label: string; sub: string; ok: boolean }[]
                ).map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    disabled={!p.ok}
                    onClick={() =>
                      setVoice({
                        provider: p.value,
                        voiceId: p.value === form.voice.provider ? form.voice.voiceId : "",
                        voiceName: p.value === form.voice.provider ? form.voice.voiceName : "",
                        speed: p.value === form.voice.provider ? form.voice.speed : null,
                      })
                    }
                    className={`flex w-full items-start gap-[8px] rounded-[7px] border px-[10px] py-[7px] text-left transition disabled:opacity-50 ${
                      form.voice.provider === p.value ? "border-[#15633a] bg-[#ebf6ee]" : "border-[#e2e8e4] bg-white hover:border-[#166b40]/40"
                    }`}
                  >
                    <span className={`mt-[2px] h-[11px] w-[11px] shrink-0 rounded-full border-[3px] ${form.voice.provider === p.value ? "border-[#15633a] bg-white" : "border-[#cbd5e1]"}`} />
                    <span className="min-w-0">
                      <span className={`block ${rowText}`}>{p.label}</span>
                      <span className={`block ${mutedText}`}>{p.sub}</span>
                    </span>
                  </button>
                ))}
              </div>
              <div className="space-y-[10px]">
                {form.voice.provider === "elevenlabs" && (
                  <FormField label="ElevenLabs voice" required hint={eleven?.error || undefined}>
                    <select
                      value={form.voice.voiceId}
                      onChange={(e) => {
                        const v = eleven?.voices.find((x) => x.id === e.target.value);
                        setVoice({ voiceId: e.target.value, voiceName: v?.name || "" });
                      }}
                      className={`${selectCls} h-[34px] w-full`}
                    >
                      <option value="">{eleven ? "Choose a voice…" : "Loading the voices…"}</option>
                      {form.voice.voiceId && !eleven?.voices.some((v) => v.id === form.voice.voiceId) && <option value={form.voice.voiceId}>{form.voice.voiceName || form.voice.voiceId}</option>}
                      {(eleven?.voices || []).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                          {v.labels ? ` — ${v.labels}` : ""}
                        </option>
                      ))}
                    </select>
                  </FormField>
                )}
                {form.voice.provider === "sarvam" && (
                  <FormField label="Sarvam speaker" required>
                    <SarvamSpeakerPicker
                      value={form.voice.voiceId}
                      speakers={settings?.sarvamSpeakers || []}
                      onChange={(sp) => setVoice({ voiceId: sp, voiceName: sp })}
                      selectClass={`${selectCls} h-[34px] w-full`}
                      inputClass={inputCls}
                    />
                  </FormField>
                )}
                {form.voice.provider !== "chatbot" && (
                  <FormField label={form.voice.provider === "elevenlabs" ? "Speed" : "Pace"}>
                    <select value={form.voice.speed ?? ""} onChange={(e) => setVoice({ speed: e.target.value ? Number(e.target.value) : null })} className={`${selectCls} h-[34px] w-full`}>
                      <option value="">Default (as in Chatbot Settings)</option>
                      {(form.voice.provider === "elevenlabs" ? ELEVEN_SPEEDS : SARVAM_PACES).map((s) => (
                        <option key={s} value={s}>
                          {s.toFixed(2)}×{s === 1 ? " (normal)" : s < 1 ? " (slower)" : " (faster)"}
                        </option>
                      ))}
                    </select>
                  </FormField>
                )}
                <button
                  type="button"
                  onClick={() => void speak(mainGreeting || settings?.samples?.hi || "")}
                  disabled={!settings || (form.voice.provider !== "chatbot" && !form.voice.voiceId)}
                  className={`${outlineBtn} w-full`}
                >
                  {playing === "loading" ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : playing ? <Square className="h-[12px] w-[12px]" /> : <Play className="h-[12px] w-[12px]" />}
                  {playing ? "Stop" : "Hear the greeting in this voice"}
                </button>
                <p className={mutedText}>On a phone line the voice is sent at telephone quality (8 kHz), so it sounds a little flatter than here.</p>
              </div>
            </div>
          </section>
        )}

        {panel === "numbers" && (
          <section className={panelCls} style={ringShadow}>
            <PanelHeader icon={Hash} iconBg="bg-[#23714a]" title="Numbers" sub="Where it answers and calls from" />
            <div className="space-y-[6px] p-[12px]">
              {!handlesIn ? (
                <p className={mutedText}>This agent makes outgoing calls only: Call now, Bulk Calling, the AI call on website forms and the API use it.</p>
              ) : isNew ? (
                <p className={mutedText}>After saving, choose this agent on a number in Phone Numbers.</p>
              ) : answering.length ? (
                answering.map((n) => (
                  <p key={n._id} className={rowText}>
                    {phone(n.number)}
                    {n.label ? ` · ${n.label}` : ""}
                    {!n.inboundAgentId && <span className={mutedText}> (as the default agent)</span>}
                    {!n.linked && <span className={mutedText}> — incoming calls not set up yet</span>}
                  </p>
                ))
              ) : (
                <p className={mutedText}>No number answers with this agent yet.</p>
              )}
              <Link href="/calling/numbers" className="inline-flex text-[8.5px] font-bold text-[#15633a] hover:underline">
                Choose agents on numbers →
              </Link>
            </div>
          </section>
        )}

        {panel === "handling" && (
          <section className={panelCls} style={ringShadow}>
            <PanelHeader icon={PhoneForwarded} iconBg="bg-[#166b40]" title="Transfer & call back" sub="When a caller wants a person, and the end of the call" />
            <div className="space-y-[8px] p-[12px]">
              {calling?.transferNumber ? (
                <Notice tone="green">
                  Transfers are on: when a caller asks for a person (&quot;call transfer कर दो&quot;), or says yes when the agent offers it, the call is connected to {phone(calling.transferNumber)}. Not
                  answered: the team gets a call back request.
                </Notice>
              ) : (
                <Notice tone="amber">No transfer number yet: a caller who wants a person gets a call back request (WhatsApp to the team). Set the number in Calling Settings.</Notice>
              )}
              <ul className={`list-disc space-y-[3px] pl-[16px] ${mutedText}`}>
                <li>
                  <b>Call back</b>: the agent confirms &quot;इसी नंबर पर?&quot; — the number of the call needs no OTP — and asks when and in which language; the team gets it on WhatsApp and in Phone Leads &amp; Callbacks.
                </li>
                <li>
                  <b>Transfer</b>: the agent says it is connecting them, then the team&apos;s phone rings with the Bharat Organic Expo number.
                </li>
                <li>
                  <b>End call</b>: when they are done she says the ending line (AI Training → Ending message) and hangs up.
                </li>
              </ul>
              <Link href="/calling/settings" className="inline-flex text-[8.5px] font-bold text-[#15633a] hover:underline">
                Calling Settings (transfer number, recording) →
              </Link>
            </div>
          </section>
        )}

        {panel === "model" && (
          <section className={panelCls} style={ringShadow}>
            <PanelHeader icon={Cpu} title="Models" sub="What hears, thinks and speaks on a call" />
            <div className="grid gap-[10px] p-[12px] md:grid-cols-3">
              {[
                ["Hears", "Deepgram (nova-3, Hindi + English)", "The caller's words, as they talk; she can be interrupted."],
                ["Thinks", "OpenAI (the chatbot's model)", "Organic Mitra's rules + these instructions + what the knowledge finds."],
                ["Speaks", voiceLabel(form), "Sent to the phone at telephone quality."],
              ].map(([t, v, h]) => (
                <div key={t} className="rounded-[7px] border border-[#e2e8e4] bg-[#fafafa] p-[10px]">
                  <p className={mutedText}>{t}</p>
                  <p className={rowText}>{v}</p>
                  <p className={`mt-[2px] ${mutedText}`}>{h}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {testOpen && (
        <AgentTestChat
          form={form}
          onClose={() => {
            setTestOpen(false);
            setThinking(false);
          }}
          onBusy={setThinking}
          onHear={(text) => void speak(text)}
        />
      )}
      {!isNew && (
        <CallNowModal open={phoneOpen} onClose={() => setPhoneOpen(false)} agentId={id} agentDirection={form.direction} title={`Phone Call — test ${form.name}`} />
      )}
    </div>
  );
}
