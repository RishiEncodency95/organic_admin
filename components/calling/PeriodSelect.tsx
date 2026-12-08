"use client";

import { rangeLabel, toInputDate, type DateRange, type RangeKey } from "@/components/chatbot/DateRangeFilter";
import { mutedText } from "@/components/chatbot/chatbotTheme";
import { selectCls } from "@/components/calling/callingUi";

/*
 * The period of AI Calling's lists (Call Details, Inbound / Outbound Calls, Phone Leads & Callbacks): a few presets and
 * "Custom dates" — two date boxes, from / to (27 Nov 2026).
 */

export const PERIODS: { label: string; key: RangeKey }[] = [
  { label: "All time", key: "all" },
  { label: "Today", key: "today" },
  { label: "Yesterday", key: "yesterday" },
  { label: "Last 7 days", key: "7d" },
  { label: "Last 30 days", key: "30d" },
  { label: "This month", key: "month" },
  { label: "Custom dates", key: "custom" },
];

/** The period as a card's title shows it: "Today", "20 Nov – 27 Nov" */
// (the chips' "This week" too, which the list here doesn't have)
export const periodTitle = (range: DateRange) => (range.key === "custom" ? rangeLabel(range) : PERIODS.find((p) => p.key === range.key)?.label || rangeLabel(range));

/** …and in a sentence: "today", "in the last 7 days", "from 20 Nov to 27 Nov", "" for all time */
export const periodWords = (range: DateRange) => {
  const title = periodTitle(range);
  if (range.key === "all") return "";
  if (range.key === "custom") return `from ${title.replace(" – ", " to ")}`;
  if (range.key === "month" || range.key === "week") return title.toLowerCase();
  return range.key === "today" || range.key === "yesterday" ? title.toLowerCase() : `in the ${title.toLowerCase()}`;
};

export default function PeriodSelect({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  const today = toInputDate(new Date());
  return (
    <>
      <select
        value={value.key}
        onChange={(e) => {
          const key = e.target.value as RangeKey;
          // Custom dates: the last 7 days to start from, changed in the two date boxes
          const now = new Date();
          onChange(
            key === "custom"
              ? { key, fromDate: value.fromDate ?? toInputDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)), toDate: value.toDate ?? today }
              : { key }
          );
        }}
        className={selectCls}
        aria-label="Period"
      >
        {PERIODS.map((p) => (
          <option key={p.key} value={p.key}>
            {p.label}
          </option>
        ))}
      </select>
      {value.key === "custom" && (
        <div className="flex items-center gap-[4px]">
          <input
            type="date"
            value={value.fromDate || ""}
            max={value.toDate || today}
            onChange={(e) => onChange({ ...value, fromDate: e.target.value || undefined })}
            className={selectCls}
            aria-label="From"
          />
          <span className={mutedText}>to</span>
          <input
            type="date"
            value={value.toDate || ""}
            min={value.fromDate}
            max={today}
            onChange={(e) => onChange({ ...value, toDate: e.target.value || undefined })}
            className={selectCls}
            aria-label="To"
          />
        </div>
      )}
    </>
  );
}
