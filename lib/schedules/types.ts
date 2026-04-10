export type ScheduleType = "recurring" | "one-time";
export type RepeatUnit = "daily" | "weekly" | "monthly" | "interval";
export type ViewFilter = "today" | "week" | "all";
export type Category =
  | "가전관리"
  | "건강"
  | "집안일"
  | "업무"
  | "개인 일정"
  | "자동차";

export type ScheduleItem = {
  id: string;
  title: string;
  category: Category;
  scheduleType: ScheduleType;
  baseDate: string;
  repeatUnit?: RepeatUnit;
  intervalDays?: number;
  exceptionDates?: string[];
  note?: string;
  reminderLabel: string;
  completed?: boolean;
  source?: "web" | "google_calendar";
};

export type Occurrence = {
  id: string;
  date: string;
  title: string;
  category: Category;
  scheduleType: ScheduleType;
  reminderLabel: string;
  sourceId: string;
  source?: "web" | "google_calendar";
};

export const CATEGORIES: Category[] = ["가전관리", "건강", "집안일", "업무", "개인 일정", "자동차"];

export const initialItems: ScheduleItem[] = [
  {
    id: "s1",
    title: "공기청정기 필터 점검",
    category: "가전관리",
    scheduleType: "recurring",
    baseDate: "2026-04-04",
    repeatUnit: "monthly",
    note: "거실 메인 기기",
    reminderLabel: "3일 전"
  },
  {
    id: "s2",
    title: "병원 정기 검진",
    category: "건강",
    scheduleType: "one-time",
    baseDate: "2026-04-18",
    note: "09:30 예약",
    reminderLabel: "1일 전"
  },
  {
    id: "s3",
    title: "차량 엔진오일 교체",
    category: "자동차",
    scheduleType: "recurring",
    baseDate: "2026-03-22",
    repeatUnit: "interval",
    intervalDays: 90,
    reminderLabel: "7일 전"
  },
  {
    id: "s4",
    title: "월간 재무 정리",
    category: "개인 일정",
    scheduleType: "recurring",
    baseDate: "2026-04-09",
    repeatUnit: "monthly",
    reminderLabel: "당일"
  },
  {
    id: "s5",
    title: "침구 세탁",
    category: "집안일",
    scheduleType: "recurring",
    baseDate: "2026-04-06",
    repeatUnit: "weekly",
    reminderLabel: "1일 전"
  }
];
