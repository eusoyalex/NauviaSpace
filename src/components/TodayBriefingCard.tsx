import React, { useEffect, useMemo, useState } from "react";
import {
  Sun,
  Moon,
  Clock,
  FileCheck2,
  ClipboardCheck,
  Pin,
  ArrowUpRight,
  Backpack,
  Trophy,
} from "lucide-react";
import type { AppState, SectionId } from "../types";
import {
  addDaysISO,
  DAY_NAMES,
  formatShortDate,
  getWeekdayNumber,
  todayISO,
} from "../utils/helpers";
import { IconTile } from "./NavIcons";
import { isSectionEnabled, normalizeWorkspaceConfig } from "../utils/workspaceConfig";

interface TodayBriefingCardProps {
  state: AppState;
  switchToTomorrowNonce?: number;
  onOpenCourse: (courseId: string) => void;
  onNavigate: (section: SectionId) => void;
  onOpenFocusMode: (courseId?: string) => void;
}

export const TodayBriefingCard: React.FC<TodayBriefingCardProps> = ({
  state,
  switchToTomorrowNonce = 0,
  onOpenCourse,
  onNavigate,
  onOpenFocusMode,
}) => {
  const currentHour = new Date().getHours();
  const isEvening = currentHour >= 18;
  const [targetDay, setTargetDay] = useState<"today" | "tomorrow">(() =>
    isEvening ? "tomorrow" : "today"
  );

  useEffect(() => {
    if (switchToTomorrowNonce > 0) {
      setTargetDay("tomorrow");
    }
  }, [switchToTomorrowNonce]);

  const today = todayISO();
  const targetISO = targetDay === "today" ? today : addDaysISO(today, 1);
  const targetWeekday = getWeekdayNumber(targetISO);

  const workspaceConfig = useMemo(
    () => normalizeWorkspaceConfig(state.dailyKit?.workspaceConfig),
    [state.dailyKit?.workspaceConfig]
  );

  const briefing = useMemo(() => {
    const classesOn =
      isSectionEnabled(workspaceConfig, "courses") ||
      isSectionEnabled(workspaceConfig, "schedule");
    const examsOn = isSectionEnabled(workspaceConfig, "exams");
    const tasksOn = isSectionEnabled(workspaceConfig, "tasks");
    const sportsOn = isSectionEnabled(workspaceConfig, "sports");

    const visibleCourses =
      state.activeCycle === "Todos"
        ? state.courses
        : state.courses.filter((c) => c.cycle === state.activeCycle);

    const classes: Array<{
      courseId: string;
      courseName: string;
      courseCode: string;
      start: string;
      end: string;
      room?: string;
      type?: string;
    }> = [];

    if (classesOn) {
      for (const c of visibleCourses) {
        for (const s of c.schedule ?? []) {
          if (s.day === targetWeekday) {
            classes.push({
              courseId: c.id,
              courseName: c.name,
              courseCode: c.code,
              start: s.start,
              end: s.end,
              room: s.room,
              type: s.type,
            });
          }
        }
      }
      classes.sort((a, b) => a.start.localeCompare(b.start));
    }

    const exams = examsOn ? (state.exams ?? []).filter((ex) => ex.date === targetISO) : [];
    const evalExams: Array<{ id: string; title: string; courseId: string; courseName: string }> = [];
    if (examsOn && classesOn) {
      for (const c of visibleCourses) {
        for (const ev of c.evaluations ?? []) {
          if (ev.date === targetISO && ev.score === null) {
            evalExams.push({
              id: ev.id,
              title: `${ev.code || "Eval"} · ${ev.name}`,
              courseId: c.id,
              courseName: c.name,
            });
          }
        }
      }
    }

    const tasks = tasksOn
      ? (state.tasks ?? []).filter((t) => !t.done && t.dueDate === targetISO)
      : [];
    const customReminders = (state.dailyKit?.customReminders ?? [])
      .filter((r) => !r.done && r.date === targetISO)
      .sort((a, b) => (a.time || "").localeCompare(b.time || ""));

    const hasLab = classes.some(
      (c) => /lab/i.test(c.type || "") || /lab/i.test(c.courseName)
    );

    const checklistTotal = state.dailyKit?.checklistItems?.length ?? 0;
    const checklistDoneToday = (state.dailyKit?.checklistDoneByDate?.[today] ?? []).length;

    const sportsToday: Array<{ name: string; start: string }> = [];
    if (sportsOn) {
      for (const act of state.dailyKit?.sports?.activities ?? []) {
        for (const slot of act.schedule ?? []) {
          if (slot.day === targetWeekday) {
            sportsToday.push({ name: act.name, start: slot.start });
          }
        }
      }
      sportsToday.sort((a, b) => a.start.localeCompare(b.start));
    }

    return {
      classesOn,
      classes,
      firstClass: classes[0] ?? null,
      examsCount: exams.length + evalExams.length,
      firstExamTitle: exams[0]?.title || evalExams[0]?.title || null,
      tasks,
      customReminders,
      sportsToday,
      hasLab,
      checklistPending: Math.max(0, checklistTotal - checklistDoneToday),
    };
  }, [state, targetISO, targetWeekday, today, workspaceConfig]);

  const headline = useMemo(() => {
    const dayPrefix = targetDay === "today" ? "Hoy" : "Mañana";
    const parts: string[] = [];

    if (briefing.classesOn) {
      if (briefing.firstClass) {
        const roomTxt = briefing.firstClass.room ? ` en ${briefing.firstClass.room}` : "";
        const extraTxt =
          briefing.classes.length > 1
            ? ` (${briefing.classes.length} clases en total)`
            : "";
        parts.push(
          `${dayPrefix} entras a las ${briefing.firstClass.start} a ${briefing.firstClass.courseName}${roomTxt}${extraTxt}.`
        );
      } else {
        parts.push(`${dayPrefix} no tienes clases programadas en tu horario.`);
      }
    }

    if (briefing.examsCount > 0) {
      parts.push(
        briefing.examsCount === 1
          ? `Tienes evaluación: ${briefing.firstExamTitle}.`
          : `Tienes ${briefing.examsCount} evaluaciones programadas.`
      );
    }

    if (briefing.tasks.length > 0) {
      parts.push(
        briefing.tasks.length === 1
          ? `Entrega pendiente: ${briefing.tasks[0].title}.`
          : `Tienes ${briefing.tasks.length} entregas para este día.`
      );
    }

    if (briefing.hasLab) {
      parts.push("Recuerda alistar tu guía o implementos de laboratorio.");
    } else if (
      targetDay === "today" &&
      briefing.checklistPending > 0 &&
      briefing.firstClass
    ) {
      parts.push(`Faltan ${briefing.checklistPending} ítems en tu checklist de mochila.`);
    }

    if (briefing.sportsToday.length > 0) {
      const firstSport = briefing.sportsToday[0];
      parts.push(`Deporte: ${firstSport.name} a las ${firstSport.start}.`);
    }

    if (briefing.customReminders.length > 0) {
      const firstCrem = briefing.customReminders[0];
      parts.push(
        `Aviso propio: ${firstCrem.title}${firstCrem.time ? ` (${firstCrem.time})` : ""}.`
      );
    }

    if (parts.length === 0) {
      return `${dayPrefix} tienes el panorama despejado sin actividades programadas.`;
    }

    return parts.join(" ");
  }, [briefing, targetDay]);

  const isNightPreview = targetDay === "tomorrow";

  return (
    <section className="nv-card px-5 py-4 space-y-3.5">
      <div className="nv-section-head pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <IconTile tone={isNightPreview ? "accent" : "warning"} size="sm">
            {isNightPreview ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </IconTile>
          <div className="min-w-0">
            <p className="text-[14px] font-bold tracking-tight leading-tight">
              {isNightPreview
                ? `Prepárate para mañana · ${DAY_NAMES[targetWeekday]}`
                : currentHour < 12
                ? `Resumen de tu mañana · ${DAY_NAMES[targetWeekday]}`
                : `Resumen de hoy · ${DAY_NAMES[targetWeekday]}`}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              {formatShortDate(targetISO)}
            </p>
          </div>
        </div>

        {/* Hoy / Mañana Segmented Switcher */}
        <div className="nv-segmented shrink-0">
          <button
            type="button"
            onClick={() => setTargetDay("today")}
            className={`px-3 py-1 text-[11px] nv-seg-btn ${
              targetDay === "today" ? "nv-seg-btn-active" : ""
            }`}
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={() => setTargetDay("tomorrow")}
            className={`px-3 py-1 text-[11px] nv-seg-btn ${
              targetDay === "tomorrow" ? "nv-seg-btn-active" : ""
            }`}
          >
            Mañana
          </button>
        </div>
      </div>

      {/* Natural human briefing copy */}
      <p className="text-[13px] leading-relaxed text-[var(--text)]">
        {headline}
      </p>

      {/* Crisp actionable footer bar */}
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        {briefing.firstClass && (
          <button
            type="button"
            onClick={() => onOpenCourse(briefing.firstClass!.courseId)}
            className="nv-btn-secondary px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1.5"
          >
            <Clock className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            <span>
              {briefing.firstClass.start} · {briefing.firstClass.courseCode}
            </span>
            <ArrowUpRight className="w-3 h-3 opacity-60" />
          </button>
        )}

        {briefing.examsCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigate("exams")}
            className="px-2.5 py-1.5 rounded-[9px] bg-[var(--danger-bg)] border border-[var(--danger)]/18 text-[var(--danger)] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            {briefing.examsCount} {briefing.examsCount === 1 ? "examen" : "exámenes"}
          </button>
        )}

        {briefing.tasks.length > 0 && (
          <button
            type="button"
            onClick={() => onNavigate("tasks")}
            className="px-2.5 py-1.5 rounded-[9px] bg-[var(--warning-bg)] border border-[var(--warning)]/18 text-[var(--warning)] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            {briefing.tasks.length} {briefing.tasks.length === 1 ? "entrega" : "entregas"}
          </button>
        )}

        {briefing.sportsToday.length > 0 && (
          <button
            type="button"
            onClick={() => onNavigate("sports")}
            className="nv-btn-secondary px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1.5"
          >
            <Trophy className="w-3.5 h-3.5 text-[var(--success)]" />
            <span>
              {briefing.sportsToday[0].start} · {briefing.sportsToday[0].name}
            </span>
          </button>
        )}

        {briefing.customReminders.length > 0 && (
          <span className="text-[11px] font-medium text-[var(--text-muted)] inline-flex items-center gap-1 px-1">
            <Pin className="w-3 h-3 text-[var(--accent-text)]" />
            {briefing.customReminders.length}{" "}
            {briefing.customReminders.length === 1 ? "aviso propio" : "avisos propios"}
          </span>
        )}

        {briefing.hasLab && (
          <span className="text-[11px] font-medium text-[var(--text-muted)] inline-flex items-center gap-1 px-1">
            <Backpack className="w-3 h-3" />
            Día de laboratorio
          </span>
        )}
      </div>
    </section>
  );
};
