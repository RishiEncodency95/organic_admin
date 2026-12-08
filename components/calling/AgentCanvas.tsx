"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, Loader2, MessageCircle, Pencil, PhoneCall } from "lucide-react";
import { BsOpenai } from "react-icons/bs";
import { PiBooksFill, PiEarFill, PiHandWavingFill, PiHashBold, PiPaperPlaneTiltFill, PiPhoneIncomingFill, PiPhoneOutgoingFill, PiScrollFill, PiSignOutBold, PiSpeakerHighFill, PiUserSwitchFill, PiWrenchFill } from "react-icons/pi";
import { RiRobot2Line } from "react-icons/ri";
import { TbArrowsSplit2 } from "react-icons/tb";

/*
 * A voice agent as a workflow (the look of AI Training's canvas, n8n style): the phone call → its greeting → the agent
 * (with what it uses hanging below it) → a person needed? → transfer / call back, or its spoken reply → the end of the
 * call. Clicking a node opens its settings below the canvas.
 */

export type AgentPanel = "agent" | "greeting" | "instructions" | "knowledge" | "voice" | "numbers" | "handling" | "model";

type NodeId = "call" | "greeting" | "agent" | "decide" | "person" | "reply" | "end" | "model" | "ears" | "voice" | "instructions" | "knowledge" | "numbers" | "tools";
type Point = { x: number; y: number };

const C = { canvas: "#2b2b2e", dots: "#47474e", node: "#3a3b40", border: "#6c6d74", edge: "#8b8c93", text: "#f1f1f3", muted: "#a3a3ab", run: "#4ade80", open: "#2f8a4c" };

const SQUARE = 84;
const AGENT = { w: 420, h: 96 };
const SUB_W = 104;
const SUB_CIRCLE = 62;
const LABEL_W = 150;
const WIDTH = 1330;
const HEIGHT = 430;

const POS: Record<NodeId, Point> = {
  call: { x: 40, y: 118 },
  greeting: { x: 220, y: 118 },
  agent: { x: 400, y: 112 },
  decide: { x: 900, y: 118 },
  person: { x: 1070, y: 22 },
  reply: { x: 1070, y: 214 },
  end: { x: 1230, y: 214 },
  model: { x: 0, y: 0 },
  ears: { x: 0, y: 0 },
  voice: { x: 0, y: 0 },
  instructions: { x: 0, y: 0 },
  knowledge: { x: 0, y: 0 },
  numbers: { x: 0, y: 0 },
  tools: { x: 0, y: 0 },
};
const MAIN: NodeId[] = ["call", "greeting", "agent", "decide", "person", "reply", "end"];
const SUBS: NodeId[] = ["model", "ears", "voice", "instructions", "knowledge", "numbers", "tools"];
const SUB_LABEL: Partial<Record<NodeId, string>> = { model: "Chat Model", ears: "Hears", voice: "Speaks", instructions: "Rules", knowledge: "Knowledge", numbers: "Numbers", tools: "Tools" };
const AGENT_CENTER = POS.agent.x + AGENT.w / 2;
SUBS.forEach((id, i) => (POS[id] = { x: AGENT_CENTER + (i - 3) * 118 - SUB_W / 2, y: 304 }));

const EDGES: { from: NodeId; to: NodeId; port?: "yes" | "no"; label?: string }[] = [
  { from: "call", to: "greeting" },
  { from: "greeting", to: "agent" },
  { from: "agent", to: "decide" },
  { from: "decide", to: "person", port: "yes", label: "yes" },
  { from: "decide", to: "reply", port: "no", label: "no" },
  { from: "reply", to: "end", label: "done" },
];
// Lit while a test reply is being made
const THINKERS: NodeId[] = ["agent", "model", "instructions", "knowledge"];

const sizeOf = (id: NodeId) => (id === "agent" ? AGENT : SUBS.includes(id) ? { w: SUB_W, h: SUB_CIRCLE } : { w: SQUARE, h: SQUARE });

export type AgentCanvasInfo = {
  name: string;
  direction: "inbound" | "outbound" | "both";
  greeting: string;
  voice: string;
  model: string;
  instructions: number;
  files: number;
  aiTraining: boolean;
  numbers: number;
  transfer: boolean;
  active: boolean;
};

export default function AgentCanvas({
  info,
  panel,
  busy,
  onOpen,
  onTest,
  onPhone,
}: {
  info: AgentCanvasInfo;
  panel: AgentPanel;
  /** A test reply is being made: the agent and what it uses light up */
  busy: boolean;
  onOpen: (p: AgentPanel) => void;
  onTest: () => void;
  onPhone?: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const zoom = width ? Math.min(1.05, Math.max(0.42, (width - 24) / WIDTH)) : 1;
  const height = Math.max(300, HEIGHT * zoom + 56);
  const tx = (width - WIDTH * zoom) / 2;
  const ty = 40;

  const incoming = info.direction !== "outbound";
  const nodes: Record<NodeId, { icon: ReactNode; title: string; detail: string; open?: AgentPanel }> = {
    call: {
      icon: incoming ? <PiPhoneIncomingFill size={38} color="#ff8a3d" /> : <PiPhoneOutgoingFill size={38} color="#ff8a3d" />,
      title: info.direction === "inbound" ? "Incoming call" : info.direction === "outbound" ? "Outgoing call" : "Phone call",
      detail: info.direction === "both" ? "incoming & outgoing" : "Plivo",
      open: "agent",
    },
    greeting: { icon: <PiHandWavingFill size={36} color="#fbbf24" />, title: "Greeting", detail: info.greeting ? `“${short(info.greeting, 30)}”` : "Organic Mitra's own", open: "greeting" },
    agent: { icon: <RiRobot2Line size={38} color="#f1f1f3" />, title: `${info.name || "New agent"} · Voice Agent`, detail: "hears the caller, thinks, looks things up and speaks the reply", open: "agent" },
    decide: { icon: <TbArrowsSplit2 size={36} color="#34d399" />, title: "Wants a person?", detail: "or a call back", open: "handling" },
    person: {
      icon: <PiUserSwitchFill size={38} color="#2dd4bf" />,
      title: info.transfer ? "Transfer to the team" : "Call back request",
      detail: info.transfer ? "live, to the transfer number" : "WhatsApp to the team",
      open: "handling",
    },
    reply: { icon: <PiPaperPlaneTiltFill size={34} color="#60a5fa" />, title: "Speaks the reply", detail: "in the caller's language", open: "voice" },
    end: { icon: <PiSignOutBold size={34} color="#f87171" />, title: "End call", detail: "ending line, then hangs up", open: "handling" },
    model: { icon: <BsOpenai size={27} color="#ffffff" />, title: "OpenAI", detail: info.model || "chat model", open: "model" },
    ears: { icon: <PiEarFill size={27} color="#a3e635" />, title: "Deepgram", detail: "speech to text", open: "model" },
    voice: { icon: <PiSpeakerHighFill size={27} color="#fb923c" />, title: "Voice", detail: short(info.voice, 22), open: "voice" },
    instructions: { icon: <PiScrollFill size={27} color="#fbbf24" />, title: "Instructions", detail: info.instructions ? `${info.instructions} lines` : "Organic Mitra's own", open: "instructions" },
    knowledge: {
      icon: <PiBooksFill size={27} color="#a78bfa" />,
      title: "Knowledge",
      detail: [info.aiTraining ? "AI Training" : "", info.files ? `${info.files} file${info.files === 1 ? "" : "s"}` : ""].filter(Boolean).join(" + ") || "none",
      open: "knowledge",
    },
    numbers: { icon: <PiHashBold size={27} color="#4ade80" />, title: "Numbers", detail: info.numbers ? `answers ${info.numbers}` : incoming ? "none yet" : "calls out", open: "numbers" },
    tools: { icon: <PiWrenchFill size={26} color="#cbd5e1" />, title: "Tools", detail: info.transfer ? "call back · transfer · end" : "call back · end", open: "handling" },
  };

  const lit = (id: NodeId) => busy && THINKERS.includes(id);
  const out = (id: NodeId, port?: "yes" | "no") => {
    const { w, h } = sizeOf(id);
    return { x: POS[id].x + w + 6, y: POS[id].y + (port === "yes" ? h * 0.3 : port === "no" ? h * 0.7 : h / 2) };
  };
  const into = (id: NodeId) => ({ x: POS[id].x - 2, y: POS[id].y + sizeOf(id).h / 2 });
  const curve = (a: Point, b: Point) => {
    const bend = Math.max(36, Math.abs(b.x - a.x) / 2);
    return `M${a.x},${a.y} C${a.x + bend},${a.y} ${b.x - bend},${b.y} ${b.x},${b.y}`;
  };
  const anchor = (i: number) => ({ x: POS.agent.x + 30 + (i * (AGENT.w - 60)) / (SUBS.length - 1), y: POS.agent.y + AGENT.h });
  const drop = (a: Point, id: NodeId) => {
    const b = { x: POS[id].x + SUB_W / 2, y: POS[id].y };
    const start = { x: a.x, y: a.y + 20 };
    const bend = Math.max(26, Math.abs(b.y - start.y) / 2);
    return `M${start.x},${start.y} C${start.x},${start.y + bend} ${b.x},${b.y - bend} ${b.x},${b.y}`;
  };

  const editable = (id: NodeId, children: ReactNode, className: string, style: CSSProperties) => {
    const n = nodes[id];
    return (
      <button type="button" aria-label={n.title} onClick={() => n.open && onOpen(n.open)} className={`group ${className}`} style={style}>
        {children}
        <span className="pointer-events-none absolute -top-[22px] left-1/2 hidden -translate-x-1/2 items-center gap-[3px] whitespace-nowrap rounded-[6px] bg-[#1f1f22] px-[7px] py-[2px] text-[8.5px] font-semibold text-white ring-1 ring-white/10 group-hover:flex">
          <Pencil className="h-[9px] w-[9px]" /> Click to edit
        </span>
      </button>
    );
  };

  return (
    <div
      ref={rootRef}
      className="relative select-none overflow-hidden rounded-[12px] border border-[#1f1f22]"
      style={{
        height,
        backgroundColor: C.canvas,
        backgroundImage: `radial-gradient(${C.dots} 1.2px, transparent 1.2px)`,
        backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
      }}
    >
      <style>{`
        @keyframes acDash { to { stroke-dashoffset: -24; } }
        .ac-flow { stroke-dasharray: 7 5; animation: acDash .55s linear infinite; }
        @keyframes acGlow { 0%, 100% { box-shadow: 0 0 0 0 rgba(74,222,128,.45), 0 0 18px rgba(74,222,128,.25); } 60% { box-shadow: 0 0 0 10px rgba(74,222,128,0), 0 0 28px rgba(74,222,128,.35); } }
        .ac-glow { animation: acGlow 1.2s ease-out infinite; }
      `}</style>

      {width > 0 && (
        <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${tx}px, ${ty}px) scale(${zoom})` }}>
          <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width="1" height="1" aria-hidden="true">
            <defs>
              <marker id="ac-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" fill={C.edge} />
              </marker>
            </defs>
            {EDGES.map(({ from, to, port, label }) => {
              const a = out(from, port);
              const path = curve(a, into(to));
              const running = busy && from === "greeting";
              return (
                <g key={`${from}-${to}`}>
                  <path d={path} fill="none" stroke={running ? C.run : C.edge} strokeWidth={running ? 2.4 : 1.8} className={running ? "ac-flow" : ""} markerEnd="url(#ac-arrow)" />
                  {label && (
                    <text x={a.x + 12} y={a.y + (port ? -7 : 15)} fontSize="9.5" fontWeight="700" fill={C.muted}>
                      {label}
                    </text>
                  )}
                </g>
              );
            })}
            {SUBS.map((id, i) => {
              const a = anchor(i);
              const on = lit(id);
              return (
                <g key={id}>
                  <path d={drop(a, id)} fill="none" stroke={on ? C.run : C.edge} strokeWidth={on ? 2.4 : 1.6} strokeDasharray="5 4" className={on ? "ac-flow" : ""} />
                  <rect x={a.x - 5} y={a.y - 5} width="10" height="10" fill={on ? C.run : C.edge} transform={`rotate(45 ${a.x} ${a.y})`} />
                  <text x={a.x} y={a.y + 16} textAnchor="middle" fontSize="8.5" fontWeight="600" fill={on ? "#86efac" : C.muted}>
                    {SUB_LABEL[id]}
                  </text>
                </g>
              );
            })}
          </svg>

          {MAIN.map((id) => {
            const n = nodes[id];
            const { w, h } = sizeOf(id);
            const agent = id === "agent";
            const isOpen = n.open === panel;
            const on = lit(id);
            const radius = id === "call" ? "42px 10px 10px 42px" : "10px";
            return (
              <div key={id} className="absolute" style={{ left: POS[id].x, top: POS[id].y, width: w }}>
                {editable(
                  id,
                  <>
                    <span className="relative grid shrink-0 place-items-center">{n.icon}</span>
                    {agent && (
                      <span className="min-w-0 text-left">
                        <span className="block truncate text-[14px] font-bold leading-[1.2]" style={{ color: C.text }}>
                          {n.title}
                        </span>
                        <span className="mt-[2px] block text-[9.5px] leading-[1.3]" style={{ color: C.muted }}>
                          {busy ? "Thinking… instructions, knowledge and the model" : n.detail}
                        </span>
                      </span>
                    )}
                    {agent && (
                      <span className={`absolute right-[10px] top-[8px] rounded-full px-[7px] py-[1px] text-[8px] font-bold ${info.active ? "bg-[#22c55e]/15 text-[#4ade80]" : "bg-white/10 text-[#a3a3ab]"}`}>
                        {info.active ? "Active" : "Off"}
                      </span>
                    )}
                    {on && (
                      <span className="absolute bottom-[4px] right-[5px]">
                        <Loader2 className="h-[13px] w-[13px] animate-spin" style={{ color: C.run }} />
                      </span>
                    )}
                    {id !== "call" && <span className="absolute -left-[5px] top-1/2 h-[16px] w-[7px] -translate-y-1/2 rounded-[2px]" style={{ background: C.edge }} />}
                    {id === "decide" ? (
                      <>
                        <span className="absolute -right-[7px] top-[30%] h-[12px] w-[12px] -translate-y-1/2 rounded-full" style={{ background: C.edge }} />
                        <span className="absolute -right-[7px] top-[70%] h-[12px] w-[12px] -translate-y-1/2 rounded-full" style={{ background: C.edge }} />
                      </>
                    ) : id !== "end" && id !== "person" ? (
                      <span className="absolute -right-[7px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 rounded-full" style={{ background: C.edge }} />
                    ) : null}
                  </>,
                  `relative flex items-center ${agent ? "gap-[12px] px-[16px]" : "justify-center"} cursor-pointer transition-[box-shadow,border-color] ${on ? "ac-glow" : ""}`,
                  {
                    width: w,
                    height: h,
                    borderRadius: radius,
                    background: C.node,
                    border: `2px solid ${on ? C.run : isOpen ? C.open : agent ? "#8d8e96" : C.border}`,
                    boxShadow: isOpen && !on ? "0 0 0 4px rgba(47,138,76,.22)" : "0 6px 14px -8px rgba(0,0,0,.6)",
                  }
                )}
                {!agent && (
                  <div className="pointer-events-none absolute left-1/2 top-full mt-[6px] -translate-x-1/2 text-center" style={{ width: LABEL_W }}>
                    <span className="block text-[11px] font-bold leading-[1.2]" style={{ color: isOpen ? "#fdba74" : C.text }}>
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
            const isOpen = n.open === panel;
            const on = lit(id);
            return (
              <div key={id} className="absolute flex flex-col items-center text-center" style={{ left: POS[id].x, top: POS[id].y, width: SUB_W }}>
                {editable(
                  id,
                  <>
                    {n.icon}
                    {on && (
                      <span className="absolute -bottom-[2px] -right-[2px] grid h-[17px] w-[17px] place-items-center rounded-full" style={{ background: C.node, border: `1.5px solid ${C.run}` }}>
                        <Loader2 className="h-[10px] w-[10px] animate-spin" style={{ color: C.run }} />
                      </span>
                    )}
                    <span className="absolute -top-[5px] left-1/2 h-[9px] w-[9px] -translate-x-1/2 rotate-45" style={{ background: on ? C.run : C.edge }} />
                  </>,
                  `relative grid cursor-pointer place-items-center rounded-full transition-[border-color,box-shadow] ${on ? "ac-glow" : ""}`,
                  {
                    width: SUB_CIRCLE,
                    height: SUB_CIRCLE,
                    background: C.node,
                    border: `2px solid ${on ? C.run : isOpen ? C.open : C.border}`,
                    boxShadow: isOpen && !on ? "0 0 0 4px rgba(47,138,76,.22)" : "0 6px 14px -8px rgba(0,0,0,.6)",
                  }
                )}
                <span className="mt-[6px] text-[10.5px] font-bold leading-[1.2]" style={{ color: isOpen ? "#fdba74" : C.text }}>
                  {n.title}
                </span>
                <span className="text-[8.5px] leading-[1.25]" style={{ color: C.muted }}>
                  {n.detail}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="pointer-events-none absolute left-[12px] top-[10px] flex items-center gap-[7px] rounded-[9px] bg-[#1f1f22]/90 px-[10px] py-[5px] ring-1 ring-white/10">
        <RiRobot2Line className="h-[13px] w-[13px] text-[#2f8a4c]" />
        <span className="max-w-[260px] truncate text-[10px] font-bold text-white">{info.name || "New agent"} · Phone calls</span>
        <span className={`flex items-center gap-[4px] rounded-full px-[7px] py-[1px] text-[8px] font-bold ${info.active ? "bg-[#22c55e]/15 text-[#4ade80]" : "bg-white/10 text-[#a3a3ab]"}`}>
          <span className={`h-[5px] w-[5px] rounded-full ${info.active ? "bg-[#4ade80]" : "bg-[#a3a3ab]"} ${busy ? "animate-ping" : ""}`} /> {busy ? "Running" : info.active ? "Active" : "Off"}
        </span>
      </div>
      <div className="pointer-events-none absolute right-[12px] top-[10px] hidden items-center gap-[5px] rounded-[9px] bg-[#1f1f22]/90 px-[10px] py-[5px] text-[8.5px] text-[#a3a3ab] ring-1 ring-white/10 md:flex">
        <Check className="h-[11px] w-[11px]" /> Click a node to change it
      </div>

      <div className="absolute bottom-[12px] left-1/2 flex -translate-x-1/2 items-center gap-[6px]">
        <button
          type="button"
          onClick={onTest}
          className="flex h-[30px] items-center gap-[5px] rounded-[8px] bg-[#2f8a4c] px-[14px] text-[10px] font-bold text-white shadow-[0_4px_14px_rgba(47,138,76,0.45)] transition hover:bg-[#15633a]"
        >
          <MessageCircle className="h-[13px] w-[13px]" /> Test Chat
        </button>
        {onPhone && (
          <button
            type="button"
            onClick={onPhone}
            className="flex h-[30px] items-center gap-[5px] rounded-[8px] bg-[#1f1f22] px-[14px] text-[10px] font-bold text-white ring-1 ring-white/20 transition hover:ring-white/40"
          >
            <PhoneCall className="h-[13px] w-[13px]" /> Phone Call
          </button>
        )}
      </div>
    </div>
  );
}

const short = (text: string, n: number) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);
