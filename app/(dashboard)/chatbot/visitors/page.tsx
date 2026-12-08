"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import {
  ArrowRight,
  CalendarClock,
  Eraser,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Globe,
  IndianRupee,
  Languages,
  Mail,
  MessageSquareX,
  MessagesSquare,
  MonitorSmartphone,
  Phone,
  RefreshCw,
  Search,
  ShieldBan,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import typography from "../../pages/PagesTypography.module.css";
import { chatbotApi, chatVisitorsApi, type ChatVisitor, type ChatVisitorCounts, type ChatVisitorDetail, type VisitorFilter } from "@/lib/chatbotApi";
import TranslateBar from "@/components/chatbot/TranslateBar";
import { pageItems } from "@/components/ui/Pager";
import DateRangeFilter, { rangeLabel, resolveRange, type DateRange } from "@/components/chatbot/DateRangeFilter";

/** ₹ to the paisa (below ₹1: three places, so a few paise still show) */
const rupees = (inr: number) => `₹${inr > 0 && inr < 1 ? inr.toFixed(3) : inr.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/*
 * Chatbot → Chat Visitors: everyone Organic Mitra has chatted with, one row per visitor (by IP).
 * Shows whether the IP is blocked, the last message and when, and whether their latest chat is
 * open; the team can block / unblock the IP, close the chat or delete its history.
 * Laid out like Testimonials Management, in the website's colours (navy #15633a, orange #2f8a4c).
 */

const NAVY = "#15633a";
const ORANGE = "#2f8a4c";
const RING_SHADOW = "rgba(0, 0, 0, 0.02) 0px 1px 3px 0px, rgba(27, 31, 35, 0.15) 0px 0px 0px 1px";
const PER_PAGE = 10;

const fmt = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true })
    : "—";

const ago = (iso?: string) => {
  if (!iso) return "";
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} hr ago`;
  const d = Math.round(m / 1440);
  return d === 1 ? "Yesterday" : `${d} days ago`;
};

const displayName = (v: Pick<ChatVisitor, "name" | "ip">) => v.name || `Visitor ${v.ip}`;
const initials = (v: Pick<ChatVisitor, "name" | "ip">) =>
  v.name
    ? v.name
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "V";

const AVATARS = ["bg-[#15633a]", "bg-[#2f8a4c]", "bg-[#166b40]", "bg-[#15633a]"];
const avatarOf = (ip: string) => AVATARS[[...ip].reduce((h, c) => h + c.charCodeAt(0), 0) % AVATARS.length];

/* ── KPI cards (Testimonials Management layout, website colours) ── */
const KPI: {
  key: keyof ChatVisitorCounts;
  filter?: VisitorFilter;
  title: string;
  footer: string;
  icon: LucideIcon;
  tone: string;
  tint: string;
  border: string;
  num: string;
}[] = [
  { key: "all", filter: "all", title: "TOTAL VISITORS", footer: "Named + IP only", icon: UsersRound, tone: "bg-[#ebf6ee] text-[#15633a] ring-[#cfe9d6]", tint: "#d6e2f5", border: "#c6e2cd", num: NAVY },
  // A name saved in the chat (real customers), and only their IP known (28 Nov 2026)
  { key: "named", filter: "named", title: "NAMED CUSTOMERS", footer: "Name saved in the chat", icon: UserRound, tone: "bg-emerald-50 text-emerald-700 ring-emerald-200", tint: "#c9f5d9", border: "#a7e8be", num: "#15803d" },
  { key: "unnamed", filter: "unnamed", title: "IP ONLY", footer: "No name given", icon: Globe, tone: "bg-[#f1f5f9] text-[#475569] ring-[#cbd5e1]", tint: "#e2e8f0", border: "#cbd5e1", num: "#475569" },
  { key: "active", filter: "active", title: "ACTIVE", footer: "Can chat", icon: UserCheck, tone: "bg-emerald-50 text-emerald-700 ring-emerald-200", tint: "#c9f5d9", border: "#a7e8be", num: "#15803d" },
  { key: "blocked", filter: "blocked", title: "BLOCKED IPs", footer: "View blocked", icon: ShieldBan, tone: "bg-rose-50 text-rose-700 ring-rose-200", tint: "#fecdd3", border: "#fda4af", num: "#be123c" },
  { key: "open", filter: "open", title: "OPEN CHATS", footer: "View open chats", icon: MessagesSquare, tone: "bg-[#fdf6e3] text-[#15633a] ring-[#f6d27a]", tint: "#ffdcbf", border: "#f6d27a", num: "#15633a" },
  { key: "closed", filter: "closed", title: "CLOSED CHATS", footer: "View closed chats", icon: MessageSquareX, tone: "bg-[#e8f5ec] text-[#166b40] ring-[#bfe0c8]", tint: "#d3ecd9", border: "#b9dcc3", num: "#166b40" },
  { key: "today", title: "CHATTED TODAY", footer: "Last activity today", icon: CalendarClock, tone: "bg-[#fdf6e3] text-[#15633a] ring-[#f6d27a]", tint: "#ffdcbf", border: "#f6d27a", num: "#15633a" },
];

const FILTER_OPTIONS: { value: VisitorFilter; label: string }[] = [
  { value: "all", label: "All Visitors" },
  { value: "active", label: "Active" },
  { value: "blocked", label: "Blocked" },
  { value: "open", label: "Chat Open" },
  { value: "closed", label: "Chat Closed" },
  { value: "named", label: "Named customers" },
  { value: "unnamed", label: "IP only" },
];

const StatusPill = ({ status }: { status: ChatVisitor["status"] }) =>
  status === "blocked" ? (
    <span className="inline-flex h-[20px] items-center gap-[4px] rounded-[4px] border border-[#ef9a9a] bg-[#ffebee] px-[7px] text-[7px] font-bold text-[#c62828] shadow-xs">
      <ShieldBan className="h-[11px] w-[11px]" /> Blocked
    </span>
  ) : (
    <span className="inline-flex h-[20px] items-center gap-[4px] rounded-[4px] border border-[#a5d6a7] bg-[#e8f5e9] px-[7px] text-[7px] font-bold text-[#23714a] shadow-xs">
      <span className="h-[6px] w-[6px] rounded-full bg-[#22a447]" /> Active
    </span>
  );

const ChatPill = ({ open }: { open: boolean }) =>
  open ? (
    <span className="inline-flex h-[20px] items-center rounded-[4px] border border-[#f6d27a] bg-[#fdf6e3] px-[7px] text-[7px] font-bold text-[#15633a] shadow-xs">Open</span>
  ) : (
    <span className="inline-flex h-[20px] items-center rounded-[4px] border border-[#cbd5e1] bg-[#f1f5f9] px-[7px] text-[7px] font-bold text-[#475569] shadow-xs">Closed</span>
  );

const iconBtn = "flex h-[25px] w-[25px] items-center justify-center rounded-[6px] border backdrop-blur-md transition-all disabled:cursor-not-allowed disabled:opacity-35";

const confirmColors = { confirmButtonColor: NAVY, cancelButtonColor: "#94a3b8" };

export default function ChatVisitorsPage() {
  const [visitors, setVisitors] = useState<ChatVisitor[]>([]);
  const [counts, setCounts] = useState<ChatVisitorCounts>({ all: 0, active: 0, blocked: 0, open: 0, closed: 0, today: 0 });
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<VisitorFilter>("all");
  // The period: Today, Yesterday, Last 7 days, This month, Custom… (All time unless chosen)
  const [range, setRange] = useState<DateRange>({ key: "all" });
  const inPeriod = range.key !== "all";
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedIp, setSelectedIp] = useState<string | null>(null);
  const [detail, setDetail] = useState<ChatVisitorDetail | null>(null);
  const [busy, setBusy] = useState(false);

  // Search waits for the typing to pause
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  // Loading = the list on screen is not for the current search / filter / refresh yet
  const listKey = `${query}|${filter}|${JSON.stringify(range)}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = loadedKey !== listKey;

  useEffect(() => {
    let cancelled = false;
    chatVisitorsApi
      .list({ search: query, status: filter, ...resolveRange(range) })
      .then((r) => {
        if (cancelled) return;
        setVisitors(r.visitors);
        setCounts(r.counts);
        setError("");
      })
      .catch((e: Error) => !cancelled && setError(e.message || "Could not load visitors"))
      .finally(() => !cancelled && setLoadedKey(listKey));
    return () => {
      cancelled = true;
    };
  }, [query, filter, range, listKey]);

  const reload = () => setReloadKey((k) => k + 1);

  // The details panel shows the selected visitor, or the first one in the list
  const selected = useMemo(() => visitors.find((v) => v.key === selectedIp) ?? visitors[0] ?? null, [visitors, selectedIp]);

  // The selected visitor's chats (the panel ignores a detail that belongs to someone else)
  const detailKey = selected ? `${selected.key}|${reloadKey}` : "";
  const [detailLoadedKey, setDetailLoadedKey] = useState("");
  const detailLoading = Boolean(selected) && detailLoadedKey !== detailKey;

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    chatVisitorsApi
      .get(selected.key)
      .then((d) => !cancelled && setDetail(d))
      .catch(() => !cancelled && setDetail(null))
      .finally(() => !cancelled && setDetailLoadedKey(detailKey));
    return () => {
      cancelled = true;
    };
  }, [selected, detailKey]);

  /* Translate (27 Nov 2026): the visitor's chats in another language, to read — as in Chat Conversations, by OpenAI, for
     this visit only; the chats themselves are never changed. Kept by visitor: another one shows in their own words. */
  const [translateOpenFor, setTranslateOpenFor] = useState<string | null>(null);
  const [translation, setTranslation] = useState<{ ip: string; language: string; texts: Record<string, (string | null)[]> } | null>(null);
  const [translating, setTranslating] = useState("");
  const [translateError, setTranslateError] = useState<{ ip: string; message: string } | null>(null);
  const shownTranslated = detail && selected && detail.key === selected.key && translation?.ip === detail.key ? translation : null;
  const translateOpen = Boolean(selected) && translateOpenFor === selected?.key;
  const translate = async (language: string) => {
    const name = language.trim();
    if (!detail || !name || translating) return;
    setTranslating(name);
    setTranslateError(null);
    try {
      const done = await Promise.all(
        detail.chats.filter((c) => c.messages.length).map(async (c) => [c._id, (await chatbotApi.translate(c._id, name)).texts] as const),
      );
      setTranslation({ ip: detail.key, language: name, texts: Object.fromEntries(done) });
      setTranslateOpenFor(null);
    } catch (e) {
      setTranslateError({ ip: detail.key, message: (e as Error).message || "The chat couldn't be translated right now." });
    } finally {
      setTranslating("");
    }
  };

  const pageCount = Math.max(1, Math.ceil(visitors.length / PER_PAGE));
  const current = Math.min(page, pageCount);
  const rows = visitors.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  // Ticked in the list (by IP), for deleting several at once
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  const allTicked = rows.length > 0 && rows.every((v) => ticked.has(v.key));
  const tick = (ip: string) =>
    setTicked((was) => {
      const next = new Set(was);
      if (next.has(ip)) next.delete(ip);
      else next.add(ip);
      return next;
    });
  const tickAll = () =>
    setTicked((was) => {
      const next = new Set(was);
      for (const v of rows) {
        if (allTicked) next.delete(v.key);
        else next.add(v.key);
      }
      return next;
    });

  const toast = (title: string, icon: "success" | "error" = "success") =>
    Swal.fire({ toast: true, position: "bottom", icon, title, showConfirmButton: false, timer: 2200 });

  const run = useCallback(async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      toast(done);
      setReloadKey((k) => k + 1);
    } catch (e) {
      toast((e as Error).message || "Something went wrong", "error");
    } finally {
      setBusy(false);
    }
  }, []);

  // This visitor only (their browser: others on the same Wi-Fi chat on), or everyone on their IP (spam, an attack)
  const block = async (v: ChatVisitor) => {
    const others = (v.sameIp || 0) > 1 ? ` (${(v.sameIp || 0) - 1} other visitor${v.sameIp === 2 ? "" : "s"} chat from it)` : "";
    const res = await Swal.fire({
      title: `Block ${displayName(v)}?`,
      html: `<b>Block this visitor</b>: Organic Mitra stops replying to this visitor's browser only; others on the same Wi-Fi chat on.<br/><br/><b>Block whole IP</b>: everyone on IP <b>${v.ip}</b>${others} is blocked — for spam or an attack.`,
      input: "text",
      inputPlaceholder: "Reason (optional), e.g. spam or abusive messages",
      showCancelButton: true,
      showDenyButton: Boolean(v.chats),
      confirmButtonText: v.chats ? "Block this visitor" : "Block IP",
      denyButtonText: "Block whole IP",
      ...confirmColors,
      confirmButtonColor: "#c62828",
      denyButtonColor: "#7f1d1d",
      returnInputValueOnDeny: true,
    });
    const reason = typeof res.value === "string" && res.value ? res.value : undefined;
    if (res.isConfirmed) run(() => chatVisitorsApi.block(v.key, reason, undefined, v.chats ? "visitor" : "ip"), v.chats ? `${displayName(v)} blocked` : `${v.ip} blocked`);
    if (res.isDenied) run(() => chatVisitorsApi.block(v.key, reason, undefined, "ip"), `${v.ip} blocked`);
  };

  const unblock = async (v: ChatVisitor) => {
    const wholeIp = v.blockScope === "ip" || !v.chats;
    const res = await Swal.fire({
      title: `Unblock ${displayName(v)}?`,
      html: wholeIp ? `Organic Mitra will reply to everyone on IP <b>${v.ip}</b> again, and its warnings are reset.` : `Organic Mitra will reply to this visitor again, and their warnings are reset.`,
      showCancelButton: true,
      confirmButtonText: "Unblock",
      ...confirmColors,
    });
    if (res.isConfirmed) run(() => chatVisitorsApi.unblock(v.key, wholeIp ? "ip" : "visitor"), wholeIp ? `${v.ip} unblocked` : `${displayName(v)} unblocked`);
  };

  const close = async (v: ChatVisitor) => {
    const res = await Swal.fire({
      title: "Close this chat?",
      text: `${displayName(v)}'s chat is closed. If they write again, a new chat starts.`,
      showCancelButton: true,
      confirmButtonText: "Close Chat",
      ...confirmColors,
      confirmButtonColor: ORANGE,
    });
    if (res.isConfirmed) run(() => chatVisitorsApi.close(v.key), "Chat closed");
  };

  const clear = async (v: ChatVisitor) => {
    const res = await Swal.fire({
      title: "Clear chat?",
      html: `The messages in <b>${displayName(v)}</b>'s chat are cleared. They stay in this list with their name, IP and status.`,
      icon: "question",
      showCancelButton: true,
      showDenyButton: v.chats > 1,
      confirmButtonText: v.chats > 1 ? "Clear Last Chat" : "Clear Chat",
      denyButtonText: "Clear All Chats",
      ...confirmColors,
      confirmButtonColor: ORANGE,
      denyButtonColor: "#15633a",
    });
    if (res.isConfirmed) run(() => chatVisitorsApi.clear(v.key, "last"), "Chat cleared");
    if (res.isDenied) run(() => chatVisitorsApi.clear(v.key, "all"), "All chats cleared");
  };

  const remove = async (v: ChatVisitor) => {
    const res = await Swal.fire({
      title: "Delete chat history?",
      html: `Delete <b>${displayName(v)}</b>'s last chat, or every chat of theirs (${v.chats} chat${v.chats === 1 ? "" : "s"}). Deleting every chat also removes them from this list. This cannot be undone.`,
      icon: "warning",
      showCancelButton: true,
      showDenyButton: v.chats > 1,
      confirmButtonText: "Delete Last Chat",
      denyButtonText: "Delete All History",
      ...confirmColors,
      confirmButtonColor: "#c62828",
      denyButtonColor: "#7f1d1d",
    });
    if (res.isConfirmed) run(() => chatVisitorsApi.deleteHistory(v.key, "last"), "Last chat deleted");
    if (res.isDenied) run(() => chatVisitorsApi.deleteHistory(v.key, "all"), "Chat history deleted");
  };

  // Every chat of the ticked visitors, at once
  const removeTicked = async () => {
    const ips = [...ticked];
    if (!ips.length) return;
    const res = await Swal.fire({
      title: `Delete ${ips.length} visitor${ips.length === 1 ? "" : "s"}?`,
      html: `Every chat from the <b>${ips.length}</b> ticked visitor${ips.length === 1 ? "" : "s"} is deleted, and they leave this list. This cannot be undone.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: `Delete ${ips.length}`,
      ...confirmColors,
      confirmButtonColor: "#c62828",
    });
    if (!res.isConfirmed) return;
    await run(() => chatVisitorsApi.deleteMany(ips), `${ips.length} visitor${ips.length === 1 ? "" : "s"} deleted`);
    setTicked(new Set());
  };

  const copyIp = (ip: string) => {
    navigator.clipboard?.writeText(ip).then(() => toast("IP copied"));
  };

  const clearFilters = () => {
    setSearch("");
    setFilter("all");
    setPage(1);
  };

  return (
    <div className={`${typography.pages} min-h-[calc(100vh-100px)] w-full bg-white text-[#172f22]`}>
      <div className="flex min-h-full flex-col px-[18px] pb-[16px] pt-[14px]">
        {/* ── Header ── */}
        <div className="mb-[14px] flex flex-wrap items-start justify-between gap-[10px] border-b-[2px] border-[#22804b] pb-[10px]">
          <div>
            <h1 className="text-[19px] font-bold leading-[1.15] tracking-[-0.018em] text-[#15633a]">Chat Visitors</h1>
            <p className="mt-0.5 text-[9px] font-medium text-[#6c7587]">
              Everyone Organic Mitra has chatted with — their status, last chat and controls to block, close, clear or delete a chat.
            </p>
          </div>
          <div className="flex items-center gap-[10px]">
            <button
              type="button"
              onClick={reload}
              className="flex h-[30px] items-center gap-[5px] rounded-[6px] border border-[#cfe9d6] bg-[#ebf6ee] px-[14px] text-[8.5px] font-semibold text-[#15633a] shadow-sm transition hover:bg-[#e2eaf6]"
            >
              <RefreshCw className={`h-[12px] w-[12px] ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
            <Link
              href="/chatbot/conversations"
              className="flex h-[30px] items-center gap-[5px] rounded-[6px] bg-[#2f8a4c] px-[14px] text-[8.5px] font-semibold text-white shadow-[0_5px_12px_rgba(47,138,76,0.3)] transition hover:bg-[#15633a]"
            >
              Chat Conversations <ArrowRight className="h-[12px] w-[12px]" />
            </Link>
          </div>
        </div>

        {/* ── The period (28 Nov 2026): who chatted when — Today, Yesterday, Last 7 days, This month, Custom… ── */}
        <div className="mb-[10px] flex flex-wrap items-center justify-between gap-[8px]">
          <DateRangeFilter
            value={range}
            onChange={(r) => {
              setRange(r);
              setPage(1);
            }}
          />
          <span className="text-[8.5px] font-semibold text-[#6c7587]">
            {inPeriod ? `Visitors who chatted: ${rangeLabel(range)} · AI cost of those days` : "All time"}
          </span>
        </div>

        {/* ── KPI cards ── */}
        <div className="mb-[12px] grid grid-cols-2 gap-2 md:grid-cols-5 xl:grid-cols-9">
          {KPI.map((kpi) => {
            // (in a period: "chatted today" becomes the visitors new in it — their first chat ever was then)
            const k =
              inPeriod && kpi.key === "today" ? { ...kpi, key: "newVisitors" as const, title: "NEW VISITORS", footer: "First chat in this period" } : kpi;
            const Icon = k.icon;
            const active = k.filter && filter === k.filter && k.key !== "all";
            return (
              <button
                key={k.key}
                type="button"
                onClick={() => {
                  if (!k.filter) return;
                  setFilter(k.filter);
                  setPage(1);
                }}
                className={`group relative flex h-[82px] flex-col overflow-hidden rounded-[10px] border p-1.5 !pb-4.5 text-left transition-all hover:translate-y-[-1px] ${
                  active ? "ring-2 ring-[#2f8a4c]" : ""
                } ${k.filter ? "cursor-pointer" : "cursor-default"}`}
                style={{ background: `linear-gradient(135deg, #ffffff 0%, #ffffff 42%, ${k.tint} 100%)`, borderColor: k.border, boxShadow: RING_SHADOW }}
              >
                <span className="flex items-start gap-1.5">
                  <span className={`grid h-[24px] w-[24px] shrink-0 place-items-center rounded-full bg-white/80 shadow-xs ring-1 ${k.tone}`}>
                    <Icon className="h-3 w-3" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[7px] !font-semibold tracking-[0.01em]" style={{ fontWeight: 600, color: "#0f172a" }}>
                      {k.title}
                    </span>
                    <span className="mt-1 block text-[16px] !font-semibold leading-none tracking-[-0.04em]" style={{ color: k.num, fontWeight: 600 }}>
                      {loading && !visitors.length ? "—" : (counts[k.key] ?? 0)}
                    </span>
                  </span>
                </span>
                <span className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-center gap-1 text-[7px] font-semibold text-[#2d4a38] transition group-hover:text-[#15633a]">
                  {k.footer}
                  {k.filter && <ArrowRight className="h-2.5 w-2.5" />}
                </span>
              </button>
            );
          })}
          {/* What the visitors' chats cost (OpenAI + Deepgram + Sarvam + ElevenLabs) */}
          <Link
            href="/chatbot/costs"
            className="group relative flex h-[82px] flex-col overflow-hidden rounded-[10px] border p-1.5 !pb-4.5 text-left transition-all hover:translate-y-[-1px]"
            style={{ background: "linear-gradient(135deg, #ffffff 0%, #ffffff 42%, #c9f5d9 100%)", borderColor: "#a7e8be", boxShadow: RING_SHADOW }}
          >
            <span className="flex items-start gap-1.5">
              <span className="grid h-[24px] w-[24px] shrink-0 place-items-center rounded-full bg-white/80 shadow-xs ring-1 bg-emerald-50 text-emerald-700 ring-emerald-200">
                <IndianRupee className="h-3 w-3" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[7px] !font-semibold tracking-[0.01em]" style={{ fontWeight: 600, color: "#0f172a" }}>
                  AI COST
                </span>
                <span className="mt-1 block text-[16px] !font-semibold leading-none tracking-[-0.04em]" style={{ color: "#15803d", fontWeight: 600 }}>
                  {loading && !visitors.length ? "—" : rupees(counts.costInr || 0)}
                </span>
              </span>
            </span>
            <span className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-center gap-1 text-[7px] font-semibold text-[#2d4a38] transition group-hover:text-[#15633a]">
              Avg {rupees(counts.avgCostInr || 0)} / visitor{inPeriod ? " · these days" : ""} <ArrowRight className="h-2.5 w-2.5" />
            </span>
          </Link>
        </div>

        <div className="grid min-h-0 flex-1 items-start gap-[14px] xl:grid-cols-[minmax(0,1fr)_360px]">
          {/* ── Table ── */}
          <div className="flex min-w-0 flex-col overflow-hidden rounded-[7px] border border-[#e2e8e4] bg-white" style={{ boxShadow: RING_SHADOW }}>
            {/* Search + filters */}
            <div className="flex flex-wrap items-center gap-[8px] border-b border-[#f0f0ec] px-[16px] py-[10px]">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-[9px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 text-[#9aa0aa]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search visitors by name, phone, email, IP or message..."
                  className="h-[30px] w-full rounded-[5px] border border-[#e5e6e2] bg-white pl-[26px] pr-[9px] text-[9.5px] font-medium text-[#414b5e] outline-none placeholder:text-[#9aa0aa] focus:border-[#15633a]"
                />
              </div>
              <select
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value as VisitorFilter);
                  setPage(1);
                }}
                aria-label="Status"
                className="h-[30px] cursor-pointer rounded-[5px] border border-[#e5e6e2] bg-white px-[9px] text-[9.5px] font-medium text-[#414b5e] outline-none focus:border-[#15633a]"
              >
                {FILTER_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={clearFilters}
                disabled={!search && filter === "all"}
                className="h-[30px] rounded-[5px] border border-[#e5e6e2] bg-white px-[12px] text-[9.5px] font-semibold text-[#15633a] transition hover:border-[#15633a] disabled:opacity-40"
              >
                Clear
              </button>
              {ticked.size > 0 && (
                <>
                  <button
                    type="button"
                    onClick={removeTicked}
                    disabled={busy}
                    className="inline-flex h-[30px] items-center gap-[5px] rounded-[5px] border border-[#c62828] bg-[#c62828] px-[12px] text-[9.5px] font-semibold text-white transition hover:bg-[#a51f1f] disabled:opacity-50"
                  >
                    <Trash2 className="h-[12px] w-[12px]" /> Delete selected ({ticked.size})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTicked(new Set())}
                    className="h-[30px] rounded-[5px] border border-[#e5e6e2] bg-white px-[10px] text-[9.5px] font-semibold text-[#6c7587] transition hover:border-[#15633a]"
                  >
                    Untick all
                  </button>
                </>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1060px] border-collapse text-left">
                <thead>
                  <tr className="h-[32px] border-b border-[#e2e8e4] bg-[#15633a]">
                    {["S.No", "Visitor", "IP Address", "Status", "Chats", "AI Cost", "Last Chat", "Last Activity", "Chat", "Actions"].map((h, i, all) => (
                      <th
                        key={h}
                        className={`whitespace-nowrap px-[12px] py-[6px] text-[7.5px] font-bold uppercase tracking-wide text-white ${i === all.length - 1 ? "text-right" : ""}`}
                      >
                        {i === 0 ? (
                          <label className="inline-flex cursor-pointer items-center gap-[6px]">
                            <input
                              type="checkbox"
                              checked={allTicked}
                              onChange={tickAll}
                              aria-label="Tick every visitor on this page"
                              className="h-[12px] w-[12px] cursor-pointer accent-[#2f8a4c]"
                            />
                            {h}
                          </label>
                        ) : (
                          h
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f0ec]">
                  {loading && !visitors.length ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-[10px] text-[#6c7587]">
                        Loading visitors…
                      </td>
                    </tr>
                  ) : error ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-[10px] font-semibold text-red-600">
                        {error}
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-[10px] text-[#6c7587]">
                        {search || filter !== "all" ? "No visitors match these filters." : "Nobody has chatted with Organic Mitra yet."}
                      </td>
                    </tr>
                  ) : (
                    rows.map((v, i) => {
                      const isSelected = selected?.key === v.key;
                      return (
                        <tr
                          key={v.key}
                          onClick={() => setSelectedIp(v.key)}
                          className={`cursor-pointer transition ${isSelected ? "bg-[#fff8f2]" : "hover:bg-slate-50/80"}`}
                        >
                          <td className="px-[12px] py-[8px] text-[8px] font-semibold text-[#6c7587]" onClick={(e) => e.stopPropagation()}>
                            <label className="inline-flex cursor-pointer items-center gap-[6px]">
                              <input
                                type="checkbox"
                                checked={ticked.has(v.key)}
                                onChange={() => tick(v.key)}
                                aria-label={`Tick ${v.ip}`}
                                className="h-[12px] w-[12px] cursor-pointer accent-[#2f8a4c]"
                              />
                              {(current - 1) * PER_PAGE + i + 1}
                            </label>
                          </td>
                          <td className="px-[12px] py-[8px]">
                            <span className="flex min-w-[170px] items-center gap-[9px]">
                              <span className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full text-[7.5px] font-bold text-white ${avatarOf(v.key)}`}>{initials(v)}</span>
                              <span className="min-w-0 leading-tight">
                                <span className="block truncate text-[8px] font-bold text-[#15633a]">{displayName(v)}</span>
                                <span className="block truncate text-[7px] text-[#6c7587]">{v.phone || v.email || "No contact shared"}</span>
                              </span>
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-[12px] py-[8px]">
                            <span className="inline-flex items-center rounded-[4px] border border-[#cfe9d6] bg-[#ebf6ee] px-[6px] py-[1px] font-mono text-[7.5px] font-semibold text-[#15633a]">{v.ip}</span>
                            {(v.sameIp || 0) > 1 && (
                              <span className="mt-[2px] block text-[6.5px] font-semibold text-[#b45309]" title="Visitors sharing this IP (one Wi-Fi, several people)">
                                {v.sameIp} visitors on this IP
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-[12px] py-[8px]">
                            <StatusPill status={v.status} />
                          </td>
                          <td className="px-[12px] py-[8px] text-[8px] font-bold text-[#334155]">{v.chats}</td>
                          <td
                            className="whitespace-nowrap px-[12px] py-[8px] text-[8px] font-bold text-[#15803d]"
                            title={
                              v.cost
                                ? `OpenAI ${rupees(v.cost.openai)} · Deepgram ${rupees(v.cost.deepgram)} · Sarvam ${rupees(v.cost.sarvam)} · ElevenLabs ${rupees(v.cost.elevenlabs)}${v.cost.cartesia ? ` · Cartesia ${rupees(v.cost.cartesia)}` : ""}${v.cost.older ? ` · before 26 Nov ${rupees(v.cost.older)}` : ""}`
                                : undefined
                            }
                          >
                            {v.cost ? rupees(v.cost.total) : "—"}
                          </td>
                          <td className="max-w-[240px] px-[12px] py-[8px]" title={v.lastMessage?.content}>
                            <span className="block truncate text-[8px] font-medium text-[#334155]">
                              <span className={`font-bold ${v.lastMessage?.role === "user" ? "text-[#15633a]" : "text-[#166b40]"}`}>
                                {v.lastMessage ? (v.lastMessage.role === "user" ? "Visitor: " : "Organic Mitra: ") : ""}
                              </span>
                              {v.lastMessage?.content || (v.clearedAt ? <i className="text-[#6c7587]">Chat cleared</i> : "—")}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-[12px] py-[8px]">
                            <span className="block text-[7.5px] font-semibold text-[#334155]">{fmt(v.lastAt)}</span>
                            <span className="block text-[7px] text-[#6c7587]">{ago(v.lastAt)}</span>
                          </td>
                          <td className="whitespace-nowrap px-[12px] py-[8px]">
                            <ChatPill open={v.chatOpen} />
                          </td>
                          <td className="px-[12px] py-[8px]" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                title="View chat"
                                onClick={() => setSelectedIp(v.key)}
                                className={`${iconBtn} border-[#15633a]/25 bg-[#15633a]/10 text-[#15633a] shadow-[0_2px_6px_rgba(21,99,58,0.12)] hover:bg-[#15633a]/20`}
                              >
                                <Eye className="h-[12px] w-[12px]" />
                              </button>
                              {v.status === "blocked" ? (
                                <button
                                  type="button"
                                  title="Unblock IP"
                                  disabled={busy}
                                  onClick={() => unblock(v)}
                                  className={`${iconBtn} border-emerald-400/30 bg-emerald-500/10 text-emerald-600 shadow-[0_2px_6px_rgba(16,185,129,0.12)] hover:bg-emerald-500/20`}
                                >
                                  <ShieldCheck className="h-[12px] w-[12px]" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  title="Block IP"
                                  disabled={busy}
                                  onClick={() => block(v)}
                                  className={`${iconBtn} border-red-400/30 bg-red-500/10 text-red-600 shadow-[0_2px_6px_rgba(220,38,38,0.12)] hover:bg-red-500/20`}
                                >
                                  <ShieldBan className="h-[12px] w-[12px]" />
                                </button>
                              )}
                              <button
                                type="button"
                                title={v.chatOpen ? "Close chat" : "Chat already closed"}
                                disabled={busy || !v.chatOpen}
                                onClick={() => close(v)}
                                className={`${iconBtn} border-green-400/30 bg-green-500/10 text-green-600 shadow-[0_2px_6px_rgba(249,115,22,0.12)] hover:bg-green-500/20`}
                              >
                                <MessageSquareX className="h-[12px] w-[12px]" />
                              </button>
                              <button
                                type="button"
                                title="Clear chat (visitor stays in the list)"
                                disabled={busy || v.messages === 0}
                                onClick={() => clear(v)}
                                className={`${iconBtn} border-[#166b40]/25 bg-[#166b40]/10 text-[#166b40] shadow-[0_2px_6px_rgba(22,107,64,0.12)] hover:bg-[#166b40]/20`}
                              >
                                <Eraser className="h-[12px] w-[12px]" />
                              </button>
                              <button
                                type="button"
                                title="Delete chat history"
                                disabled={busy}
                                onClick={() => remove(v)}
                                className={`${iconBtn} border-red-400/30 bg-red-500/10 text-red-600 shadow-[0_2px_6px_rgba(220,38,38,0.12)] hover:bg-red-500/20`}
                              >
                                <Trash2 className="h-[12px] w-[12px]" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8e4] bg-[#fafafa] px-[12px] py-[8px] text-[8px]">
              <span className="font-semibold text-[#5f6a7c]">
                Total Visitors: {visitors.length}
                {visitors.length > 0 && ` (Showing ${(current - 1) * PER_PAGE + 1}–${Math.min(current * PER_PAGE, visitors.length)} of ${visitors.length})`}
              </span>
              <div className="flex items-center gap-[4px]">
                <button
                  type="button"
                  onClick={() => setPage(Math.max(1, current - 1))}
                  disabled={current === 1}
                  aria-label="Previous page"
                  className="flex h-[22px] w-[22px] items-center justify-center rounded-[4px] border border-[#d8dce2] bg-white text-[#334155] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                {/* 1 2 … 9 10 11 … 31 32: not every page (2 Dec 2026: 32 page numbers ran off the footer) */}
                {pageItems(current, pageCount).map((n, i) =>
                  n === null ? (
                    <span key={`gap-${i}`} className="px-[2px] text-[8px] font-bold text-[#94a3b8]">
                      …
                    </span>
                  ) : (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPage(n)}
                    className={`flex h-[22px] min-w-[22px] items-center justify-center rounded-[4px] border px-1.5 text-[8px] font-bold transition ${
                      n === current ? "border-[#15633a] bg-[#15633a] text-white" : "border-[#d8dce2] bg-white text-[#334155] hover:bg-slate-50"
                    }`}
                  >
                    {n}
                  </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => setPage(Math.min(pageCount, current + 1))}
                  disabled={current === pageCount}
                  aria-label="Next page"
                  className="flex h-[22px] w-[22px] items-center justify-center rounded-[4px] border border-[#d8dce2] bg-white text-[#334155] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
                <span className="ml-[6px] font-semibold text-[#5f6a7c]">{PER_PAGE} / page</span>
              </div>
            </div>
          </div>

          {/* ── Visitor details ── */}
          <aside className="flex min-h-0 flex-col overflow-hidden rounded-[7px] border border-[#e2e8e4] bg-white xl:sticky xl:top-2" style={{ boxShadow: RING_SHADOW }}>
            <div className="flex h-[38px] shrink-0 items-center justify-between border-b border-[#e2e8e4] bg-[#fafafa] px-[14px]">
              <h2 className="text-[10px] font-bold uppercase tracking-wide text-[#15633a]">Visitor Details</h2>
              <div className="flex items-center gap-[8px]">
                {detailLoading && <RefreshCw className="h-[12px] w-[12px] animate-spin text-[#6c7587]" />}
                {selected && (
                  <button
                    type="button"
                    onClick={() => setTranslateOpenFor((ip) => (ip === selected.key ? null : selected.key))}
                    disabled={!detail || detail.key !== selected.key || selected.messages === 0}
                    aria-pressed={translateOpen || Boolean(shownTranslated)}
                    title="Translate the chat"
                    className={`inline-flex h-[24px] items-center gap-[4px] rounded-full border px-[9px] text-[8px] font-semibold transition disabled:opacity-50 ${
                      translateOpen || shownTranslated ? "border-[#23471d] bg-[#23471d] text-white" : "border-[#cfe0b8] bg-white text-[#23471d] hover:bg-[#fdf0dc]"
                    }`}
                  >
                    <Languages className="h-[11px] w-[11px]" /> Translate
                  </button>
                )}
              </div>
            </div>

            {!selected ? (
              <p className="px-[14px] py-[24px] text-center text-[9px] text-[#6c7587]">Select a visitor to see their chat.</p>
            ) : (
              <>
                <div className="flex items-center gap-[10px] px-[14px] pt-[12px]">
                  <span className={`grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full text-[9px] font-bold text-white ${avatarOf(selected.key)}`}>{initials(selected)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[9.5px] font-bold text-[#15633a]">{displayName(selected)}</p>
                    <button
                      type="button"
                      onClick={() => copyIp(selected.ip)}
                      title="Copy IP"
                      className="mt-[2px] inline-flex items-center gap-[4px] rounded-[4px] border border-[#cfe9d6] bg-[#ebf6ee] px-[6px] py-[1px] font-mono text-[7.5px] font-semibold text-[#15633a] hover:bg-[#e2eaf6]"
                    >
                      {selected.ip} <Copy className="h-[10px] w-[10px]" />
                    </button>
                  </div>
                  <div className="flex flex-col items-end gap-[4px]">
                    <StatusPill status={selected.status} />
                    <ChatPill open={selected.chatOpen} />
                  </div>
                </div>

                <dl className="mx-[14px] mt-[10px] grid grid-cols-2 gap-[6px]">
                  {(
                    [
                      [Phone, "Phone", selected.phone || "—"],
                      [Mail, "Email", selected.email || "—"],
                      [MessagesSquare, "Chats", `${selected.chats} chat${selected.chats === 1 ? "" : "s"} · ${selected.messages} msgs`],
                      [Globe, "Language", selected.language === "en" ? "English" : "हिंदी"],
                      [CalendarClock, "First Seen", fmt(selected.firstAt)],
                      [CalendarClock, "Last Chat", fmt(selected.lastAt)],
                    ] as [LucideIcon, string, string][]
                  ).map(([Icon, label, value]) => (
                    <div key={label} className="min-w-0 rounded-[4px] border border-[#e4e7eb] bg-[#f8fafc] px-[8px] py-[5px]">
                      <dt className="flex items-center gap-1 text-[7px] font-bold uppercase tracking-wide text-[#94a3b8]">
                        <Icon className="h-2.5 w-2.5" /> {label}
                      </dt>
                      <dd className="mt-[1px] truncate text-[7.5px] font-semibold text-[#172f22]" title={value}>
                        {value}
                      </dd>
                    </div>
                  ))}
                  <div className="col-span-2 min-w-0 rounded-[4px] border border-[#e4e7eb] bg-[#f8fafc] px-[8px] py-[5px]">
                    <dt className="flex items-center gap-1 text-[7px] font-bold uppercase tracking-wide text-[#94a3b8]">
                      <MonitorSmartphone className="h-2.5 w-2.5" /> Device
                    </dt>
                    <dd className="mt-[1px] truncate text-[7.5px] font-semibold text-[#172f22]" title={selected.userAgent}>
                      {selected.userAgent || "—"}
                    </dd>
                  </div>
                  {selected.cost && (
                    <div className="col-span-2 min-w-0 rounded-[4px] border border-[#a7e8be] bg-[#f0fdf4] px-[8px] py-[6px]">
                      <dt className="flex items-center gap-1 text-[7px] font-bold uppercase tracking-wide text-[#15803d]">
                        <IndianRupee className="h-2.5 w-2.5" /> AI cost · {rupees(selected.cost.total)}
                      </dt>
                      <dd className="mt-[4px] flex flex-wrap gap-[4px]">
                        {(
                          [
                            ["OpenAI", selected.cost.openai],
                            ["Deepgram", selected.cost.deepgram],
                            ["Sarvam", selected.cost.sarvam],
                            ["ElevenLabs", selected.cost.elevenlabs],
                            ...(selected.cost.cartesia ? ([["Cartesia", selected.cost.cartesia]] as [string, number][]) : []),
                            ...(selected.cost.older ? ([["Other speech (before 26 Nov · Chariot)", selected.cost.older]] as [string, number][]) : []),
                          ] as [string, number][]
                        ).map(([name, inr]) => (
                          <span key={name} className="inline-flex items-center gap-[3px] rounded-[4px] border border-[#bbf7d0] bg-white px-[5px] py-[1px] text-[7px] font-semibold text-[#166534]">
                            {name} <b className="text-[#0f172a]">{rupees(inr)}</b>
                          </span>
                        ))}
                      </dd>
                      <p className="mt-[4px] text-[6.5px] leading-snug text-[#4b5563]">
                        From what their chats used (tokens, seconds, characters) at each service&apos;s list price
                        {counts.usdInr ? `, ₹${counts.usdInr} per US$` : ""}. Phone line (Plivo) charges are in Cost Analytics.
                      </p>
                    </div>
                  )}
                  {selected.status === "blocked" && (
                    <div className="col-span-2 rounded-[4px] border border-[#ef9a9a] bg-[#ffebee] px-[8px] py-[5px] text-[7.5px] font-semibold text-[#c62828]">
                      Blocked{selected.blockedBy ? ` by ${selected.blockedBy}` : ""}
                      {selected.blockReason ? ` — ${selected.blockReason}` : ""}
                      {selected.blockedForever ? " · until unblocked" : selected.blockedUntil ? ` · until ${fmt(selected.blockedUntil)}` : ""}
                    </div>
                  )}
                </dl>

                {/* Chat history */}
                <p className="mx-[14px] mt-[12px] text-[7.5px] font-bold uppercase tracking-wide text-[#15633a]">Chat History</p>
                {/* Translate: the chats in another language, to read (the chats themselves are never changed) */}
                {(translateOpen || shownTranslated || translateError?.ip === selected.key) && (
                  <div className="mx-[14px] mt-[6px] overflow-hidden rounded-[8px] border border-[#cfe3c6]">
                    <TranslateBar
                      open={translateOpen}
                      shownIn={shownTranslated ? shownTranslated.language : null}
                      translating={translating}
                      error={translateError?.ip === selected.key ? translateError.message : ""}
                      onTranslate={(language) => void translate(language)}
                      onOriginal={() => setTranslation(null)}
                    />
                  </div>
                )}
                <div className="mx-[14px] mt-[6px] max-h-[360px] min-h-[120px] overflow-y-auto rounded-[8px] border border-[#e3eee6] bg-[#f3f9f4] p-[8px]">
                  {!detail || detail.key !== selected.key ? (
                    <p className="py-[20px] text-center text-[8px] text-[#6c7587]">{detailLoading ? "Loading chat…" : "No messages."}</p>
                  ) : (
                    detail.chats.map((c) => (
                      <div key={c._id} className="mb-[10px] last:mb-0">
                        <div className="mb-[6px] flex items-center gap-[6px]">
                          <span className="h-px flex-1 bg-[#d6e8da]" />
                          <span className="text-[7px] font-semibold text-[#6c7587]">
                            {fmt(c.createdAt)} {c.closed && <b className="text-[#475569]">· Closed{c.closedBy ? ` by ${c.closedBy}` : ""}</b>}
                            {c.costInr !== undefined && <b className="text-[#15803d]"> · {rupees(c.costInr)}</b>}
                          </span>
                          <span className="h-px flex-1 bg-[#d6e8da]" />
                        </div>
                        <div className="space-y-[5px]">
                          {c.messages.map((m, i) =>
                            m.role === "user" ? (
                              <div key={i} className="flex justify-end">
                                <p className="max-w-[85%] whitespace-pre-line rounded-[12px] rounded-tr-[4px] bg-gradient-to-br from-[#166b40] to-[#15633a] px-[9px] py-[5px] text-[7.5px] leading-snug text-white">
                                  {shownTranslated?.texts[c._id]?.[m.at ?? -1] ?? m.content}
                                </p>
                              </div>
                            ) : (
                              <div key={i} className="flex justify-start">
                                <p className="max-w-[85%] whitespace-pre-line rounded-[12px] rounded-tl-[4px] bg-white px-[9px] py-[5px] text-[7.5px] leading-snug text-[#1f3a2c] shadow-[0_1px_3px_rgba(10,30,74,0.10)]">
                                  {shownTranslated?.texts[c._id]?.[m.at ?? -1] ?? m.content}
                                </p>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Controls */}
                <div className="mt-[12px] grid grid-cols-2 gap-[6px] border-t border-[#e2e8e4] bg-[#fafafa] px-[14px] py-[10px]">
                  {selected.status === "blocked" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => unblock(selected)}
                      className="flex h-[30px] items-center justify-center gap-[5px] rounded-[6px] border border-[#a5d6a7] bg-[#e8f5e9] text-[8.5px] font-semibold text-[#23714a] transition hover:bg-[#d7efda] disabled:opacity-50"
                    >
                      <ShieldCheck className="h-[12px] w-[12px]" /> Unblock IP
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => block(selected)}
                      className="flex h-[30px] items-center justify-center gap-[5px] rounded-[6px] border border-[#ef9a9a] bg-[#ffebee] text-[8.5px] font-semibold text-[#c62828] transition hover:bg-[#ffdde2] disabled:opacity-50"
                    >
                      <ShieldBan className="h-[12px] w-[12px]" /> Block IP
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy || !selected.chatOpen}
                    onClick={() => close(selected)}
                    className="flex h-[30px] items-center justify-center gap-[5px] rounded-[6px] border border-[#f6d27a] bg-[#fdf6e3] text-[8.5px] font-semibold text-[#15633a] transition hover:bg-[#ffe8d5] disabled:opacity-50"
                  >
                    <MessageSquareX className="h-[12px] w-[12px]" /> {selected.chatOpen ? "Close Chat" : "Chat Closed"}
                  </button>
                  <button
                    type="button"
                    disabled={busy || selected.messages === 0}
                    onClick={() => clear(selected)}
                    className="flex h-[30px] items-center justify-center gap-[5px] rounded-[6px] border border-[#cfe9d6] bg-[#ebf6ee] text-[8.5px] font-semibold text-[#15633a] transition hover:bg-[#e2eaf6] disabled:opacity-50"
                  >
                    <Eraser className="h-[12px] w-[12px]" /> Clear Chat
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => remove(selected)}
                    className="flex h-[30px] items-center justify-center gap-[5px] rounded-[6px] bg-[#15633a] text-[8.5px] font-semibold text-white shadow-[0_5px_12px_rgba(21,99,58,0.25)] transition hover:bg-[#0f3220] disabled:opacity-50"
                  >
                    <Trash2 className="h-[12px] w-[12px]" /> Delete History
                  </button>
                </div>
              </>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
