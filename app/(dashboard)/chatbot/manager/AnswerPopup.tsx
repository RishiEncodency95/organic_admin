"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, Plus, Sparkles, Trash2, Undo2, X } from "lucide-react";
import { chatbotManagerApi } from "@/lib/chatbotManagerApi";
import { Select } from "./managerUi";
import type { Answer, NextAction, Status, Topic } from "./QuestionsAnswersTab";

/*
 * A question of Questions & Answers, opened from its row: the question, its topic, the other ways it is asked and its
 * answer in English and Hindi, all editable; "Regenerate with AI" writes the answer again from the draft knowledge
 * (nothing is saved until Save or Approve). Closes from ✕ or Cancel (asking first when something was changed), or
 * Escape when nothing was. Rendered into document.body, like the other Manager popups.
 */

type Props = {
  /** null keeps the popup closed */
  answer: Answer | null;
  /** Not in the list yet ("Add Answer"): added on Save or Approve */
  isNew?: boolean;
  topics: readonly Topic[];
  /** What Organic Mitra offers after this answer, and where it leads */
  nextActions: readonly NextAction[];
  targets: Record<NextAction, string[]>;
  onClose: () => void;
  /** Saves it as it is (`status` unchanged), approved, or taken back to review; returns a problem to show, or "" */
  onSave: (answer: Answer, action?: "approve" | "disapprove") => string;
  onDelete: (answer: Answer) => void;
};

const STATUS_PILL: Record<Status, string> = {
  Approved: "bg-[#e6f6ea] text-[#15803d] [&>i]:bg-[#16a34a]",
  Draft: "bg-[#f1f3f5] text-[#475569] [&>i]:bg-[#94a3b8]",
  "Needs Review": "bg-[#fdf3e1] text-[#d97706] [&>i]:bg-[#f59e0b]",
};

const field =
  "w-full rounded-[7px] border border-[#cbd5e1] bg-white px-[12px] text-[12.2px] text-[#0f172a] outline-none transition placeholder:text-[#94a3b8] focus:border-[#15633a] focus:ring-2 focus:ring-[#15633a]/15";
const label = "mb-[4px] block text-[12.2px] font-medium text-[#0f172a]";

/** Mount with `key={answer.id}` so each question starts from its saved words */
export default function AnswerPopup({ answer, isNew = false, topics, nextActions, targets, onClose, onSave, onDelete }: Props) {
  const [edit, setEdit] = useState<Answer | null>(answer);
  const [newPhrase, setNewPhrase] = useState("");
  const [writing, setWriting] = useState(false);
  // What the AI said about its answer, or a problem to show
  const [note, setNote] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);
  const [askDiscard, setAskDiscard] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const open = answer !== null;
  const changed = Boolean(answer && edit && JSON.stringify(answer) !== JSON.stringify(edit));

  const close = () => (changed ? setAskDiscard(true) : onClose());

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // Escape closes it only when nothing was changed (so no edit is lost by a stray key)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !changed && !writing) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, changed, writing, onClose]);

  if (!answer || !edit || typeof document === "undefined") return null;

  const set = (patch: Partial<Answer>) => {
    setEdit({ ...edit, ...patch });
    if (note?.tone === "error") setNote(null);
  };

  const addPhrase = () => {
    const phrase = newPhrase.trim();
    if (phrase && !edit.phrases.some((p) => p.toLowerCase() === phrase.toLowerCase())) set({ phrases: [...edit.phrases, phrase] });
    setNewPhrase("");
  };

  // The answer written again by the AI, in both languages, from the draft knowledge
  const regenerate = async () => {
    if (writing) return;
    if (!edit.question.trim()) {
      setNote({ tone: "error", text: "Write the question first." });
      return;
    }
    setWriting(true);
    setNote(null);
    try {
      const written = await chatbotManagerApi.draftAnswer({ question: edit.question.trim(), phrases: edit.phrases, id: edit.id });
      setEdit((current) => (current ? { ...current, answer: { en: written.en || current.answer.en, hi: written.hi || current.answer.hi } } : current));
      setNote(
        written.found
          ? { tone: "ok", text: "Written by AI from your knowledge. Check it, change anything you like, then Save or Approve." }
          : { tone: "warn", text: "Your knowledge doesn't fully answer this, so the AI kept it general. Check the facts with the team before approving." }
      );
    } catch (error) {
      setNote({ tone: "error", text: (error as Error)?.message || "The AI could not write an answer. Please try again." });
    } finally {
      setWriting(false);
    }
  };

  const save = (action?: "approve" | "disapprove") => {
    const problem = onSave(edit, action);
    if (problem) setNote({ tone: "error", text: problem });
  };

  const approved = answer.status === "Approved";

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 font-sans">
      <div aria-hidden="true" className="absolute inset-0 bg-[#0f3220]/55 backdrop-blur-[2px]" />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="answer-popup-title"
        className="relative flex max-h-[calc(100vh-32px)] w-[680px] max-w-full flex-col rounded-[14px] bg-white text-[#0f172a] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.45)]"
      >
        <div className="min-h-0 overflow-y-auto px-[18px] pb-[12px] pt-[12px]">
          {/* Header */}
          <div className="flex items-start gap-[12px]">
            <div className="min-w-0 flex-1">
              <h2 id="answer-popup-title" className="text-[15.2px] font-bold leading-tight text-[#14532d]">
                {isNew ? "New Question & Answer" : "Question & Answer"}
              </h2>
              <p className="mt-[2px] text-[12.2px] text-[#475569]">
                {isNew ? "Write the question and its answer (or let AI write it), then save or approve it." : "Change the question or its answer, write it again with AI, then save or approve it."}
              </p>
            </div>
            <span className={`mt-[4px] inline-flex h-[26px] shrink-0 items-center gap-[8px] rounded-[6px] px-[10px] text-[12.2px] ${STATUS_PILL[answer.status]}`}>
              <i className="h-[8px] w-[8px] rounded-full" />
              {isNew ? "New" : answer.status}
            </span>
            <button ref={closeRef} type="button" onClick={close} aria-label="Close" className="-mr-[6px] grid h-[28px] w-[28px] shrink-0 place-items-center rounded-full transition hover:bg-slate-100">
              <X className="h-[20px] w-[20px]" />
            </button>
          </div>

          {/* Question and topic */}
          <div className="mt-[10px] grid grid-cols-[minmax(0,1fr)_220px] gap-[14px]">
            <label className="block">
              <span className={label}>
                Question <span className="text-[#dc2626]">*</span>
              </span>
              <input value={edit.question} onChange={(e) => set({ question: e.target.value })} maxLength={150} className={`${field} h-[34px]`} />
            </label>
            <div>
              <span className={label}>Topic</span>
              <Select value={edit.topic} options={topics} onChange={(topic) => set({ topic })} label="Topic" selectClassName="!h-[34px] !text-[12.2px]" />
            </div>
          </div>

          {/* Other ways it is asked */}
          <p className={`${label} mt-[10px]`}>Similar questions</p>
          <div className="flex flex-wrap items-center gap-[8px]">
            {edit.phrases.map((p) => (
              <span key={p} className="inline-flex h-[28px] items-center gap-[10px] rounded-full bg-[#f1f3f5] pl-[14px] pr-[10px] text-[12.2px] text-[#0f172a]">
                {p}
                <button type="button" aria-label={`Remove ${p}`} onClick={() => set({ phrases: edit.phrases.filter((x) => x !== p) })} className="text-[#334155] hover:text-[#dc2626]">
                  <X className="h-[14px] w-[14px]" />
                </button>
              </span>
            ))}
            <span className="inline-flex items-center gap-[6px]">
              <input
                value={newPhrase}
                onChange={(e) => setNewPhrase(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addPhrase();
                  }
                }}
                maxLength={80}
                placeholder="Another way to ask it"
                className="h-[28px] w-[200px] rounded-full border border-[#cbd5e1] px-[12px] text-[12.2px] outline-none focus:border-[#15633a]"
              />
              <button
                type="button"
                onClick={addPhrase}
                disabled={!newPhrase.trim()}
                aria-label="Add this way of asking"
                className="grid h-[28px] w-[28px] place-items-center rounded-full border border-[#8fc9a0] text-[#15633a] transition hover:bg-[#f3f9f4] disabled:opacity-40"
              >
                <Plus className="h-[15px] w-[15px]" />
              </button>
            </span>
          </div>

          {/* The answer, in both languages */}
          <div className="mt-[12px] flex items-center justify-between">
            <p className="text-[12.2px] font-medium text-[#0f172a]">
              Answer <span className="text-[#dc2626]">*</span> <span className="font-normal text-[#64748b]">(English or हिंदी, or both)</span>
            </p>
            <button
              type="button"
              onClick={regenerate}
              disabled={writing}
              className="inline-flex h-[30px] items-center gap-[7px] rounded-[7px] border border-[#c7b8f5] bg-[#f5f1ff] px-[12px] text-[12.2px] font-medium text-[#5b21b6] transition hover:bg-[#ece4ff] disabled:opacity-60"
            >
              {writing ? <Loader2 className="h-[15px] w-[15px] animate-spin" /> : <Sparkles className="h-[15px] w-[15px]" />}
              {writing ? "Writing…" : "Regenerate with AI"}
            </button>
          </div>
          <label className="mt-[6px] block">
            <span className="mb-[3px] block text-[11.2px] text-[#475569]">English</span>
            <textarea
              value={edit.answer.en}
              onChange={(e) => set({ answer: { ...edit.answer, en: e.target.value } })}
              rows={3}
              maxLength={1000}
              disabled={writing}
              placeholder="The answer in English"
              className={`${field} resize-y py-[7px] leading-snug disabled:bg-slate-50`}
            />
          </label>
          <label className="mt-[6px] block">
            <span className="mb-[3px] block text-[11.2px] text-[#475569]">हिंदी</span>
            <textarea
              value={edit.answer.hi}
              onChange={(e) => set({ answer: { ...edit.answer, hi: e.target.value } })}
              rows={3}
              maxLength={1000}
              disabled={writing}
              placeholder="हिंदी / Hinglish में जवाब"
              className={`${field} resize-y py-[7px] leading-snug disabled:bg-slate-50`}
            />
          </label>

          {/* What Organic Mitra offers after this answer */}
          <p className={`${label} mt-[10px]`}>Optional next action</p>
          <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-[14px]">
            <Select
              value={edit.nextAction}
              options={nextActions}
              onChange={(nextAction) => set({ nextAction, nextTarget: targets[nextAction][0] })}
              label="Next action"
              selectClassName="!h-[34px] !text-[12.2px]"
            />
            <fieldset disabled={edit.nextAction === "None"} className="min-w-0 disabled:opacity-50" title={edit.nextAction === "None" ? "Choose a next action first" : undefined}>
              <Select
                value={edit.nextTarget}
                options={[...new Set([edit.nextTarget, ...targets[edit.nextAction]])]}
                onChange={(nextTarget) => set({ nextTarget })}
                label="Next action target"
                selectClassName="!h-[34px] !text-[12.2px] disabled:cursor-not-allowed"
              />
            </fieldset>
          </div>

          {note && (
            <p
              role={note.tone === "error" ? "alert" : "status"}
              className={`mt-[6px] rounded-[7px] px-[12px] py-[6px] text-[11.2px] ${
                note.tone === "ok" ? "bg-[#eefaf1] text-[#166534]" : note.tone === "warn" ? "bg-[#fdf3e1] text-[#92400e]" : "bg-[#fdf2f2] text-[#b91c1c]"
              }`}
            >
              {note.text}
            </p>
          )}
          <p className="mt-[6px] rounded-[7px] bg-[#f3f5f8] px-[12px] py-[6px] text-[11.2px] text-[#334155]">
            An approved answer is used by Organic Mitra at once and saved in AI Training → Knowledge; taking the approval back removes it.
          </p>

          {/* Actions */}
          {askDiscard ? (
            <div className="mt-[10px] flex items-center gap-[10px] rounded-[8px] bg-[#fdf2f2] px-[12px] py-[8px]">
              <p className="flex-1 text-[12.2px] text-[#7f1d1d]">Close without saving your changes?</p>
              <button type="button" onClick={() => setAskDiscard(false)} className="h-[28px] rounded-[7px] border border-[#cbd5e1] bg-white px-[14px] text-[12.2px] font-medium transition hover:bg-slate-50">
                Keep editing
              </button>
              <button type="button" onClick={onClose} className="h-[28px] rounded-[7px] bg-[#dc2626] px-[14px] text-[12.2px] font-semibold text-white transition hover:bg-[#b91c1c]">
                Discard
              </button>
            </div>
          ) : (
            <div className="mt-[10px] flex items-center gap-[10px]">
              {!isNew && (
                <button
                  type="button"
                  onClick={() => onDelete(answer)}
                  className="inline-flex h-[30px] items-center gap-[7px] rounded-[7px] border border-[#f3a5a5] bg-white px-[12px] text-[12.2px] font-medium text-[#dc2626] transition hover:bg-[#fdf2f2]"
                >
                  <Trash2 className="h-[15px] w-[15px]" /> Remove
                </button>
              )}
              <button type="button" onClick={close} className="ml-auto h-[30px] rounded-[7px] border border-[#cbd5e1] bg-white px-[16px] text-[12.2px] font-medium transition hover:bg-slate-50">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => save()}
                disabled={writing}
                className="h-[30px] rounded-[7px] border border-[#15633a] bg-white px-[16px] text-[12.2px] font-semibold text-[#15633a] transition hover:bg-[#f3f9f4] disabled:opacity-60"
              >
                Save
              </button>
              {approved ? (
                <button
                  type="button"
                  onClick={() => save("disapprove")}
                  disabled={writing}
                  className="inline-flex h-[30px] items-center gap-[7px] rounded-[7px] border border-[#f5c98a] bg-[#fff7eb] px-[14px] text-[12.2px] font-semibold text-[#b45309] transition hover:border-[#b45309] disabled:opacity-60"
                >
                  <Undo2 className="h-[15px] w-[15px]" /> Disapprove
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => save("approve")}
                  disabled={writing}
                  className="inline-flex h-[30px] items-center gap-[7px] rounded-[7px] bg-[#15803d] px-[14px] text-[12.2px] font-semibold text-white shadow-sm transition hover:bg-[#126c34] disabled:opacity-60"
                >
                  <Check className="h-[15px] w-[15px]" /> Approve
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
