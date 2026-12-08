"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, Download, Eye, ListChecks, Pause, Play, Plus, RefreshCw, Trash2, Users, Workflow } from "lucide-react";
import { KpiCard, PageHeader, actionBtn, iconBtn, mutedText, panel, primaryBtn, ringShadow, rowText, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import { CampaignStatusBadge, Notice, ProgressBar, confirmAction, dateTime, errorText, progressOf, toast } from "@/components/calling/callingUi";
import NewCampaignModal from "@/components/calling/NewCampaignModal";
import { callingApi, type CampaignView, type VoiceAgentView } from "@/lib/callingApi";

/*
 * Bulk Calling — lists of people (uploaded from Excel / CSV) the agents call a few at a time, within each list's
 * calling hours, trying again when someone doesn't answer.
 */

export default function BulkCallingPage() {
  const router = useRouter();
  const [campaigns, setCampaigns] = useState<CampaignView[] | null>(null);
  const [agents, setAgents] = useState<VoiceAgentView[]>([]);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState(-1);
  const [creating, setCreating] = useState(false);
  const loading = loadedKey !== reloadKey;

  useEffect(() => {
    let cancelled = false;
    Promise.all([callingApi.campaigns.list(), callingApi.agents.list().catch(() => ({ agents: [] as VoiceAgentView[] }))])
      .then(([c, a]) => {
        if (cancelled) return;
        setCampaigns(c.campaigns);
        setAgents(a.agents);
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load the lists.")))
      .finally(() => !cancelled && setLoadedKey(reloadKey));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // A list calling now: its progress refreshes by itself
  const running = (campaigns || []).some((c) => c.status === "running");
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setReloadKey((k) => k + 1), 10000);
    return () => clearInterval(timer);
  }, [running]);

  const refresh = () => setReloadKey((k) => k + 1);
  const agentName = (id?: string) => agents.find((a) => a._id === id)?.name || `${agents.find((a) => a.isDefault)?.name || "Organic Mitra"} (default)`;

  const act = async (c: CampaignView, action: "start" | "resume" | "pause" | "cancel") => {
    if (action === "cancel" && !(await confirmAction({ title: `Stop ${c.name}?`, text: "No more calls go out from this list. It can't be started again.", confirm: "Stop list", danger: true }))) return;
    try {
      await callingApi.campaigns.action(c._id, action);
      toast("success", action === "pause" ? "List paused" : action === "cancel" ? "List stopped" : "Calling started — within the list's hours");
      refresh();
    } catch (e) {
      toast("error", errorText(e, "That didn't work"));
    }
  };

  const remove = async (c: CampaignView) => {
    if (!(await confirmAction({ title: `Delete ${c.name}?`, text: "The list and its results are deleted; the calls stay in Call Details.", confirm: "Delete", danger: true }))) return;
    try {
      await callingApi.campaigns.remove(c._id);
      toast("success", "List deleted");
      refresh();
    } catch (e) {
      toast("error", errorText(e, "Couldn't delete it"));
    }
  };

  const exportCsv = (c: CampaignView) =>
    void callingApi.campaigns.exportCsv(c._id, `${c.name.replace(/[^\w-]+/g, "-").slice(0, 60) || "calls"}.csv`).catch((e) => toast("error", errorText(e, "Export failed")));

  const all = campaigns || [];
  const totals = all.reduce(
    (t, c) => {
      const p = progressOf(c);
      return { people: t.people + c.total, waiting: t.waiting + p.waiting, answered: t.answered + p.answered };
    },
    { people: 0, waiting: 0, answered: 0 }
  );

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={ListChecks} title="Bulk Calling" sub="Lists of people the agents call one by one, within calling hours">
        <button type="button" onClick={refresh} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
        </button>
        <button type="button" onClick={() => setCreating(true)} className={primaryBtn}>
          <Plus className="h-[12px] w-[12px]" /> New list
        </button>
      </PageHeader>

      <div className="mb-[12px] grid grid-cols-2 gap-[10px] md:grid-cols-4">
        <KpiCard title="Lists" value={all.length} icon={ListChecks} tone="navy" loading={!campaigns} />
        <KpiCard title="Running now" value={all.filter((c) => c.status === "running").length} icon={Workflow} tone="blue" loading={!campaigns} />
        <KpiCard title="People waiting" value={totals.waiting} icon={Users} tone="orange" loading={!campaigns} />
        <KpiCard title="Answered" value={totals.answered} icon={CheckCircle2} tone="green" loading={!campaigns} />
      </div>

      {error && (
        <div className="mb-[10px]">
          <Notice tone="red">{error}</Notice>
        </div>
      )}

      <section className={`${panel} mb-[12px]`} style={ringShadow}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left">
            <thead>
              <tr className={theadRow}>
                <th className={th}>List</th>
                <th className={th}>Agent</th>
                <th className={th}>Status</th>
                <th className={th}>Progress</th>
                <th className={th}>Calling hours</th>
                <th className={`${th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className={tbody}>
              {all.length === 0 && (
                <tr>
                  <td colSpan={6} className={`px-[12px] py-[22px] text-center ${mutedText}`}>
                    {loading ? (
                      "Loading…"
                    ) : (
                      <>
                        No lists yet.{" "}
                        <button type="button" onClick={() => setCreating(true)} className="font-bold text-[#15633a] hover:underline">
                          Upload the first one
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              )}
              {all.map((c) => (
                <tr key={c._id} className={`${tr} cursor-pointer`} onClick={() => router.push(`/calling/campaigns/${c._id}`)}>
                  <td className="max-w-[240px] px-[12px] py-[8px]">
                    <p className={`truncate ${rowText}`}>{c.name}</p>
                    <p className={mutedText}>
                      {c.total} people · {dateTime(c.createdAt)}
                    </p>
                  </td>
                  <td className={`px-[12px] py-[8px] ${rowText}`}>{agentName(c.agentId)}</td>
                  <td className="px-[12px] py-[8px]">
                    <CampaignStatusBadge status={c.status} />
                  </td>
                  <td className="px-[12px] py-[8px]">
                    <ProgressBar c={c} />
                  </td>
                  <td className={`whitespace-nowrap px-[12px] py-[8px] ${rowText}`}>
                    {c.windowStart} – {c.windowEnd}
                    <p className={mutedText}>
                      {c.maxParallel} at a time · {c.retries ? `${c.retries} retr${c.retries === 1 ? "y" : "ies"}` : "no retry"}
                    </p>
                  </td>
                  <td className="px-[12px] py-[8px]" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-[6px]">
                      <Link href={`/calling/campaigns/${c._id}`} className={actionBtn("blue")}>
                        <Eye className="h-[12px] w-[12px]" /> View
                      </Link>
                      {(c.status === "draft" || c.status === "paused") && (
                        <button type="button" onClick={() => act(c, c.status === "draft" ? "start" : "resume")} className={actionBtn("green")}>
                          <Play className="h-[12px] w-[12px]" /> {c.status === "draft" ? "Start" : "Resume"}
                        </button>
                      )}
                      {c.status === "running" && (
                        <button type="button" onClick={() => act(c, "pause")} className={actionBtn("blue")}>
                          <Pause className="h-[12px] w-[12px]" /> Pause
                        </button>
                      )}
                      <button type="button" onClick={() => exportCsv(c)} className={actionBtn("blue")} aria-label="Export results">
                        <Download className="h-[12px] w-[12px]" />
                      </button>
                      {c.status !== "running" && (
                        <button type="button" onClick={() => remove(c)} className={actionBtn("red")} aria-label="Delete">
                          <Trash2 className="h-[12px] w-[12px]" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className={`mb-[16px] ${mutedText}`}>
        Calls go out only within each list&apos;s calling hours (IST) and only while it runs; someone who doesn&apos;t answer is tried again after the gap set. Call only people who asked
        Bharat Organic Expo for help or are customers (TRAI).
      </p>

      <NewCampaignModal open={creating} onClose={() => setCreating(false)} onCreated={(c) => router.push(`/calling/campaigns/${c._id}`)} />
    </div>
  );
}
