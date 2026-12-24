"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  getDocTypeLabel,
  getTruckTypeLabel,
  type DocType,
} from "@/lib/constants";
import { getDistrictLabel } from "@/lib/districts";
import { toBanglaDigits } from "@/lib/digits";
import { getMessages, type Lang } from "@/lib/i18n";
import { getSignedFileUrl } from "@/app/actions/storage";
import { reviewDocument, reviewVehicle, setUserBlocked } from "./actions";

export interface AdminUserRow {
  id: string;
  phone: string;
  name: string | null;
  role: string | null;
  district: string | null;
  is_blocked: boolean;
  is_verified: boolean;
}

export interface AdminVehicleRow {
  id: string;
  owner_id: string;
  owner_name: string;
  owner_phone: string;
  truck_type: string;
  body_type: string;
  plate_number: string;
  capacity_tons: number;
  photo_path: string | null;
  verification_status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
}

export interface AdminDocumentRow {
  id: string;
  owner_id: string;
  owner_name: string;
  owner_phone: string;
  vehicle_id: string | null;
  vehicle_plate: string | null;
  doc_type: DocType;
  storage_path: string;
  status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
}

function StatusBadge({
  status,
  lang,
}: {
  status: "pending" | "approved" | "rejected";
  lang: Lang;
}) {
  const t = getMessages(lang);
  if (status === "approved") {
    return (
      <span className="inline-block rounded-full bg-[#2E9E5B]/15 px-3 py-1 text-xs font-semibold text-[#2E9E5B]">
        {t.statusApproved}
      </span>
    );
  }
  if (status === "rejected") {
    return (
      <span className="inline-block rounded-full bg-[#D64545]/15 px-3 py-1 text-xs font-semibold text-[#D64545]">
        {t.statusRejected}
      </span>
    );
  }
  return (
    <span className="inline-block rounded-full bg-[#F5B800] px-3 py-1 text-xs font-semibold text-[#0B1F33]">
      {t.statusPending}
    </span>
  );
}

export function AdminDashboard({
  lang,
  adminId,
  vehicles,
  documents,
  users,
}: {
  lang: Lang;
  adminId: string;
  vehicles: AdminVehicleRow[];
  documents: AdminDocumentRow[];
  users: AdminUserRow[];
}) {
  const t = getMessages(lang);
  const router = useRouter();

  const [tab, setTab] = useState<"queue" | "users">("queue");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function openSigned(bucket: "documents" | "vehicles", path: string) {
    setError(null);
    const res = await getSignedFileUrl(bucket, path);
    if (!res.url) {
      setError(t.adminActionError);
      return;
    }
    window.open(res.url, "_blank", "noopener,noreferrer");
  }

  async function handleReviewVehicle(
    id: string,
    decision: "approved" | "rejected"
  ) {
    if (busyKey) return;
    setError(null);
    setMessage(null);
    const reason = reasons[`v:${id}`] ?? "";
    if (decision === "rejected" && reason.trim().length < 3) {
      setError(t.adminRejectReasonRequired);
      return;
    }

    setBusyKey(`v:${id}`);
    try {
      const res = await reviewVehicle(id, decision, reason);
      if (!res.ok) {
        setError(
          res.error === "reason_required"
            ? t.adminRejectReasonRequired
            : t.adminActionError
        );
        return;
      }
      setMessage(t.adminActionDone);
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleReviewDoc(
    id: string,
    decision: "approved" | "rejected"
  ) {
    if (busyKey) return;
    setError(null);
    setMessage(null);
    const reason = reasons[`d:${id}`] ?? "";
    if (decision === "rejected" && reason.trim().length < 3) {
      setError(t.adminRejectReasonRequired);
      return;
    }

    setBusyKey(`d:${id}`);
    try {
      const res = await reviewDocument(id, decision, reason);
      if (!res.ok) {
        setError(
          res.error === "reason_required"
            ? t.adminRejectReasonRequired
            : t.adminActionError
        );
        return;
      }
      setMessage(t.adminActionDone);
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleBlock(u: AdminUserRow) {
    if (busyKey || u.id === adminId) return;
    setError(null);
    setMessage(null);
    setBusyKey(`u:${u.id}`);
    try {
      const res = await setUserBlocked(u.id, !u.is_blocked);
      if (!res.ok) {
        setError(t.adminActionError);
        return;
      }
      setMessage(t.adminActionDone);
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  const queueEmpty = vehicles.length === 0 && documents.length === 0;

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-semibold text-[#12355B]">
            {t.adminTitle}
          </h1>
          <Link
            href="/profile"
            className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
          >
            {t.backToProfile}
          </Link>
        </div>

        <div className="mt-4 flex gap-2 border-b border-[#12355B]/10 pb-3">
          <button
            type="button"
            onClick={() => setTab("queue")}
            className={`min-h-12 rounded-[10px] px-5 text-sm font-semibold ${
              tab === "queue"
                ? "bg-[#12355B] text-white"
                : "border border-[#12355B]/20 bg-white text-[#12355B]"
            }`}
          >
            {t.adminTabQueue} ({vehicles.length + documents.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("users")}
            className={`min-h-12 rounded-[10px] px-5 text-sm font-semibold ${
              tab === "users"
                ? "bg-[#12355B] text-white"
                : "border border-[#12355B]/20 bg-white text-[#12355B]"
            }`}
          >
            {t.adminTabUsers} ({users.length})
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-4 text-sm font-semibold text-[#D64545]">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="mt-4 text-sm font-semibold text-[#2E9E5B]">
            {message}
          </p>
        )}
      </section>

      {tab === "queue" && (
        <div className="space-y-6">
          {queueEmpty && (
            <section className="rounded-xl bg-white p-6">
              <p className="text-base text-[#0B1F33]/75">{t.adminEmptyQueue}</p>
            </section>
          )}

          {vehicles.length > 0 && (
            <section className="rounded-xl bg-white p-6">
              <h2 className="text-lg font-semibold text-[#12355B]">
                {t.adminTrucksHeading}
              </h2>
              <div className="mt-4 space-y-4">
                {vehicles.map((v) => {
                  const key = `v:${v.id}`;
                  const busy = busyKey === key;
                  return (
                    <div
                      key={v.id}
                      className="rounded-xl border border-[#12355B]/15 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold text-[#12355B]">
                            {v.plate_number}
                          </span>
                          <StatusBadge
                            status={v.verification_status}
                            lang={lang}
                          />
                        </div>
                        {v.photo_path && (
                          <button
                            type="button"
                            onClick={() => openSigned("vehicles", v.photo_path!)}
                            className="min-h-12 px-3 text-sm font-semibold text-[#1B7F79]"
                          >
                            {t.adminPreviewFile}
                          </button>
                        )}
                      </div>

                      <p className="mt-1 text-sm text-[#0B1F33]">
                        {getTruckTypeLabel(v.truck_type, lang)} •{" "}
                        {v.body_type === "covered" ? t.bodyCovered : t.bodyOpen}{" "}
                        •{" "}
                        {lang === "bn"
                          ? toBanglaDigits(v.capacity_tons)
                          : v.capacity_tons}{" "}
                        {lang === "bn" ? "টন" : "ton"}
                      </p>
                      <p className="mt-1 text-sm text-[#0B1F33]/75">
                        {v.owner_name} ({v.owner_phone})
                      </p>

                      {v.verification_status === "rejected" &&
                        v.rejection_reason && (
                          <p className="mt-1 text-sm font-semibold text-[#D64545]">
                            {t.rejectionReasonLabel} {v.rejection_reason}
                          </p>
                        )}

                      <input
                        type="text"
                        value={reasons[key] ?? ""}
                        onChange={(e) =>
                          setReasons((prev) => ({
                            ...prev,
                            [key]: e.target.value,
                          }))
                        }
                        placeholder={t.adminRejectReasonPlaceholder}
                        className="mt-3 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-sm text-[#0B1F33]"
                      />

                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          disabled={busy || Boolean(busyKey)}
                          onClick={() => handleReviewVehicle(v.id, "approved")}
                          className="min-h-12 flex-1 rounded-[10px] bg-[#2E9E5B] px-4 text-sm font-semibold text-white disabled:opacity-60"
                        >
                          {busy ? t.adminWorking : t.adminApprove}
                        </button>
                        <button
                          type="button"
                          disabled={busy || Boolean(busyKey)}
                          onClick={() => handleReviewVehicle(v.id, "rejected")}
                          className="min-h-12 flex-1 rounded-[10px] border border-[#D64545] bg-white px-4 text-sm font-semibold text-[#D64545] disabled:opacity-60"
                        >
                          {t.adminReject}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {documents.length > 0 && (
            <section className="rounded-xl bg-white p-6">
              <h2 className="text-lg font-semibold text-[#12355B]">
                {t.adminDocsHeading}
              </h2>
              <div className="mt-4 space-y-4">
                {documents.map((d) => {
                  const key = `d:${d.id}`;
                  const busy = busyKey === key;
                  return (
                    <div
                      key={d.id}
                      className="rounded-xl border border-[#12355B]/15 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold text-[#12355B]">
                            {getDocTypeLabel(d.doc_type, lang)}
                          </span>
                          <StatusBadge status={d.status} lang={lang} />
                        </div>
                        <button
                          type="button"
                          onClick={() => openSigned("documents", d.storage_path)}
                          className="min-h-12 px-3 text-sm font-semibold text-[#1B7F79]"
                        >
                          {t.adminPreviewFile}
                        </button>
                      </div>

                      <p className="mt-1 text-sm text-[#0B1F33]/75">
                        {d.owner_name} ({d.owner_phone})
                        {d.vehicle_plate ? ` • ${d.vehicle_plate}` : ""}
                      </p>

                      {d.status === "rejected" && d.rejection_reason && (
                        <p className="mt-1 text-sm font-semibold text-[#D64545]">
                          {t.rejectionReasonLabel} {d.rejection_reason}
                        </p>
                      )}

                      <input
                        type="text"
                        value={reasons[key] ?? ""}
                        onChange={(e) =>
                          setReasons((prev) => ({
                            ...prev,
                            [key]: e.target.value,
                          }))
                        }
                        placeholder={t.adminRejectReasonPlaceholder}
                        className="mt-3 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-sm text-[#0B1F33]"
                      />

                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          disabled={busy || Boolean(busyKey)}
                          onClick={() => handleReviewDoc(d.id, "approved")}
                          className="min-h-12 flex-1 rounded-[10px] bg-[#2E9E5B] px-4 text-sm font-semibold text-white disabled:opacity-60"
                        >
                          {busy ? t.adminWorking : t.adminApprove}
                        </button>
                        <button
                          type="button"
                          disabled={busy || Boolean(busyKey)}
                          onClick={() => handleReviewDoc(d.id, "rejected")}
                          className="min-h-12 flex-1 rounded-[10px] border border-[#D64545] bg-white px-4 text-sm font-semibold text-[#D64545] disabled:opacity-60"
                        >
                          {t.adminReject}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {tab === "users" && (
        <section className="rounded-xl bg-white p-6">
          {users.length === 0 ? (
            <p className="text-base text-[#0B1F33]/75">{t.adminEmptyUsers}</p>
          ) : (
            <div className="space-y-3">
              {users.map((u) => {
                const busy = busyKey === `u:${u.id}`;
                return (
                  <div
                    key={u.id}
                    className="flex flex-col gap-3 rounded-xl border border-[#12355B]/15 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-[#12355B]">
                          {u.name ?? "-"}
                        </span>
                        {u.role === "owner" && u.is_verified && (
                          <span className="inline-block rounded-full bg-[#2E9E5B]/15 px-3 py-1 text-xs font-semibold text-[#2E9E5B]">
                            {t.statusVerified}
                          </span>
                        )}
                        {u.is_blocked && (
                          <span className="inline-block rounded-full bg-[#D64545]/15 px-3 py-1 text-xs font-semibold text-[#D64545]">
                            {t.adminBlockedBadge}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-[#0B1F33]/80">
                        {u.phone} • {u.role ?? "-"} •{" "}
                        {u.district ? getDistrictLabel(u.district, lang) : "-"}
                      </p>
                    </div>

                    {u.id !== adminId && (
                      <button
                        type="button"
                        disabled={busy || Boolean(busyKey)}
                        onClick={() => handleToggleBlock(u)}
                        className={`min-h-12 shrink-0 rounded-[10px] px-4 text-sm font-semibold disabled:opacity-60 ${
                          u.is_blocked
                            ? "border border-[#2E9E5B] bg-white text-[#2E9E5B]"
                            : "border border-[#D64545] bg-white text-[#D64545]"
                        }`}
                      >
                        {busy
                          ? t.adminWorking
                          : u.is_blocked
                            ? t.adminUnblock
                            : t.adminBlock}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
