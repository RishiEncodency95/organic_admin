"use client";

import React, { useEffect, useRef } from "react";

/** a saved value as HTML for editing: formatted text as it is; plain wording (new lines, **bold**) converted */
export const toEditorHtml = (value: string) =>
  /<\/?[a-z][^>]*>/i.test(value)
    ? value
    : value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\*\*([\s\S]+?)\*\*/g, "<strong>$1</strong>")
        .replace(/\n/g, "<br>");

/**
 * One editable part of an email's wording, without its own toolbar: the Template Editor has one formatting bar
 * (FormatBar) for all of them, so a template reads as one message. `value` is the saved wording (plain or formatted).
 */
export function InlineRich({
  id,
  value,
  onChange,
  onFocus,
  placeholder,
  className = "",
  plain = false,
}: {
  id: string;
  value: string;
  onChange: (html: string) => void;
  onFocus?: () => void;
  placeholder?: string;
  className?: string;
  /** one line of plain text (e.g. a table label): formatting and new lines are not kept. Browsers never autofill it. */
  plain?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const typed = useRef<string | null>(null);

  // the parent's value into the field (first load, Reset, another template); what was just typed is left alone, so the cursor stays
  useEffect(() => {
    if (!ref.current || value === typed.current) return;
    const html = toEditorHtml(value);
    if (ref.current.innerHTML !== html) ref.current.innerHTML = html;
  }, [value]);

  const emit = (el: HTMLDivElement) => {
    // without formatting the wording is saved as plain text (no &amp; or &nbsp;), as the original wording is
    const text = (el.textContent ?? "").replace(/ /g, " ");
    const out = plain ? text.replace(/\s*\n\s*/g, " ") : /<[a-z]/i.test(el.innerHTML) ? el.innerHTML : text;
    typed.current = out;
    onChange(out);
  };

  return (
    <div
      ref={ref}
      id={id}
      role="textbox"
      aria-multiline={!plain}
      aria-label={placeholder}
      contentEditable
      suppressContentEditableWarning
      onInput={(e) => emit(e.currentTarget)}
      onKeyDown={(e) => {
        if (plain && e.key === "Enter") e.preventDefault();
      }}
      onFocus={onFocus}
      onPaste={(e) => {
        // pasted text keeps no outside formatting (fonts, sizes, tables …)
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      }}
      data-placeholder={placeholder}
      className={`outline-none break-words empty:before:pointer-events-none empty:before:text-[#94A3B8] empty:before:content-[attr(data-placeholder)] ${className}`}
    />
  );
}

const COLOURS = [
  { name: "Navy", value: "#124f2f" },
  { name: "Green", value: "#148943" },
  { name: "Gold", value: "#d9941a" },
  { name: "Red", value: "#dc2626" },
  { name: "Black", value: "#111827" },
];

/** Bold / italic / underline / colour / link for the field being edited (the toolbar keeps the field's selection) */
export function FormatBar() {
  const run = (command: string, value?: string) => {
    const focused = document.activeElement as HTMLElement | null;
    if (!focused?.isContentEditable) return;
    document.execCommand(command, false, value);
  };
  const keep = (e: React.MouseEvent) => e.preventDefault();
  const btn =
    "h-[20px] min-w-[20px] px-[5px] grid place-items-center rounded-[3px] border border-[#E1E6EC] bg-white text-[9px] text-[#124f2f] hover:bg-[#EEF4FF] cursor-pointer";

  return (
    <div className="flex flex-wrap items-center gap-[4px] rounded-[4px] border border-[#E1E6EC] bg-[#F8FAFC] px-[6px] py-[4px]">
      <button type="button" title="Bold" onMouseDown={keep} onClick={() => run("bold")} className={`${btn} font-bold`}>
        B
      </button>
      <button type="button" title="Italic" onMouseDown={keep} onClick={() => run("italic")} className={`${btn} italic`}>
        I
      </button>
      <button type="button" title="Underline" onMouseDown={keep} onClick={() => run("underline")} className={`${btn} underline`}>
        U
      </button>
      <span className="mx-[2px] h-[14px] w-px bg-[#E1E6EC]" />
      {COLOURS.map((c) => (
        <button
          key={c.value}
          type="button"
          title={`${c.name} text`}
          aria-label={`${c.name} text`}
          onMouseDown={keep}
          onClick={() => run("foreColor", c.value)}
          className="h-[14px] w-[14px] rounded-full border border-white shadow-[0_0_0_1px_#CBD5E1] cursor-pointer"
          style={{ background: c.value }}
        />
      ))}
      <span className="mx-[2px] h-[14px] w-px bg-[#E1E6EC]" />
      <button
        type="button"
        title="Link"
        onMouseDown={keep}
        onClick={() => {
          const url = window.prompt("Link address (https://, mailto: or tel:)");
          if (url) run("createLink", url.trim());
        }}
        className={btn}
      >
        Link
      </button>
      <button type="button" title="Clear formatting" onMouseDown={keep} onClick={() => run("removeFormat")} className={btn}>
        Clear
      </button>
      <span className="ml-auto text-[7.5px] font-semibold text-[#94A3B8]">Select text, then choose a style</span>
    </div>
  );
}

/**
 * WhatsApp message formatting bar: applies WhatsApp formatting (*bold*, _italic_, underline, ~strikethrough~, monospace).
 * Matches the visual design and feel of the email FormatBar.
 */
export function WhatsAppFormatBar({
  textareaId,
  onApply,
}: {
  textareaId: string;
  onApply: (nextValue: string) => void;
}) {
  const keep = (e: React.MouseEvent) => e.preventDefault();
  const btn =
    "h-[20px] min-w-[20px] px-[5px] grid place-items-center rounded-[3px] border border-[#E1E6EC] bg-white text-[9px] text-[#124f2f] hover:bg-[#EEF4FF] cursor-pointer";

  const apply = (type: "bold" | "italic" | "underline" | "strike" | "mono" | "clear") => {
    const textarea = document.getElementById(textareaId) as HTMLTextAreaElement | null;
    if (!textarea) return;

    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    const text = textarea.value;
    const selected = text.slice(start, end);

    let newText = text;
    let newStart = start;
    let newEnd = end;

    if (type === "bold") {
      // Toggle *...*
      if (selected.startsWith("*") && selected.endsWith("*") && selected.length >= 2) {
        const unwrapped = selected.slice(1, -1);
        newText = text.slice(0, start) + unwrapped + text.slice(end);
        newStart = start;
        newEnd = start + unwrapped.length;
      } else if (start > 0 && end < text.length && text[start - 1] === "*" && text[end] === "*") {
        newText = text.slice(0, start - 1) + selected + text.slice(end + 1);
        newStart = start - 1;
        newEnd = end - 1;
      } else {
        const target = selected || "bold text";
        const wrapped = `*${target}*`;
        newText = text.slice(0, start) + wrapped + text.slice(end);
        newStart = start + 1;
        newEnd = start + 1 + target.length;
      }
    } else if (type === "italic") {
      // Toggle _..._
      if (selected.startsWith("_") && selected.endsWith("_") && selected.length >= 2) {
        const unwrapped = selected.slice(1, -1);
        newText = text.slice(0, start) + unwrapped + text.slice(end);
        newStart = start;
        newEnd = start + unwrapped.length;
      } else if (start > 0 && end < text.length && text[start - 1] === "_" && text[end] === "_") {
        newText = text.slice(0, start - 1) + selected + text.slice(end + 1);
        newStart = start - 1;
        newEnd = end - 1;
      } else {
        const target = selected || "italic text";
        const wrapped = `_${target}_`;
        newText = text.slice(0, start) + wrapped + text.slice(end);
        newStart = start + 1;
        newEnd = start + 1 + target.length;
      }
    } else if (type === "underline") {
      // Toggle combining underline \u0332
      const hasUnderline = /[\u0332]/.test(selected);
      if (hasUnderline) {
        const clean = selected.replace(/[\u0332]/g, "");
        newText = text.slice(0, start) + clean + text.slice(end);
        newStart = start;
        newEnd = start + clean.length;
      } else {
        const target = selected || "underlined text";
        const underlined = target
          .split("")
          .map((c) => (c === "\n" || c === " " || c === "\t" || c === "\r" ? c : `${c}\u0332`))
          .join("");
        newText = text.slice(0, start) + underlined + text.slice(end);
        newStart = start;
        newEnd = start + underlined.length;
      }
    } else if (type === "strike") {
      // Toggle ~...~
      if (selected.startsWith("~") && selected.endsWith("~") && selected.length >= 2) {
        const unwrapped = selected.slice(1, -1);
        newText = text.slice(0, start) + unwrapped + text.slice(end);
        newStart = start;
        newEnd = start + unwrapped.length;
      } else {
        const target = selected || "strikethrough text";
        const wrapped = `~${target}~`;
        newText = text.slice(0, start) + wrapped + text.slice(end);
        newStart = start + 1;
        newEnd = start + 1 + target.length;
      }
    } else if (type === "mono") {
      // Toggle ```...```
      if (selected.startsWith("```") && selected.endsWith("```") && selected.length >= 6) {
        const unwrapped = selected.slice(3, -3);
        newText = text.slice(0, start) + unwrapped + text.slice(end);
        newStart = start;
        newEnd = start + unwrapped.length;
      } else {
        const target = selected || "monospace";
        const wrapped = `\`\`\`${target}\`\`\``;
        newText = text.slice(0, start) + wrapped + text.slice(end);
        newStart = start + 3;
        newEnd = start + 3 + target.length;
      }
    } else if (type === "clear") {
      const clean = selected
        .replace(/[\u0332]/g, "")
        .replace(/^\*+|\*+$/g, "")
        .replace(/^_+|_+$/g, "")
        .replace(/^~+|~+$/g, "")
        .replace(/^`+|`+$/g, "");
      newText = text.slice(0, start) + clean + text.slice(end);
      newStart = start;
      newEnd = start + clean.length;
    }

    onApply(newText);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(newStart, newEnd);
    }, 0);
  };

  return (
    <div className="flex flex-wrap items-center gap-[4px] rounded-[4px] border border-[#E1E6EC] bg-[#F8FAFC] px-[6px] py-[4px]">
      <button
        type="button"
        title="Bold (*text*)"
        onMouseDown={keep}
        onClick={() => apply("bold")}
        className={`${btn} font-bold`}
      >
        B
      </button>
      <button
        type="button"
        title="Italic (_text_)"
        onMouseDown={keep}
        onClick={() => apply("italic")}
        className={`${btn} italic`}
      >
        I
      </button>
      <button
        type="button"
        title="Underline"
        onMouseDown={keep}
        onClick={() => apply("underline")}
        className={`${btn} underline`}
      >
        U
      </button>
      <button
        type="button"
        title="Strikethrough (~text~)"
        onMouseDown={keep}
        onClick={() => apply("strike")}
        className={`${btn} line-through`}
      >
        S
      </button>
      <span className="mx-[2px] h-[14px] w-px bg-[#E1E6EC]" />
      <button
        type="button"
        title="Monospace (```text```)"
        onMouseDown={keep}
        onClick={() => apply("mono")}
        className={`${btn} font-mono text-[8px]`}
      >
        Mono
      </button>
      <button
        type="button"
        title="Clear formatting"
        onMouseDown={keep}
        onClick={() => apply("clear")}
        className={btn}
      >
        Clear
      </button>
      <span className="ml-auto text-[7.5px] font-semibold text-[#94A3B8]">
        Select text, then choose a style (*bold*, _italic_, underline)
      </span>
    </div>
  );
}

/** Converts WhatsApp markdown (*bold*, _italic_, ~strike~, ```mono```, links) into sanitized HTML for live preview */
export function formatWhatsAppHtml(text: string): string {
  if (!text) return "";
  const escape = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  let html = escape(text);

  // Links
  html = html.replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer" class="text-[#027EB5] underline break-all">$1</a>'
  );

  // Monospace ```text```
  html = html.replace(/```([^`\n\r]+?)```/g, '<code class="bg-black/10 px-1 py-0.5 rounded font-mono text-[9px]">$1</code>');

  // Bold *text*
  html = html.replace(/(^|[^\w*])\*([^*\n\r]+?)\*(?=$|[^\w*])/g, '$1<strong class="font-bold text-[#111B21]">$2</strong>');

  // Italic _text_
  html = html.replace(/(^|[^\w_])_([^_\n\r]+?)_(?=$|[^\w_])/g, '$1<em class="italic">$2</em>');

  // Strikethrough ~text~
  html = html.replace(/(^|[^\w~])~([^~\n\r]+?)~(?=$|[^\w~])/g, '$1<del class="line-through text-[#667781]">$2</del>');

  return html;
}
