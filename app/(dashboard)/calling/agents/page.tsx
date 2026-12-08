"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, Bot, BrainCircuit, Hash, Loader2, Pencil, PhoneCall, Plus, RefreshCw, Sparkles, Star, Trash2, Volume2 } from "lucide-react";
import { BADGE, PageHeader, actionBtn, badge, iconBtn, mutedText, outlineBtn, panel, primaryBtn, ringShadow, rowText } from "@/components/chatbot/chatbotTheme";
import { AgentDirectionBadge, CallNowModal, Notice, confirmAction, errorText, phone, toast, voiceLabel } from "@/components/calling/callingUi";
import { callingApi, type TelephonyList, type VoiceAgentView } from "@/lib/callingApi";

/*
 * Voice Agents — who answers and makes the calls. Every agent is Organic Mitra (her persona, rules and tools) with its own
 * greeting, instructions, knowledge files and voice; numbers choose the agent for their incoming calls.
 */

export default function VoiceAgentsPage() {
  const [agents, setAgents] = useState<VoiceAgentView[] | null>(null);
  const [telephony, setTelephony] = useState<TelephonyList | null>(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState(-1);
  const [testing, setTesting] = useState<VoiceAgentView | null>(null);
  const [adding, setAdding] = useState(false);
  const loading = loadedKey !== reloadKey;

  useEffect(() => {
    let cancelled = false;
    Promise.all([callingApi.agents.list(), callingApi.telephony.list().catch(() => null)])
      .then(([a, t]) => {
        if (cancelled) return;
        setAgents(a.agents);
        setTelephony(t);
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load the agents.")))
      .finally(() => !cancelled && setLoadedKey(reloadKey));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const refresh = () => setReloadKey((k) => k + 1);
  const numbers = (telephony?.configs || []).flatMap((c) => c.numbers);
  const defaultAgent = (agents || []).find((a) => a.isDefault);
  const numbersOf = (a: VoiceAgentView) => numbers.filter((n) => n.inboundAgentId === a._id || (!n.inboundAgentId && a.isDefault));

  const setDefault = async (a: VoiceAgentView) => {
    try {
      await callingApi.agents.setDefault(a._id);
      toast("success", `${a.name} is the default agent`);
      refresh();
    } catch (e) {
      toast("error", errorText(e, "Couldn't set the default"));
    }
  };

  const addPresets = async () => {
    setAdding(true);
    try {
      const { added } = await callingApi.agents.addPresets();
      toast("success", added ? `${added} ready-made agent${added === 1 ? "" : "s"} added` : "The ready-made agents are already here");
      refresh();
    } catch (e) {
      toast("error", errorText(e, "Couldn't add them"));
    } finally {
      setAdding(false);
    }
  };

  const remove = async (a: VoiceAgentView) => {
    const ok = await confirmAction({
      title: `Delete ${a.name}?`,
      text: "Numbers answered by this agent go to the default agent. Its calls stay in the logs.",
      confirm: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await callingApi.agents.remove(a._id);
      toast("success", "Agent deleted");
      refresh();
    } catch (e) {
      toast("error", errorText(e, "Couldn't delete it"));
    }
  };

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={Bot} title="Voice Agents" sub="Who answers and makes the calls — greeting, instructions, knowledge and voice">
        <button type="button" onClick={refresh} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
        </button>
        <button type="button" onClick={addPresets} disabled={adding} className={outlineBtn} title="Expo Helpline (incoming) and Website Form Follow-up (outgoing), filled in">
          {adding ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Sparkles className="h-[12px] w-[12px]" />} Ready-made agents
        </button>
        <Link href="/calling/agents/new" className={primaryBtn}>
          <Plus className="h-[12px] w-[12px]" /> Create agent
        </Link>
      </PageHeader>

      {error && (
        <div className="mb-[10px]">
          <Notice tone="red">{error}</Notice>
        </div>
      )}
      {!loading && agents?.length === 0 && (
        <div className="mb-[10px]">
          <Notice tone="navy">
            No agent yet: calls are answered by Organic Mitra with the chatbot&apos;s greeting, AI Training knowledge and voice. Create an agent to give calls their own greeting, script,
            knowledge files and voice — for example a helpline agent for incoming calls and a follow-up agent for outgoing calls.
          </Notice>
        </div>
      )}

      <div className="mb-[16px] grid gap-[12px] md:grid-cols-2 xl:grid-cols-3">
        {(agents || []).map((a) => {
          const on = numbersOf(a);
          return (
            <section key={a._id} className={`${panel} p-[12px]`} style={ringShadow}>
              <div className="flex items-start gap-[10px]">
                <div className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#15633a] to-[#166b40] text-[14px] font-bold text-white ring-2 ring-[#2f8a4c]/40">
                  {a.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-[4px]">
                    <Link href={`/calling/agents/${a._id}`} className="truncate text-[10.5px] font-bold text-[#15633a] hover:underline">
                      {a.name}
                    </Link>
                    {a.isDefault && (
                      <span className={`${badge} ${BADGE.orange}`}>
                        <Star className="h-[10px] w-[10px]" /> Default
                      </span>
                    )}
                    {a.preset && <span className={`${badge} ${BADGE.navy}`}>Ready-made</span>}
                    <span className={`${badge} ${a.active ? BADGE.green : BADGE.grey}`}>{a.active ? "Active" : "Off"}</span>
                  </div>
                  <p className={`mt-[2px] line-clamp-2 ${mutedText}`}>{a.description || a.instructions || "Organic Mitra's own script"}</p>
                </div>
              </div>

              <div className="mt-[10px] space-y-[5px]">
                <AgentDirectionBadge direction={a.direction} />
                <p className={`flex items-center gap-[5px] ${rowText}`}>
                  <Volume2 className="h-[12px] w-[12px] shrink-0 text-[#15633a]" /> <span className="truncate">{voiceLabel(a)}</span>
                </p>
                <p className={`flex items-center gap-[5px] ${rowText}`}>
                  {a.useAiTraining ? <BrainCircuit className="h-[12px] w-[12px] shrink-0 text-[#166b40]" /> : <BookOpen className="h-[12px] w-[12px] shrink-0 text-[#166b40]" />}
                  <span className="truncate">
                    {[a.useAiTraining ? "AI Training" : "", a.documentIds.length ? `${a.documentIds.length} knowledge file${a.documentIds.length === 1 ? "" : "s"}` : ""]
                      .filter(Boolean)
                      .join(" + ") || "No knowledge (only its instructions)"}
                  </span>
                </p>
                <p className={`flex items-center gap-[5px] ${rowText}`}>
                  <Hash className="h-[12px] w-[12px] shrink-0 text-[#23714a]" />
                  <span className="truncate">{on.length ? `Answers ${on.map((n) => phone(n.number)).join(", ")}` : a.direction === "outbound" ? "Outgoing calls only" : "No number yet"}</span>
                </p>
                <p className={mutedText}>
                  {a.callsThisWeek || 0} call{a.callsThisWeek === 1 ? "" : "s"} in the last 7 days ·{" "}
                  <Link href={`/calling/calls?agent=${a._id}`} className="font-bold text-[#166b40] hover:underline">
                    See calls
                  </Link>
                </p>
              </div>

              <div className="mt-[10px] flex flex-wrap items-center gap-[6px] border-t border-[#f0f0ec] pt-[9px]">
                <Link href={`/calling/agents/${a._id}`} className={actionBtn("blue")}>
                  <Pencil className="h-[12px] w-[12px]" /> Edit
                </Link>
                {a.direction !== "inbound" && a.active && (
                  <button type="button" onClick={() => setTesting(a)} className={actionBtn("green")}>
                    <PhoneCall className="h-[12px] w-[12px]" /> Test call
                  </button>
                )}
                {!a.isDefault && (
                  <button type="button" onClick={() => setDefault(a)} className={actionBtn("blue")}>
                    <Star className="h-[12px] w-[12px]" /> Make default
                  </button>
                )}
                <button type="button" onClick={() => remove(a)} className={`${actionBtn("red")} ml-auto`} aria-label="Delete">
                  <Trash2 className="h-[12px] w-[12px]" />
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {defaultAgent && (
        <p className={`mb-[16px] ${mutedText}`}>
          <b>{defaultAgent.name}</b> is the default: it answers numbers that have no agent of their own and makes outgoing calls when no agent is chosen.
        </p>
      )}

      <CallNowModal open={Boolean(testing)} onClose={() => setTesting(null)} agentId={testing?._id} title={testing ? `Test call — ${testing.name}` : undefined} />
    </div>
  );
}
