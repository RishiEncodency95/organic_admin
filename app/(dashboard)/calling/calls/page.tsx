"use client";

import { Suspense } from "react";
import { PhoneCall } from "lucide-react";
import CallsList from "@/components/calling/CallsList";

/*
 * Call Details — every phone call (incoming and outgoing): who, when, how long, how it ended; the call's details,
 * recording and what was said open in a window.
 */
export default function CallLogsPage() {
  return (
    <Suspense fallback={null}>
      <CallsList icon={PhoneCall} title="Call Details" sub={(total, period) => `Every phone call, incoming and outgoing — open one for all its details (talk, recording, summary, WhatsApp, cost) — ${total} call${total === 1 ? "" : "s"} ${period}`} />
    </Suspense>
  );
}
