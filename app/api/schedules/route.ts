import { NextResponse } from "next/server";
import { getAppSession } from "@/lib/auth/session";
import { initialItems, type ScheduleItem } from "@/lib/schedules/types";
import { scheduleItemToInsert, scheduleRowToItem } from "@/lib/schedules/transform";
import { createSupabaseServerClient, hasSupabasePublicEnv } from "@/lib/supabase/server-auth";

function demoResponse() {
  return NextResponse.json({
    mode: "demo",
    items: initialItems
  });
}

export async function GET() {
  const session = await getAppSession();

  if (!session || session.mode === "demo" || !hasSupabasePublicEnv()) {
    return demoResponse();
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("schedules")
      .select(
        "id, title, category, schedule_mode, base_date, repeat_unit, interval_days, notes, reminder_offset, source, external_uid"
      )
      .order("base_date", { ascending: true })
      .limit(100);

    if (error) {
      throw error;
    }

    return NextResponse.json({
      mode: "supabase",
      items: (data ?? []).map(scheduleRowToItem)
    });
  } catch (error) {
    return NextResponse.json(
      {
        mode: "error",
        message: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const payload = (await request.json()) as Partial<ScheduleItem>;

  if (!payload.title || !payload.baseDate || !payload.category || !payload.scheduleType) {
    return NextResponse.json({ message: "Invalid payload" }, { status: 400 });
  }

  const session = await getAppSession();

  if (!session || session.mode === "demo" || !hasSupabasePublicEnv()) {
    return NextResponse.json(
      {
        mode: "demo",
        item: {
          id: `demo-${Date.now()}`,
          title: payload.title,
          category: payload.category,
          scheduleType: payload.scheduleType,
          baseDate: payload.baseDate,
          repeatUnit: payload.repeatUnit,
          intervalDays: payload.intervalDays,
          note: payload.note ?? "",
          reminderLabel: payload.reminderLabel ?? "당일"
        }
      },
      { status: 201 }
    );
  }

  try {
    const supabase = await createSupabaseServerClient();
    const insertPayload = scheduleItemToInsert(payload, session.user.id);
    const { data, error } = await supabase
      .from("schedules")
      .insert(insertPayload)
      .select(
        "id, title, category, schedule_mode, base_date, repeat_unit, interval_days, notes, reminder_offset, source, external_uid"
      )
      .single();

    if (error) {
      throw error;
    }

    return NextResponse.json(
      {
        mode: "supabase",
        item: scheduleRowToItem(data)
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500 }
    );
  }
}
