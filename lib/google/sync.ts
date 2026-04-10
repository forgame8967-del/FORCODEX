import {
  fetchGoogleCalendarEvents,
  fetchGoogleCalendarList,
  refreshGoogleAccessToken,
  type GoogleCalendarEvent,
  type GoogleCalendarListItem
} from "@/lib/google/token";
import { createServerSupabaseAdmin, hasSupabaseServerEnv } from "@/lib/supabase/server";

type GoogleIntegrationRow = {
  id: string;
  user_id: string;
  access_token: string;
  refresh_token: string;
  expires_at: string | null;
  sync_enabled: boolean;
  provider_account_email: string;
  last_synced_at?: string | null;
};

type SyncResult = {
  connected: boolean;
  calendarCount: number;
  syncedCount: number;
  removedCount: number;
  email: string;
  lastSyncedAt: string | null;
};

type GoogleScheduleUpsertRow = NonNullable<ReturnType<typeof mapEventToScheduleRow>>;

type ExistingGoogleScheduleRow = {
  id: string;
  external_uid: string;
};

function shiftDays(base: Date, days: number) {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

function normalizeDate(value?: string) {
  if (!value) {
    return null;
  }

  return value.includes("T") ? value.slice(0, 10) : value;
}

function buildExternalUid(calendarId: string, event: GoogleCalendarEvent) {
  const originalStart =
    event.originalStartTime?.dateTime ?? event.originalStartTime?.date ?? "";

  return ["google", calendarId, event.recurringEventId ?? event.id, originalStart || event.id].join(":");
}

function buildNotes(calendar: GoogleCalendarListItem, event: GoogleCalendarEvent) {
  const lines = [
    calendar.summary ? `캘린더: ${calendar.summary}` : "",
    event.location ? `위치: ${event.location}` : "",
    event.description?.trim() ?? "",
    event.htmlLink ? `Google: ${event.htmlLink}` : ""
  ].filter(Boolean);

  return lines.join("\n").slice(0, 4000);
}

function mapEventToScheduleRow(userId: string, calendar: GoogleCalendarListItem, event: GoogleCalendarEvent) {
  const baseDate = normalizeDate(event.start?.dateTime ?? event.start?.date);
  if (!baseDate || !event.id) {
    return null;
  }

  return {
    id: crypto.randomUUID(),
    user_id: userId,
    title: (event.summary?.trim() || "Google 일정").slice(0, 200),
    category: "개인 일정",
    task_type: "개인 일정",
    schedule_mode: "one_time",
    priority: "medium",
    reminder_offset: 0,
    repeat_unit: "interval",
    interval_days: 1,
    base_date: baseDate,
    notes: buildNotes(calendar, event),
    external_uid: buildExternalUid(calendar.id, event),
    source: "google_calendar"
  };
}

async function ensureGoogleAccessToken(integration: GoogleIntegrationRow) {
  const expiresAt = integration.expires_at ? new Date(integration.expires_at).getTime() : 0;
  const shouldRefresh = !integration.access_token || (expiresAt && expiresAt <= Date.now() + 120_000);

  if (!shouldRefresh) {
    return integration.access_token;
  }

  if (!integration.refresh_token) {
    throw new Error("Google refresh token is missing");
  }

  const token = await refreshGoogleAccessToken(integration.refresh_token);
  const nextAccessToken = token.access_token;
  const nextExpiresAt = new Date(Date.now() + token.expires_in * 1000).toISOString();
  const supabase = createServerSupabaseAdmin();
  const { error } = await supabase
    .from("integrations_google")
    .update({
      access_token: nextAccessToken,
      expires_at: nextExpiresAt,
      updated_at: new Date().toISOString()
    })
    .eq("id", integration.id);

  if (error) {
    throw error;
  }

  return nextAccessToken;
}

async function upsertGoogleSchedules(rows: GoogleScheduleUpsertRow[]) {
  const supabase = createServerSupabaseAdmin();
  if (!rows.length) {
    return;
  }

  for (let index = 0; index < rows.length; index += 200) {
    const chunk = rows.slice(index, index + 200);
    const { error } = await supabase.from("schedules").upsert(chunk, {
      onConflict: "user_id,source,external_uid"
    });

    if (error) {
      throw error;
    }
  }
}

async function preserveExistingScheduleIds(userId: string, rows: GoogleScheduleUpsertRow[]) {
  const supabase = createServerSupabaseAdmin();
  const externalIds = [...new Set(rows.map((row) => row.external_uid))];
  const existingByExternalId = new Map<string, string>();

  for (let index = 0; index < externalIds.length; index += 200) {
    const chunk = externalIds.slice(index, index + 200);
    const { data, error } = await supabase
      .from("schedules")
      .select("id, external_uid")
      .eq("user_id", userId)
      .eq("source", "google_calendar")
      .in("external_uid", chunk);

    if (error) {
      throw error;
    }

    for (const row of (data ?? []) as ExistingGoogleScheduleRow[]) {
      existingByExternalId.set(row.external_uid, row.id);
    }
  }

  return rows.map((row) => {
    const existingId = existingByExternalId.get(row.external_uid);
    return existingId ? { ...row, id: existingId } : row;
  });
}

export async function getGoogleIntegrationStatus(userId: string): Promise<SyncResult> {
  if (!hasSupabaseServerEnv()) {
    return {
      connected: false,
      calendarCount: 0,
      syncedCount: 0,
      removedCount: 0,
      email: "",
      lastSyncedAt: null
    };
  }

  const supabase = createServerSupabaseAdmin();
  const { data: integration, error } = await supabase
    .from("integrations_google")
    .select("id, user_id, access_token, refresh_token, expires_at, sync_enabled, provider_account_email, last_synced_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!integration || !integration.sync_enabled) {
    return {
      connected: false,
      calendarCount: 0,
      syncedCount: 0,
      removedCount: 0,
      email: integration?.provider_account_email ?? "",
      lastSyncedAt: integration?.last_synced_at ?? null
    };
  }

  const accessToken = await ensureGoogleAccessToken(integration);
  const [{ count: syncedCount, error: scheduleError }, calendars] = await Promise.all([
    supabase
      .from("schedules")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("source", "google_calendar"),
    fetchGoogleCalendarList(accessToken)
  ]);

  if (scheduleError) {
    throw scheduleError;
  }

  return {
    connected: true,
    calendarCount: calendars.filter((calendar) => calendar.accessRole !== "none").length,
    syncedCount: syncedCount ?? 0,
    removedCount: 0,
    email: integration.provider_account_email,
    lastSyncedAt: integration.last_synced_at ?? null
  };
}

export async function syncGoogleCalendarToSchedules(userId: string): Promise<SyncResult> {
  if (!hasSupabaseServerEnv()) {
    throw new Error("Missing Supabase server environment variables");
  }

  const supabase = createServerSupabaseAdmin();
  const { data: integration, error } = await supabase
    .from("integrations_google")
    .select("id, user_id, access_token, refresh_token, expires_at, sync_enabled, provider_account_email")
    .eq("user_id", userId)
    .maybeSingle<GoogleIntegrationRow>();

  if (error) {
    throw error;
  }

  if (!integration || !integration.sync_enabled) {
    return {
      connected: false,
      calendarCount: 0,
      syncedCount: 0,
      removedCount: 0,
      email: integration?.provider_account_email ?? "",
      lastSyncedAt: null
    };
  }

  const accessToken = await ensureGoogleAccessToken(integration);
  const calendars = (await fetchGoogleCalendarList(accessToken)).filter(
    (calendar) => calendar.accessRole !== "none"
  );

  const now = new Date();
  const timeMin = shiftDays(now, -30).toISOString();
  const timeMax = shiftDays(now, 365).toISOString();
  const syncedRows: GoogleScheduleUpsertRow[] = [];

  for (const calendar of calendars) {
    const events = await fetchGoogleCalendarEvents({
      accessToken,
      calendarId: calendar.id,
      timeMin,
      timeMax
    });

    syncedRows.push(
      ...events
        .filter((event) => event.status !== "cancelled")
        .map((event) => mapEventToScheduleRow(userId, calendar, event))
        .filter((row): row is GoogleScheduleUpsertRow => Boolean(row))
    );
  }

  const rowsToUpsert = await preserveExistingScheduleIds(userId, syncedRows);
  await upsertGoogleSchedules(rowsToUpsert);

  const externalIds = new Set(syncedRows.map((row) => row.external_uid));
  const { data: existingRows, error: existingError } = await supabase
    .from("schedules")
    .select("id, external_uid")
    .eq("user_id", userId)
    .eq("source", "google_calendar");

  if (existingError) {
    throw existingError;
  }

  const staleIds =
    existingRows
      ?.filter((row) => !externalIds.has(row.external_uid))
      .map((row) => row.id) ?? [];

  if (staleIds.length) {
    const { error: deleteError } = await supabase.from("schedules").delete().in("id", staleIds);
    if (deleteError) {
      throw deleteError;
    }
  }

  const lastSyncedAt = new Date().toISOString();
  const { error: updateError } = await supabase
    .from("integrations_google")
    .update({
      last_synced_at: lastSyncedAt,
      updated_at: lastSyncedAt
    })
    .eq("id", integration.id);

  if (updateError) {
    throw updateError;
  }

  return {
    connected: true,
    calendarCount: calendars.length,
    syncedCount: syncedRows.length,
    removedCount: staleIds.length,
    email: integration.provider_account_email,
    lastSyncedAt
  };
}
