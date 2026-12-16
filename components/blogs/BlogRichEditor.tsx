"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Eraser,
  Eye,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  PenLine,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  Unlink,
} from "lucide-react";
import { cleanBlogHtml } from "@/lib/blogHtml";

type Mode = "visual" | "html" | "preview";
type BlockTag = "p" | "h1" | "h2" | "h3" | "h4" | "blockquote";

/** Badge text + full name for a block, shown in the gutter and in the toolbar. */
const BLOCK_NAMES: Record<string, [string, string]> = {
  P: ["P", "Paragraph"],
  H1: ["H1", "Heading 1"],
  H2: ["H2", "Heading 2"],
  H3: ["H3", "Heading 3"],
  H4: ["H4", "Heading 4"],
  H5: ["H5", "Heading 5"],
  H6: ["H6", "Heading 6"],
  BLOCKQUOTE: ["Quote", "Quote"],
  UL: ["• List", "Bullet list"],
  OL: ["1. List", "Numbered list"],
  LI: ["List", "List item"],
  TABLE: ["Table", "Table"],
  TD: ["Table", "Table cell"],
  TH: ["Table", "Table header cell"],
  PRE: ["Code", "Code block"],
  FIGURE: ["Image", "Image"],
  IMG: ["Image", "Image"],
  HR: ["Line", "Divider line"],
  DIV: ["P", "Paragraph"],
};
const TEXT_BLOCKS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "LI", "TD", "TH", "PRE", "DIV"]);
const EMPTY = "<p><br></p>";

type Marker = { top: number; height: number; tag: string };
type Active = {
  block: string; // innermost text block tag: P, H2, LI, TD…
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  align: "left" | "center" | "right";
  ul: boolean;
  ol: boolean;
  quote: boolean;
  link: boolean;
};
const NO_ACTIVE: Active = {
  block: "",
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  align: "left",
  ul: false,
  ol: false,
  quote: false,
  link: false,
};

const isEmptyHtml = (html: string) => !html.replace(/<(?!img|iframe|hr)[^>]*>|&nbsp;|\s/gi, "");

/**
 * Drop the inline styling Chrome adds while editing (style spans when blocks merge,
 * font tags, colours) without moving the caret: text nodes are moved, never recreated.
 */
function stripEditingNoise(root: HTMLElement) {
  if (!root.querySelector("span, font, [style], [class], [color], [bgcolor], [face], [size]")) return;
  root.querySelectorAll<HTMLElement>("[style]").forEach((el) => {
    const align = el.style.textAlign;
    el.removeAttribute("style");
    if (align && align !== "left" && align !== "start" && TEXT_BLOCKS.has(el.tagName)) el.style.textAlign = align;
  });
  root.querySelectorAll("[class], [color], [bgcolor], [face], [size]").forEach((el) => {
    ["class", "color", "bgcolor", "face", "size"].forEach((a) => el.removeAttribute(a));
  });
  root.querySelectorAll("span, font").forEach((el) => {
    const parent = el.parentNode;
    if (!parent) return;
    while (el.firstChild) parent.insertBefore(el.firstChild, el);
    parent.removeChild(el);
  });
}

/**
 * Bullet / numbered list toggle for the top-level blocks in the selection. Done by hand because
 * Chrome's insertUnorderedList nests the list inside the paragraph (<p><ul>…</ul></p>) and puts
 * the caret back at the start of the line. Text nodes are moved, not copied, so the caret stays.
 */
function toggleList(ed: HTMLElement, kind: "UL" | "OL") {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  const top = (n: Node) => {
    let x: Node | null = n;
    while (x && x.parentNode !== ed) x = x.parentNode;
    return x as HTMLElement | null;
  };
  const first = top(range.startContainer);
  const last = top(range.endContainer);
  if (!first || !last) return;
  const blocks: HTMLElement[] = [];
  for (let n: Element | null = first; n; n = n.nextElementSibling) {
    blocks.push(n as HTMLElement);
    if (n === last) break;
  }
  const saved = [sel.anchorNode, sel.anchorOffset, sel.focusNode, sel.focusOffset] as const;
  const restore = () => {
    try {
      if (saved[0] && saved[2] && ed.contains(saved[0]) && ed.contains(saved[2])) sel.setBaseAndExtent(saved[0], saved[1], saved[2], saved[3]);
    } catch {}
  };

  // Already this kind of list everywhere -> back to paragraphs.
  if (blocks.every((b) => b.tagName === kind)) {
    for (const list of blocks) {
      for (const li of Array.from(list.children)) {
        const p = document.createElement("p");
        while (li.firstChild) p.appendChild(li.firstChild);
        if (!p.firstChild) p.appendChild(document.createElement("br"));
        ed.insertBefore(p, list);
      }
      list.remove();
    }
    restore();
    return;
  }

  const list = document.createElement(kind);
  ed.insertBefore(list, first);
  for (const b of blocks) {
    if (b.tagName === "UL" || b.tagName === "OL") {
      while (b.firstChild) list.appendChild(b.firstChild);
    } else if (b.tagName === "TABLE" || b.tagName === "HR" || b.tagName === "FIGURE") {
      continue; // left where it is
    } else {
      const li = document.createElement("li");
      while (b.firstChild) li.appendChild(b.firstChild);
      if (!li.firstChild) li.appendChild(document.createElement("br"));
      list.appendChild(li);
    }
    b.remove();
  }
  // join with a list of the same kind right before / after
  const prev = list.previousElementSibling;
  if (prev && prev.tagName === kind) {
    while (list.firstChild) prev.appendChild(list.firstChild);
    list.remove();
    const next = prev.nextElementSibling;
    if (next && next.tagName === kind) {
      while (next.firstChild) prev.appendChild(next.firstChild);
      next.remove();
    }
  } else {
    const next = list.nextElementSibling;
    if (next && next.tagName === kind) {
      while (next.firstChild) list.appendChild(next.firstChild);
      next.remove();
    }
  }
  restore();
}

export default function BlogRichEditor({
  value,
  onChange,
  label,
  placeholder = "Write your blog post here… Pick P / H1 / H2 / H3 / H4 from the toolbar for each line.",
}: {
  value: string;
  onChange: (html: string) => void;
  label?: React.ReactNode;
  placeholder?: string;
}) {
  const [mode, setMode] = useState<Mode>("visual");
  const editorRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const lastHtml = useRef<string | null>(null);
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [hoverIdx, setHoverIdx] = useState(-1);
  // link under the mouse (or under the caret): shows where it points, with Open / Edit / Remove
  const [linkTip, setLinkTip] = useState<{ el: HTMLAnchorElement; href: string; top: number; left: number } | null>(null);
  const linkTipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [caretIdx, setCaretIdx] = useState(-1);
  const [active, setActive] = useState<Active>(NO_ACTIVE);
  const [empty, setEmpty] = useState(isEmptyHtml(value));

  // ---- layout of the gutter badges (one per top-level block) ----
  const measure = useCallback(() => {
    const ed = editorRef.current;
    const surface = surfaceRef.current;
    if (!ed || !surface) return;
    const base = surface.getBoundingClientRect().top;
    const next: Marker[] = [];
    for (const child of Array.from(ed.children) as HTMLElement[]) {
      const r = child.getBoundingClientRect();
      next.push({ top: r.top - base, height: Math.max(r.height, 18), tag: child.tagName });
    }
    setMarkers(next);
  }, []);

  const topLevelIndex = (node: Node | null) => {
    const ed = editorRef.current;
    if (!ed || !node || !ed.contains(node) || node === ed) return -1;
    let n: Node | null = node;
    while (n && n.parentNode !== ed) n = n.parentNode;
    return n ? Array.prototype.indexOf.call(ed.children, n) : -1;
  };

  const showLinkTip = useCallback((a: HTMLAnchorElement | null) => {
    if (linkTipTimer.current) clearTimeout(linkTipTimer.current);
    if (!a) {
      // short delay so the mouse can move from the link onto the popup
      linkTipTimer.current = setTimeout(() => setLinkTip(null), 300);
      return;
    }
    const surface = surfaceRef.current;
    if (!surface) return;
    const base = surface.getBoundingClientRect();
    const r = a.getBoundingClientRect();
    const href = a.getAttribute("href") || "";
    setLinkTip((cur) =>
      cur?.el === a && cur.href === href
        ? cur
        : { el: a, href, top: r.bottom - base.top + 4, left: Math.max(8, Math.min(r.left - base.left, base.width - 480)) }
    );
  }, []);

  // ---- what is under the caret: block type + inline states, for the toolbar and the gutter ----
  const readSelection = useCallback(() => {
    const ed = editorRef.current;
    const sel = typeof window !== "undefined" ? window.getSelection() : null;
    if (!ed || !sel || !sel.anchorNode || !ed.contains(sel.anchorNode)) return;
    let n: Node | null = sel.anchorNode;
    let block = "";
    let quote = false;
    let link = false;
    let ul = false;
    let ol = false;
    let align: Active["align"] = "left";
    while (n && n !== ed) {
      if (n.nodeType === 1) {
        const el = n as HTMLElement;
        if (!block && TEXT_BLOCKS.has(el.tagName)) {
          block = el.tagName === "DIV" ? "P" : el.tagName;
          const a = el.style.textAlign || el.getAttribute("align") || "";
          if (a === "center" || a === "right") align = a;
        }
        if (el.tagName === "BLOCKQUOTE") quote = true;
        if (el.tagName === "A") link = true;
        if (el.tagName === "UL") ul = true;
        if (el.tagName === "OL") ol = true;
      }
      n = n.parentNode;
    }
    // Inline states from the markup itself: queryCommandState("bold") also reports true
    // inside every heading, because headings are drawn semibold.
    const inside = (sel1: string) => {
      const start = sel.anchorNode?.nodeType === 1 ? (sel.anchorNode as Element) : sel.anchorNode?.parentElement;
      const hit = start?.closest(sel1);
      return !!hit && ed.contains(hit);
    };
    setActive({
      block: block || "P",
      bold: inside("b, strong"),
      italic: inside("i, em"),
      underline: inside("u"),
      strike: inside("s, strike, del"),
      align,
      ul,
      ol,
      quote,
      link,
    });
    setCaretIdx(topLevelIndex(sel.anchorNode));
    const at = sel.anchorNode.nodeType === 1 ? (sel.anchorNode as Element) : sel.anchorNode.parentElement;
    const caretLink = at?.closest("a");
    if (caretLink && ed.contains(caretLink)) showLinkTip(caretLink as HTMLAnchorElement);
  }, [showLinkTip]);

  const emit = useCallback(() => {
    const ed = editorRef.current;
    if (!ed) return;
    stripEditingNoise(ed);
    // Text typed straight into the root (no block) becomes a paragraph.
    if (ed.childNodes.length && Array.from(ed.childNodes).some((c) => c.nodeType === 3 && c.textContent?.trim())) {
      document.execCommand("formatBlock", false, "<p>");
    }
    const html = ed.innerHTML;
    lastHtml.current = html;
    setLinkTip((tip) => (tip && ed.contains(tip.el) ? tip : null)); // link deleted while typing
    setEmpty(isEmptyHtml(html));
    onChange(html);
    requestAnimationFrame(() => {
      measure();
      readSelection();
    });
  }, [measure, onChange, readSelection]);

  // ---- value -> DOM, only for changes that did not come from typing here ----
  useLayoutEffect(() => {
    if (mode !== "visual") return;
    const ed = editorRef.current;
    if (!ed) return;
    // Our own edits come back as `value === lastHtml`; rewriting the DOM then would move the
    // caret (and drop keys typed since), so only outside changes and a fresh mount are applied.
    if (value === lastHtml.current && ed.childNodes.length) return;
    ed.innerHTML = value && !isEmptyHtml(value) ? value : EMPTY;
    lastHtml.current = value;
    setEmpty(isEmptyHtml(value));
    requestAnimationFrame(measure);
  }, [value, mode, measure]);

  useEffect(() => {
    const onSel = () => readSelection();
    document.addEventListener("selectionchange", onSel);
    const ro = new ResizeObserver(() => measure());
    if (editorRef.current) ro.observe(editorRef.current);
    window.addEventListener("resize", measure);
    return () => {
      document.removeEventListener("selectionchange", onSel);
      window.removeEventListener("resize", measure);
      ro.disconnect();
    };
  }, [measure, readSelection, mode]);

  // ---- commands ----
  const focusEditor = () => {
    const ed = editorRef.current;
    if (!ed) return false;
    if (document.activeElement !== ed) ed.focus();
    try {
      document.execCommand("defaultParagraphSeparator", false, "p");
      document.execCommand("styleWithCSS", false, "false");
    } catch {}
    return true;
  };

  const run = (cmd: string, val?: string) => {
    if (mode !== "visual" || !focusEditor()) return;
    document.execCommand(cmd, false, val);
    emit();
  };

  const list = (kind: "UL" | "OL") => {
    if (mode !== "visual" || !focusEditor() || !editorRef.current) return;
    toggleList(editorRef.current, kind);
    emit();
  };

  const setBlock = (tag: BlockTag) => {
    if (mode !== "visual" || !focusEditor()) return;
    const current = active.block.toLowerCase();
    if (tag === "blockquote" && active.quote) {
      document.execCommand("formatBlock", false, "<p>");
    } else if (tag !== "p" && current === tag) {
      document.execCommand("formatBlock", false, "<p>"); // pressing H2 on an H2 turns it back into a paragraph
    } else {
      document.execCommand("formatBlock", false, `<${tag}>`);
    }
    emit();
  };

  const normalizeHref = (url: string) =>
    /^(https?:|mailto:|tel:|\/|#)/i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;

  const addLink = () => {
    const url = window.prompt("Link URL (https://…)");
    if (!url?.trim()) return;
    const href = normalizeHref(url);
    const sel = window.getSelection();
    if (sel && sel.isCollapsed && mode === "visual" && focusEditor()) {
      // nothing selected: insert the address itself as the link text
      const a = document.createElement("a");
      a.href = href;
      a.textContent = url.trim();
      document.execCommand("insertHTML", false, a.outerHTML);
      emit();
      return;
    }
    run("createLink", href);
  };

  const editLink = () => {
    const a = linkTip?.el;
    if (!a) return;
    const url = window.prompt("Change link URL", a.getAttribute("href") || "");
    if (url === null) return;
    if (!url.trim()) return removeLink();
    a.setAttribute("href", normalizeHref(url));
    setLinkTip(null);
    emit();
  };

  const removeLink = () => {
    const a = linkTip?.el;
    if (!a || !a.parentNode) return;
    while (a.firstChild) a.parentNode.insertBefore(a.firstChild, a);
    a.remove();
    setLinkTip(null);
    emit();
  };

  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const html = e.clipboardData.getData("text/html");
    const text = e.clipboardData.getData("text/plain");
    if (!html && !text) return; // images / files: browser default
    e.preventDefault();
    focusEditor();
    if (!html && !/\n/.test(text.trim())) {
      document.execCommand("insertText", false, text.replace(/\s+/g, " "));
    } else {
      const clean = cleanBlogHtml(html || text, { keepSpacing: false });
      if (clean) document.execCommand("insertHTML", false, clean);
    }
    emit();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    // Enter at the end of a quote starts a normal paragraph (Chrome would keep writing in the
    // quote). Shift+Enter still adds a line inside the quote.
    if (e.key === "Enter" && !e.shiftKey && !mod && !e.altKey) {
      const ed = editorRef.current;
      const sel = window.getSelection();
      const at = sel?.anchorNode;
      const start = at && (at.nodeType === 1 ? (at as Element) : at.parentElement);
      const quote = start?.closest("blockquote");
      if (ed && sel && at && quote && ed.contains(quote) && sel.isCollapsed) {
        const rest = document.createRange();
        rest.selectNodeContents(quote);
        rest.setStart(at, sel.anchorOffset);
        if (!rest.toString().trim()) {
          e.preventDefault();
          const p = document.createElement("p");
          p.appendChild(document.createElement("br"));
          quote.after(p);
          sel.collapse(p, 0);
          emit();
          return;
        }
      }
    }
    if (mod && e.altKey && /^Digit[0-4]$/.test(e.code)) {
      e.preventDefault();
      const n = Number(e.code.slice(5));
      setBlock(n === 0 ? "p" : (`h${n}` as BlockTag));
    }
  };

  const onFocus = () => {
    const ed = editorRef.current;
    if (!ed) return;
    try {
      document.execCommand("defaultParagraphSeparator", false, "p");
    } catch {}
    if (!ed.innerHTML.trim()) ed.innerHTML = EMPTY;
  };

  const onMouseMove = (e: React.MouseEvent) => {
    const ed = editorRef.current;
    if (!ed) return;
    const target = e.target as HTMLElement;
    if (!target.closest("[data-link-tip]")) {
      const a = target.closest("a");
      showLinkTip(a && ed.contains(a) ? (a as HTMLAnchorElement) : null);
    } else if (linkTipTimer.current) {
      clearTimeout(linkTipTimer.current);
    }
    const y = e.clientY - (surfaceRef.current?.getBoundingClientRect().top ?? 0);
    const idx = markers.findIndex((m) => y >= m.top - 3 && y <= m.top + m.height + 3);
    if (idx !== hoverIdx) setHoverIdx(idx);
  };

  // ---- UI ----
  const btn = (on: boolean) =>
    `inline-flex h-[28px] min-w-[27px] items-center justify-center rounded-[5px] px-[5px] text-[11px] transition ${
      on ? "bg-[#075b33] text-white shadow-sm" : "text-slate-600 hover:bg-slate-200/70 hover:text-emerald-800"
    }`;
  const sep = <span className="mx-[2px] h-[18px] w-px bg-[#e1e5e9]" />;
  const blockBtn = (tag: BlockTag, text: React.ReactNode, title: string) => {
    const on = mode === "visual" && (tag === "blockquote" ? active.quote : active.block === tag.toUpperCase() && !active.quote);
    return (
      <button
        key={tag}
        type="button"
        title={title}
        aria-pressed={on}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setBlock(tag)}
        className={`${btn(on)} rte-tool-strong min-w-[32px] text-[11.5px]`}
      >
        {text}
      </button>
    );
  };
  const wordCount = value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").split(/\s+/).filter(Boolean).length;
  const [shortName, longName] = BLOCK_NAMES[active.block] ?? ["P", "Paragraph"];

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <div>{label}</div>
        <div className="flex items-center gap-1 rounded-[5px] border border-[#dfe4e8] bg-slate-100 p-0.5">
          {(
            [
              ["visual", "Visual", <PenLine key="v" className="h-3 w-3" />],
              ["html", "HTML Code", <Code key="h" className="h-3 w-3" />],
              ["preview", "Preview", <Eye key="p" className="h-3 w-3" />],
            ] as const
          ).map(([m, text, icon]) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                if (m !== "visual" && mode === "visual" && editorRef.current) {
                  lastHtml.current = editorRef.current.innerHTML;
                }
                setMode(m);
              }}
              className={`inline-flex items-center gap-1 rounded-[4px] px-[10px] py-[3px] text-[10px] transition ${
                mode === m ? "bg-[#075b33] text-white shadow-xs" : "text-[#5a6a85] hover:text-[#2d3b58]"
              }`}
            >
              {icon}
              {text}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-[6px] border border-[#dfe4e8] bg-white shadow-2xs">
        {/* TOOLBAR: sticks to the top of the page while you write further down */}
        <div className="sticky top-0 z-30 flex min-h-[42px] flex-wrap items-center gap-[2px] rounded-t-[6px] border-b border-[#e7e9ec] bg-[#fafbfc]/95 px-[8px] py-[6px] text-[#2f3c56] backdrop-blur-sm">
          {blockBtn("p", "P", "Paragraph (Ctrl+Alt+0)")}
          {blockBtn("h1", "H1", "Heading 1 – biggest heading in the post; the post title on the website is still bigger (Ctrl+Alt+1)")}
          {blockBtn("h2", "H2", "Heading 2 – section (Ctrl+Alt+2)")}
          {blockBtn("h3", "H3", "Heading 3 – sub-section (Ctrl+Alt+3)")}
          {blockBtn("h4", "H4", "Heading 4 – small heading (Ctrl+Alt+4)")}
          {sep}
          <button type="button" title="Bold (Ctrl+B)" aria-pressed={active.bold} onMouseDown={(e) => e.preventDefault()} onClick={() => run("bold")} className={btn(active.bold)}>
            <Bold className="h-[14px] w-[14px]" />
          </button>
          <button type="button" title="Italic (Ctrl+I)" aria-pressed={active.italic} onMouseDown={(e) => e.preventDefault()} onClick={() => run("italic")} className={btn(active.italic)}>
            <Italic className="h-[14px] w-[14px]" />
          </button>
          <button type="button" title="Underline (Ctrl+U)" aria-pressed={active.underline} onMouseDown={(e) => e.preventDefault()} onClick={() => run("underline")} className={btn(active.underline)}>
            <Underline className="h-[14px] w-[14px]" />
          </button>
          <button type="button" title="Strikethrough" aria-pressed={active.strike} onMouseDown={(e) => e.preventDefault()} onClick={() => run("strikeThrough")} className={btn(active.strike)}>
            <Strikethrough className="h-[14px] w-[14px]" />
          </button>
          {sep}
          <button type="button" title="Align left" aria-pressed={active.align === "left"} onMouseDown={(e) => e.preventDefault()} onClick={() => run("justifyLeft")} className={btn(false)}>
            <AlignLeft className="h-[14px] w-[14px]" />
          </button>
          <button type="button" title="Align center" aria-pressed={active.align === "center"} onMouseDown={(e) => e.preventDefault()} onClick={() => run("justifyCenter")} className={btn(active.align === "center")}>
            <AlignCenter className="h-[14px] w-[14px]" />
          </button>
          <button type="button" title="Align right" aria-pressed={active.align === "right"} onMouseDown={(e) => e.preventDefault()} onClick={() => run("justifyRight")} className={btn(active.align === "right")}>
            <AlignRight className="h-[14px] w-[14px]" />
          </button>
          {sep}
          {blockBtn("blockquote", <Quote className="h-[14px] w-[14px]" />, "Quote block")}
          <button type="button" title="Bullet list" aria-pressed={active.ul} onMouseDown={(e) => e.preventDefault()} onClick={() => list("UL")} className={btn(active.ul)}>
            <List className="h-[14px] w-[14px]" />
          </button>
          <button type="button" title="Numbered list" aria-pressed={active.ol} onMouseDown={(e) => e.preventDefault()} onClick={() => list("OL")} className={btn(active.ol)}>
            <ListOrdered className="h-[14px] w-[14px]" />
          </button>
          <button type="button" title="Divider line" onMouseDown={(e) => e.preventDefault()} onClick={() => run("insertHorizontalRule")} className={btn(false)}>
            <Minus className="h-[14px] w-[14px]" />
          </button>
          {sep}
          <button type="button" title="Insert link" aria-pressed={active.link} onMouseDown={(e) => e.preventDefault()} onClick={addLink} className={btn(active.link)}>
            <Link2 className="h-[14px] w-[14px]" />
          </button>
          <button type="button" title="Remove link" onMouseDown={(e) => e.preventDefault()} onClick={() => run("unlink")} className={btn(false)}>
            <Unlink className="h-[14px] w-[14px]" />
          </button>
          <button type="button" title="Clear formatting (bold, italic, links stay as plain text)" onMouseDown={(e) => e.preventDefault()} onClick={() => run("removeFormat")} className={btn(false)}>
            <Eraser className="h-[14px] w-[14px]" />
          </button>
          {sep}
          <button type="button" title="Undo (Ctrl+Z)" onMouseDown={(e) => e.preventDefault()} onClick={() => run("undo")} className={btn(false)}>
            <Undo2 className="h-[14px] w-[14px]" />
          </button>
          <button type="button" title="Redo (Ctrl+Y)" onMouseDown={(e) => e.preventDefault()} onClick={() => run("redo")} className={btn(false)}>
            <Redo2 className="h-[14px] w-[14px]" />
          </button>

          {mode === "visual" && (
            <span
              className="ml-auto inline-flex items-center gap-[6px] rounded-[5px] border border-emerald-200 bg-emerald-50 px-[8px] py-[3px] text-[10.5px] text-emerald-800"
              title="Type of the line where the cursor is"
            >
              <span className="rte-tool-strong rounded-[3px] bg-[#075b33] px-[5px] py-[1px] text-[10px] text-white">{shortName}</span>
              <span className="hidden 2xl:inline">{active.block ? longName : "Click a line"}</span>
            </span>
          )}
        </div>

        {/* EDITOR BODY */}
        {mode === "visual" && (
          <div
            ref={surfaceRef}
            className="relative"
            onMouseMove={onMouseMove}
            onMouseLeave={() => {
              setHoverIdx(-1);
              showLinkTip(null);
            }}
          >
            {/* gutter: block type of every line; the one being edited is green, the hovered one dark */}
            <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-[50px] border-r border-dashed border-[#edf0f2]">
              {markers.map((m, i) => {
                const isCaret = i === caretIdx;
                const isHover = i === hoverIdx;
                const tag = BLOCK_NAMES[m.tag]?.[0] ?? m.tag.toLowerCase();
                return (
                  <span
                    key={i}
                    style={{ top: m.top + Math.min(m.height, 30) / 2 - 9 }}
                    className={`rte-tool-strong absolute right-[6px] rounded-[4px] px-[4px] text-[9.5px] leading-[18px] transition-colors ${
                      isCaret
                        ? "bg-[#075b33] text-white"
                        : isHover
                          ? "bg-slate-700 text-white"
                          : m.tag === "P" || m.tag === "DIV"
                            ? "text-slate-300"
                            : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {tag}
                  </span>
                );
              })}
            </div>
            {/* outline around the hovered / edited block */}
            {[caretIdx, hoverIdx].map((idx, k) =>
              idx >= 0 && markers[idx] && !(k === 1 && idx === caretIdx) ? (
                <div
                  key={k}
                  aria-hidden
                  className={`pointer-events-none absolute left-[56px] right-[10px] rounded-[4px] ${
                    k === 0 ? "bg-emerald-50/60 ring-1 ring-emerald-200" : "ring-1 ring-slate-200"
                  }`}
                  style={{ top: markers[idx].top - 3, height: markers[idx].height + 6 }}
                />
              ) : null
            )}
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              spellCheck
              onInput={emit}
              onBlur={emit}
              onPaste={onPaste}
              onKeyDown={onKeyDown}
              onKeyUp={readSelection}
              onMouseUp={readSelection}
              onFocus={onFocus}
              className="rte-content relative min-h-[320px] w-full py-[14px] pl-[62px] pr-[18px] outline-none"
            />
            {linkTip && (
              <div
                data-link-tip
                style={{ top: linkTip.top, left: linkTip.left }}
                className="absolute z-40 flex max-w-[480px] items-center gap-[6px] rounded-[6px] border border-slate-700 bg-[#1f2937] px-[8px] py-[5px] text-[11px] text-white shadow-lg"
                onMouseDown={(e) => e.preventDefault()}
              >
                <Link2 className="h-[12px] w-[12px] shrink-0 text-emerald-300" />
                <a
                  href={linkTip.href || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={linkTip.href}
                  className="min-w-0 truncate text-emerald-200 underline"
                >
                  {linkTip.href || "(no address)"}
                </a>
                <span className="mx-[2px] h-[12px] w-px bg-white/25" />
                <button type="button" onClick={editLink} className="shrink-0 rounded px-[4px] hover:bg-white/15">
                  Edit
                </button>
                <button type="button" onClick={removeLink} className="shrink-0 rounded px-[4px] text-rose-300 hover:bg-white/15">
                  Remove
                </button>
              </div>
            )}
            {empty && (
              <div className="pointer-events-none absolute left-[62px] top-[14px] text-[13px] text-[#8d97aa]">{placeholder}</div>
            )}
          </div>
        )}

        {mode === "html" && (
          <textarea
            value={value}
            onChange={(event) => onChange(event.target.value)}
            spellCheck={false}
            placeholder="<p>Write raw HTML content here...</p>"
            className="min-h-[320px] w-full resize-y bg-[#0f172a] px-[16px] py-[14px] font-mono text-[12px] leading-relaxed text-emerald-400 outline-none placeholder:text-slate-500"
          />
        )}

        {mode === "preview" && (
          <div className="min-h-[320px] bg-[#fcfcfd] px-[22px] py-[16px]">
            {isEmptyHtml(value) ? (
              <p className="text-xs italic text-slate-400">No content to preview yet. Switch to Visual to write.</p>
            ) : (
              <div className="rte-content rte-preview" dangerouslySetInnerHTML={{ __html: cleanBlogHtml(value) }} />
            )}
          </div>
        )}

        <div className="flex min-h-[30px] items-center justify-between rounded-b-[6px] border-t border-[#e7e9ec] bg-[#fafbfc] px-[12px]">
          <span className="text-[9.5px] text-[#66738b]">
            Words: <span className="rte-tool-strong text-[#2d3b58]">{wordCount}</span>
            <span className="mx-[6px] text-slate-300">•</span>
            Blank lines, extra spaces and bold you type show the same on the website. Pasted text from Docs / Word keeps headings, bold, lists and tables; its colours and empty lines are removed.
          </span>
          <span className="rounded bg-emerald-50 px-2 py-0.5 text-[8.5px] text-emerald-700">
            {mode === "visual" ? "WYSIWYG" : mode === "html" ? "HTML Source" : "Preview (as on website)"}
          </span>
        </div>
      </div>
    </div>
  );
}
