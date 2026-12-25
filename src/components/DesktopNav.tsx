"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { toBanglaDigits } from "@/lib/digits";
import { getMessages, type Lang } from "@/lib/i18n";
import { ActivityIcon, BellIcon, HomeIcon, UserIcon } from "./Icons";

export function DesktopNav({
  lang,
  unreadCount,
}: {
  lang: Lang;
  unreadCount: number;
}) {
  const pathname = usePathname();
  const t = getMessages(lang);

  const items = [
    { href: "/", label: t.homeNavLink, icon: <HomeIcon />, active: pathname === "/" },
    {
      href: "/me",
      label: t.meLink,
      icon: <ActivityIcon />,
      active: pathname.startsWith("/me") || pathname.startsWith("/bookings"),
    },
    {
      href: "/notifications",
      label: t.notificationsLink,
      icon: <BellIcon />,
      badge: unreadCount,
      active: pathname.startsWith("/notifications"),
    },
    {
      href: "/profile",
      label: t.profileNavLink,
      icon: <UserIcon />,
      active: pathname.startsWith("/profile"),
    },
  ];

  return (
    <nav
      aria-label="Desktop navigation"
      className="hidden items-center gap-1 md:flex"
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={`flex min-h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3 text-base text-[#12355B] ${
            item.active
              ? "bg-[#EEF3F8] font-semibold"
              : "font-normal hover:bg-[#EEF3F8]/70"
          }`}
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center">
            {item.icon}
          </span>
          <span>{item.label}</span>
          {item.badge != null && item.badge > 0 && (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#F5B800] px-1.5 py-0.5 text-xs font-semibold text-[#0B1F33]">
              {lang === "bn" ? toBanglaDigits(item.badge) : item.badge}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
