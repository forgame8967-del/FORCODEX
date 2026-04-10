import { NextResponse } from "next/server";
import { getAppSession } from "@/lib/auth/session";
import { upsertGoogleIntegration } from "@/lib/google/integration";
import { syncGoogleCalendarToSchedules } from "@/lib/google/sync";
import { exchangeGoogleCode, fetchGoogleCalendarList, fetchGoogleUserInfo } from "@/lib/google/token";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const error = searchParams.get("error");

  if (error) {
    return NextResponse.redirect(new URL(`/setup?google=error&reason=${encodeURIComponent(error)}`, request.url));
  }

  if (!code) {
    return NextResponse.redirect(new URL("/setup?google=missing-code", request.url));
  }

  try {
    const session = await getAppSession();
    const token = await exchangeGoogleCode(code);
    const userInfo = await fetchGoogleUserInfo(token.access_token);
    let calendarCount = 0;

    if (session && session.mode === "supabase") {
      await upsertGoogleIntegration({
        userId: session.user.id,
        email: userInfo.email ?? session.user.email,
        accessToken: token.access_token,
        refreshToken: token.refresh_token,
        expiresIn: token.expires_in
      });

      const syncResult = await syncGoogleCalendarToSchedules(session.user.id);
      calendarCount = syncResult.calendarCount;
    } else {
      const calendars = await fetchGoogleCalendarList(token.access_token);
      calendarCount = calendars.length;
    }

    const response = NextResponse.redirect(new URL("/setup?google=connected", request.url));
    const isProduction = process.env.NODE_ENV === "production";

    response.cookies.set("google_calendar_count", String(calendarCount), {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60
    });

    if (userInfo.email) {
      response.cookies.set("google_account_email", userInfo.email, {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/",
        maxAge: token.expires_in
      });
    }

    return response;
  } catch (exchangeError) {
    return NextResponse.redirect(
      new URL(
        `/setup?google=token-exchange-failed&reason=${encodeURIComponent(
          exchangeError instanceof Error ? exchangeError.message : "unknown"
        )}`,
        request.url
      )
    );
  }
}
