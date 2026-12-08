"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Eye, Hash, Plus, RefreshCw, Router, Star, Trash2 } from "lucide-react";
import { BADGE, PageHeader, PanelHeader, actionBtn, badge, iconBtn, mutedText, outlineBtn, panel, primaryBtn, ringShadow, rowText, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import { Notice, confirmAction, dateOnly, errorText, phone, toast } from "@/components/calling/callingUi";
import { TelephonyFormModal } from "@/components/calling/TelephonyForms";
import { callingApi, type TelephonyList } from "@/lib/callingApi";

/*
 * Telephony — the accounts calls go through (Plivo now; Twilio, Exotel, Vonage, Telnyx and Asterisk ARI can be saved
 * for later). Each configuration has its credentials, webhook URLs and phone numbers (its own page).
 */

export default function TelephonyPage() {
  const router = useRouter();
  const [data, setData] = useState<TelephonyList | null>(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState(-1);
  const [adding, setAdding] = useState(false);
  const loading = loadedKey !== reloadKey;

  useEffect(() => {
    let cancelled = false;
    callingApi.telephony
      .list()
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load the configurations.")))
      .finally(() => !cancelled && setLoadedKey(reloadKey));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const refresh = () => setReloadKey((k) => k + 1);

  const setDefault = async (id: string) => {
    try {
      await callingApi.telephony.setDefault(id);
      toast("success", "Default configuration set");
      refresh();
    } catch (e) {
      toast("error", errorText(e, "Couldn't set the default"));
    }
  };

  const remove = async (id: string, name: string) => {
    const ok = await confirmAction({ title: `Delete ${name}?`, text: "Its saved credentials and phone numbers are removed from this admin (not from the provider).", confirm: "Delete", danger: true });
    if (!ok) return;
    try {
      await callingApi.telephony.remove(id);
      toast("success", "Configuration deleted");
      refresh();
    } catch (e) {
      toast("error", errorText(e, "Couldn't delete it"));
    }
  };

  const configs = data?.configs || [];

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={Router} title="Telephony" sub="Your configurations — the phone accounts calls go through">
        <button type="button" onClick={refresh} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
        </button>
        <Link href="/calling/numbers" className={outlineBtn}>
          <Hash className="h-[12px] w-[12px]" /> Manage Phone Numbers
        </Link>
        <button type="button" onClick={() => setAdding(true)} className={primaryBtn}>
          <Plus className="h-[12px] w-[12px]" /> Add configuration
        </button>
      </PageHeader>

      {error && (
        <div className="mb-[10px]">
          <Notice tone="red">{error}</Notice>
        </div>
      )}

      {data?.server && configs.length === 0 && (
        <div className="mb-[10px]">
          <Notice tone="navy">
            Calls now use the server&apos;s Plivo account (Auth ID {data.server.authId}
            {data.server.number ? `, number ${phone(data.server.number)}` : ""}). Add it here as a configuration to manage its numbers, choose the agent on each number and set up
            incoming calls.
          </Notice>
        </div>
      )}

      <section className={`${panel} mb-[16px]`} style={ringShadow}>
        <PanelHeader icon={Router} title="Your configurations" sub={`${configs.length} saved`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead>
              <tr className={theadRow}>
                <th className={th}>Name</th>
                <th className={th}>Provider</th>
                <th className={th}>Phone numbers</th>
                <th className={th}>Status</th>
                <th className={th}>Added</th>
                <th className={`${th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className={tbody}>
              {configs.length === 0 && (
                <tr>
                  <td colSpan={6} className={`px-[12px] py-[22px] text-center ${mutedText}`}>
                    {loading ? (
                      "Loading…"
                    ) : (
                      <>
                        No configurations yet.{" "}
                        <button type="button" onClick={() => setAdding(true)} className="font-bold text-[#15633a] hover:underline">
                          Add configuration
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              )}
              {configs.map((c) => (
                <tr key={c._id} className={`${tr} cursor-pointer`} onClick={() => router.push(`/calling/telephony/${c._id}`)}>
                  <td className="px-[12px] py-[8px]">
                    <p className={rowText}>{c.name}</p>
                    {c.isDefault && (
                      <span className={`${badge} ${BADGE.orange} mt-[2px]`}>
                        <Star className="h-[10px] w-[10px]" /> Default
                      </span>
                    )}
                  </td>
                  <td className="px-[12px] py-[8px]">
                    <div className="flex flex-wrap items-center gap-[4px]">
                      <span className={rowText}>{c.providerLabel}</span>
                      {!c.ready && <span className={`${badge} ${BADGE.amber}`}>Coming soon</span>}
                    </div>
                  </td>
                  <td className="px-[12px] py-[8px]">
                    <p className={rowText}>{c.numbers.length}</p>
                    <p className={`max-w-[220px] truncate ${mutedText}`}>{c.numbers.map((n) => phone(n.number)).join(", ") || "—"}</p>
                  </td>
                  <td className="px-[12px] py-[8px]">
                    <span className={`${badge} ${c.active ? BADGE.green : BADGE.grey}`}>{c.active ? "Active" : "Off"}</span>
                  </td>
                  <td className={`whitespace-nowrap px-[12px] py-[8px] ${rowText}`}>{dateOnly(c.createdAt)}</td>
                  <td className="px-[12px] py-[8px]" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-[6px]">
                      <Link href={`/calling/telephony/${c._id}`} className={actionBtn("blue")}>
                        <Eye className="h-[12px] w-[12px]" /> View
                      </Link>
                      {!c.isDefault && (
                        <button type="button" onClick={() => setDefault(c._id)} className={actionBtn("green")}>
                          <Star className="h-[12px] w-[12px]" /> Make default
                        </button>
                      )}
                      <button type="button" onClick={() => remove(c._id, c.name)} className={actionBtn("red")} aria-label="Delete">
                        <Trash2 className="h-[12px] w-[12px]" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className={`mb-[16px] ${mutedText}`}>
        Plivo works end to end (incoming and outgoing calls, recordings). Twilio, Exotel, Vonage, Telnyx and Asterisk ARI can be saved now and are switched on once they are connected in the
        backend.
      </p>

      <TelephonyFormModal open={adding} onClose={() => setAdding(false)} onSaved={(c) => router.push(`/calling/telephony/${c._id}`)} />
    </div>
  );
}
