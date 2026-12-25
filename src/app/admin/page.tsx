import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import type { DocType } from "@/lib/constants";
import {
  AdminDashboard,
  type AdminDocumentRow,
  type AdminUserRow,
  type AdminVehicleRow,
} from "./AdminDashboard";

export default async function AdminPage() {
  const lang = await getServerLang();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: me } = await supabase
    .from("users")
    .select("role, is_blocked")
    .eq("id", user.id)
    .maybeSingle();

  if (!me || me.role !== "admin" || me.is_blocked) {
    redirect("/profile");
  }

  const t = getMessages(lang);
  const [
    { data: usersData, error: usersErr },
    { data: vehiclesData, error: vehiclesErr },
    { data: docsData, error: docsErr },
  ] =
    await Promise.all([
      supabase
        .from("users")
        .select("id, phone, name, role, district, is_blocked")
        .order("created_at", { ascending: false }),
      supabase
        .from("vehicles")
        .select(
          "id, owner_id, truck_type, body_type, plate_number, capacity_tons, photo_path, verification_status, rejection_reason"
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("documents")
        .select(
          "id, owner_id, vehicle_id, doc_type, storage_path, status, rejection_reason"
        )
        .order("created_at", { ascending: false }),
    ]);

  const userMap = new Map(
    (usersData ?? []).map((u) => [
      u.id,
      { name: u.name ?? "-", phone: u.phone },
    ])
  );
  const plateMap = new Map(
    (vehiclesData ?? []).map((v) => [v.id, v.plate_number])
  );

  const vehicles: AdminVehicleRow[] = (vehiclesData ?? []).map((v) => ({
    id: v.id,
    owner_id: v.owner_id,
    owner_name: userMap.get(v.owner_id)?.name ?? "-",
    owner_phone: userMap.get(v.owner_id)?.phone ?? "-",
    truck_type: v.truck_type,
    body_type: v.body_type,
    plate_number: v.plate_number,
    capacity_tons: Number(v.capacity_tons),
    photo_path: v.photo_path,
    verification_status: v.verification_status as
      | "pending"
      | "approved"
      | "rejected",
    rejection_reason: v.rejection_reason,
  }));

  const documents: AdminDocumentRow[] = (docsData ?? []).map((d) => ({
    id: d.id,
    owner_id: d.owner_id,
    owner_name: userMap.get(d.owner_id)?.name ?? "-",
    owner_phone: userMap.get(d.owner_id)?.phone ?? "-",
    vehicle_id: d.vehicle_id,
    vehicle_plate: d.vehicle_id ? plateMap.get(d.vehicle_id) ?? null : null,
    doc_type: d.doc_type as DocType,
    storage_path: d.storage_path,
    status: d.status as "pending" | "approved" | "rejected",
    rejection_reason: d.rejection_reason,
  }));

  const ownerVerifiedResults = await Promise.all(
    (usersData ?? []).map(async (u) => {
      if (u.role !== "owner") return [u.id, false] as const;
      const { data } = await supabase.rpc("is_owner_verified", {
        p_owner_id: u.id,
      });
      return [u.id, Boolean(data)] as const;
    })
  );
  const verifiedMap = new Map(ownerVerifiedResults);

  const users: AdminUserRow[] = (usersData ?? []).map((u) => ({
    id: u.id,
    phone: u.phone,
    name: u.name,
    role: u.role,
    district: u.district,
    is_blocked: Boolean(u.is_blocked),
    is_verified: Boolean(verifiedMap.get(u.id)),
  }));

  const hasError = Boolean(usersErr || vehiclesErr || docsErr);

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl px-4 py-6 sm:py-8">
        {hasError ? (
          <section className="rounded-xl bg-white p-4 sm:p-6">
            <p role="alert" className="text-base font-semibold text-[#D64545]">
              {t.loadErrorText}
            </p>
          </section>
        ) : (
          <AdminDashboard
            lang={lang}
            adminId={user.id}
            vehicles={vehicles}
            documents={documents}
            users={users}
          />
        )}
      </main>
    </div>
  );
}
