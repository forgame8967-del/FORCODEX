import { NextResponse } from "next/server";
import { buildGoogleOAuthUrl } from "@/lib/google/oauth";

export async function GET(request: Request) {
  try {
    const url = buildGoogleOAuthUrl();
    return NextResponse.redirect(url);
  } catch {
    return NextResponse.redirect(new URL("/setup?google=missing-env", request.url));
  }
}
