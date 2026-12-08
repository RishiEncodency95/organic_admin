"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type PointerEvent as ReactPointerEvent } from "react";
import {
  ArrowRightLeft,
  AudioLines,
  BookOpen,
  Bot,
  CheckCircle2,
  FileText,
  HeartHandshake,
  Mic,
  MessageSquare,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Play,
  Radio,
  Send,
  Square,
  UserCheck,
  UserRound,
  Volume2,
  VolumeX,
  Wrench,
} from "lucide-react";
import { chatbotApi, type DemoTraceEvent } from "@/lib/chatbotApi";
import { getApiBaseUrl } from "@/lib/api";
import { ChatTry, PhoneTry } from "./TryPanel";

// Where each node was dragged to (per tab), kept in this browser
const LAYOUT_KEY = "moksha-demo-bot-layout";
type Layout = Record<string, Record<string, { x: number; y: number }>>;
/* Read once the page is in the browser (useSyncExternalStore): the server has no localStorage, and the first render has
   to match its HTML — read at once, a dragged node was drawn elsewhere than the server drew it (a hydration error) */
const layoutListeners = new Set<() => void>();
const subscribeLayout = (fn: () => void) => {
  layoutListeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    layoutListeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
};
const layoutSnapshot = () => {
  try {
    return window.localStorage.getItem(LAYOUT_KEY) || "{}";
  } catch {
    return "{}";
  }
};
const parseLayout = (raw: string): Layout => {
  try {
    return JSON.parse(raw) as Layout;
  } catch {
    return {};
  }
};
/** `b` over `a`, tab by tab */
const mergeLayouts = (a: Layout, b: Layout): Layout => {
  const out: Layout = { ...a };
  for (const t of Object.keys(b)) out[t] = { ...(a[t] || {}), ...b[t] };
  return out;
};

/*
 * AI Chatbot → Demo Bot (developers): Organic Mitra's architecture, n8n-style, lit up as it works. Every step the server takes
 * on a real message or call (the visitor's words, Deepgram, Sarvam, an approved answer, the knowledge search, OpenAI,
 * her voice, Plivo, a transfer…) lights its node green, runs the line to it and beeps — so one can see, and hear, which
 * service works when. Try it here: chat with Organic Mitra (type or talk) or have her call a phone, from this page, and the flow
 * follows (a chat on the website using this same server shows up too).
 */

type Tab = "chatbot" | "calling";
type NodeSpec = { id: string; x: number; y: number; title: string; sub: string; icon: ComponentType<{ className?: string; style?: React.CSSProperties }>; color: string };
type EdgeSpec = [string, string, ("up" | "down")?];

const CHATBOT: { nodes: NodeSpec[]; edges: EdgeSpec[] } = {
  nodes: [
    { id: "visitor", x: 7, y: 58, title: "Visitor", sub: "types or speaks", icon: UserRound, color: "#fbbf24" },
    { id: "deepgram", x: 21, y: 24, title: "Deepgram", sub: "hears the voice", icon: Mic, color: "#60a5fa" },
    { id: "sarvam", x: 34, y: 24, title: "Sarvam STT", sub: "clean Hindi text", icon: AudioLines, color: "#f472b6" },
    { id: "approved", x: 35, y: 58, title: "Approved answers", sub: "Chatbot Manager", icon: CheckCircle2, color: "#4ade80" },
    { id: "knowledge", x: 49, y: 58, title: "Knowledge search", sub: "vectors in memory", icon: BookOpen, color: "#a78bfa" },
    { id: "emotions", x: 49, y: 24, title: "Emotions", sub: "a feeling's script", icon: HeartHandshake, color: "#fb7185" },
    { id: "openai", x: 63, y: 58, title: "OpenAI", sub: "thinks the reply", icon: Bot, color: "#f1f1f3" },
    { id: "tts", x: 77, y: 58, title: "Her voice", sub: "Sarvam / ElevenLabs", icon: Volume2, color: "#fb923c" },
    { id: "reply", x: 92, y: 58, title: "Reply", sub: "text or voice", icon: Send, color: "#38bdf8" },
    { id: "lead", x: 92, y: 24, title: "Lead to team", sub: "call back noted", icon: UserCheck, color: "#4ade80" },
  ],
  edges: [
    ["visitor", "deepgram", "up"],
    ["deepgram", "sarvam"],
    ["sarvam", "approved", "down"],
    ["visitor", "approved"],
    ["approved", "knowledge"],
    ["approved", "reply", "down"],
    ["knowledge", "emotions", "up"],
    ["emotions", "openai", "down"],
    ["knowledge", "openai"],
    ["sarvam", "emotions"],
    ["openai", "tts"],
    ["tts", "reply"],
    ["openai", "reply", "down"],
    ["openai", "lead", "up"],
  ],
};

const CALLING: { nodes: NodeSpec[]; edges: EdgeSpec[] } = {
  nodes: [
    { id: "plivo", x: 7, y: 55, title: "Plivo", sub: "phone line · call answered", icon: PhoneIncoming, color: "#4ade80" },
    { id: "stream", x: 19, y: 55, title: "Live audio", sub: "WebSocket to Organic Mitra", icon: Radio, color: "#60a5fa" },
    { id: "deepgram", x: 31, y: 55, title: "Deepgram", sub: "hears the caller", icon: Mic, color: "#60a5fa" },
    { id: "sarvam", x: 43, y: 55, title: "Sarvam STT", sub: "clean Hindi text", icon: AudioLines, color: "#f472b6" },
    { id: "approved", x: 43, y: 20, title: "Approved answers", sub: "Chatbot Manager", icon: CheckCircle2, color: "#4ade80" },
    { id: "emotions", x: 55, y: 20, title: "Emotions", sub: "a feeling's script", icon: HeartHandshake, color: "#fb7185" },
    { id: "openai", x: 55, y: 55, title: "OpenAI", sub: "thinks the reply", icon: Bot, color: "#f1f1f3" },
    { id: "tts", x: 67, y: 55, title: "Her voice", sub: "Sarvam / ElevenLabs", icon: Volume2, color: "#fb923c" },
    { id: "transfer", x: 70, y: 20, title: "Transfer", sub: "to the team", icon: ArrowRightLeft, color: "#fbbf24" },
    { id: "ring", x: 82, y: 20, title: "Ring senior", sub: "Transfer Team list", icon: PhoneCall, color: "#fbbf24" },
    { id: "senior", x: 93, y: 20, title: "Senior joined", sub: "3-way call", icon: UserCheck, color: "#4ade80" },
    { id: "hangup", x: 80, y: 86, title: "Call ended", sub: "Plivo hang-up", icon: PhoneOff, color: "#f87171" },
    { id: "summary", x: 93, y: 86, title: "Summary", sub: "report + WhatsApp", icon: FileText, color: "#a78bfa" },
  ],
  edges: [
    ["plivo", "stream"],
    ["stream", "deepgram"],
    ["deepgram", "sarvam"],
    ["sarvam", "approved", "up"],
    ["sarvam", "openai"],
    ["approved", "tts", "down"],
    ["emotions", "openai", "down"],
    ["sarvam", "emotions", "up"],
    ["openai", "tts"],
    ["tts", "plivo", "down"],
    ["openai", "transfer", "up"],
    ["transfer", "ring"],
    ["ring", "senior"],
    ["tts", "hangup", "down"],
    ["senior", "hangup", "down"],
    ["hangup", "summary"],
  ],
};

// What each step says in the log
const STEP_TEXT: Record<string, string> = {
  message: "Typed message received",
  deepgram: "Deepgram heard",
  sarvam: "Sarvam wrote it down",
  approved: "Approved answer given",
  knowledge: "Knowledge searched",
  emotions: "Emotion script added",
  openai: "OpenAI wrote the reply",
  tts: "Voice made",
  reply: "Reply sent",
  lead: "Lead sent to the team",
  plivo: "Plivo answered the call",
  stream: "Audio stream open",
  transfer: "Handing over to the team",
  ring: "Ringing the senior",
  senior: "Senior joined",
  hangup: "Call ended",
  diarize: "Another voice left out",
  summary: "Summary & WhatsApp",
};
// The node a step lights (a typed message lights the visitor)
const NODE_OF: Record<string, string> = { message: "visitor" };

/* "Tu-tu", like a monitor: two short beeps; a lower one when a call ends, a higher one when the reply goes out */
const beep = (ctx: AudioContext, freq: number) => {
  [0, 0.15].forEach((t0) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    const at = ctx.currentTime + t0;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.16, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
    o.connect(g).connect(ctx.destination);
    o.start(at);
    o.stop(at + 0.1);
  });
};
const pitchOf = (step: string) => (step === "hangup" ? 440 : step === "reply" || step === "summary" || step === "senior" ? 1320 : step === "openai" ? 1040 : 880);

const clock = (at: number) => {
  const d = new Date(at);
  return `${d.toLocaleTimeString("en-GB", { hour12: false })}.${String(d.getMilliseconds()).padStart(3, "0")}`;
};

const edgePath = (a: NodeSpec, b: NodeSpec, bend?: "up" | "down") => {
  const x1 = a.x + (b.x >= a.x ? 3 : -3);
  const x2 = b.x + (b.x >= a.x ? -3 : 3);
  if (!bend) {
    const mx = (x1 + x2) / 2;
    return `M ${x1} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${x2} ${b.y}`;
  }
  const y = bend === "down" ? Math.max(a.y, b.y) + 16 : Math.min(a.y, b.y) - 10;
  return `M ${x1} ${a.y} C ${x1 + 4} ${y}, ${x2 - 4} ${y}, ${x2} ${b.y}`;
};

export default function DemoBotPage() {
  const [tab, setTab] = useState<Tab>("chatbot");
  const [watching, setWatching] = useState(false);
  const [sound, setSound] = useState(true);
  const [lit, setLit] = useState<Record<string, number>>({});
  const [detail, setDetail] = useState<Record<string, string>>({});
  const [edge, setEdge] = useState<{ from: string; to: string; at: number } | null>(null);
  const [log, setLog] = useState<DemoTraceEvent[]>([]);
  const [now, setNow] = useState(0);
  // Whether the server answers the watching (the page shows which server it watches)
  const [link, setLink] = useState<{ ok: boolean; text: string } | null>(null);
  // Nodes dragged on the canvas: as saved in this browser (the server's empty layout first), and the one being dragged
  const storedRaw = useSyncExternalStore(subscribeLayout, layoutSnapshot, () => "{}");
  const stored = useMemo(() => parseLayout(storedRaw), [storedRaw]);
  const [moving, setMoving] = useState<Layout>({});
  const layout = useMemo(() => mergeLayouts(stored, moving), [stored, moving]);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: string; moved: boolean } | null>(null);

  const audioRef = useRef<AudioContext | null>(null);
  const afterRef = useRef(0);
  const startedRef = useRef(0);
  const queueRef = useRef<DemoTraceEvent[]>([]);
  const lastNodeRef = useRef(new Map<string, string>());
  const soundRef = useRef(sound);
  const tabRef = useRef(tab);
  useEffect(() => {
    soundRef.current = sound;
    tabRef.current = tab;
  }, [sound, tab]);

  const base = tab === "chatbot" ? CHATBOT : CALLING;
  // (each node where it was dragged to)
  const flow = { ...base, nodes: base.nodes.map((n) => ({ ...n, ...(layout[tab]?.[n.id] || {}) })) };
  const saveLayout = (next: Layout) => {
    try {
      window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(next));
      // (the page reads it again)
      layoutListeners.forEach((fn) => fn());
    } catch {
      // (not kept: shown only while dragging)
    }
  };
  const dragStart = (id: string) => (e: ReactPointerEvent<HTMLDivElement>) => {
    dragRef.current = { id, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const dragMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    const box = canvasRef.current?.getBoundingClientRect();
    if (!d || !box) return;
    d.moved = true;
    const x = Math.min(96, Math.max(4, ((e.clientX - box.left) / box.width) * 100));
    const y = Math.min(90, Math.max(10, ((e.clientY - box.top) / box.height) * 100));
    setMoving((l) => ({ ...l, [tab]: { ...(l[tab] || {}), [d.id]: { x, y } } }));
  };
  const dragEnd = () => {
    // (saved as it is after the last move; then drawn from what is saved)
    if (dragRef.current?.moved)
      setMoving((l) => {
        saveLayout(mergeLayouts(stored, l));
        return l;
      });
    dragRef.current = null;
  };
  const resetLayout = () => {
    saveLayout({ ...layout, [tab]: {} });
    setMoving((l) => ({ ...l, [tab]: {} }));
  };
  const kinds = tab === "chatbot" ? ["chat", "voice"] : ["phone"];

  // Watching: the server's steps every 0.7 s; played one by one (0.45 s apart) so a burst is seen in order
  useEffect(() => {
    if (!watching) return;
    let first = true;
    const poll = setInterval(() => {
      chatbotApi
        .demoTrace(afterRef.current)
        .then((r) => {
          setLink({ ok: true, text: "Connected" });
          afterRef.current = r.now;
          // Only the steps since the watching began (a message sent with the click that began it is one); the server's
          // clock may not be this computer's, so the time is counted back from its own
          if (first) {
            first = false;
            const since = r.now - (Date.now() - startedRef.current) - 500;
            queueRef.current.push(...r.events.filter((e) => e.at >= since));
            return;
          }
          queueRef.current.push(...r.events);
        })
        .catch((e: Error) => setLink({ ok: false, text: e.message || "The server can't be reached" }));
    }, 700);
    const play = setInterval(() => {
      const ev = queueRef.current.shift();
      setNow(Date.now());
      if (!ev) return;
      const want = tabRef.current === "chatbot" ? ["chat", "voice"] : ["phone"];
      if (!want.includes(ev.kind)) return;
      const node = NODE_OF[ev.step] || ev.step;
      const key = ev.kind === "phone" ? "phone" : ev.session;
      const prev = lastNodeRef.current.get(key);
      lastNodeRef.current.set(key, ev.step === "reply" || ev.step === "summary" ? "" : node);
      const at = Date.now();
      setLit((l) => ({ ...l, [node]: at }));
      if (ev.label || ev.ms !== undefined) setDetail((d) => ({ ...d, [node]: [ev.label, ev.ms !== undefined ? `${(ev.ms / 1000).toFixed(1)} s` : ""].filter(Boolean).join(" · ") }));
      if (prev && prev !== node) setEdge({ from: prev, to: node, at });
      setLog((l) => [ev, ...l].slice(0, 40));
      if (soundRef.current && audioRef.current) beep(audioRef.current, pitchOf(ev.step));
    }, 450);
    return () => {
      clearInterval(poll);
      clearInterval(play);
    };
  }, [watching]);

  const start = () => {
    // (sound needs a click to start, in every browser)
    if (!audioRef.current) audioRef.current = new AudioContext();
    void audioRef.current.resume();
    queueRef.current = [];
    afterRef.current = 0;
    startedRef.current = Date.now();
    setWatching(true);
  };
  // Trying it here starts the watching by itself
  const watchNow = () => {
    if (!watching) start();
  };
  const stop = () => setWatching(false);
  const clear = () => {
    setLit({});
    setDetail({});
    setEdge(null);
    setLog([]);
    lastNodeRef.current.clear();
  };

  const t = now || 0;

  return (
    <div className="min-h-full w-full bg-white px-[18px] pb-[16px] pt-[14px] text-[#0f172a]">
      <style>{`@keyframes demo-dash { to { stroke-dashoffset: -24; } }`}</style>
      {/* Header */}
      <div className="mb-[12px] flex flex-wrap items-start justify-between gap-[10px] border-b-[2px] border-[#22804b] pb-[10px]">
        <div>
          <h1 className="flex items-center gap-[8px] text-[19px] font-bold leading-[1.15] tracking-[-0.018em] text-[#15633a]">
            Demo Bot <span className="rounded-full bg-[#7c3aed] px-[8px] py-[1px] text-[9px] font-bold uppercase tracking-wide text-white">Developer test</span>
          </h1>
          <p className="mt-0.5 max-w-[760px] text-[9px] font-medium text-[#6c7587]">
            Only for developers. Organic Mitra&apos;s architecture, live: chat with her right here (type or talk) or have her call a phone — each service lights up green as it works, the
            line runs to it and it beeps, so you see and hear the order: Deepgram → Sarvam → OpenAI → her voice → Plivo…
          </p>
        </div>
        <div className="flex items-center gap-[6px]">
          <span className={`inline-flex items-center gap-[5px] rounded-full px-[10px] py-[4px] text-[9px] font-bold ${watching ? "bg-[#dcfce7] text-[#15803d]" : "bg-[#f1f5f9] text-[#64748b]"}`}>
            <span className={`h-[7px] w-[7px] rounded-full ${watching ? "animate-pulse bg-[#22c55e]" : "bg-[#94a3b8]"}`} /> {watching ? "Watching live" : "Not watching"}
          </span>
          {watching ? (
            <button type="button" onClick={stop} className="inline-flex h-[30px] items-center gap-[5px] rounded-[7px] border border-[#e2e8f0] bg-white px-[12px] text-[9.5px] font-semibold text-[#475569]">
              <Square className="h-[11px] w-[11px]" /> Stop
            </button>
          ) : (
            <button type="button" onClick={start} className="inline-flex h-[30px] items-center gap-[5px] rounded-[7px] bg-[#15633a] px-[12px] text-[9.5px] font-semibold text-white">
              <Play className="h-[11px] w-[11px]" /> Start watching
            </button>
          )}
          <button
            type="button"
            onClick={() => setSound((s) => !s)}
            aria-label={sound ? "Sound off" : "Sound on"}
            className="grid h-[30px] w-[30px] place-items-center rounded-[7px] border border-[#e2e8f0] bg-white text-[#475569]"
          >
            {sound ? <Volume2 className="h-[13px] w-[13px]" /> : <VolumeX className="h-[13px] w-[13px]" />}
          </button>
          <button type="button" onClick={clear} className="h-[30px] rounded-[7px] border border-[#e2e8f0] bg-white px-[10px] text-[9.5px] font-semibold text-[#475569]">
            Clear
          </button>
        </div>
      </div>

      {/* Tabs and what to do */}
      <div className="mb-[10px] flex flex-wrap items-center justify-between gap-[8px]">
        <div className="flex gap-[6px]">
          {(
            [
              ["chatbot", "Chatbot (website)", MessageSquare],
              ["calling", "Calling agent (phone)", PhoneCall],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                clear();
              }}
              className={`flex h-[32px] items-center gap-[6px] rounded-full border px-[13px] text-[10px] font-semibold transition ${
                tab === key ? "border-[#15633a] bg-[#15633a] text-white" : "border-[#e2e8f0] bg-white text-[#475569] hover:border-[#166b40]/40"
              }`}
            >
              <Icon className="h-[13px] w-[13px]" /> {label}
            </button>
          ))}
        </div>
      </div>

      {/* Which server it watches, and whether it reaches it */}
      <p className="mb-[8px] flex flex-wrap items-center gap-[6px] text-[9px] text-[#64748b]">
        Watching the server <span className="font-mono font-semibold text-[#15633a]">{getApiBaseUrl().replace(/^https?:\/\//, "").replace(/\/api.*$/, "")}</span>
        {watching && link && (
          <span className={`rounded-full px-[7px] py-[1px] text-[8px] font-bold ${link.ok ? "bg-[#dcfce7] text-[#15803d]" : "bg-[#fef2f2] text-[#b91c1c]"}`}>
            {link.ok ? "connected" : link.text}
          </span>
        )}
        <span>— try it in the panel on the right (a chat on the website using this same server shows up too). Drag any node to move it.</span>
        <button type="button" onClick={resetLayout} className="font-semibold text-[#15633a] hover:underline">
          Reset layout
        </button>
      </p>

      {/* The canvas, and trying it beside it */}
      <div className="grid gap-[12px] xl:grid-cols-[minmax(0,1fr)_320px]">
        <div
          ref={canvasRef}
          className="relative w-full overflow-hidden rounded-[14px] border border-[#3a3b40]"
          style={{ height: 430, background: "#2b2b2e", backgroundImage: "radial-gradient(#47474e 1px, transparent 1px)", backgroundSize: "18px 18px" }}
        >
          <div className="absolute left-[12px] top-[10px] z-10 flex items-center gap-[6px] rounded-[8px] border border-[#47474e] bg-[#2b2b2e]/90 px-[10px] py-[5px] text-[10px] font-bold text-[#f1f1f3]">
            <Wrench className="h-[12px] w-[12px] text-[#2f8a4c]" /> Organic Mitra · {tab === "chatbot" ? "Website chat & voice call" : "Phone call (Plivo)"}
            <span className={`ml-[4px] rounded-full px-[6px] text-[8px] ${watching ? "bg-[#14532d] text-[#4ade80]" : "bg-[#3a3b40] text-[#a3a3ab]"}`}>{watching ? "LIVE" : "idle"}</span>
          </div>
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            {flow.edges.map(([from, to, bend]) => {
              const a = flow.nodes.find((n) => n.id === from)!;
              const b = flow.nodes.find((n) => n.id === to)!;
              const hot = edge && edge.from === from && edge.to === to && t - edge.at < 1600;
              return (
                <path
                  key={`${from}-${to}`}
                  d={edgePath(a, b, bend)}
                  fill="none"
                  stroke={hot ? "#4ade80" : "#6c6d74"}
                  strokeWidth={hot ? 2.6 : 1.3}
                  strokeDasharray={hot ? "6 6" : "4 4"}
                  vectorEffect="non-scaling-stroke"
                  style={hot ? { animation: "demo-dash 0.6s linear infinite", filter: "drop-shadow(0 0 4px #4ade80)" } : undefined}
                />
              );
            })}
          </svg>
          {flow.nodes.map((n) => {
            const age = lit[n.id] ? t - lit[n.id] : Infinity;
            const hot = age < 1500;
            const warm = !hot && age < 12000;
            const Icon = n.icon;
            return (
              <div
                key={n.id}
                onPointerDown={dragStart(n.id)}
                onPointerMove={dragMove}
                onPointerUp={dragEnd}
                className="absolute flex w-[118px] -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none select-none flex-col items-center active:cursor-grabbing"
                style={{ left: `${n.x}%`, top: `${n.y}%` }}
              >
                <div
                  className={`grid h-[56px] w-[56px] place-items-center rounded-[14px] border-2 bg-[#3a3b40] transition-all duration-200 ${
                    hot ? "scale-110 border-[#4ade80]" : warm ? "border-[#22c55e]/70" : "border-[#6c6d74]"
                  }`}
                  style={hot ? { boxShadow: "0 0 0 6px rgba(74,222,128,0.22), 0 0 26px rgba(74,222,128,0.65)" } : undefined}
                >
                  <Icon className="h-[24px] w-[24px]" style={{ color: n.color }} />
                </div>
                <p className={`mt-[5px] text-center text-[9px] font-bold ${hot ? "text-[#4ade80]" : "text-[#f1f1f3]"}`}>{n.title}</p>
                <p className="line-clamp-2 text-center text-[7.5px] leading-[1.3] text-[#a3a3ab]">{detail[n.id] || n.sub}</p>
              </div>
            );
          })}
          {!watching && (
            <div className="absolute inset-x-0 bottom-[12px] text-center text-[9.5px] font-semibold text-[#a3a3ab]">
              {tab === "chatbot" ? "Type, or press Talk, in the panel on the right" : "Type a number and press Call in the panel on the right"} — the watching starts by itself.
            </div>
          )}
        </div>
        {/* Both stay open, so a chat isn't lost when the tab changes */}
        <div className="h-[430px] overflow-hidden rounded-[14px] border border-[#e2e8f0] bg-white">
          <div className={tab === "chatbot" ? "h-full" : "hidden"}>
            <ChatTry onActivity={watchNow} />
          </div>
          <div className={tab === "calling" ? "h-full" : "hidden"}>
            <PhoneTry onActivity={watchNow} />
          </div>
        </div>
      </div>

      {/* The steps, as they came */}
      <div className="mt-[12px] overflow-hidden rounded-[12px] border border-[#e2e8f0]">
        <div className="flex items-center justify-between bg-[#15633a] px-[12px] py-[7px]">
          <p className="text-[9px] font-bold uppercase tracking-wide text-white">Steps (newest first)</p>
          <p className="text-[8.5px] text-white/70">{kinds.join(" · ")}</p>
        </div>
        {log.length === 0 ? (
          <p className="p-[14px] text-center text-[9.5px] text-[#64748b]">No steps yet.</p>
        ) : (
          <table className="w-full border-collapse text-left">
            <tbody className="divide-y divide-[#f0f0ec]">
              {log.map((e, i) => (
                <tr key={`${e.at}-${i}`}>
                  <td className="whitespace-nowrap px-[10px] py-[5px] font-mono text-[8.5px] text-[#64748b]">{clock(e.at)}</td>
                  <td className="whitespace-nowrap px-[10px] py-[5px] text-[9px] font-bold text-[#15633a]">{STEP_TEXT[e.step] || e.step}</td>
                  <td className="px-[10px] py-[5px] text-[9px] text-[#334155]">{e.label || ""}</td>
                  <td className="whitespace-nowrap px-[10px] py-[5px] text-right text-[8.5px] font-semibold text-[#15803d]">{e.ms !== undefined ? `${(e.ms / 1000).toFixed(2)} s` : ""}</td>
                  <td className="whitespace-nowrap px-[10px] py-[5px] text-right text-[8px] uppercase text-[#94a3b8]">{e.kind}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
