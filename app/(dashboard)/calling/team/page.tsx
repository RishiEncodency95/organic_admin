"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Timer,
  Loader2,
  Network,
  Pencil,
  PhoneForwarded,
  Plus,
  RefreshCw,
  Route,
  Search,
  Trash2,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import {
  BADGE,
  KpiCard,
  PageHeader,
  PanelHeader,
  badge,
  iconBtn,
  mutedText,
  outlineBtn,
  panel,
  primaryBtn,
  ringShadow,
  rowText,
  searchInput,
  tbody,
  th,
  theadRow,
} from "@/components/chatbot/chatbotTheme";
import {
  FormField,
  Notice,
  Toggle,
  confirmAction,
  errorText,
  inputCls,
  phone as prettyPhone,
  selectCls,
  textareaCls,
  toast,
} from "@/components/calling/callingUi";
import {
  CALL_LEVEL_LABEL,
  CALL_LEVEL_ORDER,
  inTeamLevel,
  teamApi,
  type CallLevel,
  type CallTeamInput,
  type CallTeamMemberInput,
  type CallTeamMemberView,
  type CallTeamView,
  type RouteLink,
  type TransferTeamResponse,
} from "@/lib/callingApi";
import { LEVEL_TONE } from "@/components/calling/teamLevels";
import TransferSettingsModal from "@/components/calling/TransferSettingsModal";

/*
 * AI Calling → Transfer Team: the people calls are handed to, and their teams. A transfer rings them level by level —
 * the team's Tier 1, Tier 2, Tier 3, its HOD, then the Super HOD and the Admin — the next one when someone is busy or
 * doesn't pick up (the caller waits on hold with music meanwhile). Organic Mitra picks the team from what the call is about.
 */

const emptyMember = (teamId = ""): CallTeamMemberInput => ({
  name: "",
  designation: "",
  phone: "",
  email: "",
  level: "tier1",
  teamId: teamId || null,
  reportsTo: null,
  handles: [],
  onDuty: true,
  order: 0,
  notes: "",
});
const emptyTeam = (): CallTeamInput => ({
  name: "",
  description: "",
  handles: [],
  color: "",
  order: 0,
});
const words = (v: string) =>
  v
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);

export default function TransferTeamPage() {
  const [data, setData] = useState<TransferTeamResponse | null>(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState("");
  const [memberForm, setMemberForm] = useState<{
    id?: string;
    value: CallTeamMemberInput;
  } | null>(null);
  const [teamForm, setTeamForm] = useState<{
    id?: string;
    value: CallTeamInput;
    handlesText: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  // Transfer Settings: how long each level rings, the pause before the next, and the flow
  const [ringOpen, setRingOpen] = useState(false);
  // Test the route: who a call about this would ring
  const [topic, setTopic] = useState("");
  const [routeTeam, setRouteTeam] = useState("");
  const [route, setRoute] = useState<RouteLink[] | null>(null);
  const [routing, setRouting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    teamApi
      .get()
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
      })
      .catch(
        (e) =>
          !cancelled &&
          setError(errorText(e, "Couldn't load the Transfer Team.")),
      );
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const teams = useMemo(() => data?.teams ?? [], [data]);
  const members = useMemo(() => data?.members ?? [], [data]);
  const teamName = (id?: string | null) =>
    teams.find((t) => t._id === id)?.name || "";
  const memberName = (id?: string | null) =>
    members.find((m) => m._id === id)?.name || "";
  const reload = () => setReloadKey((k) => k + 1);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...members]
      .filter(
        (m) =>
          !teamFilter ||
          (teamFilter === "none" ? !m.teamId : m.teamId === teamFilter),
      )
      .filter(
        (m) =>
          !q ||
          [m.name, m.designation, m.phone, ...(m.handles || [])].some((v) =>
            String(v || "")
              .toLowerCase()
              .includes(q),
          ),
      )
      .sort(
        (a, b) =>
          CALL_LEVEL_ORDER.indexOf(a.level) -
            CALL_LEVEL_ORDER.indexOf(b.level) ||
          (a.order || 0) - (b.order || 0) ||
          a.name.localeCompare(b.name),
      );
  }, [members, search, teamFilter]);

  const onDuty = members.filter((m) => m.onDuty).length;
  const heads = members.filter((m) => m.level === "hod").length;
  const above = members.filter(
    (m) =>
      m.level === "super_hod" ||
      m.level === "admin" ||
      m.level === "super_admin",
  ).length;

  const saveMember = async () => {
    if (!memberForm) return;
    setSaving(true);
    try {
      const v = {
        ...memberForm.value,
        teamId: inTeamLevel(memberForm.value.level)
          ? memberForm.value.teamId || null
          : null,
      };
      if (memberForm.id) await teamApi.saveMember(memberForm.id, v);
      else await teamApi.addMember(v);
      toast("success", memberForm.id ? "Saved" : "Person added");
      setMemberForm(null);
      reload();
    } catch (e) {
      toast("error", errorText(e, "Couldn't save"));
    } finally {
      setSaving(false);
    }
  };

  const saveTeam = async () => {
    if (!teamForm) return;
    setSaving(true);
    try {
      const v = { ...teamForm.value, handles: words(teamForm.handlesText) };
      if (teamForm.id) await teamApi.saveTeam(teamForm.id, v);
      else await teamApi.addTeam(v);
      toast("success", teamForm.id ? "Team saved" : "Team added");
      setTeamForm(null);
      reload();
    } catch (e) {
      toast("error", errorText(e, "Couldn't save the team"));
    } finally {
      setSaving(false);
    }
  };

  const removeMember = async (m: CallTeamMemberView) => {
    if (
      !(await confirmAction({
        title: `Remove ${m.name}?`,
        text: "Calls won't be handed to them any more.",
        confirm: "Remove",
        danger: true,
      }))
    )
      return;
    try {
      await teamApi.removeMember(m._id);
      toast("success", "Person removed");
      reload();
    } catch (e) {
      toast("error", errorText(e, "Couldn't remove"));
    }
  };

  const removeTeam = async (t: CallTeamView) => {
    if (
      !(await confirmAction({
        title: `Delete the team "${t.name}"?`,
        text: "Its people stay, without a team.",
        confirm: "Delete",
        danger: true,
      }))
    )
      return;
    try {
      await teamApi.removeTeam(t._id);
      toast("success", "Team deleted");
      reload();
    } catch (e) {
      toast("error", errorText(e, "Couldn't delete the team"));
    }
  };

  const toggleDuty = async (m: CallTeamMemberView, on: boolean) => {
    // Asked first (SweetAlert): calls start or stop coming to them
    const sure = await confirmAction({
      title: on ? `${m.name} on duty?` : `${m.name} off duty?`,
      text: on
        ? `Transferred calls will ring ${m.name} again, in their turn (${CALL_LEVEL_LABEL[m.level]}).`
        : `Transferred calls will skip ${m.name} until they are on duty again.`,
      confirm: on ? "Yes, on duty" : "Yes, off duty",
      danger: !on,
    });
    if (!sure) return;
    setData((d) =>
      d
        ? {
            ...d,
            members: d.members.map((x) =>
              x._id === m._id ? { ...x, onDuty: on } : x,
            ),
          }
        : d,
    );
    try {
      await teamApi.saveMember(m._id, { onDuty: on });
    } catch (e) {
      toast("error", errorText(e, "Couldn't change it"));
      reload();
    }
  };

  const testRoute = async () => {
    setRouting(true);
    try {
      setRoute((await teamApi.route(topic, routeTeam)).chain);
    } catch (e) {
      toast("error", errorText(e, "Couldn't work out the route"));
    } finally {
      setRouting(false);
    }
  };

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader
        icon={PhoneForwarded}
        title="Transfer Team"
        sub="Who calls are handed to — level by level, the next one when someone is busy"
      >
        <button
          type="button"
          onClick={reload}
          aria-label="Refresh"
          className={iconBtn}
        >
          <RefreshCw className="h-[13px] w-[13px]" />
        </button>
        <Link href="/calling/structure" className={outlineBtn}>
          <Network className="h-[12px] w-[12px]" /> Team Structure
        </Link>
        <button
          type="button"
          onClick={() => setRingOpen(true)}
          className={outlineBtn}
        >
          <Timer className="h-[12px] w-[12px]" /> Transfer Settings
        </button>
        <button
          type="button"
          onClick={() => setTeamForm({ value: emptyTeam(), handlesText: "" })}
          className={outlineBtn}
        >
          <Plus className="h-[12px] w-[12px]" /> Add team
        </button>
        <button
          type="button"
          onClick={() =>
            setMemberForm({
              value: emptyMember(
                teamFilter && teamFilter !== "none" ? teamFilter : "",
              ),
            })
          }
          className={primaryBtn}
        >
          <Plus className="h-[12px] w-[12px]" /> Add person
        </button>
      </PageHeader>

      {error && (
        <p className="mb-[10px] rounded-[6px] border border-[#ef9a9a] bg-[#ffebee] px-[10px] py-[6px] text-[8.5px] font-semibold text-[#c62828]">
          {error}
        </p>
      )}

      <div className="mb-[12px] grid grid-cols-2 gap-2 md:grid-cols-4">
        <KpiCard
          title="People"
          value={`${onDuty} / ${members.length}`}
          icon={UsersRound}
          tone="navy"
          footer="On duty / all"
          loading={!data}
        />
        <KpiCard
          title="Teams"
          value={teams.length}
          icon={Users}
          tone="orange"
          footer="Each with its own calls"
          loading={!data}
        />
        <KpiCard
          title="HODs"
          value={heads}
          icon={UsersRound}
          tone="blue"
          footer="Heads of the teams"
          loading={!data}
        />
        <KpiCard
          title="Super HOD & Above"
          value={above}
          icon={UsersRound}
          tone="red"
          footer="Above all teams"
          loading={!data}
        />
      </div>

      {/* How a transfer goes */}
      <section className={`${panel} mb-[14px]`} style={ringShadow}>
        <PanelHeader
          icon={Route}
          iconBg="bg-[#2f8a4c]"
          title="How a Transfer Goes"
          sub="Organic Mitra picks the team from what the call is about; then its people are rung in this order"
        />
        <div className="space-y-[10px] p-[14px]">
          <div className="flex flex-wrap items-center gap-[6px]">
            {CALL_LEVEL_ORDER.map((level, i) => (
              <span key={level} className="flex items-center gap-[6px]">
                <span
                  className={`${badge} ${BADGE[LEVEL_TONE[level]]} text-[9px]`}
                >
                  {i + 1}. {CALL_LEVEL_LABEL[level]}
                </span>
                {i < CALL_LEVEL_ORDER.length - 1 && (
                  <ArrowRight className="h-[12px] w-[12px] text-[#94a3b8]" />
                )}
              </span>
            ))}
          </div>
          <p className={mutedText}>
            Busy or not picking up (each level rings as long as Transfer
            Settings say, 30 seconds by default): the next one is rung, while
            the caller waits on hold with the music and Organic Mitra&apos;s
            &quot;please wait&quot; lines. After the last one it starts again
            from the first, until the hold time in Calling Settings is over;
            then a call back is noted. Several people on one level: the lower
            &quot;order&quot; first. Off duty: skipped.
          </p>
          {data && !onDuty && (
            <Notice tone="amber">
              No one is on duty here: transfers go to Calling Settings&apos;
              number
              {data.fallbackNumber
                ? ` (${prettyPhone(data.fallbackNumber)})`
                : " (none set: no transfers)"}
              .
            </Notice>
          )}
          {/* Test the route */}
          <div className="rounded-[7px] border border-[#e2e8e4] bg-[#fafafa] p-[10px]">
            <p className={`mb-[6px] ${rowText}`}>
              Test: who would a call about this ring?
            </p>
            <div className="flex flex-wrap items-center gap-[6px]">
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && testRoute()}
                placeholder="e.g. stall rates for a 9 sq m shell scheme"
                className={`${inputCls} max-w-[320px]`}
              />
              <select
                value={routeTeam}
                onChange={(e) => setRouteTeam(e.target.value)}
                className={`${selectCls} h-[34px]`}
              >
                <option value="">Team: from the words</option>
                {teams.map((t) => (
                  <option key={t._id} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={testRoute}
                disabled={routing}
                className={outlineBtn}
              >
                {routing ? (
                  <Loader2 className="h-[12px] w-[12px] animate-spin" />
                ) : (
                  <Route className="h-[12px] w-[12px]" />
                )}{" "}
                Show the order
              </button>
            </div>
            {route && (
              <ol className="mt-[8px] flex flex-wrap gap-[6px]">
                {route.length === 0 && (
                  <li className={mutedText}>
                    No one to ring: add people (on duty) or a number in Calling
                    Settings.
                  </li>
                )}
                {route.map((r, i) => (
                  <li
                    key={`${r.phone}-${i}`}
                    className="flex items-center gap-[5px] rounded-[6px] border border-[#e2e8e4] bg-white px-[8px] py-[4px] text-[9px]"
                  >
                    <span className="grid h-[16px] w-[16px] place-items-center rounded-full bg-[#15633a] text-[8px] font-bold text-white">
                      {i + 1}
                    </span>
                    <span className="font-semibold text-[#0f172a]">
                      {r.name || prettyPhone(r.phone)}
                    </span>
                    {r.name && (
                      <span
                        className={`${badge} ${BADGE[LEVEL_TONE[r.level]]}`}
                      >
                        {r.levelLabel}
                      </span>
                    )}
                    {r.team && <span className="text-[#64748b]">{r.team}</span>}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </section>

      {/* Teams */}
      <section className={`${panel} mb-[14px]`} style={ringShadow}>
        <PanelHeader
          icon={Users}
          title="Teams"
          sub="A call goes to the team whose words match what it is about (e.g. stall, booth, स्टॉल)"
        />
        <div className="grid gap-[8px] p-[14px] sm:grid-cols-2 xl:grid-cols-3">
          {teams.length === 0 && (
            <p className={mutedText}>
              No teams yet. Without teams, every call rings everyone on duty,
              level by level.
            </p>
          )}
          {teams.map((t) => {
            const people = members.filter((m) => m.teamId === t._id);
            const hod = people.find((m) => m.level === "hod");
            return (
              <div
                key={t._id}
                className="rounded-[7px] border border-[#e2e8e4] bg-[#fafafa] p-[10px]"
              >
                <div className="flex items-start justify-between gap-[6px]">
                  <div className="min-w-0">
                    <p className={rowText}>{t.name}</p>
                    {t.description && (
                      <p className={mutedText}>{t.description}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-[4px]">
                    <button
                      type="button"
                      onClick={() =>
                        setTeamForm({
                          id: t._id,
                          value: { ...t },
                          handlesText: (t.handles || []).join(", "),
                        })
                      }
                      className={iconBtn}
                      aria-label="Edit team"
                    >
                      <Pencil className="h-[11px] w-[11px]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTeam(t)}
                      className={iconBtn}
                      aria-label="Delete team"
                    >
                      <Trash2 className="h-[11px] w-[11px]" />
                    </button>
                  </div>
                </div>
                <div className="mt-[6px] flex flex-wrap gap-[4px]">
                  {(t.handles || []).map((h) => (
                    <span key={h} className={`${badge} ${BADGE.grey}`}>
                      {h}
                    </span>
                  ))}
                </div>
                <p className={`mt-[6px] ${mutedText}`}>
                  HOD: <b>{hod?.name || "—"}</b> ·{" "}
                  {people.filter((m) => m.level !== "hod").length} in the team ·{" "}
                  <button
                    type="button"
                    onClick={() => setTeamFilter(t._id)}
                    className="font-bold text-[#15633a] hover:underline"
                  >
                    show people
                  </button>
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* People */}
      <section className={`${panel} mb-[16px]`} style={ringShadow}>
        <PanelHeader
          icon={UsersRound}
          title="People"
          sub={`${shown.length} of ${members.length}`}
        >
          <div className="flex items-center gap-[6px]">
            <div className="relative w-[200px]">
              <Search className="pointer-events-none absolute left-[9px] top-1/2 h-[12px] w-[12px] -translate-y-1/2 text-[#94a3b8]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, designation, number"
                className={searchInput}
              />
            </div>
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className={`${selectCls} h-[32px]`}
            >
              <option value="">All teams</option>
              {teams.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                </option>
              ))}
              <option value="none">No team</option>
            </select>
          </div>
        </PanelHeader>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr className={theadRow}>
                <th className={th}>Name</th>
                <th className={th}>Phone</th>
                <th className={th}>Level</th>
                <th className={th}>Team</th>
                <th className={th}>Reports to</th>
                <th className={th}>Takes calls about</th>
                <th className={th}>On duty</th>
                <th className={`${th} text-center`}>Action</th>
              </tr>
            </thead>
            <tbody className={tbody}>
              {!data && (
                <tr>
                  <td
                    colSpan={8}
                    className={`px-[12px] py-[14px] ${mutedText}`}
                  >
                    <Loader2 className="mr-1 inline h-[12px] w-[12px] animate-spin" />{" "}
                    Loading…
                  </td>
                </tr>
              )}
              {data && shown.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className={`px-[12px] py-[14px] ${mutedText}`}
                  >
                    No one here yet. Add the people calls should go to: Tier 1
                    first, then their seniors.
                  </td>
                </tr>
              )}
              {shown.map((m) => {
                const team = m.teamId
                  ? teams.find((t) => t._id === m.teamId)
                  : null;
                const boss =
                  m.level === "hod" ||
                  m.level === "super_hod" ||
                  m.level === "admin"
                    ? memberName(m.reportsTo)
                    : inTeamLevel(m.level)
                      ? members.find(
                          (x) =>
                            x.level === "hod" &&
                            x.teamId === m.teamId &&
                            x._id !== m._id,
                        )?.name
                      : "";
                return (
                  <tr key={m._id} className={m.onDuty ? "" : "bg-[#fff5f5]"}>
                    <td className="px-[12px] py-[7px]">
                      <p className={rowText}>{m.name}</p>
                      <p className={mutedText}>{m.designation || "—"}</p>
                    </td>
                    <td className={`px-[12px] py-[7px] ${rowText}`}>
                      {prettyPhone(m.phone)}
                    </td>
                    <td className="px-[12px] py-[7px]">
                      <span
                        className={`${badge} ${BADGE[LEVEL_TONE[m.level]]}`}
                      >
                        {CALL_LEVEL_LABEL[m.level]}
                      </span>
                    </td>
                    <td className={`px-[12px] py-[7px] ${mutedText}`}>
                      {team?.name || (inTeamLevel(m.level) ? "—" : "All teams")}
                    </td>
                    <td className={`px-[12px] py-[7px] ${mutedText}`}>
                      {boss || "—"}
                    </td>
                    <td className={`px-[12px] py-[7px] ${mutedText}`}>
                      {[
                        ...(team?.handles || []).slice(0, 3),
                        ...(m.handles || []),
                      ].join(", ") || "—"}
                    </td>
                    <td className="px-[12px] py-[7px]">
                      {/* On / off duty: a switch, confirmed first */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={m.onDuty}
                        aria-label={m.onDuty ? "On duty" : "Off duty"}
                        onClick={() => toggleDuty(m, !m.onDuty)}
                        className="flex items-center gap-[6px]"
                      >
                        <span
                          className={`relative h-[18px] w-[32px] rounded-full transition ${m.onDuty ? "bg-[#23714a]" : "bg-[#ef4444]"}`}
                        >
                          <span
                            className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-all ${m.onDuty ? "left-[16px]" : "left-[2px]"}`}
                          />
                        </span>
                        <span
                          className={`text-[8.5px] font-bold ${m.onDuty ? "text-[#23714a]" : "text-[#c62828]"}`}
                        >
                          {m.onDuty ? "On" : "Off"}
                        </span>
                      </button>
                    </td>
                    <td className="px-[12px] py-[7px]">
                      <div className="flex justify-center gap-[6px]">
                        <button
                          type="button"
                          onClick={() =>
                            setMemberForm({
                              id: m._id,
                              value: { ...emptyMember(), ...m },
                            })
                          }
                          title="Edit"
                          aria-label="Edit"
                          className="grid h-[28px] w-[28px] place-items-center rounded-[6px] border border-[#90caf9] bg-[#e3f2fd] text-[#1565c0] transition hover:bg-[#bbdefb]"
                        >
                          <Pencil className="h-[12px] w-[12px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeMember(m)}
                          title="Delete"
                          aria-label="Delete"
                          className="grid h-[28px] w-[28px] place-items-center rounded-[6px] border border-[#ef9a9a] bg-[#ffebee] text-[#c62828] transition hover:bg-[#ffcdd2]"
                        >
                          <Trash2 className="h-[12px] w-[12px]" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {ringOpen && (
        <TransferSettingsModal
          members={members}
          onClose={() => setRingOpen(false)}
        />
      )}

      {/* A person */}
      {memberForm && (
        <Modal
          title={memberForm.id ? "Edit person" : "Add a person"}
          onClose={() => setMemberForm(null)}
          onSave={saveMember}
          saving={saving}
        >
          <div className="grid gap-[10px] sm:grid-cols-2">
            <FormField label="Name" required>
              <input
                value={memberForm.value.name}
                onChange={(e) =>
                  setMemberForm(
                    (f) =>
                      f && {
                        ...f,
                        value: { ...f.value, name: e.target.value },
                      },
                  )
                }
                className={inputCls}
              />
            </FormField>
            <FormField
              label="Designation"
              hint="e.g. Service Executive, Branch Manager"
            >
              <input
                value={memberForm.value.designation || ""}
                onChange={(e) =>
                  setMemberForm(
                    (f) =>
                      f && {
                        ...f,
                        value: { ...f.value, designation: e.target.value },
                      },
                  )
                }
                className={inputCls}
              />
            </FormField>
            <FormField
              label="Phone"
              required
              hint="10-digit mobile, or with country code"
            >
              <input
                value={memberForm.value.phone}
                inputMode="tel"
                onChange={(e) =>
                  setMemberForm(
                    (f) =>
                      f && {
                        ...f,
                        value: { ...f.value, phone: e.target.value },
                      },
                  )
                }
                className={inputCls}
              />
            </FormField>
            <FormField label="Email">
              <input
                value={memberForm.value.email || ""}
                onChange={(e) =>
                  setMemberForm(
                    (f) =>
                      f && {
                        ...f,
                        value: { ...f.value, email: e.target.value },
                      },
                  )
                }
                className={inputCls}
              />
            </FormField>
            <FormField label="Level" hint="Tier 1 is rung first; Admin last">
              <select
                value={memberForm.value.level}
                onChange={(e) =>
                  setMemberForm(
                    (f) =>
                      f && {
                        ...f,
                        value: {
                          ...f.value,
                          level: e.target.value as CallLevel,
                        },
                      },
                  )
                }
                className={`${selectCls} h-[34px] w-full`}
              >
                {CALL_LEVEL_ORDER.map((l) => (
                  <option key={l} value={l}>
                    {CALL_LEVEL_LABEL[l]}
                  </option>
                ))}
              </select>
            </FormField>
            {inTeamLevel(memberForm.value.level) ? (
              <FormField
                label={
                  memberForm.value.level === "hod" ? "Heads the team" : "Team"
                }
                hint={
                  teams.length
                    ? undefined
                    : "No teams yet: save this person, then use “Add team” at the top and edit them to pick it"
                }
              >
                <select
                  value={memberForm.value.teamId || ""}
                  onChange={(e) =>
                    setMemberForm(
                      (f) =>
                        f && {
                          ...f,
                          value: { ...f.value, teamId: e.target.value || null },
                        },
                    )
                  }
                  className={`${selectCls} h-[34px] w-full`}
                >
                  <option value="">No team</option>
                  {teams.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </FormField>
            ) : (
              <div />
            )}
            {(memberForm.value.level === "hod" ||
              memberForm.value.level === "super_hod" ||
              memberForm.value.level === "admin") && (
              <FormField
                label="Reports to"
                hint={
                  memberForm.value.level === "hod"
                    ? "Their Super HOD (rung first after them)"
                    : memberForm.value.level === "super_hod"
                      ? "The Admin"
                      : "The Super Admin"
                }
              >
                <select
                  value={memberForm.value.reportsTo || ""}
                  onChange={(e) =>
                    setMemberForm(
                      (f) =>
                        f && {
                          ...f,
                          value: {
                            ...f.value,
                            reportsTo: e.target.value || null,
                          },
                        },
                    )
                  }
                  className={`${selectCls} h-[34px] w-full`}
                >
                  <option value="">—</option>
                  {members
                    .filter(
                      (m) =>
                        (memberForm.value.level === "hod"
                          ? m.level === "super_hod"
                          : memberForm.value.level === "super_hod"
                            ? m.level === "admin"
                            : m.level === "super_admin") &&
                        m._id !== memberForm.id,
                    )
                    .map((m) => (
                      <option key={m._id} value={m._id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </FormField>
            )}
            <FormField
              label="Order within the level"
              hint="Lower is rung first"
            >
              <input
                type="number"
                value={memberForm.value.order || 0}
                onChange={(e) =>
                  setMemberForm(
                    (f) =>
                      f && {
                        ...f,
                        value: { ...f.value, order: Number(e.target.value) },
                      },
                  )
                }
                className={inputCls}
              />
            </FormField>
            <FormField
              label="Also takes calls about"
              hint="Comma separated, besides the team's (e.g. sponsorship, NRI)"
            >
              <input
                value={(memberForm.value.handles || []).join(", ")}
                onChange={(e) =>
                  setMemberForm(
                    (f) =>
                      f && {
                        ...f,
                        value: {
                          ...f.value,
                          handles: e.target.value
                            .split(",")
                            .map((w) => w.trimStart()),
                        },
                      },
                  )
                }
                className={inputCls}
              />
            </FormField>
          </div>
          <div className="mt-[10px]">
            <Toggle
              checked={memberForm.value.onDuty}
              onChange={(v) =>
                setMemberForm(
                  (f) => f && { ...f, value: { ...f.value, onDuty: v } },
                )
              }
              label="On duty"
              sub="Off: on leave or away — calls skip them"
            />
          </div>
          <FormField label="Notes">
            <textarea
              value={memberForm.value.notes || ""}
              onChange={(e) =>
                setMemberForm(
                  (f) =>
                    f && { ...f, value: { ...f.value, notes: e.target.value } },
                )
              }
              rows={2}
              className={textareaCls}
            />
          </FormField>
        </Modal>
      )}

      {/* A team */}
      {teamForm && (
        <Modal
          title={teamForm.id ? `Edit ${teamName(teamForm.id)}` : "Add a team"}
          onClose={() => setTeamForm(null)}
          onSave={saveTeam}
          saving={saving}
        >
          <div className="grid gap-[10px]">
            <FormField
              label="Team name"
              required
              hint="e.g. Stall Booking, Buyer Registration, Sponsorship"
            >
              <input
                value={teamForm.value.name}
                onChange={(e) =>
                  setTeamForm(
                    (f) =>
                      f && {
                        ...f,
                        value: { ...f.value, name: e.target.value },
                      },
                  )
                }
                className={inputCls}
              />
            </FormField>
            <FormField label="What it handles">
              <input
                value={teamForm.value.description || ""}
                onChange={(e) =>
                  setTeamForm(
                    (f) =>
                      f && {
                        ...f,
                        value: { ...f.value, description: e.target.value },
                      },
                  )
                }
                className={inputCls}
              />
            </FormField>
            <FormField
              label="Words that send a call here"
              hint="Comma separated, in English and Hindi — e.g. stall, booth, space, स्टॉल, बूथ"
            >
              <input
                value={teamForm.handlesText}
                onChange={(e) =>
                  setTeamForm((f) => f && { ...f, handlesText: e.target.value })
                }
                className={inputCls}
              />
            </FormField>
            <FormField
              label="Order"
              hint="Teams are listed (and matched) in this order"
            >
              <input
                type="number"
                value={teamForm.value.order || 0}
                onChange={(e) =>
                  setTeamForm(
                    (f) =>
                      f && {
                        ...f,
                        value: { ...f.value, order: Number(e.target.value) },
                      },
                  )
                }
                className={inputCls}
              />
            </FormField>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({
  title,
  children,
  onClose,
  onSave,
  saving,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-[16px]"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-[620px] overflow-y-auto rounded-[10px] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e2e8e4] px-[16px] py-[10px]">
          <p className="text-[12px] font-bold text-[#15633a]">{title}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={iconBtn}
          >
            <X className="h-[12px] w-[12px]" />
          </button>
        </div>
        <div className="space-y-[10px] p-[16px]">{children}</div>
        <div className="flex justify-end gap-[6px] border-t border-[#e2e8e4] px-[16px] py-[10px]">
          <button type="button" onClick={onClose} className={outlineBtn}>
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className={primaryBtn}
          >
            {saving && <Loader2 className="h-[12px] w-[12px] animate-spin" />}{" "}
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
