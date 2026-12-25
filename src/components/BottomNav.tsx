"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { toBanglaDigits } from "@/lib/digits";
import { getMessages, type Lang } from "@/lib/i18n";
import { ActivityIcon, BellIcon, HomeIcon, UserIcon } from "./Icons";

export function BottomNav({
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
      label: t.profile,
      icon: <UserIcon />,
      active: pathname.startsWith("/profile"),
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#12355B]/15 bg-white sm:hidden"
    >
      <div className="mx-auto grid max-w-2xl grid-cols-4">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold ${
              item.active ? "text-[#12355B]" : "text-[#0B1F33]/65"
            }`}
          >
            <span className="relative flex h-6 w-6 items-center justify-center">
              {item.icon}
              {item.badge != null && item.badge > 0 && (
                <span className="absolute -right-2.5 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-[#F5B800] px-1 text-[10px] font-semibold leading-4 text-[#0B1F33]">
                  {lang === "bn" ? toBanglaDigits(item.badge) : item.badge}
                </span>
              )}
            </span>
            <span className="whitespace-nowrap">{item.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
