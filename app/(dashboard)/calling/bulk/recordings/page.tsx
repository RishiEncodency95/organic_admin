"use client";

import { useEffect, useState } from "react";
import { Eye, Loader2, Mic, RefreshCw } from "lucide-react";
import Pager from "@/components/ui/Pager";
import { PageHeader, mutedText, outlineBtn, panel, rowText } from "@/components/chatbot/chatbotTheme";
import { CallDetailModal, RecordingPlayer, dateTime, errorText, phone } from "@/components/calling/callingUi";
import { OutcomeBadge, clock } from "@/components/calling/bulkUi";
import { callingApi, type BulkCallsPage, type BulkOverview } from "@/lib/callingApi";

/*
 * AI Calling → Bulk Calling → Recordings (5 Dec 2026): the recordings of the bulk calls only — each with who it was,
 * the list, what the call came to and Organic Mitra's summary; play it here, or open the whole call.
 */
export default function BulkRecordingsPage() {
  const [listId, setListId] = useState("");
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
      .calls({ campaignId: listId, recorded: true, page })
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load the recordings.")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [listId, page, reload]);

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] pb-[16px] text-[#0f172a]">
      <PageHeader icon={Mic} title="Bulk Calling — Recordings" sub="Listen to the bulk calls: who it was, the list, what the call came to and Organic Mitra's summary">
        <select
          value={listId}
          onChange={(e) => {
            setLoading(true);
            setListId(e.target.value);
            setPage(1);
          }}
          className="h-[30px] max-w-[220px] rounded-[7px] border border-[#e2e8f0] bg-white px-[8px] text-[9.5px] font-semibold text-[#15633a] outline-none"
          aria-label="Which list"
        >
          <option value="">All lists</option>
          {lists.map((l) => (
            <option key={l._id} value={l._id}>
              {l.name}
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
      </PageHeader>

      {error && <p className="mb-[10px] rounded-[8px] border border-[#fecaca] bg-[#fef2f2] p-[12px] text-[10px] font-semibold text-[#b91c1c]">{error}</p>}

      <div className="grid gap-[10px] lg:grid-cols-2">
        {(data?.calls ?? []).map((c) => (
          <div key={c._id} className={`${panel} p-[12px]`}>
            <div className="mb-[6px] flex flex-wrap items-start justify-between gap-[8px]">
              <div className="min-w-0">
                <p className={rowText}>
                  {c.name || "—"} <span className="font-normal text-[#64748b]">· {phone(c.phone)}</span>
                </p>
                <p className={mutedText}>
                  {c.list} · {dateTime(c.at)} · talked {clock(c.durationSec)}
                </p>
              </div>
              <div className="flex items-center gap-[6px]">
                <OutcomeBadge outcome={c.disposition} label={c.outcome} />
                <button type="button" onClick={() => setOpenCall(c._id)} className={outlineBtn} title="Open the whole call">
                  <Eye className="h-[11px] w-[11px]" /> Call
                </button>
              </div>
            </div>
            {c.summary && <p className="mb-[8px] line-clamp-3 text-[8.5px] leading-[1.5] text-[#334155]">{c.summary}</p>}
            <RecordingPlayer call={{ _id: c._id, recording: c.recording ? { durationSec: c.recordingSec || c.durationSec, at: c.at } : null, createdAt: c.at, customer: c.phone, recordingDeletedAt: undefined }} />
          </div>
        ))}
      </div>
      {data && !data.calls.length && <p className={`rounded-[8px] bg-[#f8fafc] p-[14px] text-center ${mutedText}`}>No recordings of bulk calls yet (Calling Settings → Record calls).</p>}
      {data && data.pages > 1 && (
        <div className="mt-[10px] flex items-center justify-between text-[8px]">
          <span className="font-semibold text-[#5f6a7c]">
            {data.total} recordings · page {data.page} of {data.pages}
          </span>
          <Pager page={data.page} pages={data.pages} onPage={setPage} />
        </div>
      )}
      <CallDetailModal id={openCall} onClose={() => setOpenCall(null)} />
    </div>
  );
}
