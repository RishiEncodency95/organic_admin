"use client";

import { useEffect, useState } from "react";
import { BarChart3, Bot, CheckCircle2, Clock3, Hash, IndianRupee, PhoneCall, RefreshCw, SunMedium } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { resolveRange, type RangeKey } from "@/components/chatbot/DateRangeFilter";
import { KpiCard, PageHeader, PanelHeader, iconBtn, mutedText, panel, ringShadow, rowText, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import { Notice, errorText, rupees } from "@/components/calling/callingUi";
import { callingApi, type CallingOverview, type CallingReports, type ReportRow } from "@/lib/callingApi";

/*
 * Calling Reports — the calls of a period by agent, by number, by type and by hour of the day (IST): how many,
 * answered, minutes and Plivo's cost (in rupees at each call's day's rate).
 */

const RANGES = [
  { label: "Today", key: "today" },
  { label: "Last 7 Days", key: "7d" },
  { label: "Last 30 Days", key: "30d" },
  { label: "All Time", key: "all" },
] as const satisfies readonly { label: string; key: RangeKey }[];

const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;

function ReportTable({ rows, first }: { rows: ReportRow[]; first: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[460px] text-left">
        <thead>
          <tr className={theadRow}>
            <th className={th}>{first}</th>
            <th className={`${th} text-right`}>Calls</th>
            <th className={`${th} text-right`}>Answered</th>
            <th className={`${th} text-right`}>Minutes</th>
            <th className={`${th} text-right`}>Cost (₹)</th>
          </tr>
        </thead>
        <tbody className={tbody}>
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className={`px-[12px] py-[14px] text-center ${mutedText}`}>
                No calls in this period.
              </td>
            </tr>
          )}
          {rows.map((r) => (
            <tr key={`${r.id}-${r.label}`} className={tr}>
              <td className={`max-w-[220px] truncate px-[12px] py-[7px] ${rowText}`}>{r.label}</td>
              <td className={`px-[12px] py-[7px] text-right ${rowText}`}>{r.calls}</td>
              <td className={`px-[12px] py-[7px] text-right ${rowText}`}>
                {r.answered} <span className={mutedText}>({r.calls ? Math.round((r.answered / r.calls) * 100) : 0}%)</span>
              </td>
              <td className={`px-[12px] py-[7px] text-right ${rowText}`}>{r.minutes}</td>
              <td className={`px-[12px] py-[7px] text-right ${rowText}`} title={`$${r.cost.toFixed(4)}`}>
                {rupees(r.costInr)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CallingReportsPage() {
  const [range, setRange] = useState<RangeKey>("30d");
  const [reloadKey, setReloadKey] = useState(0);
  const queryKey = `${range}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState("");
  const [data, setData] = useState<{ reports: CallingReports; overview: CallingOverview } | null>(null);
  const [error, setError] = useState("");
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    let cancelled = false;
    const q = resolveRange({ key: range });
    Promise.all([callingApi.reports(q), callingApi.overview(q)])
      .then(([reports, overview]) => {
        if (cancelled) return;
        setData({ reports, overview });
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load the reports.")))
      .finally(() => !cancelled && setLoadedKey(queryKey));
    return () => {
      cancelled = true;
    };
  }, [range, queryKey]);

  const o = data?.overview;
  const hours = (data?.reports.byHour || []).filter((h) => h.hour >= 7 && h.hour <= 22).map((h) => ({ hour: hourLabel(h.hour), Calls: h.calls, Answered: h.answered }));
  const busiest = [...(data?.reports.byHour || [])].sort((a, b) => b.calls - a.calls)[0];

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={BarChart3} title="Calling Reports" sub="Calls by agent, number and hour of the day">
        <div className="flex items-center gap-[2px] rounded-[6px] border border-[#e2e8e4] bg-[#fafafa] p-[3px]" style={ringShadow}>
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRange(r.key)}
              className={`whitespace-nowrap rounded-[5px] px-[9px] py-[4px] text-[8.5px] font-semibold transition ${
                range === r.key ? "bg-[#15633a] text-white shadow-[0_3px_8px_rgba(21,99,58,0.25)]" : "text-[#334155] hover:bg-white"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setReloadKey((k) => k + 1)} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
        </button>
      </PageHeader>

      {error && (
        <div className="mb-[10px]">
          <Notice tone="red">{error}</Notice>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <KpiCard title="Calls" value={o ? String(o.calls) : "—"} icon={PhoneCall} tone="navy" loading={loading && !o} />
        <KpiCard title="Answered" value={o ? `${o.calls ? Math.round((o.answered / o.calls) * 100) : 0}%` : "—"} icon={CheckCircle2} tone="green" loading={loading && !o} />
        <KpiCard title="Minutes" value={o ? String(o.minutes) : "—"} icon={Clock3} tone="blue" loading={loading && !o} />
        <KpiCard
          title="Call Cost (₹)"
          value={o ? rupees(o.cost.inr) : "—"}
          icon={IndianRupee}
          tone="orange"
          footer={o ? `$${o.cost.amount.toFixed(2)} · 1 USD = ₹${(o.cost.rate || 0).toFixed(2)}` : undefined}
          loading={loading && !o}
        />
        <KpiCard title="Busiest Hour" value={busiest?.calls ? hourLabel(busiest.hour) : "—"} icon={SunMedium} tone="red" loading={loading && !o} />
      </div>

      <section className={`${panel} mt-[14px]`} style={ringShadow}>
        <PanelHeader icon={SunMedium} iconBg="bg-[#2f8a4c]" title="Calls by Hour" sub="IST, 7 AM – 10 PM" />
        <div className="h-[220px] px-[10px] pb-[6px] pt-[10px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hours} margin={{ top: 10, right: 14, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#eef0f4" vertical={false} />
              <XAxis dataKey="hour" tick={{ fontSize: 10, fill: "#68758d" }} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#68758d" }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
              <Bar dataKey="Calls" fill="#166b40" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Answered" fill="#23714a" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="mb-[16px] mt-[14px] grid gap-[14px] xl:grid-cols-2">
        <section className={panel} style={ringShadow}>
          <PanelHeader icon={Bot} title="By Agent" />
          <ReportTable rows={data?.reports.byAgent || []} first="Agent" />
        </section>
        <section className={panel} style={ringShadow}>
          <PanelHeader icon={Hash} iconBg="bg-[#23714a]" title="By Number" />
          <ReportTable rows={data?.reports.byNumber || []} first="Number" />
        </section>
        <section className={`${panel} xl:col-span-2`} style={ringShadow}>
          <PanelHeader icon={PhoneCall} iconBg="bg-[#2f8a4c]" title="By Type" />
          <ReportTable rows={data?.reports.byDirection || []} first="Type" />
        </section>
      </div>
    </div>
  );
}
