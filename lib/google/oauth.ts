import { env, getGoogleRedirectUri } from "@/lib/env";

export function buildGoogleOAuthUrl() {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new Error("Missing Google OAuth environment variables");
  }

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", getGoogleRedirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set(
    "scope",
    [
      "openid",
      "email",
      "profile",
      "https://www.googleapis.com/auth/calendar.readonly"
    ].join(" ")
  );
  return url.toString();
}
