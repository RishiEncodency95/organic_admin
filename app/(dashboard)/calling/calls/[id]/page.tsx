"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import CallOverview from "@/components/calling/CallOverview";
import { errorText } from "@/components/calling/callingUi";
import { callingApi, type CallDetail } from "@/lib/callingApi";

/*
 * AI Calling → a call's page (from Call Details, Inbound / Outbound Calls, Call Recordings and Calling Overview): its
 * details, summary and conclusion, who talked, the WhatsApp sent after it, its activity, recording and what was said.
 * Just after a call has ended it looks again every few seconds until the summary and WhatsApp are in.
 */
export default function CallPage() {
  const { id } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<CallDetail | null>(null);
  // When it was loaded: a call that ended shortly before is still getting its summary and WhatsApp
  const [loadedAt, setLoadedAt] = useState(0);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState(-1);
  const refreshing = loadedKey !== reloadKey;

  useEffect(() => {
    let cancelled = false;
    callingApi
      .get(id)
      .then((d) => {
        if (cancelled) return;
        setDetail(d);
        setLoadedAt(Date.now());
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "The call couldn't be loaded.")))
      .finally(() => !cancelled && setLoadedKey(reloadKey));
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  // Ended a moment ago (or still going on): its summary and WhatsApp follow in a few seconds
  const call = detail?.call;
  const justEnded = !!call && call.status === "completed" && !call.whatsapp && loadedAt - new Date(call.endedAt || call.updatedAt).getTime() < 120000;
  const pending = !!call && (["queued", "ringing", "in-progress"].includes(call.status) || justEnded);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setReloadKey((k) => k + 1), 6000);
    return () => clearTimeout(timer);
  }, [pending, loadedKey]);

  if (error && !detail) return <p className="m-[16px] rounded-[6px] border border-[#ef9a9a] bg-[#ffebee] px-[10px] py-[8px] text-[10px] font-semibold text-[#c62828]">{error}</p>;
  if (!detail)
    return (
      <div className="flex items-center gap-2 p-[24px] text-[10px] font-semibold text-[#334155]">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading the call…
      </div>
    );
  return (
    <CallOverview
      detail={detail}
      onChange={(next) => setDetail((d) => (d ? { ...d, call: { ...d.call, ...next } } : d))}
      onRefresh={() => setReloadKey((k) => k + 1)}
      refreshing={refreshing}
      justEnded={justEnded}
    />
  );
}
