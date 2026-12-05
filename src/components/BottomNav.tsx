"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { InstallAppTab } from "./InstallAppTab";

const TABS = [
  {
    href: "/sessions",
    label: "My bookings",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" width={20} height={20}>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
        <path d="M9 15l2 2 4-4" />
      </svg>
    ),
  },
  {
    // Home sits where Coach Ted used to (Guy, 2026-12): Home holds the
    // important bits (next class, check-ins) and was hard to get back to.
    // Ted now has his own card on Home.
    href: "/",
    label: "Home",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" width={20} height={20}>
        <path d="M3 11l9-8 9 8" />
        <path d="M5 10v10a1 1 0 001 1h4v-6h4v6h4a1 1 0 001-1V10" />
      </svg>
    ),
  },
  {
    href: "/progress",
    label: "Progress",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" width={20} height={20}>
        <path d="M4 19h16" />
        <path d="M4 15l4-5 4 3 6-8" />
      </svg>
    ),
  },
  {
    href: "/account",
    label: "Profile",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" width={20} height={20}>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
      </svg>
    ),
  },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 flex justify-around items-center bg-blueprint-bg border-t border-blueprint-line pt-2"
      style={{ paddingBottom: "max(0.6rem, env(safe-area-inset-bottom))" }}
    >
      {TABS.map((tab) => {
        // "/" would prefix-match every page, so Home is active only on itself.
        const isActive = tab.href === "/" ? pathname === "/" : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            data-tour={tab.href}
            className={`flex flex-col items-center gap-1 px-3 ${
              isActive ? "text-blueprint-accent" : "text-blueprint-ink"
            }`}
          >
            {tab.icon}
            <span className="text-[10px]">{tab.label}</span>
          </Link>
        );
      })}
      <InstallAppTab />
    </nav>
  );
}
