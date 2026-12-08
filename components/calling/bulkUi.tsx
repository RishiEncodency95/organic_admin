"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Calculator, Gauge, Info, Loader2 } from "lucide-react";
import { PanelHeader, mutedText, panel } from "@/components/chatbot/chatbotTheme";
import { callingApi, type BulkDisposition, type BulkOverview } from "@/lib/callingApi";

/*
 * Bulk Calling's shared parts (5 Dec 2026): what a call came to, as a coloured badge; time left in words; and the card
 * for how many calls can go out at once without Organic Mitra slowing down, with an estimate of how long a list takes.
 */

/** What a call came to: its colours (good news green, a call back / follow-up amber, a no red, not reached grey) */
export const OUTCOME_TONE: Record<BulkDisposition, string> = {
  booked: "border-[#86efac] bg-[#dcfce7] text-[#166534]",
  interested: "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]",
  callback: "border-[#fde68a] bg-[#fffbeb] text-[#b45309]",
  "follow-up": "border-[#fed7aa] bg-[#fff7ed] text-[#c2410c]",
  "not-interested": "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]",
  "wrong-number": "border-[#e9d5ff] bg-[#faf5ff] text-[#7e22ce]",
  informed: "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]",
  "no-answer": "border-[#e2e8f0] bg-[#f8fafc] text-[#475569]",
  busy: "border-[#e2e8f0] bg-[#f8fafc] text-[#475569]",
  failed: "border-[#e2e8f0] bg-[#f1f5f9] text-[#64748b]",
  pending: "border-[#e2e8f0] bg-white text-[#64748b]",
};
/** …and the bar in the outcome chart */
export const OUTCOME_BAR: Record<BulkDisposition, string> = {
  booked: "bg-[#16a34a]",
  interested: "bg-[#10b981]",
  callback: "bg-[#f59e0b]",
  "follow-up": "bg-[#f97316]",
  "not-interested": "bg-[#ef4444]",
  "wrong-number": "bg-[#a855f7]",
  informed: "bg-[#3b82f6]",
  "no-answer": "bg-[#94a3b8]",
  busy: "bg-[#94a3b8]",
  failed: "bg-[#cbd5e1]",
  pending: "bg-[#e2e8f0]",
};
/** What each outcome means, for the team */
export const OUTCOME_HELP: Record<BulkDisposition, string> = {
  booked: "A booking was confirmed on the call",
  interested: "Wants the service; details were shared",
  callback: "Asked to be called back",
  "follow-up": "Will decide later, or details to be sent",
  "not-interested": "Said no",
  "wrong-number": "Not the person, or a wrong number",
  informed: "Only asked or was told something; nothing pending",
  "no-answer": "Rang, not picked up",
  busy: "The line was busy",
  failed: "Couldn't be connected (switched off, out of coverage)",
  pending: "Not called yet",
};

export function OutcomeBadge({ outcome, label }: { outcome: BulkDisposition; label: string }) {
  return (
    <span title={OUTCOME_HELP[outcome]} className={`inline-flex h-[19px] items-center whitespace-nowrap rounded-[4px] border px-[6px] text-[7.5px] font-bold ${OUTCOME_TONE[outcome] || OUTCOME_TONE.pending}`}>
      {label}
    </span>
  );
}

/** "35 min", "2 h 10 min", "—" */
export const minutesText = (m: number) => (m <= 0 ? "—" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
/** "2:05" */
export const clock = (s: number) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : "—");

// (as the server works it out: calling.bulk etaMinutes)
const RING_SECONDS = 35;
export const etaFor = (people: number, parallel: number, callSeconds: number, answerRate = 0.7) => {
  if (people <= 0) return 0;
  const perCall = callSeconds * answerRate + RING_SECONDS * (1 - answerRate) + 10;
  return Math.ceil((Math.ceil(people / Math.max(1, parallel)) * perCall) / 60);
};

/** "1 min 45 s", "35 s" */
const secondsText = (s: number) => {
  const r = Math.round(s);
  return r < 60 ? `${r} s` : `${Math.floor(r / 60)} min${r % 60 ? ` ${r % 60} s` : ""}`;
};

/**
 * How many calls at once, and how long a list takes: her voice service's limit (more at once and her replies wait for
 * her voice), the best number, and a calculator that shows its working — rounds of calls, how long a round takes, the
 * total. `data`: the overview, when the page has it already.
 */
export function BulkCapacityCard({ data }: { data?: BulkOverview | null }) {
  const [own, setOwn] = useState<BulkOverview | null>(null);
  const view = data ?? own;
  useEffect(() => {
    if (data) return;
    let cancelled = false;
    callingApi.bulk
      .overview()
      .then((d) => !cancelled && setOwn(d))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data]);
  const best = view?.capacity.recommended ?? 2;
  const [people, setPeople] = useState(100);
  const [parallel, setParallel] = useState<number | null>(null);
  const [talkMinutes, setTalkMinutes] = useState<number | null>(null);
  const atOnce = parallel ?? best;
  const ownAverage = view?.totals.averageSeconds || 0;
  const talk = talkMinutes != null ? talkMinutes * 60 : ownAverage || 120;
  const pickedUp = (view && view.totals.calls ? view.totals.answered / view.totals.calls : 0) || 0.7;
  const rounds = Math.ceil(people / Math.max(1, atOnce));
  const perRound = talk * pickedUp + RING_SECONDS * (1 - pickedUp) + 10;
  const total = etaFor(people, atOnce, talk, pickedUp);
  const field = "mt-[3px] h-[30px] w-full rounded-[6px] border border-[#e2e8f0] px-[8px] text-[10px] outline-none focus:border-[#15633a]";

  return (
    <div className={panel}>
      <PanelHeader icon={Gauge} title="Calls at a time" sub="How many people Organic Mitra calls together, and how long a whole list takes" />
      {!view ? (
        <p className={`flex items-center gap-2 p-[14px] ${mutedText}`}>
          <Loader2 className="h-[12px] w-[12px] animate-spin" /> Loading…
        </p>
      ) : (
        <div className="grid gap-[12px] p-[14px] md:grid-cols-2">
          <div className="space-y-[8px]">
            <div className="flex items-baseline gap-[8px]">
              <span className="text-[26px] font-bold leading-none text-[#15633a]">{best}</span>
              <span className="text-[9.5px] font-semibold text-[#334155]">calls together is best (the most a list can have: {view.capacity.most})</span>
            </div>
            <p className="text-[9px] leading-[1.55] text-[#475569]">
              With {best} at a time, {best} phones ring together. When one call ends, the next person in the list is called, so {best} calls keep going
              until the list is done.
            </p>
            <p className="text-[9px] leading-[1.55] text-[#475569]">
              Why {best}: on these calls Organic Mitra&apos;s voice comes from <b>{view.capacity.voice}</b>
              {view.capacity.voiceAtOnce ? (
                <>
                  , and your plan lets it speak on only <b>{view.capacity.voiceAtOnce}</b> {view.capacity.voiceAtOnce === 1 ? "call" : "calls"} at the same
                  moment. More calls than that and the others wait for her voice, so she replies late.
                </>
              ) : (
                <>, which has no such limit; {best} keeps her replies quick, since every call shares the server, the listening and the thinking.</>
              )}
            </p>
            <p className="flex items-start gap-[6px] rounded-[6px] bg-[#f8fafc] p-[8px] text-[8.5px] leading-[1.5] text-[#475569]">
              <Info className="mt-[1px] h-[11px] w-[11px] shrink-0 text-[#15633a]" />
              <span>
                You choose it on each list: New list → Agent &amp; schedule → Calls at a time. To call more people together, the voice plan must allow
                it — a bigger Cartesia / ElevenLabs plan, then the same number in the server settings (CARTESIA_CONCURRENCY / ELEVENLABS_CONCURRENCY).
              </span>
            </p>
          </div>
          <div className="rounded-[8px] border border-[#e2e8f0] p-[10px]">
            <p className="mb-[8px] flex items-center gap-[6px] text-[9.5px] font-bold text-[#15633a]">
              <Calculator className="h-[12px] w-[12px]" /> How long a list takes
            </p>
            <div className="grid grid-cols-3 gap-[8px]">
              <label className="text-[8.5px] font-semibold text-[#475569]">
                People in the list
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={people}
                  onChange={(e) => setPeople(Math.max(1, Math.min(5000, Math.round(Number(e.target.value) || 1))))}
                  className={field}
                />
              </label>
              <label className="text-[8.5px] font-semibold text-[#475569]">
                Calls together
                <select value={atOnce} onChange={(e) => setParallel(Number(e.target.value))} className={field}>
                  {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                    <option key={n} value={n}>
                      {n}
                      {n === best ? " (best)" : n > best ? " (may be slow)" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[8.5px] font-semibold text-[#475569]">
                Minutes of talk a call
                <input
                  type="number"
                  min={0.5}
                  max={30}
                  step={0.5}
                  value={talkMinutes ?? Math.round((talk / 60) * 10) / 10}
                  onChange={(e) => setTalkMinutes(Math.max(0.5, Math.min(30, Number(e.target.value) || 0.5)))}
                  className={field}
                />
              </label>
            </div>
            <div className="mt-[10px] space-y-[4px] rounded-[6px] bg-[#f8fafc] p-[8px] text-[8.5px] leading-[1.45] text-[#334155]">
              <p>
                <b>{people}</b> people, <b>{atOnce}</b> together → <b>{rounds}</b> {rounds === 1 ? "round" : "rounds"} of calls ({people} ÷ {atOnce})
              </p>
              <p>
                One round ≈ <b>{secondsText(perRound)}</b>: {Math.round(pickedUp * 100)}% pick up and talk {secondsText(talk)}
                {talkMinutes == null && ownAverage ? " (your calls so far)" : ""}, the rest ring {RING_SECONDS} s, and 10 s to dial the next
              </p>
              <p>
                {rounds} {rounds === 1 ? "round" : "rounds"} × {secondsText(perRound)} = the whole list in
              </p>
            </div>
            <p className="mt-[8px] text-[18px] font-bold leading-none text-[#15633a]">≈ {minutesText(total)}</p>
            <p className={`mt-[4px] ${mutedText}`}>
              within the list&apos;s calling hours. Those who don&apos;t pick up are tried again later (the list&apos;s retries), which adds to this.
            </p>
            {atOnce > best && <p className="mt-[6px] text-[8.5px] font-semibold text-[#b45309]">More than {best} together: Organic Mitra may reply late on these calls.</p>}
            <Link href="/calling/bulk/overview" className="mt-[8px] inline-block text-[8.5px] font-semibold text-[#2563eb] hover:underline">
              Open the Bulk Calling overview →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
