"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  BookOpen,
  BrainCircuit,
  Check,
  ChevronRight,
  Clock,
  Cpu,
  FileText,
  FileUp,
  Globe,
  Hand,
  Link as LinkIcon,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Maximize,
  MessageCircle,
  Mic,
  MicOff,
  NotebookPen,
  PartyPopper,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
  HeartHandshake,
} from "lucide-react";
import { BsOpenai } from "react-icons/bs";
import { PiBooksFill, PiChatCircleDotsFill, PiHandWavingFill, PiLightningFill, PiPaperPlaneTiltFill, PiPhoneCallFill, PiScrollFill, PiSignOutBold, PiUserCirclePlusFill, PiWrenchFill } from "react-icons/pi";
import { RiRobot2Line } from "react-icons/ri";
import { SiMongodb } from "react-icons/si";
import { TbArrowsSplit2 } from "react-icons/tb";
import Swal from "sweetalert2";
import EmotionsPanel from "@/components/chatbot/EmotionsPanel";
import typography from "../../pages/PagesTypography.module.css";
import {
  chatTrainingApi,
  type ChatbotSettings,
  type ContactDetails,
  type GreetingLines,
  type KnowledgeOverview,
  type TrainingItem,
  type TrainingOverview,
  type TrainingTestReply,
  type WarningLines,
} from "@/lib/chatbotApi";

// Asked before a reset or a delete: the admin's own dialog (SweetAlert), as on the other chatbot pages
const askFirst = async (o: { title: string; text: string; confirm: string; danger?: boolean }) =>
  (
    await Swal.fire({
      title: o.title,
      text: o.text,
      icon: o.danger ? "warning" : "question",
      showCancelButton: true,
      confirmButtonText: o.confirm,
      cancelButtonText: "Cancel",
      confirmButtonColor: o.danger ? "#c62828" : "#15633a",
      cancelButtonColor: "#94a3b8",
      reverseButtons: true,
    })
  ).isConfirmed;

/* Chatbot → AI Training. Everything Organic Mitra works with, n8n style: the workflow at the top (drag the nodes, drag the
   empty space to move around, Ctrl + scroll to zoom) and, below, the settings of the node you click: its greeting, what
   it already knows and what you teach it, its instructions, the contact details it gives, its ending message, the
   website pages it has read and its model. Changes work from the next message on. */

type Panel = "greeting" | "knowledge" | "instructions" | "emotions" | "contact" | "ending" | "warnings" | "website" | "model";
type Run = (action: () => Promise<unknown>, done: string) => Promise<boolean>;

/* While the test chat runs, the workflow shows it, n8n style: the node working now pulses, the connection it came along
   flows, and the nodes done get a green tick. */
type Flow = { active: NodeId | null; from: NodeId | null; done: NodeId[]; thinking: boolean };
const IDLE: Flow = { active: null, from: null, done: [], thinking: false };
const STEP_MS = 650;
// What the test chat says it is doing, by node
const STATUS: Partial<Record<NodeId, string>> = {
  trigger: "Message received",
  greeting: "Saying the greeting",
  agent: "Thinking…",
  website: "Searching the website…",
  knowledge: "Reading your notes & files…",
  contact: "Giving the contact details…",
  tools: "Sending a file or page…",
  decide: "Checking: do they want a quote?",
  lead: "Lead to the team (test: not sent)",
  reply: "Replying",
  ending: "Saying goodbye",
};
const THINKERS: NodeId[] = ["model", "memory", "instructions"];

const PANELS: { key: Panel; label: string; icon: typeof ScrollText }[] = [
  { key: "greeting", label: "Greeting", icon: PartyPopper },
  { key: "knowledge", label: "Knowledge", icon: BookOpen },
  { key: "instructions", label: "Instructions", icon: ScrollText },
  { key: "emotions", label: "Emotions", icon: HeartHandshake },
  { key: "contact", label: "Contact details", icon: Phone },
  { key: "ending", label: "Ending message", icon: LogOut },
  { key: "warnings", label: "Warning messages", icon: ShieldAlert },
  { key: "website", label: "Website", icon: Globe },
  { key: "model", label: "Chat Model", icon: Cpu },
];

const EXAMPLE_INSTRUCTIONS = [
  "Always offer a free site visit for projects in Delhi NCR.",
  "If someone asks about prices, give a rough range only if it is in our notes, and offer a free quote from the team.",
  "Mention that we have our own manufacturing unit when people ask about quality or timelines.",
];

const fileSize = (bytes?: number) => (!bytes ? "" : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);
const when = (value?: string) => (value ? new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", hour12: true }) : "");
const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export default function AiTrainingPage() {
  const [data, setData] = useState<TrainingOverview | null>(null);
  const [settings, setSettings] = useState<ChatbotSettings | null>(null);
  const [know, setKnow] = useState<KnowledgeOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>("greeting");
  const [testOpen, setTestOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [flow, setFlow] = useState<Flow>(IDLE);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Lights the nodes up one after another. hold: the last one stays working (the agent while it thinks).
  const play = useCallback((steps: NodeId[], { reset = false, hold = false }: { reset?: boolean; hold?: boolean } = {}) => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    if (reset) setFlow(IDLE);
    const subs = SUBS as NodeId[];
    steps.forEach((id, i) => {
      timersRef.current.push(
        setTimeout(() => {
          setFlow((f) => {
            const last = f.active;
            // A part of the agent hangs from the agent; after one, the flow carries on from the agent
            const from = !last ? null : subs.includes(id) || subs.includes(last) ? "agent" : id === "reply" && last === "lead" ? null : last;
            return { active: id, from, done: last && !f.done.includes(last) ? [...f.done, last] : f.done, thinking: hold && i === steps.length - 1 };
          });
        }, i * STEP_MS),
      );
    });
    if (!hold) {
      timersRef.current.push(
        setTimeout(() => setFlow((f) => ({ active: null, from: null, thinking: false, done: f.active && !f.done.includes(f.active) ? [...f.done, f.active] : f.done })), steps.length * STEP_MS + 900),
      );
    }
  }, []);
  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);

  const flowApi = useMemo(
    () => ({
      greeting: () => play(["trigger", "greeting"], { reset: true }),
      thinking: () => play(["trigger", "agent"], { reset: true, hold: true }),
      // The steps after the agent (the trace starts with trigger, agent)
      replied: (trace: string[]) => play(trace.filter((id) => id !== "trigger" && id !== "agent") as NodeId[]),
      failed: () => play([], { reset: true }),
    }),
    [play],
  );

  const load = useCallback(() => {
    Promise.all([chatTrainingApi.get(), chatTrainingApi.settings(), chatTrainingApi.knowledge()])
      .then(([overview, lines, known]) => {
        setData(overview);
        setSettings(lines);
        setKnow(known);
        setError(null);
      })
      .catch((e: Error) => setError(e.message || "Could not load the AI training"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const notify = (text: string, tone: "ok" | "error" = "ok") => setToast({ text, tone });

  // Runs a change, then reloads everything
  const run: Run = async (action, done) => {
    try {
      await action();
      notify(done);
      load();
      return true;
    } catch (e) {
      notify((e as Error).message || "That didn't work", "error");
      return false;
    }
  };

  const openTest = () => {
    setTestOpen(true);
    requestAnimationFrame(() => canvasRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const open = (next: Panel) => {
    setPanel(next);
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const items = data?.items ?? [];
  const instructions = items.filter((i) => i.kind === "instruction");
  const taught = items.filter((i) => i.kind !== "instruction");
  const counts: Record<Panel, number | null> = {
    greeting: null,
    knowledge: taught.length + (know?.basics.length ?? 0),
    instructions: instructions.length,
    // (the Emotions tab counts its own)
    emotions: null,
    contact: settings ? settings.contact.phones.length + settings.contact.emails.length : null,
    ending: null,
    warnings: null,
    website: know?.pages.length ?? data?.counts.website ?? 0,
    model: null,
  };

  return (
    <div className={`${typography.pages} min-h-[calc(100vh-100px)] w-full bg-white text-[#172f22]`}>
      <div className={`flex flex-col px-[18px] pb-[24px] pt-[14px] transition-[padding] ${testOpen ? "lg:pr-[418px]" : ""}`}>
        {/* HEADER */}
        <div className="mb-[12px] flex flex-wrap items-end justify-between gap-[10px] border-b-[2px] border-[#22804b] pb-[10px]">
          <div className="flex items-center gap-[10px]">
            <div className="grid h-[38px] w-[38px] place-items-center rounded-[10px] bg-gradient-to-br from-[#15633a] to-[#166b40] text-white shadow-[0_6px_14px_-4px_rgba(21,99,58,0.45)] ring-2 ring-[#2f8a4c]/40">
              <BrainCircuit className="h-[19px] w-[19px]" />
            </div>
            <div>
              <h1 className="text-[19px] font-bold leading-[1.15] tracking-[-0.018em] text-[#15633a]">AI Training</h1>
              <p className="mt-0.5 text-[9px] font-medium text-[#6c7587]">
                Everything Organic Mitra says and knows · click a node to change it · it uses changes from the next message
              </p>
            </div>
          </div>
          <div className="flex items-center gap-[8px]">
            {data && (
              <span className={`flex items-center gap-[5px] rounded-full px-[9px] py-[3px] text-[8.5px] font-bold ${data.aiReady ? "bg-[#e8f8ee] text-[#15803d]" : "bg-red-50 text-red-600"}`}>
                <span className={`h-[6px] w-[6px] rounded-full ${data.aiReady ? "bg-[#22c55e]" : "bg-red-500"}`} />
                {data.aiReady ? "AI connected" : "No OpenAI key on the server"}
              </span>
            )}
            <button
              type="button"
              onClick={openTest}
              className="flex h-[30px] items-center gap-[6px] rounded-full bg-[#2f8a4c] px-[13px] text-[9.5px] font-bold text-white shadow-[0_4px_10px_rgba(47,138,76,0.35)] transition hover:bg-[#15633a]"
            >
              <MessageCircle className="h-[13px] w-[13px]" /> Test chat
            </button>
          </div>
        </div>

        {error && <div className="mb-[10px] rounded-[7px] border border-red-200 bg-red-50 px-[12px] py-[8px] text-[10px] font-medium text-red-700">{error}</div>}

        {/* WORKFLOW */}
        <div ref={canvasRef} className="scroll-mt-[80px]">
          <WorkflowCanvas data={data} settings={settings} know={know} panel={panel} flow={flow} compact={testOpen} onOpen={open} onTest={openTest} />
        </div>

        {/* SETTINGS OF THE CHOSEN NODE */}
        <div ref={panelRef} className="mt-[14px] scroll-mt-[90px]">
          <div className="mb-[10px] flex flex-wrap gap-[6px]">
            {PANELS.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setPanel(key)}
                className={`flex h-[32px] items-center gap-[6px] rounded-full border px-[13px] text-[10px] font-semibold transition ${panel === key ? "border-[#15633a] bg-[#15633a] text-white" : "border-[#e2e8f0] bg-white text-[#475569] hover:border-[#166b40]/40"
                  }`}
              >
                <Icon className="h-[13px] w-[13px]" />
                {label}
                {counts[key] !== null && (
                  <span className={`grid h-[16px] min-w-[16px] place-items-center rounded-full px-[4px] text-[8px] font-bold ${panel === key ? "bg-white text-[#15633a]" : "bg-[#2f8a4c] text-white"}`}>
                    {counts[key]}
                  </span>
                )}
              </button>
            ))}
          </div>

          {!data || !settings || !know ? (
            error ? (
              <Empty icon={<X className="h-[22px] w-[22px]" />} text="Couldn't load the AI training" hint="Check that the backend is running and you are logged in, then refresh the page." />
            ) : (
              <div className="flex items-center gap-2 rounded-[10px] border border-[#e6ebf2] p-[20px] text-[10px] text-[#64748b]">
                <Loader2 className="h-[14px] w-[14px] animate-spin" /> Loading…
              </div>
            )
          ) : panel === "greeting" ? (
            <GreetingPanel settings={settings} run={run} />
          ) : panel === "knowledge" ? (
            <KnowledgePanel items={taught} know={know} run={run} onWebsite={() => setPanel("website")} />
          ) : panel === "instructions" ? (
            <InstructionsPanel items={instructions} data={data} know={know} run={run} />
          ) : panel === "emotions" ? (
            <EmotionsPanel />
          ) : panel === "contact" ? (
            <ContactPanel settings={settings} run={run} />
          ) : panel === "ending" ? (
            <EndingPanel settings={settings} run={run} />
          ) : panel === "warnings" ? (
            <WarningsPanel settings={settings} run={run} />
          ) : panel === "website" ? (
            <WebsitePanel data={data} know={know} run={run} />
          ) : (
            <ModelPanel data={data} />
          )}
        </div>
      </div>

      {testOpen && (
        <TestChat
          settings={settings}
          status={flow.thinking ? "Thinking…" : flow.active ? STATUS[flow.active] || "" : ""}
          flowApi={flowApi}
          onClose={() => {
            setTestOpen(false);
            flowApi.failed();
          }}
        />
      )}

      {toast && (
        <div
          className={`fixed right-[20px] top-[90px] z-[60] flex items-center gap-[7px] rounded-[10px] px-[14px] py-[9px] text-[10px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(10,30,74,0.45)] ${toast.tone === "ok" ? "bg-[#15803d]" : "bg-red-600"
            }`}
        >
          {toast.tone === "ok" ? <Check className="h-[13px] w-[13px]" /> : <X className="h-[13px] w-[13px]" />}
          {toast.text}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── The workflow (n8n style) ───────────────────────── */

type NodeId = "trigger" | "greeting" | "agent" | "decide" | "lead" | "reply" | "ending" | "model" | "memory" | "instructions" | "knowledge" | "contact" | "website" | "tools";
type Point = { x: number; y: number };

/* n8n's dark canvas: square nodes with the name below, the AI Agent wide with its parts hanging from it as circles.
   Every node, the AI Agent too, can be dragged on its own; the canvas itself stays put. */
const C = {
  canvas: "#2b2b2e",
  dots: "#47474e",
  node: "#3a3b40",
  border: "#6c6d74",
  edge: "#8b8c93",
  text: "#f1f1f3",
  muted: "#a3a3ab",
  run: "#4ade80",
  done: "#22c55e",
  open: "#2f8a4c",
};

const MAIN_SIZE: Partial<Record<NodeId, { w: number; h: number }>> = {
  trigger: { w: 84, h: 84 },
  greeting: { w: 84, h: 84 },
  agent: { w: 420, h: 96 },
  decide: { w: 84, h: 84 },
  lead: { w: 84, h: 84 },
  reply: { w: 84, h: 84 },
  ending: { w: 84, h: 84 },
};
const SUBS: NodeId[] = ["model", "memory", "instructions", "knowledge", "contact", "website", "tools"];
// What the agent's connection points say (n8n: "Chat Model", "Memory", "Tool")
const SUB_LABEL: Partial<Record<NodeId, string>> = { model: "Chat Model", memory: "Memory", instructions: "Rules", knowledge: "Knowledge", contact: "Contact", website: "Website", tools: "Tool" };
const SUB_W = 100;
const SUB_CIRCLE = 62;
// The name and detail under a square node
const LABEL_W = 150;
const LABEL_H = 36;

const AGENT_POS: Point = { x: 560, y: 120 };
const AGENT_CENTER: Point = { x: AGENT_POS.x + 210, y: AGENT_POS.y + 48 };
const DEFAULT_POS: Record<NodeId, Point> = {
  trigger: { x: 40, y: 126 },
  greeting: { x: 300, y: 126 },
  agent: AGENT_POS,
  decide: { x: 1070, y: 126 },
  lead: { x: 1250, y: 28 },
  reply: { x: 1250, y: 224 },
  ending: { x: 1420, y: 224 },
  // The agent's parts in a row under it
  ...(Object.fromEntries(SUBS.map((id, i) => [id, { x: AGENT_CENTER.x + (i - 3) * 112 - SUB_W / 2, y: 318 }])) as Record<"model" | "memory" | "instructions" | "knowledge" | "contact" | "website" | "tools", Point>),
};
const EDGES: { from: NodeId; to: NodeId; port?: "yes" | "no"; label?: string }[] = [
  { from: "trigger", to: "greeting" },
  { from: "greeting", to: "agent" },
  { from: "agent", to: "decide" },
  { from: "decide", to: "lead", port: "yes", label: "yes" },
  { from: "decide", to: "reply", port: "no", label: "no" },
  { from: "reply", to: "ending", label: "done" },
];
const LAYOUT_KEY = "dh_ai_workflow_layout_v2";
const CANVAS_H = 480;
// Where the AI Agent starts: the middle of the canvas, a little above centre (its parts hang below it)
const AGENT_AT_Y = 0.38;

const readLayout = (): Record<NodeId, Point> => {
  try {
    const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "null");
    if (saved && typeof saved === "object") return { ...DEFAULT_POS, ...saved };
  } catch {
    // no saved layout
  }
  return DEFAULT_POS;
};
const saveLayout = (pos: Record<NodeId, Point>) => {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(pos));
  } catch {
    // the layout just isn't remembered
  }
};

const isSub = (id: NodeId) => SUBS.includes(id);
const sizeOf = (id: NodeId) => MAIN_SIZE[id] ?? { w: SUB_W, h: SUB_CIRCLE };
// A node with its name below it: the space it takes on the canvas
const boxOf = (id: NodeId, at: Point) => {
  const { w, h } = sizeOf(id);
  if (id === "agent") return { x1: at.x, y1: at.y, x2: at.x + w, y2: at.y + h + 22 };
  const labelW = isSub(id) ? SUB_W : LABEL_W;
  return { x1: at.x + Math.min(0, (w - labelW) / 2), y1: at.y, x2: at.x + Math.max(w, (w + labelW) / 2), y2: at.y + h + LABEL_H };
};

// The zoom that shows every node with the AI Agent in the middle
const fitZoom = (layout: Record<NodeId, Point>, width: number) => {
  const pad = 28;
  const above = CANVAS_H * AGENT_AT_Y - pad;
  const below = CANVAS_H * (1 - AGENT_AT_Y) - 54; // the buttons at the bottom
  let z = 1.1;
  (Object.keys(layout) as NodeId[]).forEach((id) => {
    const b = boxOf(id, layout[id]);
    if (b.x1 < AGENT_CENTER.x) z = Math.min(z, (width / 2 - pad) / (AGENT_CENTER.x - b.x1));
    if (b.x2 > AGENT_CENTER.x) z = Math.min(z, (width / 2 - pad) / (b.x2 - AGENT_CENTER.x));
    if (b.y1 < AGENT_CENTER.y) z = Math.min(z, above / (AGENT_CENTER.y - b.y1));
    if (b.y2 > AGENT_CENTER.y) z = Math.min(z, below / (b.y2 - AGENT_CENTER.y));
  });
  return Math.max(0.35, z);
};

/* The logos and icons of what each step uses */
function DhLogo({ size }: { size: number }) {
  // Organic Mitra's face (Pandit Ji, as on the website)
  return <span aria-hidden="true" className="block overflow-hidden rounded-full" style={{ width: size * 1.1, height: size * 1.1, backgroundImage: "url(/organic-mitra-avatar.png)", backgroundSize: "cover", backgroundPosition: "55% 9%", backgroundRepeat: "no-repeat" }} />;
}

function WorkflowCanvas({
  data,
  settings,
  know,
  panel,
  flow,
  compact,
  onOpen,
  onTest,
}: {
  data: TrainingOverview | null;
  settings: ChatbotSettings | null;
  know: KnowledgeOverview | null;
  panel: Panel;
  flow: Flow;
  compact: boolean;
  onOpen: (p: Panel) => void;
  onTest: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Record<NodeId, Point>>(DEFAULT_POS);
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState<NodeId | null>(null);
  const dragRef = useRef<{ id: NodeId; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const posRef = useRef(pos);
  useEffect(() => {
    posRef.current = pos;
  });

  // The view follows the zoom, centred where the AI Agent starts (dragging a node never moves the canvas)
  const tx = width / 2 - AGENT_CENTER.x * zoom;
  const ty = CANVAS_H * AGENT_AT_Y - AGENT_CENTER.y * zoom;

  const items = data?.items ?? [];
  const active = (kind: "instruction" | "taught") => items.filter((i) => (kind === "instruction" ? i.kind === "instruction" : i.kind !== "instruction") && i.enabled).length;

  // What each node shows, and the settings it opens
  const nodes: Record<NodeId, { icon: ReactNode; title: string; detail: string; open?: Panel }> = {
    trigger: { icon: <PiChatCircleDotsFill size={40} color="#ff8a3d" />, title: "Chat message received", detail: "website chat, typed or spoken" },
    greeting: { icon: <PiHandWavingFill size={38} color="#fbbf24" />, title: "Greeting", detail: settings ? `“${short(settings.greeting.en.chat, 30)}”` : "welcome message", open: "greeting" },
    agent: { icon: <RiRobot2Line size={38} color="#f1f1f3" />, title: "Organic Mitra · AI Agent", detail: "Tools Agent · understands, searches what it knows and replies", open: "instructions" },
    decide: { icon: <TbArrowsSplit2 size={38} color="#34d399" />, title: "Wants a call back?", detail: "or immediate help" },
    lead: { icon: <PiUserCirclePlusFill size={40} color="#2dd4bf" />, title: "Lead to the team", detail: "saved in Contact Us" },
    reply: { icon: <PiPaperPlaneTiltFill size={36} color="#60a5fa" />, title: "Reply to visitor", detail: "text or voice, in their language" },
    ending: { icon: <PiSignOutBold size={36} color="#f87171" />, title: "Ending message", detail: settings ? `“${short(settings.ending.en, 28)}”` : "goodbye", open: "ending" },
    model: { icon: <BsOpenai size={28} color="#ffffff" />, title: "OpenAI Chat Model", detail: data?.model || "gpt-4.1-mini", open: "model" },
    memory: { icon: <SiMongodb size={28} color="#47A248" />, title: "Memory", detail: "last 16 messages · MongoDB" },
    instructions: { icon: <PiScrollFill size={28} color="#fbbf24" />, title: "Instructions", detail: `${active("instruction")} yours · ${know?.rules.length ?? 4} built-in`, open: "instructions" },
    knowledge: { icon: <PiBooksFill size={28} color="#a78bfa" />, title: "Knowledge", detail: `${active("taught")} yours · ${know?.basics.length ?? 0} built-in`, open: "knowledge" },
    contact: { icon: <PiPhoneCallFill size={27} color="#4ade80" />, title: "Contact details", detail: settings?.contact.phones[0] || "phone · email", open: "contact" },
    website: { icon: <DhLogo size={30} />, title: "Website", detail: `${know?.pages.length ?? 0} pages read`, open: "website" },
    tools: { icon: <PiWrenchFill size={27} color="#cbd5e1" />, title: "Tools", detail: "search · files · quote" },
  };

  const fit = useCallback((layout: Record<NodeId, Point>) => {
    const w = rootRef.current?.clientWidth;
    if (w) setZoom(fitZoom(layout, w));
  }, []);

  // The layout you left it in (this browser), then everything in view
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const layout = readLayout();
      setPos(layout);
      fit(layout);
    });
    return () => cancelAnimationFrame(frame);
  }, [fit]);

  // The canvas's width (it narrows when the test chat opens beside it): fit again
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const t = setTimeout(() => fit(posRef.current), 320);
    return () => clearTimeout(t);
  }, [compact, fit]);

  // Running now / done, for the test chat's steps
  const isActive = (id: NodeId) => flow.active === id || (flow.thinking && (id === "agent" || THINKERS.includes(id)));
  const isDone = (id: NodeId) => !isActive(id) && flow.done.includes(id);

  const zoomBy = useCallback((factor: number) => setZoom((z) => Math.min(1.8, Math.max(0.35, z * factor))), []);

  // Ctrl / ⌘ + scroll zooms (a plain scroll still scrolls the page)
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomBy]);

  /* Dragging moves one node, never the others and never off the canvas. A press that doesn't move is a click. */
  const startDrag = (e: ReactPointerEvent, id: NodeId) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const origin = posRef.current[id];
    dragRef.current = { id, sx: e.clientX, sy: e.clientY, ox: origin.x, oy: origin.y, moved: false };
    rootRef.current?.setPointerCapture(e.pointerId);
    setDragging(id);
  };

  const onMove = (e: ReactPointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    drag.moved = true;
    const id = drag.id;
    const { w, h } = sizeOf(id);
    // The part of the canvas in view, in canvas units
    const minX = -tx / zoom + 8;
    const minY = -ty / zoom + 8;
    const maxX = (width - tx) / zoom - w - 8;
    const maxY = (CANVAS_H - ty) / zoom - h - (isSub(id) ? LABEL_H : LABEL_H + 6);
    const x = Math.round(Math.min(maxX, Math.max(minX, drag.ox + dx / zoom)));
    const y = Math.round(Math.min(maxY, Math.max(minY, drag.oy + dy / zoom)));
    setPos((p) => ({ ...p, [id]: { x, y } }));
  };

  const endDrag = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(null);
    if (!drag) return;
    if (drag.moved) saveLayout(posRef.current);
    else if (nodes[drag.id].open) onOpen(nodes[drag.id].open as Panel);
  };

  const onKey = (e: ReactKeyboardEvent, id: NodeId) => {
    if ((e.key === "Enter" || e.key === " ") && nodes[id].open) {
      e.preventDefault();
      onOpen(nodes[id].open as Panel);
    }
  };

  const resetLayout = () => {
    setPos(DEFAULT_POS);
    saveLayout(DEFAULT_POS);
    fit(DEFAULT_POS);
  };

  // Connections: out of a node's right side into the next one's left; "yes" and "no" leave the decision separately
  const out = (id: NodeId, port?: "yes" | "no") => {
    const { w, h } = sizeOf(id);
    return { x: pos[id].x + w + 6, y: pos[id].y + (port === "yes" ? h * 0.3 : port === "no" ? h * 0.7 : h / 2) };
  };
  const into = (id: NodeId) => ({ x: pos[id].x - 2, y: pos[id].y + sizeOf(id).h / 2 });
  const curve = (a: Point, b: Point) => {
    const bend = Math.max(36, Math.abs(b.x - a.x) / 2);
    return `M${a.x},${a.y} C${a.x + bend},${a.y} ${b.x - bend},${b.y} ${b.x},${b.y}`;
  };
  const agentW = sizeOf("agent").w;
  const anchor = (i: number) => ({ x: pos.agent.x + 30 + (i * (agentW - 60)) / (SUBS.length - 1), y: pos.agent.y + sizeOf("agent").h });
  const subTop = (id: NodeId) => ({ x: pos[id].x + SUB_W / 2, y: pos[id].y });
  // From the agent down to a part (the line starts under its label), and the same line back up, for what flows in
  const drop = (a: Point, b: Point) => {
    const start = { x: a.x, y: a.y + 20 };
    const bend = Math.max(26, Math.abs(b.y - start.y) / 2);
    return { down: `M${start.x},${start.y} C${start.x},${start.y + bend} ${b.x},${b.y - bend} ${b.x},${b.y}`, up: `M${b.x},${b.y} C${b.x},${b.y - bend} ${start.x},${start.y + bend} ${start.x},${start.y}` };
  };

  // Glowing dots running along a connection, like data moving through it
  const pulses = (path: string, color: string, speed = 0.9) =>
    [0, 1, 2].map((i) => (
      <circle key={i} r="3.4" fill={color} filter="url(#wf-glow)">
        <animateMotion dur={`${speed}s`} begin={`-${(i * speed) / 3}s`} repeatCount="indefinite" path={path} />
      </circle>
    ));

  return (
    <div
      ref={rootRef}
      className="relative select-none overflow-hidden rounded-[12px] border border-[#1f1f22]"
      style={{
        height: CANVAS_H,
        backgroundColor: C.canvas,
        backgroundImage: `radial-gradient(${C.dots} 1.2px, transparent 1.2px)`,
        backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
        backgroundPosition: `${tx}px ${ty}px`,
        touchAction: "none",
      }}
      onPointerMove={onMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <style>{`
        @keyframes wfDash { to { stroke-dashoffset: -24; } }
        .wf-flow { stroke-dasharray: 7 5; animation: wfDash .55s linear infinite; }
        @keyframes wfSpin { from { transform: translate(-50%, -50%) rotate(0deg); } to { transform: translate(-50%, -50%) rotate(360deg); } }
        .wf-spin { animation: wfSpin 1.4s linear infinite; }
        @keyframes wfGlow { 0%, 100% { box-shadow: 0 0 0 0 rgba(74,222,128,.45), 0 0 18px rgba(74,222,128,.25); } 60% { box-shadow: 0 0 0 10px rgba(74,222,128,0), 0 0 28px rgba(74,222,128,.35); } }
        .wf-glow { animation: wfGlow 1.2s ease-out infinite; }
        @keyframes wfIn { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; } }
        .wf-in { animation: wfIn .35s ease-out both; }
      `}</style>

      {width > 0 && (
        <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${tx}px, ${ty}px) scale(${zoom})` }}>
          <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width="1" height="1" aria-hidden="true">
            <defs>
              <marker id="wf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" fill={C.edge} />
              </marker>
              <marker id="wf-arrow-run" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" fill={C.run} />
              </marker>
              <marker id="wf-arrow-done" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" fill={C.done} />
              </marker>
              <filter id="wf-glow" x="-200%" y="-200%" width="500%" height="500%">
                <feGaussianBlur stdDeviation="2.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {EDGES.map(({ from, to, port, label }) => {
              const a = out(from, port);
              const b = into(to);
              const path = curve(a, b);
              const running = flow.from === from && flow.active === to;
              const ran = !running && flow.done.includes(from) && (flow.done.includes(to) || flow.active === to);
              return (
                <g key={`${from}-${to}`}>
                  {running && <path d={path} fill="none" stroke={C.run} strokeOpacity="0.25" strokeWidth={9} />}
                  <path
                    d={path}
                    fill="none"
                    stroke={running ? C.run : ran ? C.done : C.edge}
                    strokeWidth={running ? 2.6 : ran ? 2.2 : 1.8}
                    className={running ? "wf-flow" : ""}
                    markerEnd={running ? "url(#wf-arrow-run)" : ran ? "url(#wf-arrow-done)" : "url(#wf-arrow)"}
                  />
                  {running && pulses(path, "#dcfce7")}
                  {label && (
                    // Clear of the line: "yes" and "no" above it as they leave, "done" under it ("1 item" goes above)
                    <text x={a.x + 12} y={a.y + (port ? -7 : 15)} fontSize="9.5" fontWeight="700" fill={ran || running ? C.run : C.muted}>
                      {label}
                    </text>
                  )}
                  {/* n8n shows what went through a connection after a run */}
                  {ran && (
                    // Above a straight line; beside one that bends up or down
                    <text
                      className="wf-in"
                      x={(a.x + b.x) / 2 + (Math.abs(b.y - a.y) > 30 ? 9 : 0)}
                      y={(a.y + b.y) / 2 + (Math.abs(b.y - a.y) > 30 ? 3 : -8)}
                      textAnchor={Math.abs(b.y - a.y) > 30 ? "start" : "middle"}
                      fontSize="9"
                      fontWeight="600"
                      fill="#86efac"
                    >
                      1 item
                    </text>
                  )}
                </g>
              );
            })}

            {SUBS.map((id, i) => {
              const a = anchor(i);
              const { down, up } = drop(a, subTop(id));
              const on = isActive(id);
              const ran = isDone(id);
              return (
                <g key={id}>
                  {on && <path d={down} fill="none" stroke={C.run} strokeOpacity="0.22" strokeWidth={8} />}
                  <path d={down} fill="none" stroke={on ? C.run : ran ? C.done : C.edge} strokeWidth={on ? 2.4 : 1.6} strokeDasharray="5 4" className={on ? "wf-flow" : ""} />
                  {/* What the part gives flows up into the agent */}
                  {on && pulses(up, "#bbf7d0", 1.1)}
                  <rect x={a.x - 5} y={a.y - 5} width="10" height="10" fill={on ? C.run : ran ? C.done : C.edge} transform={`rotate(45 ${a.x} ${a.y})`} />
                  <text x={a.x} y={a.y + 16} textAnchor="middle" fontSize="8.5" fontWeight="600" fill={on || ran ? "#86efac" : C.muted}>
                    {SUB_LABEL[id]}
                  </text>
                </g>
              );
            })}
          </svg>

          {(Object.keys(MAIN_SIZE) as NodeId[]).map((id) => {
            const n = nodes[id];
            const { w, h } = sizeOf(id);
            const isOpen = n.open && n.open === panel;
            const agent = id === "agent";
            const on = isActive(id);
            const ran = isDone(id);
            const radius = id === "trigger" ? "42px 10px 10px 42px" : "10px";
            return (
              <div key={id} className="group absolute" style={{ left: pos[id].x, top: pos[id].y, width: w }}>
                <div
                  role={n.open ? "button" : undefined}
                  tabIndex={n.open ? 0 : undefined}
                  aria-label={n.title}
                  onKeyDown={(e) => onKey(e, id)}
                  onPointerDown={(e) => startDrag(e, id)}
                  className={`relative flex items-center transition-[box-shadow,border-color] ${agent ? "gap-[12px] px-[16px]" : "justify-center"} ${dragging === id ? "cursor-grabbing" : "cursor-grab"
                    } ${on ? "wf-glow" : ""}`}
                  style={{
                    width: w,
                    height: h,
                    borderRadius: radius,
                    background: C.node,
                    border: `2px solid ${on ? C.run : ran ? C.done : isOpen ? C.open : agent ? "#8d8e96" : C.border}`,
                    boxShadow: dragging === id ? "0 18px 30px -12px rgba(0,0,0,.7)" : isOpen && !on ? "0 0 0 4px rgba(47,138,76,.22)" : "0 6px 14px -8px rgba(0,0,0,.6)",
                  }}
                >
                  {/* Working now: a light runs round the border */}
                  {on && (
                    <span className="pointer-events-none absolute -inset-[3px] -z-10 overflow-hidden" style={{ borderRadius: radius }}>
                      <span className="wf-spin absolute left-1/2 top-1/2 aspect-square w-[300%]" style={{ background: `conic-gradient(from 0deg, transparent 0 62%, ${C.run} 80%, #ffffff 86%, transparent 92%)` }} />
                    </span>
                  )}
                  <span className="relative grid shrink-0 place-items-center">{n.icon}</span>
                  {agent && (
                    <span className="min-w-0">
                      <span className="block text-[14px] font-bold leading-[1.2]" style={{ color: C.text }}>
                        {n.title}
                      </span>
                      <span className="mt-[2px] block text-[9.5px] leading-[1.3]" style={{ color: C.muted }}>
                        {flow.thinking ? "Thinking… asking the model, memory and rules" : n.detail}
                      </span>
                    </span>
                  )}
                  {/* The run went through it: a green tick, bottom right (like n8n) */}
                  {(ran || on) && (
                    <span className="absolute bottom-[4px] right-[5px]">
                      {on ? <Loader2 className="h-[13px] w-[13px] animate-spin" style={{ color: C.run }} /> : <Check className="wf-in h-[14px] w-[14px]" strokeWidth={3} style={{ color: C.done }} />}
                    </span>
                  )}
                  {id === "trigger" && <PiLightningFill className="absolute -left-[22px] top-1/2 -translate-y-1/2" size={15} color="#ff6d5a" />}
                  {/* Connection points: in on the left (a bar), out on the right (a dot) */}
                  {id !== "trigger" && <span className="absolute -left-[5px] top-1/2 h-[16px] w-[7px] -translate-y-1/2 rounded-[2px]" style={{ background: on || ran ? C.done : C.edge }} />}
                  {id === "decide" ? (
                    <>
                      <span className="absolute -right-[7px] top-[30%] h-[12px] w-[12px] -translate-y-1/2 rounded-full" style={{ background: on || ran ? C.done : C.edge }} />
                      <span className="absolute -right-[7px] top-[70%] h-[12px] w-[12px] -translate-y-1/2 rounded-full" style={{ background: on || ran ? C.done : C.edge }} />
                    </>
                  ) : (
                    <span className="absolute -right-[7px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 rounded-full" style={{ background: on || ran ? C.done : C.edge }} />
                  )}
                  {n.open && (
                    <span className="pointer-events-none absolute -top-[22px] left-1/2 hidden -translate-x-1/2 items-center gap-[3px] whitespace-nowrap rounded-[6px] bg-[#1f1f22] px-[7px] py-[2px] text-[8.5px] font-semibold text-white ring-1 ring-white/10 group-hover:flex">
                      <Pencil className="h-[9px] w-[9px]" /> Click to edit
                    </span>
                  )}
                </div>
                {!agent && (
                  <div className="pointer-events-none absolute left-1/2 top-full mt-[6px] -translate-x-1/2 text-center" style={{ width: LABEL_W }}>
                    <span className="block text-[11px] font-bold leading-[1.2]" style={{ color: C.text }}>
                      {n.title}
                    </span>
                    <span className="mt-[1px] block text-[8.5px] leading-[1.25]" style={{ color: C.muted }}>
                      {n.detail}
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          {SUBS.map((id) => {
            const n = nodes[id];
            const isOpen = n.open && n.open === panel;
            const on = isActive(id);
            const ran = isDone(id);
            return (
              <div
                key={id}
                role={n.open ? "button" : undefined}
                tabIndex={n.open ? 0 : undefined}
                aria-label={n.title}
                onKeyDown={(e) => onKey(e, id)}
                onPointerDown={(e) => startDrag(e, id)}
                className={`group absolute flex flex-col items-center text-center ${dragging === id ? "cursor-grabbing" : "cursor-grab"}`}
                style={{ left: pos[id].x, top: pos[id].y, width: SUB_W }}
              >
                <span
                  className={`relative grid place-items-center rounded-full transition-[border-color,box-shadow] ${on ? "wf-glow" : ""}`}
                  style={{
                    width: SUB_CIRCLE,
                    height: SUB_CIRCLE,
                    background: C.node,
                    border: `2px solid ${on ? C.run : ran ? C.done : isOpen ? C.open : C.border}`,
                    boxShadow: isOpen && !on ? "0 0 0 4px rgba(47,138,76,.22)" : "0 6px 14px -8px rgba(0,0,0,.6)",
                  }}
                >
                  {on && (
                    <span className="pointer-events-none absolute -inset-[3px] -z-10 overflow-hidden rounded-full">
                      <span className="wf-spin absolute left-1/2 top-1/2 aspect-square w-[300%]" style={{ background: `conic-gradient(from 0deg, transparent 0 62%, ${C.run} 80%, #ffffff 86%, transparent 92%)` }} />
                    </span>
                  )}
                  {n.icon}
                  {(ran || on) && (
                    <span className="absolute -bottom-[2px] -right-[2px] grid h-[17px] w-[17px] place-items-center rounded-full" style={{ background: on ? C.node : C.done, border: `1.5px solid ${on ? C.run : C.done}` }}>
                      {on ? <Loader2 className="h-[10px] w-[10px] animate-spin" style={{ color: C.run }} /> : <Check className="h-[10px] w-[10px] text-white" strokeWidth={3} />}
                    </span>
                  )}
                  {/* The connection point on top */}
                  <span className="absolute -top-[5px] left-1/2 h-[9px] w-[9px] -translate-x-1/2 rotate-45" style={{ background: on || ran ? C.done : C.edge }} />
                </span>
                <span className="mt-[6px] text-[10.5px] font-bold leading-[1.2]" style={{ color: isOpen ? "#fdba74" : C.text }}>
                  {n.title}
                </span>
                <span className="text-[8.5px] leading-[1.25]" style={{ color: C.muted }}>
                  {n.detail}
                </span>
                {n.open && (
                  <span className="pointer-events-none absolute -top-[22px] left-1/2 hidden -translate-x-1/2 items-center gap-[3px] whitespace-nowrap rounded-[6px] bg-[#1f1f22] px-[7px] py-[2px] text-[8.5px] font-semibold text-white ring-1 ring-white/10 group-hover:flex">
                    <Pencil className="h-[9px] w-[9px]" /> Click to edit
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Top: the workflow's name, like n8n */}
      <div className="pointer-events-none absolute left-[12px] top-[10px] flex items-center gap-[7px] rounded-[9px] bg-[#1f1f22]/90 px-[10px] py-[5px] ring-1 ring-white/10">
        <BrainCircuit className="h-[13px] w-[13px] text-[#2f8a4c]" />
        <span className="text-[10px] font-bold text-white">Organic Mitra · Website chat</span>
        <span className="flex items-center gap-[4px] rounded-full bg-[#22c55e]/15 px-[7px] py-[1px] text-[8px] font-bold text-[#4ade80]">
          <span className={`h-[5px] w-[5px] rounded-full bg-[#4ade80] ${flow.active || flow.thinking ? "animate-ping" : ""}`} /> {flow.active || flow.thinking ? "Running" : "Active"}
        </span>
      </div>
      <div className="pointer-events-none absolute right-[12px] top-[10px] hidden items-center gap-[5px] rounded-[9px] bg-[#1f1f22]/90 px-[10px] py-[5px] text-[8.5px] text-[#a3a3ab] ring-1 ring-white/10 md:flex">
        <Hand className="h-[11px] w-[11px]" /> Drag any node to move it · click to edit · Ctrl + scroll to zoom
      </div>

      {/* Bottom left: zoom controls */}
      <div className="absolute bottom-[12px] left-[12px] flex gap-[4px]" onPointerDown={(e) => e.stopPropagation()}>
        <CanvasButton label="Fit to view" onClick={() => fit(pos)}>
          <Maximize className="h-[13px] w-[13px]" />
        </CanvasButton>
        <CanvasButton label="Zoom in" onClick={() => zoomBy(1.2)}>
          <ZoomIn className="h-[13px] w-[13px]" />
        </CanvasButton>
        <CanvasButton label="Zoom out" onClick={() => zoomBy(1 / 1.2)}>
          <ZoomOut className="h-[13px] w-[13px]" />
        </CanvasButton>
        <CanvasButton label="Reset layout" onClick={resetLayout}>
          <RotateCcw className="h-[13px] w-[13px]" />
        </CanvasButton>
        <span className="ml-[4px] self-center rounded-[6px] bg-[#1f1f22]/90 px-[6px] py-[2px] text-[8.5px] font-semibold text-[#a3a3ab] ring-1 ring-white/10">{Math.round(zoom * 100)}%</span>
      </div>

      {/* Bottom centre: chat with it, like n8n */}
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onTest}
        className="absolute bottom-[12px] left-1/2 flex h-[30px] -translate-x-1/2 items-center gap-[5px] rounded-[8px] bg-[#2f8a4c] px-[14px] text-[10px] font-bold text-white shadow-[0_4px_14px_rgba(47,138,76,0.45)] transition hover:bg-[#15633a]"
      >
        <MessageCircle className="h-[13px] w-[13px]" /> Chat
      </button>
    </div>
  );
}

function CanvasButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className="grid h-[30px] w-[30px] place-items-center rounded-[8px] bg-[#1f1f22]/90 text-[#c4c4cc] ring-1 ring-white/10 transition hover:text-white hover:ring-white/30">
      {children}
    </button>
  );
}

/* ───────────────────────── Greeting ───────────────────────── */

const GREETING_FIELDS: { key: keyof GreetingLines; label: string; hint: string; rows: number }[] = [
  { key: "title", label: "Title", hint: "bold line above the welcome in the chat window", rows: 1 },
  { key: "chat", label: "Chat welcome", hint: "shown when someone opens the typed chat", rows: 2 },
  { key: "call", label: "Spoken welcome", hint: "the welcome as Organic Mitra says it aloud, when voice replies are on", rows: 2 },
  { key: "again", label: "Welcome back (chat)", hint: "for a visitor whose name we know; {name} becomes their name", rows: 2 },
  { key: "callAgain", label: "Welcome back (spoken)", hint: "the same, said aloud; {name} becomes their name", rows: 2 },
];

function GreetingPanel({ settings, run }: { settings: ChatbotSettings; run: Run }) {
  const [lines, setLines] = useState(settings.greeting);
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(lines) !== JSON.stringify(settings.greeting);

  const set = (key: keyof GreetingLines, value: string) => setLines((prev) => ({ ...prev, [lang]: { ...prev[lang], [key]: value } }));

  return (
    <div className="grid gap-[14px] lg:grid-cols-[1fr_minmax(0,360px)]">
      <Card icon={<PartyPopper className="h-[14px] w-[14px]" />} title="Greeting" hint="What Organic Mitra says first. The chat writes Hindi in Roman letters (Hinglish), the way people type it.">
        <SavedBadge saved={settings.saved.greeting} settings={settings} />
        <div>
          <LangSwitch lang={lang} onChange={setLang} />
        </div>
        <div className="mt-[10px] flex flex-col gap-[10px]">
          {GREETING_FIELDS.map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint}>
              <textarea value={lines[lang][f.key]} onChange={(e) => set(f.key, e.target.value)} rows={f.rows} maxLength={600} className={`${inputCls} h-auto resize-y py-[8px] leading-[1.5]`} />
            </Field>
          ))}
        </div>
        <SaveRow
          busy={busy}
          changed={changed}
          onSave={async () => {
            setBusy(true);
            await run(() => chatTrainingApi.saveSettings({ greeting: lines }), "Greeting saved");
            setBusy(false);
          }}
          onReset={
            settings.saved.greeting
              ? async () => {
                if (!(await askFirst({ title: "Go back to the built-in greeting?", text: "The greeting saved here (English and Hindi) is replaced by Organic Mitra's built-in one.", confirm: "Reset" }))) return;
                setBusy(true);
                await run(() => chatTrainingApi.saveSettings({ greeting: null }), "Greeting reset");
                setLines(settings.defaults.greeting);
                setBusy(false);
              }
              : undefined
          }
        />
      </Card>
      <Preview title="Preview" lines={[{ bold: lines[lang].title, text: lines[lang].chat }, { text: lines[lang].again.split("{name}").join("Priya") }]} />
    </div>
  );
}

/* ───────────────────────── Ending message ───────────────────────── */

function EndingPanel({ settings, run }: { settings: ChatbotSettings; run: Run }) {
  const [lines, setLines] = useState(settings.ending);
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(lines) !== JSON.stringify(settings.ending);

  return (
    <div className="grid gap-[14px] lg:grid-cols-[1fr_minmax(0,360px)]">
      <Card icon={<LogOut className="h-[14px] w-[14px]" />} title="Ending message" hint="Said when the visitor is done (“thanks, that's all”), in the chat and on calls; {name} becomes their name. In other languages Organic Mitra says the same in that language.">
        <SavedBadge saved={settings.saved.ending} settings={settings} />
        <div className="flex flex-col gap-[10px]">
          <Field label="English" hint="">
            <textarea value={lines.en} onChange={(e) => setLines({ ...lines, en: e.target.value })} rows={2} maxLength={600} className={`${inputCls} h-auto resize-y py-[8px] leading-[1.5]`} />
          </Field>
          <Field label="Hindi (Hinglish)" hint="">
            <textarea value={lines.hi} onChange={(e) => setLines({ ...lines, hi: e.target.value })} rows={2} maxLength={600} className={`${inputCls} h-auto resize-y py-[8px] leading-[1.5]`} />
          </Field>
        </div>
        <SaveRow
          busy={busy}
          changed={changed}
          onSave={async () => {
            setBusy(true);
            await run(() => chatTrainingApi.saveSettings({ ending: lines }), "Ending message saved");
            setBusy(false);
          }}
          onReset={
            settings.saved.ending
              ? async () => {
                if (!(await askFirst({ title: "Go back to the built-in ending message?", text: "The ending saved here (English and Hindi) is replaced by Organic Mitra's built-in one.", confirm: "Reset" }))) return;
                setBusy(true);
                await run(() => chatTrainingApi.saveSettings({ ending: null }), "Ending message reset");
                setLines(settings.defaults.ending);
                setBusy(false);
              }
              : undefined
          }
        />
      </Card>
      <Preview title="Preview" lines={[{ text: lines.en }, { text: lines.hi }]} />
    </div>
  );
}

/* ───────────────────────── Warning messages ───────────────────────── */

/* Only the words of the warnings for abusive language: counting them, blocking the chat and ending the call stay in code */
const WARNING_FIELDS: { key: keyof WarningLines; label: string; hint: string }[] = [
  { key: "first", label: "1st warning", hint: "the first time they use abusive words" },
  { key: "second", label: "2nd warning", hint: "the second time" },
  { key: "third", label: "3rd (final) warning · chat", hint: "website chat and its call: the chat would be closed for 24 hours" },
  { key: "thirdCall", label: "3rd (final) warning · phone call", hint: "on a phone call: the call would be ended" },
  { key: "blocked", label: "Chat blocked (24 hours)", hint: "abusive again after the 3rd warning: the chat closes for a day, every time, then opens by itself" },
  { key: "blockedForever", label: "Chat blocked (until the team opens it)", hint: "when the team has blocked them (Chat Visitors → Block)" },
  { key: "callEnded", label: "Phone call ended", hint: "abusive again after the 3rd warning on a phone call: the call ends" },
  { key: "apology", label: "Reply to “sorry”", hint: "when they apologise after a warning" },
];

// A backend from before 26 Nov 2026 sends no warning lines: say so instead of breaking the page
function WarningsPanel({ settings, run }: { settings: ChatbotSettings; run: Run }) {
  if (!settings.warnings?.en || !settings.warnings?.hi || !settings.defaults?.warnings)
    return <Empty icon={<ShieldAlert className="h-[22px] w-[22px]" />} text="The backend doesn't have Warning messages yet" hint="Restart (or redeploy) the backend with the latest code, then refresh this page." />;
  return <WarningsEditor settings={settings} run={run} />;
}

function WarningsEditor({ settings, run }: { settings: ChatbotSettings; run: Run }) {
  const [lines, setLines] = useState(settings.warnings);
  const [lang, setLang] = useState<"en" | "hi">("hi");
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(lines) !== JSON.stringify(settings.warnings);
  const set = (key: keyof WarningLines, value: string) => setLines((prev) => ({ ...prev, [lang]: { ...prev[lang], [key]: value } }));
  const asSaid = (line: string) => line.split("{name}").join("Priya");

  return (
    <div className="grid gap-[14px] lg:grid-cols-[1fr_minmax(0,360px)]">
      <Card
        icon={<ShieldAlert className="h-[14px] w-[14px]" />}
        title="Warning messages"
        hint="What Organic Mitra says when someone uses abusive words — in the chat, the website's filter, website calls and phone calls. Only the words change here: counting the warnings, blocking the chat and ending the call work as before. {name} becomes their name (left out when we don't know it). An empty line goes back to the built-in one."
      >
        <SavedBadge saved={settings.saved.warnings} settings={settings} />
        <div>
          <LangSwitch lang={lang} onChange={setLang} />
        </div>
        <div className="mt-[10px] flex flex-col gap-[10px]">
          {WARNING_FIELDS.map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint}>
              <textarea value={lines[lang][f.key]} onChange={(e) => set(f.key, e.target.value)} rows={3} maxLength={1200} className={`${inputCls} h-auto resize-y py-[8px] leading-[1.5]`} />
            </Field>
          ))}
        </div>
        <SaveRow
          busy={busy}
          changed={changed}
          onSave={async () => {
            setBusy(true);
            await run(() => chatTrainingApi.saveSettings({ warnings: lines }), "Warning messages saved");
            setBusy(false);
          }}
          onReset={
            settings.saved.warnings
              ? async () => {
                if (!(await askFirst({ title: "Go back to the built-in warning messages?", text: "The warning lines saved here (English and Hindi) are replaced by Organic Mitra's built-in ones.", confirm: "Reset" }))) return;
                setBusy(true);
                await run(() => chatTrainingApi.saveSettings({ warnings: null }), "Warning messages reset");
                setLines(settings.defaults.warnings);
                setBusy(false);
              }
              : undefined
          }
        />
      </Card>
      <Preview
        title="Preview"
        lines={[
          { text: `⚠️ ${asSaid(lines[lang].first)}` },
          { text: `⚠️ ${asSaid(lines[lang].second)}` },
          { text: `⚠️ ${asSaid(lines[lang].third)}` },
          { text: asSaid(lines[lang].blocked) },
        ]}
      />
    </div>
  );
}

/* ───────────────────────── Contact details ───────────────────────── */

function ContactPanel({ settings, run }: { settings: ChatbotSettings; run: Run }) {
  const [c, setC] = useState<ContactDetails>(settings.contact);
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(c) !== JSON.stringify(settings.contact) || !settings.saved.contact;

  const listField = (key: "phones" | "emails", icon: ReactNode, placeholder: string) => (
    <div className="flex flex-col gap-[6px]">
      {c[key].map((value, i) => (
        <div key={i} className="flex items-center gap-[6px]">
          <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[8px] bg-[#ebf6ee] text-[#166b40]">{icon}</span>
          <input value={value} onChange={(e) => setC({ ...c, [key]: c[key].map((v, j) => (j === i ? e.target.value : v)) })} placeholder={placeholder} className={inputCls} />
          <button
            type="button"
            onClick={() => setC({ ...c, [key]: c[key].filter((_, j) => j !== i) })}
            aria-label="Remove"
            className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[8px] text-[#94a3b8] ring-1 ring-[#e2e8f0] hover:text-red-600"
          >
            <X className="h-[13px] w-[13px]" />
          </button>
        </div>
      ))}
      {c[key].length < 6 && (
        <button type="button" onClick={() => setC({ ...c, [key]: [...c[key], ""] })} className={`${ghostBtn} w-fit`}>
          <Plus className="h-[11px] w-[11px]" /> Add {key === "phones" ? "phone number" : "email"}
        </button>
      )}
    </div>
  );

  return (
    <Card
      icon={<Phone className="h-[14px] w-[14px]" />}
      title="Contact details"
      hint="What Organic Mitra gives when someone asks how to reach us. The first phone and email are also in its “please call us” lines. Filled in from the website's Contact page until you save your own."
    >
      <SavedBadge saved={settings.saved.contact} settings={settings} unsavedText="From the website's Contact page (not saved here yet)" />
      <div className="grid gap-[12px] lg:grid-cols-2">
        <Field label="Phone numbers" hint="">
          {listField("phones", <Phone className="h-[13px] w-[13px]" />, "+91 98765 43210")}
        </Field>
        <Field label="Email addresses" hint="">
          {listField("emails", <Mail className="h-[13px] w-[13px]" />, "info@bharatorganicexpo.com")}
        </Field>
        <Field label="WhatsApp number" hint="">
          <IconInput icon={<MessageCircle className="h-[13px] w-[13px]" />} value={c.whatsapp} onChange={(v) => setC({ ...c, whatsapp: v })} placeholder="+91 98765 43210" />
        </Field>
        <Field label="Website" hint="">
          <IconInput icon={<LinkIcon className="h-[13px] w-[13px]" />} value={c.website} onChange={(v) => setC({ ...c, website: v })} placeholder="https://mokshavoyage.vaidhyashala.in" />
        </Field>
        <Field label="Address" hint="">
          <div className="flex gap-[6px]">
            <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[8px] bg-[#ebf6ee] text-[#166b40]">
              <MapPin className="h-[13px] w-[13px]" />
            </span>
            <textarea value={c.address} onChange={(e) => setC({ ...c, address: e.target.value })} rows={3} maxLength={400} className={`${inputCls} h-auto resize-y py-[8px] leading-[1.5]`} />
          </div>
        </Field>
        <Field label="Working hours" hint="">
          <IconInput icon={<Clock className="h-[13px] w-[13px]" />} value={c.hours} onChange={(v) => setC({ ...c, hours: v })} placeholder="Monday – Saturday: 9:00 AM – 6:00 PM. Sunday: Closed" />
        </Field>
      </div>
      <SaveRow
        busy={busy}
        changed={changed}
        onSave={async () => {
          setBusy(true);
          await run(() => chatTrainingApi.saveSettings({ contact: c }), "Contact details saved");
          setBusy(false);
        }}
        onReset={
          settings.saved.contact
            ? async () => {
              if (!(await askFirst({ title: "Use the website's contact details again?", text: "The details saved here are replaced by the website Contact page's.", confirm: "Reset" }))) return;
              setBusy(true);
              await run(() => chatTrainingApi.saveSettings({ contact: null }), "Contact details reset");
              setC(settings.defaults.contact);
              setBusy(false);
            }
            : undefined
        }
      />
    </Card>
  );
}

/* ───────────────────────── Knowledge: what it knows, and what you teach it ───────────────────────── */

function KnowledgePanel({ items, know, run, onWebsite }: { items: TrainingItem[]; know: KnowledgeOverview; run: Run; onWebsite: () => void }) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [always, setAlways] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileTitle, setFileTitle] = useState("");
  const [fileAlways, setFileAlways] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const addNote = async () => {
    if (!content.trim()) return;
    setBusy(true);
    const ok = await run(() => chatTrainingApi.add({ kind: "note", title, content, always }), "Note learned");
    setBusy(false);
    if (ok) {
      setTitle("");
      setContent("");
      setAlways(false);
    }
  };

  const upload = async () => {
    if (!file) return;
    setUploading(true);
    const ok = await run(() => chatTrainingApi.upload(file, fileTitle, fileAlways), `${file.name} learned`);
    setUploading(false);
    if (ok) {
      setFile(null);
      setFileTitle("");
      setFileAlways(false);
    }
  };

  return (
    <div className="flex flex-col gap-[16px]">
      {/* Already known */}
      <section>
        <SectionTitle icon={<BookOpen className="h-[13px] w-[13px]" />} title="What Organic Mitra already knows" hint="Built in, and read from the website by itself. To change it, change the website, or add your own note below (yours come on top)." />
        <div className="grid gap-[8px] xl:grid-cols-2">
          {basicsByPage(know.basics).map((b) => (
            <Expandable key={`${b.url}|${b.title}`} icon={<Sparkles className="h-[14px] w-[14px]" />} title={b.title} meta={b.url ? `from ${b.url}` : "always known"} text={b.text} />
          ))}
        </div>
        <div className="mt-[10px] grid gap-[10px] lg:grid-cols-2">
          <div className="rounded-[12px] bg-[#f8fafc] p-[12px] ring-1 ring-[#e6ebf2]">
            <p className="mb-[7px] text-[9.5px] font-bold text-[#15633a]">Our services ({know.services.length})</p>
            <div className="flex flex-wrap gap-[5px]">
              {know.services.map((s) => (
                <span key={s} className="rounded-full bg-white px-[9px] py-[3px] text-[9px] font-semibold text-[#166b40] ring-1 ring-[#dbe4f3]">
                  {s}
                </span>
              ))}
            </div>
          </div>
          <div className="rounded-[12px] bg-[#f8fafc] p-[12px] ring-1 ring-[#e6ebf2]">
            <p className="mb-[7px] text-[9.5px] font-bold text-[#15633a]">PDFs it can send ({know.documents.length})</p>
            {know.documents.length ? (
              <ul className="flex flex-col gap-[4px]">
                {know.documents.map((d) => (
                  <li key={d.title} className="flex items-center gap-[6px] text-[9.5px] text-[#334155]">
                    <FileText className="h-[12px] w-[12px] shrink-0 text-red-500" />
                    <span className="truncate">{d.title}</span>
                    <span className="shrink-0 text-[8.5px] text-[#94a3b8]">{[d.category, d.fileSize].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[9px] text-[#94a3b8]">None yet (Content → Downloads)</p>
            )}
            <button type="button" onClick={onWebsite} className="mt-[8px] flex items-center gap-[3px] text-[9px] font-bold text-[#15633a] hover:underline">
              And {know.pages.length} website pages it has read <ChevronRight className="h-[11px] w-[11px]" />
            </button>
          </div>
        </div>
      </section>

      {/* Taught by you */}
      <section>
        <SectionTitle icon={<NotebookPen className="h-[13px] w-[13px]" />} title="Taught by you" hint="Notes and files Organic Mitra answers from, on top of the website." />
        <div className="grid gap-[14px] lg:grid-cols-2">
          <Card icon={<NotebookPen className="h-[14px] w-[14px]" />} title="Write a note" hint="Packages, rituals, cities served, policies, anything about Bharat Organic Expo.">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title, e.g. Stall rates for 2027" maxLength={120} className={inputCls} />
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={6}
              maxLength={20000}
              placeholder="e.g. Shell scheme stalls come in 9 and 18 sq m; the sales team shares the rate and the available spaces on a call."
              className={`${inputCls} mt-[8px] h-auto resize-y py-[8px] leading-[1.5]`}
            />
            <AlwaysToggle checked={always} onChange={setAlways} />
            <button type="button" onClick={addNote} disabled={busy || !content.trim()} className={`${primaryBtn} mt-[10px] w-full`}>
              {busy ? <Loader2 className="h-[13px] w-[13px] animate-spin" /> : <Plus className="h-[13px] w-[13px]" />} Teach this note
            </button>
          </Card>

          <Card icon={<FileUp className="h-[14px] w-[14px]" />} title="Upload a file" hint="PDF, Word (.docx), .txt, .md or .csv, up to 20 MB. Its text is read once and Organic Mitra answers from it.">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) setFile(dropped);
              }}
              className="flex w-full flex-col items-center justify-center gap-[6px] rounded-[10px] border-2 border-dashed border-[#cbd5e1] bg-[#f8fafc] px-[12px] py-[18px] text-center transition hover:border-[#166b40]/50"
            >
              <FileUp className="h-[22px] w-[22px] text-[#166b40]" />
              {file ? (
                <>
                  <span className="text-[10px] font-bold text-[#15633a]">{file.name}</span>
                  <span className="text-[8.5px] text-[#64748b]">{fileSize(file.size)} · click to choose another</span>
                </>
              ) : (
                <>
                  <span className="text-[10px] font-bold text-[#15633a]">Drop a file here, or click to choose</span>
                  <span className="text-[8.5px] text-[#64748b]">Company profile, price list, project details, policies…</span>
                </>
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,.txt,.md,.csv,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/csv"
              className="hidden"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
            <input value={fileTitle} onChange={(e) => setFileTitle(e.target.value)} placeholder="Title (optional: the file's name is used)" maxLength={120} className={`${inputCls} mt-[8px]`} />
            <AlwaysToggle checked={fileAlways} onChange={setFileAlways} />
            <button type="button" onClick={upload} disabled={uploading || !file} className={`${primaryBtn} mt-[10px] w-full`}>
              {uploading ? <Loader2 className="h-[13px] w-[13px] animate-spin" /> : <Sparkles className="h-[13px] w-[13px]" />}
              {uploading ? "Reading and learning…" : "Upload and teach"}
            </button>
          </Card>
        </div>

        <div className="mt-[10px]">
          {items.length === 0 ? (
            <Empty icon={<NotebookPen className="h-[22px] w-[22px]" />} text="Nothing taught yet" hint="Write a note or upload a PDF: Organic Mitra starts using it straight away." />
          ) : (
            <div className="grid gap-[8px] xl:grid-cols-2">
              {items.map((item) => (
                <ItemCard key={item._id} item={item} run={run} />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

// A long page comes in several passages with the same title: one card per page, its passages joined
const basicsByPage = (basics: KnowledgeOverview["basics"]) => {
  const pages = new Map<string, KnowledgeOverview["basics"][number]>();
  for (const b of basics) {
    const key = `${b.url}|${b.title}`;
    const page = pages.get(key);
    pages.set(key, page ? { ...page, text: `${page.text}\n\n${b.text}` } : { ...b });
  }
  return [...pages.values()];
};

function AlwaysToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="mt-[8px] flex cursor-pointer items-start gap-[7px] rounded-[8px] bg-[#fff7f0] px-[9px] py-[7px] ring-1 ring-[#fcd3b5]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-[1px] h-[13px] w-[13px] accent-[#2f8a4c]" />
      <span className="text-[9px] leading-[1.4] text-[#7c2d12]">
        <b>Always remember</b>: for short, important facts (an offer, a phone number). Off: it is found by search when a visitor asks about it, best for long text and files.
      </span>
    </label>
  );
}

/* ───────────────────────── Instructions ───────────────────────── */

function InstructionsPanel({ items, data, know, run }: { items: TrainingItem[]; data: TrainingOverview; know: KnowledgeOverview; run: Run }) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const used = Math.min(100, Math.round((data.rulesChars / data.maxRulesChars) * 100));

  const add = async () => {
    if (!content.trim()) return;
    setBusy(true);
    const ok = await run(() => chatTrainingApi.add({ kind: "instruction", title, content }), "Instruction added: Organic Mitra follows it from the next message");
    setBusy(false);
    if (ok) {
      setTitle("");
      setContent("");
    }
  };

  return (
    <div className="flex flex-col gap-[16px]">
      <div className="grid gap-[14px] lg:grid-cols-[minmax(0,380px)_1fr]">
        <Card icon={<ScrollText className="h-[14px] w-[14px]" />} title="Add an instruction" hint="How Organic Mitra should behave or what it should say. It follows these in every chat.">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional), e.g. Condolences" maxLength={120} className={inputCls} />
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={5}
            maxLength={20000}
            placeholder="e.g. When someone has just lost a family member, offer condolences first and give the 24×7 helpline."
            className={`${inputCls} mt-[8px] h-auto resize-y py-[8px] leading-[1.5]`}
          />
          <p className="mt-[8px] text-[8.5px] font-semibold uppercase tracking-[0.06em] text-[#94a3b8]">Examples</p>
          <div className="mt-[4px] flex flex-col gap-[4px]">
            {EXAMPLE_INSTRUCTIONS.map((example) => (
              <button key={example} type="button" onClick={() => setContent(example)} className="rounded-[7px] bg-[#f8fafc] px-[8px] py-[5px] text-left text-[9px] text-[#475569] ring-1 ring-[#e6ebf2] transition hover:ring-[#166b40]/30">
                {example}
              </button>
            ))}
          </div>
          <button type="button" onClick={add} disabled={busy || !content.trim()} className={`${primaryBtn} mt-[10px] w-full`}>
            {busy ? <Loader2 className="h-[13px] w-[13px] animate-spin" /> : <Plus className="h-[13px] w-[13px]" />} Add instruction
          </button>
        </Card>

        <div>
          <div className="mb-[8px] rounded-[10px] bg-[#f8fafc] px-[12px] py-[8px] ring-1 ring-[#e6ebf2]">
            <div className="flex items-center justify-between text-[9px] font-semibold text-[#475569]">
              <span>Space used by your instructions, “always remember” notes and contact details</span>
              <span className={used > 90 ? "text-red-600" : "text-[#15633a]"}>
                {data.rulesChars.toLocaleString()} / {data.maxRulesChars.toLocaleString()}
              </span>
            </div>
            <div className="mt-[5px] h-[5px] overflow-hidden rounded-full bg-[#e2e8f0]">
              <div className={`h-full rounded-full ${used > 90 ? "bg-red-500" : "bg-gradient-to-r from-[#166b40] to-[#2f8a4c]"}`} style={{ width: `${used}%` }} />
            </div>
          </div>
          {items.length === 0 ? (
            <Empty icon={<ScrollText className="h-[22px] w-[22px]" />} text="No instructions of yours yet" hint="Add how Organic Mitra should talk, what to offer, or what to avoid. Its built-in rules are below." />
          ) : (
            <div className="flex flex-col gap-[8px]">
              {items.map((item) => (
                <ItemCard key={item._id} item={item} run={run} />
              ))}
            </div>
          )}
        </div>
      </div>

      <section>
        <SectionTitle icon={<BrainCircuit className="h-[13px] w-[13px]" />} title="Built-in rules (always on)" hint="How Organic Mitra is set up to behave. Read-only: your instructions above come on top of these." />
        <div className="grid gap-[8px] xl:grid-cols-2">
          {know.rules.map((r) => (
            <Expandable key={r.title} icon={<ScrollText className="h-[14px] w-[14px]" />} title={r.title} meta={`${r.text.length.toLocaleString()} characters`} text={r.text} />
          ))}
        </div>
      </section>
    </div>
  );
}

/* ── One instruction, note or file ── */
function ItemCard({ item, run }: { item: TrainingItem; run: Run }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [content, setContent] = useState(item.content);
  const [showText, setShowText] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async (change: Parameters<typeof chatTrainingApi.update>[1], done: string) => {
    setBusy(true);
    const ok = await run(() => chatTrainingApi.update(item._id, change), done);
    setBusy(false);
    return ok;
  };

  const remove = async () => {
    if (!(await askFirst({ title: `Delete "${item.title || "this item"}"?`, text: "Organic Mitra will forget it.", confirm: "Delete", danger: true }))) return;
    void run(() => chatTrainingApi.remove(item._id), "Deleted");
  };

  const Icon = item.kind === "instruction" ? ScrollText : item.kind === "file" ? FileText : NotebookPen;
  const meta = [
    item.kind === "file" ? [item.file?.name, item.file?.pages ? `${item.file.pages} pages` : "", fileSize(item.file?.size)].filter(Boolean).join(" · ") : "",
    `${item.chars.toLocaleString()} characters`,
    item.kind !== "instruction" && !item.always ? `${item.passages} searchable passages` : "",
    `${item.updatedBy || item.createdBy || "admin"} · ${when(item.updatedAt)}`,
  ].filter(Boolean);

  return (
    <div className={`rounded-[12px] border bg-white p-[11px] transition ${item.enabled ? "border-[#e2e8f0]" : "border-dashed border-[#cbd5e1] opacity-70"}`}>
      <div className="flex items-start gap-[9px]">
        <span className={`grid h-[32px] w-[32px] shrink-0 place-items-center rounded-[9px] ${item.kind === "instruction" ? "bg-[#ebf6ee] text-[#166b40]" : item.kind === "file" ? "bg-red-50 text-red-600" : "bg-[#fff1e6] text-[#15633a]"}`}>
          <Icon className="h-[15px] w-[15px]" />
        </span>
        <div className="min-w-0 flex-1">
          {editing ? (
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={`${inputCls} h-[30px]`} placeholder="Title" />
          ) : (
            <div className="flex flex-wrap items-center gap-[6px]">
              <p className="truncate text-[11px] font-bold text-[#15633a]">{item.title || (item.kind === "instruction" ? "Instruction" : "Note")}</p>
              {item.kind !== "instruction" && (
                <span className={`rounded-full px-[7px] py-[1px] text-[7.5px] font-bold uppercase tracking-wide ${item.always ? "bg-[#fff1e6] text-[#15633a]" : "bg-[#ebf6ee] text-[#166b40]"}`}>
                  {item.always ? "Always remembered" : "Found by search"}
                </span>
              )}
              {!item.enabled && <span className="rounded-full bg-[#f1f5f9] px-[7px] py-[1px] text-[7.5px] font-bold uppercase tracking-wide text-[#64748b]">Off</span>}
            </div>
          )}
          <p className="mt-[2px] text-[8px] text-[#94a3b8]">{meta.join(" · ")}</p>
        </div>
        <Switch checked={item.enabled} disabled={busy} onChange={(on) => void save({ enabled: on }, on ? "Turned on" : "Turned off: Organic Mitra ignores it")} />
      </div>

      {editing ? (
        item.kind !== "file" && <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={5} maxLength={20000} className={`${inputCls} mt-[8px] h-auto resize-y py-[8px] leading-[1.5]`} />
      ) : item.kind === "file" ? (
        showText && <pre className="mt-[8px] max-h-[220px] overflow-auto whitespace-pre-wrap rounded-[8px] bg-[#f8fafc] p-[9px] font-sans text-[9px] leading-[1.5] text-[#334155] ring-1 ring-[#e6ebf2]">{item.content}</pre>
      ) : (
        <p className="mt-[8px] line-clamp-4 whitespace-pre-wrap text-[10px] leading-[1.5] text-[#334155]">{item.content}</p>
      )}

      <div className="mt-[9px] flex flex-wrap items-center gap-[6px]">
        {editing ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const change = item.kind === "file" ? { title } : { title, content };
                if (await save(change, "Saved")) setEditing(false);
              }}
              className={`${primaryBtn} h-[26px] px-[11px]`}
            >
              {busy ? <Loader2 className="h-[11px] w-[11px] animate-spin" /> : <Check className="h-[11px] w-[11px]" />} Save
            </button>
            <button type="button" onClick={() => setEditing(false)} className={ghostBtn}>
              Cancel
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setEditing(true)} className={ghostBtn}>
              <Pencil className="h-[11px] w-[11px]" /> Edit
            </button>
            {item.kind === "file" && (
              <button type="button" onClick={() => setShowText((v) => !v)} className={ghostBtn}>
                <FileText className="h-[11px] w-[11px]" /> {showText ? "Hide text" : "View text read"}
              </button>
            )}
            {item.kind !== "instruction" && (
              <button type="button" disabled={busy} onClick={() => void save({ always: !item.always }, item.always ? "Now found by search" : "Now always remembered")} className={ghostBtn}>
                <BrainCircuit className="h-[11px] w-[11px]" /> {item.always ? "Find by search instead" : "Always remember"}
              </button>
            )}
            <button type="button" onClick={remove} className={`${ghostBtn} ml-auto text-red-600 hover:border-red-300 hover:bg-red-50`}>
              <Trash2 className="h-[11px] w-[11px]" /> Delete
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── Website ───────────────────────── */

function WebsitePanel({ data, know, run }: { data: TrainingOverview; know: KnowledgeOverview; run: Run }) {
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const pages = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? know.pages.filter((p) => `${p.title} ${p.url} ${p.text}`.toLowerCase().includes(q)) : know.pages;
  }, [know.pages, query]);

  return (
    <div className="flex flex-col gap-[14px]">
      <Card icon={<Globe className="h-[14px] w-[14px]" />} title="Website knowledge" hint="Organic Mitra knows Bharat Organic Expo's services, packages, offices and contact details, plus the sources published in the Chatbot Manager (AI Knowledge).">
        <div className="grid gap-[8px] sm:grid-cols-4">
          <Stat label="Sources" value={know.pages.length.toLocaleString()} />
          <Stat label="Published sources" value={data.counts.website.toLocaleString()} />
          <Stat label="From your notes & files" value={data.counts.taught.toLocaleString()} />
          <Stat label="Built-in topics" value={know.basics.length.toLocaleString()} />
        </div>
        <div className="mt-[10px] flex flex-wrap items-center gap-[10px]">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await run(() => chatTrainingApi.reindex(), "Knowledge refreshed");
              setBusy(false);
            }}
            className={primaryBtn}
          >
            {busy ? <Loader2 className="h-[13px] w-[13px] animate-spin" /> : <RefreshCw className="h-[13px] w-[13px]" />}
            {busy ? "Refreshing…" : "Refresh knowledge now"}
          </button>
          <p className="text-[9px] text-[#64748b]">Added notes or files before the OpenAI key was set? Refresh so Organic Mitra can search them. To change a source, use Chatbot Manager → AI Knowledge.</p>
        </div>
      </Card>

      <section>
        <div className="mb-[8px] flex flex-wrap items-center justify-between gap-[8px]">
          <SectionTitle icon={<Globe className="h-[13px] w-[13px]" />} title={`Sources Organic Mitra answers from (${pages.length})`} hint="Click a source to see its text." />
          <div className="relative w-full max-w-[280px]">
            <Search className="pointer-events-none absolute left-[10px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 text-[#94a3b8]" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search pages or text" className={`${inputCls} pl-[28px]`} />
          </div>
        </div>
        <div className="grid gap-[8px] xl:grid-cols-2">
          {pages.slice(0, 120).map((p) => (
            <Expandable
              key={`${p.url}|${p.title}`}
              icon={<FileText className="h-[14px] w-[14px]" />}
              title={p.title || p.url || "Website"}
              meta={`${p.url || "—"} · ${p.passages} passage${p.passages === 1 ? "" : "s"} · checked ${when(p.checkedAt)}`}
              text={p.text}
            />
          ))}
        </div>
        {pages.length > 120 && <p className="mt-[8px] text-center text-[9px] text-[#94a3b8]">Showing 120 of {pages.length}: search to find the others.</p>}
      </section>
    </div>
  );
}

function ModelPanel({ data }: { data: TrainingOverview }) {
  return (
    <Card icon={<Cpu className="h-[14px] w-[14px]" />} title="Chat model" hint="The OpenAI models behind Organic Mitra. They are set on the server (.env), not here.">
      <div className="grid gap-[8px] sm:grid-cols-3">
        <Stat label="Typed chat" value={data.model} />
        <Stat label="Voice (read aloud)" value={data.voiceModel} />
        <Stat label="Status" value={data.aiReady ? "Connected" : "No OpenAI key"} />
      </div>
      <p className="mt-[10px] text-[9.5px] leading-[1.5] text-[#475569]">
        Nothing here retrains the model itself. What you set on this page is given to Organic Mitra with every message, so a change works from the next message on, and can be turned off or deleted any time.
      </p>
    </Card>
  );
}

/* ───────────────────────── Test chat ───────────────────────── */

/* Talk to Organic Mitra as a visitor would, typing or by voice, with everything on this page. The workflow lights up the
   steps it takes. Nothing is saved: no chat, no lead, no warning. Voice: the browser writes down what you say (Chrome or
   Edge) and the reply is read out in Organic Mitra's own voice. */
type TestMessage = { role: "user" | "assistant"; content: string; searched?: TrainingTestReply["searched"]; error?: boolean; note?: string };
type FlowApi = { greeting: () => void; thinking: () => void; replied: (trace: string[]) => void; failed: () => void };

// The browser's speech recognition (Chrome, Edge); not in every browser's types
function TestChat({ settings, status, flowApi, onClose }: { settings: ChatbotSettings | null; status: string; flowApi: FlowApi; onClose: () => void }) {
  const greetingText = settings ? [settings.greeting.en.title, settings.greeting.en.chat].filter(Boolean).join("\n") : "";
  const [messages, setMessages] = useState<TestMessage[]>(() => (greetingText ? [{ role: "assistant", content: greetingText, note: "Greeting" }] : []));
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(true);
  const [transcribing, setTranscribing] = useState(false);
  const [note, setNote] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const recTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  });

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  // Each reply read out gets a number; stopping (or closing the chat) moves it on, so audio still downloading never plays
  const speechRef = useRef(0);
  const closedRef = useRef(false);

  const stopAudio = () => {
    speechRef.current += 1;
    audioRef.current?.pause();
    audioRef.current = null;
    setSpeaking(false);
  };

  // Read out in Organic Mitra's voice
  const speak = async (text: string) => {
    stopAudio();
    const id = speechRef.current;
    try {
      setSpeaking(true);
      const blob = await chatTrainingApi.speak(text);
      if (closedRef.current || id !== speechRef.current) return;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        setSpeaking(false);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch {
      setSpeaking(false);
    }
  };

  // Opening it: the greeting, as a visitor sees it
  useEffect(() => {
    closedRef.current = false;
    flowApi.greeting();
    if (greetingText && speakReplies) void speak(greetingText.replace(/\n/g, ". "));
    // Closed: no more talking or listening, also for a reply still on its way
    return () => {
      closedRef.current = true;
      speechRef.current += 1;
      if (recRef.current?.state === "recording") recRef.current.stop();
      audioRef.current?.pause();
      audioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(""), 5000);
    return () => clearTimeout(t);
  }, [note]);

  const send = async (said?: string) => {
    const text = (said ?? draft).trim();
    if (!text || busy) return;
    setDraft("");
    stopAudio();
    const history = messagesRef.current.filter((m) => !m.error).map(({ role, content }) => ({ role, content }));
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setBusy(true);
    flowApi.thinking();
    try {
      const reply = await chatTrainingApi.test(text, history);
      flowApi.replied(reply.trace || []);
      const answer = reply.text || "(no reply)";
      setMessages((prev) => [...prev, { role: "assistant", content: answer, searched: reply.searched, note: reply.finished ? "Ending message" : undefined }]);
      if (speakReplies) void speak(answer);
    } catch (e) {
      flowApi.failed();
      setMessages((prev) => [...prev, { role: "assistant", content: (e as Error).message || "The test didn't work", error: true }]);
    } finally {
      setBusy(false);
    }
  };

  // Speak instead of typing: tap the mic, speak (Hindi or English), tap again. OpenAI writes it down (as on the website)
  // and it is sent.
  const listen = async () => {
    if (listening) {
      if (recRef.current?.state === "recording") recRef.current.stop();
      return;
    }
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setNote("This browser can't record the microphone. You can still type.");
      return;
    }
    stopAudio();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (error) {
      const name = (error as DOMException)?.name;
      setNote(
        name === "NotAllowedError"
          ? "The microphone is blocked: click the lock icon in the address bar, allow the microphone, then tap the mic again."
          : name === "NotFoundError"
            ? "No microphone was found on this device."
            : "The microphone couldn't start. You can still type."
      );
      return;
    }
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const parts: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data);
    };
    rec.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      clearTimeout(recTimerRef.current);
      recRef.current = null;
      setListening(false);
      if (closedRef.current) return;
      const blob = new Blob(parts, { type: rec.mimeType || "audio/webm" });
      if (blob.size < 1500) {
        setNote("I didn't hear anything. Tap the mic and speak.");
        return;
      }
      setTranscribing(true);
      try {
        const said = await chatTrainingApi.transcribe(blob);
        if (said) void send(said);
        else setNote("I couldn't make that out. Please try again.");
      } catch (e) {
        setNote((e as Error).message || "The recording couldn't be understood. Please try again.");
      } finally {
        setTranscribing(false);
      }
    };
    recRef.current = rec;
    rec.start();
    setListening(true);
    // At most 30 seconds
    recTimerRef.current = setTimeout(() => {
      if (rec.state === "recording") rec.stop();
    }, 30000);
  };

  const headerStatus = listening ? "Listening… tap the mic to send" : transcribing ? "Writing down what you said…" : speaking ? "Speaking…" : status || (busy ? "Thinking…" : "Ready");

  return (
    // Same look as Organic Mitra on the website: deep maroon header with a gold wave, cream body over the ghat artwork
    <aside className="fixed bottom-0 right-0 top-0 z-[55] flex w-full max-w-[400px] flex-col border-l border-[#cfe3c6] bg-[#f5faf1] shadow-[-14px_0_34px_-12px_rgba(15,50,30,0.45)]">
      <header className="relative shrink-0 bg-[linear-gradient(135deg,#0f3a22_0%,#1f6b3a_55%,#1f6b3a_100%)] px-[14px] pb-[20px] pt-[14px] text-white">
        <TestLotus className="pointer-events-none absolute left-1/2 top-[3px] h-[12px] w-[22px] -translate-x-1/2 text-[#e8b85a]" />
        <div className="relative flex items-center gap-[10px]">
          <span className="relative shrink-0">
            <span className={`grid h-[42px] w-[42px] place-items-center overflow-hidden rounded-full bg-[#eef7e8] ring-[3px] ring-[#e8b85a] ${speaking ? "animate-pulse" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/organic-mitra-avatar.png" alt="Organic Mitra" className="h-full w-full object-cover" />
            </span>
            <span className={`absolute -bottom-px -right-px h-[12px] w-[12px] rounded-full border-2 border-white ${busy || listening || speaking ? "animate-pulse bg-[#f6b04a]" : "bg-[#22c55e]"}`} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-[6px]">
              <p className="truncate text-[12.5px] font-bold">Test Organic Mitra</p>
              <span className="inline-flex shrink-0 items-center gap-[3px] rounded-full border border-[#e8b85a]/60 bg-white/10 px-[7px] py-px text-[7.5px] font-semibold text-[#f6d58a]">
                <Sparkles className="h-[9px] w-[9px]" /> AI Assistant
              </span>
            </div>
            <p className={`truncate text-[8.5px] font-semibold ${busy || listening || speaking ? "text-[#fcd98a]" : "text-white/85"}`}>{headerStatus}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (speakReplies) stopAudio();
              setSpeakReplies((v) => !v);
            }}
            title={speakReplies ? "Replies are read out" : "Replies are not read out"}
            aria-label={speakReplies ? "Turn off voice replies" : "Turn on voice replies"}
            className={`grid h-[28px] w-[28px] place-items-center rounded-full ring-1 ring-white/10 transition ${speakReplies ? "bg-[#eef7e8] text-[#166b40]" : "bg-white/15 text-white hover:bg-white/25"}`}
          >
            {speakReplies ? <Volume2 className="h-[14px] w-[14px]" /> : <VolumeX className="h-[14px] w-[14px]" />}
          </button>
          {messages.length > 1 && (
            <button
              type="button"
              onClick={() => {
                stopAudio();
                setMessages(greetingText ? [{ role: "assistant", content: greetingText, note: "Greeting" }] : []);
                flowApi.greeting();
              }}
              className="rounded-full bg-white/15 px-[9px] py-[3px] text-[8.5px] font-bold ring-1 ring-white/10 hover:bg-white/25"
            >
              Restart
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopAudio();
              onClose();
            }}
            aria-label="Close"
            className="grid h-[28px] w-[28px] place-items-center rounded-full bg-white/15 ring-1 ring-white/10 hover:bg-white/25"
          >
            <X className="h-[14px] w-[14px]" />
          </button>
        </div>
        <svg aria-hidden viewBox="0 0 400 20" preserveAspectRatio="none" className="absolute -bottom-px left-0 h-[18px] w-full">
          <path d="M0 20V12C90 24 210 -2 400 8V20Z" fill="#f5faf1" />
          <path d="M0 12C90 24 210 -2 400 8" fill="none" stroke="#e1aa4b" strokeWidth="2.4" />
        </svg>
      </header>
      <div className="flex shrink-0 items-center gap-[6px] px-[14px] pb-[4px] pt-[2px] text-[8.5px] font-medium text-[#8a4b16]">
        <Sparkles className="h-[11px] w-[11px] shrink-0 text-[#c08a2e]" /> Test only: nothing is saved, no lead is sent. Watch the workflow light up as it works.
      </div>

      {/* Messages over the same ghat artwork as the website's chat (the artwork stays put while they scroll) */}
      <div className="relative min-h-0 flex-1 bg-[linear-gradient(#f5faf1,#ecf5e6)]">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-[60px] -top-[44px] h-[170px] w-[170px] bg-contain bg-no-repeat opacity-35" style={{ backgroundImage: "url(/chatbot/mandala.svg)" }} />
          <div className="absolute right-0 top-0 h-[70px] w-[48%] bg-contain bg-right-top bg-no-repeat opacity-75" style={{ backgroundImage: "url(/chatbot/leaves-top.svg)" }} />
          <span aria-hidden="true" className="absolute left-1/2 top-[30%] -translate-x-1/2 -translate-y-1/2 pointer-events-none select-none bg-contain bg-center bg-no-repeat opacity-[0.08]" style={{ width: 150, height: 150, backgroundImage: "url(/organic-mitra-logo.png)" }} />
          <div className="absolute inset-x-0 bottom-0 h-[60%] bg-bottom bg-no-repeat [background-size:100%_auto]" style={{ backgroundImage: "url(/chatbot/bg.svg)" }} />
        </div>
        <div ref={listRef} className="absolute inset-0 overflow-y-auto px-[12px] pb-[14px] pt-[6px]">
          <p className="mb-[10px] text-center text-[9.5px] font-semibold tracking-[0.06em] text-[#8a4b16]/80">
            🌿 For a Healthier People, A Greener Planet 🌿
          </p>
          <div className="flex flex-col gap-[10px]">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div
                  key={i}
                  className="ml-auto max-w-[82%] whitespace-pre-wrap rounded-[16px] rounded-tr-[5px] bg-[linear-gradient(135deg,#166b40,#23471d)] px-[12px] py-[8px] text-[10.5px] font-medium leading-[1.5] text-white shadow-[0_8px_18px_-10px_rgba(20,83,45,0.7)]"
                >
                  {m.content}
                </div>
              ) : (
                <div key={i} className="flex max-w-[92%] items-start gap-[7px]">
                  <span className="grid h-[30px] w-[30px] shrink-0 place-items-center overflow-hidden rounded-full bg-[#eef7e8] ring-2 ring-[#d9a441]/80">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/organic-mitra-avatar.png" alt="" className="h-full w-full object-cover" />
                  </span>
                  <div className="min-w-0">
                    {m.note && <p className="mb-[2px] pl-[2px] text-[7.5px] font-bold uppercase tracking-wide text-[#166b40]">{m.note}</p>}
                    <div
                      className={`whitespace-pre-wrap rounded-[16px] rounded-tl-[5px] border px-[12px] py-[8px] text-[10.5px] font-medium leading-[1.55] shadow-[0_8px_18px_-12px_rgba(20,60,35,0.4)] ${m.error ? "border-red-200 bg-red-50 text-red-700" : "border-[#cfe3c6] bg-[#f7fbf4]/95 text-[#1b3a26]"
                        }`}
                    >
                      {m.content}
                    </div>
                    {m.searched?.map((s, k) => (
                      <details key={k} className="mt-[4px] rounded-[10px] border border-[#cfe3c6] bg-[#f7fbf4]/90 px-[8px] py-[4px] text-[8.5px] text-[#6f5a43]">
                        <summary className="flex cursor-pointer items-center gap-[4px] font-semibold text-[#166b40]">
                          <Search className="h-[10px] w-[10px]" /> Searched “{s.query}” · {s.results.length} found
                        </summary>
                        <ul className="mt-[4px] flex flex-col gap-[3px]">
                          {s.results.map((r, j) => (
                            <li key={j}>
                              <b className="text-[#23471d]">{r.title || "Website"}</b>
                              {r.url ? <span className="text-[#6b7a6f]"> {r.url}</span> : <span className="text-[#c08a2e]"> (your note / file)</span>}
                              <span className="block text-[#6f5a43]">{r.text}…</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ))}
                  </div>
                </div>
              ),
            )}
            {busy && (
              <div className="flex items-center gap-[7px]">
                <span className="grid h-[30px] w-[30px] shrink-0 place-items-center overflow-hidden rounded-full bg-[#eef7e8] ring-2 ring-[#d9a441]/80">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/organic-mitra-avatar.png" alt="" className="h-full w-full object-cover" />
                </span>
                <span className="flex w-fit items-center gap-[6px] rounded-[16px] rounded-tl-[5px] border border-[#cfe3c6] bg-[#f7fbf4] px-[11px] py-[8px] text-[9.5px] font-medium text-[#6f5a43]">
                  <Loader2 className="h-[12px] w-[12px] animate-spin text-[#166b40]" /> {status || "Thinking…"}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {note && <p className="border-t border-[#cfe3c6] bg-[#fff6e8] px-[12px] py-[5px] text-[9px] font-semibold text-[#8a4b16]">{note}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex shrink-0 items-end gap-[6px] bg-[#f5faf1] px-[10px] pb-[10px] pt-[8px]"
      >
        <div className="flex flex-col items-center gap-[3px]">
          <button
            type="button"
            onClick={() => void listen()}
            disabled={busy || transcribing}
            title={listening ? "Stop listening" : "Speak"}
            aria-label={listening ? "Stop listening" : "Speak"}
            className={`relative grid h-[38px] w-[38px] place-items-center rounded-full transition disabled:opacity-50 ${listening ? "bg-red-500 text-white" : "border border-[#166b40]/25 bg-white text-[#166b40] hover:bg-[#e3f0dc]"
              }`}
          >
            {listening && <span className="absolute inset-0 animate-ping rounded-full bg-red-400/40" />}
            {transcribing ? <Loader2 className="h-[16px] w-[16px] animate-spin" /> : listening ? <MicOff className="relative h-[16px] w-[16px]" /> : <Mic className="h-[16px] w-[16px]" />}
          </button>
          <span title="Speak in Hindi or English: it is found by itself" className="rounded-full border border-[#cfe3c6] bg-[#f7fbf4] px-[6px] text-[7.5px] font-bold text-[#23471d]">
            हिं / EN
          </span>
        </div>
        <div className="flex min-h-[44px] flex-1 items-end gap-[6px] rounded-[22px] border border-[#d3e5cb] bg-white py-[3px] pl-[10px] pr-[3px] shadow-[0_10px_24px_-14px_rgba(20,60,35,0.55)] focus-within:border-[#d9a441]">
          <TestLotus className="mb-[11px] h-[14px] w-[24px] shrink-0 text-[#166b40]" />
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            rows={1}
            placeholder={listening ? "Listening… speak, then tap the mic" : transcribing ? "Writing down what you said…" : "Type or tap the mic, e.g. asthi visarjan kahan hota hai?"}
            className="max-h-[90px] min-h-[36px] flex-1 resize-none bg-transparent px-[2px] py-[9px] text-[10.5px] text-[#3d2a17] outline-none placeholder:text-[#6b7a6f]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || busy}
            aria-label="Send"
            className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#2f8a4c,#23471d)] text-white shadow-[0_6px_14px_-6px_rgba(20,83,45,0.8)] transition hover:brightness-110 disabled:opacity-55"
          >
            <Send className="h-[15px] w-[15px] -translate-x-px translate-y-px" />
          </button>
        </div>
      </form>
    </aside>
  );
}

// Lotus outline, as in the website's chat
function TestLotus({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d="M16 2c3 4 3 9 0 14c-3-5-3-10 0-14z" />
      <path d="M16 16c-5-1-9-5-10-10c5 1 9 5 10 10z" />
      <path d="M16 16c5-1 9-5 10-10c-5 1-9 5-10 10z" />
      <path d="M3 13c4 5 22 5 26 0" />
    </svg>
  );
}

/* ───────────────────────── Small pieces ───────────────────────── */

const inputCls =
  "h-[34px] w-full rounded-[8px] border border-[#e2e8f0] bg-white px-[10px] text-[10.5px] text-[#1e293b] outline-none transition placeholder:text-[#94a3b8] focus:border-[#166b40]/40 focus:ring-2 focus:ring-[#166b40]/10";
const primaryBtn =
  "flex h-[32px] items-center justify-center gap-[6px] rounded-[8px] bg-[#15633a] px-[14px] text-[10px] font-bold text-white transition hover:bg-[#166b40] disabled:cursor-not-allowed disabled:opacity-50";
const ghostBtn =
  "flex h-[26px] items-center gap-[4px] rounded-[7px] border border-[#e2e8f0] bg-white px-[9px] text-[9px] font-semibold text-[#475569] transition hover:border-[#166b40]/40 hover:text-[#15633a] disabled:opacity-50";

function Card({ icon, title, hint, children }: { icon: ReactNode; title: string; hint: string; children: ReactNode }) {
  return (
    <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-[14px]" style={{ boxShadow: "rgba(0, 0, 0, 0.02) 0px 1px 3px 0px, rgba(27, 31, 35, 0.08) 0px 0px 0px 1px" }}>
      <div className="mb-[10px] flex items-start gap-[8px]">
        <span className="grid h-[28px] w-[28px] shrink-0 place-items-center rounded-[8px] bg-[#fff1e6] text-[#15633a]">{icon}</span>
        <div>
          <p className="text-[11.5px] font-bold text-[#15633a]">{title}</p>
          <p className="text-[9px] leading-[1.45] text-[#64748b]">{hint}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function SectionTitle({ icon, title, hint }: { icon: ReactNode; title: string; hint: string }) {
  return (
    <div className="mb-[8px] flex items-start gap-[7px]">
      <span className="mt-[1px] grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[6px] bg-[#15633a] text-white">{icon}</span>
      <div>
        <p className="text-[11.5px] font-bold text-[#15633a]">{title}</p>
        {hint && <p className="text-[9px] text-[#64748b]">{hint}</p>}
      </div>
    </div>
  );
}

function Expandable({ icon, title, meta, text }: { icon: ReactNode; title: string; meta: string; text: string }) {
  return (
    <details className="group rounded-[12px] border border-[#e2e8f0] bg-white p-[10px] open:shadow-[0_8px_20px_-14px_rgba(10,30,74,0.4)]">
      <summary className="flex cursor-pointer list-none items-center gap-[9px]">
        <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[8px] bg-[#ebf6ee] text-[#166b40]">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[10.5px] font-bold text-[#15633a]">{title}</span>
          <span className="block truncate text-[8px] text-[#94a3b8]">{meta}</span>
        </span>
        <ChevronRight className="h-[14px] w-[14px] shrink-0 text-[#94a3b8] transition group-open:rotate-90" />
      </summary>
      <pre className="mt-[8px] max-h-[260px] overflow-auto whitespace-pre-wrap rounded-[8px] bg-[#f8fafc] p-[9px] font-sans text-[9.5px] leading-[1.55] text-[#334155] ring-1 ring-[#e6ebf2]">{text}</pre>
    </details>
  );
}

function Field({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-[4px] text-[9.5px] font-bold text-[#15633a]">
        {label}
        {hint && <span className="ml-[6px] font-normal text-[#94a3b8]">{hint}</span>}
      </p>
      {children}
    </div>
  );
}

function IconInput({ icon, value, onChange, placeholder }: { icon: ReactNode; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="flex gap-[6px]">
      <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[8px] bg-[#ebf6ee] text-[#166b40]">{icon}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={inputCls} />
    </div>
  );
}

function LangSwitch({ lang, onChange }: { lang: "en" | "hi"; onChange: (l: "en" | "hi") => void }) {
  return (
    <div className="inline-flex rounded-full bg-[#f1f5f9] p-[3px]">
      {(["en", "hi"] as const).map((l) => (
        <button key={l} type="button" onClick={() => onChange(l)} className={`rounded-full px-[12px] py-[4px] text-[9.5px] font-bold transition ${lang === l ? "bg-[#15633a] text-white shadow" : "text-[#475569]"}`}>
          {l === "en" ? "English" : "Hindi (Hinglish)"}
        </button>
      ))}
    </div>
  );
}

function SavedBadge({ saved, settings, unsavedText = "Built-in lines (not changed yet)" }: { saved: boolean; settings: ChatbotSettings; unsavedText?: string }) {
  return (
    <p className={`mb-[10px] inline-flex items-center gap-[5px] rounded-full px-[9px] py-[3px] text-[8.5px] font-semibold ${saved ? "bg-[#e8f8ee] text-[#15803d]" : "bg-[#f1f5f9] text-[#64748b]"}`}>
      {saved ? <Check className="h-[10px] w-[10px]" /> : <Sparkles className="h-[10px] w-[10px]" />}
      {saved ? `Saved${settings.updatedBy ? ` by ${settings.updatedBy}` : ""}${settings.updatedAt ? ` · ${when(settings.updatedAt)}` : ""}` : unsavedText}
    </p>
  );
}

function SaveRow({ busy, changed, onSave, onReset }: { busy: boolean; changed: boolean; onSave: () => void; onReset?: () => void }) {
  return (
    <div className="mt-[12px] flex flex-wrap items-center gap-[8px]">
      <button type="button" onClick={onSave} disabled={busy || !changed} className={primaryBtn}>
        {busy ? <Loader2 className="h-[13px] w-[13px] animate-spin" /> : <Check className="h-[13px] w-[13px]" />} Save
      </button>
      {onReset && (
        <button type="button" onClick={onReset} disabled={busy} className={ghostBtn}>
          <RotateCcw className="h-[11px] w-[11px]" /> Reset to default
        </button>
      )}
      {!changed && <span className="text-[8.5px] text-[#94a3b8]">No changes</span>}
    </div>
  );
}

function Preview({ title, lines }: { title: string; lines: { bold?: string; text: string }[] }) {
  return (
    <div className="h-fit rounded-[14px] p-[12px] ring-1 ring-[#e2e8f0]" style={{ backgroundColor: "#eaf5ed", backgroundImage: "url(/chat-doodle.svg)", backgroundSize: "360px 360px" }}>
      <p className="mb-[8px] text-[8.5px] font-bold uppercase tracking-[0.08em] text-[#64748b]">{title}</p>
      <div className="flex flex-col gap-[8px]">
        {lines
          .filter((l) => l.text || l.bold)
          .map((l, i) => (
            <div key={i} className="flex items-start gap-[7px]">
              <span className="grid h-[28px] w-[28px] shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#166b40] to-[#15633a] text-white">
                <BrainCircuit className="h-[13px] w-[13px]" />
              </span>
              <div className="max-w-[260px] rounded-[12px] rounded-tl-[3px] bg-white px-[10px] py-[7px] text-[10px] leading-[1.5] text-[#1e293b] shadow-sm ring-1 ring-black/5">
                {l.bold && <p className="font-bold text-[#15633a]">{l.bold}</p>}
                <p className="whitespace-pre-wrap">{l.text}</p>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}

function Empty({ icon, text, hint }: { icon: ReactNode; text: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-[6px] rounded-[12px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] p-[24px] text-center text-[#94a3b8]">
      {icon}
      <p className="text-[10.5px] font-bold text-[#475569]">{text}</p>
      <p className="max-w-[320px] text-[9px]">{hint}</p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] bg-[#f8fafc] px-[11px] py-[8px] ring-1 ring-[#e6ebf2]">
      <p className="text-[8px] font-semibold uppercase tracking-[0.06em] text-[#94a3b8]">{label}</p>
      <p className="mt-[2px] truncate text-[12px] font-bold text-[#15633a]">{value}</p>
    </div>
  );
}

function Switch({ checked, onChange, disabled }: { checked: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      title={checked ? "On: Organic Mitra uses this" : "Off: Organic Mitra ignores this"}
      className={`relative h-[20px] w-[36px] shrink-0 rounded-full transition ${checked ? "bg-[#22c55e]" : "bg-[#cbd5e1]"} disabled:opacity-60`}
    >
      <span className={`absolute top-[2px] h-[16px] w-[16px] rounded-full bg-white shadow transition-all ${checked ? "left-[18px]" : "left-[2px]"}`} />
    </button>
  );
}
