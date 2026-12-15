import type { SportActivity, SportScheduleSlot } from "../types";
import {
  addDaysISO,
  DAY_NAMES,
  getStartOfWeekISO,
  getWeekdayNumber,
  todayISO,
} from "./helpers";

export function parseHHMMToMinutes(hhmm?: string): number | null {
  if (!hhmm) return null;
  const parts = hhmm.trim().split(":");
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function getSlotDurationMinutes(slot: Pick<SportScheduleSlot, "start" | "end">): number {
  const s = parseHHMMToMinutes(slot.start);
  const e = parseHHMMToMinutes(slot.end);
  if (s === null || e === null || e <= s) return 60;
  return e - s;
}

export interface SportStats {
  currentStreak: number;
  bestStreak: number;
  attended30d: number;
  scheduled30d: number;
  attendanceRatePct: number;
  weeklyMinutes: number;
  weeklyAttendedCount: number;
  weeklyScheduledCount: number;
  nextSessionLabel: string | null;
}

/**
 * Computes attendance streak strictly along scheduled training days (plus extra attended sessions),
 * without breaking the streak on rest days or before today ends.
 */
export function computeSportStats(activity: SportActivity, baseToday = todayISO()): SportStats {
  const scheduledDays = new Set((activity.schedule ?? []).map((s) => s.day));
  const attendance = activity.attendanceByDate ?? {};

  // Build chronological evaluation of the last 90 days (oldest -> today)
  const timeline: Array<{ iso: string; status: "attended" | "missed" | "unmarked"; isScheduled: boolean }> = [];
  for (let offset = -90; offset <= 0; offset++) {
    const iso = addDaysISO(baseToday, offset);
    const wd = getWeekdayNumber(iso);
    const isScheduled = scheduledDays.has(wd);
    const mark = attendance[iso];
    if (isScheduled || mark === "attended") {
      timeline.push({
        iso,
        status: mark ?? "unmarked",
        isScheduled,
      });
    }
  }

  // Best streak across the 90-day window
  let bestStreak = 0;
  let running = 0;
  for (const entry of timeline) {
    if (entry.status === "attended") {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (entry.iso === baseToday && entry.status === "unmarked") {
      // Today is still open; don't reset running streak yet
    } else {
      running = 0;
    }
  }

  // Current active streak walking backward from today
  let currentStreak = 0;
  for (let i = timeline.length - 1; i >= 0; i--) {
    const entry = timeline[i];
    if (entry.status === "attended") {
      currentStreak += 1;
    } else if (entry.iso === baseToday && entry.status === "unmarked") {
      // Today hasn't ended yet, continue checking previous training day
      continue;
    } else {
      break;
    }
  }

  // Last 30 days attendance percentage
  let attended30d = 0;
  let scheduled30d = 0;
  for (let offset = -29; offset <= 0; offset++) {
    const iso = addDaysISO(baseToday, offset);
    const wd = getWeekdayNumber(iso);
    const isScheduled = scheduledDays.has(wd);
    const mark = attendance[iso];
    if (mark === "attended") {
      attended30d += 1;
      scheduled30d += 1;
    } else if (isScheduled && (offset < 0 || mark === "missed")) {
      scheduled30d += 1;
    }
  }
  const attendanceRatePct =
    scheduled30d > 0 ? Math.min(100, Math.round((attended30d / scheduled30d) * 100)) : 0;

  // This week (Mon..Sun) stats
  const weekStart = getStartOfWeekISO(baseToday);
  let weeklyMinutes = 0;
  let weeklyAttendedCount = 0;
  let weeklyScheduledCount = 0;
  for (let i = 0; i < 7; i++) {
    const iso = addDaysISO(weekStart, i);
    const wd = getWeekdayNumber(iso);
    const daySlots = (activity.schedule ?? []).filter((s) => s.day === wd);
    if (daySlots.length > 0) weeklyScheduledCount += 1;
    if (attendance[iso] === "attended") {
      weeklyAttendedCount += 1;
      const mins =
        daySlots.length > 0
          ? daySlots.reduce((sum, sl) => sum + getSlotDurationMinutes(sl), 0)
          : 60;
      weeklyMinutes += mins;
    }
  }

  // Next scheduled session label
  let nextSessionLabel: string | null = null;
  if ((activity.schedule ?? []).length > 0) {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();

    for (let offset = 0; offset < 7; offset++) {
      const iso = addDaysISO(baseToday, offset);
      const wd = getWeekdayNumber(iso);
      const daySlots = [...activity.schedule]
        .filter((s) => s.day === wd)
        .sort((a, b) => a.start.localeCompare(b.start));

      for (const slot of daySlots) {
        const endMin = parseHHMMToMinutes(slot.end) ?? 1440;
        if (offset === 0 && nowMin >= endMin) continue;
        const dayPrefix =
          offset === 0 ? "Hoy" : offset === 1 ? "Mañana" : DAY_NAMES[wd];
        nextSessionLabel = `${dayPrefix} ${slot.start}–${slot.end}`;
        break;
      }
      if (nextSessionLabel) break;
    }
  }

  return {
    currentStreak,
    bestStreak,
    attended30d,
    scheduled30d,
    attendanceRatePct,
    weeklyMinutes,
    weeklyAttendedCount,
    weeklyScheduledCount,
    nextSessionLabel,
  };
}

export interface GlobalSportsSummary {
  currentStreak: number;
  bestStreak: number;
  attendanceRatePct: number;
  attended30d: number;
  scheduled30d: number;
  weeklyHours: string;
  weeklyAttendedCount: number;
  weeklyScheduledCount: number;
  nextSession: {
    sportName: string;
    label: string;
    place?: string;
    color: string;
  } | null;
}

export function computeGlobalSportsSummary(
  activities: SportActivity[],
  baseToday = todayISO()
): GlobalSportsSummary {
  if (activities.length === 0) {
    return {
      currentStreak: 0,
      bestStreak: 0,
      attendanceRatePct: 0,
      attended30d: 0,
      scheduled30d: 0,
      weeklyHours: "0.0",
      weeklyAttendedCount: 0,
      weeklyScheduledCount: 0,
      nextSession: null,
    };
  }

  const perSport = activities.map((act) => ({
    act,
    stats: computeSportStats(act, baseToday),
  }));

  const currentStreak = Math.max(...perSport.map((p) => p.stats.currentStreak), 0);
  const bestStreak = Math.max(...perSport.map((p) => p.stats.bestStreak), 0);
  const attended30d = perSport.reduce((s, p) => s + p.stats.attended30d, 0);
  const scheduled30d = perSport.reduce((s, p) => s + p.stats.scheduled30d, 0);
  const attendanceRatePct =
    scheduled30d > 0 ? Math.min(100, Math.round((attended30d / scheduled30d) * 100)) : 0;

  const weeklyMinutes = perSport.reduce((s, p) => s + p.stats.weeklyMinutes, 0);
  const weeklyAttendedCount = perSport.reduce((s, p) => s + p.stats.weeklyAttendedCount, 0);
  const weeklyScheduledCount = perSport.reduce((s, p) => s + p.stats.weeklyScheduledCount, 0);

  // Find earliest upcoming session across all sports
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let nextSession: GlobalSportsSummary["nextSession"] = null;

  for (let offset = 0; offset < 7 && !nextSession; offset++) {
    const iso = addDaysISO(baseToday, offset);
    const wd = getWeekdayNumber(iso);
    const candidates: Array<{
      start: string;
      end: string;
      sportName: string;
      place?: string;
      color: string;
    }> = [];

    for (const act of activities) {
      for (const slot of act.schedule ?? []) {
        if (slot.day !== wd) continue;
        const endMin = parseHHMMToMinutes(slot.end) ?? 1440;
        if (offset === 0 && nowMin >= endMin) continue;
        candidates.push({
          start: slot.start,
          end: slot.end,
          sportName: act.name,
          place: slot.place || act.place,
          color: act.color,
        });
      }
    }

    candidates.sort((a, b) => a.start.localeCompare(b.start));
    if (candidates.length > 0) {
      const first = candidates[0];
      const dayPrefix = offset === 0 ? "Hoy" : offset === 1 ? "Mañana" : DAY_NAMES[wd];
      nextSession = {
        sportName: first.sportName,
        label: `${dayPrefix} ${first.start}–${first.end}`,
        place: first.place,
        color: first.color,
      };
    }
  }

  return {
    currentStreak,
    bestStreak,
    attendanceRatePct,
    attended30d,
    scheduled30d,
    weeklyHours: (weeklyMinutes / 60).toFixed(1),
    weeklyAttendedCount,
    weeklyScheduledCount,
    nextSession,
  };
}
