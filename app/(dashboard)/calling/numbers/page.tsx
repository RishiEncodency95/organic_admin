"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Hash, Plus, RefreshCw, Router } from "lucide-react";
import { PageHeader, iconBtn, mutedText, outlineBtn, panel, primaryBtn, ringShadow } from "@/components/chatbot/chatbotTheme";
import { Notice, errorText, phone } from "@/components/calling/callingUi";
import { NumberFormModal, NumbersTable, type NumberRow } from "@/components/calling/TelephonyForms";
import { callingApi, type TelephonyList, type VoiceAgentView } from "@/lib/callingApi";

/*
 * Phone Numbers — every number of every telephony configuration: who answers its incoming calls, which one outgoing
 * calls show, whether incoming calls are set up.
 */

export default function PhoneNumbersPage() {
  const [data, setData] = useState<TelephonyList | null>(null);
  const [agents, setAgents] = useState<VoiceAgentView[]>([]);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState(-1);
  const [numberForm, setNumberForm] = useState<{ open: boolean; number: NumberRow | null }>({ open: false, number: null });
  const loading = loadedKey !== reloadKey;

  useEffect(() => {
    let cancelled = false;
    Promise.all([callingApi.telephony.list(), callingApi.agents.list()])
      .then(([d, a]) => {
        if (cancelled) return;
        setData(d);
        setAgents(a.agents);
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load the numbers.")))
      .finally(() => !cancelled && setLoadedKey(reloadKey));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const refresh = () => setReloadKey((k) => k + 1);
  const configs = data?.configs || [];
  const rows: NumberRow[] = configs.flatMap((c) => c.numbers.map((n) => ({ ...n, configId: c._id, configName: c.name, providerLabel: c.providerLabel, provider: c.provider })));

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={Hash} title="Phone Numbers" sub={`Numbers that take and make calls — ${rows.length} number${rows.length === 1 ? "" : "s"}`}>
        <button type="button" onClick={refresh} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
        </button>
        <Link href="/calling/telephony" className={outlineBtn}>
          <Router className="h-[12px] w-[12px]" /> Configurations
        </Link>
        <button type="button" onClick={() => setNumberForm({ open: true, number: null })} disabled={!configs.length} className={primaryBtn}>
          <Plus className="h-[12px] w-[12px]" /> Add number
        </button>
      </PageHeader>

      {error && (
        <div className="mb-[10px]">
          <Notice tone="red">{error}</Notice>
        </div>
      )}
      {!loading && !configs.length && (
        <div className="mb-[10px]">
          <Notice tone="navy">
            Add a telephony configuration first (
            <Link href="/calling/telephony" className="underline">
              Telephony
            </Link>
            ), then its numbers.
            {data?.server?.number ? ` Until then calls use the server's number ${phone(data.server.number)}.` : ""}
          </Notice>
        </div>
      )}

      <section className={`${panel} mb-[12px]`} style={ringShadow}>
        <NumbersTable numbers={rows} agents={agents} showConfig onChanged={refresh} onEdit={(n) => setNumberForm({ open: true, number: n })} />
      </section>
      <p className={`mb-[16px] ${mutedText}`}>
        <b>Inbound agent</b>: who answers a call to the number (none: the default agent). <b>Default caller</b>: the number outgoing calls of its configuration show. <b>Set up incoming</b>:
        points the number&apos;s Plivo application at this system.
      </p>

      <NumberFormModal
        open={numberForm.open}
        configs={configs}
        configId={numberForm.number?.configId}
        number={numberForm.number}
        agents={agents}
        onClose={() => setNumberForm({ open: false, number: null })}
        onSaved={refresh}
      />
    </div>
  );
}
