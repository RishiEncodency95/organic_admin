"use client";

import { useState } from "react";
import { Languages, Loader2 } from "lucide-react";

/*
 * Translate (26 Nov 2026): a conversation in another language, to read — Chatbot → Chat Conversations and AI Calling →
 * Call Conversations. The bar under the conversation's header: the languages offered at once, any other typed, and
 * "Show original" while it is shown translated. Translated by OpenAI on the server; the page keeps it for this visit of
 * the conversation only (another conversation, or going back, shows it in its own language again). Nothing is changed.
 */

// The languages offered at once (any other can be typed)
export const TRANSLATE_LANGUAGES = [
  "English",
  "Hindi",
  "Hinglish",
  "Gujarati",
  "Punjabi",
  "Marathi",
  "Bengali",
  "Tamil",
  "Telugu",
  "Kannada",
  "Malayalam",
  "Urdu",
  "Haryanvi",
  "Bhojpuri",
  "French",
  "Spanish",
  "Arabic",
];

export default function TranslateBar({
  open,
  shownIn,
  translating,
  error,
  onTranslate,
  onOriginal,
}: {
  /** the languages are shown (the header's Translate button) */
  open: boolean;
  /** the language the conversation is shown in now (null: its own) */
  shownIn: string | null;
  /** the language it is being translated into ("" when none) */
  translating: string;
  error: string;
  onTranslate: (language: string) => void;
  onOriginal: () => void;
}) {
  const [other, setOther] = useState("");
  if (!open && !shownIn && !error) return null;
  return (
    <div className="shrink-0 border-b border-[#cfe3c6] bg-[#f7fbf4] px-[18px] py-[9px]">
      {shownIn && (
        <p className="mb-[6px] flex flex-wrap items-center gap-[8px] text-[9.5px] font-semibold text-[#23471d]">
          <Languages className="h-[12px] w-[12px]" /> Shown in {shownIn} (translated by AI, only for you)
          <button type="button" onClick={onOriginal} className="rounded-full bg-[#23471d] px-[10px] py-[2px] text-[9px] font-bold text-white hover:brightness-110">
            Show original
          </button>
        </p>
      )}
      {open && (
        <>
          <div className="flex flex-wrap gap-[5px]">
            {TRANSLATE_LANGUAGES.map((language) => (
              <button
                key={language}
                type="button"
                disabled={Boolean(translating)}
                onClick={() => onTranslate(language)}
                className={`inline-flex items-center gap-[4px] rounded-full border px-[10px] py-[3px] text-[9.5px] font-semibold transition disabled:opacity-60 ${
                  shownIn === language ? "border-[#23471d] bg-[#23471d] text-white" : "border-[#cfe0b8] bg-white text-[#23471d] hover:bg-[#fdf0dc]"
                }`}
              >
                {translating === language && <Loader2 className="h-[10px] w-[10px] animate-spin" />}
                {language}
              </button>
            ))}
          </div>
          <form
            className="mt-[6px] flex gap-[6px]"
            onSubmit={(e) => {
              e.preventDefault();
              if (other.trim()) onTranslate(other.trim());
            }}
          >
            <input
              value={other}
              onChange={(e) => setOther(e.target.value)}
              placeholder="Any other language (e.g. German, Odia)"
              className="h-[28px] min-w-0 max-w-[260px] flex-1 rounded-[7px] border border-[#cfe0b8] bg-white px-[9px] text-[10px] outline-none focus:border-[#23471d]"
            />
            <button
              type="submit"
              disabled={!other.trim() || Boolean(translating)}
              className="inline-flex h-[28px] items-center gap-[4px] rounded-[7px] bg-[#23471d] px-[10px] text-[9.5px] font-semibold text-white disabled:opacity-50"
            >
              {translating && translating === other.trim() ? <Loader2 className="h-[11px] w-[11px] animate-spin" /> : <Languages className="h-[11px] w-[11px]" />}
              Translate
            </button>
          </form>
          {translating && <p className="mt-[5px] text-[9px] text-[#6c7587]">Translating into {translating}…</p>}
        </>
      )}
      {error && <p className="mt-[5px] text-[9px] font-semibold text-red-600">{error}</p>}
    </div>
  );
}
