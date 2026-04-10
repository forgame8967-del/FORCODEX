import { NextResponse } from "next/server";
import { getAppSession } from "@/lib/auth/session";
import { syncGoogleCalendarToSchedules } from "@/lib/google/sync";

export async function POST() {
  const session = await getAppSession();

  if (!session || session.mode !== "supabase") {
    return NextResponse.json({ message: "Supabase session required" }, { status: 401 });
  }

  try {
    const result = await syncGoogleCalendarToSchedules(session.user.id);

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500 }
    );
  }
}
