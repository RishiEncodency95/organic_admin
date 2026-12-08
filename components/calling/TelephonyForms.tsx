"use client";

import { useEffect, useState } from "react";
import { CircleCheck, CircleDashed, ExternalLink, Eye, EyeOff, Loader2, PhoneForwarded, Pencil, Star, Trash2 } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { BADGE, actionBtn, badge, mutedText, outlineBtn, primaryBtn, rowText, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import { FormField, Notice, Toggle, confirmAction, errorText, inputCls, phone, selectCls, textareaCls, toast } from "@/components/calling/callingUi";
import {
  callingApi,
  type CallNumberView,
  type TelephonyConfigView,
  type TelephonyProviderId,
  type TelephonyProviderSpec,
  type VoiceAgentView,
} from "@/lib/callingApi";

/* ── Add / edit a telephony configuration ── */

let providerCache: TelephonyProviderSpec[] | null = null;

export function useProviders() {
  const [providers, setProviders] = useState<TelephonyProviderSpec[] | null>(providerCache);
  useEffect(() => {
    if (providerCache) return;
    let cancelled = false;
    callingApi.telephony
      .providers()
      .then((r) => {
        providerCache = r.providers;
        if (!cancelled) setProviders(r.providers);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  return providers;
}

function SecretInput({ value, onChange, placeholder, textarea }: { value: string; onChange: (v: string) => void; placeholder?: string; textarea?: boolean }) {
  const [shown, setShown] = useState(false);
  if (textarea)
    return <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={4} placeholder={placeholder} className={`${textareaCls} font-mono`} autoComplete="off" spellCheck={false} />;
  return (
    <div className="relative">
      <input
        type={shown ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${inputCls} pr-[34px] font-mono`}
        autoComplete="new-password"
        spellCheck={false}
      />
      <button type="button" onClick={() => setShown((s) => !s)} className="absolute right-[8px] top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#15633a]" aria-label={shown ? "Hide" : "Show"}>
        {shown ? <EyeOff className="h-[13px] w-[13px]" /> : <Eye className="h-[13px] w-[13px]" />}
      </button>
    </div>
  );
}

export function TelephonyFormModal({
  open,
  config,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** Editing this configuration; none: adding one */
  config?: TelephonyConfigView | null;
  onClose: () => void;
  onSaved: (config: TelephonyConfigView) => void;
}) {
  const providers = useProviders();
  const [provider, setProvider] = useState<TelephonyProviderId>(config?.provider || "plivo");
  const [name, setName] = useState(config?.name || "");
  const [values, setValues] = useState<Record<string, string>>(config?.fields || {});
  const [isDefault, setIsDefault] = useState(Boolean(config?.isDefault));
  const [active, setActive] = useState(config?.active !== false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Opened again (or for another configuration): the form starts from what is saved
  const formKey = `${open}|${config?._id || "new"}|${config?.updatedAt || ""}`;
  const [shownKey, setShownKey] = useState(formKey);
  if (shownKey !== formKey) {
    setShownKey(formKey);
    setProvider(config?.provider || "plivo");
    setName(config?.name || "");
    setValues(config?.fields || {});
    setIsDefault(Boolean(config?.isDefault));
    setActive(config?.active !== false);
    setError("");
  }

  const spec = providers?.find((p) => p.id === provider);
  const editing = Boolean(config);

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const body = { name: name.trim(), provider, values, isDefault, active };
      const { config: saved } = editing ? await callingApi.telephony.update(config!._id, body) : await callingApi.telephony.create(body);
      toast("success", editing ? "Configuration saved" : "Configuration added");
      onSaved(saved);
      onClose();
    } catch (e) {
      setError(errorText(e, "The configuration couldn't be saved."));
    } finally {
      setBusy(false);
    }
  };

  const missing = !name.trim() || (spec?.fields || []).some((f) => f.required && !String(values[f.key] || "").trim());

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={editing ? `Edit ${config?.name}` : "Add telephony configuration"}
      size="md"
      footer={
        <div className="flex justify-end gap-[8px]">
          <button type="button" onClick={onClose} className={outlineBtn}>
            Cancel
          </button>
          <button type="button" onClick={save} disabled={busy || missing} className={primaryBtn}>
            {busy && <Loader2 className="h-[12px] w-[12px] animate-spin" />} {editing ? "Save" : "Add configuration"}
          </button>
        </div>
      }
    >
      <div className="space-y-[10px]">
        <p className={mutedText}>Credentials are stored encrypted. Each configuration can have several phone numbers.</p>
        <FormField label="Provider" required>
          <select value={provider} onChange={(e) => setProvider(e.target.value as TelephonyProviderId)} disabled={editing} className={`${selectCls} h-[34px] w-full`}>
            {(providers || []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
                {p.ready ? "" : " (coming soon)"}
              </option>
            ))}
          </select>
        </FormField>
        {spec && !spec.ready && (
          <Notice tone="amber">
            {spec.label} can be saved now; calls go through it once it is connected in the backend. Until then calls use Plivo.
          </Notice>
        )}
        <FormField label="Configuration name" required>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`e.g. ${spec?.label || "Plivo"} — Bharat main`} className={inputCls} />
        </FormField>
        {(spec?.fields || []).map((f) => (
          <FormField
            key={f.key}
            label={f.label}
            required={f.required && !(f.secret && editing)}
            hint={f.secret && editing ? "Leave as it is to keep the saved one." : f.help}
          >
            {f.secret ? (
              <SecretInput value={values[f.key] || ""} onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))} placeholder={f.placeholder} textarea={f.textarea} />
            ) : f.textarea ? (
              <textarea value={values[f.key] || ""} onChange={(e) => setValues((s) => ({ ...s, [f.key]: e.target.value }))} rows={3} placeholder={f.placeholder} className={textareaCls} />
            ) : (
              <input
                value={values[f.key] || ""}
                onChange={(e) => setValues((s) => ({ ...s, [f.key]: e.target.value }))}
                placeholder={f.placeholder}
                className={`${inputCls} font-mono`}
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </FormField>
        ))}
        <div className="space-y-[8px] rounded-[7px] border border-[#e2e8e4] bg-[#fafafa] p-[10px]">
          <Toggle checked={isDefault} onChange={setIsDefault} label="Default for outgoing calls" sub="Calls with no number chosen go out through this configuration." />
          <Toggle checked={active} onChange={setActive} label="Active" sub="Off: no calls go through it." />
        </div>
        {spec?.docs && (
          <a href={spec.docs} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[8.5px] font-bold text-[#166b40] hover:underline">
            {spec.label} documentation <ExternalLink className="h-[11px] w-[11px]" />
          </a>
        )}
        {error && <p className="text-[8.5px] font-semibold text-[#c62828]">{error}</p>}
      </div>
    </Modal>
  );
}

/* ── Add / edit a phone number ── */

export function NumberFormModal({
  open,
  configs,
  configId: fixedConfig,
  number,
  agents,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** Configurations to choose from (adding a number on Phone Numbers) */
  configs?: TelephonyConfigView[];
  configId?: string;
  /** Editing this number; none: adding one */
  number?: CallNumberView | null;
  agents: VoiceAgentView[];
  onClose: () => void;
  onSaved: (config: TelephonyConfigView) => void;
}) {
  const [configId, setConfigId] = useState(fixedConfig || configs?.[0]?._id || "");
  const [value, setValue] = useState(number?.number || "");
  const [label, setLabel] = useState(number?.label || "");
  const [agentId, setAgentId] = useState(number?.inboundAgentId || "");
  const [isDefaultCaller, setIsDefaultCaller] = useState(Boolean(number?.isDefaultCaller));
  const [active, setActive] = useState(number?.active !== false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const formKey = `${open}|${number?._id || "new"}|${fixedConfig || ""}`;
  const [shownKey, setShownKey] = useState(formKey);
  if (shownKey !== formKey) {
    setShownKey(formKey);
    setConfigId(fixedConfig || configs?.[0]?._id || "");
    setValue(number?.number || "");
    setLabel(number?.label || "");
    setAgentId(number?.inboundAgentId || "");
    setIsDefaultCaller(Boolean(number?.isDefaultCaller));
    setActive(number?.active !== false);
    setError("");
  }

  const editing = Boolean(number);
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const body = { label: label.trim(), inboundAgentId: agentId || null, isDefaultCaller, active };
      const { config } = editing ? await callingApi.telephony.updateNumber(number!._id, body) : await callingApi.telephony.addNumber(configId, { ...body, number: value });
      toast("success", editing ? "Number saved" : "Number added");
      onSaved(config);
      onClose();
    } catch (e) {
      setError(errorText(e, "The number couldn't be saved."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={editing ? `Edit ${phone(number?.number)}` : "Add phone number"}
      size="md"
      footer={
        <div className="flex justify-end gap-[8px]">
          <button type="button" onClick={onClose} className={outlineBtn}>
            Cancel
          </button>
          <button type="button" onClick={save} disabled={busy || (!editing && (!value.trim() || !configId))} className={primaryBtn}>
            {busy && <Loader2 className="h-[12px] w-[12px] animate-spin" />} {editing ? "Save" : "Add number"}
          </button>
        </div>
      }
    >
      <div className="space-y-[10px]">
        {!editing && !fixedConfig && (
          <FormField label="Configuration" required>
            <select value={configId} onChange={(e) => setConfigId(e.target.value)} className={`${selectCls} h-[34px] w-full`}>
              {(configs || []).map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.providerLabel})
                </option>
              ))}
            </select>
          </FormField>
        )}
        {!editing && (
          <FormField label="Phone number" required hint="With the country code, as in the provider's account: +918031931931">
            <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="tel" placeholder="+91 80 3193 1931" className={`${inputCls} font-mono`} />
          </FormField>
        )}
        <FormField label="Label" hint="e.g. Helpline, Sales, Delhi office">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Helpline" className={inputCls} />
        </FormField>
        <FormField label="Agent for incoming calls" hint="Who answers when someone calls this number">
          <select value={agentId} onChange={(e) => setAgentId(e.target.value)} className={`${selectCls} h-[34px] w-full`}>
            <option value="">Default agent</option>
            {agents
              .filter((a) => a.direction !== "outbound")
              .map((a) => (
                <option key={a._id} value={a._id}>
                  {a.name}
                  {a.active ? "" : " (off)"}
                </option>
              ))}
          </select>
        </FormField>
        <div className="space-y-[8px] rounded-[7px] border border-[#e2e8e4] bg-[#fafafa] p-[10px]">
          <Toggle checked={isDefaultCaller} onChange={setIsDefaultCaller} label="Default caller number" sub="Outgoing calls of this configuration show this number." />
          <Toggle checked={active} onChange={setActive} label="Active" />
        </div>
        {error && <p className="text-[8.5px] font-semibold text-[#c62828]">{error}</p>}
      </div>
    </Modal>
  );
}

/* ── The numbers table (a configuration's page, Phone Numbers) ── */

export type NumberRow = CallNumberView & { configId: string; configName?: string; providerLabel?: string; provider?: TelephonyProviderId };

export function NumbersTable({
  numbers,
  agents,
  showConfig = false,
  onChanged,
  onEdit,
}: {
  numbers: NumberRow[];
  agents: VoiceAgentView[];
  showConfig?: boolean;
  onChanged: (config: TelephonyConfigView) => void;
  onEdit: (n: NumberRow) => void;
}) {
  const [busyId, setBusyId] = useState("");

  const run = async (id: string, work: () => Promise<{ config: TelephonyConfigView }>, done: string) => {
    setBusyId(id);
    try {
      const { config } = await work();
      toast("success", done);
      onChanged(config);
    } catch (e) {
      toast("error", errorText(e, "That didn't work"));
    } finally {
      setBusyId("");
    }
  };

  const connect = async (n: NumberRow) => {
    const ok = await confirmAction({
      title: `Set up incoming calls on ${phone(n.number)}?`,
      text: "Calls to this number will be answered by the agent here. If another system (another app or calling agent) uses this number now, it stops getting its calls.",
      confirm: "Set up",
    });
    if (ok) await run(n._id, () => callingApi.telephony.connectNumber(n._id), "Incoming calls set up");
  };

  const remove = async (n: NumberRow) => {
    const ok = await confirmAction({ title: `Remove ${phone(n.number)}?`, text: "It stays on the provider's account; only this admin stops using it.", confirm: "Remove", danger: true });
    if (ok) await run(n._id, () => callingApi.telephony.removeNumber(n._id), "Number removed");
  };

  const inboundAgents = agents.filter((a) => a.direction !== "outbound");

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] text-left">
        <thead>
          <tr className={theadRow}>
            <th className={th}>Address</th>
            <th className={th}>Label</th>
            {showConfig && <th className={th}>Configuration</th>}
            <th className={th}>Status</th>
            <th className={th}>Default caller</th>
            <th className={th}>Inbound agent</th>
            <th className={`${th} text-right`}>Actions</th>
          </tr>
        </thead>
        <tbody className={tbody}>
          {numbers.length === 0 && (
            <tr>
              <td colSpan={showConfig ? 7 : 6} className={`px-[12px] py-[18px] text-center ${mutedText}`}>
                No phone numbers yet — add one, or import them from the provider.
              </td>
            </tr>
          )}
          {numbers.map((n) => {
            const plivo = !n.provider || n.provider === "plivo";
            return (
              <tr key={n._id} className={tr}>
                <td className={`whitespace-nowrap px-[12px] py-[7px] font-mono ${rowText}`}>{phone(n.number)}</td>
                <td className={`px-[12px] py-[7px] ${rowText}`}>{n.label || <span className={mutedText}>—</span>}</td>
                {showConfig && (
                  <td className="px-[12px] py-[7px]">
                    <p className={rowText}>{n.configName}</p>
                    <p className={mutedText}>{n.providerLabel}</p>
                  </td>
                )}
                <td className="px-[12px] py-[7px]">
                  <div className="flex flex-wrap gap-[4px]">
                    <span className={`${badge} ${n.active ? BADGE.green : BADGE.grey}`}>{n.active ? "Active" : "Off"}</span>
                    {plivo && (
                      <span className={`${badge} ${n.linked ? BADGE.navy : BADGE.amber}`} title={n.linked ? "Incoming calls come to the agent" : "Incoming calls aren't set up yet"}>
                        {n.linked ? <CircleCheck className="h-[10px] w-[10px]" /> : <CircleDashed className="h-[10px] w-[10px]" />}
                        {n.linked ? "Incoming on" : "Incoming not set up"}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-[12px] py-[7px]">
                  {n.isDefaultCaller ? (
                    <span className={`${badge} ${BADGE.orange}`}>
                      <Star className="h-[10px] w-[10px]" /> Default
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === n._id}
                      onClick={() => run(n._id, () => callingApi.telephony.updateNumber(n._id, { isDefaultCaller: true }), "Default caller number set")}
                      className={actionBtn("blue")}
                    >
                      Make default
                    </button>
                  )}
                </td>
                <td className="px-[12px] py-[7px]">
                  <select
                    value={n.inboundAgentId || ""}
                    disabled={busyId === n._id}
                    onChange={(e) => run(n._id, () => callingApi.telephony.updateNumber(n._id, { inboundAgentId: e.target.value || null }), "Inbound agent saved")}
                    className={`${selectCls} max-w-[180px]`}
                    aria-label="Inbound agent"
                  >
                    <option value="">Default agent</option>
                    {inboundAgents.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-[12px] py-[7px]">
                  <div className="flex items-center justify-end gap-[6px]">
                    {busyId === n._id && <Loader2 className="h-[12px] w-[12px] animate-spin text-[#64748b]" />}
                    {plivo && (
                      <button type="button" disabled={busyId === n._id} onClick={() => connect(n)} className={actionBtn("green")} title="Incoming calls on this number come to the agent">
                        <PhoneForwarded className="h-[12px] w-[12px]" /> {n.linked ? "Re-link" : "Set up incoming"}
                      </button>
                    )}
                    <button type="button" onClick={() => onEdit(n)} className={actionBtn("blue")} aria-label="Edit">
                      <Pencil className="h-[12px] w-[12px]" />
                    </button>
                    <button type="button" disabled={busyId === n._id} onClick={() => remove(n)} className={actionBtn("red")} aria-label="Remove">
                      <Trash2 className="h-[12px] w-[12px]" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
