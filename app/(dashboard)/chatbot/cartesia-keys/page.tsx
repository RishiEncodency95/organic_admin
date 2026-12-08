"use client";

import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import { ArrowRight, Ban, BatteryLow, Check, Coins, KeySquare, ListOrdered, Loader2, Pencil, Plus, RefreshCw, Search, Trash2, Volume2, Wallet, X } from "lucide-react";
import typography from "../../pages/PagesTypography.module.css";
import { cartesiaKeysApi, type CartesiaKeyRow, type CartesiaKeyStatus, type CartesiaKeysView } from "@/lib/chatbotApi";

/*
 * AI Chatbot → Cartesia Keys (28 Nov 2026): Cartesia accounts lined up for Organic Mitra's voice, each with its API key (speaks)
 * and Admin key (reads its credits). The first with credits speaks; when its credits run out the next one says that same
 * line and speaks from then on, by itself. Each account's credits — total, used, left — and whether it speaks now, waits
 * its turn or is used up; added, edited and removed here. Laid out as Chat Visitors: its cards, white page and table.
 */

const NAVY = "#15633a";
const RING_SHADOW = "rgba(0, 0, 0, 0.02) 0px 1px 3px 0px, rgba(27, 31, 35, 0.15) 0px 0px 0px 1px";
const input =
  "h-[30px] w-full rounded-[5px] border border-[#e5e6e2] bg-white px-[9px] text-[9.5px] font-medium text-[#414b5e] outline-none placeholder:text-[#9aa0aa] focus:border-[#15633a]";
const label = "mb-[4px] block text-[8px] font-bold text-[#15633a]";
const iconBtn = "flex h-[25px] w-[25px] items-center justify-center rounded-[6px] border backdrop-blur-md transition-all disabled:cursor-not-allowed disabled:opacity-35";
const COLUMNS = ["S.No", "Account", "API key", "Admin key", "Total credits", "Used", "Left", "Status", "Actions"];
const n = (x: number) => Math.round(x).toLocaleString("en-IN");
const last4 = (masked: string) => (masked ? `••••${masked.slice(-4)}` : "");
const day = (at: string | null) => (at ? new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

const STATUS: Record<CartesiaKeyStatus, { text: string; tint: string; dot: string }> = {
  in_use: { text: "Speaking now", tint: "border-[#a5d6a7] bg-[#e8f5e9] text-[#23714a]", dot: "bg-[#22a447]" },
  queued: { text: "In the line", tint: "border-[#cfe9d6] bg-[#ebf6ee] text-[#15633a]", dot: "bg-[#166b40]" },
  used_up: { text: "Credits used up", tint: "border-[#ef9a9a] bg-[#ffebee] text-[#c62828]", dot: "bg-[#e53935]" },
  refused: { text: "Key refused", tint: "border-[#ef9a9a] bg-[#ffebee] text-[#c62828]", dot: "bg-[#e53935]" },
};
type Filter = "all" | CartesiaKeyStatus;
const FILTER_OPTIONS: { value: Filter; label: string }[] = [
  { value: "all", label: "All Accounts" },
  { value: "in_use", label: "Speaking now" },
  { value: "queued", label: "In the line" },
  { value: "used_up", label: "Credits used up" },
  { value: "refused", label: "Key refused" },
];

// The cards: Chat Visitors' colours (navy, green, blue, orange, rose)
type Card = { key: string; title: string; footer: string; icon: ComponentType<{ className?: string }>; tone: string; tint: string; border: string; num: string; filter?: Filter };
const CARDS: Card[] = [
  { key: "accounts", title: "ACCOUNTS", footer: "View all accounts", icon: KeySquare, tone: "bg-[#ebf6ee] text-[#15633a] ring-[#cfe9d6]", tint: "#d6e2f5", border: "#c6e2cd", num: NAVY, filter: "all" },
  { key: "speaking", title: "SPEAKING NOW", footer: "View it", icon: Volume2, tone: "bg-emerald-50 text-emerald-700 ring-emerald-200", tint: "#c9f5d9", border: "#a7e8be", num: "#15803d", filter: "in_use" },
  { key: "queued", title: "IN THE LINE", footer: "Waiting their turn", icon: ListOrdered, tone: "bg-[#e8f5ec] text-[#166b40] ring-[#bfe0c8]", tint: "#d3ecd9", border: "#b9dcc3", num: "#166b40", filter: "queued" },
  { key: "usedUp", title: "USED UP", footer: "View used up", icon: BatteryLow, tone: "bg-rose-50 text-rose-700 ring-rose-200", tint: "#fecdd3", border: "#fda4af", num: "#be123c", filter: "used_up" },
  { key: "total", title: "TOTAL CREDITS", footer: "Of all the accounts", icon: Coins, tone: "bg-[#ebf6ee] text-[#15633a] ring-[#cfe9d6]", tint: "#d6e2f5", border: "#c6e2cd", num: NAVY },
  { key: "used", title: "USED", footer: "This month", icon: Wallet, tone: "bg-[#fdf6e3] text-[#15633a] ring-[#f6d27a]", tint: "#ffdcbf", border: "#f6d27a", num: "#15633a" },
  { key: "left", title: "LEFT", footer: "In the accounts still in the line", icon: Coins, tone: "bg-emerald-50 text-emerald-700 ring-emerald-200", tint: "#c9f5d9", border: "#a7e8be", num: "#15803d" },
];

type Form = { name: string; apiKey: string; adminKey: string; planCredits: string; removeAdminKey: boolean };
const EMPTY: Form = { name: "", apiKey: "", adminKey: "", planCredits: "20000", removeAdminKey: false };

export default function CartesiaKeysPage() {
  const [data, setData] = useState<CartesiaKeysView | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY);
  // the account being edited (null: a new one)
  const [editing, setEditing] = useState<CartesiaKeyRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  // (the state only in the answer's callbacks: never set right inside the effect)
  const fetchList = useCallback(
    (fresh: boolean) =>
      cartesiaKeysApi
        .list(fresh)
        .then((r) => setData(r))
        .catch((e: Error) => setMessage({ tone: "error", text: e.message || "Couldn't load the Cartesia keys." }))
        .finally(() => {
          setLoading(false);
          setChecking(false);
        }),
    []
  );
  useEffect(() => {
    void fetchList(false);
  }, [fetchList]);
  const load = async (fresh = false) => {
    if (fresh) setChecking(true);
    await fetchList(fresh);
  };

  const accounts = useMemo(() => data?.accounts ?? [], [data]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter(
      (r) => (filter === "all" || r.status === filter) && (!q || r.name.toLowerCase().includes(q) || r.apiKey.toLowerCase().endsWith(q) || r.adminKey.toLowerCase().endsWith(q))
    );
  }, [accounts, search, filter]);

  const s = data?.summary;
  const value: Record<string, string> = {
    accounts: s ? n(s.accounts) : "—",
    speaking: s ? s.inUse || "None" : "—",
    queued: s ? n(s.queued) : "—",
    usedUp: s ? n(s.usedUp) : "—",
    total: s ? n(s.total) : "—",
    used: s ? n(s.used) : "—",
    left: s ? n(s.left) : "—",
  };

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const startEdit = (row: CartesiaKeyRow) => {
    setEditing(row);
    setForm({ name: row.name, apiKey: "", adminKey: "", planCredits: String(row.planCredits), removeAdminKey: false });
    setMessage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const cancelEdit = () => {
    setEditing(null);
    setForm(EMPTY);
  };

  const save = async () => {
    setSaving(true);
    setMessage(null);
    const input = {
      name: form.name.trim(),
      ...(form.apiKey.trim() ? { apiKey: form.apiKey.trim() } : {}),
      ...(form.adminKey.trim() ? { adminKey: form.adminKey.trim() } : {}),
      ...(form.removeAdminKey ? { removeAdminKey: true } : {}),
      ...(form.planCredits ? { planCredits: Number(form.planCredits) } : {}),
    };
    try {
      if (editing) await cartesiaKeysApi.update(editing.id, input);
      else {
        if (!input.apiKey) throw new Error("Paste the account's API key.");
        await cartesiaKeysApi.add(input);
      }
      setMessage({ tone: "ok", text: editing ? `${input.name || editing.name} saved.` : `${input.name || "The account"} added to the line — checked with Cartesia.` });
      setEditing(null);
      setForm(EMPTY);
      await load(true);
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error && e.message ? e.message : "Couldn't save it." });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row: CartesiaKeyRow) => {
    const ok = await Swal.fire({
      title: `Remove ${row.name}?`,
      text: row.status === "in_use" ? "It speaks now: the next account in the line takes over." : "Its keys are taken out of the line.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Remove",
      confirmButtonColor: "#dc2626",
    });
    if (!ok.isConfirmed) return;
    setBusy(row.id);
    setMessage(null);
    try {
      await cartesiaKeysApi.remove(row.id);
      if (editing?.id === row.id) cancelEdit();
      setMessage({ tone: "ok", text: `${row.name} removed.` });
      await load();
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error && e.message ? e.message : "Couldn't remove it." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={`${typography.pages} min-h-[calc(100vh-100px)] w-full bg-white text-[#172f22]`}>
      <div className="flex min-h-full flex-col px-[18px] pb-[16px] pt-[14px]">
        {/* ── Header ── */}
        <div className="mb-[14px] flex flex-wrap items-start justify-between gap-[10px] border-b-[2px] border-[#22804b] pb-[10px]">
          <div>
            <h1 className="text-[19px] font-bold leading-[1.15] tracking-[-0.018em] text-[#15633a]">Cartesia Keys</h1>
            <p className="mt-0.5 text-[9px] font-medium text-[#6c7587]">
              Cartesia accounts lined up for Organic Mitra&apos;s voice — when one&apos;s credits are used up, the next one speaks by itself.
            </p>
          </div>
          <div className="flex items-center gap-[10px]">
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={checking}
              className="flex h-[30px] items-center gap-[5px] rounded-[6px] border border-[#cfe9d6] bg-[#ebf6ee] px-[14px] text-[8.5px] font-semibold text-[#15633a] shadow-sm transition hover:bg-[#e2eaf6] disabled:opacity-60"
            >
              <RefreshCw className={`h-[12px] w-[12px] ${checking ? "animate-spin" : ""}`} /> Check again
            </button>
            <Link
              href="/chatbot/keys"
              className="flex h-[30px] items-center gap-[5px] rounded-[6px] bg-[#2f8a4c] px-[14px] text-[8.5px] font-semibold text-white shadow-[0_5px_12px_rgba(47,138,76,0.3)] transition hover:bg-[#15633a]"
            >
              Service Keys &amp; Credits <ArrowRight className="h-[12px] w-[12px]" />
            </Link>
          </div>
        </div>

        {/* ── KPI cards ── */}
        <div className="mb-[12px] grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
          {CARDS.map((k) => {
            const Icon = k.icon;
            const active = k.filter && filter === k.filter && k.key !== "accounts";
            return (
              <button
                key={k.key}
                type="button"
                onClick={() => k.filter && setFilter(k.filter)}
                className={`group relative flex h-[82px] flex-col overflow-hidden rounded-[10px] border p-1.5 !pb-4.5 text-left transition-all hover:translate-y-[-1px] ${active ? "ring-2 ring-[#2f8a4c]" : ""} ${k.filter ? "cursor-pointer" : "cursor-default"}`}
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
                    <span
                      className={`mt-1 block truncate leading-none tracking-[-0.04em] !font-semibold ${k.key === "speaking" ? "text-[11px]" : "text-[16px]"}`}
                      style={{ color: k.num, fontWeight: 600 }}
                      title={value[k.key]}
                    >
                      {loading && !data ? "—" : value[k.key]}
                    </span>
                  </span>
                </span>
                <span className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-center gap-1 truncate text-[7px] font-semibold text-[#2d4a38] transition group-hover:text-[#15633a]">
                  {k.footer}
                  {k.filter && <ArrowRight className="h-2.5 w-2.5 shrink-0" />}
                </span>
              </button>
            );
          })}
        </div>

        {message && (
          <p
            role="status"
            className={`mb-[12px] rounded-[6px] border px-[10px] py-[7px] text-[8.5px] font-semibold ${message.tone === "ok" ? "border-[#a5d6a7] bg-[#e8f5e9] text-[#23714a]" : "border-[#ef9a9a] bg-[#ffebee] text-[#c62828]"}`}
          >
            {message.text}
          </p>
        )}

        {/* ── Add (or edit) an account ── */}
        <div className="mb-[12px] overflow-hidden rounded-[7px] border border-[#e2e8e4] bg-white" style={{ boxShadow: RING_SHADOW }}>
          <div className="flex flex-wrap items-center justify-between gap-[8px] border-b border-[#f0f0ec] px-[16px] py-[10px]">
            <p className="flex items-center gap-[6px] text-[10px] font-bold text-[#15633a]">
              {editing ? <Pencil className="h-[12px] w-[12px]" /> : <Plus className="h-[12px] w-[12px]" />}
              {editing ? `Edit ${editing.name}` : "Add a Cartesia account"}
            </p>
            <p className="text-[8px] font-medium text-[#6c7587]">Both keys from the same Cartesia account: play.cartesia.ai → API Keys</p>
          </div>
          <div className="grid gap-[10px] px-[16px] py-[12px] md:grid-cols-2 xl:grid-cols-[1fr_1.3fr_1.3fr_0.8fr_auto] xl:items-end">
            <div>
              <label htmlFor="ck-name" className={label}>
                Account name
              </label>
              <input id="ck-name" value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder={editing ? editing.name : "e.g. Account 2 (its email)"} className={input} />
            </div>
            <div>
              <label htmlFor="ck-api" className={label}>
                API key {editing ? "" : <span className="text-[#c62828]">*</span>}
              </label>
              <input
                id="ck-api"
                type="password"
                autoComplete="off"
                value={form.apiKey}
                onChange={(e) => set({ apiKey: e.target.value })}
                placeholder={editing ? `empty: keeps ${last4(editing.apiKey)}` : "sk_car_… (speaks)"}
                className={`${input} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="ck-admin" className={label}>
                Admin key <span className="font-medium text-[#6c7587]">(reads its credits)</span>
              </label>
              <input
                id="ck-admin"
                type="password"
                autoComplete="off"
                value={form.adminKey}
                onChange={(e) => set({ adminKey: e.target.value, removeAdminKey: false })}
                placeholder={editing?.adminKey ? `empty: keeps ${last4(editing.adminKey)}` : "sk_car_admin_…"}
                className={`${input} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="ck-plan" className={label}>
                Credits in its plan
              </label>
              <input id="ck-plan" type="number" min={1000} step={1000} value={form.planCredits} onChange={(e) => set({ planCredits: e.target.value })} className={input} />
            </div>
            <div className="flex items-center gap-[6px]">
              <button
                type="button"
                onClick={() => void save()}
                disabled={saving}
                className="flex h-[30px] items-center gap-[5px] whitespace-nowrap rounded-[6px] bg-[#2f8a4c] px-[14px] text-[8.5px] font-semibold text-white shadow-[0_5px_12px_rgba(47,138,76,0.3)] transition hover:bg-[#15633a] disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : editing ? <Check className="h-[12px] w-[12px]" /> : <Plus className="h-[12px] w-[12px]" />}
                {saving ? "Checking…" : editing ? "Save" : "Add to the line"}
              </button>
              {editing && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  disabled={saving}
                  className="flex h-[30px] items-center gap-[4px] rounded-[5px] border border-[#e5e6e2] bg-white px-[10px] text-[9px] font-semibold text-[#6c7587] transition hover:border-[#15633a]"
                >
                  <X className="h-[11px] w-[11px]" /> Cancel
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[4px] border-t border-[#f0f0ec] bg-[#fafafa] px-[16px] py-[7px] text-[7.5px] font-medium text-[#6c7587]">
            <span>Free 20,000 · Pro 1,00,000 · Startup 12,50,000 credits a month</span>
            <span>Checked with Cartesia before it is saved · saved encrypted, never shown in full</span>
            {editing?.adminKey && (
              <label className="flex cursor-pointer items-center gap-[5px] font-semibold text-[#9a3412]">
                <input type="checkbox" checked={form.removeAdminKey} onChange={(e) => set({ removeAdminKey: e.target.checked, adminKey: "" })} className="accent-[#2f8a4c]" /> Remove its Admin
                key
              </label>
            )}
          </div>
        </div>

        {/* ── Table ── */}
        <div className="flex min-w-0 flex-col overflow-hidden rounded-[7px] border border-[#e2e8e4] bg-white" style={{ boxShadow: RING_SHADOW }}>
          {/* Search + filters */}
          <div className="flex flex-wrap items-center gap-[8px] border-b border-[#f0f0ec] px-[16px] py-[10px]">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-[9px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 text-[#9aa0aa]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search accounts by name or a key's last letters..." className={`${input} pl-[26px]`} />
            </div>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as Filter)}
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
              onClick={() => {
                setSearch("");
                setFilter("all");
              }}
              disabled={!search && filter === "all"}
              className="h-[30px] rounded-[5px] border border-[#e5e6e2] bg-white px-[12px] text-[9.5px] font-semibold text-[#15633a] transition hover:border-[#15633a] disabled:opacity-40"
            >
              Clear
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1060px] border-collapse text-left">
              <thead>
                <tr className="h-[32px] border-b border-[#e2e8e4] bg-[#15633a]">
                  {COLUMNS.map((h, i) => (
                    <th
                      key={h}
                      className={`whitespace-nowrap px-[12px] py-[6px] text-[7.5px] font-bold uppercase tracking-wide text-white ${(i >= 4 && i <= 6) || i === COLUMNS.length - 1 ? "text-right" : ""}`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f0ec]">
                {loading && !data ? (
                  <tr>
                    <td colSpan={COLUMNS.length} className="py-12 text-center text-[10px] text-[#6c7587]">
                      Loading accounts…
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={COLUMNS.length} className="py-12 text-center text-[10px] text-[#6c7587]">
                      {accounts.length ? (
                        "No accounts match these filters."
                      ) : (
                        <>
                          No account yet — add one above. Until then the Cartesia key in{" "}
                          <Link href="/chatbot/keys" className="font-semibold text-[#166b40] underline">
                            Service Keys &amp; Credits
                          </Link>{" "}
                          speaks.
                        </>
                      )}
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => {
                    const st = STATUS[row.status];
                    const share = row.total ? Math.min(100, (row.left / row.total) * 100) : 0;
                    const place = accounts.indexOf(row) + 1;
                    return (
                      <tr key={row.id} className={`transition ${editing?.id === row.id ? "bg-[#fff8f2]" : row.status === "in_use" ? "bg-[#f6fbf7]" : "hover:bg-slate-50/80"}`}>
                        <td className="px-[12px] py-[8px] text-[8px] font-semibold text-[#6c7587]">{place}</td>
                        <td className="px-[12px] py-[8px]">
                          <span className="flex min-w-[170px] items-center gap-[9px]">
                            <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-[#15633a] text-[7.5px] font-bold text-white">#{place}</span>
                            <span className="min-w-0 leading-tight">
                              <span className="block max-w-[190px] truncate text-[8px] font-bold text-[#15633a]" title={row.name}>
                                {row.name}
                              </span>
                              <span className="block truncate text-[7px] text-[#6c7587]">added {day(row.addedAt)}</span>
                            </span>
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-[12px] py-[8px]">
                          <span className="inline-flex items-center rounded-[4px] border border-[#cfe9d6] bg-[#ebf6ee] px-[6px] py-[1px] font-mono text-[7.5px] font-semibold text-[#15633a]">
                            {row.apiKey === "unreadable" ? "unreadable — edit it" : last4(row.apiKey)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-[12px] py-[8px]">
                          {row.adminKey ? (
                            <span className="inline-flex items-center rounded-[4px] border border-[#ddd6fe] bg-[#f5f3ff] px-[6px] py-[1px] font-mono text-[7.5px] font-semibold text-[#5b21b6]">
                              {last4(row.adminKey)}
                            </span>
                          ) : (
                            <span className="text-[7.5px] text-[#94a3b8]">— credits counted by this app</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-[12px] py-[8px] text-right text-[8px] font-bold tabular-nums text-[#15633a]">{n(row.total)}</td>
                        <td className="whitespace-nowrap px-[12px] py-[8px] text-right text-[8px] font-bold tabular-nums text-[#15633a]">{n(row.used)}</td>
                        <td className="whitespace-nowrap px-[12px] py-[8px] text-right">
                          <span className={`block text-[8px] font-bold tabular-nums ${row.left <= 0 ? "text-[#be123c]" : "text-[#15803d]"}`}>{n(row.left)}</span>
                          <span className="ml-auto mt-[3px] block h-[4px] w-[70px] rounded-full bg-[#f1f5f9]">
                            <span
                              className={`block h-full rounded-full ${row.left <= 0 ? "bg-[#e53935]" : share < 20 ? "bg-[#f59e0b]" : "bg-[#22a447]"}`}
                              style={{ width: `${share}%` }}
                            />
                          </span>
                          <span className="block text-[6.5px] text-[#6c7587]">{row.creditsFrom === "cartesia" ? "Cartesia's balance" : "counted by this app"}</span>
                        </td>
                        <td className="max-w-[200px] px-[12px] py-[8px]">
                          <span className={`inline-flex h-[20px] items-center gap-[4px] whitespace-nowrap rounded-[4px] border px-[7px] text-[7px] font-bold shadow-xs ${st.tint}`}>
                            {row.status === "refused" ? <Ban className="h-[10px] w-[10px]" /> : <span className={`h-[6px] w-[6px] rounded-full ${st.dot}`} />}
                            {st.text}
                          </span>
                          {(row.status === "used_up" || row.status === "refused") && (
                            <span className="mt-[2px] block truncate text-[7px] text-[#9a3412]" title={row.why}>
                              {row.usedUpAt ? `${day(row.usedUpAt)} · ` : ""}
                              {row.why}
                            </span>
                          )}
                        </td>
                        <td className="px-[12px] py-[8px]">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              title="Edit"
                              aria-label={`Edit ${row.name}`}
                              onClick={() => startEdit(row)}
                              disabled={Boolean(busy)}
                              className={`${iconBtn} border-[#15633a]/25 bg-[#15633a]/10 text-[#15633a] shadow-[0_2px_6px_rgba(21,99,58,0.12)] hover:bg-[#15633a]/20`}
                            >
                              <Pencil className="h-[12px] w-[12px]" />
                            </button>
                            <button
                              type="button"
                              title="Delete"
                              aria-label={`Delete ${row.name}`}
                              onClick={() => void remove(row)}
                              disabled={Boolean(busy)}
                              className={`${iconBtn} border-red-400/30 bg-red-500/10 text-red-600 shadow-[0_2px_6px_rgba(220,38,38,0.12)] hover:bg-red-500/20`}
                            >
                              {busy === row.id ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Trash2 className="h-[12px] w-[12px]" />}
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
              Total Accounts: {accounts.length}
              {rows.length !== accounts.length && ` (Showing ${rows.length} of ${accounts.length})`}
            </span>
            <span className="font-medium text-[#6c7587]">
              Organic Mitra speaks with Cartesia only while it is switched on in{" "}
              <Link href="/chatbot/voice" className="font-semibold text-[#166b40] underline">
                Voice Studio
              </Link>
            </span>
          </div>
        </div>

        {/* How the line works */}
        <ul className="mt-[10px] list-disc space-y-[3px] pl-[14px] text-[7.5px] font-medium text-[#68758d]">
          <li>The first account with credits speaks. When Cartesia says its credits are used up, the next one says that same line and speaks from then on.</li>
          <li>With an Admin key its credits come from Cartesia and are checked every 3 minutes, so the next one takes over before a line fails; without one, this app counts them.</li>
          <li>Credits back (a recharge, a new month)? It is in the line again by itself. Every account used up: Sarvam speaks.</li>
        </ul>
      </div>
    </div>
  );
}
