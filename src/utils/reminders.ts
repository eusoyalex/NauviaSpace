import type { AppState, ReminderPreferences, SectionId } from "../types";
import { computeBirthdayInfo, diffDaysISO, getWeekdayNumber, todayISO } from "./helpers";

export const DEFAULT_REMINDER_PREFS: ReminderPreferences = {
  enabled: true,
  classLeadMinutes: 20,
  examReminders: true,
  taskReminders: true,
  birthdayReminders: true,
  soundEnabled: true,
};

export const CLASS_LEAD_OPTIONS = [10, 15, 20, 30] as const;

export function normalizeReminderPrefs(raw?: Partial<ReminderPreferences>): ReminderPreferences {
  const lead = Number(raw?.classLeadMinutes);
  const validLead = CLASS_LEAD_OPTIONS.includes(lead as (typeof CLASS_LEAD_OPTIONS)[number])
    ? lead
    : DEFAULT_REMINDER_PREFS.classLeadMinutes;

  return {
    enabled: typeof raw?.enabled === "boolean" ? raw.enabled : DEFAULT_REMINDER_PREFS.enabled,
    classLeadMinutes: validLead,
    examReminders:
      typeof raw?.examReminders === "boolean" ? raw.examReminders : DEFAULT_REMINDER_PREFS.examReminders,
    taskReminders:
      typeof raw?.taskReminders === "boolean" ? raw.taskReminders : DEFAULT_REMINDER_PREFS.taskReminders,
    birthdayReminders:
      typeof raw?.birthdayReminders === "boolean"
        ? raw.birthdayReminders
        : DEFAULT_REMINDER_PREFS.birthdayReminders,
    soundEnabled:
      typeof raw?.soundEnabled === "boolean" ? raw.soundEnabled : DEFAULT_REMINDER_PREFS.soundEnabled,
  };
}

export type ReminderKind = "class" | "exam" | "task" | "birthday" | "custom" | "sport";
export type ReminderUrgency = "now" | "soon" | "today" | "tomorrow";

export interface ActiveReminder {
  id: string;
  kind: ReminderKind;
  urgency: ReminderUrgency;
  title: string;
  subtitle: string;
  badge: string;
  targetSection: SectionId;
  targetCourseId?: string;
  customReminderId?: string;
  shouldToast: boolean;
  sortWeight: number;
}

function parseTimeToMinutes(hhmm?: string): number | null {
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

export function computeActiveReminders(
  state: AppState,
  prefs: ReminderPreferences,
  now: Date = new Date()
): ActiveReminder[] {
  const items: ActiveReminder[] = [];
  const today = todayISO();
  const weekday = getWeekdayNumber(today); // 1=Mon..7=Sun
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const visibleCourses =
    state.activeCycle === "Todos"
      ? state.courses
      : state.courses.filter((c) => c.cycle === state.activeCycle);

  const courseById = new Map(state.courses.map((c) => [c.id, c]));

  // 1. Classes scheduled for today
  for (const course of visibleCourses) {
    for (const slot of course.schedule ?? []) {
      if (slot.day !== weekday) continue;
      const startMin = parseTimeToMinutes(slot.start);
      const endMin = parseTimeToMinutes(slot.end);
      if (startMin === null) continue;
      const effectiveEnd = endMin !== null && endMin > startMin ? endMin : startMin + 90;

      const diffMin = startMin - nowMinutes;
      const roomPart = slot.room?.trim() ? ` · ${slot.room.trim()}` : "";
      const typePart = slot.type ? `${slot.type}` : "Clase";

      if (nowMinutes >= startMin && nowMinutes < effectiveEnd) {
        const remaining = effectiveEnd - nowMinutes;
        items.push({
          id: `cls_now_${course.id}_${slot.id}_${today}`,
          kind: "class",
          urgency: "now",
          title: course.name,
          subtitle: `${typePart} (${slot.start}–${slot.end})${roomPart} · Quedan ${remaining} min`,
          badge: "En curso",
          targetSection: "courses",
          targetCourseId: course.id,
          shouldToast: nowMinutes - startMin <= 5,
          sortWeight: 0,
        });
      } else if (diffMin > 0 && diffMin <= prefs.classLeadMinutes) {
        items.push({
          id: `cls_soon_${course.id}_${slot.id}_${today}`,
          kind: "class",
          urgency: "soon",
          title: `Clase pronto: ${course.name}`,
          subtitle: `Inicia a las ${slot.start}${roomPart} (${typePart})`,
          badge: diffMin === 1 ? "En 1 min" : `En ${diffMin} min`,
          targetSection: "courses",
          targetCourseId: course.id,
          shouldToast: true,
          sortWeight: 10 + diffMin,
        });
      } else if (diffMin > prefs.classLeadMinutes && diffMin <= 180) {
        const hrs = Math.floor(diffMin / 60);
        const mins = diffMin % 60;
        const waitLabel = hrs > 0 ? (mins > 0 ? `En ${hrs}h ${mins}m` : `En ${hrs}h`) : `En ${mins} min`;
        items.push({
          id: `cls_today_${course.id}_${slot.id}_${today}`,
          kind: "class",
          urgency: "today",
          title: course.name,
          subtitle: `${slot.start}–${slot.end}${roomPart} (${typePart})`,
          badge: waitLabel,
          targetSection: "courses",
          targetCourseId: course.id,
          shouldToast: false,
          sortWeight: 100 + diffMin,
        });
      }
    }
  }

  // 2. Upcoming exams (standalone ExamsView + scheduled Course evaluations)
  if (prefs.examReminders) {
    const seenExamKeys = new Set<string>();

    for (const exam of state.exams ?? []) {
      if (!exam.date) continue;
      const daysLeft = diffDaysISO(today, exam.date);
      if (daysLeft < 0 || daysLeft > 2) continue;

      const course = exam.courseId ? courseById.get(exam.courseId) : undefined;
      const dedupKey = `${exam.courseId || ""}|${exam.date}|${exam.title.toLowerCase().trim()}`;
      seenExamKeys.add(dedupKey);

      const timePart = exam.time ? ` a las ${exam.time}` : "";
      const roomPart = exam.room ? ` · ${exam.room}` : "";
      const courseLabel = course?.name || exam.courseName;
      const coursePart = courseLabel ? `${courseLabel} · ` : "";

      items.push({
        id: `exam_${exam.id}_${today}_d${daysLeft}`,
        kind: "exam",
        urgency: daysLeft === 0 ? "now" : daysLeft === 1 ? "soon" : "tomorrow",
        title: exam.title,
        subtitle: `${coursePart}${daysLeft === 0 ? "Hoy" : daysLeft === 1 ? "Mañana" : "En 2 días"}${timePart}${roomPart}`,
        badge: daysLeft === 0 ? "Hoy" : daysLeft === 1 ? "Mañana" : "En 2 días",
        targetSection: "exams",
        shouldToast: daysLeft <= 1,
        sortWeight: daysLeft === 0 ? 50 : daysLeft === 1 ? 250 : 400,
      });
    }

    for (const course of visibleCourses) {
      for (const ev of course.evaluations ?? []) {
        if (!ev.date || ev.score !== null) continue;
        const daysLeft = diffDaysISO(today, ev.date);
        if (daysLeft < 0 || daysLeft > 2) continue;

        const dedupKey = `${course.id}|${ev.date}|${ev.name.toLowerCase().trim()}`;
        if (seenExamKeys.has(dedupKey)) continue;

        items.push({
          id: `eval_${course.id}_${ev.id}_${today}_d${daysLeft}`,
          kind: "exam",
          urgency: daysLeft === 0 ? "now" : daysLeft === 1 ? "soon" : "tomorrow",
          title: `${ev.code || "Evaluación"}: ${ev.name}`,
          subtitle: `${course.name} · Peso ${ev.weight}%`,
          badge: daysLeft === 0 ? "Hoy" : daysLeft === 1 ? "Mañana" : "En 2 días",
          targetSection: "courses",
          targetCourseId: course.id,
          shouldToast: daysLeft <= 1,
          sortWeight: daysLeft === 0 ? 55 : daysLeft === 1 ? 260 : 410,
        });
      }
    }
  }

  // 3. Pending task deliveries (overdue, today, tomorrow)
  if (prefs.taskReminders) {
    for (const task of state.tasks ?? []) {
      if (task.done || !task.dueDate) continue;
      const daysLeft = diffDaysISO(today, task.dueDate);
      if (daysLeft > 1) continue;

      const course = task.courseId ? courseById.get(task.courseId) : undefined;
      const coursePart = course ? `${course.name} · ` : "";

      if (daysLeft < 0) {
        const overdue = Math.abs(daysLeft);
        items.push({
          id: `task_late_${task.id}_${today}`,
          kind: "task",
          urgency: "now",
          title: task.title,
          subtitle: `${coursePart}Venció hace ${overdue} ${overdue === 1 ? "día" : "días"}`,
          badge: "Atrasada",
          targetSection: "tasks",
          shouldToast: true,
          sortWeight: 60,
        });
      } else if (daysLeft === 0) {
        items.push({
          id: `task_today_${task.id}_${today}`,
          kind: "task",
          urgency: "soon",
          title: task.title,
          subtitle: `${coursePart}Entrega programada para hoy`,
          badge: "Vence hoy",
          targetSection: "tasks",
          shouldToast: true,
          sortWeight: 70,
        });
      } else if (daysLeft === 1) {
        items.push({
          id: `task_tom_${task.id}_${today}`,
          kind: "task",
          urgency: "tomorrow",
          title: task.title,
          subtitle: `${coursePart}Entrega para mañana`,
          badge: "Mañana",
          targetSection: "tasks",
          shouldToast: false,
          sortWeight: 320,
        });
      }
    }
  }

  // 4. Birthdays today or tomorrow
  if (prefs.birthdayReminders) {
    for (const bday of state.birthdays ?? []) {
      if (!bday.date) continue;
      const info = computeBirthdayInfo(bday.date);
      if (info.daysLeft > 1) continue;

      items.push({
        id: `bday_${bday.id}_${today}_d${info.daysLeft}`,
        kind: "birthday",
        urgency: info.daysLeft === 0 ? "today" : "tomorrow",
        title: bday.isMine ? "¡Feliz cumpleaños!" : `Cumpleaños de ${bday.name}`,
        subtitle:
          info.daysLeft === 0
            ? `Hoy cumple ${info.turningAge} años`
            : `Mañana cumple ${info.turningAge} años`,
        badge: info.daysLeft === 0 ? "Hoy" : "Mañana",
        targetSection: "birthdays",
        shouldToast: info.daysLeft === 0,
        sortWeight: info.daysLeft === 0 ? 180 : 380,
      });
    }
  }

  // 5. Custom one-off timed reminders
  for (const crem of state.dailyKit?.customReminders ?? []) {
    if (crem.done || !crem.date) continue;
    const daysLeft = diffDaysISO(today, crem.date);
    if (daysLeft > 1) continue;

    const notePart = crem.note?.trim() ? ` · ${crem.note.trim()}` : "";
    const targetMin = parseTimeToMinutes(crem.time);

    if (daysLeft < 0) {
      items.push({
        id: `crem_late_${crem.id}_${today}`,
        kind: "custom",
        urgency: "now",
        title: crem.title,
        subtitle: `Programado ${crem.time || ""}${notePart}`.trim(),
        badge: "Pendiente",
        targetSection: "today",
        customReminderId: crem.id,
        shouldToast: true,
        sortWeight: 15,
      });
    } else if (daysLeft === 0) {
      if (targetMin !== null) {
        const diffMin = targetMin - nowMinutes;
        if (diffMin <= 0) {
          items.push({
            id: `crem_now_${crem.id}_${today}`,
            kind: "custom",
            urgency: "now",
            title: crem.title,
            subtitle: `Aviso de las ${crem.time}${notePart}`,
            badge: `Ahora · ${crem.time}`,
            targetSection: "today",
            customReminderId: crem.id,
            shouldToast: true,
            sortWeight: 5,
          });
        } else if (diffMin <= Math.max(prefs.classLeadMinutes, 15)) {
          items.push({
            id: `crem_soon_${crem.id}_${today}`,
            kind: "custom",
            urgency: "soon",
            title: crem.title,
            subtitle: `Hoy a las ${crem.time}${notePart}`,
            badge: diffMin === 1 ? "En 1 min" : `En ${diffMin} min`,
            targetSection: "today",
            customReminderId: crem.id,
            shouldToast: true,
            sortWeight: 12 + diffMin,
          });
        } else {
          items.push({
            id: `crem_today_${crem.id}_${today}`,
            kind: "custom",
            urgency: "today",
            title: crem.title,
            subtitle: `Hoy a las ${crem.time}${notePart}`,
            badge: `Hoy ${crem.time}`,
            targetSection: "today",
            customReminderId: crem.id,
            shouldToast: false,
            sortWeight: 130 + diffMin,
          });
        }
      } else {
        items.push({
          id: `crem_day_${crem.id}_${today}`,
          kind: "custom",
          urgency: "today",
          title: crem.title,
          subtitle: `Recordatorio para hoy${notePart}`,
          badge: "Hoy",
          targetSection: "today",
          customReminderId: crem.id,
          shouldToast: true,
          sortWeight: 90,
        });
      }
    } else if (daysLeft === 1) {
      items.push({
        id: `crem_tom_${crem.id}_${today}`,
        kind: "custom",
        urgency: "tomorrow",
        title: crem.title,
        subtitle: `Mañana${crem.time ? ` a las ${crem.time}` : ""}${notePart}`,
        badge: crem.time ? `Mañana ${crem.time}` : "Mañana",
        targetSection: "today",
        customReminderId: crem.id,
        shouldToast: false,
        sortWeight: 310,
      });
    }
  }

  // 6. Scheduled sport practices today
  for (const act of state.dailyKit?.sports?.activities ?? []) {
    if (act.attendanceByDate?.[today] === "attended") continue;
    for (const slot of act.schedule ?? []) {
      if (slot.day !== weekday) continue;
      const startMin = parseTimeToMinutes(slot.start);
      const endMin = parseTimeToMinutes(slot.end);
      if (startMin === null) continue;
      const effectiveEnd = endMin !== null && endMin > startMin ? endMin : startMin + 90;
      const diffMin = startMin - nowMinutes;
      const placePart = slot.place || act.place ? ` · ${slot.place || act.place}` : "";

      if (nowMinutes >= startMin && nowMinutes < effectiveEnd) {
        items.push({
          id: `spt_now_${act.id}_${slot.id}_${today}`,
          kind: "sport",
          urgency: "now",
          title: `Deporte: ${act.name}`,
          subtitle: `En horario (${slot.start}–${slot.end})${placePart}`,
          badge: "Ahora",
          targetSection: "sports",
          shouldToast: nowMinutes - startMin <= 5,
          sortWeight: 18,
        });
      } else if (diffMin > 0 && diffMin <= Math.max(prefs.classLeadMinutes, 20)) {
        items.push({
          id: `spt_soon_${act.id}_${slot.id}_${today}`,
          kind: "sport",
          urgency: "soon",
          title: `Práctica pronto: ${act.name}`,
          subtitle: `Inicia a las ${slot.start}${placePart}`,
          badge: diffMin === 1 ? "En 1 min" : `En ${diffMin} min`,
          targetSection: "sports",
          shouldToast: true,
          sortWeight: 22 + diffMin,
        });
      } else if (diffMin > Math.max(prefs.classLeadMinutes, 20) && diffMin <= 180) {
        items.push({
          id: `spt_today_${act.id}_${slot.id}_${today}`,
          kind: "sport",
          urgency: "today",
          title: `Deporte: ${act.name}`,
          subtitle: `Hoy ${slot.start}–${slot.end}${placePart}`,
          badge: `Hoy ${slot.start}`,
          targetSection: "sports",
          shouldToast: false,
          sortWeight: 145 + diffMin,
        });
      }
    }
  }

  items.sort((a, b) => a.sortWeight - b.sortWeight);
  return items;
}

export function playReminderChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 880.0]; // D5 -> A5 gentle two-tone
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.13;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  } catch {
    // Ignore audio context errors when browser blocks autoplay
  }
}

export type BrowserNotifPermission = "granted" | "denied" | "default" | "unsupported";

export function getBrowserNotificationPermission(): BrowserNotifPermission {
  try {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return "unsupported";
    }
    return Notification.permission as BrowserNotifPermission;
  } catch {
    return "unsupported";
  }
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotifPermission> {
  try {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return "unsupported";
    }
    const result = await Notification.requestPermission();
    return result as BrowserNotifPermission;
  } catch {
    return "denied";
  }
}

export function trySendBrowserNotification(title: string, body: string): boolean {
  try {
    if (typeof window === "undefined" || !("Notification" in window)) return false;
    if (Notification.permission !== "granted") return false;
    new Notification(title, { body, silent: false });
    return true;
  } catch {
    return false;
  }
}
