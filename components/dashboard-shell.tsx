"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  CATEGORIES,
  initialItems,
  type Category,
  type Occurrence,
  type RepeatUnit,
  type ScheduleItem,
  type ScheduleType,
  type ViewFilter
} from "@/lib/schedules/types";

const STORAGE_KEY = "schedule-assistant-web-demo";
const ARCHIVE_KEY = "schedule-assistant-web-archive";
const HISTORY_KEY = "schedule-assistant-web-history";
const SNAPSHOT_KEY = "schedule-assistant-web-snapshots";
const NOTIFICATION_KEY = "schedule-assistant-web-last-notified";

type HistoryItem = {
  id: string;
  title: string;
  category: Category;
  completedAt: string;
};

type SnapshotItem = {
  id: string;
  createdAt: string;
  reason: string;
  items: ScheduleItem[];
  archive: ScheduleItem[];
  history: HistoryItem[];
};

type ImportedLegacyTask = {
  id?: string;
  applianceName?: string;
  title?: string;
  category?: string;
  scheduleMode?: string;
  repeatUnit?: string;
  baseDate?: string;
  intervalDays?: number | string;
  notes?: string;
  reminderOffset?: number | string;
  externalUid?: string;
};

type ImportedSchedulePayload = Partial<ScheduleItem> & Partial<ImportedLegacyTask>;
type ImportedIcsEvent = {
  summary?: string;
  uid?: string;
  description?: string;
  startDate?: string | null;
};

function todayString() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function formatDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function formatLabel(dateString: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "short"
  }).format(new Date(dateString));
}

function formatDateTime(dateString: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(dateString));
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

function startOfWeek(date: Date) {
  return addDays(date, -date.getDay());
}

function safeParse<T>(value: string | null, fallback: T) {
  if (!value) {
    return fallback;
  }

  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function unfoldIcsLines(text: string) {
  return text.replace(/\r?\n[ \t]/g, "");
}

function parseIcsDate(value: string) {
  const raw = value.replace("Z", "");
  if (/^\d{8}$/.test(raw)) {
    return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  }
  if (/^\d{8}T\d{6}$/.test(raw)) {
    return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  }
  return null;
}

function parseIcsEvents(text: string) {
  const lines = unfoldIcsLines(text).split(/\r?\n/);
  const events: ImportedIcsEvent[] = [];
  let current: ImportedIcsEvent | null = null;

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      current = {};
      continue;
    }
    if (line === "END:VEVENT") {
      if (current?.summary && current?.startDate) {
        events.push(current);
      }
      current = null;
      continue;
    }
    if (!current) {
      continue;
    }

    const separatorIndex = line.indexOf(":");
    if (separatorIndex < 0) {
      continue;
    }

    const rawKey = line.slice(0, separatorIndex);
    const value = line.slice(separatorIndex + 1);
    const key = rawKey.split(";")[0];

    if (key === "SUMMARY") current.summary = value;
    if (key === "UID") current.uid = value;
    if (key === "DESCRIPTION") current.description = value.replace(/\\n/g, "\n");
    if (key === "DTSTART") current.startDate = parseIcsDate(value);
  }

  return events;
}

function reminderOffsetToLabel(offset?: number | string | null) {
  const normalized = Number(offset ?? 0);
  if (normalized === 1) return "1일 전";
  if (normalized === 3) return "3일 전";
  if (normalized === 7) return "7일 전";
  return "당일";
}

function reminderLabelToOffset(label?: string) {
  if (label === "1일 전") return 1;
  if (label === "3일 전") return 3;
  if (label === "7일 전") return 7;
  return 0;
}

function normalizeCategory(value?: string): Category {
  if (value && CATEGORIES.includes(value as Category)) {
    return value as Category;
  }
  return "개인 일정";
}

function normalizeRepeatUnit(value?: string): RepeatUnit | undefined {
  if (value === "daily" || value === "weekly" || value === "monthly" || value === "interval") {
    return value;
  }
  if (value === "custom") {
    return "interval";
  }
  return undefined;
}

function normalizeImportedItem(input: ImportedSchedulePayload): ScheduleItem | null {
  const title = (input.title ?? input.applianceName ?? "").trim();
  const baseDate = input.baseDate?.slice(0, 10) ?? todayString();

  if (!title || !baseDate) {
    return null;
  }

  const scheduleMode = input.scheduleType ?? input.scheduleMode;
  const repeatUnit = normalizeRepeatUnit(input.repeatUnit);

  return {
    id: input.id ?? crypto.randomUUID(),
    title,
    category: normalizeCategory(input.category),
    scheduleType: scheduleMode === "recurring" ? "recurring" : "one-time",
    baseDate,
    repeatUnit,
    intervalDays:
      typeof input.intervalDays === "number"
        ? input.intervalDays
        : Number(input.intervalDays || 0) || undefined,
    exceptionDates:
      "exceptionDates" in input && Array.isArray(input.exceptionDates)
        ? input.exceptionDates.filter((value): value is string => typeof value === "string")
        : undefined,
    note: input.note ?? input.notes ?? "",
    reminderLabel:
      "reminderLabel" in input && typeof input.reminderLabel === "string"
        ? input.reminderLabel
        : reminderOffsetToLabel(input.reminderOffset),
    completed: "completed" in input ? Boolean(input.completed) : false,
    source:
      "source" in input && input.source === "google_calendar" ? "google_calendar" : "web"
  };
}

function buildOccurrences(items: ScheduleItem[], monthCursor: Date): Occurrence[] {
  const start = startOfWeek(startOfMonth(monthCursor));
  const end = addDays(endOfMonth(monthCursor), 13);
  const occurrences: Occurrence[] = [];

  for (const item of items) {
    const base = new Date(item.baseDate);
    const exceptionSet = new Set(item.exceptionDates ?? []);

    if (item.scheduleType === "one-time") {
      const key = formatDate(base);
      if (base >= start && base <= end && !item.completed && !exceptionSet.has(key)) {
        occurrences.push({
          id: `${item.id}-${key}`,
          date: key,
          title: item.title,
          category: item.category,
          scheduleType: item.scheduleType,
          reminderLabel: item.reminderLabel,
          sourceId: item.id,
          source: item.source
        });
      }
      continue;
    }

    const cursor = new Date(base);
    let guard = 0;
    while (cursor <= end && guard < 200) {
      if (cursor >= start) {
        const key = formatDate(cursor);
        if (!exceptionSet.has(key)) {
          occurrences.push({
            id: `${item.id}-${key}`,
            date: key,
            title: item.title,
            category: item.category,
            scheduleType: item.scheduleType,
            reminderLabel: item.reminderLabel,
            sourceId: item.id,
            source: item.source
          });
        }
      }

      if (item.repeatUnit === "daily") {
        cursor.setDate(cursor.getDate() + 1);
      } else if (item.repeatUnit === "weekly") {
        cursor.setDate(cursor.getDate() + 7);
      } else if (item.repeatUnit === "monthly") {
        cursor.setMonth(cursor.getMonth() + 1);
      } else {
        cursor.setDate(cursor.getDate() + (item.intervalDays || 30));
      }

      guard += 1;
    }
  }

  return occurrences.sort((a, b) => a.date.localeCompare(b.date));
}

function getFilteredUpcoming(occurrences: Occurrence[], viewFilter: ViewFilter) {
  const today = todayString();
  const weekEnd = formatDate(addDays(new Date(today), 6));

  return occurrences.filter((item) => {
    if (item.date < today) {
      return false;
    }
    if (viewFilter === "today") {
      return item.date === today;
    }
    if (viewFilter === "week") {
      return item.date <= weekEnd;
    }
    return true;
  });
}

function nextOccurrenceDate(item: ScheduleItem, horizonDays = 365) {
  const today = new Date(todayString());
  const start = new Date(item.baseDate);

  if (item.scheduleType === "one-time") {
    return item.baseDate;
  }

  const cursor = start < today ? new Date(today) : new Date(start);
  for (let step = 0; step <= horizonDays; step += 1) {
    const key = formatDate(addDays(cursor, step));
    if (item.repeatUnit === "daily") {
      return key;
    }
    if (item.repeatUnit === "weekly") {
      const diff = Math.floor((new Date(key).getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
      if (diff >= 0 && diff % 7 === 0) return key;
    }
    if (item.repeatUnit === "monthly") {
      if (new Date(key).getDate() === start.getDate() && new Date(key) >= start) return key;
    }
    if (!item.repeatUnit || item.repeatUnit === "interval") {
      const interval = item.intervalDays || 30;
      const diff = Math.floor((new Date(key).getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
      if (diff >= 0 && diff % interval === 0) return key;
    }
  }

  return item.baseDate;
}

function daysUntil(dateString: string) {
  const start = new Date(`${todayString()}T00:00:00`);
  const end = new Date(`${dateString}T00:00:00`);
  return Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
}

function statusLabelFromDays(days: number) {
  if (days < 0) return `${Math.abs(days)}일 지남`;
  if (days === 0) return "오늘";
  return `${days}일 남음`;
}

function sourceLabel(source?: ScheduleItem["source"], note?: string) {
  if (source === "google_calendar") return "Google";
  if (note?.startsWith("[ICS 가져오기]")) return "ICS";
  return "로컬";
}

function summarizeNote(note?: string) {
  if (!note) return "";
  return note.replace(/\s+/g, " ").replace(/^\[(ICS 가져오기|Google Calendar)\]\s*/g, "").trim();
}

function categoryTone(category: Category) {
  return (
    {
      "가전관리": "appliance",
      "집안일": "home",
      "건강": "health",
      "자동차": "car",
      "개인 일정": "personal",
      "업무": "work"
    }[category] ?? "neutral"
  );
}

export function DashboardShell({
  sessionMode,
  userLabel
}: {
  sessionMode: "demo" | "supabase";
  userLabel: string;
}) {
  const importRef = useRef<HTMLInputElement>(null);
  const icsFileRef = useRef<HTMLInputElement>(null);
  const messageTimerRef = useRef<number | null>(null);

  const [items, setItems] = useState<ScheduleItem[]>(initialItems);
  const [archiveItems, setArchiveItems] = useState<ScheduleItem[]>([]);
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [snapshots, setSnapshots] = useState<SnapshotItem[]>([]);
  const [monthCursor, setMonthCursor] = useState(new Date(todayString().slice(0, 8) + "01"));
  const [selectedDate, setSelectedDate] = useState(todayString());
  const [viewFilter, setViewFilter] = useState<ViewFilter>("week");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | Category>("all");
  const [isHydrated, setIsHydrated] = useState(false);
  const [dataMode, setDataMode] = useState<"demo" | "supabase" | "error">("demo");
  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleCalendarCount, setGoogleCalendarCount] = useState(0);
  const [googleSyncedCount, setGoogleSyncedCount] = useState(0);
  const [googleEmail, setGoogleEmail] = useState("");
  const [googleLastSyncedAt, setGoogleLastSyncedAt] = useState("");
  const [isGoogleSyncing, setIsGoogleSyncing] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState("unsupported");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [icsUrl, setIcsUrl] = useState("");
  const [draftExceptions, setDraftExceptions] = useState<string[]>([]);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftCategory, setDraftCategory] = useState<Category>("개인 일정");
  const [draftType, setDraftType] = useState<ScheduleType>("one-time");
  const [draftDate, setDraftDate] = useState(todayString());
  const [draftRepeatUnit, setDraftRepeatUnit] = useState<RepeatUnit>("weekly");
  const [draftInterval, setDraftInterval] = useState("30");
  const [draftReminder, setDraftReminder] = useState("1일 전");
  const [draftNote, setDraftNote] = useState("");

  function pushSnapshot(reason: string, nextItems: ScheduleItem[], nextArchive = archiveItems, nextHistory = historyItems) {
    setSnapshots((current) =>
      [
        {
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          reason,
          items: nextItems,
          archive: nextArchive,
          history: nextHistory
        },
        ...current
      ].slice(0, 10)
    );
  }

  function resetDraft() {
    setEditingId(null);
    setDraftTitle("");
    setDraftCategory("개인 일정");
    setDraftType("one-time");
    setDraftDate(selectedDate);
    setDraftRepeatUnit("weekly");
    setDraftInterval("30");
    setDraftReminder("1일 전");
    setDraftExceptions([]);
    setDraftNote("");
  }

  function importIcsEvents(events: ImportedIcsEvent[], sourceLabel: string) {
    const existingKeys = new Set(items.map((item) => `${item.source ?? "web"}:${item.id}:${item.baseDate}`));
    const imported: ScheduleItem[] = [];

    for (const event of events) {
      const externalUid = `${sourceLabel}:${event.uid || `${event.summary}:${event.startDate}`}`;
      if (!event.summary || !event.startDate || existingKeys.has(externalUid)) {
        continue;
      }

      imported.push({
        id: crypto.randomUUID(),
        title: event.summary,
        category: "개인 일정",
        scheduleType: "one-time",
        baseDate: event.startDate,
        note: event.description ? `[ICS 가져오기]\n${event.description}` : "[ICS 가져오기]",
      reminderLabel: "1일 전",
        source: "web",
        exceptionDates: []
      });
      existingKeys.add(externalUid);
    }

    if (!imported.length) {
      showMessage("가져올 새 일정이 없었습니다. 이미 불러온 일정이거나 형식을 읽지 못했습니다.");
      return;
    }

    const updated = [...imported, ...items];
    setItems(updated);
    pushSnapshot(`ICS 가져오기 ${imported.length}건`, updated);
    showMessage(`${imported.length}개의 일정을 가져왔습니다.`);
  }

  function showMessage(next: string) {
    setMessage(next);
    if (messageTimerRef.current) {
      window.clearTimeout(messageTimerRef.current);
    }
    messageTimerRef.current = window.setTimeout(() => setMessage(""), 3000);
  }

  async function loadSchedules(saved?: string | null) {
    try {
      const response = await fetch("/api/schedules", { cache: "no-store" });
      if (response.ok) {
        const payload = (await response.json()) as {
          mode: "demo" | "supabase" | "error";
          items?: ScheduleItem[];
        };
        setDataMode(payload.mode);
        if (!saved && payload.items?.length) {
          setItems(payload.items);
        }
        if (saved !== undefined && payload.mode === "supabase" && payload.items) {
          setItems(payload.items);
        }
      }
    } catch {
      setDataMode("error");
    }
  }

  async function loadGoogleStatus() {
    try {
      const response = await fetch("/api/integrations/google/status", { cache: "no-store" });
      if (response.ok) {
        const payload = (await response.json()) as {
          connected: boolean;
          calendarCount: number;
          syncedCount: number;
          email: string;
          lastSyncedAt: string | null;
        };
        setGoogleConnected(payload.connected);
        setGoogleCalendarCount(payload.calendarCount);
        setGoogleSyncedCount(payload.syncedCount);
        setGoogleEmail(payload.email);
        setGoogleLastSyncedAt(payload.lastSyncedAt ?? "");
      }
    } catch {}
  }

  useEffect(() => {
    async function hydrate() {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const parsedItems = safeParse<ScheduleItem[]>(saved, []);
      const parsedArchive = safeParse<ScheduleItem[]>(window.localStorage.getItem(ARCHIVE_KEY), []);
      const parsedHistory = safeParse<HistoryItem[]>(window.localStorage.getItem(HISTORY_KEY), []);
      const parsedSnapshots = safeParse<SnapshotItem[]>(window.localStorage.getItem(SNAPSHOT_KEY), []);

      if (parsedItems.length) setItems(parsedItems.map((item) => normalizeImportedItem(item)).filter(Boolean) as ScheduleItem[]);
      if (parsedArchive.length) setArchiveItems(parsedArchive.map((item) => normalizeImportedItem(item)).filter(Boolean) as ScheduleItem[]);
      if (parsedHistory.length) setHistoryItems(parsedHistory);
      if (parsedSnapshots.length) setSnapshots(parsedSnapshots);

      await loadSchedules(saved);
      await loadGoogleStatus();

      if ("Notification" in window) {
        setNotificationPermission(Notification.permission);
      }

      setIsHydrated(true);
    }

    void hydrate();
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [isHydrated, items]);

  useEffect(() => {
    if (!isHydrated) return;
    window.localStorage.setItem(ARCHIVE_KEY, JSON.stringify(archiveItems));
  }, [isHydrated, archiveItems]);

  useEffect(() => {
    if (!isHydrated) return;
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(historyItems));
  }, [isHydrated, historyItems]);

  useEffect(() => {
    if (!isHydrated) return;
    window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshots));
  }, [isHydrated, snapshots]);

  const occurrences = useMemo(() => buildOccurrences(items, monthCursor), [items, monthCursor]);

  const allOccurrences = useMemo(
    () => buildOccurrences(items, new Date(todayString().slice(0, 8) + "01")),
    [items]
  );

  const monthlyGrid = useMemo(() => {
    const first = startOfWeek(startOfMonth(monthCursor));
    return Array.from({ length: 35 }, (_, index) => addDays(first, index));
  }, [monthCursor]);

  const selectedAgenda = useMemo(
    () => occurrences.filter((item) => item.date === selectedDate),
    [occurrences, selectedDate]
  );

  const filteredUpcoming = useMemo(
    () => getFilteredUpcoming(allOccurrences, viewFilter),
    [allOccurrences, viewFilter]
  );

  const visibleItems = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return [...items]
      .filter((item) => categoryFilter === "all" || item.category === categoryFilter)
      .filter((item) => {
        if (!keyword) return true;
        return [item.title, item.category, item.note ?? ""].join(" ").toLowerCase().includes(keyword);
      })
      .sort((left, right) => nextOccurrenceDate(left).localeCompare(nextOccurrenceDate(right)));
  }, [items, categoryFilter, searchQuery]);

  const stats = useMemo(() => {
    const overdue = filteredUpcoming.filter((item) => item.date < todayString()).length;
    const oneTimeOpen = items.filter((item) => item.scheduleType === "one-time" && !item.completed).length;
    const nextFocus = visibleItems[0];
    return {
      total: items.length,
      focus: filteredUpcoming.length,
      overdue,
      oneTimeOpen,
      nextFocus
    };
  }, [items, filteredUpcoming, visibleItems]);

  const categoryStats = useMemo(() => {
    const counts = new Map<Category, number>();
    for (const item of items) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return [...counts.entries()].sort((left, right) => right[1] - left[1]);
  }, [items]);

  const weeklyDates = useMemo(() => {
    const selected = new Date(`${selectedDate}T00:00:00`);
    const weekStart = addDays(selected, -selected.getDay());
    return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  }, [selectedDate]);

  useEffect(() => {
    if (!isHydrated || !("Notification" in window) || Notification.permission !== "granted") {
      return;
    }

    const notified = safeParse<Record<string, string>>(window.localStorage.getItem(NOTIFICATION_KEY), {});
    let changed = false;

    for (const item of items) {
      const nextDate = nextOccurrenceDate(item);
      const dueIn = daysUntil(nextDate);
      const threshold = reminderLabelToOffset(item.reminderLabel);
      if (dueIn <= threshold && notified[item.id] !== todayString()) {
        new Notification(`${item.title} 알림`, {
          body: `${formatLabel(nextDate)} · ${item.category} · ${item.reminderLabel}`
        });
        notified[item.id] = todayString();
        changed = true;
      }
    }

    if (changed) {
      window.localStorage.setItem(NOTIFICATION_KEY, JSON.stringify(notified));
    }
  }, [isHydrated, items]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draftTitle.trim()) {
      return;
    }

    const nextItem: ScheduleItem = {
      id: editingId ?? `local-${Date.now()}`,
      title: draftTitle.trim(),
      category: draftCategory,
      scheduleType: draftType,
      baseDate: draftDate,
      reminderLabel: draftReminder,
      note: draftNote.trim(),
      source: "web",
      exceptionDates: draftType === "recurring" ? draftExceptions : []
    };

    if (draftType === "recurring") {
      nextItem.repeatUnit = draftRepeatUnit;
      if (draftRepeatUnit === "interval") {
        nextItem.intervalDays = Number(draftInterval) || 30;
      }
    }

    if (dataMode === "supabase") {
      try {
        const response = await fetch(editingId ? `/api/schedules/${editingId}` : "/api/schedules", {
          method: editingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(nextItem)
        });

        if (!response.ok) {
          throw new Error("save-failed");
        }

        const payload = (await response.json()) as { item?: ScheduleItem };
        if (payload.item) {
          const updated = editingId
            ? items.map((item) => (item.id === editingId ? payload.item! : item))
            : [payload.item, ...items];
          setItems(updated);
          pushSnapshot(editingId ? "일정 수정" : "일정 저장", updated);
        }
        showMessage(editingId ? "일정을 수정했습니다." : "일정을 저장했습니다.");
      } catch {
        showMessage("저장에 실패했습니다. 데모 상태를 확인해 주세요.");
      }
      resetDraft();
      return;
    }

    const updated = editingId
      ? items.map((item) => (item.id === editingId ? nextItem : item))
      : [nextItem, ...items];
    setItems(updated);
    pushSnapshot(editingId ? "일정 수정" : "일정 저장", updated);
    showMessage(editingId ? "일정을 수정했습니다." : "일정을 저장했습니다.");
    resetDraft();
  }

  function editItem(item: ScheduleItem) {
    if (item.source === "google_calendar") {
      showMessage("Google 일정은 수정 대신 동기화로 갱신됩니다.");
      return;
    }
    setEditingId(item.id);
    setDraftTitle(item.title);
    setDraftCategory(item.category);
    setDraftType(item.scheduleType);
    setDraftDate(item.baseDate);
    setDraftRepeatUnit(item.repeatUnit ?? "weekly");
    setDraftInterval(String(item.intervalDays ?? 30));
    setDraftReminder(item.reminderLabel);
    setDraftExceptions([...(item.exceptionDates ?? [])]);
    setDraftNote(item.note ?? "");
    setSelectedDate(item.baseDate);
  }

  function addSelectedDateException() {
    if (draftType !== "recurring") {
      return;
    }
    if (draftExceptions.includes(selectedDate)) {
      showMessage("이미 반복 예외일에 추가된 날짜입니다.");
      return;
    }
    setDraftExceptions((current) => [...current, selectedDate].sort());
  }

  function removeExceptionDate(target: string) {
    setDraftExceptions((current) => current.filter((value) => value !== target));
  }

  async function removeItem(id: string) {
    const target = items.find((item) => item.id === id);
    if (!target) {
      return;
    }
    if (target.source === "google_calendar") {
      showMessage("Google 일정은 수동 삭제 대신 동기화로 정리됩니다.");
      return;
    }

    const updated = items.filter((item) => item.id !== id);
    setItems(updated);
    pushSnapshot("일정 삭제", updated);

    if (dataMode === "supabase") {
      try {
        await fetch(`/api/schedules/${id}`, { method: "DELETE" });
      } catch {}
    }

    showMessage("일정을 삭제했습니다.");
  }

  function markDone(id: string) {
    const item = items.find((entry) => entry.id === id);
    if (!item || item.source === "google_calendar") {
      return;
    }

    const nextHistory: HistoryItem[] = [
      {
        id: crypto.randomUUID(),
        title: item.title,
        category: item.category,
        completedAt: todayString()
      },
      ...historyItems
    ].slice(0, 30);

    if (item.scheduleType === "one-time") {
      const updated = items.filter((entry) => entry.id !== id);
      const nextArchive = [{ ...item, completed: true }, ...archiveItems];
      setItems(updated);
      setArchiveItems(nextArchive);
      setHistoryItems(nextHistory);
      pushSnapshot("일정 완료 처리", updated, nextArchive, nextHistory);
    } else {
      const updated = items.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              baseDate: todayString()
            }
          : entry
      );
      setItems(updated);
      setHistoryItems(nextHistory);
      pushSnapshot("루틴 완료 처리", updated, archiveItems, nextHistory);
    }

    showMessage("완료 처리했습니다.");
  }

  function restoreArchived(id: string) {
    const target = archiveItems.find((item) => item.id === id);
    if (!target) return;
    const nextArchive = archiveItems.filter((item) => item.id !== id);
    const restored = { ...target, completed: false };
    const updated = [restored, ...items];
    setArchiveItems(nextArchive);
    setItems(updated);
    pushSnapshot("보관 일정 복원", updated, nextArchive);
    showMessage("보관 일정을 복원했습니다.");
  }

  function restoreSnapshot(snapshot: SnapshotItem) {
    setItems(snapshot.items);
    setArchiveItems(snapshot.archive);
    setHistoryItems(snapshot.history);
    showMessage("선택한 시점으로 복원했습니다.");
  }

  async function handleGoogleSync() {
    setIsGoogleSyncing(true);

    try {
      const response = await fetch("/api/integrations/google/sync", { method: "POST" });
      if (response.ok) {
        await loadSchedules(null);
        await loadGoogleStatus();
        showMessage("Google 일정을 다시 동기화했습니다.");
      } else {
        showMessage("Google 동기화에 실패했습니다.");
      }
    } finally {
      setIsGoogleSyncing(false);
    }
  }

  function exportItems() {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `schedule-assistant-${todayString()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    showMessage("현재 일정을 JSON으로 내보냈습니다.");
  }

  function handleImportClick() {
    importRef.current?.click();
  }

  function handleIcsFileClick() {
    icsFileRef.current?.click();
  }

  function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const [file] = event.target.files ?? [];
    if (!file) {
      return;
    }

    void file.text().then((text) => {
      try {
        const parsed = JSON.parse(text) as ImportedSchedulePayload[];
        if (!Array.isArray(parsed)) {
          throw new Error("invalid");
        }

        const imported = parsed.map(normalizeImportedItem).filter(Boolean) as ScheduleItem[];
        if (!imported.length) {
          throw new Error("empty");
        }

        setItems(imported);
        pushSnapshot("JSON 가져오기", imported);
        showMessage("백업 파일을 불러왔습니다. 예전 CareCycle JSON도 호환됩니다.");
      } catch {
        showMessage("가져오기에 실패했습니다. JSON 백업 파일인지 확인해 주세요.");
      } finally {
        event.target.value = "";
      }
    });
  }

  async function handleImportIcsUrl() {
    const url = icsUrl.trim();
    if (!url) {
      showMessage("ICS 링크를 입력해 주세요.");
      return;
    }

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error("fetch-failed");
      }
      const text = await response.text();
      importIcsEvents(parseIcsEvents(text), url);
      setIcsUrl("");
    } catch {
      showMessage("ICS 링크를 가져오지 못했습니다. 공개 링크인지 확인해 주세요.");
    }
  }

  async function handleImportIcsFile(event: ChangeEvent<HTMLInputElement>) {
    const [file] = event.target.files ?? [];
    if (!file) {
      return;
    }

    try {
      const text = await file.text();
      importIcsEvents(parseIcsEvents(text), file.name);
    } finally {
      event.target.value = "";
    }
  }

  async function requestNotifications() {
    if (!("Notification" in window)) {
      setNotificationPermission("unsupported");
      showMessage("이 브라우저는 알림을 지원하지 않습니다.");
      return;
    }
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    showMessage(permission === "granted" ? "브라우저 알림을 허용했습니다." : "알림 권한이 허용되지 않았습니다.");
  }

  return (
    <>
      <section className="app-hero card">
        <div>
          <p className="eyebrow">Schedule Assistant</p>
          <h1>로컬 완성도를 끌어올린 스케줄러</h1>
          <p className="hero-copy">
            예전 로컬 앱에서 쓰던 백업, 가져오기, 완료 기록, 보관함, 브라우저 알림 흐름을
            이 화면 안으로 다시 붙였습니다. CareCycle JSON 백업도 불러올 수 있습니다.
          </p>
          <div className="status-row">
            <span className="mini-chip">
              {dataMode === "supabase" ? "Supabase 연결" : dataMode === "error" ? "API 확인 필요" : "데모 모드"}
            </span>
            <span className="mini-chip">
              {notificationPermission === "granted"
                ? "브라우저 알림 허용"
                : notificationPermission === "default"
                  ? "알림 권한 필요"
                  : notificationPermission === "denied"
                    ? "알림 차단됨"
                    : "알림 미지원"}
            </span>
            <span className="mini-chip">
              {googleConnected
                ? `Google 연결됨 · ${googleEmail || "계정 확인됨"} · 캘린더 ${googleCalendarCount}개 · 동기화 ${googleSyncedCount}건`
                : "Google 미연결"}
            </span>
            {googleLastSyncedAt ? (
              <span className="mini-chip">최근 동기화 {formatDateTime(googleLastSyncedAt)}</span>
            ) : null}
          </div>
          {message ? <p className="hero-message">{message}</p> : null}
        </div>
        <div className="app-hero-actions">
          <a className="button secondary" href="/setup">
            배포 세팅 보기
          </a>
          <a className="button secondary" href="/api/auth/google/login">
            Google 연결 테스트
          </a>
          <button className="button secondary" type="button" onClick={requestNotifications}>
            알림 권한 요청
          </button>
          <button
            className="button secondary"
            type="button"
            disabled={!googleConnected || isGoogleSyncing}
            onClick={handleGoogleSync}
          >
            {isGoogleSyncing ? "Google 동기화 중" : "Google 다시 동기화"}
          </button>
          <button className="button primary" type="button" onClick={() => setDraftDate(selectedDate)}>
            선택 날짜로 새 일정
          </button>
        </div>
      </section>

      <div className="topbar">
        <div className="topbar-meta">
          <div className="logo">Schedule Assistant Web</div>
          <div className="tiny-note">
            {userLabel} · {sessionMode === "supabase" ? "실사용자 세션" : "데모 세션"}
          </div>
        </div>
        <div className="inline-actions">
          <button className="button secondary" type="button" onClick={exportItems}>
            JSON 내보내기
          </button>
          <button className="button secondary" type="button" onClick={handleImportClick}>
            JSON 가져오기
          </button>
          <button className="button secondary" type="button" onClick={resetDraft}>
            폼 초기화
          </button>
          <a className="button secondary" href="/">
            랜딩
          </a>
        </div>
      </div>

      <input ref={importRef} hidden type="file" accept="application/json,.json" onChange={handleImportFile} />
      <input ref={icsFileRef} hidden type="file" accept=".ics,text/calendar" onChange={handleImportIcsFile} />

      <section className="stats-grid dashboard-stats">
        <article className="stat card">
          <span>등록 일정</span>
          <strong>{stats.total}</strong>
        </article>
        <article className="stat card">
          <span>현재 보기</span>
          <strong>{stats.focus}</strong>
        </article>
        <article className="stat card">
          <span>미완료 1회</span>
          <strong>{stats.oneTimeOpen}</strong>
        </article>
        <article className="stat card">
          <span>가장 가까운 일정</span>
          <strong>{stats.nextFocus ? formatLabel(nextOccurrenceDate(stats.nextFocus)) : "-"}</strong>
        </article>
      </section>

      <div className="shell-grid">
        <section className="card panel">
          <p className="eyebrow">Composer</p>
          <div className="section-head">
            <h2>{editingId ? "일정 수정" : "새 일정 추가"}</h2>
            <span className="tiny-note">
              {isHydrated ? (dataMode === "supabase" ? "API 연결 준비됨" : "로컬 저장 유지됨") : "불러오는 중"}
            </span>
          </div>

          <div className="filter-grid">
            <label className="label">
              검색
              <input
                className="field"
                placeholder="제목, 메모, 카테고리"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </label>
            <label className="label">
              카테고리 필터
              <select
                className="select"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value as "all" | Category)}
              >
                <option value="all">전체</option>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <form className="form-grid" onSubmit={handleSubmit}>
            <label className="label">
              항목명
              <input
                className="field"
                placeholder="예: 세탁기 통세척"
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
              />
            </label>

            <div className="split-grid">
              <label className="label">
                카테고리
                <select
                  className="select"
                  value={draftCategory}
                  onChange={(event) => setDraftCategory(event.target.value as Category)}
                >
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>

              <label className="label">
                일정 유형
                <select
                  className="select"
                  value={draftType}
                  onChange={(event) => setDraftType(event.target.value as ScheduleType)}
                >
                  <option value="one-time">1회 일정</option>
                  <option value="recurring">반복 일정</option>
                </select>
              </label>
            </div>

            <div className="split-grid">
              <label className="label">
                기준 날짜
                <input
                  className="field"
                  type="date"
                  value={draftDate}
                  onChange={(event) => setDraftDate(event.target.value)}
                />
              </label>

              <label className="label">
                리마인드
                <select
                  className="select"
                  value={draftReminder}
                  onChange={(event) => setDraftReminder(event.target.value)}
                >
                  <option>당일</option>
                  <option>1일 전</option>
                  <option>3일 전</option>
                  <option>7일 전</option>
                </select>
              </label>
            </div>

            {draftType === "recurring" ? (
              <>
                <div className="split-grid">
                  <label className="label">
                    반복 단위
                    <select
                      className="select"
                      value={draftRepeatUnit}
                      onChange={(event) => setDraftRepeatUnit(event.target.value as RepeatUnit)}
                    >
                      <option value="daily">매일</option>
                      <option value="weekly">매주</option>
                      <option value="monthly">매월</option>
                      <option value="interval">N일마다</option>
                    </select>
                  </label>

                  <label className="label">
                    간격 일수
                    <input
                      className="field"
                      type="number"
                      min={1}
                      disabled={draftRepeatUnit !== "interval"}
                      value={draftInterval}
                      onChange={(event) => setDraftInterval(event.target.value)}
                    />
                  </label>
                </div>

                <div className="exception-box">
                  <div className="section-head compact">
                    <div>
                      <p className="eyebrow">Exceptions</p>
                      <span className="tiny-note">선택한 날짜를 반복 예외일로 제외합니다.</span>
                    </div>
                    <div className="inline-actions">
                      <button className="button secondary" type="button" onClick={addSelectedDateException}>
                        선택 날짜 제외
                      </button>
                      <button className="button secondary" type="button" onClick={() => setDraftExceptions([])}>
                        전체 지우기
                      </button>
                    </div>
                  </div>
                  <div className="exception-chips">
                    {draftExceptions.length ? (
                      draftExceptions.map((dateString) => (
                        <button
                          key={dateString}
                          type="button"
                          className="calendar-pill tone-neutral"
                          onClick={() => removeExceptionDate(dateString)}
                        >
                          {formatLabel(dateString)}
                        </button>
                      ))
                    ) : (
                      <span className="week-empty">제외된 날짜 없음</span>
                    )}
                  </div>
                </div>
              </>
            ) : null}

            <label className="label">
              메모
              <textarea
                className="textarea"
                placeholder="세부 메모"
                value={draftNote}
                onChange={(event) => setDraftNote(event.target.value)}
              />
            </label>

            <div className="inline-actions">
              <button className="button primary" type="submit">
                {editingId ? "수정 저장" : "일정 저장"}
              </button>
              <button className="button secondary" type="button" onClick={resetDraft}>
                입력 초기화
              </button>
            </div>
          </form>

          <div className="import-box">
            <p className="eyebrow">ICS Import</p>
            <div className="form-grid">
              <label className="label">
                공개 ICS 링크
                <input
                  className="field"
                  placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                  value={icsUrl}
                  onChange={(event) => setIcsUrl(event.target.value)}
                />
              </label>
              <div className="inline-actions">
                <button className="button secondary" type="button" onClick={handleImportIcsUrl}>
                  링크 가져오기
                </button>
                <button className="button secondary" type="button" onClick={handleIcsFileClick}>
                  .ics 파일 가져오기
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="stack">
          <section className="card panel">
            <div className="calendar-head">
              <div>
                <p className="eyebrow">Calendar</p>
                <h2>
                  {monthCursor.toLocaleDateString("ko-KR", {
                    year: "numeric",
                    month: "long"
                  })}
                </h2>
              </div>
              <div className="inline-actions">
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))}
                >
                  이전
                </button>
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))}
                >
                  다음
                </button>
              </div>
            </div>

            <div className="weekdays">
              {["일", "월", "화", "수", "목", "금", "토"].map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>

            <div className="calendar-grid">
              {monthlyGrid.map((date) => {
                const dateKey = formatDate(date);
                const dayItems = occurrences.filter((item) => item.date === dateKey).slice(0, 3);
                const isSelected = dateKey === selectedDate;
                const isCurrentMonth = date.getMonth() === monthCursor.getMonth();

                return (
                  <button
                    key={dateKey}
                    className={`day-card${isSelected ? " is-selected" : ""}${!isCurrentMonth ? " is-muted" : ""}`}
                    type="button"
                    onClick={() => {
                      setSelectedDate(dateKey);
                      setDraftDate(dateKey);
                    }}
                  >
                    <span className="day-number">{date.getDate()}</span>
                    <div className="day-items">
                      {dayItems.map((item) => (
                        <span key={item.id} className="day-pill">
                          {item.title}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card panel">
            <div className="calendar-head">
              <div>
                <p className="eyebrow">Week Strip</p>
                <h3>{formatLabel(selectedDate)} 기준 주간 보기</h3>
              </div>
            </div>
            <div className="week-strip">
              {weeklyDates.map((date) => {
                const dateKey = formatDate(date);
                const dayItems = allOccurrences.filter((item) => item.date === dateKey).slice(0, 3);
                const isSelected = dateKey === selectedDate;
                const isToday = dateKey === todayString();
                return (
                  <button
                    key={dateKey}
                    type="button"
                    className={`week-day${isSelected ? " is-selected" : ""}${isToday ? " is-today" : ""}`}
                    onClick={() => {
                      setSelectedDate(dateKey);
                      setDraftDate(dateKey);
                      setMonthCursor(new Date(date.getFullYear(), date.getMonth(), 1));
                    }}
                  >
                    <span className="week-label">
                      {["일", "월", "화", "수", "목", "금", "토"][date.getDay()]}
                    </span>
                    <strong>{date.getDate()}</strong>
                    <div className="week-items">
                      {dayItems.length ? (
                        dayItems.map((item) => (
                          <span key={item.id} className={`calendar-pill tone-${categoryTone(item.category)}`}>
                            {item.title}
                          </span>
                        ))
                      ) : (
                        <span className="week-empty">일정 없음</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="grid trio-grid">
            <section className="card panel">
              <div className="agenda-head">
                <div>
                  <p className="eyebrow">Selected Day</p>
                  <h3>{formatLabel(selectedDate)}</h3>
                </div>
                <button className="button secondary" type="button" onClick={() => setDraftDate(selectedDate)}>
                  이 날짜로 입력
                </button>
              </div>

              <div className="agenda-list">
                {selectedAgenda.length > 0 ? (
                  selectedAgenda.map((entry) => {
                    const item = items.find((sourceItem) => sourceItem.id === entry.sourceId);
                    return (
                      <article key={entry.id} className="agenda-card">
                        <div>
                          <p className="agenda-title">{entry.title}</p>
                          <p className="agenda-meta">
                            {entry.category} · {entry.scheduleType === "one-time" ? "1회 일정" : "반복 일정"} ·{" "}
                            {entry.reminderLabel}
                            {entry.source === "google_calendar" ? " · Google 읽기전용" : ""}
                          </p>
                        </div>
                        {item ? (
                          <div className="inline-actions">
                            {item.source !== "google_calendar" ? (
                              <>
                                <button className="button secondary" type="button" onClick={() => editItem(item)}>
                                  수정
                                </button>
                                <button className="button secondary" type="button" onClick={() => markDone(item.id)}>
                                  완료
                                </button>
                              </>
                            ) : null}
                            <button className="button secondary" type="button" onClick={() => removeItem(entry.sourceId)}>
                              삭제
                            </button>
                          </div>
                        ) : null}
                      </article>
                    );
                  })
                ) : (
                  <div className="placeholder compact">선택한 날짜에 표시할 일정이 없습니다.</div>
                )}
              </div>
            </section>

            <section className="card panel">
              <p className="eyebrow">Upcoming</p>
              <div className="segment-row">
                <button className={`segment${viewFilter === "today" ? " active" : ""}`} type="button" onClick={() => setViewFilter("today")}>
                  오늘
                </button>
                <button className={`segment${viewFilter === "week" ? " active" : ""}`} type="button" onClick={() => setViewFilter("week")}>
                  이번주
                </button>
                <button className={`segment${viewFilter === "all" ? " active" : ""}`} type="button" onClick={() => setViewFilter("all")}>
                  전체
                </button>
              </div>

              <div className="upcoming-list">
                {filteredUpcoming.length > 0 ? (
                  filteredUpcoming.slice(0, 8).map((item) => (
                    <article key={item.id} className="upcoming-card">
                      <div>
                        <p className="agenda-title">{item.title}</p>
                        <p className="agenda-meta">
                          {formatLabel(item.date)} · {item.category}
                          {item.source === "google_calendar" ? " · Google" : ""}
                        </p>
                      </div>
                      <span className="mini-chip">{item.scheduleType === "one-time" ? "1회" : "반복"}</span>
                    </article>
                  ))
                ) : (
                  <div className="placeholder compact">현재 조건에 맞는 예정 일정이 없습니다.</div>
                )}
              </div>
            </section>

            <section className="card panel">
              <p className="eyebrow">Current List</p>
              <div className="record-list">
                {visibleItems.length > 0 ? (
                  visibleItems.slice(0, 10).map((item) => {
                    const nextDate = nextOccurrenceDate(item);
                    const countdown = daysUntil(nextDate);
                    const noteSummary = summarizeNote(item.note);
                    return (
                      <article key={item.id} className="record-card">
                        <div>
                          <p className="agenda-title">{item.title}</p>
                          <p className="agenda-meta">
                            {item.category} · {item.scheduleType === "one-time" ? "1회 일정" : "반복 일정"} · 다음 예정{" "}
                            {formatLabel(nextDate)}
                          </p>
                          <div className="status-row compact">
                            <span className={`mini-chip state-chip${countdown < 0 ? " is-overdue" : countdown === 0 ? " is-today" : " is-upcoming"}`}>
                              {statusLabelFromDays(countdown)}
                            </span>
                            <span className="mini-chip">{item.reminderLabel}</span>
                            <span className="mini-chip">{sourceLabel(item.source, item.note)}</span>
                          </div>
                          {noteSummary ? <p className="record-note">{noteSummary}</p> : null}
                        </div>
                        <div className="inline-actions">
                          {item.source !== "google_calendar" ? (
                            <>
                              <button className="button secondary" type="button" onClick={() => editItem(item)}>
                                수정
                              </button>
                              <button className="button secondary" type="button" onClick={() => markDone(item.id)}>
                                완료
                              </button>
                            </>
                          ) : null}
                        </div>
                      </article>
                    );
                  })
                ) : (
                  <div className="placeholder compact">검색/필터 조건에 맞는 일정이 없습니다.</div>
                )}
              </div>
            </section>
          </section>

          <section className="grid trio-grid">
            <section className="card panel">
              <p className="eyebrow">Categories</p>
              <div className="record-list">
                {categoryStats.length ? (
                  <div className="category-stats">
                    {categoryStats.map(([category, count]) => (
                      <article key={category} className={`category-stat tone-${categoryTone(category)}`}>
                        <strong>{count}</strong>
                        <span>{category}</span>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="placeholder compact">등록된 카테고리 데이터가 없습니다.</div>
                )}
              </div>
            </section>

            <section className="card panel">
              <p className="eyebrow">Archive</p>
              <div className="record-list">
                {archiveItems.length ? (
                  archiveItems.slice(0, 8).map((item) => (
                    <article key={item.id} className="record-card">
                      <div>
                        <p className="agenda-title">{item.title}</p>
                        <p className="agenda-meta">{item.category} · 완료 보관됨</p>
                      </div>
                      <button className="button secondary" type="button" onClick={() => restoreArchived(item.id)}>
                        복원
                      </button>
                    </article>
                  ))
                ) : (
                  <div className="placeholder compact">보관된 일정이 없습니다.</div>
                )}
              </div>
            </section>

            <section className="card panel">
              <p className="eyebrow">History</p>
              <div className="record-list">
                {historyItems.length ? (
                  historyItems.slice(0, 8).map((item) => (
                    <article key={item.id} className="record-card">
                      <div>
                        <p className="agenda-title">{item.title}</p>
                        <p className="agenda-meta">
                          {item.category} · {formatLabel(item.completedAt)} 완료
                        </p>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="placeholder compact">완료 기록이 없습니다.</div>
                )}
              </div>
            </section>

            <section className="card panel">
              <p className="eyebrow">Snapshots</p>
              <div className="record-list">
                {snapshots.length ? (
                  snapshots.slice(0, 8).map((snapshot) => (
                    <article key={snapshot.id} className="record-card">
                      <div>
                        <p className="agenda-title">{snapshot.reason}</p>
                        <p className="agenda-meta">
                          {formatDateTime(snapshot.createdAt)} · 일정 {snapshot.items.length}개
                        </p>
                      </div>
                      <button className="button secondary" type="button" onClick={() => restoreSnapshot(snapshot)}>
                        복원
                      </button>
                    </article>
                  ))
                ) : (
                  <div className="placeholder compact">아직 자동 스냅샷이 없습니다.</div>
                )}
              </div>
            </section>
          </section>
        </section>
      </div>
    </>
  );
}
