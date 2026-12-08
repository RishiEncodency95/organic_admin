"use client";

import { Suspense } from "react";
import { PhoneOutgoing } from "lucide-react";
import CallsList from "@/components/calling/CallsList";

/*
 * Outbound Calls — calls the agents made: one by one ("Call now"), from the website (a visitor's "call me now", the AI call
 * button on its forms), from a bulk-calling list, or asked for by another system with an API key. (The cards that listed
 * these ways went on 27 Nov 2026: the subtitle says what outbound means.)
 */

export default function OutboundCallsPage() {
  return (
    <Suspense fallback={null}>
      <CallsList
        direction="outbound"
        icon={PhoneOutgoing}
        title="Outbound Calls"
        sub={(total, period) =>
          `Calls Organic Mitra made to people — from Call now, the website (call me now, its forms), Bulk Calling or the API — ${total} call${total === 1 ? "" : "s"} ${period}`
        }
      />
    </Suspense>
  );
}
