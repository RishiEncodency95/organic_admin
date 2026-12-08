"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Download, Hash, KeyRound, Link2, Loader2, Pencil, Plus, Router, Star, Trash2 } from "lucide-react";
import { BADGE, PageHeader, PanelHeader, badge, mutedText, outlineBtn, panel, primaryBtn, ringShadow, rowText } from "@/components/chatbot/chatbotTheme";
import { CopyText, Notice, confirmAction, errorText, toast } from "@/components/calling/callingUi";
import { NumberFormModal, NumbersTable, TelephonyFormModal, useProviders, type NumberRow } from "@/components/calling/TelephonyForms";
import { callingApi, type TelephonyConfigView, type VoiceAgentView } from "@/lib/callingApi";

/*
 * One telephony configuration: its credentials (secrets masked), the webhook URLs the provider calls, and its phone
 * numbers — the agent that answers each, the default caller number, incoming calls set up or not.
 */

export default function TelephonyConfigPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const providers = useProviders();
  const [loaded, setLoaded] = useState<{ id: string; config?: TelephonyConfigView; error?: string } | null>(null);
  const [agents, setAgents] = useState<VoiceAgentView[]>([]);
  const [editing, setEditing] = useState(false);
  const [numberForm, setNumberForm] = useState<{ open: boolean; number: NumberRow | null }>({ open: false, number: null });
  const [importing, setImporting] = useState(false);
  const config = loaded?.id === id ? loaded.config : undefined;
  const error = loaded?.id === id ? loaded.error || "" : "";

  useEffect(() => {
    let cancelled = false;
    callingApi.telephony
      .get(id)
      .then((r) => !cancelled && setLoaded({ id, config: r.config }))
      .catch((e) => !cancelled && setLoaded({ id, error: errorText(e, "Couldn't load this configuration.") }));
    callingApi.agents
      .list()
      .then((r) => !cancelled && setAgents(r.agents))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [id]);

  const update = (c: TelephonyConfigView) => setLoaded({ id, config: c });
  const spec = providers?.find((p) => p.id === config?.provider);

  const setDefault = async () => {
    try {
      update((await callingApi.telephony.setDefault(id)).config);
      toast("success", "Default configuration set");
    } catch (e) {
      toast("error", errorText(e, "Couldn't set the default"));
    }
  };

  const remove = async () => {
    const ok = await confirmAction({ title: `Delete ${config?.name}?`, text: "Its saved credentials and phone numbers are removed from this admin (not from the provider).", confirm: "Delete", danger: true });
    if (!ok) return;
    try {
      await callingApi.telephony.remove(id);
      toast("success", "Configuration deleted");
      router.push("/calling/telephony");
    } catch (e) {
      toast("error", errorText(e, "Couldn't delete it"));
    }
  };

  const importNumbers = async () => {
    setImporting(true);
    try {
      const { config: c } = await callingApi.telephony.importNumbers(id);
      const added = c.numbers.length - (config?.numbers.length || 0);
      update(c);
      toast("success", added > 0 ? `${added} number${added === 1 ? "" : "s"} imported` : "No new numbers on the account");
    } catch (e) {
      toast("error", errorText(e, "Couldn't import the numbers"));
    } finally {
      setImporting(false);
    }
  };

  const rows: NumberRow[] = (config?.numbers || []).map((n) => ({ ...n, configId: id, provider: config?.provider }));
  const plivo = config?.provider === "plivo";
  // The provider's fields in its order (a field saved earlier and no longer in the provider's list: by its key)
  const shownFields: { key: string; label: string; secret?: boolean }[] = spec?.fields || Object.keys(config?.fields || {}).map((key) => ({ key, label: key }));

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={Router} title={config?.name || "Configuration"} sub={config ? `${config.providerLabel} configuration` : error || "Loading…"}>
        <Link href="/calling/telephony" className={outlineBtn}>
          <ArrowLeft className="h-[12px] w-[12px]" /> All configurations
        </Link>
        {config && (
          <>
            {!config.isDefault && (
              <button type="button" onClick={setDefault} className={outlineBtn}>
                <Star className="h-[12px] w-[12px]" /> Make default
              </button>
            )}
            <button type="button" onClick={remove} className={outlineBtn}>
              <Trash2 className="h-[12px] w-[12px]" /> Delete
            </button>
            <button type="button" onClick={() => setEditing(true)} className={primaryBtn}>
              <Pencil className="h-[12px] w-[12px]" /> Edit
            </button>
          </>
        )}
      </PageHeader>

      {error && <Notice tone="red">{error}</Notice>}
      {!config && !error && (
        <div className={`flex items-center gap-2 py-6 ${rowText}`}>
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      )}

      {config && (
        <div className="space-y-[12px] pb-[16px]">
          {!config.ready && (
            <Notice tone="amber">{config.providerLabel} is saved for later: calls don&apos;t go through it yet (they use Plivo). Its numbers can be added now.</Notice>
          )}
          <div className="grid gap-[12px] lg:grid-cols-2">
            <section className={panel} style={ringShadow}>
              <PanelHeader icon={KeyRound} title="Credentials">
                <div className="flex items-center gap-[4px]">
                  {config.isDefault && (
                    <span className={`${badge} ${BADGE.orange}`}>
                      <Star className="h-[10px] w-[10px]" /> Default
                    </span>
                  )}
                  <span className={`${badge} ${config.active ? BADGE.green : BADGE.grey}`}>{config.active ? "Active" : "Off"}</span>
                </div>
              </PanelHeader>
              <div className="space-y-[8px] p-[12px]">
                <div>
                  <p className={mutedText}>Provider</p>
                  <p className={rowText}>{config.providerLabel}</p>
                </div>
                {shownFields.map((f) => (
                  <div key={f.key}>
                    <p className={mutedText}>{f.label}</p>
                    {config.fields[f.key] ? (
                      f.secret ? (
                        <code className="block truncate rounded-[5px] border border-[#e2e8e4] bg-[#f8fafc] px-[8px] py-[6px] font-mono text-[8px] text-[#183a28]">{config.fields[f.key]}</code>
                      ) : (
                        <CopyText value={config.fields[f.key]} />
                      )
                    ) : (
                      <p className={mutedText}>—</p>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className={panel} style={ringShadow}>
              <PanelHeader icon={Link2} iconBg="bg-[#2f8a4c]" title="Webhook URLs" />
              <div className="space-y-[8px] p-[12px]">
                {plivo && config.urls ? (
                  <>
                    <div>
                      <p className={mutedText}>Inbound webhook URL (Answer URL, POST)</p>
                      <CopyText value={config.urls.answer} />
                    </div>
                    <div>
                      <p className={mutedText}>Hangup URL (POST)</p>
                      <CopyText value={config.urls.hangup} />
                    </div>
                    <div>
                      <p className={mutedText}>Recording callback URL</p>
                      <CopyText value={config.urls.recording} />
                    </div>
                    <p className={mutedText}>
                      &quot;Set up incoming&quot; on a number below puts these on the number&apos;s Plivo application for you; nothing has to be copied into Plivo by hand.
                    </p>
                  </>
                ) : plivo ? (
                  <Notice tone="amber">CALLING_PUBLIC_URL isn&apos;t set on the server, so Plivo can&apos;t reach it yet.</Notice>
                ) : (
                  <p className={mutedText}>Shown once {config.providerLabel} is connected.</p>
                )}
              </div>
            </section>
          </div>

          <section className={panel} style={ringShadow}>
            <PanelHeader icon={Hash} title="Phone numbers" sub={`${config.numbers.length}`}>
              <div className="flex items-center gap-[6px]">
                {plivo && (
                  <button type="button" onClick={importNumbers} disabled={importing} className={outlineBtn}>
                    {importing ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Download className="h-[12px] w-[12px]" />} Import from Plivo
                  </button>
                )}
                <button type="button" onClick={() => setNumberForm({ open: true, number: null })} className={primaryBtn}>
                  <Plus className="h-[12px] w-[12px]" /> Add number
                </button>
              </div>
            </PanelHeader>
            <NumbersTable numbers={rows} agents={agents} onChanged={update} onEdit={(n) => setNumberForm({ open: true, number: n })} />
          </section>
        </div>
      )}

      <TelephonyFormModal open={editing} config={config} onClose={() => setEditing(false)} onSaved={update} />
      <NumberFormModal
        open={numberForm.open}
        configId={id}
        number={numberForm.number}
        agents={agents}
        onClose={() => setNumberForm({ open: false, number: null })}
        onSaved={update}
      />
    </div>
  );
}
