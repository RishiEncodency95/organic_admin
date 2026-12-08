"use client";

import {
  useEffect,
  useMemo,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  Crown,
  GitBranch,
  Headset,
  Loader2,
  Network,
  PhoneCall,
  PhoneForwarded,
  RefreshCw,
  Shield,
  ShieldCheck,
  UserCog,
  UserRound,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import {
  KpiCard,
  PageHeader,
  PanelHeader,
  iconBtn,
  outlineBtn,
  panel,
  ringShadow,
} from "@/components/chatbot/chatbotTheme";
import {
  confirmAction,
  errorText,
  phone as prettyPhone,
  toast,
} from "@/components/calling/callingUi";
import {
  CALL_LEVEL_LABEL,
  teamApi,
  type CallLevel,
  type CallTeamMemberView,
  type CallTeamView,
  type TransferTeamResponse,
} from "@/lib/callingApi";

/*
 * AI Calling → Team Structure: who is under whom, drawn as an architecture diagram on a dark canvas — the Super Admin
 * at the top, the Admin and the Super HOD side by side, each team's HOD, and the team's Tier 1, 2 and 3 as branches.
 * A transfer climbs it from Tier 1 to the top. The dot on a person switches them on / off duty; a tier's people can be
 * dragged to another tier (or team).
 */

// Each level: its glow colour, its heading and its icon
const LEVEL: Record<
  CallLevel,
  { color: string; title: string; icon: LucideIcon }
> = {
  super_admin: { color: "#f59e0b", title: "Super Admin", icon: Crown },
  admin: { color: "#38bdf8", title: "Admin", icon: ShieldCheck },
  super_hod: { color: "#f87171", title: "Super HOD", icon: Shield },
  hod: { color: "#fb923c", title: "HOD", icon: UserCog },
  tier1: { color: "#4ade80", title: "Tier 1", icon: Headset },
  tier2: { color: "#60a5fa", title: "Tier 2", icon: Users },
  tier3: { color: "#c084fc", title: "Tier 3", icon: UsersRound },
};
const LINE = "bg-white/35";
const TIERS = ["tier1", "tier2", "tier3"] as const;
type Tier = (typeof TIERS)[number];
const isTier = (level: CallLevel): level is Tier =>
  (TIERS as readonly string[]).includes(level);

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** A line down with an arrow at its end */
const Arrow = ({ dashed }: { dashed?: boolean }) => (
  <span className="flex flex-col items-center">
    <span
      className={`h-[16px] w-0 border-l ${dashed ? "border-dashed border-white/45" : "border-white/35"}`}
    />
    <span className="h-0 w-0 border-x-[4px] border-t-[5px] border-x-transparent border-t-white/55" />
  </span>
);

/** Things side by side, joined to the line above (a bar across, an arrow to each) and/or merged into one line below */
function Row({
  items,
  up,
  down,
}: {
  items: { key: string; node: ReactNode }[];
  up?: boolean;
  down?: boolean;
}) {
  return (
    <div className="flex items-start justify-center">
      {items.map((item, i) => (
        <div
          key={item.key}
          className={`relative flex flex-col items-center px-[10px] ${down ? "pb-[16px]" : ""}`}
        >
          {up && (
            <>
              {i > 0 && (
                <span className={`absolute left-0 top-0 h-px w-1/2 ${LINE}`} />
              )}
              {i < items.length - 1 && (
                <span className={`absolute right-0 top-0 h-px w-1/2 ${LINE}`} />
              )}
              <Arrow />
            </>
          )}
          {item.node}
          {down && (
            <>
              {i > 0 && (
                <span
                  className={`absolute bottom-0 left-0 h-px w-1/2 ${LINE}`}
                />
              )}
              {i < items.length - 1 && (
                <span
                  className={`absolute bottom-0 right-0 h-px w-1/2 ${LINE}`}
                />
              )}
              <span
                className={`absolute bottom-0 left-1/2 h-[16px] w-px ${LINE}`}
              />
            </>
          )}
        </div>
      ))}
    </div>
  );
}

/** A section's heading: its icon and its name in the level's colour */
function Heading({ level, label }: { level: CallLevel; label?: string }) {
  const { color, title, icon: Icon } = LEVEL[level];
  return (
    <p
      className="mb-[6px] flex items-center justify-center gap-[5px] text-[9px] font-bold uppercase tracking-[0.16em]"
      style={{ color }}
    >
      <Icon
        className="h-[13px] w-[13px]"
        style={{ filter: `drop-shadow(0 0 4px ${color})` }}
      />
      {label || title}
    </p>
  );
}

/** One person: a glowing tile with their initials, the duty dot, the name and designation (number on hover) */
function Node({
  m,
  onDuty,
  draggable,
}: {
  m: CallTeamMemberView;
  onDuty: (m: CallTeamMemberView) => void;
  draggable?: boolean;
}) {
  const { color } = LEVEL[m.level];
  return (
    <div
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", m._id);
        e.dataTransfer.effectAllowed = "move";
      }}
      title={`${m.name} · ${m.designation || CALL_LEVEL_LABEL[m.level]} · ${prettyPhone(m.phone)} · ${m.onDuty ? "on duty" : "off duty"}${draggable ? " · drag to another tier" : ""}`}
      className={`flex w-[66px] flex-col items-center ${draggable ? "cursor-grab active:cursor-grabbing" : ""} ${m.onDuty ? "" : "opacity-55"}`}
    >
      <div
        className="relative grid h-[36px] w-[36px] place-items-center rounded-[10px] border text-[11px] font-bold"
        style={{
          color,
          borderColor: `${color}99`,
          background: `${color}1f`,
          boxShadow: `0 0 14px -2px ${color}88`,
        }}
      >
        {initials(m.name) || <UserRound className="h-[14px] w-[14px]" />}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDuty(m);
          }}
          aria-label={
            m.onDuty ? "On duty (click: off duty)" : "Off duty (click: on duty)"
          }
          className={`absolute -right-[5px] -top-[5px] h-[11px] w-[11px] rounded-full ring-2 ring-[#07080c] transition hover:scale-125 ${
            m.onDuty ? "bg-[#22c55e] shadow-[0_0_6px_#22c55e]" : "bg-[#ef4444]"
          }`}
        />
      </div>
      <p className="mt-[4px] w-full truncate text-center text-[9px] font-semibold text-white">
        {m.name}
      </p>
      <p className="w-full truncate text-center text-[7.5px] text-white/45">
        {m.designation || CALL_LEVEL_LABEL[m.level]}
      </p>
    </div>
  );
}

const Nodes = ({
  people,
  onDuty,
}: {
  people: CallTeamMemberView[];
  onDuty: (m: CallTeamMemberView) => void;
}) => (
  <div className="flex justify-center gap-[6px]">
    {people.map((m) => (
      <Node key={m._id} m={m} onDuty={onDuty} />
    ))}
  </div>
);

/** A tier of a team: its people, and a place to drop someone from another tier */
function TierDrop({
  level,
  people,
  onDuty,
  onDrop,
}: {
  level: Tier;
  people: CallTeamMemberView[];
  onDuty: (m: CallTeamMemberView) => void;
  onDrop: (memberId: string) => void;
}) {
  const [over, setOver] = useState(false);
  const { color } = LEVEL[level];
  return (
    <div
      onDragOver={(e: DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e: DragEvent) => {
        e.preventDefault();
        setOver(false);
        const id = e.dataTransfer.getData("text/plain");
        if (id) onDrop(id);
      }}
      className="min-w-[150px] rounded-[10px] border border-dashed px-[8px] pb-[8px] pt-[6px] transition"
      style={{
        borderColor: over ? color : `${color}55`,
        background: over ? `${color}1a` : "rgba(255,255,255,0.02)",
      }}
    >
      <Heading
        level={level}
        label={`${LEVEL[level].title} · ${people.length}`}
      />
      {people.length ? (
        <div className="flex justify-center gap-[6px]">
          {people.map((m) => (
            <Node key={m._id} m={m} onDuty={onDuty} draggable />
          ))}
        </div>
      ) : (
        <p className="py-[8px] text-center text-[8px] italic text-white/35">
          Drop someone here
        </p>
      )}
    </div>
  );
}

export default function TeamStructurePage() {
  const [data, setData] = useState<TransferTeamResponse | null>(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    teamApi
      .get()
      .then((d) => !cancelled && (setData(d), setError("")))
      .catch(
        (e) =>
          !cancelled &&
          setError(errorText(e, "Couldn't load the team structure.")),
      );
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const patch = (id: string, change: Partial<CallTeamMemberView>) =>
    setData((d) =>
      d
        ? {
            ...d,
            members: d.members.map((x) =>
              x._id === id ? { ...x, ...change } : x,
            ),
          }
        : d,
    );

  // The duty dot: on duty ↔ off duty, asked first (SweetAlert)
  const toggleDuty = async (m: CallTeamMemberView) => {
    const on = !m.onDuty;
    const sure = await confirmAction({
      title: on ? `${m.name} on duty?` : `${m.name} off duty?`,
      text: on
        ? `Transferred calls will ring ${m.name} again, in their turn.`
        : `Transferred calls will skip ${m.name} until they are on duty again.`,
      confirm: on ? "Yes, on duty" : "Yes, off duty",
      danger: !on,
    });
    if (!sure) return;
    patch(m._id, { onDuty: on });
    try {
      await teamApi.saveMember(m._id, { onDuty: on });
      toast("success", `${m.name} is ${on ? "on duty" : "off duty"}`);
    } catch (e) {
      toast("error", errorText(e, "Couldn't change it"));
      setReloadKey((k) => k + 1);
    }
  };

  // Dragged to another tier (or another team's tier): moved there, asked first
  const moveTo = async (
    memberId: string,
    level: Tier,
    team: CallTeamView | null,
  ) => {
    const m = data?.members.find((x) => x._id === memberId);
    if (!m || (m.level === level && (m.teamId || null) === (team?._id || null)))
      return;
    if (!isTier(m.level)) {
      toast(
        "info",
        "Only Tier 1, 2 and 3 people can be dragged; change the others in Transfer Team",
      );
      return;
    }
    const where = `${CALL_LEVEL_LABEL[level]}${team && team._id !== m.teamId ? ` of ${team.name}` : ""}`;
    if (
      !(await confirmAction({
        title: `Move ${m.name} to ${where}?`,
        text: "Transfers ring them in that tier's turn from now on.",
        confirm: "Yes, move",
      }))
    )
      return;
    patch(m._id, { level, teamId: team?._id || null });
    try {
      const { _id, ...rest } = m;
      await teamApi.saveMember(_id, {
        ...rest,
        level,
        teamId: team?._id || null,
      });
      toast("success", `${m.name} moved to ${where}`);
    } catch (e) {
      toast("error", errorText(e, "Couldn't move them"));
      setReloadKey((k) => k + 1);
    }
  };

  const view = useMemo(() => {
    if (!data) return null;
    const { teams, members } = data;
    const of = (level: CallLevel) => members.filter((m) => m.level === level);
    const tiersOf = (team: CallTeamView | null) =>
      TIERS.map((level) => ({
        level,
        people: members.filter(
          (m) =>
            m.level === level && (team ? m.teamId === team._id : !m.teamId),
        ),
      }));
    const blocks = [
      ...teams.map((t) => ({
        key: t._id,
        team: t as CallTeamView | null,
        hod: members.find((m) => m.level === "hod" && m.teamId === t._id),
        tiers: tiersOf(t),
      })),
      ...(members.some((m) => !m.teamId && isTier(m.level))
        ? [
            {
              key: "none",
              team: null as CallTeamView | null,
              hod: undefined as CallTeamMemberView | undefined,
              tiers: tiersOf(null),
            },
          ]
        : []),
    ];
    const management = [
      ...(of("admin").length
        ? [{ level: "admin" as CallLevel, people: of("admin") }]
        : []),
      ...(of("super_hod").length
        ? [{ level: "super_hod" as CallLevel, people: of("super_hod") }]
        : []),
    ];
    return { superAdmins: of("super_admin"), management, blocks };
  }, [data]);

  const counts = useMemo(() => {
    const m = data?.members ?? [];
    return {
      teams: data?.teams.length ?? 0,
      top: m.filter((x) => x.level === "admin" || x.level === "super_admin")
        .length,
      supers: m.filter((x) => x.level === "super_hod").length,
      hods: m.filter((x) => x.level === "hod").length,
      inTeams: m.filter((x) => isTier(x.level)).length,
      onDuty: m.filter((x) => x.onDuty).length,
      all: m.length,
    };
  }, [data]);

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader
        icon={Network}
        title="Team Structure"
        sub="Who is under whom — drag a tier's people to move them, click the dot for duty"
      >
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          aria-label="Refresh"
          className={iconBtn}
        >
          <RefreshCw className="h-[13px] w-[13px]" />
        </button>
        <Link href="/calling/team" className={outlineBtn}>
          <PhoneForwarded className="h-[12px] w-[12px]" /> Transfer Team
        </Link>
      </PageHeader>

      {error && (
        <p className="mb-[10px] rounded-[6px] border border-[#ef9a9a] bg-[#ffebee] px-[10px] py-[6px] text-[8.5px] font-semibold text-[#c62828]">
          {error}
        </p>
      )}

      <div className="mb-[12px] grid grid-cols-2 gap-2 md:grid-cols-5">
        <KpiCard
          title="On duty"
          value={`${counts.onDuty} / ${counts.all}`}
          icon={UsersRound}
          tone="green"
          loading={!data}
        />
        <KpiCard
          title="Teams"
          value={counts.teams}
          icon={Users}
          tone="orange"
          loading={!data}
        />
        <KpiCard
          title="Super Admin & Admin"
          value={counts.top}
          icon={Crown}
          tone="navy"
          loading={!data}
        />
        <KpiCard
          title="Super HOD & HOD"
          value={`${counts.supers} + ${counts.hods}`}
          icon={ShieldCheck}
          tone="red"
          loading={!data}
        />
        <KpiCard
          title="In the teams"
          value={counts.inTeams}
          icon={UserRound}
          tone="blue"
          loading={!data}
        />
      </div>

      <section className={`${panel} mb-[16px]`} style={ringShadow}>
        <PanelHeader
          icon={GitBranch}
          title="Org Chart"
          sub="A transfer climbs it from Tier 1 to the top · green dot: on duty, red: off"
        />
        <div className="overflow-x-auto bg-[#07080c] bg-[radial-gradient(circle,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[length:16px_16px] px-[16px] py-[18px]">
          {!view ? (
            <p className="text-[9px] text-white/60">
              <Loader2 className="mr-1 inline h-[12px] w-[12px] animate-spin" />{" "}
              Loading…
            </p>
          ) : data && data.members.length === 0 ? (
            <p className="text-[9px] text-white/60">
              No one yet. Add teams and people in{" "}
              <Link
                href="/calling/team"
                className="font-bold text-[#fb923c] hover:underline"
              >
                Transfer Team
              </Link>
              .
            </p>
          ) : (
            <div className="mx-auto flex w-max min-w-full flex-col items-center">
              {/* Title, as on an architecture diagram */}
              <Network
                className="h-[22px] w-[22px] text-[#c084fc]"
                style={{ filter: "drop-shadow(0 0 6px #c084fc)" }}
              />
              <p className="mt-[4px] text-center text-[15px] font-extrabold uppercase leading-tight tracking-[0.08em] text-white">
                Bharat Organic Expo
              </p>
              <p className="text-center text-[10px] font-bold uppercase tracking-[0.22em] text-white/70">
                Call Team Architecture
              </p>
              <span className="mt-[8px] flex items-center gap-[5px] rounded-full border border-white/20 bg-white/5 px-[10px] py-[3px] text-[8.5px] font-semibold text-white/80">
                <PhoneCall className="h-[11px] w-[11px] text-[#4ade80]" /> A
                call Organic Mitra hands over
              </span>
              <Arrow />

              {/* The top */}
              {view.superAdmins.length > 0 && (
                <>
                  <Heading level="super_admin" />
                  <Nodes people={view.superAdmins} onDuty={toggleDuty} />
                  {(view.management.length > 0 || view.blocks.length > 0) && (
                    <span className={`h-[16px] w-px ${LINE}`} />
                  )}
                </>
              )}

              {/* The Admin and the Super HOD side by side */}
              {view.management.length > 0 && (
                <Row
                  up={view.superAdmins.length > 0}
                  down={view.blocks.length > 0}
                  items={view.management.map((g) => ({
                    key: g.level,
                    node: (
                      <div className="rounded-[10px] border border-white/10 bg-white/[0.03] px-[10px] pb-[8px] pt-[6px]">
                        <Heading level={g.level} />
                        <Nodes people={g.people} onDuty={toggleDuty} />
                      </div>
                    ),
                  }))}
                />
              )}

              {/* The teams: each HOD, then its Tier 1, 2 and 3 */}
              {view.blocks.length > 0 && (
                <>
                  {(view.superAdmins.length > 0 ||
                    view.management.length > 0) &&
                    view.blocks.length === 1 && <Arrow />}
                  <Row
                    up={view.blocks.length > 1}
                    items={view.blocks.map((b) => ({
                      key: b.key,
                      node: (
                        <div className="flex flex-col items-center">
                          <p className="mb-[6px] rounded-full border border-[#fb923c]/40 bg-[#fb923c]/10 px-[10px] py-[2px] text-[8.5px] font-bold uppercase tracking-[0.12em] text-[#fdba74]">
                            {b.team?.name || "Not in a team"}
                          </p>
                          {b.hod && (
                            <>
                              <Heading level="hod" />
                              <Node m={b.hod} onDuty={toggleDuty} />
                            </>
                          )}
                          <Arrow dashed />
                          <Row
                            up
                            items={b.tiers.map((t) => ({
                              key: t.level,
                              node: (
                                <TierDrop
                                  level={t.level}
                                  people={t.people}
                                  onDuty={toggleDuty}
                                  onDrop={(id) => moveTo(id, t.level, b.team)}
                                />
                              ),
                            }))}
                          />
                        </div>
                      ),
                    }))}
                  />
                </>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
