"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock, Download, Eye, ListChecks, Loader2, Pause, PhoneMissed, PhoneOff, Play, Settings2, Square, Trash2, Users } from "lucide-react";
import Pager from "@/components/ui/Pager";
import { KpiCard, PageHeader, PanelHeader, actionBtn, mutedText, outlineBtn, panel, primaryBtn, ringShadow, rowText, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import {
  CONTACT_STATUS,
  CallDetailModal,
  CampaignStatusBadge,
  ContactStatusBadge,
  Notice,
  ProgressBar,
  confirmAction,
  dateTime,
  errorText,
  phone,
  progressOf,
  toast,
} from "@/components/calling/callingUi";
import { callingApi, type CampaignDetail, type ContactStatus, type NumberOption, type VoiceAgentView } from "@/lib/callingApi";

/*
 * One bulk-calling list: its progress, settings and people — each person's status, tries and last call (its details,
 * recording and what was said open in a window); start / pause / stop, and the results as CSV.
 */

const FILTERS: { label: string; value: ContactStatus | "" }[] = [
  { label: "Everyone", value: "" },
  ...(Object.keys(CONTACT_STATUS) as ContactStatus[]).map((s) => ({ label: CONTACT_STATUS[s].label, value: s })),
];

export default function CampaignPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [status, setStatus] = useState<ContactStatus | "">("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [data, setData] = useState<CampaignDetail | null>(null);
  const [error, setError] = useState("");
  const [agents, setAgents] = useState<VoiceAgentView[]>([]);
  const [numbers, setNumbers] = useState<NumberOption[]>([]);
  const [openCall, setOpenCall] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const queryKey = [id, status, page, reloadKey].join("|");
  const [loadedKey, setLoadedKey] = useState("");
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    let cancelled = false;
    callingApi.campaigns
      .get(id, { page, status })
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load this list.")))
      .finally(() => !cancelled && setLoadedKey(queryKey));
    return () => {
      cancelled = true;
    };
  }, [id, status, page, queryKey]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([callingApi.agents.list().catch(() => ({ agents: [] as VoiceAgentView[] })), callingApi.telephony.numbers().catch(() => ({ numbers: [] as NumberOption[] }))]).then(
      ([a, n]) => {
        if (cancelled) return;
        setAgents(a.agents);
        setNumbers(n.numbers);
      }
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const c = data?.campaign?._id === id ? data.campaign : undefined;
  // Calling now: the list refreshes by itself
  useEffect(() => {
    if (c?.status !== "running") return;
    const timer = setInterval(() => setReloadKey((k) => k + 1), 8000);
    return () => clearInterval(timer);
  }, [c?.status]);

  const act = async (action: "start" | "resume" | "pause" | "cancel") => {
    if (action === "cancel" && !(await confirmAction({ title: "Stop this list?", text: "No more calls go out from it. It can't be started again.", confirm: "Stop list", danger: true }))) return;
    setActing(true);
    try {
      setData(await callingApi.campaigns.action(id, action));
      toast("success", action === "pause" ? "List paused" : action === "cancel" ? "List stopped" : "Calling started — within the list's hours");
    } catch (e) {
      toast("error", errorText(e, "That didn't work"));
    } finally {
      setActing(false);
    }
  };

  const remove = async () => {
    if (!(await confirmAction({ title: `Delete ${c?.name}?`, text: "The list and its results are deleted; the calls stay in Call Details.", confirm: "Delete", danger: true }))) return;
    try {
      await callingApi.campaigns.remove(id);
      toast("success", "List deleted");
      router.push("/calling/campaigns");
    } catch (e) {
      toast("error", errorText(e, "Couldn't delete it"));
    }
  };

  const exportCsv = () =>
    c && void callingApi.campaigns.exportCsv(id, `${c.name.replace(/[^\w-]+/g, "-").slice(0, 60) || "calls"}.csv`).catch((e) => toast("error", errorText(e, "Export failed")));

  const p = c ? progressOf(c) : null;
  const show = (s: ContactStatus) => {
    setStatus(s);
    setPage(1);
  };
  const agent = agents.find((a) => a._id === c?.agentId);
  const number = numbers.find((n) => n._id === c?.numberId);

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={ListChecks} title={c?.name || "Calling list"} sub={c ? `${c.total} people · created ${dateTime(c.createdAt)}${c.createdBy ? ` by ${c.createdBy}` : ""}` : error || "Loading…"}>
        <Link href="/calling/campaigns" className={outlineBtn}>
          <ArrowLeft className="h-[12px] w-[12px]" /> All lists
        </Link>
        {c && (
          <>
            <button type="button" onClick={exportCsv} className={outlineBtn}>
              <Download className="h-[12px] w-[12px]" /> Export results
            </button>
            {c.status !== "running" && (
              <button type="button" onClick={remove} className={outlineBtn}>
                <Trash2 className="h-[12px] w-[12px]" /> Delete
              </button>
            )}
            {(c.status === "running" || c.status === "paused" || c.status === "draft") && (
              <button type="button" onClick={() => act("cancel")} disabled={acting} className={outlineBtn}>
                <Square className="h-[12px] w-[12px]" /> Stop
              </button>
            )}
            {c.status === "running" ? (
              <button type="button" onClick={() => act("pause")} disabled={acting} className={primaryBtn}>
                {acting ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Pause className="h-[12px] w-[12px]" />} Pause
              </button>
            ) : c.status === "draft" || c.status === "paused" ? (
              <button type="button" onClick={() => act(c.status === "draft" ? "start" : "resume")} disabled={acting} className={primaryBtn}>
                {acting ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Play className="h-[12px] w-[12px]" />} {c.status === "draft" ? "Start calling" : "Resume"}
              </button>
            ) : null}
          </>
        )}
      </PageHeader>

      {error && !c && <Notice tone="red">{error}</Notice>}
      {!c && !error && (
        <div className={`flex items-center gap-2 py-6 ${rowText}`}>
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      )}

      {c && p && (
        <div className="space-y-[12px] pb-[16px]">
          <div className="grid grid-cols-2 gap-[10px] md:grid-cols-3 xl:grid-cols-6">
            <KpiCard title="People" value={c.total} icon={Users} tone="navy" />
            <KpiCard title="Answered" value={p.answered} icon={CheckCircle2} tone="green" onClick={() => show("answered")} active={status === "answered"} />
            <KpiCard title="No answer / busy" value={p.unanswered} icon={PhoneMissed} tone="orange" onClick={() => show("no-answer")} active={status === "no-answer"} />
            <KpiCard title="Failed" value={p.failed} icon={PhoneOff} tone="red" onClick={() => show("failed")} active={status === "failed"} />
            <KpiCard title="Waiting" value={c.counts.pending || 0} icon={Clock} tone="blue" onClick={() => show("pending")} active={status === "pending"} />
            <KpiCard title="Done" value={`${p.pct}%`} icon={ListChecks} tone="navy" />
          </div>

          <section className={panel} style={ringShadow}>
            <PanelHeader icon={Settings2} title="List" sub={<CampaignStatusBadge status={c.status} />} />
            <div className="grid gap-[10px] p-[12px] md:grid-cols-[minmax(0,1.3fr)_repeat(4,minmax(0,1fr))]">
              <div className="min-w-0">
                <p className={mutedText}>Progress</p>
                <ProgressBar c={c} />
              </div>
              <div className="min-w-0">
                <p className={mutedText}>Agent</p>
                <p className={`truncate ${rowText}`}>{agent?.name || `${agents.find((a) => a.isDefault)?.name || "Organic Mitra"} (default)`}</p>
              </div>
              <div className="min-w-0">
                <p className={mutedText}>Calls from</p>
                <p className={`truncate ${rowText}`}>{number ? phone(number.number) : "Default caller number"}</p>
              </div>
              <div className="min-w-0">
                <p className={mutedText}>Calling hours (IST)</p>
                <p className={rowText}>
                  {c.windowStart} – {c.windowEnd} · {c.maxParallel} at a time
                </p>
              </div>
              <div className="min-w-0">
                <p className={mutedText}>When unanswered</p>
                <p className={rowText}>{c.retries ? `${c.retries} more ${c.retries === 1 ? "try" : "tries"}, ${c.retryGapMinutes} min apart` : "Not tried again"}</p>
              </div>
              {c.purpose && (
                <div className="min-w-0 md:col-span-5">
                  <p className={mutedText}>Why the agent is calling</p>
                  <p className={rowText}>{c.purpose}</p>
                </div>
              )}
            </div>
            {c.status === "running" && (
              <div className="border-t border-[#f0f0ec] px-[12px] py-[7px]">
                <p className={mutedText}>Calls go out only between {c.windowStart} and {c.windowEnd} IST; outside those hours the list waits.</p>
              </div>
            )}
          </section>

          <section className={panel} style={ringShadow}>
            <PanelHeader icon={Users} title="People" sub={`${data?.total || 0}${status ? ` ${CONTACT_STATUS[status].label.toLowerCase()}` : ""}`} link={{ href: `/calling/calls?campaign=${id}`, label: "These calls in Call Details" }} />
            <div className="flex flex-wrap gap-[4px] border-b border-[#f0f0ec] px-[12px] py-[7px]">
              {FILTERS.map((f) => (
                <button
                  key={f.label}
                  type="button"
                  onClick={() => {
                    setStatus(f.value);
                    setPage(1);
                  }}
                  className={`rounded-[5px] px-[9px] py-[4px] text-[8.5px] font-semibold transition ${
                    status === f.value ? "bg-[#15633a] text-white" : "border border-[#e2e8e4] bg-white text-[#334155] hover:border-[#166b40]/40"
                  }`}
                >
                  {f.label}
                  {f.value && c.counts[f.value] ? ` (${c.counts[f.value]})` : ""}
                </button>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-left">
                <thead>
                  <tr className={theadRow}>
                    <th className={th}>Name</th>
                    <th className={th}>Mobile</th>
                    <th className={th}>Status</th>
                    <th className={th}>Tries</th>
                    <th className={th}>Next try</th>
                    <th className={th}>Notes</th>
                    <th className={`${th} text-right`}>Last call</th>
                  </tr>
                </thead>
                <tbody className={tbody}>
                  {(data?.contacts || []).length === 0 && (
                    <tr>
                      <td colSpan={7} className={`px-[12px] py-[18px] text-center ${mutedText}`}>
                        {loading ? "Loading…" : "Nobody here."}
                      </td>
                    </tr>
                  )}
                  {(data?.contacts || []).map((person) => (
                    <tr key={person._id} className={tr}>
                      <td className={`px-[12px] py-[7px] ${rowText}`}>{person.name || <span className={mutedText}>—</span>}</td>
                      <td className={`whitespace-nowrap px-[12px] py-[7px] font-mono ${rowText}`}>{phone(person.phone)}</td>
                      <td className="px-[12px] py-[7px]">
                        <ContactStatusBadge status={person.status} />
                        {person.lastResult && person.status === "failed" && <p className={`mt-[2px] max-w-[180px] truncate ${mutedText}`}>{person.lastResult}</p>}
                      </td>
                      <td className={`px-[12px] py-[7px] ${rowText}`}>{person.attempts || 0}</td>
                      <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`}>{person.status === "pending" && person.nextAttemptAt ? dateTime(person.nextAttemptAt) : "—"}</td>
                      <td className="max-w-[220px] px-[12px] py-[7px]">
                        <p className={`truncate ${mutedText}`} title={person.notes || ""}>
                          {person.notes || "—"}
                        </p>
                      </td>
                      <td className="px-[12px] py-[7px] text-right">
                        {person.lastCallId ? (
                          <button type="button" onClick={() => setOpenCall(person.lastCallId!)} className={actionBtn("blue")}>
                            <Eye className="h-[12px] w-[12px]" /> View
                          </button>
                        ) : (
                          <span className={mutedText}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(data?.pages || 1) > 1 && (
              <div className="border-t border-[#e2e8e4] px-[12px] py-[8px]">
                <Pager page={page} pages={data?.pages || 1} onPage={setPage} />
              </div>
            )}
          </section>
        </div>
      )}

      <CallDetailModal id={openCall} onClose={() => setOpenCall(null)} />
    </div>
  );
}
