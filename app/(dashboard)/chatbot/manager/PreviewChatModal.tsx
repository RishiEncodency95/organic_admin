"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { ExternalLink, RotateCcw, Send, X } from "lucide-react";
import { BotAvatar, LOGO } from "./managerUi";
import { chatbotManagerApi } from "@/lib/chatbotManagerApi";

/*
 * Clickable preview of the draft Welcome Menu, opened from the manager header's "Preview".
 * Menu clicks follow the draft buttons; typed questions and next options are answered by the
 * real bot with the draft (unpublished) answers and knowledge. Nothing is saved as a chat. Mount it only while open, so every opening starts a fresh conversation. Closes from ✕ or Escape. Rendered into document.body so the page zoom does not
 * shrink it.
 */

export type PreviewButton = {
  id: number;
  label: string;
  hindi: string;
  action: string;
  reply: string;
  options: string[];
  target: string;
  active: boolean;
};

type Message = { from: "bot" | "user"; text: string; pills?: { label: string; run: () => void }[]; note?: string; link?: string };

type Props = {
  open: boolean;
  buttons: PreviewButton[];
  /** Hindi text for sample strings (falls back to the English text) */
  hindi: Record<string, string>;
  onClose: () => void;
};

export default function PreviewChatModal({ open, buttons, hindi, onClose }: Props) {
  const [lang, setLang] = useState<"en" | "hi">("en");
  // null = fresh conversation (just the welcome message)
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const t = (text: string) => (lang === "hi" ? hindi[text] ?? text : text);
  const active = buttons.filter((b) => b.active);
  const labelOf = (b: PreviewButton) => (lang === "hi" && b.hindi ? b.hindi : b.label);

  const menuPills = () => active.map((b) => ({ label: labelOf(b), run: () => press(b) }));

  const welcome = (): Message => ({
    from: "bot",
    text: lang === "hi" ? "नमस्ते 🙏\nमैं ऑर्गेनिक मित्र हूँ। बताइए, मैं आपकी क्या मदद कर सकती हूँ?" : "Namaste 🙏\nI’m Organic Mitra, Bharat Organic Expo’s assistant. How can I help you today?",
    pills: menuPills(),
  });
  const shown = messages ?? [welcome()];

  const backToMenu = { label: lang === "hi" ? "↩ मुख्य मेनू" : "↩ Main menu", run: () => say(lang === "hi" ? "मुख्य मेनू" : "Main menu", { from: "bot", text: lang === "hi" ? "और किसमें मदद करूँ?" : "What else can I help with?", pills: menuPills() }) };

  /** Adds the visitor's click and the bot's answer, removing the old buttons */
  const say = (userText: string, reply: Message) =>
    setMessages((prev) => [...(prev ?? [welcome()]).map((m) => ({ ...m, pills: undefined })), { from: "user", text: userText }, reply]);

  const press = (b: PreviewButton) => {
    const reply = t(b.reply) || "…";
    switch (b.action) {
      case "Show Options":
        return say(labelOf(b), {
          from: "bot",
          text: reply,
          pills: [
            ...b.options.filter((o) => o.trim()).map((o) => ({
              label: t(o),
              run: () => ask(t(o)),
            })),
            backToMenu,
          ],
        });
      case "Open Link":
        return say(labelOf(b), { from: "bot", text: reply, link: b.target, pills: [backToMenu] });
      case "Open Form":
        return say(labelOf(b), { from: "bot", text: reply, note: `“${b.target || "Form"}” form opens here`, pills: [backToMenu] });
      case "Talk to Team":
        return say(labelOf(b), { from: "bot", text: reply, note: `Hands over to ${b.target || "the team"}`, pills: [backToMenu] });
      default:
        return say(labelOf(b), { from: "bot", text: reply, pills: [backToMenu] });
    }
  };

  /** Sends a question to the real bot (draft knowledge) and shows its reply */
  const ask = (question: string) => {
    const q = question.trim();
    if (!q || thinking) return;
    const history = (messages ?? [])
      .filter((m) => m.text && m.text !== "…")
      .map((m) => ({ role: m.from === "user" ? ("user" as const) : ("assistant" as const), content: m.text }))
      .slice(-10);
    setInput("");
    setThinking(true);
    setMessages((prev) => [...(prev ?? [welcome()]).map((m) => ({ ...m, pills: undefined })), { from: "user", text: q }, { from: "bot", text: "…" }]);
    chatbotManagerApi
      .test({ question: q, mode: "draft", language: lang === "hi" ? "हिंदी" : "Auto", history })
      .then((r): Message => ({ from: "bot", text: r.text, note: r.found ? undefined : lang === "hi" ? "पक्का जवाब नहीं — Review Queue में जाएगा" : "No verified answer — goes to the Review Queue", pills: [backToMenu] }))
      .catch((e: Error): Message => ({ from: "bot", text: e.message || "The AI could not reply.", note: "Error", pills: [backToMenu] }))
      .then((reply) => setMessages((prev) => [...(prev ?? []).slice(0, -1), reply]))
      .finally(() => setThinking(false));
  };

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 font-sans">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-[#0f3220]/55 backdrop-blur-[2px]" />

      <div role="dialog" aria-modal="true" aria-label="Chatbot preview" className="relative flex h-[560px] max-h-[calc(100vh-32px)] w-[400px] max-w-full flex-col overflow-hidden rounded-[22px] bg-[#f3f9f4] shadow-[0_18px_50px_rgba(10,30,74,0.28)]">
        {/* Header */}
        <div className="flex h-[60px] shrink-0 items-center gap-[12px] bg-gradient-to-r from-[#124f2f] via-[#166b40] to-[#166b40] border-b-[3px] border-[#2f8a4c] px-[16px] text-white">
          <span className="grid h-[40px] w-[40px] shrink-0 place-items-center rounded-full bg-white p-[5px] ring-2 ring-[#2f8a4c]/70">
            <Image src={LOGO} alt="Organic Mitra" width={64} height={64} className="h-[30px] w-[30px] object-contain" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13.2px] font-semibold leading-tight">Organic Mitra</p>
            <p className="text-[11.2px] text-white/80">Draft preview — not live</p>
          </div>
          <div className="flex items-center rounded-full bg-white/15 p-[2px] text-[11.2px] font-bold">
            {(["en", "hi"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => {
                  setLang(l);
                  setMessages(null);
                }} aria-pressed={lang === l} className={`rounded-full px-[8px] py-[3px] transition ${lang === l ? "bg-white text-[#15633a] shadow" : "text-white/85 hover:text-white"}`}>
                {l === "en" ? "EN" : "हिं"}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setMessages(null)} aria-label="Restart conversation" title="Restart" className="grid h-[28px] w-[28px] place-items-center rounded-full hover:bg-white/10">
            <RotateCcw className="h-[17px] w-[17px]" />
          </button>
          <button type="button" onClick={onClose} aria-label="Close preview" className="grid h-[28px] w-[28px] place-items-center rounded-full hover:bg-white/10">
            <X className="h-[20px] w-[20px]" />
          </button>
        </div>

        {/* Messages */}
        <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-[10px] overflow-y-auto px-[12px] py-[9px]">
          {shown.map((m, i) =>
            m.from === "user" ? (
              <span key={i} className="max-w-[80%] self-end rounded-[16px] rounded-tr-[6px] bg-gradient-to-br from-[#166b40] to-[#15633a] text-white shadow-[0_2px_6px_rgba(21,99,58,0.25)] px-[14px] py-[6px] text-[12.2px]">
                {m.text}
              </span>
            ) : (
              <div key={i} className="flex items-start gap-[10px]">
                <BotAvatar size={32} />
                <div className="min-w-0 max-w-[290px]">
                  <div className="whitespace-pre-line rounded-[16px] rounded-tl-[6px] bg-white text-[#1f3a2c] shadow-[0_1px_3px_rgba(10,30,74,0.10)] px-[12px] py-[7px] text-[12.2px] leading-snug">{m.text}</div>
                  {m.link && (
                    <a
                      href={/^https?:\/\//.test(m.link) ? m.link : `https://${m.link}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-[5px] inline-flex max-w-full items-center gap-[6px] rounded-[7px] px-[10px] py-[4px] text-[12.2px] border border-[#2f8a4c]/40 bg-[#fff6ef] font-semibold text-[#b84a08] transition hover:bg-[#ffecdf]"
                    >
                      <ExternalLink className="h-[14px] w-[14px] shrink-0" /> <span className="truncate">{m.link || "Link not set"}</span>
                    </a>
                  )}
                  {m.note && <p className="mt-[4px] text-[11.2px] italic text-[#64748b]">{m.note}</p>}
                  {m.pills && m.pills.length > 0 && (
                    <div className="mt-[5px] flex flex-wrap gap-[6px]">
                      {m.pills.map((p) => (
                        <button key={p.label} type="button" onClick={p.run} className="inline-flex h-[28px] items-center rounded-[7px] px-[11px] text-[12.2px] border border-[#2f8a4c]/40 bg-[#fff6ef] font-semibold text-[#b84a08] transition hover:bg-[#ffecdf]">
                          {p.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          )}
          {active.length === 0 && <p className="text-center text-[12.2px] text-[#b45309]">No active buttons — turn at least one button on to show the menu.</p>}
        </div>

        {/* Input: typed questions go to the real bot */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="flex shrink-0 items-center gap-[10px] border-t border-[#e3eee6] bg-white px-[14px] py-[6px]"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={500}
            placeholder={lang === "hi" ? "सवाल लिखें…" : "Type a question…"}
            aria-label="Preview question"
            className="h-[32px] min-w-0 flex-1 rounded-full border border-[#d6e8da] px-[16px] text-[12.2px] text-[#1f3a2c] shadow-[0_1px_3px_0_rgba(0,0,0,0.02),0_0_0_1px_rgba(27,31,35,0.15)] outline-none placeholder:text-[#8a97ad] focus:border-[#166b40]"
          />
          <button
            type="submit"
            disabled={!input.trim() || thinking}
            aria-label="Send"
            className="grid h-[32px] w-[32px] place-items-center rounded-full bg-gradient-to-br from-[#2f8a4c] to-[#15633a] text-white transition hover:brightness-110 disabled:opacity-50"
          >
            <Send className="h-[17px] w-[17px]" />
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
