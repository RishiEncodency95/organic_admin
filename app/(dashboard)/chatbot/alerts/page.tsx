"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import { Ban, BellRing, Check, Eye, Loader2, Lock, Plus, RefreshCw, Send, ShieldCheck, X } from "lucide-react";
import Pager from "@/components/ui/Pager";
import { chatVisitorsApi, offTopicAlertsApi, type OffTopicAlertSettings, type OffTopicAlertsView, type OffTopicChat, type OffTopicKind } from "@/lib/chatbotApi";

/*
 * AI Chatbot → Off-topic Alerts (developers): a WhatsApp alert to the numbers here once a chat has had more off-topic
 * messages than set — coding, questions about the chatbot's own system (its AI, keys, code), general questions, flirting,
 * abuse — with the visitor's last messages, once per chat. Switched off here: nothing is sent. The message's wording is in
 * Message Templates ("Chatbot off-topic alert – developers"). Each visitor can be blocked from here, for 24 hours or for
 * good, or made active again (the whole IP, as Chat Visitors does).
 */

const KIND: Record<OffTopicKind, { label: string; tint: string }> = {
  coding: { label: "Coding", tint: "bg-[#eff6ff] text-[#1d4ed8]" },
  system: { label: "System question", tint: "bg-[#fef2f2] text-[#b91c1c]" },
  general: { label: "General question", tint: "bg-[#f1f5f9] text-[#475569]" },
  romance: { label: "Flirting", tint: "bg-[#fdf2f8] text-[#be185d]" },
  abuse: { label: "Abuse", tint: "bg-[#fff7ed] text-[#c2410c]" },
};

const toast = (title: string, icon: "success" | "error" = "success") => Swal.fire({ toast: true, position: "bottom", icon, title, showConfirmButton: false, timer: 2600 });
const when = (at: string | null) =>
  at ? new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }) : "—";
const pretty = (n: string) => (n.length === 12 && n.startsWith("91") ? `+91 ${n.slice(2, 7)} ${n.slice(7)}` : n.length === 10 ? `+91 ${n.slice(0, 5)} ${n.slice(5)}` : `+${n}`);
const ago = (at: string | null) => {
  if (!at) return "";
  const m = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} hr ago`;
  const d = Math.round(m / 1440);
  return d === 1 ? "Yesterday" : `${d} days ago`;
};
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "V";
const AVATARS = ["bg-[#15633a]", "bg-[#2f8a4c]", "bg-[#166b40]", "bg-[#15633a]"];
const avatarOf = (ip: string) => AVATARS[[...ip].reduce((h, c) => h + c.charCodeAt(0), 0) % AVATARS.length];
const iconBtn = "flex h-[25px] w-[25px] items-center justify-center rounded-[6px] border backdrop-blur-md transition-all disabled:cursor-not-allowed disabled:opacity-35";
const COLUMNS = ["S.No", "Visitor", "IP Address", "Off-topic", "Last off-topic", "Alert", "Status", "Actions"];
// Chats on one page of the table (2 Dec 2026: the list had grown long, with no pages)
const PER_PAGE = 10;
type Show = "all" | "active" | "blocked";

const digits = (n: string) => {
  const d = n.replace(/\D/g, "");
  return d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
};

export default function OffTopicAlertsPage() {
  const [data, setData] = useState<OffTopicAlertsView | null>(null);
  const [form, setForm] = useState<OffTopicAlertSettings | null>(null);
  const [number, setNumber] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"" | "save" | "test">("");
  // The IP being blocked or made active
  const [blocking, setBlocking] = useState("");
  // The table: which chats (all / active / blocked) and which page of them
  const [show, setShow] = useState<Show>("all");
  const [page, setPage] = useState(1);
  const counts = useMemo(() => {
    const all = data?.chats || [];
    const blocked = all.filter((c) => c.block).length;
    return { all: all.length, active: all.length - blocked, blocked };
  }, [data]);
  const chats = useMemo(() => (data?.chats || []).filter((c) => (show === "all" ? true : show === "active" ? !c.block : Boolean(c.block))), [data, show]);
  const pages = Math.max(1, Math.ceil(chats.length / PER_PAGE));
  const current = Math.min(page, pages);
  const shown = chats.slice((current - 1) * PER_PAGE, current * PER_PAGE);

  // (the state only in the answer's callbacks: never set right inside the effect)
  const fetchAll = useCallback(() => {
    offTopicAlertsApi
      .get()
      .then((r) => {
        setData(r);
        setForm(r.settings);
        setError("");
      })
      .catch((e: Error) => setError(e.message || "Couldn't load the alerts."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    fetchAll();
  }, [fetchAll]);
  const reload = () => {
    setLoading(true);
    fetchAll();
  };

  const changed = Boolean(data && form && JSON.stringify(data.settings) !== JSON.stringify(form));
  const addNumber = () => {
    if (!form) return;
    const d = digits(number);
    if (d.length < 10 || d.length > 15) {
      toast("Enter a WhatsApp number: 10 digits, or with the country code", "error");
      return;
    }
    if (form.numbers.includes(d)) {
      setNumber("");
      return;
    }
    if (form.numbers.length >= 10) {
      toast("Add up to 10 numbers", "error");
      return;
    }
    setForm({ ...form, numbers: [...form.numbers, d] });
    setNumber("");
  };

  const save = async () => {
    if (!form) return;
    setBusy("save");
    try {
      const r = await offTopicAlertsApi.save(form);
      setData(r);
      setForm(r.settings);
      toast("Off-topic alerts saved");
    } catch (e) {
      toast((e as Error).message || "Couldn't save", "error");
    } finally {
      setBusy("");
    }
  };
  const test = async () => {
    if (!form?.numbers.length) return;
    setBusy("test");
    try {
      const r = await offTopicAlertsApi.test(form.numbers);
      if (r.sentTo.length) toast(`Test alert sent to ${r.sentTo.map(pretty).join(", ")}`);
      else toast(r.note || "Test alert not sent", "error");
    } catch (e) {
      toast((e as Error).message || "Couldn't send the test alert", "error");
    } finally {
      setBusy("");
    }
  };

  /* Block the visitor (the whole IP, as Chat Visitors does) for 24 hours — it opens by itself — or for good, or make them
     active again */
  const changeBlock = async (c: OffTopicChat, to: "day" | "forever" | "active") => {
    const ask = {
      day: {
        title: "Block this visitor for 24 hours?",
        text: `Everyone on IP ${c.ip} (an office Wi-Fi too) can't chat with Organic Mitra for 24 hours. It opens by itself, or make it active earlier here.`,
        confirm: "Block 24 hours",
      },
      forever: {
        title: "Block this visitor permanently?",
        text: `Everyone on IP ${c.ip} can't chat with Organic Mitra until the team makes it active again (here, or in Chat Visitors).`,
        confirm: "Block permanently",
      },
      active: { title: "Make this visitor active?", text: `Organic Mitra chats with ${c.ip} again, and its warnings start afresh.`, confirm: "Make active" },
    }[to];
    const answer = await Swal.fire({
      title: ask.title,
      text: ask.text,
      icon: to === "active" ? "question" : "warning",
      showCancelButton: true,
      confirmButtonText: ask.confirm,
      cancelButtonText: "Cancel",
      confirmButtonColor: to === "active" ? "#15803d" : "#c62828",
      cancelButtonColor: "#94a3b8",
      reverseButtons: true,
    });
    if (!answer.isConfirmed) return;
    setBlocking(c.ip);
    try {
      if (to === "active") await chatVisitorsApi.unblock(c.ip);
      else await chatVisitorsApi.block(c.ip, "Off-topic chat (Off-topic Alerts)", to === "day" ? 24 : undefined);
      toast(to === "active" ? `${c.ip} is active again` : to === "day" ? `${c.ip} blocked for 24 hours` : `${c.ip} blocked permanently`);
      fetchAll();
    } catch (e) {
      toast((e as Error).message || "Couldn't change the block", "error");
    } finally {
      setBlocking("");
    }
  };

  return (
    <div className="min-h-full w-full bg-white px-[18px] pb-[16px] pt-[14px] text-[#0f172a]">
      <div className="mb-[14px] flex flex-wrap items-start justify-between gap-[10px] border-b-[2px] border-[#22804b] pb-[10px]">
        <div>
          <h1 className="flex items-center gap-[8px] text-[19px] font-bold leading-[1.15] tracking-[-0.018em] text-[#15633a]">
            <BellRing className="h-[18px] w-[18px] text-[#2f8a4c]" /> Off-topic Alerts
            <span className="rounded-full bg-[#7c3aed] px-[8px] py-[1px] text-[9px] font-bold uppercase tracking-wide text-white">Developers</span>
          </h1>
          <p className="mt-0.5 max-w-[780px] text-[9px] font-medium text-[#6c7587]">
            A WhatsApp alert when a visitor keeps the chat off-topic — coding, questions about the chatbot&apos;s own system (its AI, keys, code), general questions,
            flirting or abuse — with their last messages. Once per chat. Organic Mitra never answers code or system questions: they get fixed words and count as general
            questions.
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          disabled={loading}
          className="inline-flex h-[30px] items-center gap-[5px] rounded-[7px] border border-[#e2e8f0] bg-white px-[12px] text-[9.5px] font-semibold text-[#15633a] disabled:opacity-50"
        >
          <RefreshCw className={`h-[12px] w-[12px] ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {error ? (
        <p className="rounded-[10px] border border-[#fecaca] bg-[#fef2f2] p-[12px] text-[10px] font-semibold text-[#b91c1c]">{error}</p>
      ) : !data || !form ? (
        <p className="flex items-center gap-2 p-[12px] text-[10px] text-[#64748b]">
          <Loader2 className="h-[13px] w-[13px] animate-spin" /> Loading…
        </p>
      ) : (
        <div className="grid gap-[12px]">
          {/* Settings */}
          <div className="h-fit w-full max-w-[720px] rounded-[12px] border border-[#e2e8f0] p-[14px]">
            <div className="flex items-center justify-between gap-[10px]">
              <div>
                <p className="text-[11.5px] font-bold text-[#15633a]">WhatsApp alert</p>
                <p className="text-[9px] text-[#64748b]">{form.enabled ? "On — alerts go to the numbers below" : "Off — nothing is sent to anyone"}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.enabled}
                aria-label="Send off-topic alerts"
                onClick={() => setForm({ ...form, enabled: !form.enabled })}
                className={`relative h-[22px] w-[40px] rounded-full transition ${form.enabled ? "bg-[#16a34a]" : "bg-[#cbd5e1]"}`}
              >
                <span className={`absolute top-[3px] h-[16px] w-[16px] rounded-full bg-white shadow transition-all ${form.enabled ? "left-[21px]" : "left-[3px]"}`} />
              </button>
            </div>

            <label className="mt-[14px] block text-[9.5px] font-bold text-[#15633a]">
              Alert after
              <span className="ml-[6px] font-normal text-[#94a3b8]">off-topic messages in one chat (the alert goes on the next one)</span>
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={form.after}
              onChange={(e) => setForm({ ...form, after: Math.max(1, Math.min(20, Math.round(Number(e.target.value) || 1))) })}
              className="mt-[4px] h-[32px] w-[90px] rounded-[7px] border border-[#e2e8f0] px-[10px] text-[10px] outline-none focus:border-[#15633a]"
            />
            <p className="mt-[3px] text-[8.5px] text-[#94a3b8]">
              {form.after} → the alert comes on the {form.after + 1}
              {form.after + 1 === 2 ? "nd" : form.after + 1 === 3 ? "rd" : "th"} off-topic message (default {data.defaults.after}).
            </p>

            <p className="mt-[14px] text-[9.5px] font-bold text-[#15633a]">WhatsApp numbers</p>
            <div className="mt-[4px] flex gap-[6px]">
              <input
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addNumber()}
                inputMode="tel"
                placeholder="98xxxxxxxx, or with the country code"
                className="h-[32px] min-w-0 flex-1 rounded-[7px] border border-[#e2e8f0] px-[10px] text-[10px] outline-none focus:border-[#15633a]"
              />
              <button
                type="button"
                onClick={addNumber}
                className="inline-flex h-[32px] items-center gap-[4px] rounded-[7px] border border-[#15633a] px-[10px] text-[9.5px] font-semibold text-[#15633a] hover:bg-[#f1f5f9]"
              >
                <Plus className="h-[12px] w-[12px]" /> Add
              </button>
            </div>
            <div className="mt-[8px] flex flex-wrap gap-[6px]">
              {form.numbers.length ? (
                form.numbers.map((n) => (
                  <span key={n} className="inline-flex items-center gap-[5px] rounded-full bg-[#f1f5f9] px-[10px] py-[4px] text-[9.5px] font-semibold text-[#0f172a]">
                    {pretty(n)}
                    <button
                      type="button"
                      aria-label={`Remove ${pretty(n)}`}
                      onClick={() => setForm({ ...form, numbers: form.numbers.filter((x) => x !== n) })}
                      className="text-[#94a3b8] hover:text-[#c62828]"
                    >
                      <X className="h-[11px] w-[11px]" />
                    </button>
                  </span>
                ))
              ) : (
                <span className="text-[9px] text-[#b91c1c]">No number yet — add one, or no alert can be sent.</span>
              )}
            </div>

            <div className="mt-[14px] flex flex-wrap items-center gap-[8px]">
              <button
                type="button"
                onClick={save}
                disabled={!changed || busy !== ""}
                className="inline-flex h-[32px] items-center gap-[5px] rounded-[7px] bg-[#15633a] px-[14px] text-[9.5px] font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
              >
                {busy === "save" ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Check className="h-[12px] w-[12px]" />} Save
              </button>
              <button
                type="button"
                onClick={test}
                disabled={!form.numbers.length || busy !== ""}
                className="inline-flex h-[32px] items-center gap-[5px] rounded-[7px] border border-[#e2e8f0] bg-white px-[12px] text-[9.5px] font-semibold text-[#15633a] disabled:opacity-50"
              >
                {busy === "test" ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Send className="h-[12px] w-[12px]" />} Send a test alert
              </button>
              {!changed && <span className="text-[8.5px] text-[#94a3b8]">No changes</span>}
            </div>

            <div className="mt-[12px] rounded-[8px] bg-[#f8fafc] p-[9px] text-[8.5px] leading-[1.5] text-[#475569]">
              The message&apos;s wording:{" "}
              <Link href="/message-templates" className="font-semibold text-[#2563eb] hover:underline">
                Message Templates → Chatbot off-topic alert – developers
              </Link>
              .{" "}
              {data.template && !data.template.enabled ? (
                <span className="font-semibold text-[#b91c1c]">It is switched off there, so nothing is sent.</span>
              ) : data.template?.campaignName ? (
                <>Sent through AiSensy (campaign {data.template.campaignName}).</>
              ) : (
                <>No AiSensy campaign: it goes as a WhatsApp text through Opus.</>
              )}
            </div>
          </div>

          {/* Chats that went off-topic */}
          <div className="min-w-0 rounded-[12px] border border-[#e2e8f0] p-[14px]">
            <p className="text-[11.5px] font-bold text-[#15633a]">Chats that went off-topic</p>
            <p className="mb-[10px] text-[9px] text-[#64748b]">Latest first. An alert goes once a chat passes the number set.</p>
            <div className="mb-[10px] flex flex-wrap items-center gap-[6px]" role="tablist" aria-label="Show chats">
              {(
                [
                  ["all", "All"],
                  ["active", "Active"],
                  ["blocked", "Blocked"],
                ] as [Show, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={show === key}
                  onClick={() => {
                    setShow(key);
                    setPage(1);
                  }}
                  className={`inline-flex h-[26px] items-center gap-[5px] rounded-full border px-[11px] text-[8.5px] font-bold transition ${
                    show === key ? "border-[#15633a] bg-[#15633a] text-white" : "border-[#e2e8f0] bg-white text-[#334155] hover:bg-[#f1f5f9]"
                  }`}
                >
                  {key === "active" && <span className="h-[6px] w-[6px] rounded-full bg-[#22a447]" />}
                  {key === "blocked" && <Ban className="h-[10px] w-[10px]" />}
                  {label} <span className={show === key ? "text-white/80" : "text-[#94a3b8]"}>{counts[key]}</span>
                </button>
              ))}
            </div>
            {chats.length ? (
              <div className="overflow-hidden rounded-[8px] border border-[#e2e8e4]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] border-collapse text-left">
                  <thead>
                    <tr className="h-[32px] bg-[#15633a]">
                      {COLUMNS.map((h, i) => (
                        <th key={h} className={`whitespace-nowrap px-[12px] py-[6px] text-[7.5px] font-bold uppercase tracking-wide text-white ${i === COLUMNS.length - 1 ? "text-right" : ""}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f0ec]">
                    {shown.map((c, i) => (
                      <tr key={c.id} className="transition hover:bg-slate-50/80">
                        <td className="px-[12px] py-[8px] text-[8px] font-semibold text-[#6c7587]">{(current - 1) * PER_PAGE + i + 1}</td>
                        <td className="px-[12px] py-[8px]">
                          <span className="flex min-w-[150px] items-center gap-[9px]">
                            <span className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full text-[7.5px] font-bold text-white ${avatarOf(c.ip || c.id)}`}>
                              {initials(c.name)}
                            </span>
                            <span className="min-w-0 truncate text-[8px] font-bold text-[#15633a]">{c.name}</span>
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-[12px] py-[8px]">
                          {c.ip ? (
                            <span className="inline-flex max-w-[190px] items-center truncate rounded-[4px] border border-[#cfe9d6] bg-[#ebf6ee] px-[6px] py-[1px] font-mono text-[7.5px] font-semibold text-[#15633a]" title={c.ip}>
                              {c.ip}
                            </span>
                          ) : (
                            <span className="text-[8px] text-[#94a3b8]">—</span>
                          )}
                        </td>
                        <td className="px-[12px] py-[8px]">
                          <span className="flex min-w-[190px] flex-wrap items-center gap-[4px]">
                            <span className="mr-[2px] text-[9px] font-bold text-[#0f172a]">{c.count}</span>
                            {(Object.keys(KIND) as OffTopicKind[])
                              .filter((k) => c.byKind[k])
                              .map((k) => (
                                <span key={k} className={`inline-flex min-h-[18px] items-center whitespace-nowrap rounded-[4px] px-[6px] text-[7px] font-bold ${KIND[k].tint}`}>
                                  {KIND[k].label} {c.byKind[k]}
                                </span>
                              ))}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-[12px] py-[8px]">
                          <span className="block text-[7.5px] font-semibold text-[#334155]">{when(c.lastAt)}</span>
                          <span className="block text-[7px] text-[#6c7587]">{ago(c.lastAt)}</span>
                        </td>
                        <td className="max-w-[210px] px-[12px] py-[8px]">
                          {c.alertedAt ? (
                            <>
                              <span className="inline-flex h-[20px] items-center gap-[4px] rounded-[4px] border border-[#a5d6a7] bg-[#e8f5e9] px-[7px] text-[7px] font-bold text-[#23714a]">
                                <Check className="h-[10px] w-[10px]" /> Sent {when(c.alertedAt)}
                              </span>
                              {c.alertedTo.length ? (
                                <span className="mt-[2px] block truncate text-[7px] text-[#6c7587]" title={c.alertedTo.map(pretty).join(", ")}>
                                  to {c.alertedTo.map(pretty).join(", ")}
                                </span>
                              ) : (
                                <span className="mt-[2px] block text-[7px] font-semibold text-[#c62828]">not delivered</span>
                              )}
                            </>
                          ) : (
                            <span className="text-[8px] text-[#94a3b8]">—</span>
                          )}
                        </td>
                        {/* Status: active, or blocked (for 24 hours / for good) */}
                        <td className="whitespace-nowrap px-[12px] py-[8px]">
                          {!c.block ? (
                            <span className="inline-flex h-[20px] items-center gap-[4px] rounded-[4px] border border-[#a5d6a7] bg-[#e8f5e9] px-[7px] text-[7px] font-bold text-[#23714a] shadow-xs">
                              <span className="h-[6px] w-[6px] rounded-full bg-[#22a447]" /> Active
                            </span>
                          ) : c.block.permanent ? (
                            <span className="inline-flex h-[20px] items-center gap-[4px] rounded-[4px] border border-[#ef9a9a] bg-[#ffebee] px-[7px] text-[7px] font-bold text-[#c62828] shadow-xs">
                              <Lock className="h-[10px] w-[10px]" /> Blocked permanently
                            </span>
                          ) : (
                            <>
                              <span className="inline-flex h-[20px] items-center gap-[4px] rounded-[4px] border border-[#f6d27a] bg-[#fdf6e3] px-[7px] text-[7px] font-bold text-[#c2410c] shadow-xs">
                                <Ban className="h-[10px] w-[10px]" /> Blocked till {when(c.block.until)}
                              </span>
                              {!c.block.wholeIp && <span className="mt-[2px] block text-[7px] text-[#9a3412]">this browser only (abusive words)</span>}
                            </>
                          )}
                        </td>
                        <td className="px-[12px] py-[8px]">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/chatbot/conversations?id=${c.id}`}
                              title="Open chat"
                              aria-label={`Open ${c.name}'s chat`}
                              className={`${iconBtn} border-[#15633a]/25 bg-[#15633a]/10 text-[#15633a] shadow-[0_2px_6px_rgba(21,99,58,0.12)] hover:bg-[#15633a]/20`}
                            >
                              <Eye className="h-[12px] w-[12px]" />
                            </Link>
                            {blocking === c.ip ? (
                              <span className={`${iconBtn} border-[#cbd5e1] bg-white text-[#64748b]`}>
                                <Loader2 className="h-[12px] w-[12px] animate-spin" />
                              </span>
                            ) : (
                              <>
                                {!c.block && (
                                  <button
                                    type="button"
                                    title="Block for 24 hours"
                                    aria-label={`Block ${c.name} for 24 hours`}
                                    onClick={() => void changeBlock(c, "day")}
                                    disabled={Boolean(blocking) || !c.ip}
                                    className={`${iconBtn} border-green-400/30 bg-green-500/10 text-green-600 shadow-[0_2px_6px_rgba(249,115,22,0.12)] hover:bg-green-500/20`}
                                  >
                                    <Ban className="h-[12px] w-[12px]" />
                                  </button>
                                )}
                                {!c.block?.permanent && (
                                  <button
                                    type="button"
                                    title="Block permanently"
                                    aria-label={`Block ${c.name} permanently`}
                                    onClick={() => void changeBlock(c, "forever")}
                                    disabled={Boolean(blocking) || !c.ip}
                                    className={`${iconBtn} border-red-400/30 bg-red-500/10 text-red-600 shadow-[0_2px_6px_rgba(220,38,38,0.12)] hover:bg-red-500/20`}
                                  >
                                    <Lock className="h-[12px] w-[12px]" />
                                  </button>
                                )}
                                {c.block && (
                                  <button
                                    type="button"
                                    title="Make active (unblock)"
                                    aria-label={`Make ${c.name} active`}
                                    onClick={() => void changeBlock(c, "active")}
                                    disabled={Boolean(blocking)}
                                    className={`${iconBtn} border-emerald-400/30 bg-emerald-500/10 text-emerald-600 shadow-[0_2px_6px_rgba(16,185,129,0.12)] hover:bg-emerald-500/20`}
                                  >
                                    <ShieldCheck className="h-[12px] w-[12px]" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Footer: the page shown, and the pages */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8e4] bg-[#fafafa] px-[12px] py-[8px] text-[8px]">
                <span className="font-semibold text-[#5f6a7c]">
                  Total: {chats.length} (Showing {(current - 1) * PER_PAGE + 1}–{Math.min(current * PER_PAGE, chats.length)} of {chats.length})
                </span>
                <div className="flex items-center gap-[6px]">
                  <Pager page={current} pages={pages} onPage={setPage} />
                  <span className="font-semibold text-[#5f6a7c]">{PER_PAGE} / page</span>
                </div>
              </div>
              </div>
            ) : (
              <p className="rounded-[8px] bg-[#f8fafc] p-[12px] text-[9.5px] text-[#64748b]">
                {data.chats.length ? (show === "active" ? "No active off-topic chats." : "No blocked off-topic chats.") : "No off-topic chats yet."}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
