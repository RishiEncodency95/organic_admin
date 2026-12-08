"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, Bot, Loader2, RotateCcw, Send, UserRound, Volume2, X } from "lucide-react";
import { BADGE, badge, mutedText, outlineBtn, rowText } from "@/components/chatbot/chatbotTheme";
import { errorText, inputCls, textareaCls } from "@/components/calling/callingUi";
import { callingApi, type VoiceAgentInput } from "@/lib/callingApi";

/*
 * An agent's test chat (beside its canvas): type what a caller would say, the agent answers as it would on the phone —
 * with what is on the screen, saved or not. Incoming or outgoing (with the call's reason and what it knows about them);
 * each reply can be heard in the agent's voice.
 */

type Line = { role: "user" | "assistant"; text: string; looked?: { files: string[]; training: number } };

export default function AgentTestChat({
  form,
  onClose,
  onBusy,
  onHear,
}: {
  form: VoiceAgentInput;
  onClose: () => void;
  onBusy: (busy: boolean) => void;
  /** Plays a reply in the agent's voice */
  onHear?: (text: string) => void;
}) {
  const [direction, setDirection] = useState<"inbound" | "outbound">(form.direction === "outbound" ? "outbound" : "inbound");
  const [purpose, setPurpose] = useState("");
  const [context, setContext] = useState("");
  const [lines, setLines] = useState<Line[] | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);
  const bottom = useRef<HTMLDivElement>(null);
  // The latest of what is on the screen, for the greeting when the chat (re)starts
  const latest = useRef({ form, purpose, context });
  useEffect(() => {
    latest.current = { form, purpose, context };
  });

  // The call starts: the agent's greeting
  useEffect(() => {
    let cancelled = false;
    const { form: agent, purpose: why, context: about } = latest.current;
    callingApi.agents
      .test({ agent, direction, purpose: why || undefined, context: about || undefined })
      .then((r) => !cancelled && setLines([{ role: "assistant", text: r.text }]))
      .catch((e) => {
        if (cancelled) return;
        setLines([]);
        setError(errorText(e, "The test couldn't start"));
      });
    return () => {
      cancelled = true;
    };
  }, [direction, round]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [lines, sending]);

  const restart = () => {
    setLines(null);
    setError("");
    setRound((r) => r + 1);
  };

  const send = async () => {
    const message = input.trim();
    if (!message || sending || !lines) return;
    const before = lines;
    setLines([...before, { role: "user", text: message }]);
    setInput("");
    setSending(true);
    setError("");
    onBusy(true);
    try {
      // The greeting opens the call (the backend adds it): the rest is the conversation so far
      const history = before.slice(1).map((l) => ({ role: l.role, content: l.text }));
      const r = await callingApi.agents.test({ agent: form, direction, purpose: purpose || undefined, context: context || undefined, message, history });
      setLines((now) => [...(now || []), { role: "assistant", text: r.text, looked: r.looked }]);
    } catch (e) {
      setError(errorText(e, "No reply"));
    } finally {
      setSending(false);
      onBusy(false);
    }
  };

  return (
    <aside className="fixed bottom-0 right-0 top-[64px] z-40 flex w-full max-w-[400px] flex-col border-l border-[#e2e8f0] bg-white shadow-[-12px_0_30px_-12px_rgba(10,30,74,0.25)]">
      <div className="flex items-center justify-between gap-[8px] border-b border-[#e2e8e4] bg-[#15633a] px-[12px] py-[9px] text-white">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold">Test Chat · {form.name || "New agent"}</p>
          <p className="text-[8px] text-white/70">Type what a caller would say — it answers as on the phone</p>
        </div>
        <div className="flex items-center gap-[4px]">
          <button type="button" onClick={restart} title="Start over" className="grid h-[26px] w-[26px] place-items-center rounded-[6px] bg-white/10 hover:bg-white/20">
            <RotateCcw className="h-[12px] w-[12px]" />
          </button>
          <button type="button" onClick={onClose} title="Close" className="grid h-[26px] w-[26px] place-items-center rounded-[6px] bg-white/10 hover:bg-white/20">
            <X className="h-[13px] w-[13px]" />
          </button>
        </div>
      </div>

      <div className="space-y-[7px] border-b border-[#f0f0ec] bg-[#fafafa] px-[12px] py-[8px]">
        <div className="flex items-center gap-[2px] rounded-[6px] border border-[#e2e8e4] bg-white p-[3px]">
          {(
            [
              ["inbound", "Someone calls"],
              ["outbound", "She calls them"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                if (value === direction) return;
                setLines(null);
                setError("");
                setDirection(value);
              }}
              className={`flex-1 rounded-[5px] px-[8px] py-[4px] text-[8.5px] font-semibold transition ${direction === value ? "bg-[#15633a] text-white" : "text-[#334155] hover:bg-[#f1f5f9]"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {direction === "outbound" && (
          <>
            <input value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Why she calls (e.g. आपने प्री-बुकिंग फ़ॉर्म भरा था…)" className={inputCls} />
            <textarea value={context} onChange={(e) => setContext(e.target.value)} rows={2} placeholder="What she knows about them (e.g. Book a Stand form: organic spices, Jaipur)" className={textareaCls} />
            <button type="button" onClick={restart} className={`${outlineBtn} w-full`}>
              <RotateCcw className="h-[11px] w-[11px]" /> Start the call with these
            </button>
          </>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-[8px] overflow-y-auto px-[12px] py-[10px]">
        {!lines && (
          <div className={`flex items-center gap-2 ${mutedText}`}>
            <Loader2 className="h-[13px] w-[13px] animate-spin" /> The call is connecting…
          </div>
        )}
        {(lines || []).map((l, i) => {
          const agent = l.role === "assistant";
          return (
            <div key={i} className={`flex gap-[6px] ${agent ? "" : "flex-row-reverse"}`}>
              <span className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full text-white ${agent ? "bg-[#15633a]" : "bg-[#2f8a4c]"}`}>
                {agent ? <Bot className="h-[12px] w-[12px]" /> : <UserRound className="h-[12px] w-[12px]" />}
              </span>
              <div className={`max-w-[82%] rounded-[8px] px-[9px] py-[6px] ${agent ? "bg-[#ebf6ee]" : "bg-[#fdf6e3]"}`}>
                <p className="whitespace-pre-wrap text-[9px] font-medium leading-[1.5] text-[#183a28]">{l.text}</p>
                {agent && (
                  <div className="mt-[4px] flex flex-wrap items-center gap-[4px]">
                    {onHear && (
                      <button type="button" onClick={() => onHear(l.text)} className="inline-flex items-center gap-[3px] text-[7.5px] font-bold text-[#166b40] hover:underline">
                        <Volume2 className="h-[10px] w-[10px]" /> Hear
                      </button>
                    )}
                    {l.looked && (l.looked.files.length > 0 || l.looked.training > 0) && (
                      <span className={`${badge} ${BADGE.green}`} title={l.looked.files.join(", ")}>
                        <BookOpen className="h-[9px] w-[9px]" />
                        {[l.looked.files.length ? `${l.looked.files.length} file${l.looked.files.length === 1 ? "" : "s"}` : "", l.looked.training ? "AI Training" : ""].filter(Boolean).join(" + ")}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {sending && (
          <div className={`flex items-center gap-2 ${mutedText}`}>
            <Loader2 className="h-[12px] w-[12px] animate-spin" /> Thinking…
          </div>
        )}
        {error && <p className="text-[8.5px] font-semibold text-[#c62828]">{error}</p>}
        <div ref={bottom} />
      </div>

      <div className="border-t border-[#e2e8e4] p-[10px]">
        <div className="flex items-end gap-[6px]">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            rows={2}
            placeholder="जैसे: मुझे ऑर्गेनिक मसालों का स्टॉल लगाना है, रेट क्या है…"
            className={`${textareaCls} flex-1`}
          />
          <button type="button" onClick={send} disabled={!input.trim() || sending || !lines} className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[7px] bg-[#2f8a4c] text-white disabled:opacity-40">
            <Send className="h-[13px] w-[13px]" />
          </button>
        </div>
        <p className={`mt-[4px] ${mutedText}`}>
          Tools don&apos;t run here: it says in [brackets] what would happen (call back, transfer, end). The <span className={rowText}>Phone Call</span> button calls your phone for the real
          thing.
        </p>
      </div>
    </aside>
  );
}
