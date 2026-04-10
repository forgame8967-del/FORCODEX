import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = url.searchParams.get("next") || "/app";
  const response = NextResponse.redirect(new URL(next, request.url));
  const isProduction = process.env.NODE_ENV === "production";

  response.cookies.set("demo_user", "Demo User", {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7
  });

  return response;
}
