import React, { useMemo, useState } from "react";
import { Plus, Trash2, Pencil, Download, CalendarClock, Sparkles, Timer } from "lucide-react";
import type { Course, ExamItem } from "../types";
import {
  addDaysISO,
  buildICSFile,
  diffDaysISO,
  downloadTextFile,
  formatShortDate,
  todayISO,
  uid,
} from "../utils/helpers";

interface ExamsViewProps {
  exams: ExamItem[];
  courses: Course[];
  onUpdateExams: (next: ExamItem[]) => void;
  onStartPomodoro: (label: string, courseId?: string) => void;
}

export const ExamsView: React.FC<ExamsViewProps> = ({
  exams,
  courses,
  onUpdateExams,
  onStartPomodoro,
}) => {
  const today = todayISO();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(addDaysISO(today, 7));
  const [time, setTime] = useState("09:00");
  const [blockName, setBlockName] = useState("Antes del Final");
  const [room, setRoom] = useState("");
  const [notes, setNotes] = useState("");
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);

  const selectedCourse = courses.find((c) => c.id === courseId);
  const availableBlocks = useMemo(() => {
    if (!selectedCourse) return ["Antes de PC1", "Antes del Parcial", "Antes de PC2", "Antes del Final"];
    const set = new Set(selectedCourse.topics.map((t) => t.block));
    return set.size > 0
      ? Array.from(set)
      : ["Antes de PC1", "Antes del Parcial", "Antes de PC2", "Antes del Final"];
  }, [selectedCourse]);

  const sortedExams = useMemo(() => {
    return [...exams]
      .map((ex) => ({ ...ex, daysLeft: diffDaysISO(today, ex.date) }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [exams, today]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;
    const c = courses.find((x) => x.id === courseId);
    const payload: ExamItem = {
      id: editingId || uid("ex"),
      courseId: c?.id,
      courseName: c?.name || "General",
      title: title.trim(),
      date,
      time: time || undefined,
      blockName: blockName || undefined,
      room: room.trim() || undefined,
      notes: notes.trim() || undefined,
    };

    if (editingId) {
      onUpdateExams(exams.map((ex) => (ex.id === editingId ? payload : ex)));
      setEditingId(null);
    } else {
      onUpdateExams([...exams, payload]);
    }
    setTitle("");
    setRoom("");
    setNotes("");
  };

  const handleExportICS = (list: ExamItem[], filename: string) => {
    const ics = buildICSFile(
      list.map((ex) => ({
        uid: ex.id,
        summary: `📝 ${ex.title} (${ex.courseName})`,
        description: [ex.room ? `Aula: ${ex.room}` : "", ex.notes || ""].filter(Boolean).join(" · "),
        dateISO: ex.date,
        timeHHMM: ex.time,
        allDay: !ex.time,
      }))
    );
    downloadTextFile(filename, ics, "text/calendar;charset=utf-8");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Exámenes</h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Plan de repaso automático por bloque de temas y exportación .ics con alarma 1 día antes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleExportICS(exams, "examenes-nauvia.ics")}
          disabled={exams.length === 0}
          className="nv-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-50 self-start"
        >
          <Download className="w-3.5 h-3.5" />
          Exportar agenda (.ics)
        </button>
      </div>

      {/* Add / Edit Exam Form */}
      <form onSubmit={handleSubmit} className="nv-card p-6 space-y-3">
        <h2 className="text-base font-bold">
          {editingId ? "Editar examen" : "Programar examen"}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="nv-input sm:col-span-4 text-xs"
          >
            <option value="">Sin curso vinculado</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.name}
              </option>
            ))}
          </select>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título (ej. Examen Parcial, PC2)"
            className="nv-input sm:col-span-4 text-xs"
          />
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="nv-input sm:col-span-2 text-xs tabular-nums"
          />
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="nv-input sm:col-span-2 text-xs font-mono-num"
          />
          <select
            value={blockName}
            onChange={(e) => setBlockName(e.target.value)}
            className="nv-input sm:col-span-3 text-xs"
          >
            {availableBlocks.map((b) => (
              <option key={b} value={b}>
                Bloque: {b}
              </option>
            ))}
          </select>
          <input
            value={room}
            onChange={(e) => setRoom(e.target.value)}
            placeholder="Aula / Pabellón"
            className="nv-input sm:col-span-3 text-xs"
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notas (calculadora, temario, etc.)"
            className="nv-input sm:col-span-4 text-xs"
          />
          <div className="sm:col-span-2 flex gap-2 justify-end">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setTitle("");
                }}
                className="nv-btn-secondary px-3 py-2 text-xs"
              >
                ×
              </button>
            )}
            <button type="submit" className="nv-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1 whitespace-nowrap">
              <Plus className="w-3.5 h-3.5" />
              {editingId ? "Guardar" : "Agregar"}
            </button>
          </div>
        </div>
      </form>

      {/* Exams list + automatic study plan */}
      {sortedExams.length === 0 ? (
        <div className="nv-card p-10 text-center space-y-2">
          <CalendarClock className="w-8 h-8 mx-auto text-[var(--text-soft)]" />
          <p className="text-sm font-semibold">No hay exámenes agendados</p>
        </div>
      ) : (
        <div className="space-y-4">
          {sortedExams.map((ex) => {
            const course = courses.find((c) => c.id === ex.courseId);
            const pendingTopics = course
              ? course.topics.filter(
                  (t) => !t.done && (!ex.blockName || t.block === ex.blockName)
                )
              : [];

            // Distribute pending topics across days from today until exam date - 1
            const studyDays = Math.max(1, ex.daysLeft);
            const planItems = pendingTopics.map((topic, idx) => {
              const offset = Math.min(
                Math.max(0, ex.daysLeft - 1),
                Math.floor((idx / Math.max(1, pendingTopics.length)) * studyDays)
              );
              return {
                topic,
                targetDate: addDaysISO(today, offset),
              };
            });

            const isExpanded = expandedPlanId === ex.id;

            return (
              <div key={ex.id} className="nv-card p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span className="font-semibold text-[var(--text)]">{ex.courseName}</span>
                      <span>·</span>
                      <span>{formatShortDate(ex.date)}</span>
                      {ex.time && (
                        <>
                          <span>·</span>
                          <span className="font-mono-num">{ex.time}</span>
                        </>
                      )}
                      {ex.room && (
                        <>
                          <span>·</span>
                          <span>{ex.room}</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-lg font-bold">{ex.title}</h3>
                    {ex.notes && <p className="text-xs text-[var(--text-muted)]">{ex.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold tabular-nums ${
                        ex.daysLeft < 0
                          ? "bg-[var(--surface-alt)] text-[var(--text-soft)]"
                          : ex.daysLeft <= 3
                          ? "bg-[var(--danger-bg)] text-[var(--danger)]"
                          : ex.daysLeft <= 7
                          ? "bg-[var(--warning-bg)] text-[var(--warning)]"
                          : "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                      }`}
                    >
                      {ex.daysLeft < 0
                        ? "Pasado"
                        : ex.daysLeft === 0
                        ? "Hoy"
                        : ex.daysLeft === 1
                        ? "Mañana"
                        : `En ${ex.daysLeft} días`}
                    </span>

                    <button
                      type="button"
                      onClick={() => setExpandedPlanId(isExpanded ? null : ex.id)}
                      className="nv-btn-secondary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                      Plan de repaso ({pendingTopics.length})
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleExportICS(
                          [ex],
                          `examen-${ex.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`
                        )
                      }
                      title="Exportar .ics con alarma 1 día antes"
                      className="nv-btn-secondary p-2"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(ex.id);
                        setCourseId(ex.courseId || "");
                        setTitle(ex.title);
                        setDate(ex.date);
                        setTime(ex.time || "09:00");
                        setBlockName(ex.blockName || "Antes del Final");
                        setRoom(ex.room || "");
                        setNotes(ex.notes || "");
                      }}
                      className="nv-btn-secondary p-2"
                      aria-label="Editar examen"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateExams(exams.filter((x) => x.id !== ex.id))}
                      className="nv-btn-secondary p-2 text-[var(--danger)]"
                      aria-label="Eliminar examen"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="nv-subpanel p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <p className="font-semibold">
                        Plan automático de repaso {ex.blockName ? `(${ex.blockName})` : ""}
                      </p>
                      <span className="text-[var(--text-muted)]">
                        Repartido hasta {formatShortDate(ex.date)}
                      </span>
                    </div>
                    {planItems.length === 0 ? (
                      <p className="text-xs text-[var(--success)] font-medium">
                        No quedan temas pendientes en este bloque. ¡Listo para rendir!
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {planItems.map(({ topic, targetDate }) => (
                          <div
                            key={topic.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-mono-num font-semibold text-[var(--accent-text)] mr-2">
                                {formatShortDate(targetDate)}
                              </span>
                              <span className="font-medium">
                                S{String(topic.week).padStart(2, "0")} · {topic.title}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onStartPomodoro(`${course?.code || "Repaso"}: ${topic.title}`, course?.id)
                              }
                              className="nv-btn-secondary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                            >
                              <Timer className="w-3 h-3" />
                              Estudiar
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
