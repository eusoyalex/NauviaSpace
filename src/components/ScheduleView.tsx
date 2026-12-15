import React, { useMemo, useState } from "react";
import { Plus, Trash2, AlertTriangle, ExternalLink, Pencil, Check, X } from "lucide-react";
import type { AppState, Course, CourseScheduleSlot } from "../types";
import { detectScheduleConflicts } from "../utils/academic";
import { DAY_NAMES, sanitizeExternalUrl, uid } from "../utils/helpers";

interface ScheduleViewProps {
  state: AppState;
  onUpdateCourse: (updated: Course) => void;
  onToggleSunday: () => void;
  onOpenCourse: (courseId: string) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  state,
  onUpdateCourse,
  onToggleSunday,
  onOpenCourse,
}) => {
  const activeCourses = useMemo(
    () =>
      state.activeCycle === "Todos"
        ? state.courses
        : state.courses.filter((c) => c.cycle === state.activeCycle),
    [state.courses, state.activeCycle]
  );

  const [courseId, setCourseId] = useState(activeCourses[0]?.id ?? "");
  const [day, setDay] = useState(1);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("10:00");
  const [room, setRoom] = useState("");
  const [link, setLink] = useState("");
  const [type, setType] = useState("Teoría");

  // Inline edit state
  const [editingSlotKey, setEditingSlotKey] = useState<string | null>(null);
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editRoom, setEditRoom] = useState("");
  const [editLink, setEditLink] = useState("");

  const conflicts = useMemo(() => detectScheduleConflicts(activeCourses), [activeCourses]);
  const conflictSlotIds = useMemo(() => {
    const set = new Set<string>();
    conflicts.forEach((c) => {
      set.add(c.slotA.slot.id);
      set.add(c.slotB.slot.id);
    });
    return set;
  }, [conflicts]);

  const visibleDays = state.settings.showSunday ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6];

  const handleAddSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const targetCourse = activeCourses.find((c) => c.id === courseId) || activeCourses[0];
    if (!targetCourse) return;
    const slot: CourseScheduleSlot = {
      id: uid("sch"),
      day,
      start,
      end,
      room: room.trim() || undefined,
      link: link.trim() || undefined,
      type: type.trim() || undefined,
    };
    onUpdateCourse({ ...targetCourse, schedule: [...targetCourse.schedule, slot] });
    setRoom("");
    setLink("");
  };

  const handleSaveInline = (course: Course, slotId: string) => {
    onUpdateCourse({
      ...course,
      schedule: course.schedule.map((s) =>
        s.id === slotId
          ? {
              ...s,
              start: editStart || s.start,
              end: editEnd || s.end,
              room: editRoom.trim() || undefined,
              link: editLink.trim() || undefined,
            }
          : s
      ),
    });
    setEditingSlotKey(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Horario Semanal</h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Vinculado a tus cursos ({state.activeCycle}) con detección automática de cruces.
          </p>
        </div>

        <label className="nv-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-2 cursor-pointer self-start">
          <input
            type="checkbox"
            checked={state.settings.showSunday}
            onChange={onToggleSunday}
            className="accent-[var(--accent)]"
          />
          Incluir Domingo
        </label>
      </div>

      {/* Conflict Alert */}
      {conflicts.length > 0 && (
        <div className="nv-card p-4 bg-[var(--danger-bg)] border border-[var(--danger)]/40 text-[var(--danger)] space-y-1.5">
          <p className="text-sm font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Se detectaron {conflicts.length} cruce(s) de horario
          </p>
          {conflicts.map((cf, idx) => (
            <p key={idx} className="text-xs font-mono-num">
              {DAY_NAMES[cf.day]}: {cf.slotA.courseName} ({cf.slotA.slot.start}–{cf.slotA.slot.end}) se cruza con{" "}
              {cf.slotB.courseName} ({cf.slotB.slot.start}–{cf.slotB.slot.end})
            </p>
          ))}
        </div>
      )}

      {/* Add Class Slot Form */}
      {activeCourses.length > 0 && (
        <form onSubmit={handleAddSlot} className="nv-card p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Curso</label>
            <select
              value={courseId || activeCourses[0]?.id}
              onChange={(e) => setCourseId(e.target.value)}
              className="nv-input w-full text-xs"
            >
              {activeCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Día</label>
            <select
              value={day}
              onChange={(e) => setDay(Number(e.target.value))}
              className="nv-input w-full text-xs"
            >
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <option key={d} value={d}>
                  {DAY_NAMES[d]}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Inicio</label>
            <input
              type="time"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="nv-input w-full text-xs font-mono-num"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Fin</label>
            <input
              type="time"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className="nv-input w-full text-xs font-mono-num"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Aula / Tipo</label>
            <input
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              placeholder="Ej. Pabellón B - 204"
              className="nv-input w-full text-xs"
            />
          </div>
          <div className="sm:col-span-5">
            <input
              type="url"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="Enlace de clase virtual (opcional)"
              className="nv-input w-full text-xs"
            />
          </div>
          <div className="sm:col-span-4">
            <input
              value={type}
              onChange={(e) => setType(e.target.value)}
              placeholder="Teoría / Práctica / Lab"
              className="nv-input w-full text-xs"
            />
          </div>
          <button
            type="submit"
            className="nv-btn-primary sm:col-span-3 py-2 text-xs inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Añadir bloque
          </button>
        </form>
      )}

      {/* Weekly Columns */}
      <div className={`grid grid-cols-1 md:grid-cols-2 ${state.settings.showSunday ? "xl:grid-cols-7" : "xl:grid-cols-6"} gap-4`}>
        {visibleDays.map((d) => {
          const daySlots = activeCourses
            .flatMap((c) => c.schedule.filter((s) => s.day === d).map((s) => ({ course: c, slot: s })))
            .sort((a, b) => a.slot.start.localeCompare(b.slot.start));

          return (
            <div key={d} className="nv-card p-4 space-y-3 flex flex-col">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
                <h3 className="text-sm font-bold">{DAY_NAMES[d]}</h3>
                <span className="text-xs text-[var(--text-soft)] tabular-nums">{daySlots.length}</span>
              </div>

              {daySlots.length === 0 ? (
                <p className="text-xs text-[var(--text-soft)] py-6 text-center">Libre</p>
              ) : (
                <div className="space-y-2.5">
                  {daySlots.map(({ course, slot }) => {
                    const hasConflict = conflictSlotIds.has(slot.id);
                    const isEditing = editingSlotKey === slot.id;
                    const safeUrl = sanitizeExternalUrl(slot.link || course.classroomUrl);

                    return (
                      <div
                        key={slot.id}
                        className={`nv-subpanel p-3 space-y-2 ${
                          hasConflict ? "border-[var(--danger)] bg-[var(--danger-bg)]" : ""
                        }`}
                      >
                        {isEditing ? (
                          <div className="space-y-2">
                            <div className="flex gap-1.5">
                              <input
                                type="time"
                                value={editStart}
                                onChange={(e) => setEditStart(e.target.value)}
                                className="nv-input w-1/2 py-1 px-2 text-[11px] font-mono-num"
                              />
                              <input
                                type="time"
                                value={editEnd}
                                onChange={(e) => setEditEnd(e.target.value)}
                                className="nv-input w-1/2 py-1 px-2 text-[11px] font-mono-num"
                              />
                            </div>
                            <input
                              value={editRoom}
                              onChange={(e) => setEditRoom(e.target.value)}
                              placeholder="Aula"
                              className="nv-input w-full py-1 px-2.5 text-xs"
                            />
                            <input
                              value={editLink}
                              onChange={(e) => setEditLink(e.target.value)}
                              placeholder="Enlace"
                              className="nv-input w-full py-1 px-2.5 text-xs"
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingSlotKey(null)}
                                className="nv-btn-secondary p-1.5"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveInline(course, slot.id)}
                                className="nv-btn-primary p-1.5"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenCourse(course.id)}
                                className="text-left min-w-0 cursor-pointer"
                              >
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: course.color }}
                                  />
                                  <span className="text-xs font-bold truncate">{course.code}</span>
                                </div>
                                <p className="text-xs font-medium mt-0.5 line-clamp-2 hover:text-[var(--accent-text)]">
                                  {course.name}
                                </p>
                              </button>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSlotKey(slot.id);
                                    setEditStart(slot.start);
                                    setEditEnd(slot.end);
                                    setEditRoom(slot.room || "");
                                    setEditLink(slot.link || "");
                                  }}
                                  className="p-1 text-[var(--text-soft)] hover:text-[var(--text)]"
                                  aria-label="Editar horario"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateCourse({
                                      ...course,
                                      schedule: course.schedule.filter((s) => s.id !== slot.id),
                                    })
                                  }
                                  className="p-1 text-[var(--text-soft)] hover:text-[var(--danger)]"
                                  aria-label="Eliminar horario"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            <p className="text-[11px] font-mono-num text-[var(--text-muted)]">
                              {slot.start} – {slot.end}
                            </p>
                            {(slot.room || slot.type) && (
                              <p className="text-[11px] text-[var(--text-soft)] truncate">
                                {[slot.type, slot.room].filter(Boolean).join(" · ")}
                              </p>
                            )}
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-text)] hover:underline"
                              >
                                <ExternalLink className="w-3 h-3" />
                                Enlace
                              </a>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
