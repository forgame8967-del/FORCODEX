import { createServerSupabaseAdmin, hasSupabaseServerEnv } from "@/lib/supabase/server";

export async function upsertGoogleIntegration(params: {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
}) {
  if (!hasSupabaseServerEnv()) {
    return;
  }

  const supabase = createServerSupabaseAdmin();
  const expiresAt = new Date(Date.now() + params.expiresIn * 1000).toISOString();
  const { data: existingIntegration, error: existingError } = await supabase
    .from("integrations_google")
    .select("id")
    .eq("user_id", params.userId)
    .maybeSingle();

  if (existingError) {
    throw existingError;
  }

  const { error } = await supabase.from("integrations_google").upsert(
    {
      id: existingIntegration?.id ?? crypto.randomUUID(),
      user_id: params.userId,
      provider_account_email: params.email,
      access_token: params.accessToken,
      refresh_token: params.refreshToken?.trim() || undefined,
      expires_at: expiresAt,
      sync_enabled: true,
      updated_at: new Date().toISOString()
    },
    {
      onConflict: "user_id"
    }
  );

  if (error) {
    throw error;
  }
}
