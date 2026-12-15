import React, { useMemo, useState } from "react";
import { Plus, Award, ChevronRight, BookOpen, TrendingUp, CheckCircle2, Layers } from "lucide-react";
import type { AppState, Course } from "../types";
import { calculateCourseStats, calculateCycleWeightedMetrics } from "../utils/academic";
import { IconTile, SectionDuotoneIcon } from "./NavIcons";

interface CoursesViewProps {
  state: AppState;
  onSelectCycle: (cycle: string) => void;
  onAddCycle: (cycleName: string) => void;
  onSelectCourse: (courseId: string) => void;
  onOpenNewCourse: () => void;
  onUpdateGoal: (goalAverage: number, goalLabel: string) => void;
}

export const CoursesView: React.FC<CoursesViewProps> = ({
  state,
  onSelectCycle,
  onAddCycle,
  onSelectCourse,
  onOpenNewCourse,
  onUpdateGoal,
}) => {
  const [addingCycle, setAddingCycle] = useState(false);
  const [newCycleName, setNewCycleName] = useState("");
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState(String(state.settings.cycleGoalAverage));
  const [goalLabel, setGoalLabel] = useState(state.settings.cycleGoalLabel);

  const visibleCourses = useMemo(() => {
    if (state.activeCycle === "Todos") return state.courses;
    return state.courses.filter((c) => c.cycle === state.activeCycle);
  }, [state.courses, state.activeCycle]);

  const metrics = useMemo(
    () =>
      calculateCycleWeightedMetrics(
        visibleCourses,
        state.courses,
        state.settings.cycleGoalAverage
      ),
    [visibleCourses, state.courses, state.settings.cycleGoalAverage]
  );

  const handleCreateCycle = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newCycleName.trim();
    if (!cleaned) return;
    onAddCycle(cleaned);
    setNewCycleName("");
    setAddingCycle(false);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.max(0, Math.min(20, Number(goalInput) || 15));
    onUpdateGoal(val, goalLabel);
    setEditingGoal(false);
  };

  return (
    <div className="space-y-6">
      {/* Header + Cycle Selector */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Escala vigesimal 0–20 · {visibleCourses.length} curso(s) · {metrics.totalCredits} créditos
          </p>
          <h1 className="text-2xl sm:text-[32px] font-bold tracking-tight leading-tight">
            Mis Cursos
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="nv-segmented overflow-x-auto max-w-full">
            {state.cycles.map((cycle) => (
              <button
                key={cycle}
                type="button"
                onClick={() => onSelectCycle(cycle)}
                className={`px-3 py-1.5 text-xs whitespace-nowrap nv-seg-btn ${
                  state.activeCycle === cycle ? "nv-seg-btn-active" : ""
                }`}
              >
                {cycle}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onSelectCycle("Todos")}
              className={`px-3 py-1.5 text-xs whitespace-nowrap nv-seg-btn ${
                state.activeCycle === "Todos" ? "nv-seg-btn-active" : ""
              }`}
            >
              Todos
            </button>
          </div>

          {addingCycle ? (
            <form onSubmit={handleCreateCycle} className="flex items-center gap-1.5">
              <input
                type="text"
                value={newCycleName}
                onChange={(e) => setNewCycleName(e.target.value)}
                placeholder="Ej. 2027-I"
                autoFocus
                className="nv-input w-28 py-1.5 text-xs"
              />
              <button type="submit" className="nv-btn-primary px-3 py-1.5 text-xs">
                Crear
              </button>
              <button
                type="button"
                onClick={() => setAddingCycle(false)}
                className="nv-btn-secondary px-2.5 py-1.5 text-xs"
              >
                ×
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingCycle(true)}
              className="nv-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Ciclo
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip: Proyectado, Cerrado, Histórico, Meta */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nv-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <IconTile tone="accent" size="sm">
              <TrendingUp className="w-4 h-4" />
            </IconTile>
            <span className="text-[11px] font-medium text-[var(--text-soft)]">En curso</span>
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">Ponderado proyectado</p>
            <p className="text-3xl font-bold font-mono-num tracking-tight mt-0.5">
              {metrics.projectedAvg !== null ? metrics.projectedAvg.toFixed(2) : "—"}
            </p>
            <p className="text-[11px] text-[var(--text-soft)] tabular-nums mt-1">
              {metrics.totalCredits} créditos en {state.activeCycle}
            </p>
          </div>
        </div>

        <div className="nv-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <IconTile tone="success" size="sm">
              <CheckCircle2 className="w-4 h-4" />
            </IconTile>
            <span className="text-[11px] font-medium text-[var(--text-soft)]">Oficial</span>
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">Ponderado cerrado</p>
            <p className="text-3xl font-bold font-mono-num tracking-tight mt-0.5">
              {metrics.closedAvg !== null ? metrics.closedAvg.toFixed(2) : "—"}
            </p>
            <p className="text-[11px] text-[var(--text-soft)] mt-1">Cursos 100% evaluados</p>
          </div>
        </div>

        <div className="nv-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <IconTile tone="neutral" size="sm">
              <Layers className="w-4 h-4" />
            </IconTile>
            <span className="text-[11px] font-medium text-[var(--text-soft)]">Carrera</span>
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">Acumulado histórico</p>
            <p className="text-3xl font-bold font-mono-num tracking-tight mt-0.5">
              {metrics.historicalAvg !== null ? metrics.historicalAvg.toFixed(2) : "—"}
            </p>
            <p className="text-[11px] text-[var(--text-soft)] tabular-nums mt-1">
              {state.courses.length} cursos totales
            </p>
          </div>
        </div>

        <div className="nv-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <IconTile tone="warning" size="sm">
              <Award className="w-4 h-4" />
            </IconTile>
            <button
              type="button"
              onClick={() => setEditingGoal((v) => !v)}
              className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              {editingGoal ? "Cerrar" : "Editar"}
            </button>
          </div>

          {editingGoal ? (
            <form onSubmit={handleSaveGoal} className="space-y-2">
              <div className="flex gap-2">
                <select
                  value={goalLabel}
                  onChange={(e) => setGoalLabel(e.target.value)}
                  className="nv-input text-xs py-1 flex-1"
                >
                  <option value="Tercio Superior">Tercio Superior</option>
                  <option value="Quinto Superior">Quinto Superior</option>
                  <option value="Beca">Beca</option>
                  <option value="Meta personal">Meta personal</option>
                </select>
                <input
                  type="number"
                  min={10.5}
                  max={20}
                  step={0.1}
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  className="nv-input w-20 text-xs py-1 text-center font-mono-num"
                />
              </div>
              <button type="submit" className="nv-btn-primary w-full py-1.5 text-xs">
                Guardar meta
              </button>
            </form>
          ) : (
            <div>
              <p className="text-xs font-medium text-[var(--text-muted)]">
                Meta · {state.settings.cycleGoalLabel}
              </p>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-2xl font-bold font-mono-num">
                  {state.settings.cycleGoalAverage.toFixed(2)}
                </span>
                {metrics.gapToGoal !== null && (
                  <span
                    className={`text-xs font-semibold font-mono-num ${
                      metrics.gapToGoal <= 0 ? "text-[var(--success)]" : "text-[var(--warning)]"
                    }`}
                  >
                    {metrics.gapToGoal <= 0
                      ? `+${Math.abs(metrics.gapToGoal).toFixed(2)}`
                      : `-${metrics.gapToGoal.toFixed(2)}`}
                  </span>
                )}
              </div>
              {metrics.highestImpact && (
                <p className="text-[11px] text-[var(--text-soft)] leading-snug mt-1">
                  Mayor impacto:{" "}
                  <strong className="text-[var(--text)]">{metrics.highestImpact.course.code}</strong> (
                  {metrics.highestImpact.credits} cr)
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Course Cards Grid */}
      {visibleCourses.length === 0 ? (
        <div className="nv-card p-12 text-center space-y-4">
          <div className="mx-auto w-fit">
            <IconTile tone="accent" size="md">
              <SectionDuotoneIcon section="courses" className="w-5 h-5" active />
            </IconTile>
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold">Sin cursos en {state.activeCycle}</h3>
            <p className="text-sm text-[var(--text-muted)] max-w-md mx-auto">
              Crea tu primer curso o sube tu sílabo en PDF para extraer la fórmula exacta, sub-notas y las 16 semanas al instante.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenNewCourse}
            className="nv-btn-primary px-6 py-2.5 text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo curso
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleCourses.map((course: Course) => {
            const st = calculateCourseStats(course);
            const avg = st.withSustiAverage ?? st.finalClosedAverage ?? st.projectedAverage;
            const completedTopics = course.topics.filter((t) => t.done).length;
            const riskColor =
              st.risk === "En camino"
                ? "text-[var(--success)]"
                : st.risk === "Atención"
                ? "text-[var(--warning)]"
                : "text-[var(--danger)]";
            const progressPct = Math.min(100, Math.max(0, st.gradedWeight));

            return (
              <button
                key={course.id}
                type="button"
                onClick={() => onSelectCourse(course.id)}
                className="nv-card nv-card-interactive p-6 text-left flex flex-col justify-between gap-5 group cursor-pointer"
              >
                <div className="space-y-3 w-full">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-[var(--text-muted)] min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: course.color }}
                      />
                      <span className="font-semibold text-[var(--text)]">{course.code}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{course.credits} cr</span>
                      <span aria-hidden="true">·</span>
                      <span>{course.cycle}</span>
                    </div>
                    <span className={`text-[11px] font-semibold shrink-0 ${riskColor}`}>
                      {st.risk}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-[18px] font-bold tracking-tight leading-snug group-hover:text-[var(--accent-text)] transition-colors line-clamp-2 font-display">
                      {course.name}
                    </h3>
                    {course.professor && (
                      <p className="text-xs text-[var(--text-soft)] mt-1 truncate">
                        {course.professor}
                      </p>
                    )}
                  </div>
                </div>

                <div className="w-full space-y-3.5 pt-4 border-t border-[var(--border)]">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-[var(--text-soft)]">
                        {st.isComplete ? "Nota final" : "Proyectado"}
                      </p>
                      <p className="text-[28px] leading-none font-bold font-mono-num tracking-tight mt-1">
                        {avg !== null ? avg.toFixed(2) : "—"}
                        <span className="text-xs font-normal text-[var(--text-soft)]"> / 20</span>
                      </p>
                    </div>

                    <div className="text-right text-xs text-[var(--text-muted)] space-y-1 tabular-nums">
                      <p>Asistencia {st.attendancePercent}%</p>
                      <p className="flex items-center justify-end gap-1 text-[var(--text-soft)]">
                        <BookOpen className="w-3 h-3" />
                        {completedTopics}/{course.topics.length} temas
                      </p>
                    </div>
                  </div>

                  {/* Sleek progress bar */}
                  <div className="space-y-1.5">
                    <div className="h-1.5 w-full rounded-full bg-[var(--surface-alt)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${progressPct}%`,
                          backgroundColor: course.color,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span className="tabular-nums">{st.gradedWeight.toFixed(0)}% evaluado</span>
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--accent-text)]">
                        Abrir
                        <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
