"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  Loader2,
  PhoneCall,
  PhoneOff,
  Timer,
  X,
} from "lucide-react";
import {
  BADGE,
  badge,
  iconBtn,
  mutedText,
  outlineBtn,
  primaryBtn,
  rowText,
} from "@/components/chatbot/chatbotTheme";
import {
  FormField,
  Toggle,
  errorText,
  selectCls,
  toast,
} from "@/components/calling/callingUi";
import { LEVEL_TONE } from "@/components/calling/teamLevels";
import {
  CALL_LEVEL_LABEL,
  CALL_LEVEL_ORDER,
  callingApi,
  type CallLevel,
  type CallTeamMemberView,
  type CallingSettingsView,
} from "@/lib/callingApi";

/*
 * Transfer Team → Transfer Settings: how long each level's phone rings before the call goes to the next one, the pause
 * before the next ring, and — from who is on duty now — when whose phone rings, until the hold time is over.
 */

const RING_CHOICES = [15, 20, 25, 30, 40, 45, 60, 90, 120];
const GAP_CHOICES = [3, 5, 8, 10, 15, 20, 30];
const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export default function TransferSettingsModal({
  members,
  onClose,
}: {
  members: CallTeamMemberView[];
  onClose: () => void;
}) {
  const [settings, setSettings] = useState<CallingSettingsView | null>(null);
  const [ring, setRing] = useState<Record<CallLevel, number>>(
    () =>
      Object.fromEntries(CALL_LEVEL_ORDER.map((l) => [l, 30])) as Record<
        CallLevel,
        number
      >,
  );
  const [gap, setGap] = useState(10);
  // They press 1 to take the call: voicemail (an iPhone that declines) never joins it, the next one is rung
  const [press, setPress] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    callingApi
      .settings()
      .then((r) => {
        setSettings(r.settings);
        if (r.settings.ringSeconds)
          setRing({ ...ring, ...r.settings.ringSeconds });
        if (r.settings.ringGapSeconds) setGap(r.settings.ringGapSeconds);
        setPress(r.settings.teamPressToJoin !== false);
      })
      .catch((e) => toast("error", errorText(e, "Couldn't load the settings")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  // Who is rung, in order (everyone on duty, level by level) and when, until the hold time is over
  const timeline = useMemo(() => {
    const chain = members
      .filter((m) => m.onDuty)
      .sort(
        (a, b) =>
          CALL_LEVEL_ORDER.indexOf(a.level) -
            CALL_LEVEL_ORDER.indexOf(b.level) ||
          (a.order || 0) - (b.order || 0) ||
          a.name.localeCompare(b.name),
      );
    const holdSeconds = (settings?.holdMinutes ?? 5) * 60;
    const rows: {
      at: number;
      m: CallTeamMemberView;
      ring: number;
      again: boolean;
    }[] = [];
    if (!chain.length) return { rows, end: 0, holdSeconds, chain };
    let t = 0;
    for (let i = 0; rows.length < 24; i++) {
      const m = chain[i % chain.length];
      rows.push({ at: t, m, ring: ring[m.level], again: i >= chain.length });
      t += ring[m.level] + gap;
      if (holdSeconds === 0 || t >= holdSeconds) break;
    }
    return { rows, end: t, holdSeconds, chain };
  }, [members, ring, gap, settings]);

  const save = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const { updatedAt: _u, updatedBy: _b, ...rest } = settings;
      void _u;
      void _b;
      await callingApi.saveSettings({
        ...rest,
        ringSeconds: ring,
        ringGapSeconds: gap,
        teamPressToJoin: press,
      });
      toast("success", "Transfer settings saved");
      onClose();
    } catch (e) {
      toast("error", errorText(e, "Couldn't save"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-[16px]"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-[860px] overflow-y-auto rounded-[10px] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e2e8e4] px-[16px] py-[10px]">
          <p className="flex items-center gap-[6px] text-[12px] font-bold text-[#15633a]">
            <Timer className="h-[14px] w-[14px] text-[#15633a]" /> Transfer
            Settings
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={iconBtn}
          >
            <X className="h-[12px] w-[12px]" />
          </button>
        </div>

        {!settings ? (
          <p className={`p-[16px] ${mutedText}`}>
            <Loader2 className="mr-1 inline h-[12px] w-[12px] animate-spin" />{" "}
            Loading…
          </p>
        ) : (
          <div className="grid gap-[16px] p-[16px] lg:grid-cols-[1fr_1.1fr]">
            {/* The ring time of each level, and the pause before the next one */}
            <div className="space-y-[10px]">
              <p className={rowText}>How long each level&apos;s phone rings</p>
              <p className={mutedText}>
                Not picked up in this time (or busy): the call goes to the next
                person on duty.
              </p>
              <div className="space-y-[6px]">
                {CALL_LEVEL_ORDER.map((level) => (
                  <div
                    key={level}
                    className="flex items-center justify-between gap-[8px] rounded-[6px] border border-[#e2e8e4] bg-[#fafafa] px-[10px] py-[5px]"
                  >
                    <span className={`${badge} ${BADGE[LEVEL_TONE[level]]}`}>
                      {CALL_LEVEL_LABEL[level]}
                    </span>
                    <select
                      value={ring[level]}
                      onChange={(e) =>
                        setRing((r) => ({
                          ...r,
                          [level]: Number(e.target.value),
                        }))
                      }
                      className={`${selectCls} h-[30px] w-[150px]`}
                    >
                      {RING_CHOICES.map((s) => (
                        <option key={s} value={s}>
                          rings {s} seconds{s === 30 ? " (recommended)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <Toggle
                checked={press}
                onChange={setPress}
                label="The team member presses 1 to take the call"
                sub="On picking up they hear “…उनसे जुड़ने के लिए एक दबाइए” and the caller is put through only on 1. Voicemail never presses it (an iPhone that declines sends the call to Live Voicemail, and the caller heard “leave a message”): that call ends and the next one is rung."
              />
              <FormField
                label="Pause before the next one is rung"
                hint="The caller hears the music and Organic Mitra's “please wait” meanwhile"
              >
                <select
                  value={gap}
                  onChange={(e) => setGap(Number(e.target.value))}
                  className={`${selectCls} h-[34px] w-full`}
                >
                  {GAP_CHOICES.map((s) => (
                    <option key={s} value={s}>
                      {s} seconds{s === 10 ? " (recommended)" : ""}
                    </option>
                  ))}
                </select>
              </FormField>
              <p className={mutedText}>
                The whole wait lasts the hold time in{" "}
                <Link
                  href="/calling/settings"
                  className="font-bold text-[#15633a] hover:underline"
                >
                  Calling Settings
                </Link>{" "}
                (
                {settings.holdMinutes
                  ? `${settings.holdMinutes} minute${settings.holdMinutes === 1 ? "" : "s"}`
                  : "no hold: a call back at once"}
                ).
              </p>
            </div>

            {/* When whose phone rings, from who is on duty now */}
            <div className="rounded-[8px] border border-[#e2e8e4] bg-[#f8fafc] p-[12px]">
              <p className={rowText}>The flow now (who is on duty)</p>
              <p className={`mb-[8px] ${mutedText}`}>
                A call about a team&apos;s subject rings that team&apos;s people
                first, then their seniors. Off duty: skipped.
              </p>
              {timeline.chain.length === 0 ? (
                <p className={mutedText}>
                  No one is on duty: calls go to the fallback number in Calling
                  Settings.
                </p>
              ) : (
                <ol className="space-y-[4px]">
                  {timeline.rows.map((r, i) => (
                    <li key={i}>
                      <div className="flex items-center gap-[8px] rounded-[6px] bg-white px-[8px] py-[5px] ring-1 ring-[#e2e8e4]">
                        <span className="w-[34px] shrink-0 font-mono text-[9px] font-bold text-[#15633a]">
                          {clock(r.at)}
                        </span>
                        <PhoneCall className="h-[11px] w-[11px] shrink-0 text-[#23714a]" />
                        <span className="min-w-0 flex-1 truncate text-[9.5px] font-semibold text-[#0f172a]">
                          {r.m.name}{" "}
                          {r.again && (
                            <span className="font-normal text-[#94a3b8]">
                              (again)
                            </span>
                          )}
                        </span>
                        <span
                          className={`${badge} ${BADGE[LEVEL_TONE[r.m.level]]}`}
                        >
                          {CALL_LEVEL_LABEL[r.m.level]}
                        </span>
                        <span className="w-[54px] shrink-0 text-right text-[8.5px] text-[#64748b]">
                          rings {r.ring}s
                        </span>
                      </div>
                      {i < timeline.rows.length - 1 && (
                        <p className="flex items-center gap-[4px] py-[1px] pl-[14px] text-[8px] text-[#94a3b8]">
                          <ArrowDown className="h-[9px] w-[9px]" /> not picked
                          up → {gap}s on hold
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
              {timeline.chain.length > 0 && (
                <p className="mt-[6px] flex items-center gap-[6px] rounded-[6px] bg-[#fdf6e3] px-[8px] py-[5px] text-[9px] font-semibold text-[#9a3412]">
                  <PhoneOff className="h-[11px] w-[11px]" /> At{" "}
                  {clock(
                    Math.min(
                      timeline.end,
                      timeline.holdSeconds || timeline.end,
                    ),
                  )}
                  : no one picked up — Organic Mitra says sorry and notes a call back
                </p>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-[6px] border-t border-[#e2e8e4] px-[16px] py-[10px]">
          <button type="button" onClick={onClose} className={outlineBtn}>
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || !settings}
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
