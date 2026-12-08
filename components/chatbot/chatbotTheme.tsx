import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ArrowRight, type LucideIcon } from "lucide-react";
import AnimatedCounter from "@/components/ui/AnimatedCounter";

/*
 * The AI Chatbot pages' look, taken from the Design House admin (Chatbot Overview / Chat Visitors): gradient KPI
 * cards with the shared ring shadow, white panels with a #fafafa header bar (coloured icon + uppercase title), a
 * navy table header with white uppercase text, navy + orange accents. Text sizes use the classes the dashboard
 * layout's AdminContentScale remaps (e.g. text-[8.5px] shows at 12px).
 */

export const RING_SHADOW = "rgba(0, 0, 0, 0.02) 0px 1px 3px 0px, rgba(27, 31, 35, 0.15) 0px 0px 0px 1px";
export const ringShadow: CSSProperties = { boxShadow: RING_SHADOW };
export const panel = "flex min-h-0 flex-col overflow-hidden rounded-[7px] border border-[#e2e8e4] bg-white";
export const rowText = "text-[8.5px] font-semibold text-[#183a28]";
export const mutedText = "text-[7.5px] font-medium text-[#68758d]";
/** <thead><tr className={theadRow}> … <th className={th}> */
export const theadRow = "h-[32px] border-b border-[#e2e8e4] bg-[#15633a]";
export const th = "whitespace-nowrap px-[12px] py-[6px] text-[8.5px] font-bold uppercase tracking-wider text-white";
export const tbody = "divide-y divide-[#f0f0ec]";
export const tr = "transition hover:bg-slate-50/80";
/** Small status badge: rounded-[4px] with a border, as in the Design House tables */
export const badge = "inline-flex items-center gap-[4px] whitespace-nowrap rounded-[4px] border px-[8px] py-[2px] text-[7.5px] font-bold shadow-xs";
export const BADGE = {
  navy: "border-[#cfe9d6] bg-[#ebf6ee] text-[#15633a]",
  orange: "border-[#f6d27a] bg-[#fdf6e3] text-[#15633a]",
  green: "border-[#a5d6a7] bg-[#e8f5e9] text-[#23714a]",
  red: "border-[#ef9a9a] bg-[#ffebee] text-[#c62828]",
  amber: "border-[#fde68a] bg-[#fef3c7] text-[#b45309]",
  blue: "border-[#90caf9] bg-[#e3f2fd] text-[#1565c0]",
  grey: "border-[#e2e8f0] bg-[#f1f5f9] text-[#64748b]",
} as const;
/** Buttons */
export const primaryBtn =
  "flex h-[30px] shrink-0 items-center justify-center gap-[5px] rounded-[6px] bg-[#2f8a4c] px-[14px] text-[8.5px] font-semibold text-white shadow-[0_5px_12px_rgba(47,138,76,0.3)] transition hover:bg-[#15633a] disabled:opacity-40 disabled:shadow-none";
export const navyBtn =
  "flex h-[30px] shrink-0 items-center justify-center gap-[5px] rounded-[6px] bg-[#15633a] px-[14px] text-[8.5px] font-semibold text-white shadow-[0_3px_8px_rgba(21,99,58,0.25)] transition hover:bg-[#166b40] disabled:opacity-40";
export const outlineBtn =
  "flex h-[30px] shrink-0 items-center justify-center gap-[5px] rounded-[6px] border border-[#e2e8e4] bg-white px-[12px] text-[8.5px] font-semibold text-[#334155] shadow-sm transition hover:border-[#2f8a4c] hover:text-[#15633a] disabled:opacity-40";
export const iconBtn =
  "grid h-[28px] w-[28px] place-items-center rounded-[6px] border border-[#e2e8e4] bg-white text-[#334155] shadow-sm transition hover:border-[#2f8a4c] hover:text-[#15633a]";
/** Row action: View (blue) / Review (red) */
export const actionBtn = (tone: "blue" | "red" | "green" = "blue") =>
  `inline-flex h-[25px] min-w-[30px] items-center justify-center gap-[4px] rounded-[6px] border px-[8px] text-[8.5px] font-semibold shadow-[0_2px_6px_rgba(15,23,42,0.06)] transition ${
    tone === "red"
      ? "border-red-400/30 bg-red-500/10 text-red-600 hover:bg-red-500/15"
      : tone === "green"
        ? "border-[#16a34a]/30 bg-[#16a34a]/10 text-[#15803d] hover:bg-[#16a34a]/15"
        : "border-[#166b40]/30 bg-[#166b40]/10 text-[#166b40] hover:bg-[#166b40]/15"
  }`;
export const searchInput =
  "h-[32px] w-full rounded-[6px] border border-[#e2e8e4] bg-white pl-[28px] pr-[10px] text-[8.5px] font-medium text-[#1e293b] outline-none transition placeholder:text-[#94a3b8] focus:border-[#166b40]/40 focus:ring-2 focus:ring-[#166b40]/10";

/** Page header: icon tile, title + subtitle, navy rule underneath; actions on the right */
export function PageHeader({ icon: Icon, title, sub, children }: { icon: LucideIcon; title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-[12px] flex shrink-0 flex-wrap items-end justify-between gap-[10px] border-b-[2px] border-[#22804b] pb-[10px]">
      <div className="flex min-w-0 items-center gap-[10px]">
        <div className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-[#15633a] to-[#166b40] text-white shadow-[0_6px_14px_-4px_rgba(21,99,58,0.45)] ring-2 ring-[#2f8a4c]/40">
          <Icon className="h-[19px] w-[19px]" />
        </div>
        <div className="min-w-0">
          <h1 className="text-[19px] font-bold leading-[1.15] tracking-[-0.018em] text-[#15633a]">{title}</h1>
          {sub && <p className="mt-0.5 truncate text-[9px] font-medium text-[#6c7587]">{sub}</p>}
        </div>
      </div>
      {children && <div className="flex flex-wrap items-center gap-[8px]">{children}</div>}
    </div>
  );
}

const KPI_TONES = {
  navy: { ring: "bg-[#ebf6ee] text-[#15633a] ring-[#cfe9d6]", tint: "#d6e2f5", border: "#c6e2cd", num: "#15633a" },
  orange: { ring: "bg-[#fdf6e3] text-[#15633a] ring-[#f6d27a]", tint: "#ffdcbf", border: "#f6d27a", num: "#15633a" },
  blue: { ring: "bg-[#e8f5ec] text-[#166b40] ring-[#bfe0c8]", tint: "#d3ecd9", border: "#b9dcc3", num: "#166b40" },
  red: { ring: "bg-[#ffebee] text-[#c62828] ring-[#ef9a9a]", tint: "#ffd6dc", border: "#f5b5be", num: "#c62828" },
  green: { ring: "bg-[#e8f5e9] text-[#23714a] ring-[#a5d6a7]", tint: "#cdeed6", border: "#a5d6a7", num: "#23714a" },
} as const;
export type KpiTone = keyof typeof KPI_TONES;

/** Gradient KPI card (Chatbot Overview); a link when `href` is set, a button when `onClick` is; `size="sm"`: smaller
    text, for a row of many cards (AI Calling's calls: eight in a row) */
export function KpiCard({
  title,
  value,
  icon: Icon,
  tone,
  footer,
  href,
  onClick,
  active,
  loading,
  size = "md",
}: {
  title: string;
  value: string | number;
  icon: LucideIcon;
  tone: KpiTone;
  footer?: string;
  href?: string;
  onClick?: () => void;
  active?: boolean;
  loading?: boolean;
  size?: "md" | "sm";
}) {
  const t = KPI_TONES[tone];
  const sm = size === "sm";
  const body = (
    <>
      <div className="flex items-start gap-1.5">
        <div className={`grid ${sm ? "h-[24px] w-[24px]" : "h-[30px] w-[30px]"} shrink-0 place-items-center rounded-full bg-white/80 shadow-xs ring-1 ${t.ring}`}>
          <Icon className={sm ? "h-3 w-3" : "h-4 w-4"} />
        </div>
        <div className="min-w-0 flex-1 text-left">
          <p className={`truncate ${sm ? "text-[7px]" : "text-[8.5px]"} !font-semibold uppercase tracking-[0.01em] text-slate-900`} style={{ fontWeight: 600, color: "#0f172a" }}>
            {title}
          </p>
          <div className={`${sm ? "mt-1" : "mt-1.5"} flex items-end gap-1`}>
            <span className={`${sm ? "text-[15px]" : "text-[21px]"} !font-semibold leading-none tracking-[-0.04em]`} style={{ color: t.num, fontWeight: 600 }}>
              {loading ? "…" : <AnimatedCounter value={String(value)} />}
            </span>
          </div>
        </div>
      </div>
      {footer && (
        <div className={`absolute bottom-1 left-2 right-2 flex items-center justify-center gap-1 ${sm ? "text-[6.5px]" : "text-[8px]"} font-semibold text-[#2d4a38] transition group-hover:text-blue-600`}>
          <span className="truncate">{footer}</span>
          <ArrowRight className={`${sm ? "h-2.5 w-2.5" : "h-3 w-3"} shrink-0 transition-transform group-hover:translate-x-0.5`} />
        </div>
      )}
    </>
  );
  const className = `group relative flex ${footer ? (sm ? "h-[72px] !pb-4.5" : "h-[98px] !pb-5.5") : sm ? "h-[56px]" : "h-[74px]"} min-w-0 flex-col overflow-hidden rounded-[11px] border p-2 transition-all hover:translate-y-[-1px] hover:shadow-md ${
    active ? "outline-2 outline-offset-1 outline-[#2f8a4c]" : ""
  }`;
  const style: CSSProperties = { background: `linear-gradient(135deg, #ffffff 0%, #ffffff 42%, ${t.tint} 100%)`, borderColor: t.border, boxShadow: RING_SHADOW };
  const card = href ? (
    <Link href={href} className={className} style={style}>
      {body}
    </Link>
  ) : onClick ? (
    <button type="button" onClick={onClick} className={`${className} cursor-pointer`} style={style}>
      {body}
    </button>
  ) : (
    <div className={className} style={style}>
      {body}
    </div>
  );
  // The card's full title in a tooltip above it on hover (the card itself keeps it cut short)
  return (
    <div className="group/kpi relative min-w-0">
      {card}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-[6px] bg-[#0f172a] px-2 py-1 text-[9px] font-semibold text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover/kpi:opacity-100"
      >
        {title}
        <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-[#0f172a]" />
      </span>
    </div>
  );
}

/** Panel header bar: coloured icon square + uppercase title, optional link / actions on the right */
export function PanelHeader({
  icon: Icon,
  iconBg = "bg-[#15633a]",
  title,
  sub,
  link,
  children,
}: {
  icon: LucideIcon;
  iconBg?: string;
  title: ReactNode;
  sub?: ReactNode;
  link?: { href: string; label: string };
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-[38px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e2e8e4] bg-[#fafafa] px-[14px] py-[5px]">
      <div className="flex min-w-0 items-center gap-2">
        <span className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[4px] text-white ${iconBg}`}>
          <Icon className="h-[12px] w-[12px]" />
        </span>
        <h2 className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-[#15633a]">{title}</h2>
        {sub && <span className={`min-w-0 truncate ${mutedText}`}>· {sub}</span>}
      </div>
      {children}
      {link && (
        <Link href={link.href} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[8.5px] font-bold text-[#15633a] hover:underline">
          {link.label} <ArrowRight className="h-[11px] w-[11px]" />
        </Link>
      )}
    </div>
  );
}
