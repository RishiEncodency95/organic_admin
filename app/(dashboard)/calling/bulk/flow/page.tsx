"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ArrowDown,
  BadgeCheck,
  Bot,
  CalendarClock,
  ClipboardList,
  FileSpreadsheet,
  Gauge,
  Headset,
  MessageCircle,
  Mic,
  PhoneCall,
  PhoneForwarded,
  PhoneMissed,
  RotateCcw,
  Workflow,
} from "lucide-react";
import { PageHeader, mutedText } from "@/components/chatbot/chatbotTheme";

/*
 * AI Calling → Bulk Calling → How it works (5 Dec 2026): the whole automation as a flow, like AI Training's — from the
 * Excel list to what each call came to. Each step opens the page where it is set or seen.
 */
type Step = { icon: LucideIcon; title: string; text: string; href: string; tone: string };

const tones = {
  navy: "border-[#c7d2fe] bg-[#eef2ff] text-[#15633a]",
  green: "border-[#bbf7d0] bg-[#f0fdf4] text-[#166534]",
  amber: "border-[#fde68a] bg-[#fffbeb] text-[#92400e]",
  grey: "border-[#e2e8f0] bg-[#f8fafc] text-[#334155]",
  orange: "border-[#fed7aa] bg-[#fff7ed] text-[#9a3412]",
};

function Node({ step }: { step: Step }) {
  const Icon = step.icon;
  return (
    <Link href={step.href} className={`block rounded-[10px] border p-[10px] shadow-[0_2px_8px_-4px_rgba(21,99,58,0.25)] transition hover:-translate-y-[1px] hover:shadow-[0_6px_14px_-6px_rgba(21,99,58,0.35)] ${step.tone}`}>
      <div className="flex items-center gap-[7px]">
        <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-[7px] bg-white/80">
          <Icon className="h-[14px] w-[14px]" />
        </span>
        <span className="text-[10px] font-bold">{step.title}</span>
      </div>
      <p className="mt-[5px] text-[8.5px] leading-[1.5] opacity-90">{step.text}</p>
    </Link>
  );
}
const Down = ({ label }: { label?: string }) => (
  <div className="flex flex-col items-center py-[4px] text-[#94a3b8]">
    <ArrowDown className="h-[16px] w-[16px]" />
    {label && <span className="text-[8px] font-bold uppercase tracking-wide">{label}</span>}
  </div>
);

const START: Step[] = [
  { icon: FileSpreadsheet, title: "1. Upload the list", text: "An Excel / CSV: mobile number, name and notes (up to 5,000). Only people who asked us or are customers.", href: "/calling/campaigns", tone: tones.navy },
  { icon: CalendarClock, title: "2. Agent & schedule", text: "Which agent calls, from which number, the calling hours (9 AM – 9 PM), retries and the gap between them.", href: "/calling/campaigns", tone: tones.navy },
  { icon: Gauge, title: "3. Calls at a time", text: "How many calls go out together — no more than Organic Mitra's voice speaks at once, so she never replies late.", href: "/calling/bulk/overview", tone: tones.navy },
  { icon: PhoneCall, title: "4. Organic Mitra calls", text: "One person after another, a few at a time, only within the hours. Their phone rings for about 30 seconds.", href: "/calling/outbound", tone: tones.navy },
];
const ANSWERED: Step[] = [
  { icon: Bot, title: "Organic Mitra talks", text: "Her greeting and instructions (Voice Agents), what she knows (AI Training, Knowledge Base), in their language.", href: "/calling/agents", tone: tones.green },
  { icon: PhoneForwarded, title: "A person, if they want", text: "She hands the call to the Transfer Team (level by level), or notes a call back.", href: "/calling/team", tone: tones.green },
  { icon: BadgeCheck, title: "What it came to", text: "Booked · Interested · Call back · Follow-up · Not interested · Wrong number · Information given.", href: "/calling/bulk/calls", tone: tones.green },
];
const NOT_ANSWERED: Step[] = [
  { icon: PhoneMissed, title: "Not picked up / busy", text: "No answer, busy, switched off or out of coverage.", href: "/calling/bulk/calls?outcome=no-answer", tone: tones.amber },
  { icon: RotateCcw, title: "Tried again", text: "After the list's gap (e.g. 60 min), up to its retries. Still no answer: marked “No answer”.", href: "/calling/campaigns", tone: tones.amber },
];
const AFTER: Step[] = [
  { icon: MessageCircle, title: "WhatsApp", text: "A note to the person in their language, and to the team, after every answered call.", href: "/message-templates", tone: tones.orange },
  { icon: ClipboardList, title: "Report & leads", text: "Summary, need and next step on the call; call backs in Phone Leads & Callbacks.", href: "/calling/leads", tone: tones.orange },
  { icon: Mic, title: "Recording", text: "Every call recorded (Calling Settings), to play in Bulk Calling → Recordings.", href: "/calling/bulk/recordings", tone: tones.orange },
];

export default function BulkFlowPage() {
  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] pb-[20px] text-[#0f172a]">
      <PageHeader icon={Workflow} title="Bulk Calling — How it works" sub="The whole automation, from the Excel list to what each call came to · click a step to open it" />
      <div className="mx-auto w-full max-w-[980px] rounded-[14px] border border-[#e2e8f0] bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] p-[18px] [background-size:14px_14px]">
        <div className="mx-auto max-w-[420px]">
          {START.map((s, i) => (
            <div key={s.title}>
              <Node step={s} />
              {i < START.length - 1 && <Down />}
            </div>
          ))}
        </div>
        <div className="mx-auto max-w-[420px]">
          <Down />
        </div>
        <div className="grid gap-[14px] md:grid-cols-2">
          <div>
            <p className="mb-[6px] text-center text-[9px] font-bold uppercase tracking-wide text-[#166534]">Picked up</p>
            {ANSWERED.map((s, i) => (
              <div key={s.title}>
                <Node step={s} />
                {i < ANSWERED.length - 1 && <Down />}
              </div>
            ))}
          </div>
          <div>
            <p className="mb-[6px] text-center text-[9px] font-bold uppercase tracking-wide text-[#92400e]">Not picked up</p>
            {NOT_ANSWERED.map((s, i) => (
              <div key={s.title}>
                <Node step={s} />
                {i < NOT_ANSWERED.length - 1 && <Down label="later" />}
              </div>
            ))}
            <p className={`mt-[8px] text-center ${mutedText}`}>…and back to step 4 for the next try</p>
          </div>
        </div>
        <div className="mx-auto max-w-[420px]">
          <Down label="after the call" />
        </div>
        <div className="grid gap-[10px] md:grid-cols-3">
          {AFTER.map((s) => (
            <Node key={s.title} step={s} />
          ))}
        </div>
        <div className="mt-[14px] flex flex-wrap items-center justify-center gap-[8px]">
          <Link href="/calling/bulk/overview" className="inline-flex items-center gap-[5px] rounded-[7px] bg-[#15633a] px-[12px] py-[7px] text-[9px] font-semibold text-white">
            <Gauge className="h-[12px] w-[12px]" /> See it live: Overview
          </Link>
          <Link href="/calling/agents" className="inline-flex items-center gap-[5px] rounded-[7px] border border-[#e2e8f0] bg-white px-[12px] py-[7px] text-[9px] font-semibold text-[#15633a]">
            <Headset className="h-[12px] w-[12px]" /> What Organic Mitra says on these calls
          </Link>
        </div>
      </div>
    </div>
  );
}
