import { NextResponse } from "next/server";
import { getAppSession } from "@/lib/auth/session";
import { getGoogleIntegrationStatus } from "@/lib/google/sync";

export async function GET() {
  const session = await getAppSession();

  if (!session || session.mode !== "supabase") {
    return NextResponse.json({
      connected: false,
      calendarCount: 0,
      syncedCount: 0,
      email: "",
      lastSyncedAt: null
    });
  }

  const result = await getGoogleIntegrationStatus(session.user.id);

  return NextResponse.json({
    connected: result.connected,
    calendarCount: result.calendarCount,
    syncedCount: result.syncedCount,
    email: result.email,
    lastSyncedAt: result.lastSyncedAt
  });
}
