"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { normalizeBdPhone, normalizeOtp, toBanglaDigits } from "@/lib/digits";
import { getMessages, type Lang } from "@/lib/i18n";
import { getSafeNextPath } from "@/lib/safe-redirect";

export function LoginForm({
  lang,
  nextPath = "/",
}: {
  lang: Lang;
  nextPath?: string;
}) {
  const t = getMessages(lang);
  const router = useRouter();

  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [normalizedPhone, setNormalizedPhone] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);

    const e164 = normalizeBdPhone(phoneInput);
    if (!e164) {
      setError(t.phoneInvalid);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        phone: e164,
      });

      if (otpErr) {
        console.error("signInWithOtp failed:", {
          phone: e164,
          message: otpErr.message,
          code: otpErr.code,
          status: otpErr.status,
        });
        setError(t.sendError);
        return;
      }

      setNormalizedPhone(e164);
      setOtpInput("");
      setStep("otp");
      setCooldown(60);
    } catch (err) {
      console.error("signInWithOtp exception:", err);
      setError(t.sendError);
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (loading || cooldown > 0 || !normalizedPhone) return;
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        phone: normalizedPhone,
      });
      if (otpErr) {
        console.error("resend signInWithOtp failed:", {
          phone: normalizedPhone,
          message: otpErr.message,
          code: otpErr.code,
          status: otpErr.status,
        });
        setError(t.sendError);
        return;
      }
      setCooldown(60);
    } catch (err) {
      console.error("resend signInWithOtp exception:", err);
      setError(t.sendError);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);

    const token = normalizeOtp(otpInput);
    if (token.length !== 6) {
      setError(t.otpInvalid);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: verifyErr } = await supabase.auth.verifyOtp({
        phone: normalizedPhone,
        token,
        type: "sms",
      });

      if (verifyErr || !data.user) {
        console.error("verifyOtp failed:", {
          phone: normalizedPhone,
          message: verifyErr?.message,
          code: verifyErr?.code,
          status: verifyErr?.status,
        });
        setError(t.otpError);
        return;
      }

      const { data: profile } = await supabase
        .from("users")
        .select("role, name, district")
        .eq("id", data.user.id)
        .maybeSingle();

      const safeNext = getSafeNextPath(nextPath, "/");
      if (profile?.role && profile?.name && profile?.district) {
        router.replace(safeNext);
      } else {
        router.replace(
          safeNext !== "/"
            ? `/onboarding?next=${encodeURIComponent(safeNext)}`
            : "/onboarding"
        );
      }
      router.refresh();
    } catch {
      setError(t.otpError);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-xl bg-white p-6">
      <h1 className="text-xl font-semibold text-[#12355B]">{t.loginTitle}</h1>

      {step === "phone" ? (
        <form onSubmit={handleSendOtp} className="mt-6 space-y-4" noValidate>
          <div>
            <label
              htmlFor="phone"
              className="block text-sm font-semibold text-[#0B1F33]"
            >
              {t.phoneLabel}
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder={t.phoneHint}
              className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33] focus:border-[#12355B] focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-semibold text-[#D64545]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white disabled:opacity-60"
          >
            {loading ? t.sendingOtp : t.sendOtp}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4" noValidate>
          <p className="text-base text-[#0B1F33]">
            {t.otpSentTo}{" "}
            <span className="font-semibold">
              {lang === "bn" ? toBanglaDigits(normalizedPhone) : normalizedPhone}
            </span>
          </p>

          <div>
            <label
              htmlFor="otp"
              className="block text-sm font-semibold text-[#0B1F33]"
            >
              {t.otpLabel}
            </label>
            <input
              id="otp"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otpInput}
              onChange={(e) => setOtpInput(normalizeOtp(e.target.value))}
              placeholder={t.otpHint}
              className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base tracking-widest text-[#0B1F33] focus:border-[#12355B] focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-semibold text-[#D64545]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white disabled:opacity-60"
          >
            {loading ? t.verifyingOtp : t.verifyOtp}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setStep("phone");
                setError(null);
              }}
              className="min-h-12 text-sm font-semibold text-[#1B7F79]"
            >
              {t.changeNumber}
            </button>

            {cooldown > 0 ? (
              <span className="text-sm text-[#0B1F33]">
                {t.resendIn}{" "}
                {lang === "bn" ? toBanglaDigits(cooldown) : cooldown}{" "}
                {t.seconds}
              </span>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={handleResend}
                className="min-h-12 text-sm font-semibold text-[#1B7F79] disabled:opacity-60"
              >
                {t.resendOtp}
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
