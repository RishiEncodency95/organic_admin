"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Hourglass, IndianRupee, ListChecks, Loader2, PhoneCall, PieChart, Plus, RefreshCw, Timer, Users, Workflow } from "lucide-react";
import { KpiCard, PageHeader, PanelHeader, mutedText, outlineBtn, panel, primaryBtn, rowText, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import { CampaignStatusBadge, errorText, rupees } from "@/components/calling/callingUi";
import { BulkCapacityCard, OUTCOME_BAR, OUTCOME_HELP, clock, minutesText } from "@/components/calling/bulkUi";
import { callingApi, type BulkOverview } from "@/lib/callingApi";

/*
 * AI Calling → Bulk Calling → Overview (5 Dec 2026): every list at a glance — how many have been called and how many are
 * left, how many picked up, how long a call takes, what it has cost, how long the rest will take, and what the calls came
 * to (booked, interested, a call back, not interested…). Refreshes by itself while a list is calling.
 */
export default function BulkOverviewPage() {
  const [listId, setListId] = useState("");
  const [data, setData] = useState<BulkOverview | null>(null);
  const [all, setAll] = useState<BulkOverview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    callingApi.bulk
      .overview(listId)
      .then((d) => {
        setData(d);
        if (!listId) setAll(d);
        setError("");
      })
      .catch((e) => setError(errorText(e, "Couldn't load Bulk Calling.")))
      .finally(() => setLoading(false));
  }, [listId]);
  useEffect(() => {
    load();
  }, [load]);
  // Calling now: it refreshes by itself
  const running = Boolean(data?.lists.running);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [running, load]);

  const t = data?.totals;
  const lists = (all ?? data)?.perList ?? [];
  const outcomeTotal = data?.outcomes.reduce((n, o) => n + o.count, 0) || 0;

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] pb-[16px] text-[#0f172a]">
      <PageHeader icon={PieChart} title="Bulk Calling — Overview" sub="Every calling list at a glance: called, left, picked up, time, cost and what the calls came to">
        <select
          value={listId}
          onChange={(e) => {
            setLoading(true);
            setListId(e.target.value);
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
            load();
          }}
          className={outlineBtn}
        >
          {loading ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <RefreshCw className="h-[12px] w-[12px]" />} Refresh
        </button>
        <Link href="/calling/bulk/flow" className={outlineBtn}>
          <Workflow className="h-[12px] w-[12px]" /> How it works
        </Link>
        <Link href="/calling/campaigns" className={primaryBtn}>
          <Plus className="h-[12px] w-[12px]" /> New list
        </Link>
      </PageHeader>

      {error ? (
        <p className="rounded-[8px] border border-[#fecaca] bg-[#fef2f2] p-[12px] text-[10px] font-semibold text-[#b91c1c]">{error}</p>
      ) : !data || !t ? (
        <p className={`flex items-center gap-2 p-[12px] ${mutedText}`}>
          <Loader2 className="h-[12px] w-[12px] animate-spin" /> Loading…
        </p>
      ) : (
        <div className="space-y-[12px]">
          {running && (
            <p className="flex items-center gap-[6px] rounded-[7px] border border-[#bbf7d0] bg-[#f0fdf4] px-[10px] py-[6px] text-[9px] font-semibold text-[#166534]">
              <span className="h-[7px] w-[7px] animate-pulse rounded-full bg-[#22c55e]" />
              {data.lists.running} {data.lists.running === 1 ? "list is" : "lists are"} calling now — this page refreshes every 15 seconds.
            </p>
          )}

          <div className="grid grid-cols-2 gap-[10px] md:grid-cols-4 xl:grid-cols-8">
            <KpiCard size="sm" title="Lists" value={listId ? 1 : data.lists.total} icon={ListChecks} tone="navy" footer={`${data.lists.running} calling · ${data.lists.completed} done`} href="/calling/campaigns" />
            <KpiCard size="sm" title="People" value={t.people} icon={Users} tone="navy" footer={`${t.called} called`} />
            <KpiCard size="sm" title="Still to call" value={t.remaining} icon={Hourglass} tone="blue" footer={t.people ? `${Math.round((t.remaining / t.people) * 100)}% left` : "—"} />
            <KpiCard size="sm" title="Calls placed" value={t.calls} icon={PhoneCall} tone="navy" footer={`${t.notAnswered} not picked up`} href="/calling/bulk/calls" />
            <KpiCard size="sm" title="Picked up" value={t.answered} icon={CheckCircle2} tone="green" footer={t.calls ? `${Math.round((t.answered / t.calls) * 100)}% of calls` : "—"} />
            <KpiCard size="sm" title="Avg call" value={clock(t.averageSeconds)} icon={Timer} tone="orange" footer={`${Math.round(t.talkSeconds / 60)} min talked`} />
            <KpiCard size="sm" title="Time left" value={minutesText(t.etaMinutes)} icon={Clock} tone="blue" footer="at the lists' calls at a time" />
            <KpiCard size="sm" title="Cost" value={rupees(t.costInr)} icon={IndianRupee} tone="red" footer={`${rupees(t.averageCostInr)} a call · line + AI`} />
          </div>

          <div className="grid gap-[12px] xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            {/* What the calls came to */}
            <div className={panel}>
              <PanelHeader icon={PieChart} title="What the calls came to" sub="Click one to see those calls" link={{ href: "/calling/bulk/calls", label: "All results" }} />
              <div className="space-y-[7px] p-[14px]">
                {data.outcomes.length ? (
                  data.outcomes.map((o) => {
                    const pct = outcomeTotal ? Math.round((o.count / outcomeTotal) * 100) : 0;
                    return (
                      <Link key={o.key} href={o.key === "pending" ? "/calling/campaigns" : `/calling/bulk/calls?outcome=${o.key}${listId ? `&list=${listId}` : ""}`} className="block rounded-[6px] p-[4px] transition hover:bg-[#f8fafc]" title={OUTCOME_HELP[o.key]}>
                        <div className="mb-[3px] flex items-center justify-between text-[9px]">
                          <span className="font-semibold text-[#0f172a]">{o.label}</span>
                          <span className="font-bold text-[#15633a]">
                            {o.count} <span className="font-normal text-[#94a3b8]">· {pct}%</span>
                          </span>
                        </div>
                        <div className="h-[7px] overflow-hidden rounded-full bg-[#f1f5f9]">
                          <div className={`h-full rounded-full ${OUTCOME_BAR[o.key] || "bg-[#94a3b8]"}`} style={{ width: `${Math.max(2, pct)}%` }} />
                        </div>
                      </Link>
                    );
                  })
                ) : (
                  <p className={mutedText}>No calls yet. Upload a list and start it: results show here as the calls end.</p>
                )}
              </div>
            </div>

            <BulkCapacityCard data={data} />
          </div>

          {/* Each list */}
          <div className={panel}>
            <PanelHeader icon={ListChecks} title="Calling lists" sub="Progress of each list" link={{ href: "/calling/campaigns", label: "Manage lists" }} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-left">
                <thead>
                  <tr className={theadRow}>
                    {["List", "Status", "Progress", "Picked up", "Avg call", "Cost", "Time left", "At a time"].map((h) => (
                      <th key={h} className={th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className={tbody}>
                  {(data.perList.length ? data.perList : []).map((l) => {
                    const pct = l.people ? Math.round((l.called / l.people) * 100) : 0;
                    return (
                      <tr key={l._id} className={tr}>
                        <td className="px-[12px] py-[8px]">
                          <Link href={`/calling/campaigns/${l._id}`} className={`${rowText} hover:underline`}>
                            {l.name}
                          </Link>
                          <p className={mutedText}>{l.window} IST</p>
                        </td>
                        <td className="px-[12px] py-[8px]">
                          <CampaignStatusBadge status={l.status} />
                        </td>
                        <td className="min-w-[170px] px-[12px] py-[8px]">
                          <div className="mb-[3px] flex justify-between text-[8px] font-semibold text-[#334155]">
                            <span>
                              {l.called} / {l.people} called
                            </span>
                            <span>{pct}%</span>
                          </div>
                          <div className="h-[6px] overflow-hidden rounded-full bg-[#f1f5f9]">
                            <div className="h-full rounded-full bg-[#15633a]" style={{ width: `${pct}%` }} />
                          </div>
                          <p className={`mt-[2px] ${mutedText}`}>{l.remaining} left</p>
                        </td>
                        <td className={`px-[12px] py-[8px] ${rowText}`}>
                          {l.answered} / {l.calls}
                        </td>
                        <td className={`px-[12px] py-[8px] ${rowText}`}>{clock(l.averageSeconds)}</td>
                        <td className={`px-[12px] py-[8px] ${rowText}`}>{rupees(l.costInr)}</td>
                        <td className={`px-[12px] py-[8px] ${rowText}`}>{l.status === "completed" || l.status === "cancelled" ? "—" : minutesText(l.etaMinutes)}</td>
                        <td className={`px-[12px] py-[8px] ${rowText}`}>{l.maxParallel}</td>
                      </tr>
                    );
                  })}
                  {!data.perList.length && (
                    <tr>
                      <td colSpan={8} className={`px-[12px] py-[14px] text-center ${mutedText}`}>
                        No calling lists yet. <Link href="/calling/campaigns" className="font-semibold text-[#2563eb] hover:underline">Upload the first one</Link>.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
