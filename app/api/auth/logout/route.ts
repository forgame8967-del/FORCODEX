import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const response = NextResponse.redirect(new URL("/sign-in", request.url));
  const isProduction = process.env.NODE_ENV === "production";

  response.cookies.set("demo_user", "", {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });

  response.cookies.set("google_calendar_count", "", {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });

  response.cookies.set("google_access_token", "", {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });

  response.cookies.set("google_account_email", "", {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });

  return response;
}
