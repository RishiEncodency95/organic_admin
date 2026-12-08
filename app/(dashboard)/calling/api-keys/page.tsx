"use client";

import { useEffect, useState } from "react";
import { Archive, Code2, KeyRound, Loader2, Plus, RefreshCw, TriangleAlert } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { BADGE, PageHeader, PanelHeader, actionBtn, badge, iconBtn, mutedText, outlineBtn, panel, primaryBtn, ringShadow, rowText, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import { CopyText, FormField, Notice, Toggle, confirmAction, dateTime, errorText, inputCls, toast } from "@/components/calling/callingUi";
import { getApiBaseUrl } from "@/lib/api";
import { callingApi, type CallingApiKeyView, type VoiceAgentView } from "@/lib/callingApi";

/*
 * API Keys — another system (a CRM, the website, a script) starts a call with POST /api/calling/v1/calls and an
 * X-API-Key header. A key is shown once when it is created; only its first characters are kept to tell keys apart.
 */

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<CallingApiKeyView[] | null>(null);
  const [agents, setAgents] = useState<VoiceAgentView[]>([]);
  const [archived, setArchived] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const queryKey = `${archived}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ key: string; name: string } | null>(null);
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    let cancelled = false;
    callingApi.apiKeys
      .list(archived)
      .then((r) => {
        if (cancelled) return;
        setKeys(r.keys);
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load the keys.")))
      .finally(() => !cancelled && setLoadedKey(queryKey));
    return () => {
      cancelled = true;
    };
  }, [archived, queryKey]);

  useEffect(() => {
    let cancelled = false;
    callingApi.agents
      .list()
      .then((r) => !cancelled && setAgents(r.agents))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = () => setReloadKey((k) => k + 1);

  const create = async () => {
    setBusy(true);
    try {
      const res = await callingApi.apiKeys.create(name.trim());
      setCreated({ key: res.key, name: res.apiKey.name });
      setCreating(false);
      setName("");
      refresh();
    } catch (e) {
      toast("error", errorText(e, "The key couldn't be created"));
    } finally {
      setBusy(false);
    }
  };

  const archive = async (k: CallingApiKeyView) => {
    if (!(await confirmAction({ title: `Archive ${k.name}?`, text: "Systems using this key can no longer start calls. This can't be undone.", confirm: "Archive key", danger: true }))) return;
    try {
      await callingApi.apiKeys.archive(k._id);
      toast("success", "Key archived");
      refresh();
    } catch (e) {
      toast("error", errorText(e, "Couldn't archive it"));
    }
  };

  const endpoint = `${getApiBaseUrl().replace(/\/+$/, "")}/calling/v1/calls`;
  const example = `curl -X POST "${endpoint}" \\
  -H "X-API-Key: mvk_your_key_here" \\
  -H "Content-Type: application/json" \\
  -d '{ "to": "9876543210", "purpose": "आपने वेबसाइट पर जानकारी माँगी थी", "agentId": "${agents.find((a) => a.direction !== "inbound")?._id || "optional-agent-id"}" }'`;

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={KeyRound} title="API Keys" sub="Let another system (CRM, website, a script) start calls">
        <button type="button" onClick={refresh} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
        </button>
        <div className="w-[150px]">
          <Toggle checked={archived} onChange={setArchived} label="Show archived" />
        </div>
        <button type="button" onClick={() => setCreating(true)} className={primaryBtn}>
          <Plus className="h-[12px] w-[12px]" /> Create New Key
        </button>
      </PageHeader>

      {error && (
        <div className="mb-[10px]">
          <Notice tone="red">{error}</Notice>
        </div>
      )}

      <section className={`${panel} mb-[12px]`} style={ringShadow}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead>
              <tr className={theadRow}>
                <th className={th}>Name</th>
                <th className={th}>Key</th>
                <th className={th}>Created</th>
                <th className={th}>Last used</th>
                <th className={th}>Status</th>
                <th className={`${th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className={tbody}>
              {(keys || []).length === 0 && (
                <tr>
                  <td colSpan={6} className={`px-[12px] py-[18px] text-center ${mutedText}`}>
                    {loading ? "Loading…" : "No API keys yet."}
                  </td>
                </tr>
              )}
              {(keys || []).map((k) => (
                <tr key={k._id} className={tr}>
                  <td className={`px-[12px] py-[7px] ${rowText}`}>{k.name}</td>
                  <td className="px-[12px] py-[7px]">
                    <code className="rounded-[4px] bg-[#f1f5f9] px-[6px] py-[2px] font-mono text-[8px] text-[#183a28]">{k.prefix}••••••••••••</code>
                  </td>
                  <td className="whitespace-nowrap px-[12px] py-[7px]">
                    <p className={rowText}>{dateTime(k.createdAt)}</p>
                    {k.createdBy && <p className={mutedText}>{k.createdBy}</p>}
                  </td>
                  <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`}>{k.lastUsedAt ? dateTime(k.lastUsedAt) : <span className={mutedText}>Never</span>}</td>
                  <td className="px-[12px] py-[7px]">
                    <span className={`${badge} ${k.archived ? BADGE.grey : BADGE.green}`}>{k.archived ? "Archived" : "Active"}</span>
                  </td>
                  <td className="px-[12px] py-[7px] text-right">
                    {!k.archived && (
                      <button type="button" onClick={() => archive(k)} className={actionBtn("red")}>
                        <Archive className="h-[12px] w-[12px]" /> Archive
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={`${panel} mb-[16px]`} style={ringShadow}>
        <PanelHeader icon={Code2} iconBg="bg-[#2f8a4c]" title="How to use" sub="Start a call from another system" />
        <div className="space-y-[10px] p-[12px]">
          <div>
            <p className={mutedText}>Endpoint (POST)</p>
            <CopyText value={endpoint} />
          </div>
          <pre className="overflow-x-auto rounded-[7px] bg-[#10291c] p-[10px] font-mono text-[8px] leading-[1.6] text-[#e4f2e8]">{example}</pre>
          <div className="grid gap-[8px] md:grid-cols-2">
            <div className={mutedText}>
              <p className={rowText}>Body</p>
              <p>
                <b>to</b> — the Indian mobile number (required). <b>purpose</b> — why the agent is calling, said after its greeting. <b>agentId</b> — the agent (empty: the default).{" "}
                <b>numberId</b> — the number to call from (empty: the default caller number).
              </p>
            </div>
            <div className={mutedText}>
              <p className={rowText}>Answer</p>
              <p>
                <code>201</code> with <code>{`{ data: { id, status, to } }`}</code> — the call is ringing. <code>401</code> a wrong or archived key, <code>400</code> a wrong number,{" "}
                <code>503</code> calling isn&apos;t available now.
              </p>
            </div>
          </div>
          {agents.length > 0 && (
            <div>
              <p className={`${rowText} mb-[4px]`}>Agent IDs</p>
              <div className="grid gap-[6px] md:grid-cols-2">
                {agents.map((a) => (
                  <div key={a._id} className="min-w-0">
                    <p className={mutedText}>
                      {a.name}
                      {a.isDefault ? " (default)" : ""}
                    </p>
                    <CopyText value={a._id} />
                  </div>
                ))}
              </div>
            </div>
          )}
          <p className={mutedText}>Keep keys secret — anyone with a key can make calls that cost Plivo minutes. Archive a key that may have leaked and create a new one.</p>
        </div>
      </section>

      <Modal
        isOpen={creating}
        onClose={() => setCreating(false)}
        title="Create New Key"
        size="sm"
        footer={
          <div className="flex justify-end gap-[8px]">
            <button type="button" onClick={() => setCreating(false)} className={outlineBtn}>
              Cancel
            </button>
            <button type="button" onClick={create} disabled={busy || !name.trim()} className={primaryBtn}>
              {busy && <Loader2 className="h-[12px] w-[12px] animate-spin" />} Create key
            </button>
          </div>
        }
      >
        <FormField label="Key name" required hint="Where it will be used, e.g. CRM, Website enquiries">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="CRM" className={inputCls} autoFocus />
        </FormField>
      </Modal>

      <Modal
        isOpen={Boolean(created)}
        onClose={() => setCreated(null)}
        title={`Key created — ${created?.name || ""}`}
        size="md"
        footer={
          <div className="flex justify-end">
            <button type="button" onClick={() => setCreated(null)} className={primaryBtn}>
              I have copied it
            </button>
          </div>
        }
      >
        <div className="space-y-[10px]">
          <Notice tone="amber">
            <span className="inline-flex items-center gap-[5px]">
              <TriangleAlert className="h-[12px] w-[12px]" /> Copy the key now — it is shown only once and can&apos;t be seen again.
            </span>
          </Notice>
          {created && <CopyText value={created.key} secret />}
        </div>
      </Modal>
    </div>
  );
}
