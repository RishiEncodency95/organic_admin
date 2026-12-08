"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useAppSelector } from '@/store/hooks';
import { apiClient } from '@/components/infrastructure/lib/client';
import Link from "next/link";
import {
  usePathname,
  useSearchParams,
} from "next/navigation";

import { ChevronDown, Headphones } from "lucide-react";

import {
  NAV_SECTIONS,
  type NavItem,
} from "./navigation";

function isActive(
  pathname: string,
  href?: string,
  searchParams?: URLSearchParams,
) {
  if (!href) return false;

  if (href === "/") {
    return pathname === "/";
  }

  const [basePath, query = ""] = href.split("?");

  if (
    pathname !== basePath &&
    !pathname.startsWith(`${basePath}/`)
  ) {
    return false;
  }

  if (!query) return true;

  const expected = new URLSearchParams(query);

  for (const [key, value] of expected.entries()) {
    if (searchParams?.get(key) !== value) {
      return false;
    }
  }

  return true;
}

function SidebarContent({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const admin = useAppSelector(state=>state.auth.admin);
  const [analyzerAccess,setAnalyzerAccess] = useState(false);
  useEffect(()=>{
    setAnalyzerAccess(false);
    if(!admin?.id)return;
    const controller=new AbortController();
    apiClient.request<{read:boolean}>({method:'GET',path:'/competitor-analyzer/capabilities',signal:controller.signal})
      .then(result=>{if(!controller.signal.aborted)setAnalyzerAccess(result.read);}).catch(()=>undefined);
    return ()=>controller.abort();
  },[admin?.id]);
  // Dropdown groups the admin opened/closed by hand; otherwise a group is open while one of its pages is
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  // Liquid glass under the mouse: moved by hand (no re-render per mouse move)
  const navRef = useRef<HTMLElement>(null);
  const glassRef = useRef<HTMLDivElement>(null);
  const glassOn = useRef<HTMLElement | null>(null);
  const glassTo = (e: ReactPointerEvent) => {
    const nav = navRef.current;
    const glass = glassRef.current;
    if (!nav || !glass || e.pointerType === "touch") return;
    const item = (e.target as HTMLElement).closest<HTMLElement>("[data-glass]");
    if (!item || !nav.contains(item)) return;
    if (item === glassOn.current) return;
    const n = nav.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    const appearing = !glassOn.current;
    glassOn.current = item;
    // From nothing it appears where the mouse is; from one item to the next it flows
    if (appearing) glass.style.transition = "none";
    glass.style.transform = `translate3d(${r.left - n.left + nav.scrollLeft}px, ${r.top - n.top + nav.scrollTop}px, 0)`;
    glass.style.width = `${r.width}px`;
    glass.style.height = `${r.height}px`;
    if (appearing) {
      void glass.offsetWidth;
      glass.style.transition = "";
    }
    glass.style.opacity = "1";
  };
  const glassLight = (e: ReactPointerEvent) => {
    const glass = glassRef.current;
    if (!glass || !glassOn.current) return;
    const g = glass.getBoundingClientRect();
    glass.style.setProperty("--mx", `${e.clientX - g.left}px`);
    glass.style.setProperty("--my", `${e.clientY - g.top}px`);
  };
  const glassAway = () => {
    glassOn.current = null;
    if (glassRef.current) glassRef.current.style.opacity = "0";
  };

  const renderItem = (item: NavItem) => {
    if(item.href === '/competitor-analyzer' && !analyzerAccess)return null;
    const Icon = item.icon;

    if (item.children?.length) {
      const childActive = item.children.some((c) => isActive(pathname, c.href, searchParams));
      const open = openGroups[item.label] ?? childActive;
      return (
        <div key={item.label}>
          <button
            type="button"
            onClick={() => setOpenGroups((g) => ({ ...g, [item.label]: !open }))}
            aria-expanded={open}
            title={item.label}
            data-glass
            className={`relative flex h-[31px] w-full items-center gap-[7px] rounded-[7px] px-[9px] text-left text-[12px] font-medium transition-all duration-150 ${
              childActive ? "bg-white/[0.06] text-white" : "text-[#e9f2e5] hover:text-white"
            }`}
          >
            <span className="grid h-[21px] w-[21px] shrink-0 place-items-center text-[#f2c65c]">
              <Icon className="h-[15px] w-[15px]" strokeWidth={1.8} />
            </span>
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            <ChevronDown className={`h-[13px] w-[13px] shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
          </button>
          {open && (
            <div className="ml-[19px] mt-[1px] space-y-[1px] border-l border-[#F2B632]/30 pl-[6px]">
              {item.children.map(renderItem)}
            </div>
          )}
        </div>
      );
    }

    const active = isActive(
      pathname,
      item.href,
      searchParams,
    );

    const content = (
      <>
        <span
          className={`
            grid
            h-[21px]
            w-[21px]
            shrink-0
            place-items-center
            ${active ? "text-[#ffd95f]" : "text-[#f2c65c]"}
          `}
        >
          <Icon
            className="h-[15px] w-[15px]"
            strokeWidth={1.8}
          />
        </span>

        <span className="min-w-0 flex-1 truncate">
          {item.label}
        </span>

        {item.badge === "DEV" && (
          // Pages for the developers (Demo Bot, Voice Separation…), as in the chatbot this one was copied from
          <span className="flex h-[19px] shrink-0 items-center justify-center rounded-[6px] border border-[#F2B632]/50 bg-[#F2B632]/[0.12] px-[6px] text-[8px] font-bold leading-none text-[#f6d27a]">
            DEV
          </span>
        )}

        {item.badge &&
          item.badge !== "NEW" &&
          item.badge !== "DEV" && (
            <span
              className="
                flex
                h-[19px]
                min-w-[24px]
                shrink-0
                items-center
                justify-center
                rounded-[4px]
                bg-[#c0392b]
                px-[5px]
                text-[9px]
                font-bold
                leading-none
                text-white
                shadow-[0_2px_5px_rgba(0,0,0,0.25)]
              "
            >
              {item.badge}
            </span>
          )}

        {item.badge === "NEW" && (
          <span
            className="
              flex
              h-[19px]
              shrink-0
              items-center
              justify-center
              rounded-[6px]
              bg-[linear-gradient(180deg,#f8c230_0%,#e0901f_100%)]
              px-[7px]
              text-[8px]
              font-bold
              leading-none
              text-[#0a2914]
              shadow-[0_2px_5px_rgba(0,0,0,0.22)]
            "
          >
            NEW
          </span>
        )}
      </>
    );

    if (
      item.disabled ||
      !item.href
    ) {
      return (
        <div
          key={item.label}
          aria-disabled="true"
          title="This module is not available yet"
          className="
            flex
            h-[29px]
            cursor-not-allowed
            items-center
            gap-[7px]
            rounded-[6px]
            px-[9px]
            text-[12px]
            font-medium
            text-white/35
          "
        >
          {content}
        </div>
      );
    }

    return (
      <Link
        key={item.label}
        href={item.href}
        onClick={onNavigate}
        title={item.label}
        data-glass
        aria-current={active ? "page" : undefined}
        className={`
          relative
          flex
          h-[31px]
          items-center
          gap-[7px]
          overflow-hidden
          rounded-[7px]
          px-[9px]
          text-[12px]
          font-medium
          transition-all
          duration-150

          ${active
            ? `
                nav-glass-active
                font-semibold
                text-white
              `
            : `
                text-[#e9f2e5]
                hover:text-white
              `
          }
        `}
      >
        {active && (
          // Gold marker on the current page
          <span className="pointer-events-none absolute left-0 top-[5px] bottom-[5px] w-[3px] rounded-r-full bg-[#F2B632] shadow-[0_0_6px_rgba(242,182,50,0.7)]" />
        )}

        <span className="relative z-10 contents">
          {content}
        </span>
      </Link>
    );
  };

  return (
    <aside
      className="
        relative
        flex
        h-full
        w-[240px]
        shrink-0
        flex-col
        overflow-hidden
        border-r
        border-[#1b4129]
        bg-[#0a2914]
        text-white
        shadow-[4px_0_18px_rgba(0,0,0,0.20)]
      "
    >
      {/* BACKGROUND: the website footer's deep organic green */}
      <div className="pointer-events-none absolute inset-0 z-0 bg-[linear-gradient(180deg,#0f3a1e_0%,#0b2d17_45%,#082512_100%)]" />

      {/* A soft sun-gold glow behind the logo, and a leafy green glow down the side */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[240px] bg-[radial-gradient(75%_55%_at_50%_0%,rgba(242,182,50,0.16),transparent_70%)]" />
      <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(70%_38%_at_0%_58%,rgba(52,118,60,0.38),transparent_72%)]" />

      {/* The website footer's leaves, growing in from the sides of the menu */}
      <div
        className="pointer-events-none absolute -left-[34px] bottom-[50px] z-0 h-[230px] w-[124px] rotate-[18deg] bg-contain bg-no-repeat opacity-[0.45]"
        style={{ backgroundImage: 'url("/sidebar/sidebar-leaf.png")' }}
      />
      <div
        className="pointer-events-none absolute -right-[28px] bottom-[118px] z-0 h-[200px] w-[108px] -scale-x-100 -rotate-[14deg] bg-contain bg-no-repeat opacity-[0.38]"
        style={{ backgroundImage: 'url("/sidebar/sidebar-leaf.png")' }}
      />
      <div
        className="pointer-events-none absolute -right-[36px] top-[34%] z-0 h-[160px] w-[86px] -scale-x-100 rotate-[24deg] bg-contain bg-no-repeat opacity-[0.28]"
        style={{ backgroundImage: 'url("/sidebar/sidebar-leaf.png")' }}
      />

      {/* LOGO AREA */}
      <div
        className="
          relative
          z-10
          shrink-0
          px-[14px]
          pt-[14px]
          pb-[12px]
          text-center
        "
      >
        <Link
          href="/"
          className="
            group
            relative
            flex
            h-[78px]
            items-center
            justify-center
            rounded-[12px]
            border
            border-[#F2B632]/45
            bg-white
            px-2
            py-1
            shadow-[0_6px_18px_rgba(0,0,0,0.30),inset_0_1px_0_rgba(255,255,255,0.9)]
            transition-all
            duration-200
            hover:shadow-[0_6px_18px_rgba(0,0,0,0.30),0_0_14px_rgba(242,182,50,0.35)]
          "
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/admin.png"
            alt="Bharat Organic Expo Admin"
            className="
              h-full
              max-h-[70px]
              w-auto
              max-w-[196px]
              object-contain
              transition-transform
              duration-200
              group-hover:scale-[1.03]
            "
          />
        </Link>

        {/* Gold rule under the logo */}
        <span className="pointer-events-none absolute inset-x-[18%] bottom-[4px] h-px bg-[linear-gradient(90deg,transparent,rgba(242,182,50,0.6),transparent)]" />
      </div>

      {/* NAVIGATION */}
      <nav
        ref={navRef}
        onPointerOver={glassTo}
        onPointerMove={glassLight}
        onPointerLeave={glassAway}
        className="
          relative
          z-10
          min-h-0
          flex-1
          overflow-y-auto
          overflow-x-hidden
          px-[14px]
          pb-[6px]

          [scrollbar-width:none]
          [&::-webkit-scrollbar]:hidden
        "
      >
        {/* Liquid glass: one frosted pill that flows to the item under the mouse (a springy glide), its light following the pointer */}
        <div ref={glassRef} className="nav-liquid-glass" aria-hidden />

        {NAV_SECTIONS.map(
          (
            section,
            index,
          ) => (
            <section
              key={section.title}
              className={`
                mb-[7px]
                ${index > 0
                  ? "border-t border-white/[0.07] pt-[7px]"
                  : ""
                }
              `}
            >
              <div
                className="
                  mb-[4px]
                  flex
                  items-center
                  gap-[7px]
                  px-[5px]
                "
              >
                <h2
                  className="
                    shrink-0
                    text-[9.5px]
                    font-bold
                    uppercase
                    leading-[13px]
                    tracking-[0.06em]
                    text-[#F2B632]
                  "
                  style={{ textShadow: "0 1px 2px rgba(0,0,0,0.4)" }}
                >
                  {section.title}
                </h2>

                <span
                  className="
                    h-px
                    flex-1
                    bg-[linear-gradient(90deg,rgba(242,182,50,0.45),transparent)]
                  "
                />
              </div>

              <div className="space-y-[1px]">
                {section.items.map(
                  renderItem,
                )}
              </div>
            </section>
          ),
        )}
      </nav>

      {/* HELP BOX */}
      <div
        className="
          relative
          z-10
          shrink-0
          px-[15px]
          pb-[13px]
          pt-[4px]
        "
      >
        <a
          href="mailto:info@mokshasewa.org"
          className="
            relative
            flex
            h-[64px]
            items-center
            gap-[10px]
            overflow-hidden
            rounded-[10px]
            border
            border-[#F2B632]/50
            bg-[linear-gradient(135deg,rgba(27,65,41,0.85)_0%,rgba(17,48,29,0.85)_60%,rgba(10,41,20,0.85)_100%)]
            px-[13px]
            text-white
            shadow-[0_4px_14px_rgba(0,0,0,0.30),inset_0_1px_0_rgba(255,255,255,0.18)]
            backdrop-blur-[10px]
            transition
            hover:border-[#F2B632]/80
            hover:brightness-110
          "
        >
          <span
            className="
              pointer-events-none
              absolute
              inset-0
              bg-[radial-gradient(80%_120%_at_100%_0%,rgba(242,182,50,0.20),transparent_60%)]
            "
          />

          <span className="relative z-10 grid h-[36px] w-[36px] shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,#f8c230,#e0901f)] text-[#0a2914] shadow-[0_2px_8px_rgba(0,0,0,0.3)]">
            <Headphones className="h-[19px] w-[19px]" strokeWidth={1.8} />
          </span>

          <span className="relative z-10 min-w-0">
            <span
              className="
                block
                text-[11px]
                font-bold
                leading-[15px]
                text-white
              "
            >
              Need Help?
            </span>

            <span
              className="
                mt-[1px]
                block
                text-[9.5px]
                font-semibold
                leading-[13px]
                text-[#f6d27a]
              "
            >
              Contact IT Support
            </span>
          </span>
        </a>
      </div>
    </aside>
  );
}

export default function Sidebar({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  return (
    <Suspense fallback={<aside className="flex h-screen w-[240px] shrink-0 flex-col border-r border-[#1b4129] bg-[#0a2914]" />}>
      <SidebarContent onNavigate={onNavigate} />
    </Suspense>
  );
}
