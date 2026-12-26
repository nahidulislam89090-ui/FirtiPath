import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { getCargoTypeLabel } from "@/lib/constants";
import { formatBdt, formatDateLabel } from "@/lib/dates";
import { toBanglaDigits } from "@/lib/digits";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { BookingActions } from "./BookingActions";
import { BookingDetailsForm } from "./BookingDetailsForm";

export default async function BookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lang = await getServerLang();
  const t = getMessages(lang);
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: me }, { data: booking }] = await Promise.all([
    supabase
      .from("users")
      .select("is_blocked")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("bookings")
      .select(
        "id, post_id, owner_id, customer_id, trip_date, price, cargo_type, weight_tons, status, cancel_reason"
      )
      .eq("id", id)
      .maybeSingle(),
  ]);

  if (!booking) {
    notFound();
  }

  const isCustomer = booking.customer_id === user.id;
  const isOwner = booking.owner_id === user.id;
  const isBlocked = Boolean(me?.is_blocked);
  const rateeId = isOwner ? booking.customer_id : booking.owner_id;

  const [{ data: contactsRows }, { data: events }, { data: myRating }] =
    await Promise.all([
      booking.status !== "cancelled"
        ? supabase.rpc("get_booking_contacts", { p_booking_id: id })
        : Promise.resolve({ data: null }),
      supabase
        .from("booking_events")
        .select("id, to_status, note, created_at")
        .eq("booking_id", id)
        .order("created_at", { ascending: true }),
      supabase
        .from("ratings")
        .select("stars, comment")
        .eq("booking_id", id)
        .eq("rater_id", user.id)
        .maybeSingle(),
    ]);

  const contacts = Array.isArray(contactsRows) ? contactsRows[0] : contactsRows;
  const missingDetails =
    !contacts?.pickup_address ||
    !contacts?.drop_address ||
    !contacts?.pickup_contact_name ||
    !contacts?.drop_contact_name;

  const statusLabels: Record<string, string> = {
    accepted: t.statusAccepted,
    picked_up: t.statusPickedUp,
    in_transit: t.statusInTransit,
    delivered: t.statusDelivered,
    completed: t.statusCompleted,
    cancelled: t.statusCancelled,
  };

  const supportPhone = process.env.NEXT_PUBLIC_SUPPORT_PHONE?.trim() || null;

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl space-y-4 px-4 pb-24 pt-6 sm:space-y-6 sm:py-8">
        <section className="rounded-xl bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-semibold text-[#12355B]">
              {t.bookingTitle}
            </h1>
            <Link
              href="/me"
              className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
            >
              {t.meLink}
            </Link>
          </div>

          <span
            className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold ${
              booking.status === "cancelled"
                ? "bg-[#D64545]/15 text-[#D64545]"
                : "bg-[#2E9E5B]/15 text-[#2E9E5B]"
            }`}
          >
            {statusLabels[booking.status] ?? booking.status}
          </span>

          {booking.status === "cancelled" && booking.cancel_reason && (
            <p className="mt-3 rounded-[10px] bg-[#D64545]/10 px-4 py-2 text-sm font-semibold text-[#D64545]">
              {t.rejectionReasonLabel} {booking.cancel_reason}
            </p>
          )}

          <dl className="mt-4 divide-y divide-[#12355B]/10 border-t border-[#12355B]/10 text-base">
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-[#0B1F33]/80">{t.agreedPriceLabel}</dt>
              <dd className="font-semibold text-[#12355B]">
                {formatBdt(Number(booking.price), lang)}
              </dd>
            </div>
            <div className="py-2 text-sm text-[#0B1F33]/80">
              {t.cashOnDelivery}
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-[#0B1F33]/80">{t.dateLabel}</dt>
              <dd className="font-semibold text-[#0B1F33]">
                {formatDateLabel(booking.trip_date, lang)}
              </dd>
            </div>
            {booking.cargo_type && (
              <div className="flex flex-wrap justify-between gap-2 py-3">
                <dt className="text-[#0B1F33]/80">{t.cargoTypeLabel}</dt>
                <dd className="font-semibold text-[#0B1F33]">
                  {getCargoTypeLabel(booking.cargo_type, lang)}
                </dd>
              </div>
            )}
            {booking.weight_tons != null && (
              <div className="flex flex-wrap justify-between gap-2 py-3">
                <dt className="text-[#0B1F33]/80">{t.weightLabel}</dt>
                <dd className="font-semibold text-[#0B1F33]">
                  {lang === "bn"
                    ? toBanglaDigits(booking.weight_tons)
                    : booking.weight_tons}{" "}
                  {t.unitTon}
                </dd>
              </div>
            )}
          </dl>
        </section>

        <BookingActions
          lang={lang}
          bookingId={id}
          status={booking.status}
          isOwner={isOwner}
          isCustomer={isCustomer}
          isBlocked={isBlocked}
          rateeId={rateeId}
          supportPhone={supportPhone}
          existingRating={myRating ?? null}
        />

        {contacts && (
          <section className="rounded-xl bg-white p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-[#12355B]">
              {t.contactsTitle}
            </h2>

            <dl className="mt-3 space-y-2 text-base">
              <div>
                <dt className="inline font-semibold">{t.ownerPhoneLabel}: </dt>
                <dd className="inline">
                  {lang === "bn"
                    ? toBanglaDigits(contacts.owner_phone)
                    : contacts.owner_phone}
                </dd>
              </div>
              <div>
                <dt className="inline font-semibold">{t.customerPhoneLabel}: </dt>
                <dd className="inline">
                  {lang === "bn"
                    ? toBanglaDigits(contacts.customer_phone)
                    : contacts.customer_phone}
                </dd>
              </div>

              {missingDetails ? (
                isOwner && (
                  <p className="mt-2 text-sm text-[#0B1F33]/80">
                    {t.detailsPendingNotice}
                  </p>
                )
              ) : (
                <div className="mt-3 space-y-3 border-t border-[#12355B]/10 pt-3">
                  <div>
                    <dt className="text-sm text-[#0B1F33]/80">
                      {t.pickupAddressLabel}
                    </dt>
                    <dd className="font-semibold text-[#0B1F33]">
                      {contacts.pickup_address}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <dt className="text-sm text-[#0B1F33]/80">
                        {t.pickupContactNameLabel}
                      </dt>
                      <dd className="font-semibold text-[#0B1F33]">
                        {contacts.pickup_contact_name}
                      </dd>
                      {contacts.pickup_contact_phone && (
                        <dd className="text-base text-[#0B1F33]">
                          {lang === "bn"
                            ? toBanglaDigits(contacts.pickup_contact_phone)
                            : contacts.pickup_contact_phone}
                        </dd>
                      )}
                    </div>
                    {contacts.pickup_contact_phone && (
                      <a
                        href={`tel:${contacts.pickup_contact_phone.replace(/[^\d+]/g, "")}`}
                        className="inline-flex min-h-12 items-center rounded-xl border border-[#1B7F79] bg-white px-4 text-sm font-semibold text-[#1B7F79]"
                      >
                        {t.callBtn}
                      </a>
                    )}
                  </div>

                  <div className="border-t border-[#12355B]/10 pt-3">
                    <dt className="text-sm text-[#0B1F33]/80">
                      {t.dropAddressLabel}
                    </dt>
                    <dd className="font-semibold text-[#0B1F33]">
                      {contacts.drop_address}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <dt className="text-sm text-[#0B1F33]/80">
                        {t.dropContactNameLabel}
                      </dt>
                      <dd className="font-semibold text-[#0B1F33]">
                        {contacts.drop_contact_name}
                      </dd>
                      {contacts.drop_contact_phone && (
                        <dd className="text-base text-[#0B1F33]">
                          {lang === "bn"
                            ? toBanglaDigits(contacts.drop_contact_phone)
                            : contacts.drop_contact_phone}
                        </dd>
                      )}
                    </div>
                    {contacts.drop_contact_phone && (
                      <a
                        href={`tel:${contacts.drop_contact_phone.replace(/[^\d+]/g, "")}`}
                        className="inline-flex min-h-12 items-center rounded-xl border border-[#1B7F79] bg-white px-4 text-sm font-semibold text-[#1B7F79]"
                      >
                        {t.callBtn}
                      </a>
                    )}
                  </div>
                </div>
              )}
            </dl>

            {isCustomer && !isBlocked && booking.status === "accepted" && (
              <BookingDetailsForm
                lang={lang}
                bookingId={id}
                initialPickupAddress={contacts.pickup_address ?? ""}
                initialDropAddress={contacts.drop_address ?? ""}
                initialPickupContactName={contacts.pickup_contact_name ?? ""}
                initialPickupContactPhone={contacts.pickup_contact_phone ?? ""}
                initialDropContactName={contacts.drop_contact_name ?? ""}
                initialDropContactPhone={contacts.drop_contact_phone ?? ""}
              />
            )}
          </section>
        )}

        {events && events.length > 0 && (
          <section className="rounded-xl bg-white p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-[#12355B]">
              {t.timelineTitle}
            </h2>
            <ol className="mt-3 space-y-2 text-sm">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="border-l-2 border-[#12355B]/30 pl-3"
                >
                  <span className="font-semibold text-[#12355B]">
                    {statusLabels[ev.to_status] ?? ev.to_status}
                  </span>
                  <span className="ml-2 text-[#0B1F33]/70">
                    {new Date(ev.created_at).toLocaleString(
                      lang === "bn" ? "bn-BD" : "en-GB"
                    )}
                  </span>
                  {ev.note && (
                    <p className="text-[#0B1F33]/85">{ev.note}</p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}
      </main>
    </div>
  );
}
