function readEnv(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

export const env = {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID ?? "",
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET ?? "",
  GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI ?? "",
  APP_BASE_URL: process.env.APP_BASE_URL ?? ""
};

export function assertPublicEnv() {
  readEnv("NEXT_PUBLIC_SUPABASE_URL");
  readEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

export function getAppBaseUrl() {
  if (!env.APP_BASE_URL) {
    throw new Error("Missing environment variable: APP_BASE_URL");
  }

  return env.APP_BASE_URL.replace(/\/+$/, "");
}

export function getGoogleRedirectUri() {
  if (env.GOOGLE_REDIRECT_URI) {
    return env.GOOGLE_REDIRECT_URI;
  }

  return `${getAppBaseUrl()}/api/auth/google/callback`;
}
