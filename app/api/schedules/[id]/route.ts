import { NextResponse } from "next/server";
import { getAppSession } from "@/lib/auth/session";
import type { ScheduleItem } from "@/lib/schedules/types";
import { reminderLabelToOffset, scheduleRowToItem } from "@/lib/schedules/transform";
import { createSupabaseServerClient, hasSupabasePublicEnv } from "@/lib/supabase/server-auth";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const payload = (await request.json()) as Partial<ScheduleItem>;
  const session = await getAppSession();
  const { id } = await params;

  if (!session || session.mode === "demo" || !hasSupabasePublicEnv()) {
    return NextResponse.json(
      {
        mode: "demo",
        item: {
          id,
          title: payload.title ?? "수정된 일정",
          category: payload.category ?? "개인 일정",
          scheduleType: payload.scheduleType ?? "one-time",
          baseDate: payload.baseDate ?? new Date().toISOString().slice(0, 10),
          repeatUnit: payload.repeatUnit,
          intervalDays: payload.intervalDays,
          note: payload.note ?? "",
          reminderLabel: payload.reminderLabel ?? "당일"
        }
      }
    );
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("schedules")
      .update({
        title: payload.title,
        category: payload.category,
        task_type: payload.category,
        schedule_mode: payload.scheduleType === "one-time" ? "one_time" : "recurring",
        reminder_offset: reminderLabelToOffset(payload.reminderLabel),
        repeat_unit: payload.repeatUnit,
        interval_days: payload.intervalDays,
        base_date: payload.baseDate,
        notes: payload.note ?? "",
        updated_at: new Date().toISOString()
      })
      .eq("id", id)
      .select(
        "id, title, category, schedule_mode, base_date, repeat_unit, interval_days, notes, reminder_offset, source, external_uid"
      )
      .single();

    if (error) {
      throw error;
    }

    return NextResponse.json({
      mode: "supabase",
      item: scheduleRowToItem(data)
    });
  } catch (error) {
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAppSession();
  const { id } = await params;

  if (!session || session.mode === "demo" || !hasSupabasePublicEnv()) {
    return NextResponse.json({
      mode: "demo",
      deletedId: id
    });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("schedules").delete().eq("id", id);

    if (error) {
      throw error;
    }

    return NextResponse.json({
      mode: "supabase",
      deletedId: id
    });
  } catch (error) {
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500 }
    );
  }
}
