"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getMessages, type Lang } from "@/lib/i18n";
import { markAllNotificationsRead, markNotificationRead } from "./actions";

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  created_at: string;
}

export function NotificationsList({
  lang,
  items,
}: {
  lang: Lang;
  items: NotificationItem[];
}) {
  const t = getMessages(lang);
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasUnread = items.some((n) => !n.is_read);

  async function handleReadOne(id: string) {
    if (busy) return;
    setError(null);
    setBusy(id);
    try {
      const res = await markNotificationRead(id);
      if (!res.ok) setError(t.notificationsError);
      else router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function handleReadAll() {
    if (busy) return;
    setError(null);
    setBusy("all");
    try {
      const res = await markAllNotificationsRead();
      if (!res.ok) setError(t.notificationsError);
      else router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="rounded-xl bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-[#12355B]">
          {t.notificationsTitle}
        </h1>
        {hasUnread && (
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={handleReadAll}
            className="min-h-12 text-sm font-semibold text-[#1B7F79] disabled:opacity-60"
          >
            {t.markAllReadBtn}
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-[#D64545]">
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <p className="mt-4 text-base text-[#0B1F33]/80">
          {t.notificationsEmpty}
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {items.map((n) => {
            const href =
              n.entity_type === "booking" && n.entity_id
                ? `/bookings/${n.entity_id}`
                : n.entity_type === "post" && n.entity_id
                  ? `/posts/${n.entity_id}`
                  : null;

            return (
              <div
                key={n.id}
                className={`rounded-xl border p-4 ${
                  n.is_read
                    ? "border-[#12355B]/15 bg-white"
                    : "border-[#F5B800] bg-[#EEF3F8]/60"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold text-[#12355B]">
                      {n.title}
                    </span>
                    {!n.is_read && (
                      <span className="inline-block rounded-full bg-[#F5B800] px-2.5 py-0.5 text-xs font-semibold text-[#0B1F33]">
                        {t.unreadBadge}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[#0B1F33]/70">
                    {new Date(n.created_at).toLocaleString(
                      lang === "bn" ? "bn-BD" : "en-GB"
                    )}
                  </span>
                </div>

                {n.body && (
                  <p className="mt-1 text-sm text-[#0B1F33]">{n.body}</p>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-4">
                  {href && (
                    <Link
                      href={href}
                      className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
                    >
                      {t.openItemLink}
                    </Link>
                  )}
                  {!n.is_read && (
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => handleReadOne(n.id)}
                      className="min-h-12 text-sm font-semibold text-[#12355B] disabled:opacity-60"
                    >
                      {t.markReadBtn}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
