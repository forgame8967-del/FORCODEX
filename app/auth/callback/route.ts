import { NextResponse } from "next/server";
import { createSupabaseServerClient, hasSupabasePublicEnv } from "@/lib/supabase/server-auth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") || "/app";

  if (!hasSupabasePublicEnv()) {
    return NextResponse.redirect(new URL("/setup?supabase=missing-env", request.url));
  }

  if (!code) {
    return NextResponse.redirect(new URL("/sign-in?auth=missing-code", request.url));
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      return NextResponse.redirect(
        new URL(`/sign-in?auth=exchange-failed&reason=${encodeURIComponent(error.message)}`, request.url)
      );
    }

    return NextResponse.redirect(new URL(next, request.url));
  } catch (error) {
    return NextResponse.redirect(
      new URL(
        `/sign-in?auth=exchange-failed&reason=${encodeURIComponent(
          error instanceof Error ? error.message : "unknown"
        )}`,
        request.url
      )
    );
  }
}
