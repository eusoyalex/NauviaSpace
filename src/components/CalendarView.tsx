import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AppState } from "../types";
import {
  currentMonthKey,
  DAY_SHORT,
  daysInMonth,
  formatMonthLabel,
  formatShortDate,
  getWeekdayNumber,
  shiftMonthKey,
  todayISO,
} from "../utils/helpers";

interface CalendarViewProps {
  state: AppState;
  onOpenCourse: (courseId: string) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({ state, onOpenCourse }) => {
  const today = todayISO();
  const [monthKey, setMonthKey] = useState(currentMonthKey());
  const [selectedDayISO, setSelectedDayISO] = useState(today);

  const activeCourses = useMemo(
    () =>
      state.activeCycle === "Todos"
        ? state.courses
        : state.courses.filter((c) => c.cycle === state.activeCycle),
    [state.courses, state.activeCycle]
  );

  const gridCells = useMemo(() => {
    const totalDays = daysInMonth(monthKey);
    const firstDayISO = `${monthKey}-01`;
    const startWeekday = getWeekdayNumber(firstDayISO); // 1=Mon..7=Sun
    const blanks = startWeekday - 1;
    const cells: Array<{ iso: string | null; dayNum?: number }> = [];
    for (let i = 0; i < blanks; i++) cells.push({ iso: null });
    for (let d = 1; d <= totalDays; d++) {
      cells.push({ iso: `${monthKey}-${String(d).padStart(2, "0")}`, dayNum: d });
    }
    return cells;
  }, [monthKey]);

  const getEventsForDay = (iso: string) => {
    const wd = getWeekdayNumber(iso);
    const mmdd = iso.slice(5);
    const classes = activeCourses.flatMap((c) =>
      c.schedule
        .filter((s) => s.day === wd)
        .map((s) => ({ courseId: c.id, code: c.code, name: c.name, start: s.start, end: s.end, color: c.color }))
    );
    const exams = state.exams.filter((e) => e.date === iso);
    const tasks = state.tasks.filter((t) => t.dueDate === iso);
    const birthdays = state.birthdays.filter((b) => b.date.slice(5) === mmdd);
    return { classes, exams, tasks, birthdays };
  };

  const selectedEvents = useMemo(
    () => getEventsForDay(selectedDayISO),
    [selectedDayISO, activeCourses, state.exams, state.tasks, state.birthdays]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Calendario Mensual</h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Clases, exámenes, tareas y cumpleaños (🎂) en una sola vista.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-[11px] bg-[var(--surface)] border border-[var(--border-strong)] shadow-xs self-start">
          <button
            type="button"
            onClick={() => setMonthKey(shiftMonthKey(monthKey, -1))}
            className="w-7 h-7 rounded-[7px] flex items-center justify-center hover:bg-[var(--surface-alt)] cursor-pointer transition-colors"
            aria-label="Mes anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2.5 text-xs font-semibold min-w-[122px] text-center">
            {formatMonthLabel(monthKey)}
          </span>
          <button
            type="button"
            onClick={() => setMonthKey(shiftMonthKey(monthKey, 1))}
            className="w-7 h-7 rounded-[7px] flex items-center justify-center hover:bg-[var(--surface-alt)] cursor-pointer transition-colors"
            aria-label="Mes siguiente"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="nv-card p-5 lg:col-span-8 space-y-3">
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-[var(--text-muted)]">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <div key={d} className="py-1">
                {DAY_SHORT[d]}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {gridCells.map((cell, idx) => {
              if (!cell.iso) return <div key={idx} className="h-20 sm:h-24" />;
              const ev = getEventsForDay(cell.iso);
              const isToday = cell.iso === today;
              const isSelected = cell.iso === selectedDayISO;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDayISO(cell.iso!)}
                  className={`h-20 sm:h-24 p-2 rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                    isSelected
                      ? "bg-[var(--accent-soft)] border-[var(--accent)]"
                      : isToday
                      ? "bg-[var(--surface-alt)] border-[var(--border-strong)]"
                      : "bg-[var(--surface)] border-[var(--border)] hover:bg-[var(--surface-alt)]"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-bold font-mono-num ${
                        isToday ? "text-[var(--accent-text)]" : ""
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {ev.birthdays.length > 0 && <span className="text-xs">🎂</span>}
                  </div>

                  <div className="space-y-0.5 w-full overflow-hidden text-[10px] leading-tight">
                    {ev.exams.length > 0 && (
                      <p className="truncate font-semibold text-[var(--danger)]">
                        {ev.exams.length} ex.
                      </p>
                    )}
                    {ev.tasks.length > 0 && (
                      <p className="truncate font-medium text-[var(--warning)]">
                        {ev.tasks.length} tar.
                      </p>
                    )}
                    {ev.classes.length > 0 && (
                      <p className="truncate text-[var(--text-muted)]">
                        {ev.classes.length} cl.
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Panel */}
        <div className="nv-card p-6 lg:col-span-4 space-y-4">
          <div>
            <p className="text-xs text-[var(--text-muted)]">Detalle del día</p>
            <h2 className="text-lg font-bold">{formatShortDate(selectedDayISO)}</h2>
          </div>

          {selectedEvents.birthdays.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--accent-text)]">🎂 Cumpleaños</p>
              {selectedEvents.birthdays.map((b) => (
                <div key={b.id} className="nv-subpanel px-3.5 py-2 text-xs font-semibold">
                  {b.avatar} {b.name}
                </div>
              ))}
            </div>
          )}

          {selectedEvents.exams.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--danger)]">Exámenes</p>
              {selectedEvents.exams.map((ex) => (
                <div key={ex.id} className="nv-subpanel px-3.5 py-2.5 text-xs">
                  <p className="font-semibold">{ex.title}</p>
                  <p className="text-[var(--text-muted)]">
                    {ex.courseName} {ex.time ? `· ${ex.time}` : ""}
                  </p>
                </div>
              ))}
            </div>
          )}

          {selectedEvents.tasks.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--warning)]">Tareas</p>
              {selectedEvents.tasks.map((t) => (
                <div key={t.id} className="nv-subpanel px-3.5 py-2 text-xs">
                  <p className={t.done ? "line-through text-[var(--text-soft)]" : "font-medium"}>
                    {t.title}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[var(--text-muted)]">
              Clases ({selectedEvents.classes.length})
            </p>
            {selectedEvents.classes.length === 0 ? (
              <p className="text-xs text-[var(--text-soft)]">Sin clases programadas.</p>
            ) : (
              selectedEvents.classes.map((cls, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onOpenCourse(cls.courseId)}
                  className="nv-subpanel w-full text-left px-3.5 py-2.5 text-xs hover:border-[var(--accent)] transition-colors cursor-pointer"
                >
                  <p className="font-semibold">
                    {cls.code} · {cls.name}
                  </p>
                  <p className="text-[var(--text-muted)] font-mono-num">
                    {cls.start} – {cls.end}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
