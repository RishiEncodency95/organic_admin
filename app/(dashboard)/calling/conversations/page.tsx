"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Clock3, ExternalLink, Headset, Inbox, Languages, Loader2, MessagesSquare, Mic, PhoneForwarded, PhoneIncoming, PhoneOutgoing, RefreshCw, Search, UserRound } from "lucide-react";
import typography from "../../pages/PagesTypography.module.css";
import DateRangeFilter, { rangeLabel, resolveRange, type DateRange } from "@/components/chatbot/DateRangeFilter";
import TranslateBar from "@/components/chatbot/TranslateBar";
import { avatarColor, dayLabel, formatTime, timeAgo } from "@/components/chatbot/chatbotUtils";
import { RecordingPlayer, TransferBadge, agentShort, callerName, dateTime, duration, errorText, phone } from "@/components/calling/callingUi";
import { callingApi, type CallDetail, type CallLine, type PhoneCallView } from "@/lib/callingApi";

/*
 * Call Conversations — what was said on each phone call, as a chat: the calls on the left (who, when, how long, what
 * it was about), the conversation on the right — the caller and Organic Mitra in turn, with the call's recording to play and
 * the caller's other calls. Only phone calls (the website chats are in Chatbot → Chat Conversations).
 */

const PAGE_SIZE = 30;
const SAUMYA_AVATAR = "/organic-mitra-avatar.png";
const RING_SHADOW = "rgba(0, 0, 0, 0.02) 0px 1px 3px 0px, rgba(15,50,30, 0.16) 0px 0px 0px 1px";
const MAROON = "linear-gradient(135deg,#0f3a22 0%,#1f6b3a 55%,#166b40 100%)";

type ListFilter = "all" | "inbound" | "outbound" | "recorded";
const FILTERS: [ListFilter, string][] = [
  ["all", "All"],
  ["inbound", "Incoming"],
  ["outbound", "Outgoing"],
  ["recorded", "Recorded"],
];

const titleOf = (c: Pick<PhoneCallView, "name" | "customer">) => (c.name && c.name !== "Visitor" ? c.name : phone(c.customer) || "Unknown caller");
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

function CallerAvatar({ call, size }: { call: Pick<PhoneCallView, "name" | "customer" | "_id">; size: number }) {
  const named = call.name && call.name !== "Visitor" ? call.name : "";
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-bold text-white shadow-[0_2px_6px_-2px_rgba(15,50,30,0.4)]"
      style={{ width: size, height: size, background: avatarColor(call.customer || call._id), fontSize: Math.round(size * 0.34) }}
    >
      {named ? initials(named) : <UserRound style={{ width: size * 0.5, height: size * 0.5 }} />}
    </span>
  );
}

/* ── One call in the list ── */
function CallCard({ call: c, active, onSelect }: { call: PhoneCallView; active: boolean; onSelect: () => void }) {
  const about = c.need || c.summary || c.purpose || "";
  return (
    <button
      type="button"
      onClick={onSelect}
      style={{ boxShadow: RING_SHADOW }}
      className={`flex w-full items-center gap-[9px] rounded-[12px] border-2 px-[10px] py-[8px] text-left transition ${
        active ? "border-[#166b40] bg-[#eef7e8]" : "border-transparent bg-white hover:border-[#d9a441]/50"
      }`}
    >
      <CallerAvatar call={c} size={36} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-[4px]">
            {c.direction === "inbound" ? <PhoneIncoming className="h-[11px] w-[11px] shrink-0 text-[#15803d]" /> : <PhoneOutgoing className="h-[11px] w-[11px] shrink-0 text-[#1565c0]" />}
            <span className="truncate text-[10.5px] font-bold text-[#23471d]">{titleOf(c)}</span>
          </span>
          <span className="shrink-0 text-[8px] text-[#8aa08f]">{timeAgo(c.createdAt)}</span>
        </span>
        <span className="mt-[2px] flex items-center justify-between gap-2">
          <span className={`truncate text-[9px] text-[#6c7587] ${about ? "" : "italic"}`}>{about || (c.durationSec ? "Nothing noted from this call" : "Not answered")}</span>
          <span className="flex shrink-0 items-center gap-[4px]">
            {c.recording && <Mic className="h-[11px] w-[11px] text-[#a86b16]" aria-label="Recorded" />}
            <span className="rounded-full bg-[#e3f0dc] px-[6px] py-[1px] text-[7.5px] font-bold text-[#166b40]">{duration(c.durationSec)}</span>
          </span>
        </span>
      </span>
    </button>
  );
}

/* ── What was said: the caller (left) and Organic Mitra (right), lines in a row from one side kept together, a day line
   between days ── */
type Block = { kind: "day"; label: string } | { kind: "lines"; role: CallLine["role"]; items: CallLine[] };
const blocksOf = (lines: CallLine[]): Block[] => {
  const blocks: Block[] = [];
  let day = "";
  for (const line of lines) {
    const d = dayLabel(line.at);
    if (d !== day) {
      day = d;
      blocks.push({ kind: "day", label: d });
    }
    const last = blocks[blocks.length - 1];
    if (last?.kind === "lines" && last.role === line.role) last.items.push(line);
    else blocks.push({ kind: "lines", role: line.role, items: [line] });
  }
  return blocks;
};

function LineBlock({ block, call, translated }: { block: Extract<Block, { kind: "lines" }>; call: PhoneCallView; translated?: Map<CallLine, string | null> | null }) {
  const caller = block.role === "user";
  return (
    <div className={`flex items-end gap-[10px] ${caller ? "" : "flex-row-reverse"}`}>
      {caller ? (
        <CallerAvatar call={call} size={32} />
      ) : (
        <span className="grid h-[32px] w-[32px] shrink-0 place-items-center overflow-hidden rounded-full bg-[#eef7e8] shadow-sm ring-2 ring-[#d9a441]/80">
          <Image src={SAUMYA_AVATAR} alt="Organic Mitra" width={32} height={32} className="h-full w-full object-cover" />
        </span>
      )}
      <div className={`flex min-w-0 max-w-[70%] flex-col gap-[5px] ${caller ? "items-start" : "items-end"}`}>
        <p className={`flex items-center gap-[6px] text-[9.5px] ${caller ? "" : "flex-row-reverse"}`}>
          <span className="font-bold text-[#23471d]">{caller ? titleOf(call) : agentShort(call)}</span>
          <span className="h-[3px] w-[3px] rounded-full bg-[#c5d9bd]" />
          <span className="text-[#6c7587]">{formatTime(block.items[0].at)}</span>
        </p>
        {block.items.map((line, i) => (
          <div
            key={`${line.at}-${i}`}
            title={formatTime(line.at)}
            className={`whitespace-pre-wrap break-words rounded-[16px] px-[14px] py-[10px] text-[11px] leading-[1.6] ${
              caller
                ? `border border-[#cfe3c6] bg-[#f7fbf4]/95 font-medium text-[#1b3a26] shadow-[0_8px_18px_-12px_rgba(20,60,35,0.45)] ${i === block.items.length - 1 ? "rounded-bl-[5px]" : ""}`
                : `bg-[linear-gradient(135deg,#166b40,#23471d)] text-white shadow-[0_8px_18px_-10px_rgba(20,83,45,0.7)] ${i === block.items.length - 1 ? "rounded-br-[5px]" : ""}`
            }`}
          >
            {translated?.get(line) || line.text}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CallConversationsPage() {
  const [range, setRange] = useState<DateRange>({ key: "all" });
  const [filter, setFilter] = useState<ListFilter>("all");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [calls, setCalls] = useState<PhoneCallView[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const listKey = [range.key, range.fromDate, range.toDate, filter, debounced.replace(/\D/g, ""), page, reloadKey].join("|");
  const [loadedKey, setLoadedKey] = useState("");
  const loading = loadedKey !== listKey;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CallDetail | null>(null);
  const [detailError, setDetailError] = useState("");
  /* Translate (26 Nov 2026): what was said in the call in another language, to read — by OpenAI, for this visit of the
     call only: choosing another call or going back shows it in its own language again */
  const [showTranslate, setShowTranslate] = useState(false);
  const [translation, setTranslation] = useState<{ callId: string; language: string; texts: (string | null)[] } | null>(null);
  const [translating, setTranslating] = useState("");
  const [translateError, setTranslateError] = useState("");
  // The caller's other calls (by their number), to move between them
  const [others, setOthers] = useState<PhoneCallView[]>([]);

  // A new list from page 1 (filters changed)
  const resetList = (change: () => void) => {
    change();
    setPage(1);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    const digits = debounced.replace(/\D/g, "");
    callingApi
      .list(
        {
          page,
          limit: PAGE_SIZE,
          q: digits.length >= 3 ? digits : "",
          ...(filter === "inbound" || filter === "outbound" ? { direction: filter } : {}),
          ...(filter === "recorded" ? { recorded: true } : {}),
          ...resolveRange(range),
        },
        true
      )
      .then((res) => {
        if (cancelled) return;
        setCalls((prev) => (page === 1 ? res.calls : [...prev, ...res.calls.filter((c) => !prev.some((p) => p._id === c._id))]));
        setTotal(res.total);
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load the calls.")))
      .finally(() => !cancelled && setLoadedKey(listKey));
    return () => {
      cancelled = true;
    };
  }, [listKey, page, filter, debounced, range]);

  // Searching a name: the calls loaded are filtered here (the server searches numbers)
  const shown = useMemo(() => {
    const words = debounced.toLowerCase();
    if (!words || /\d/.test(words)) return calls;
    return calls.filter((c) => [c.name, c.contactName, c.need, c.summary].some((v) => String(v || "").toLowerCase().includes(words)));
  }, [calls, debounced]);

  const select = (id: string | null) => {
    setTranslation(null);
    setShowTranslate(false);
    setTranslateError("");
    setSelectedId(id);
    setDetail(null);
    setDetailError("");
    setOthers([]);
  };

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    callingApi
      .get(selectedId)
      .then((d) => {
        if (cancelled) return;
        setDetail(d);
        const digits = String(d.call.customer || "").replace(/\D/g, "").slice(-10);
        if (digits)
          callingApi
            .list({ q: digits, limit: 20 }, true)
            .then((r) => !cancelled && setOthers(r.calls))
            .catch(() => undefined);
      })
      .catch((e) => !cancelled && setDetailError(errorText(e, "The call couldn't be loaded.")));
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const call = detail?.call;
  const blocks = useMemo(() => blocksOf(detail?.transcript ?? []), [detail]);
  // Each line's translation (by the line), while this call is shown translated
  const translated = useMemo(() => {
    if (!detail || !translation || translation.callId !== detail.call._id) return null;
    return new Map(detail.transcript.map((line, i) => [line, translation.texts[i] ?? null] as const));
  }, [detail, translation]);
  const translate = async (language: string) => {
    const name = language.trim();
    if (!detail || !name || translating) return;
    setTranslating(name);
    setTranslateError("");
    try {
      const r = await callingApi.translate(detail.call._id, name);
      setTranslation({ callId: detail.call._id, language: r.language, texts: r.texts });
      setShowTranslate(false);
    } catch (e) {
      setTranslateError(errorText(e, "The call couldn't be translated right now."));
    } finally {
      setTranslating("");
    }
  };
  const summary = call?.report?.summary || call?.summary || "";

  return (
    // Fills the space between the top bar and the footer: only the list and the conversation scroll
    <div className={`${typography.pages} flex h-full min-h-0 w-full flex-col bg-white px-[18px] pb-[12px] pt-[14px] text-[#1b3a26]`}>
      <div className="mb-[12px] flex shrink-0 flex-wrap items-end justify-between gap-[10px] border-b-[2px] border-[#166b40] pb-[10px]">
        <div className="flex items-center gap-[10px]">
          <div className="grid h-[38px] w-[38px] place-items-center rounded-[10px] text-white shadow-[0_6px_14px_-4px_rgba(15,50,30,0.5)] ring-2 ring-[#e8b85a]/60" style={{ background: MAROON }}>
            <MessagesSquare className="h-[19px] w-[19px]" />
          </div>
          <div>
            <h1 className="text-[19px] font-bold leading-[1.15] tracking-[-0.018em] text-[#23471d]">Call Conversations</h1>
            <p className="mt-0.5 text-[9px] font-medium text-[#6c7587]">
              What was said on every phone call, with its recording · <span className="font-semibold text-[#a86b16]">{rangeLabel(range)}</span> · {total}{" "}
              {total === 1 ? "call" : "calls"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-[8px]">
          <DateRangeFilter value={range} onChange={(r) => resetList(() => setRange(r))} />
          <button
            type="button"
            onClick={() => resetList(() => setReloadKey((k) => k + 1))}
            aria-label="Refresh"
            className="grid h-[28px] w-[28px] place-items-center rounded-[6px] border border-[#cfe3c6] text-[#3d5a47] transition hover:border-[#166b40] hover:text-[#166b40]"
          >
            <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && <div className="mb-[10px] shrink-0 rounded-[7px] border border-red-200 bg-red-50 px-[12px] py-[8px] text-[10px] font-medium text-red-700">{error}</div>}

      <div className="flex min-h-0 flex-1 overflow-hidden rounded-[14px] border border-[#cfe3c6] bg-[#f5faf1]" style={{ boxShadow: RING_SHADOW }}>
        {/* ── LEFT: the calls ── */}
        <aside className={`w-full shrink-0 flex-col border-r border-[#cfe3c6] bg-[#f7fbf4] md:flex md:w-[350px] ${selectedId ? "hidden" : "flex"}`}>
          <div className="px-[16px] pb-[10px] pt-[16px]">
            <div className="mb-[12px] flex items-center justify-between">
              <h2 className="flex items-center gap-[7px] text-[17px] font-bold tracking-[-0.01em] text-[#23471d]">
                Calls <span className="text-[15px] font-normal text-[#c99a4a]">🌿</span>
              </h2>
              <span className="grid h-[26px] min-w-[26px] place-items-center rounded-full px-[8px] text-[10px] font-bold text-white shadow-[0_4px_10px_-3px_rgba(15,50,30,0.5)]" style={{ background: MAROON }}>
                {total}
              </span>
            </div>
            <div className="relative">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or phone number"
                className="h-[40px] w-full rounded-[10px] border border-[#cfe3c6] bg-white pl-[14px] pr-[36px] text-[10.5px] font-medium text-[#1b3a26] shadow-[0_1px_2px_rgba(15,50,30,0.05)] outline-none transition placeholder:text-[#93a898] focus:border-[#166b40]/40 focus:ring-2 focus:ring-[#166b40]/10"
              />
              <Search className="pointer-events-none absolute right-[13px] top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-[#6c7587]" />
            </div>
            <div className="mt-[12px] flex flex-wrap gap-[7px]">
              {FILTERS.map(([key, label]) => {
                const on = filter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => resetList(() => setFilter(key))}
                    aria-pressed={on}
                    className={`flex h-[27px] items-center gap-[5px] rounded-full border px-[11px] text-[9px] font-semibold transition ${
                      on ? "border-[#1f6b3a] bg-[#1f6b3a] text-white shadow-[0_4px_10px_-4px_rgba(15,50,30,0.6)]" : "border-[#cfe3c6] bg-white text-[#3d5a47] hover:border-[#166b40]/40"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-[16px] pb-[14px]">
            <p className="mb-[8px] text-[9px] font-bold uppercase tracking-[0.1em] text-[#a86b16]">{FILTERS.find(([k]) => k === filter)?.[1]} calls</p>
            {!loading && shown.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-[8px] rounded-[12px] bg-white p-[24px] text-center ring-1 ring-[#cfe3c6]/60">
                <Inbox className="h-[26px] w-[26px] text-[#c5d9bd]" />
                <p className="text-[10px] font-semibold text-[#6c7587]">No calls found</p>
                <p className="text-[8.5px] text-[#8aa08f]">Try another date range or search.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-[7px]">
                {shown.map((c) => (
                  <CallCard key={c._id} call={c} active={c._id === selectedId} onSelect={() => select(c._id)} />
                ))}
              </div>
            )}
            {loading && (
              <div className="flex items-center justify-center gap-2 py-[14px] text-[9px] text-[#6c7587]">
                <Loader2 className="h-[14px] w-[14px] animate-spin" /> Loading...
              </div>
            )}
            {!loading && calls.length < total && (
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                className="mt-[10px] w-full rounded-[10px] bg-white py-[10px] text-[9.5px] font-bold text-[#166b40] shadow-[0_1px_3px_rgba(15,50,30,0.1)] hover:bg-[#e3f0dc]"
              >
                Load more ({total - calls.length} more)
              </button>
            )}
          </div>
        </aside>

        {/* ── RIGHT: the conversation ── */}
        <section className={`min-w-0 flex-1 flex-col bg-[#f5faf1] ${selectedId ? "flex" : "hidden md:flex"}`}>
          {!selectedId ? (
            <div className="relative flex h-full flex-col items-center justify-center gap-[10px] overflow-hidden p-[24px] text-center">
              <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[34%] -translate-x-1/2 -translate-y-1/2 pointer-events-none select-none bg-contain bg-center bg-no-repeat opacity-[0.08]" style={{ width: 190, height: 190, backgroundImage: "url(/organic-mitra-logo.png)" }} />
              <div className="relative grid h-[84px] w-[84px] place-items-center overflow-hidden rounded-full bg-[#eef7e8] shadow-[0_10px_24px_-10px_rgba(15,50,30,0.5)] ring-[3px] ring-[#e8b85a]">
                <Image src={SAUMYA_AVATAR} alt="" width={84} height={84} className="h-full w-full object-cover" />
              </div>
              <p className="relative text-[14px] font-bold text-[#23471d]">Select a call</p>
              <p className="relative max-w-[330px] rounded-[12px] border border-[#cfe3c6] bg-[#f7fbf4]/95 px-[12px] py-[7px] text-[9.5px] text-[#3d5a47]">
                Choose a call on the left to read what the caller and Organic Mitra said, and play its recording.
              </p>
            </div>
          ) : !detail ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[10px] text-[#6c7587]">
              {detailError ? (
                <>
                  <p className="font-semibold">{detailError}</p>
                  <button type="button" onClick={() => select(null)} className="text-[9px] font-bold text-[#166b40] hover:underline">
                    Back to list
                  </button>
                </>
              ) : (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-[16px] w-[16px] animate-spin" /> Loading the call...
                </span>
              )}
            </div>
          ) : (
            call && (
              <>
                {/* Header: who, when, how long; the recording below it */}
                <div className="shrink-0 px-[16px] pb-[12px] pt-[10px] text-white" style={{ background: MAROON }}>
                  <div className="flex items-center gap-[10px]">
                    <button type="button" onClick={() => select(null)} aria-label="Back to the calls" className="grid h-[28px] w-[28px] shrink-0 place-items-center rounded-full bg-white/10 md:hidden">
                      <ArrowLeft className="h-[14px] w-[14px]" />
                    </button>
                    <CallerAvatar call={call} size={38} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-bold">{callerName(call) === "Unknown caller" ? phone(call.customer) || "Unknown caller" : callerName(call)}</p>
                      <p className="flex flex-wrap items-center gap-x-[8px] gap-y-[2px] text-[9px] text-white/80">
                        <span>{phone(call.customer)}</span>
                        <span className="flex items-center gap-[3px]">
                          {call.direction === "inbound" ? <PhoneIncoming className="h-[10px] w-[10px]" /> : <PhoneOutgoing className="h-[10px] w-[10px]" />}
                          {call.direction === "inbound" ? "Called us" : "Organic Mitra called"}
                        </span>
                        <span>{dateTime(call.createdAt)}</span>
                        <span className="flex items-center gap-[3px]">
                          <Clock3 className="h-[10px] w-[10px]" /> {duration(call.durationSec)}
                        </span>
                        <span className="flex items-center gap-[3px]">
                          <Headset className="h-[10px] w-[10px]" /> {agentShort(call)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowTranslate((v) => !v)}
                      aria-pressed={showTranslate || Boolean(translated)}
                      title="Translate what was said"
                      className={`flex shrink-0 items-center gap-[4px] rounded-[7px] px-[9px] py-[5px] text-[9px] font-semibold transition ${
                        showTranslate || translated ? "bg-[#e8b85a] text-[#0f3a22]" : "bg-white/10 hover:bg-white/20"
                      }`}
                    >
                      <Languages className="h-[11px] w-[11px]" /> Translate
                    </button>
                    <Link
                      href={`/calling/calls/${call._id}`}
                      className="flex shrink-0 items-center gap-[4px] rounded-[7px] bg-white/10 px-[9px] py-[5px] text-[9px] font-semibold hover:bg-white/20"
                      title="The call's full page: report, WhatsApp, activity"
                    >
                      Full call <ExternalLink className="h-[10px] w-[10px]" />
                    </Link>
                  </div>
                </div>

                {/* Translate: what was said, in another language (the call itself is never changed) */}
                <TranslateBar
                  open={showTranslate}
                  shownIn={translated && translation ? translation.language : null}
                  translating={translating}
                  error={translateError}
                  onTranslate={(language) => void translate(language)}
                  onOriginal={() => setTranslation(null)}
                />

                <div className="flex shrink-0 flex-wrap items-center gap-[10px] border-b border-[#cfe3c6] bg-[#f7fbf4] px-[16px] py-[8px]">
                  <span className="flex items-center gap-[5px] text-[10px] font-bold text-[#23471d]">
                    <Mic className="h-[13px] w-[13px] text-[#a86b16]" /> Recording
                  </span>
                  <RecordingPlayer key={call._id} call={call} />
                  {call.transfer?.to && (
                    <span className="flex items-center gap-[4px] text-[9px] text-[#3d5a47]">
                      <PhoneForwarded className="h-[11px] w-[11px]" /> {call.transferName || "Team"} <TransferBadge call={call} />
                    </span>
                  )}
                </div>

                <div className="flex-1 space-y-[14px] overflow-y-auto px-[16px] py-[14px]">
                  {summary && (
                    <div className="rounded-[12px] border border-[#cfe3c6] bg-white px-[12px] py-[8px] text-[10px] leading-[1.55] text-[#1b3a26]">
                      <span className="mb-[2px] block text-[8.5px] font-bold uppercase tracking-[0.08em] text-[#a86b16]">What the call was about</span>
                      {summary}
                    </div>
                  )}
                  {blocks.length === 0 ? (
                    <p className="py-[30px] text-center text-[10px] italic text-[#6c7587]">Nothing was said in this call (or it hasn&apos;t been saved yet).</p>
                  ) : (
                    blocks.map((b, i) =>
                      b.kind === "day" ? (
                        <div key={`day-${i}`} className="flex items-center gap-[10px]">
                          <span className="h-px flex-1 bg-[#cfe3c6]" />
                          <span className="rounded-full bg-[#e3f0dc] px-[10px] py-[2px] text-[8.5px] font-bold text-[#a86b16]">{b.label}</span>
                          <span className="h-px flex-1 bg-[#cfe3c6]" />
                        </div>
                      ) : (
                        <LineBlock key={`lines-${i}`} block={b} call={call} translated={translated} />
                      )
                    )
                  )}
                </div>

                {/* The caller's other calls: move between them */}
                {others.length > 1 && (
                  <div className="shrink-0 border-t border-[#cfe3c6] bg-[#f7fbf4] px-[16px] py-[8px]">
                    <p className="mb-[5px] text-[8.5px] font-bold uppercase tracking-[0.08em] text-[#a86b16]">All calls with this caller ({others.length})</p>
                    <div className="flex gap-[6px] overflow-x-auto pb-[2px]">
                      {others.map((o) => (
                        <button
                          key={o._id}
                          type="button"
                          onClick={() => o._id !== call._id && select(o._id)}
                          className={`flex shrink-0 items-center gap-[4px] rounded-full border px-[9px] py-[3px] text-[8.5px] font-semibold transition ${
                            o._id === call._id ? "border-[#1f6b3a] bg-[#1f6b3a] text-white" : "border-[#cfe3c6] bg-white text-[#3d5a47] hover:border-[#166b40]/40"
                          }`}
                        >
                          {o.direction === "inbound" ? <PhoneIncoming className="h-[10px] w-[10px]" /> : <PhoneOutgoing className="h-[10px] w-[10px]" />}
                          {dateTime(o.createdAt)} · {duration(o.durationSec)}
                          {o.recording && <Mic className="h-[10px] w-[10px]" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )
          )}
        </section>
      </div>
    </div>
  );
}
