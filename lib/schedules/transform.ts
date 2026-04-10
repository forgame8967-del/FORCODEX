import type { ScheduleItem } from "@/lib/schedules/types";

type ScheduleRow = {
  id: string;
  title: string;
  category: string;
  schedule_mode: string;
  base_date: string;
  repeat_unit: string | null;
  interval_days: number | null;
  notes: string | null;
  reminder_offset: number | null;
  source: string | null;
  external_uid: string | null;
};

export function reminderLabelToOffset(label?: string) {
  if (label === "1일 전") return 1;
  if (label === "3일 전") return 3;
  if (label === "7일 전") return 7;
  return 0;
}

export function reminderOffsetToLabel(offset?: number | null) {
  if (offset === 1) return "1일 전";
  if (offset === 3) return "3일 전";
  if (offset === 7) return "7일 전";
  return "당일";
}

export function scheduleItemToInsert(payload: Partial<ScheduleItem>, userId: string) {
  return {
    id: crypto.randomUUID(),
    user_id: userId,
    title: payload.title,
    category: payload.category,
    task_type: payload.category,
    schedule_mode: payload.scheduleType === "one-time" ? "one_time" : "recurring",
    priority: "medium",
    reminder_offset: reminderLabelToOffset(payload.reminderLabel),
    repeat_unit: payload.repeatUnit ?? "interval",
    interval_days: payload.intervalDays ?? 30,
    base_date: payload.baseDate,
    notes: payload.note ?? "",
    external_uid: "",
    source: "web"
  };
}

export function scheduleRowToItem(row: ScheduleRow): ScheduleItem {
  return {
    id: row.id,
    title: row.title,
    category: row.category as ScheduleItem["category"],
    scheduleType: row.schedule_mode === "one_time" ? "one-time" : "recurring",
    baseDate: row.base_date,
    repeatUnit:
      row.repeat_unit === "daily" ||
      row.repeat_unit === "weekly" ||
      row.repeat_unit === "monthly" ||
      row.repeat_unit === "interval"
        ? row.repeat_unit
        : undefined,
    intervalDays: row.interval_days ?? undefined,
    note: row.notes ?? "",
    reminderLabel: reminderOffsetToLabel(row.reminder_offset),
    source: row.source === "google_calendar" ? "google_calendar" : "web"
  };
}
