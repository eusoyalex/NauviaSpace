import React, { useMemo, useState } from "react";
import {
  Plus,
  Flag,
  CheckCircle2,
  Circle,
  Star,
  CalendarDays,
  Trash2,
  Pencil,
  PauseCircle,
  PlayCircle,
  Timer,
  X,
  Check,
  Target,
  Sparkles,
  ListChecks,
} from "lucide-react";
import type {
  PersonalGoalCategory,
  PersonalGoalItem,
  PersonalGoalsState,
  PersonalGoalStatus,
} from "../types";
import { diffDaysISO, formatShortDate, todayISO, uid } from "../utils/helpers";
import { IconTile } from "./NavIcons";

interface GoalsViewProps {
  personalGoals: PersonalGoalsState;
  onUpdateGoals: (next: PersonalGoalsState) => void;
  onStartPomodoro?: (label: string) => void;
}

const CATEGORIES: PersonalGoalCategory[] = [
  "Proyecto",
  "Carrera",
  "Idiomas",
  "Personal",
  "Finanzas",
  "Viajes",
];

const GOAL_COLORS = [
  "#1d4ed8",
  "#16a34a",
  "#d97706",
  "#7c3aed",
  "#db2777",
  "#0891b2",
  "#dc2626",
];

function computeGoalProgress(goal: PersonalGoalItem): {
  done: number;
  total: number;
  pct: number;
} {
  const total = goal.steps.length;
  if (total === 0) {
    return { done: 0, total: 0, pct: goal.status === "completado" ? 100 : 0 };
  }
  const done = goal.steps.filter((s) => s.done).length;
  return { done, total, pct: Math.round((done / total) * 100) };
}

export const GoalsView: React.FC<GoalsViewProps> = ({
  personalGoals,
  onUpdateGoals,
  onStartPomodoro,
}) => {
  const today = todayISO();
  const items = personalGoals?.items ?? [];

  const [statusFilter, setStatusFilter] = useState<PersonalGoalStatus | "todas">("activo");
  const [categoryFilter, setCategoryFilter] = useState<PersonalGoalCategory | "todas">("todas");

  // Create / Edit Form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PersonalGoalCategory>("Proyecto");
  const [targetDate, setTargetDate] = useState("");
  const [motivation, setMotivation] = useState("");
  const [color, setColor] = useState(GOAL_COLORS[0]);
  const [initialStepsText, setInitialStepsText] = useState("");

  // Per-card quick step draft & delete confirmation
  const [stepDrafts, setStepDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCreateForm = () => {
    setEditingId(null);
    setTitle("");
    setCategory("Proyecto");
    setTargetDate("");
    setMotivation("");
    setColor(GOAL_COLORS[items.length % GOAL_COLORS.length]);
    setInitialStepsText("");
    setFormOpen(true);
  };

  const openEditForm = (goal: PersonalGoalItem) => {
    setEditingId(goal.id);
    setTitle(goal.title);
    setCategory(goal.category);
    setTargetDate(goal.targetDate || "");
    setMotivation(goal.motivation || "");
    setColor(goal.color || GOAL_COLORS[0]);
    setInitialStepsText("");
    setFormOpen(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (editingId) {
      const nextItems = items.map((item) =>
        item.id === editingId
          ? {
              ...item,
              title: title.trim(),
              category,
              targetDate: targetDate || undefined,
              motivation: motivation.trim() || undefined,
              color,
            }
          : item
      );
      onUpdateGoals({ items: nextItems });
    } else {
      const parsedSteps = initialStepsText
        .split("\n")
        .map((line) => line.replace(/^[-*•]\s*/, "").trim())
        .filter(Boolean)
        .map((stepTitle) => ({
          id: uid("pgs"),
          title: stepTitle,
          done: false,
        }));

      const created: PersonalGoalItem = {
        id: uid("pg"),
        title: title.trim(),
        category,
        color,
        motivation: motivation.trim() || undefined,
        targetDate: targetDate || undefined,
        status: "activo",
        pinned: items.filter((i) => i.status === "activo").length === 0,
        steps: parsedSteps,
        createdAt: today,
      };
      onUpdateGoals({ items: [created, ...items] });
      setStatusFilter("activo");
    }

    setFormOpen(false);
    setEditingId(null);
  };

  const updateGoal = (goalId: string, updater: (g: PersonalGoalItem) => PersonalGoalItem) => {
    onUpdateGoals({
      items: items.map((g) => (g.id === goalId ? updater(g) : g)),
    });
  };

  const handleDeleteGoal = (goalId: string) => {
    onUpdateGoals({
      items: items.filter((g) => g.id !== goalId),
    });
    setConfirmDeleteId(null);
  };

  const handleAddStep = (goalId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = (stepDrafts[goalId] || "").trim();
    if (!text) return;
    updateGoal(goalId, (g) => ({
      ...g,
      steps: [...g.steps, { id: uid("pgs"), title: text, done: false }],
    }));
    setStepDrafts((prev) => ({ ...prev, [goalId]: "" }));
  };

  const handleToggleStep = (goalId: string, stepId: string) => {
    updateGoal(goalId, (g) => ({
      ...g,
      steps: g.steps.map((s) => (s.id === stepId ? { ...s, done: !s.done } : s)),
    }));
  };

  const handleRemoveStep = (goalId: string, stepId: string) => {
    updateGoal(goalId, (g) => ({
      ...g,
      steps: g.steps.filter((s) => s.id !== stepId),
    }));
  };

  // Summary metrics
  const metrics = useMemo(() => {
    const active = items.filter((i) => i.status === "activo");
    const completed = items.filter((i) => i.status === "completado");
    const totalSteps = active.reduce((acc, g) => acc + g.steps.length, 0);
    const doneSteps = active.reduce(
      (acc, g) => acc + g.steps.filter((s) => s.done).length,
      0
    );
    const avgPct =
      active.length === 0
        ? 0
        : Math.round(
            active.reduce((acc, g) => acc + computeGoalProgress(g).pct, 0) / active.length
          );

    const upcomingMilestones = active
      .filter((g) => Boolean(g.targetDate))
      .map((g) => ({ goal: g, daysLeft: diffDaysISO(today, g.targetDate!) }))
      .sort((a, b) => a.daysLeft - b.daysLeft);

    return {
      activeCount: active.length,
      completedCount: completed.length,
      pinnedCount: active.filter((g) => g.pinned).length,
      totalSteps,
      doneSteps,
      avgPct,
      nearest: upcomingMilestones[0] ?? null,
    };
  }, [items, today]);

  const filteredGoals = useMemo(() => {
    return items
      .filter((g) => (statusFilter === "todas" ? true : g.status === statusFilter))
      .filter((g) => (categoryFilter === "todas" ? true : g.category === categoryFilter))
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        if (a.status !== b.status) {
          const order: Record<PersonalGoalStatus, number> = { activo: 0, pausado: 1, completado: 2 };
          return order[a.status] - order[b.status];
        }
        return (a.targetDate || "9999").localeCompare(b.targetDate || "9999");
      });
  }, [items, statusFilter, categoryFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Vida diaria · Objetivos personales y proyectos fuera de la universidad
          </p>
          <h1 className="text-2xl sm:text-[32px] font-bold tracking-tight leading-tight">
            Metas y Proyectos
          </h1>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="nv-btn-primary h-9 px-3.5 text-xs inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Nueva meta
        </button>
      </div>

      {/* Create / Edit Goal Form */}
      {formOpen && (
        <form onSubmit={handleSaveGoal} className="nv-card p-5 space-y-4">
          <div className="nv-section-head pb-3">
            <h2 className="text-[15px] font-bold">
              {editingId ? "Editar meta o proyecto" : "Crear nueva meta o proyecto"}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="nv-btn-secondary w-8 h-8 flex items-center justify-center"
              aria-label="Cerrar formulario"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Meta o proyecto
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Sacar brevete A-I, Aprender inglés B2, Crear app propia..."
                className="nv-input w-full text-sm"
                required
                autoFocus
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Categoría
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PersonalGoalCategory)}
                className="nv-input w-full text-sm"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                ¿Por qué te importa? (opcional)
              </label>
              <input
                value={motivation}
                onChange={(e) => setMotivation(e.target.value)}
                placeholder="Ej. Para postular a prácticas este semestre o ganar independencia"
                className="nv-input w-full text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Fecha objetivo (opcional)
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="nv-input w-full text-sm font-mono-num"
              />
            </div>
          </div>

          {!editingId && (
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Pasos iniciales (opcional, uno por línea)
              </label>
              <textarea
                value={initialStepsText}
                onChange={(e) => setInitialStepsText(e.target.value)}
                rows={3}
                placeholder={"Ej.\nInvestigar requisitos y costos\nSeparar 30 min diarios\nCompletar primer hito"}
                className="nv-textarea w-full text-xs"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--text-muted)]">Color:</span>
              {GOAL_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  className={`w-6 h-6 rounded-full transition-transform cursor-pointer ${
                    color === swatch ? "scale-110 ring-2 ring-offset-2 ring-[var(--accent)]" : ""
                  }`}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Color ${swatch}`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="nv-btn-secondary px-4 py-2 text-xs"
              >
                Cancelar
              </button>
              <button type="submit" className="nv-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                {editingId ? "Guardar cambios" : "Crear meta"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nv-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Metas activas</span>
            <IconTile tone="accent" size="sm">
              <Flag className="w-4 h-4" />
            </IconTile>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono-num tracking-tight">
            {metrics.activeCount}
          </p>
          <p className="text-[11px] text-[var(--text-soft)]">
            {metrics.completedCount} completada{metrics.completedCount === 1 ? "" : "s"} ·{" "}
            {metrics.pinnedCount} fijada{metrics.pinnedCount === 1 ? "" : "s"}
          </p>
        </div>

        <div className="nv-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Avance promedio</span>
            <IconTile tone="success" size="sm">
              <Target className="w-4 h-4" />
            </IconTile>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono-num tracking-tight">
            {metrics.avgPct}%
          </p>
          <div className="h-1.5 w-full rounded-full bg-[var(--surface-alt)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--success)] transition-all duration-300"
              style={{ width: `${metrics.avgPct}%` }}
            />
          </div>
        </div>

        <div className="nv-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Pasos cumplidos</span>
            <IconTile tone="warning" size="sm">
              <ListChecks className="w-4 h-4" />
            </IconTile>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono-num tracking-tight">
            {metrics.doneSteps}
            <span className="text-sm font-normal text-[var(--text-soft)]">
              /{metrics.totalSteps}
            </span>
          </p>
          <p className="text-[11px] text-[var(--text-soft)]">En metas activas</p>
        </div>

        <div className="nv-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Próximo hito</span>
            <IconTile tone="neutral" size="sm">
              <CalendarDays className="w-4 h-4" />
            </IconTile>
          </div>
          {metrics.nearest ? (
            <>
              <p className="text-sm font-bold leading-snug truncate pt-0.5">
                {metrics.nearest.goal.title}
              </p>
              <p
                className="text-[11px] font-mono-num font-semibold"
                style={{
                  color:
                    metrics.nearest.daysLeft < 0
                      ? "var(--danger)"
                      : metrics.nearest.daysLeft <= 14
                      ? "var(--warning)"
                      : "var(--accent-text)",
                }}
              >
                {metrics.nearest.daysLeft < 0
                  ? `Hace ${Math.abs(metrics.nearest.daysLeft)} d`
                  : metrics.nearest.daysLeft === 0
                  ? "Hoy"
                  : `En ${metrics.nearest.daysLeft} días`} ·{" "}
                {formatShortDate(metrics.nearest.goal.targetDate!)}
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-[var(--text-muted)] pt-0.5">Sin fecha límite</p>
              <p className="text-[11px] text-[var(--text-soft)]">Avanza a tu propio ritmo</p>
            </>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="nv-segmented overflow-x-auto max-w-full">
          {(
            [
              { id: "activo", label: "Activas" },
              { id: "completado", label: "Completadas" },
              { id: "pausado", label: "Pausadas" },
              { id: "todas", label: "Todas" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs whitespace-nowrap nv-seg-btn ${
                statusFilter === tab.id ? "nv-seg-btn-active" : ""
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as PersonalGoalCategory | "todas")}
          className="nv-input text-xs py-1.5"
          aria-label="Filtrar por categoría"
        >
          <option value="todas">Todas las categorías</option>
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Goals Grid */}
      {filteredGoals.length === 0 ? (
        <div className="nv-card p-10 text-center space-y-3">
          <div className="mx-auto w-fit">
            <IconTile tone="accent" size="md">
              <Sparkles className="w-5 h-5" />
            </IconTile>
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold">
              {items.length === 0
                ? "Todavía no has creado metas o proyectos personales"
                : "No hay metas en esta vista"}
            </p>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              Divide objetivos grandes (idiomas, portafolio, brevete, proyectos propios) en pasos
              pequeños y fíjalos para verlos en tu Resumen de Hoy.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateForm}
            className="nv-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Crear primera meta
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredGoals.map((goal) => {
            const prog = computeGoalProgress(goal);
            const daysLeft = goal.targetDate ? diffDaysISO(today, goal.targetDate) : null;
            const allStepsDone = prog.total > 0 && prog.done === prog.total;

            return (
              <article key={goal.id} className="nv-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3.5">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border)]">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full mt-1 shrink-0"
                        style={{ backgroundColor: goal.color }}
                      />
                      <div className="min-w-0">
                        <h2 className="text-[15px] font-bold leading-snug">{goal.title}</h2>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>{goal.category}</span>
                          {goal.targetDate && daysLeft !== null && (
                            <>
                              <span>·</span>
                              <span
                                className="font-mono-num font-medium"
                                style={{
                                  color:
                                    goal.status === "completado"
                                      ? "var(--success)"
                                      : daysLeft < 0
                                      ? "var(--danger)"
                                      : daysLeft <= 14
                                      ? "var(--warning)"
                                      : "var(--text-muted)",
                                }}
                              >
                                {goal.status === "completado"
                                  ? "Lograda"
                                  : daysLeft < 0
                                  ? `Venció hace ${Math.abs(daysLeft)} d`
                                  : daysLeft === 0
                                  ? "Meta para hoy"
                                  : `Faltan ${daysLeft} días (${formatShortDate(goal.targetDate)})`}
                              </span>
                            </>
                          )}
                          {goal.status === "pausado" && (
                            <>
                              <span>·</span>
                              <span className="text-[var(--warning)] font-semibold">Pausada</span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Quick Card Actions */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateGoal(goal.id, (g) => ({ ...g, pinned: !g.pinned }))}
                        className={`w-7 h-7 rounded-[8px] flex items-center justify-center transition-colors cursor-pointer ${
                          goal.pinned
                            ? "text-[var(--warning)] bg-[var(--warning-bg)]"
                            : "text-[var(--text-soft)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)]"
                        }`}
                        title={
                          goal.pinned
                            ? "Fijada en Resumen de Hoy (clic para desfijar)"
                            : "Fijar en Resumen de Hoy"
                        }
                        aria-label="Fijar meta"
                      >
                        <Star className={`w-3.5 h-3.5 ${goal.pinned ? "fill-current" : ""}`} />
                      </button>

                      {onStartPomodoro && goal.status === "activo" && (
                        <button
                          type="button"
                          onClick={() => onStartPomodoro(`Proyecto: ${goal.title}`)}
                          className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[var(--text-soft)] hover:text-[var(--accent-text)] hover:bg-[var(--surface-alt)] transition-colors cursor-pointer"
                          title="Iniciar Pomodoro de 25 min para esta meta"
                          aria-label="Iniciar Pomodoro"
                        >
                          <Timer className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditForm(goal)}
                        className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[var(--text-soft)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)] transition-colors cursor-pointer"
                        title="Editar meta"
                        aria-label="Editar meta"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteId(confirmDeleteId === goal.id ? null : goal.id)
                        }
                        className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[var(--text-soft)] hover:text-[var(--danger)] hover:bg-[var(--danger-bg)] transition-colors cursor-pointer"
                        title="Eliminar meta"
                        aria-label="Eliminar meta"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Delete Confirmation */}
                  {confirmDeleteId === goal.id && (
                    <div className="nv-subpanel px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--danger)] font-medium">
                        ¿Eliminar esta meta y sus pasos?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="nv-btn-ghost px-2.5 py-1 text-[11px]"
                        >
                          No
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteGoal(goal.id)}
                          className="px-2.5 py-1 rounded-[8px] text-[11px] font-semibold bg-[var(--danger)] text-white cursor-pointer"
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Motivation line */}
                  {goal.motivation && (
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      {goal.motivation}
                    </p>
                  )}

                  {/* Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--text-muted)] font-medium">Progreso</span>
                      <span className="font-mono-num font-bold text-[var(--text)]">
                        {prog.pct}%
                        {prog.total > 0 && (
                          <span className="font-normal text-[var(--text-soft)] ml-1.5">
                            ({prog.done}/{prog.total} pasos)
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--surface-alt)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${prog.pct}%`,
                          backgroundColor:
                            goal.status === "completado" || allStepsDone
                              ? "var(--success)"
                              : goal.color,
                        }}
                      />
                    </div>
                  </div>

                  {/* Interactive Steps Checklist */}
                  <div className="space-y-1.5 pt-1">
                    {goal.steps.length === 0 ? (
                      <p className="text-[11px] text-[var(--text-soft)] py-1">
                        Sin pasos todavía. Agrega abajo el primer paso concreto para avanzar.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--border)]">
                        {goal.steps.map((step) => (
                          <div
                            key={step.id}
                            className="py-2 first:pt-0.5 flex items-center justify-between gap-2 group"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleStep(goal.id, step.id)}
                              className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                            >
                              {step.done ? (
                                <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
                              ) : (
                                <Circle className="w-4 h-4 text-[var(--text-soft)] shrink-0" />
                              )}
                              <span
                                className={`text-xs leading-snug ${
                                  step.done
                                    ? "line-through text-[var(--text-soft)]"
                                    : "text-[var(--text)] font-medium"
                                }`}
                              >
                                {step.title}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveStep(goal.id, step.id)}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-[6px] text-[var(--text-soft)] hover:text-[var(--danger)] transition-opacity cursor-pointer"
                              aria-label="Quitar paso"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Quick Add Step Input */}
                    {goal.status !== "completado" && (
                      <form
                        onSubmit={(e) => handleAddStep(goal.id, e)}
                        className="flex items-center gap-1.5 pt-1.5"
                      >
                        <input
                          value={stepDrafts[goal.id] || ""}
                          onChange={(e) =>
                            setStepDrafts((prev) => ({ ...prev, [goal.id]: e.target.value }))
                          }
                          placeholder="Agregar siguiente paso..."
                          className="nv-input flex-1 text-xs py-1.5"
                        />
                        <button
                          type="submit"
                          className="nv-btn-secondary px-2.5 py-1.5 text-xs inline-flex items-center gap-1 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Paso
                        </button>
                      </form>
                    )}
                  </div>
                </div>

                {/* Card Footer: Status Controls */}
                <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                  {goal.status === "activo" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => updateGoal(goal.id, (g) => ({ ...g, status: "pausado" }))}
                        className="nv-btn-ghost px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                      >
                        <PauseCircle className="w-3.5 h-3.5" />
                        Pausar
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          updateGoal(goal.id, (g) => ({ ...g, status: "completado", pinned: false }))
                        }
                        className={`px-3 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1.5 ${
                          allStepsDone ? "nv-btn-primary" : "nv-btn-secondary"
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Marcar completada
                      </button>
                    </>
                  ) : goal.status === "pausado" ? (
                    <>
                      <span className="text-[11px] text-[var(--text-soft)]">En pausa</span>
                      <button
                        type="button"
                        onClick={() => updateGoal(goal.id, (g) => ({ ...g, status: "activo" }))}
                        className="nv-btn-secondary px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5"
                      >
                        <PlayCircle className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                        Retomar meta
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="text-[11px] font-semibold text-[var(--success)] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Meta cumplida
                      </span>
                      <button
                        type="button"
                        onClick={() => updateGoal(goal.id, (g) => ({ ...g, status: "activo" }))}
                        className="nv-btn-ghost px-2.5 py-1 text-[11px]"
                      >
                        Reabrir
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
