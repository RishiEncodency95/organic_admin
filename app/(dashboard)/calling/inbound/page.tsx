"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { ArrowRight, CircleCheck, CircleDashed, Info, PhoneIncoming } from "lucide-react";
import { BADGE, badge, mutedText, panel, ringShadow } from "@/components/chatbot/chatbotTheme";
import CallsList from "@/components/calling/CallsList";
import { phone } from "@/components/calling/callingUi";
import { callingApi, type TelephonyList, type VoiceAgentView } from "@/lib/callingApi";

/*
 * Inbound Calls — people who called a Moksha number and were answered by an agent; above them, the numbers that take
 * incoming calls and the agent on each.
 */

/* The numbers that take incoming calls, in the header beside the title (27 Nov 2026: below it, it pushed the calls down):
   each number and its agent; how a SIM number forwards to one in the ⓘ's tooltip */
function IncomingNumbers() {
  const [data, setData] = useState<{ list: TelephonyList; agents: VoiceAgentView[] } | null>(null);
  useEffect(() => {
    let cancelled = false;
    Promise.all([callingApi.telephony.list(), callingApi.agents.list()])
      .then(([list, a]) => !cancelled && setData({ list, agents: a.agents }))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  if (!data) return null;
  const agentName = (id: string | null) => data.agents.find((a) => a._id === id)?.name || `${data.agents.find((a) => a.isDefault)?.name || "Organic Mitra"} (default)`;
  const numbers = data.list.configs.flatMap((c) => c.numbers.map((n) => ({ ...n, config: c.name })));
  return (
    <div className={`${panel} !flex-row flex-wrap items-center gap-[6px] px-[9px] py-[5px]`} style={ringShadow}>
      <span className={`${mutedText} !font-bold uppercase tracking-wide`}>Incoming numbers</span>
      {numbers.length === 0 && (
        <span className={mutedText}>
          {data.list.server?.number ? `${phone(data.list.server.number)} (the server's) — add it in Telephony to choose its agent` : "None yet — add one in Telephony"}
        </span>
      )}
      {numbers.map((n) => (
        <span key={n._id} className={`${badge} ${n.linked ? BADGE.green : BADGE.amber}`} title={n.linked ? "Incoming calls come to the agent" : "Not set up for incoming calls yet"}>
          {n.linked ? <CircleCheck className="h-[10px] w-[10px]" /> : <CircleDashed className="h-[10px] w-[10px]" />}
          {phone(n.number)}
          {n.label ? ` · ${n.label}` : ""} → {agentName(n.inboundAgentId)}
        </span>
      ))}
      <Link
        href="/calling/settings"
        title="A SIM number (like the helpline) can forward its calls to one of these numbers — Calling Settings"
        aria-label="How a SIM number forwards its calls here"
        className="text-[#68758d] hover:text-[#166b40]"
      >
        <Info className="h-[12px] w-[12px]" />
      </Link>
      <Link href="/calling/telephony" className="inline-flex items-center gap-1 text-[8px] font-bold text-[#15633a] hover:underline">
        Manage <ArrowRight className="h-[10px] w-[10px]" />
      </Link>
    </div>
  );
}

export default function InboundCallsPage() {
  return (
    <Suspense fallback={null}>
      <CallsList
        direction="inbound"
        icon={PhoneIncoming}
        title="Inbound Calls"
        sub={(total, period) => `People who called our number and spoke to Organic Mitra — ${total} call${total === 1 ? "" : "s"} ${period}`}
        beside={<IncomingNumbers />}
      />
    </Suspense>
  );
}
