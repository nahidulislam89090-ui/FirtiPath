import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSafeNextPath } from "@/lib/safe-redirect";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isLogin = pathname === "/login";
  const isOnboarding = pathname === "/onboarding";
  const isPublicLegal = pathname === "/terms" || pathname === "/privacy";

  // 1. Signed-out visitors are redirected to /login from every page except /login (and Terms/Privacy if added).
  if (!user) {
    if (isLogin || isPublicLegal) {
      return response;
    }
    const url = request.nextUrl.clone();
    const target = `${pathname}${request.nextUrl.search}`;
    url.pathname = "/login";
    url.search = "";
    if (target && target !== "/") {
      url.searchParams.set("next", target);
    }
    return NextResponse.redirect(url);
  }

  // 2. Signed-in users must complete onboarding before accessing other pages.
  if (!isOnboarding && !isPublicLegal) {
    const { data: profile } = await supabase
      .from("users")
      .select("role, name, district")
      .eq("id", user.id)
      .maybeSingle();

    const isOnboarded = Boolean(profile?.role && profile?.name && profile?.district);

    if (!isOnboarded) {
      const url = request.nextUrl.clone();
      const nextParam = isLogin
        ? getSafeNextPath(request.nextUrl.searchParams.get("next"), "/")
        : getSafeNextPath(`${pathname}${request.nextUrl.search}`, "/");
      url.pathname = "/onboarding";
      url.search = "";
      if (nextParam !== "/") {
        url.searchParams.set("next", nextParam);
      }
      return NextResponse.redirect(url);
    }

    if (isLogin) {
      const dest = getSafeNextPath(request.nextUrl.searchParams.get("next"), "/");
      return NextResponse.redirect(new URL(dest, request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
