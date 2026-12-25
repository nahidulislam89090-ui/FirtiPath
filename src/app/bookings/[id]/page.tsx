import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { getCargoTypeLabel } from "@/lib/constants";
import { formatBdt, formatDateLabel } from "@/lib/dates";
import { toBanglaDigits } from "@/lib/digits";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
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

  const { data: booking } = await supabase
    .from("bookings")
    .select(
      "id, post_id, owner_id, customer_id, trip_date, price, cargo_type, weight_tons, status"
    )
    .eq("id", id)
    .maybeSingle();

  if (!booking) {
    notFound();
  }

  const isCustomer = booking.customer_id === user.id;
  const isOwner = booking.owner_id === user.id;

  const { data: contactsRows } = await supabase.rpc("get_booking_contacts", {
    p_booking_id: id,
  });
  const contacts = Array.isArray(contactsRows) ? contactsRows[0] : contactsRows;

  const missingDetails =
    !contacts?.pickup_address ||
    !contacts?.drop_address ||
    !contacts?.pickup_contact ||
    !contacts?.drop_contact;

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl px-4 py-8 space-y-6">
        <section className="rounded-xl bg-white p-6">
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

          <span className="mt-2 inline-block rounded-full bg-[#2E9E5B]/15 px-3 py-1 text-xs font-semibold text-[#2E9E5B]">
            {booking.status === "accepted" ? t.statusAccepted : booking.status}
          </span>

          <dl className="mt-4 space-y-2 text-base">
            <div>
              <dt className="inline font-semibold">{t.agreedPriceLabel}: </dt>
              <dd className="inline font-semibold text-[#12355B]">
                {formatBdt(Number(booking.price), lang)}
              </dd>
            </div>
            <p className="text-sm text-[#0B1F33]/80">{t.cashOnDelivery}</p>
            <div>
              <dt className="inline font-semibold">{t.dateLabel}: </dt>
              <dd className="inline">
                {formatDateLabel(booking.trip_date, lang)}
              </dd>
            </div>
            {booking.cargo_type && (
              <div>
                <dt className="inline font-semibold">{t.cargoTypeLabel}: </dt>
                <dd className="inline">
                  {getCargoTypeLabel(booking.cargo_type, lang)}
                </dd>
              </div>
            )}
            {booking.weight_tons != null && (
              <div>
                <dt className="inline font-semibold">{t.weightLabel}: </dt>
                <dd className="inline">
                  {lang === "bn"
                    ? toBanglaDigits(booking.weight_tons)
                    : booking.weight_tons}{" "}
                  {lang === "bn" ? "টন" : "ton"}
                </dd>
              </div>
            )}
          </dl>
        </section>

        {contacts && (
          <section className="rounded-xl bg-white p-6">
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
                <>
                  <div>
                    <dt className="inline font-semibold">
                      {t.pickupAddressLabel}:{" "}
                    </dt>
                    <dd className="inline">{contacts.pickup_address}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">
                      {t.pickupContactLabel}:{" "}
                    </dt>
                    <dd className="inline">{contacts.pickup_contact}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">
                      {t.dropAddressLabel}:{" "}
                    </dt>
                    <dd className="inline">{contacts.drop_address}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">
                      {t.dropContactLabel}:{" "}
                    </dt>
                    <dd className="inline">{contacts.drop_contact}</dd>
                  </div>
                </>
              )}
            </dl>

            {isCustomer && booking.status === "accepted" && (
              <BookingDetailsForm
                lang={lang}
                bookingId={id}
                initialPickupAddress={contacts.pickup_address ?? ""}
                initialDropAddress={contacts.drop_address ?? ""}
                initialPickupContact={contacts.pickup_contact ?? ""}
                initialDropContact={contacts.drop_contact ?? ""}
              />
            )}
          </section>
        )}
      </main>
    </div>
  );
}
