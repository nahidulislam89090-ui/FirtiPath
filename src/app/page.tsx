import Link from "next/link";
import { CenteredPageShell } from "@/components/CenteredPageShell";
import { todayDhaka } from "@/lib/dates";
import { DISTRICTS } from "@/lib/districts";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const lang = await getServerLang();
  const t = getMessages(lang);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const minDate = todayDhaka();

  return (
    <CenteredPageShell lang={lang}>
      <section className="rounded-xl bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold text-[#12355B]">
            {t.homeTitle}
          </h1>
          <Link
            href={user ? "/profile" : "/login"}
            className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
          >
            {user ? t.homeProfileCta : t.homeLoginCta}
          </Link>
        </div>

        <p className="mt-1 text-base text-[#0B1F33]">{t.homeDesc}</p>

        <form action="/posts" method="GET" className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="from"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.fromDistrict}
              </label>
              <select
                id="from"
                name="from"
                defaultValue=""
                className="mt-1 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33] focus:border-[#12355B] focus:outline-none"
              >
                <option value="">{t.anyDistrict}</option>
                {DISTRICTS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {lang === "bn" ? d.bn : d.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="to"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.toDistrict}
              </label>
              <select
                id="to"
                name="to"
                defaultValue=""
                className="mt-1 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33] focus:border-[#12355B] focus:outline-none"
              >
                <option value="">{t.anyDistrict}</option>
                {DISTRICTS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {lang === "bn" ? d.bn : d.en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="type"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.postTypeAll}
              </label>
              <select
                id="type"
                name="type"
                defaultValue=""
                className="mt-1 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33] focus:border-[#12355B] focus:outline-none"
              >
                <option value="">{t.postTypeAll}</option>
                <option value="truck">{t.postTypeTruck}</option>
                <option value="load">{t.postTypeLoad}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="date"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.dateLabel}
              </label>
              <input
                id="date"
                name="date"
                type="date"
                min={minDate}
                className="mt-1 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33] focus:border-[#12355B] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white"
          >
            {t.searchBtn}
          </button>
        </form>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link
            href="/posts/new?type=truck"
            className="flex min-h-12 items-center justify-center rounded-xl border border-[#12355B]/25 bg-white px-4 text-base font-semibold text-[#1B7F79]"
          >
            {t.postTruckBtn}
          </Link>
          <Link
            href="/posts/new?type=load"
            className="flex min-h-12 items-center justify-center rounded-xl border border-[#12355B]/25 bg-white px-4 text-base font-semibold text-[#1B7F79]"
          >
            {t.postLoadBtn}
          </Link>
        </div>
      </section>
    </CenteredPageShell>
  );
}
