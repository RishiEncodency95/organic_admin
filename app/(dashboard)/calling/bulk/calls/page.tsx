"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ClipboardList, Loader2, Mic, RefreshCw } from "lucide-react";
import Pager from "@/components/ui/Pager";
import { PageHeader, mutedText, outlineBtn, panel, rowText, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import { CallDetailModal, dateTime, errorText, phone, rupees } from "@/components/calling/callingUi";
import { OutcomeBadge, clock } from "@/components/calling/bulkUi";
import { callingApi, type BulkCallsPage, type BulkOverview } from "@/lib/callingApi";

/*
 * AI Calling → Bulk Calling → Call Results (5 Dec 2026): every call from the calling lists — who, which list, what it came
 * to (booked, interested, a call back, follow-up, not interested, wrong number…), how long, what it cost, Organic Mitra's summary
 * and the next step. A row opens the call: its conversation, details and recording.
 */
function BulkCallsInner() {
  const params = useSearchParams();
  const [listId, setListId] = useState(params.get("list") || "");
  const [outcome, setOutcome] = useState(params.get("outcome") || "");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<BulkCallsPage | null>(null);
  const [lists, setLists] = useState<BulkOverview["perList"]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [openCall, setOpenCall] = useState<string | null>(null);

  useEffect(() => {
    callingApi.bulk
      .overview()
      .then((d) => setLists(d.perList))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    let cancelled = false;
    callingApi.bulk
      .calls({ campaignId: listId, outcome, page })
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load the calls.")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [listId, outcome, page, reload]);

  const select = "h-[30px] max-w-[220px] rounded-[7px] border border-[#e2e8f0] bg-white px-[8px] text-[9.5px] font-semibold text-[#15633a] outline-none";

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] pb-[16px] text-[#0f172a]">
      <PageHeader icon={ClipboardList} title="Bulk Calling — Call Results" sub="Every bulk call: what it came to, how long, the cost, Organic Mitra's summary and its recording">
        <select
          value={listId}
          onChange={(e) => {
            setLoading(true);
            setListId(e.target.value);
            setPage(1);
          }}
          className={select}
          aria-label="Which list"
        >
          <option value="">All lists</option>
          {lists.map((l) => (
            <option key={l._id} value={l._id}>
              {l.name}
            </option>
          ))}
        </select>
        <select
          value={outcome}
          onChange={(e) => {
            setLoading(true);
            setOutcome(e.target.value);
            setPage(1);
          }}
          className={select}
          aria-label="What the call came to"
        >
          <option value="">Every outcome</option>
          {(data?.outcomes ?? []).filter((o) => o.key !== "pending").map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setReload((n) => n + 1);
          }}
          className={outlineBtn}
        >
          {loading ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <RefreshCw className="h-[12px] w-[12px]" />} Refresh
        </button>
        <Link href="/calling/bulk/recordings" className={outlineBtn}>
          <Mic className="h-[12px] w-[12px]" /> Recordings
        </Link>
      </PageHeader>

      {error && <p className="mb-[10px] rounded-[8px] border border-[#fecaca] bg-[#fef2f2] p-[12px] text-[10px] font-semibold text-[#b91c1c]">{error}</p>}

      <div className={panel}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] border-collapse text-left">
            <thead>
              <tr className={theadRow}>
                {["When", "Person", "List", "Outcome", "Talked", "Cost", "Summary & next step", "Recording"].map((h) => (
                  <th key={h} className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={tbody}>
              {(data?.calls ?? []).map((c) => (
                <tr key={c._id} className={`${tr} cursor-pointer`} onClick={() => setOpenCall(c._id)}>
                  <td className="whitespace-nowrap px-[12px] py-[8px]">
                    <span className={rowText}>{dateTime(c.at)}</span>
                  </td>
                  <td className="px-[12px] py-[8px]">
                    <span className={`block ${rowText}`}>{c.name || "—"}</span>
                    <span className={mutedText}>{phone(c.phone)}</span>
                  </td>
                  <td className={`max-w-[160px] truncate px-[12px] py-[8px] ${rowText}`} title={c.list}>
                    {c.list}
                  </td>
                  <td className="px-[12px] py-[8px]">
                    <OutcomeBadge outcome={c.disposition} label={c.outcome} />
                  </td>
                  <td className={`whitespace-nowrap px-[12px] py-[8px] ${rowText}`}>{clock(c.durationSec)}</td>
                  <td className={`whitespace-nowrap px-[12px] py-[8px] ${rowText}`}>{rupees(c.costInr)}</td>
                  <td className="max-w-[360px] px-[12px] py-[8px]">
                    <p className="line-clamp-2 text-[8.5px] leading-[1.45] text-[#334155]">{c.summary || <span className="text-[#94a3b8]">No summary (not picked up)</span>}</p>
                    {c.nextStep && <p className="mt-[2px] line-clamp-1 text-[8px] font-semibold text-[#c2410c]">Next: {c.nextStep}</p>}
                  </td>
                  <td className="px-[12px] py-[8px]">
                    {c.recording ? (
                      <span className="inline-flex items-center gap-[4px] text-[8.5px] font-semibold text-[#15633a]">
                        <Mic className="h-[11px] w-[11px]" /> {clock(c.recordingSec || c.durationSec)}
                      </span>
                    ) : (
                      <span className={mutedText}>—</span>
                    )}
                  </td>
                </tr>
              ))}
              {data && !data.calls.length && (
                <tr>
                  <td colSpan={8} className={`px-[12px] py-[16px] text-center ${mutedText}`}>
                    No calls here yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {data && data.pages > 1 && (
          <div className="flex items-center justify-between border-t border-[#e2e8e4] bg-[#fafafa] px-[12px] py-[8px] text-[8px]">
            <span className="font-semibold text-[#5f6a7c]">
              {data.total} calls · page {data.page} of {data.pages}
            </span>
            <Pager page={data.page} pages={data.pages} onPage={setPage} />
          </div>
        )}
      </div>
      <CallDetailModal id={openCall} onClose={() => setOpenCall(null)} />
    </div>
  );
}

export default function BulkCallsPage() {
  return (
    <Suspense fallback={null}>
      <BulkCallsInner />
    </Suspense>
  );
}
