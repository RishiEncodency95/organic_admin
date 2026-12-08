"use client";

import { useCallback, useEffect, useState, type ComponentType } from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import { AudioLines, Bot, KeyRound, Loader2, Mic, PhoneCall, RefreshCw, Sparkles, Volume2 } from "lucide-react";
import { chatbotApi, serviceKeysApi, type ChatbotVoice, type ServiceKeysView, type ServiceView } from "@/lib/chatbotApi";
import { Toggle } from "@/components/calling/callingUi";

/*
 * AI Chatbot → Service Keys & Credits: Deepgram, Sarvam, ElevenLabs, Cartesia, Plivo and OpenAI in one place — the key each one
 * uses and what is left of its credits; a new Deepgram / Sarvam / ElevenLabs key pasted here is checked with the
 * provider and used at once (no .env edit, no redeploy). Plivo's keys: AI Calling → Telephony.
 */

const ICONS: Record<string, { icon: ComponentType<{ className?: string }>; tint: string }> = {
  deepgram: { icon: Mic, tint: "bg-[#eff6ff] text-[#2563eb]" },
  sarvam: { icon: AudioLines, tint: "bg-[#fdf2f8] text-[#db2777]" },
  elevenlabs: { icon: Volume2, tint: "bg-[#fff7ed] text-[#ea580c]" },
  cartesia: { icon: Sparkles, tint: "bg-[#ecfdf5] text-[#047857]" },
  plivo: { icon: PhoneCall, tint: "bg-[#f0fdf4] text-[#16a34a]" },
  openai: { icon: Bot, tint: "bg-[#f1f5f9] text-[#0f172a]" },
};
const STATE: Record<string, string> = {
  ok: "border-[#86efac] bg-[#f0fdf4] text-[#15803d]",
  low: "border-[#fcd34d] bg-[#fffbeb] text-[#b45309]",
  empty: "border-[#fca5a5] bg-[#fef2f2] text-[#b91c1c]",
  unknown: "border-[#e2e8f0] bg-[#f8fafc] text-[#475569]",
  error: "border-[#fca5a5] bg-[#fef2f2] text-[#b91c1c]",
};
// Where each provider shows its balance (for those whose API doesn't give it)
const BALANCE_PAGE: Record<string, string> = {
  deepgram: "https://console.deepgram.com/",
  sarvam: "https://indus.sarvam.ai/",
  elevenlabs: "https://elevenlabs.io/app/subscription",
  cartesia: "https://play.cartesia.ai/usage",
  plivo: "https://console.plivo.com/",
  openai: "https://platform.openai.com/settings/organization/billing/overview",
};
const hasAmount = (short?: string) => Boolean(short && /\d/.test(short));

const toast = (title: string, icon: "success" | "error" = "success") => Swal.fire({ toast: true, position: "bottom", icon, title, showConfirmButton: false, timer: 2600 });

/* Cartesia's Admin key (27 Nov 2026): its credits can be read only with an Admin key (sk_car_admin_…), so it is asked for
   apart, said to be used for nothing else, and saved and removed by its own id */
function AdminKeyBox({ extra, name, onSaved }: { extra: NonNullable<ServiceView["extraKey"]>; name: string; onSaved: () => void }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await serviceKeysApi.save(extra.id, key);
      toast(`${name} admin key saved — its credits show here now`);
      setKey("");
      onSaved();
    } catch (e) {
      toast((e as Error).message || "Couldn't save the key", "error");
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await serviceKeysApi.remove(extra.id);
      toast(`${name} admin key removed`);
      onSaved();
    } catch (e) {
      toast((e as Error).message || "Couldn't remove it", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-[10px] rounded-[8px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-[10px] py-[8px]">
      <p className="text-[9px] font-bold text-[#15633a]">
        Credits: {name}&apos;s Admin key{" "}
        {extra.masked ? <span className="font-mono font-semibold text-[#0f172a]">••••{extra.masked.slice(-4)}</span> : <span className="font-semibold text-[#b45309]">not added</span>}
      </p>
      <p className="mt-[2px] text-[8px] leading-[1.45] text-[#64748b]">
        For {name}&apos;s own balance, the credits left on its Subscription page (without it, this app&apos;s count): make an Admin key (sk_car_admin_…)
        at play.cartesia.ai → API Keys → Admin and paste it here, not in the key box above. It is used here only to read the credits — never
        to speak — and saved encrypted.
      </p>
      <div className="mt-[6px] flex gap-[6px]">
        <input
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value.trim())}
          placeholder="Paste the Admin key"
          className="h-[30px] min-w-0 flex-1 rounded-[7px] border border-[#e2e8f0] bg-white px-[10px] text-[10px] outline-none focus:border-[#15633a]"
        />
        <button
          type="button"
          disabled={!key || busy}
          onClick={save}
          className="inline-flex h-[30px] items-center gap-[5px] rounded-[7px] bg-[#15633a] px-[10px] text-[9px] font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
        >
          {busy && <Loader2 className="h-[11px] w-[11px] animate-spin" />} Save
        </button>
        {extra.source === "admin" && (
          <button type="button" disabled={busy} onClick={remove} className="h-[30px] rounded-[7px] border border-[#fca5a5] px-[10px] text-[9px] font-semibold text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50">
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

/* ElevenLabs and Cartesia (27 Nov 2026): a switch for which of them speaks — on, Organic Mitra speaks with it and the other
   stops; off, Sarvam speaks. Which voice of it: Voice Studio. */
type VoiceSwitch = { speaking: boolean; voiceName: string; onChange: (on: boolean) => Promise<void> };

function ServiceCard({ s, onSaved, voice }: { s: ServiceView; onSaved: () => void; voice?: VoiceSwitch }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [switching, setSwitching] = useState(false);
  const { icon: Icon, tint } = ICONS[s.id] || ICONS.openai;
  const share = s.credits.limit ? Math.max(0, Math.min(1, (s.credits.left ?? 0) / s.credits.limit)) : null;

  const save = async () => {
    setBusy(true);
    try {
      await serviceKeysApi.save(s.id, key);
      toast(`${s.name} key saved — in use now`);
      setKey("");
      onSaved();
    } catch (e) {
      toast((e as Error).message || "Couldn't save the key", "error");
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    const ok = await Swal.fire({
      title: `Use the server's ${s.name} key?`,
      text: "The key saved here is removed; the one in the backend .env is used again.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Use the .env key",
      confirmButtonColor: "#c62828",
    });
    if (!ok.isConfirmed) return;
    setBusy(true);
    try {
      await serviceKeysApi.remove(s.id);
      toast(`${s.name}: the .env key is used again`);
      onSaved();
    } catch (e) {
      toast((e as Error).message || "Couldn't change it", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col rounded-[12px] border border-[#e2e8f0] bg-white p-[14px]" style={{ boxShadow: "rgba(0, 0, 0, 0.02) 0px 1px 3px 0px, rgba(27, 31, 35, 0.08) 0px 0px 0px 1px" }}>
      <div className="flex items-start gap-[9px]">
        <span className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px] ${tint}`}>
          <Icon className="h-[17px] w-[17px]" />
        </span>
        <div className="min-w-0">
          <p className="text-[12px] font-bold text-[#15633a]">{s.name}</p>
          <p className="text-[9px] leading-[1.45] text-[#64748b]">{s.use}</p>
        </div>
      </div>

      {/* The key in use */}
      <div className="mt-[10px] flex flex-wrap items-center gap-[6px] text-[9px]">
        <span className="font-semibold text-[#475569]">Key in use:</span>
        {s.key.source === "telephony" ? (
          <span className="text-[#475569]">set in AI Calling → Telephony</span>
        ) : s.key.masked ? (
          <span className="font-mono text-[#0f172a]">••••{s.key.masked.slice(-4)}</span>
        ) : (
          <span className="text-[#b91c1c]">none</span>
        )}
        {s.key.source === "admin" && <span className="rounded-full bg-[#ede9fe] px-[7px] py-[1px] text-[8px] font-bold text-[#6d28d9]">saved here</span>}
        {s.key.source === "env" && <span className="rounded-full bg-[#f1f5f9] px-[7px] py-[1px] text-[8px] font-bold text-[#475569]">from the .env</span>}
        {/* (Cartesia: the account speaking from the Cartesia Keys list; the key saved here speaks when none there has credits) */}
        {s.key.source === "list" && (
          <Link href="/chatbot/cartesia-keys" className="rounded-full bg-[#e8f5e9] px-[7px] py-[1px] text-[8px] font-bold text-[#23714a] hover:underline">
            from Cartesia Keys{s.key.account ? ` · ${s.key.account}` : ""}
          </Link>
        )}
      </div>

      {/* Its credits */}
      <div className={`mt-[8px] rounded-[8px] border px-[10px] py-[7px] text-[9.5px] font-semibold ${STATE[s.credits.state] || STATE.unknown}`}>
        {s.credits.text}
        {share !== null && (
          <div className="mt-[5px] h-[6px] w-full overflow-hidden rounded-full bg-white/70">
            <div
              className={`h-full rounded-full ${share < 0.2 ? "bg-[#ef4444]" : share < 0.5 ? "bg-[#f59e0b]" : "bg-[#22c55e]"}`}
              style={{ width: `${Math.round(share * 100)}%` }}
            />
          </div>
        )}
        {s.credits.resetAt && (
          <p className="mt-[3px] text-[8px] font-medium opacity-80">
            resets {new Date(s.credits.resetAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
          </p>
        )}
      </div>

      {voice && (
        <div className={`mt-[8px] rounded-[8px] border px-[10px] py-[7px] ${voice.speaking ? "border-[#86efac] bg-[#f0fdf4]" : "border-[#e2e8f0] bg-[#f8fafc]"}`}>
          <Toggle
            checked={voice.speaking}
            disabled={switching || !s.key.masked}
            onChange={async (on) => {
              setSwitching(true);
              try {
                await voice.onChange(on);
              } finally {
                setSwitching(false);
              }
            }}
            label={voice.speaking ? `Organic Mitra speaks with ${s.name} now` : `Use ${s.name} for Organic Mitra's voice`}
            sub={
              !s.key.masked
                ? "Add a key first"
                : voice.speaking
                  ? `${voice.voiceName ? `Voice: ${voice.voiceName} · ` : ""}turn off to go back to Sarvam`
                  : "Turning it on stops the other voice service"
            }
          />
          {voice.speaking && (
            <Link href="/chatbot/voice" className="mt-[4px] inline-block text-[8.5px] font-semibold text-[#2563eb] hover:underline">
              Change the voice in Voice Studio →
            </Link>
          )}
        </div>
      )}

      <a href={BALANCE_PAGE[s.id]} target="_blank" rel="noreferrer" className="mt-[6px] text-[8.5px] font-semibold text-[#2563eb] hover:underline">
        Open {s.name}&apos;s dashboard (balance, recharge) ↗
      </a>

      {/* A new key */}
      {s.editable ? (
        <div className="mt-auto pt-[10px]">
          <div className="flex gap-[6px]">
            <input
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => setKey(e.target.value.trim())}
              placeholder={`Paste a new ${s.name} API key`}
              className="h-[32px] min-w-0 flex-1 rounded-[7px] border border-[#e2e8f0] px-[10px] text-[10px] outline-none focus:border-[#15633a]"
            />
            <button
              type="button"
              disabled={!key || busy}
              onClick={save}
              className="inline-flex h-[32px] items-center gap-[5px] rounded-[7px] bg-[#15633a] px-[12px] text-[9.5px] font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {busy && <Loader2 className="h-[11px] w-[11px] animate-spin" />} Save key
            </button>
          </div>
          {s.key.source === "admin" && (
            <button type="button" disabled={busy} onClick={remove} className="mt-[6px] h-[28px] rounded-[7px] bg-[#c62828] px-[10px] text-[9px] font-semibold text-white hover:bg-[#a51f1f] disabled:opacity-50">
              Remove (use the .env key)
            </button>
          )}
          <p className="mt-[5px] text-[8px] text-[#94a3b8]">Checked with {s.name} before it is saved · saved encrypted, never shown in full.</p>
          {s.extraKey && <AdminKeyBox extra={s.extraKey} name={s.name} onSaved={onSaved} />}
        </div>
      ) : s.id === "plivo" ? (
        <Link href="/calling/telephony" className="mt-auto pt-[10px] text-[9.5px] font-bold text-[#15633a] hover:underline">
          Change Plivo&apos;s keys in Telephony →
        </Link>
      ) : (
        <p className="mt-auto pt-[10px] text-[8.5px] text-[#94a3b8]">OpenAI&apos;s key stays in the backend .env (it runs every reply).</p>
      )}
    </div>
  );
}

export default function ServiceKeysPage() {
  const [data, setData] = useState<ServiceKeysView | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  // Which service speaks now, and the voice of each (Chatbot Settings)
  const [voice, setVoice] = useState<ChatbotVoice | null>(null);
  useEffect(() => {
    chatbotApi
      .settings()
      .then((s) => setVoice(s.voice))
      .catch(() => undefined);
  }, []);
  const switchFor = (id: string): VoiceSwitch | undefined =>
    (id === "elevenlabs" || id === "cartesia") && voice
      ? {
          speaking: voice.provider === id,
          voiceName: id === "cartesia" ? voice.cartesiaVoiceName || "" : voice.elevenVoiceName || "",
          onChange: async (on) => {
            try {
              const r = await chatbotApi.setVoiceProvider(on ? (id as ChatbotVoice["provider"]) : "sarvam");
              setVoice(r.voice);
              toast(
                on
                  ? `Organic Mitra speaks with ${
                      id === "cartesia" ? `Cartesia${r.voice.cartesiaVoiceName ? ` (${r.voice.cartesiaVoiceName})` : ""}` : "ElevenLabs"
                    } now`
                  : "Organic Mitra speaks with Sarvam now"
              );
            } catch (e) {
              toast((e as Error).message || "Couldn't change the voice", "error");
            }
          },
        }
      : undefined;

  // (the state only in the answer's callbacks: never set right inside the effect)
  const fetchAll = useCallback((fresh: boolean) => {
    serviceKeysApi
      .get(fresh)
      .then((r) => {
        setData(r);
        setError("");
      })
      .catch((e: Error) => setError(e.message || "Couldn't load the services."))
      .finally(() => setLoading(false));
  }, []);
  const load = (fresh = false) => {
    setLoading(true);
    fetchAll(fresh);
  };
  useEffect(() => {
    fetchAll(false);
  }, [fetchAll]);

  return (
    <div className="min-h-full w-full bg-white px-[18px] pb-[16px] pt-[14px] text-[#0f172a]">
      <div className="mb-[14px] flex flex-wrap items-start justify-between gap-[10px] border-b-[2px] border-[#22804b] pb-[10px]">
        <div>
          <h1 className="flex items-center gap-[8px] text-[19px] font-bold leading-[1.15] tracking-[-0.018em] text-[#15633a]">
            <KeyRound className="h-[18px] w-[18px] text-[#2f8a4c]" /> Service Keys &amp; Credits
          </h1>
          <p className="mt-0.5 max-w-[760px] text-[9px] font-medium text-[#6c7587]">
            The key each of Organic Mitra&apos;s services uses and what is left of its credits. Credits run out? Paste the new key here — it is checked and used at once, with
            no .env edit or redeploy.
          </p>
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={loading}
          className="inline-flex h-[30px] items-center gap-[5px] rounded-[7px] border border-[#e2e8f0] bg-white px-[12px] text-[9.5px] font-semibold text-[#15633a] disabled:opacity-50"
        >
          <RefreshCw className={`h-[12px] w-[12px] ${loading ? "animate-spin" : ""}`} /> Check again
        </button>
      </div>

      {data && (
        <div className="mb-[12px] grid gap-[8px] lg:grid-cols-2">
          {/* Spent this month (the app's own record), with the total */}
          {data.spend && (
            <div className="rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-[10px]">
              <p className="mb-[6px] text-[9px] font-bold uppercase tracking-wide text-[#475569]">Spent this month (recorded by the app)</p>
              <div className="flex flex-wrap gap-[6px] text-[9.5px]">
                <span className="rounded-full bg-white px-[10px] py-[3px] font-bold text-[#0f172a] ring-1 ring-[#e2e8f0]">OpenAI ₹ {data.spend.openai.toFixed(2)}</span>
                <span className="rounded-full bg-white px-[10px] py-[3px] font-bold text-[#1d4ed8] ring-1 ring-[#e2e8f0]">Listening (Deepgram + Sarvam) ₹ {data.spend.listening.toFixed(2)}</span>
                <span className="rounded-full bg-white px-[10px] py-[3px] font-bold text-[#c2410c] ring-1 ring-[#e2e8f0]">Her voice ₹ {data.spend.voice.toFixed(2)}</span>
                <span className="rounded-full bg-[#15633a] px-[10px] py-[3px] font-bold text-white">Total ₹ {data.spend.total.toFixed(2)}</span>
              </div>
            </div>
          )}
          {/* What is left with each provider (as each one tells it) */}
          <div className="rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-[10px]">
            <p className="mb-[6px] text-[9px] font-bold uppercase tracking-wide text-[#475569]">Credits left (from each provider)</p>
            <div className="flex flex-wrap gap-[6px] text-[9.5px]">
              {data.services.map((s) => (
                <span key={s.id} className={`inline-flex items-center gap-[4px] rounded-full border px-[10px] py-[3px] font-bold ${STATE[s.credits.state] || STATE.unknown}`}>
                  {s.name}
                  {s.key.masked && <span className="font-mono font-semibold opacity-70">(…{s.key.masked.slice(-4)})</span>}:{" "}
                  {hasAmount(s.credits.short) ? (
                    s.credits.short
                  ) : (
                    <>
                      {s.credits.short && s.credits.short !== "balance on platform.openai.com" ? `${s.credits.short} · ` : ""}
                      <a href={BALANCE_PAGE[s.id]} target="_blank" rel="noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-[#15633a]">
                        see balance ↗
                      </a>
                    </>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {error ? (
        <p className="rounded-[10px] border border-[#fecaca] bg-[#fef2f2] p-[12px] text-[10px] font-semibold text-[#b91c1c]">{error}</p>
      ) : !data ? (
        <p className="flex items-center gap-2 p-[12px] text-[10px] text-[#64748b]">
          <Loader2 className="h-[13px] w-[13px] animate-spin" /> Checking each service…
        </p>
      ) : (
        <div className="grid gap-[12px] md:grid-cols-2 xl:grid-cols-3">
          {data.services.map((s) => (
            <ServiceCard key={s.id} s={s} onSaved={() => load(true)} voice={switchFor(s.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
