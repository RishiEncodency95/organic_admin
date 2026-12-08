"use client";

import Link from "next/link";
import { Eye } from "lucide-react";
import { actionBtn, mutedText, rowText, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import { DirectionBadge, HandledBy, RecordingPlayer, WhatsAppMarks, callCost, callerName, dateTime, duration, phone } from "@/components/calling/callingUi";
import type { PhoneCallView } from "@/lib/callingApi";

/*
 * Calls as a table (Call Recordings, Calling Overview): when, who, incoming / outgoing, who talked (the agent, the team
 * after a transfer), talk time, what it cost in rupees, the WhatsApp sent after it, its recording, and its page.
 */
export default function CallsTable({
  calls,
  loading,
  empty = "No calls yet.",
  recording = true,
  onRecordingDeleted,
}: {
  calls: PhoneCallView[] | null;
  loading?: boolean;
  empty?: string;
  /** A column to play the recording in */
  recording?: boolean;
  /** Shows the recording's delete button */
  onRecordingDeleted?: () => void;
}) {
  const columns = 8 + (recording ? 1 : 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1080px] text-left">
        <thead>
          <tr className={theadRow}>
            <th className={th}>Date &amp; Time</th>
            <th className={th}>Caller</th>
            <th className={th}>Type</th>
            <th className={th}>Handled by</th>
            <th className={th}>Talk time</th>
            <th className={th}>Cost</th>
            <th className={th}>WhatsApp</th>
            {recording && <th className={th}>Recording</th>}
            <th className={`${th} text-right`}>Call</th>
          </tr>
        </thead>
        <tbody className={tbody}>
          {(calls || []).length === 0 && (
            <tr>
              <td colSpan={columns} className={`px-[12px] py-[18px] text-center ${mutedText}`}>
                {loading || !calls ? "Loading…" : empty}
              </td>
            </tr>
          )}
          {(calls || []).map((c) => (
            <tr key={c._id} className={tr}>
              <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`}>{dateTime(c.answeredAt || c.createdAt)}</td>
              <td className="px-[12px] py-[7px]">
                <p className={rowText}>{callerName(c)}</p>
                <p className="whitespace-nowrap text-[7px] font-medium text-[#68758d]">{phone(c.customer)}</p>
              </td>
              <td className="px-[12px] py-[7px]">
                <DirectionBadge direction={c.direction} />
                {c.direction === "outbound" && c.placedBy && <p className={`mt-[3px] max-w-[120px] truncate ${mutedText}`}>by {c.placedBy}</p>}
              </td>
              <td className="px-[12px] py-[7px]">
                <HandledBy call={c} />
              </td>
              <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`}>{duration(c.durationSec)}</td>
              <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`}>{callCost(c)}</td>
              <td className="px-[12px] py-[7px]">
                <WhatsAppMarks call={c} />
              </td>
              {recording && (
                <td className="px-[12px] py-[7px]">
                  <RecordingPlayer call={c} compact onDeleted={onRecordingDeleted} />
                </td>
              )}
              <td className="px-[12px] py-[7px] text-right">
                <Link href={`/calling/calls/${c._id}`} className={actionBtn("blue")}>
                  <Eye className="h-[12px] w-[12px]" /> Details
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
