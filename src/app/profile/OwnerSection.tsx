"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  DOCUMENT_ALLOWED_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  MIME_TO_EXT,
  OWNER_DOC_TYPES,
  TRUCK_TYPES,
  VEHICLE_ALLOWED_MIME_TYPES,
  VEHICLE_DOC_TYPES,
  getDocTypeLabel,
  getTruckTypeLabel,
  type DocType,
} from "@/lib/constants";
import { toAsciiDigits, toBanglaDigits } from "@/lib/digits";
import { getMessages, type Lang } from "@/lib/i18n";
import { getSignedFileUrl } from "@/app/actions/storage";
import { saveDocument, saveVehicle } from "./actions";

export interface OwnerVehicle {
  id: string;
  truck_type: string;
  body_type: "open" | "covered";
  plate_number: string;
  capacity_tons: number;
  photo_path: string | null;
  verification_status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  is_fully_verified: boolean;
}

export interface OwnerDocument {
  id: string;
  vehicle_id: string | null;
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

export function OwnerSection({
  lang,
  userId,
  isBlocked,
  vehicles,
  documents,
}: {
  lang: Lang;
  userId: string;
  isBlocked: boolean;
  vehicles: OwnerVehicle[];
  documents: OwnerDocument[];
}) {
  const t = getMessages(lang);
  const router = useRouter();

  const [showForm, setShowForm] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<OwnerVehicle | null>(null);
  const [truckType, setTruckType] = useState("");
  const [bodyType, setBodyType] = useState<"open" | "covered">("covered");
  const [plateNumber, setPlateNumber] = useState("");
  const [capacityTons, setCapacityTons] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [truckBusy, setTruckBusy] = useState(false);
  const [truckError, setTruckError] = useState<string | null>(null);
  const [truckSuccess, setTruckSuccess] = useState<string | null>(null);

  const [docBusyKey, setDocBusyKey] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [docSuccess, setDocSuccess] = useState<string | null>(null);

  function openAddForm() {
    setEditingVehicle(null);
    setTruckType("");
    setBodyType("covered");
    setPlateNumber("");
    setCapacityTons("");
    setPhotoFile(null);
    setTruckError(null);
    setTruckSuccess(null);
    setShowForm(true);
  }

  function openEditForm(v: OwnerVehicle) {
    setEditingVehicle(v);
    setTruckType(v.truck_type);
    setBodyType(v.body_type);
    setPlateNumber(v.plate_number);
    setCapacityTons(String(v.capacity_tons));
    setPhotoFile(null);
    setTruckError(null);
    setTruckSuccess(null);
    setShowForm(true);
  }

  function validateFile(
    file: File,
    allowed: readonly string[]
  ): string | null {
    if (!allowed.includes(file.type)) {
      return t.uploadFileInvalidType;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return t.uploadFileTooLarge;
    }
    return null;
  }

  async function uploadDirect(
    bucket: "vehicles" | "documents",
    file: File
  ): Promise<string> {
    const ext = MIME_TO_EXT[file.type] ?? "bin";
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    const supabase = createClient();

    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, file, {
        upsert: false,
        contentType: file.type,
      });

    if (error) {
      throw new Error(error.message);
    }
    return path;
  }

  async function handleSaveTruck(e: React.FormEvent) {
    e.preventDefault();
    if (truckBusy || isBlocked) return;
    setTruckError(null);
    setTruckSuccess(null);

    if (!truckType) {
      setTruckError(t.truckTypePlaceholder);
      return;
    }
    const cleanPlate = plateNumber.trim();
    if (cleanPlate.length < 6 || cleanPlate.length > 25) {
      setTruckError(t.plateInvalid);
      return;
    }
    const cap = Number(toAsciiDigits(capacityTons.trim()));
    if (!Number.isFinite(cap) || cap < 0.5 || cap > 40) {
      setTruckError(t.capacityInvalid);
      return;
    }
    if (photoFile) {
      const fErr = validateFile(photoFile, VEHICLE_ALLOWED_MIME_TYPES);
      if (fErr) {
        setTruckError(fErr);
        return;
      }
    }

    setTruckBusy(true);
    try {
      let uploadedPath = "";
      if (photoFile) {
        uploadedPath = await uploadDirect("vehicles", photoFile);
      }

      const fd = new FormData();
      if (editingVehicle) fd.set("vehicle_id", editingVehicle.id);
      fd.set("truck_type", truckType);
      fd.set("body_type", bodyType);
      fd.set("plate_number", cleanPlate);
      fd.set("capacity_tons", String(cap));
      if (uploadedPath) fd.set("photo_path", uploadedPath);

      const res = await saveVehicle(fd);
      if (!res.ok) {
        if (res.error === "plate_duplicate") setTruckError(t.plateDuplicate);
        else if (res.error === "plate") setTruckError(t.plateInvalid);
        else if (res.error === "capacity") setTruckError(t.capacityInvalid);
        else setTruckError(t.saveError);
        return;
      }

      setTruckSuccess(t.truckSaved);
      setShowForm(false);
      setEditingVehicle(null);
      setPhotoFile(null);
      router.refresh();
    } catch {
      setTruckError(t.uploadFailed);
    } finally {
      setTruckBusy(false);
    }
  }

  async function handleDocUpload(
    docType: DocType,
    vehicleId: string | null,
    file: File | undefined
  ) {
    if (!file || docBusyKey || isBlocked) return;
    const key = `${docType}:${vehicleId ?? "owner"}`;
    setDocError(null);
    setDocSuccess(null);

    const fErr = validateFile(file, DOCUMENT_ALLOWED_MIME_TYPES);
    if (fErr) {
      setDocError(fErr);
      return;
    }

    setDocBusyKey(key);
    try {
      const storagePath = await uploadDirect("documents", file);
      const fd = new FormData();
      fd.set("doc_type", docType);
      if (vehicleId) fd.set("vehicle_id", vehicleId);
      fd.set("storage_path", storagePath);

      const res = await saveDocument(fd);
      if (!res.ok) {
        setDocError(t.saveError);
        return;
      }

      setDocSuccess(t.docSaved);
      router.refresh();
    } catch {
      setDocError(t.uploadFailed);
    } finally {
      setDocBusyKey(null);
    }
  }

  async function openSigned(bucket: "documents" | "vehicles", path: string) {
    setDocError(null);
    const res = await getSignedFileUrl(bucket, path);
    if (!res.url) {
      setDocError(t.genericError);
      return;
    }
    window.open(res.url, "_blank", "noopener,noreferrer");
  }

  function findDoc(docType: DocType, vehicleId: string | null) {
    return documents.find(
      (d) => d.doc_type === docType && (d.vehicle_id ?? null) === vehicleId
    );
  }

  function renderDocRow(docType: DocType, vehicleId: string | null) {
    const doc = findDoc(docType, vehicleId);
    const key = `${docType}:${vehicleId ?? "owner"}`;
    const isBusy = docBusyKey === key;

    return (
      <div
        key={key}
        className="flex flex-col gap-2 rounded-[10px] border border-[#12355B]/15 bg-[#EEF3F8]/50 p-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-semibold text-[#0B1F33]">
              {getDocTypeLabel(docType, lang)}
            </span>
            {doc ? (
              <StatusBadge status={doc.status} lang={lang} />
            ) : (
              <span className="text-sm text-[#0B1F33]/70">
                {t.docNotUploaded}
              </span>
            )}
          </div>
          {doc?.status === "rejected" && doc.rejection_reason && (
            <p className="mt-1 text-sm font-semibold text-[#D64545]">
              {t.rejectionReasonLabel} {doc.rejection_reason}
            </p>
          )}
          {doc?.status === "approved" && (
            <p className="mt-1 text-xs text-[#0B1F33]/70">{t.docReplaceWarn}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {doc && (
            <button
              type="button"
              onClick={() => openSigned("documents", doc.storage_path)}
              className="min-h-12 px-3 text-sm font-semibold text-[#1B7F79]"
            >
              {t.docViewBtn}
            </button>
          )}

          {!isBlocked && (
            <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-sm font-semibold text-[#12355B]">
              {isBusy
                ? t.saving
                : doc
                  ? t.docReplaceBtn
                  : t.docUploadBtn}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="sr-only"
                disabled={isBusy || Boolean(docBusyKey)}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  void handleDocUpload(docType, vehicleId, f);
                }}
              />
            </label>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-6">
      {/* Owner-level documents: NID & License */}
      <section className="rounded-xl bg-white p-6">
        <h2 className="text-lg font-semibold text-[#12355B]">
          {t.myDocsTitle}
        </h2>
        <p className="mt-1 text-sm text-[#0B1F33]/80">{t.docHint}</p>

        {docError && (
          <p role="alert" className="mt-3 text-sm font-semibold text-[#D64545]">
            {docError}
          </p>
        )}
        {docSuccess && (
          <p role="status" className="mt-3 text-sm font-semibold text-[#2E9E5B]">
            {docSuccess}
          </p>
        )}

        <div className="mt-4 space-y-3">
          {OWNER_DOC_TYPES.map((dt) => renderDocRow(dt, null))}
        </div>
      </section>

      {/* Owner's Trucks */}
      <section className="rounded-xl bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-[#12355B]">
            {t.myTrucksTitle}
          </h2>
          {!isBlocked && !showForm && (
            <button
              type="button"
              onClick={openAddForm}
              className="min-h-12 rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-sm font-semibold text-[#1B7F79]"
            >
              {t.addTruckTitle}
            </button>
          )}
        </div>

        {truckSuccess && (
          <p role="status" className="mt-3 text-sm font-semibold text-[#2E9E5B]">
            {truckSuccess}
          </p>
        )}

        {vehicles.length === 0 && !showForm && (
          <p className="mt-4 text-base text-[#0B1F33]/75">{t.noTrucks}</p>
        )}

        <div className="mt-4 space-y-4">
          {vehicles.map((v) => (
            <div
              key={v.id}
              className="rounded-xl border border-[#12355B]/15 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold text-[#12355B]">
                      {getTruckTypeLabel(v.truck_type, lang)} •{" "}
                      {v.body_type === "covered" ? t.bodyCovered : t.bodyOpen}
                    </span>
                    <StatusBadge status={v.verification_status} lang={lang} />
                    {v.is_fully_verified && (
                      <span className="inline-block rounded-full bg-[#2E9E5B]/15 px-3 py-1 text-xs font-semibold text-[#2E9E5B]">
                        {t.statusVerified}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-base text-[#0B1F33]">
                    {v.plate_number} •{" "}
                    {lang === "bn"
                      ? toBanglaDigits(v.capacity_tons)
                      : v.capacity_tons}{" "}
                    {lang === "bn" ? "টন" : "ton"}
                  </p>
                  {v.verification_status === "rejected" && v.rejection_reason && (
                    <p className="mt-1 text-sm font-semibold text-[#D64545]">
                      {t.rejectionReasonLabel} {v.rejection_reason}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {v.photo_path && (
                    <button
                      type="button"
                      onClick={() => openSigned("vehicles", v.photo_path!)}
                      className="min-h-12 px-3 text-sm font-semibold text-[#1B7F79]"
                    >
                      {t.truckPhotoView}
                    </button>
                  )}
                  {!isBlocked && (
                    <button
                      type="button"
                      onClick={() => openEditForm(v)}
                      className="min-h-12 rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-sm font-semibold text-[#12355B]"
                    >
                      {t.edit}
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 space-y-2 border-t border-[#12355B]/10 pt-3">
                <p className="text-sm font-semibold text-[#0B1F33]">
                  {t.vehicleDocsTitle}
                </p>
                {VEHICLE_DOC_TYPES.map((dt) => renderDocRow(dt, v.id))}
              </div>
            </div>
          ))}
        </div>

        {showForm && (
          <form
            onSubmit={handleSaveTruck}
            className="mt-5 space-y-4 border-t border-[#12355B]/10 pt-5"
            noValidate
          >
            <h3 className="text-base font-semibold text-[#12355B]">
              {editingVehicle ? t.editTruckTitle : t.addTruckTitle}
            </h3>

            {editingVehicle?.verification_status === "approved" && (
              <p className="rounded-[10px] bg-[#F5B800]/25 px-3 py-2 text-sm text-[#0B1F33]">
                {t.editApprovedWarn}
              </p>
            )}

            <div>
              <label
                htmlFor="truck_type"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.truckTypeLabel}
              </label>
              <select
                id="truck_type"
                value={truckType}
                onChange={(e) => setTruckType(e.target.value)}
                className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33] focus:border-[#12355B] focus:outline-none"
              >
                <option value="">{t.truckTypePlaceholder}</option>
                {TRUCK_TYPES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {lang === "bn" ? opt.bn : opt.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="body_type"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.bodyTypeLabel}
              </label>
              <select
                id="body_type"
                value={bodyType}
                onChange={(e) =>
                  setBodyType(e.target.value === "open" ? "open" : "covered")
                }
                className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33] focus:border-[#12355B] focus:outline-none"
              >
                <option value="covered">{t.bodyCovered}</option>
                <option value="open">{t.bodyOpen}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="plate_number"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.plateLabel}
              </label>
              <input
                id="plate_number"
                type="text"
                maxLength={25}
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                placeholder={t.platePlaceholder}
                className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33] focus:border-[#12355B] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="capacity_tons"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.capacityLabel}
              </label>
              <input
                id="capacity_tons"
                type="text"
                inputMode="decimal"
                value={capacityTons}
                onChange={(e) => setCapacityTons(e.target.value)}
                placeholder="10"
                className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33] focus:border-[#12355B] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="truck_photo"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.truckPhotoLabel}
              </label>
              <label
                htmlFor="truck_photo"
                className="mt-2 flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl border border-[#12355B]/25 bg-white px-4 text-sm font-semibold text-[#12355B]"
              >
                {photoFile ? photoFile.name : t.docUploadBtn}
                <input
                  id="truck_photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            </div>

            {truckError && (
              <p role="alert" className="text-sm font-semibold text-[#D64545]">
                {truckError}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={truckBusy}
                className="h-[52px] flex-1 rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white disabled:opacity-60"
              >
                {truckBusy ? t.saving : t.saveTruck}
              </button>
              <button
                type="button"
                disabled={truckBusy}
                onClick={() => {
                  setShowForm(false);
                  setEditingVehicle(null);
                  setTruckError(null);
                }}
                className="h-[52px] rounded-xl border border-[#12355B]/25 bg-white px-5 text-base font-semibold text-[#0B1F33]"
              >
                {t.cancel}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
