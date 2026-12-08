"use client";

import { useMemo, useState } from "react";

/*
 * Sarvam speaker picker (28 Nov 2026): every speaker always in view, grouped by voice (a datalist showed only the names
 * matching what the box held, so with one picked the rest were hidden), each with a readable name, and "Another Sarvam
 * speaker" to type any of Sarvam's other names.
 */

const OTHER = "__other";
const LANG: Record<string, string> = { hi: "Hindi", en: "English", enhi: "Hinglish" };
const MALE = new Set(["shubh"]);

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "sanchita_hi_ads_formal" → "Sanchita · advertisement formal (Hindi)"; a bare name ("ishita") stays as it is */
export const sarvamSpeakerLabel = (id: string) => {
  const [name, lang, ...style] = id.split("_");
  if (!lang) return id;
  const kind = style.join(" ").replace(/^ads\b/, "advertisement");
  return `${cap(name)} · ${kind || "default"} (${LANG[lang] || lang}${MALE.has(name) ? ", male" : ""})`;
};

export function SarvamSpeakerPicker({
  id,
  value,
  speakers,
  onChange,
  selectClass,
  inputClass,
}: {
  id?: string;
  value: string;
  speakers: string[];
  onChange: (speaker: string) => void;
  selectClass: string;
  inputClass: string;
}) {
  const [typing, setTyping] = useState(false);
  // (a name not in the list, typed before or saved, shows in the box below the list)
  const showInput = typing || (Boolean(value) && !speakers.includes(value));
  const groups = useMemo(() => {
    const byVoice = new Map<string, string[]>();
    for (const sp of speakers) {
      const who = cap(sp.split("_")[0]);
      byVoice.set(who, [...(byVoice.get(who) || []), sp]);
    }
    return [...byVoice];
  }, [speakers]);

  return (
    <>
      <select
        id={id}
        value={showInput ? OTHER : value}
        onChange={(e) => {
          if (e.target.value === OTHER) return setTyping(true);
          setTyping(false);
          onChange(e.target.value);
        }}
        className={selectClass}
      >
        {!value && !showInput && <option value="">Choose a voice</option>}
        {groups.map(([who, ids]) => (
          <optgroup key={who} label={who}>
            {ids.map((sp) => (
              <option key={sp} value={sp}>
                {sarvamSpeakerLabel(sp)}
              </option>
            ))}
          </optgroup>
        ))}
        <option value={OTHER}>Another Sarvam speaker (type its name)…</option>
      </select>
      {showInput && (
        <input
          aria-label="Sarvam speaker name"
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder="e.g. ritu_hi_sales"
          className={`mt-[6px] ${inputClass}`}
        />
      )}
    </>
  );
}
