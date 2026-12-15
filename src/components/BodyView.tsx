import React, { useMemo, useState } from "react";
import {
  Flame,
  Check,
  Plus,
  Trash2,
  Scale,
  Dumbbell,
  RotateCcw,
  ChevronRight,
  ArrowLeft,
} from "lucide-react";
import type { BodyState, WorkoutRoutine } from "../types";
import { addDaysISO, DAY_SHORT, formatShortDate, getStartOfWeekISO, todayISO, uid } from "../utils/helpers";
import { IconTile, SectionDuotoneIcon } from "./NavIcons";

type BodyModuleId = "workouts" | "routines" | "weight";

interface BodyViewProps {
  body: BodyState;
  onUpdateBody: (next: BodyState) => void;
}

function getBmiClassification(bmi: number): { label: string; tone: "success" | "warning" | "danger" } {
  if (bmi < 18.5) return { label: "Bajo peso", tone: "warning" };
  if (bmi < 25) return { label: "Rango saludable", tone: "success" };
  if (bmi < 30) return { label: "Sobrepeso", tone: "warning" };
  return { label: "Obesidad", tone: "danger" };
}

export const BodyView: React.FC<BodyViewProps> = ({ body, onUpdateBody }) => {
  const today = todayISO();
  const weekStart = getStartOfWeekISO(today);

  const [activeModule, setActiveModule] = useState<BodyModuleId | null>(null);

  // Quick workout registration
  const [workoutLabel, setWorkoutLabel] = useState("Tren superior / Fuerza");
  const [workoutMinutes, setWorkoutMinutes] = useState("50");

  // Weight log inputs
  const [weightInput, setWeightInput] = useState("");
  const [waistInput, setWaistInput] = useState("");
  const [weightNote, setWeightNote] = useState("");

  // Active routine tab + add exercise/routine
  const [activeRoutineId, setActiveRoutineId] = useState<string>(body.routines[0]?.id ?? "");
  const [newExName, setNewExName] = useState("");
  const [newExSets, setNewExSets] = useState("4 × 10");
  const [newExWeight, setNewExWeight] = useState("");
  const [addingRoutine, setAddingRoutine] = useState(false);
  const [newRoutineName, setNewRoutineName] = useState("");
  const [newRoutineFocus, setNewRoutineFocus] = useState("");

  const activeRoutine = useMemo(
    () => body.routines.find((r) => r.id === activeRoutineId) ?? body.routines[0] ?? null,
    [body.routines, activeRoutineId]
  );

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysISO(weekStart, i);
      return {
        iso,
        dayNum: i + 1,
        label: DAY_SHORT[i + 1],
        entry: body.workoutsByDate[iso],
      };
    });
  }, [weekStart, body.workoutsByDate]);

  const completedThisWeek = weekDays.filter((d) => d.entry?.done).length;
  const weeklyMinutes = weekDays.reduce((acc, d) => acc + (d.entry?.done ? d.entry.minutes || 0 : 0), 0);
  const trainedToday = Boolean(body.workoutsByDate[today]?.done);

  const streak = useMemo(() => {
    let count = 0;
    let cursor = today;
    if (!body.workoutsByDate[cursor]?.done) {
      cursor = addDaysISO(today, -1);
    }
    while (body.workoutsByDate[cursor]?.done) {
      count++;
      cursor = addDaysISO(cursor, -1);
    }
    return count;
  }, [body.workoutsByDate, today]);

  // Weight metrics & BMI
  const sortedWeights = useMemo(
    () => [...body.weightLogs].sort((a, b) => a.date.localeCompare(b.date)),
    [body.weightLogs]
  );
  const latestWeight = sortedWeights[sortedWeights.length - 1] ?? null;
  const prevWeight = sortedWeights.length >= 2 ? sortedWeights[sortedWeights.length - 2] : null;
  const weightDelta =
    latestWeight && prevWeight
      ? Math.round((latestWeight.weightKg - prevWeight.weightKg) * 10) / 10
      : null;

  const bmi = useMemo(() => {
    if (!latestWeight || !body.heightCm || body.heightCm < 100) return null;
    const m = body.heightCm / 100;
    return Math.round((latestWeight.weightKg / (m * m)) * 10) / 10;
  }, [latestWeight, body.heightCm]);

  const bmiInfo = bmi !== null ? getBmiClassification(bmi) : null;

  const toggleWorkoutDay = (iso: string, overrideLabel?: string, overrideMins?: number) => {
    const current = body.workoutsByDate[iso];
    if (current?.done && !overrideLabel) {
      const nextMap = { ...body.workoutsByDate };
      delete nextMap[iso];
      onUpdateBody({ ...body, workoutsByDate: nextMap });
    } else {
      onUpdateBody({
        ...body,
        workoutsByDate: {
          ...body.workoutsByDate,
          [iso]: {
            done: true,
            label: (overrideLabel ?? workoutLabel).trim() || "Entrenamiento",
            minutes: Math.max(5, overrideMins ?? (Number(workoutMinutes) || 45)),
          },
        },
      });
    }
  };

  const handleAddWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const kg = Number(weightInput);
    if (!Number.isFinite(kg) || kg < 25 || kg > 250) return;
    const waist = waistInput.trim() ? Number(waistInput) : undefined;
    const nextLogs = [
      ...body.weightLogs.filter((l) => l.date !== today),
      {
        id: uid("wl"),
        date: today,
        weightKg: Math.round(kg * 10) / 10,
        waistCm: waist && Number.isFinite(waist) ? Math.round(waist * 10) / 10 : undefined,
        note: weightNote.trim() || undefined,
      },
    ];
    onUpdateBody({ ...body, weightLogs: nextLogs });
    setWeightInput("");
    setWaistInput("");
    setWeightNote("");
  };

  const updateRoutine = (routineId: string, updater: (r: WorkoutRoutine) => WorkoutRoutine) => {
    onUpdateBody({
      ...body,
      routines: body.routines.map((r) => (r.id === routineId ? updater(r) : r)),
    });
  };

  const handleAddExercise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoutine || !newExName.trim()) return;
    const w = newExWeight.trim() ? Number(newExWeight) : undefined;
    updateRoutine(activeRoutine.id, (r) => ({
      ...r,
      exercises: [
        ...r.exercises,
        {
          id: uid("ex"),
          name: newExName.trim(),
          sets: newExSets.trim() || "3 × 12",
          weightKg: w && Number.isFinite(w) ? w : undefined,
          done: false,
        },
      ],
    }));
    setNewExName("");
    setNewExWeight("");
  };

  const handleAddRoutine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoutineName.trim()) return;
    const created: WorkoutRoutine = {
      id: uid("rt"),
      name: newRoutineName.trim(),
      focus: newRoutineFocus.trim() || "Entrenamiento personalizado",
      exercises: [],
    };
    onUpdateBody({ ...body, routines: [...body.routines, created] });
    setActiveRoutineId(created.id);
    setNewRoutineName("");
    setNewRoutineFocus("");
    setAddingRoutine(false);
  };

  // SVG weight chart coordinates
  const chartPoints = useMemo(() => {
    const recent = sortedWeights.slice(-8);
    if (recent.length < 2) return null;
    const minW = Math.min(...recent.map((r) => r.weightKg), body.targetWeightKg || 999) - 1;
    const maxW = Math.max(...recent.map((r) => r.weightKg), body.targetWeightKg || 0) + 1;
    const span = Math.max(2, maxW - minW);
    const width = 420;
    const height = 115;
    const padX = 20;
    const padY = 16;

    const pts = recent.map((item, idx) => {
      const x = padX + (idx / (recent.length - 1)) * (width - padX * 2);
      const y = height - padY - ((item.weightKg - minW) / span) * (height - padY * 2);
      return { x, y, ...item };
    });

    const targetY =
      body.targetWeightKg > 0
        ? height - padY - ((body.targetWeightKg - minW) / span) * (height - padY * 2)
        : null;

    const polyline = pts.map((p) => `${p.x},${p.y}`).join(" ");
    const area = `${pts[0].x},${height - padY} ${polyline} ${pts[pts.length - 1].x},${height - padY}`;
    return { pts, polyline, area, targetY, width, height };
  }, [sortedWeights, body.targetWeightKg]);

  const weeklyGoalPct = Math.min(
    100,
    Math.round((completedThisWeek / Math.max(1, body.weeklyWorkoutGoal || 4)) * 100)
  );

  const totalExercises = body.routines.reduce((acc, r) => acc + r.exercises.length, 0);
  const doneExercises = body.routines.reduce(
    (acc, r) => acc + r.exercises.filter((e) => e.done).length,
    0
  );
  const routinePct = totalExercises > 0 ? Math.round((doneExercises / totalExercises) * 100) : 0;

  const weightGap =
    latestWeight && body.targetWeightKg
      ? Math.round((latestWeight.weightKg - body.targetWeightKg) * 10) / 10
      : null;

  const modulesMeta: Array<{
    id: BodyModuleId;
    title: string;
    subtitle: string;
    tone: "warning" | "accent" | "success";
    icon: React.ReactNode;
    headline: string;
    detail: string;
    progressPct: number;
    quickAction?: { label: string; active?: boolean; onClick: () => void };
  }> = [
    {
      id: "workouts",
      title: "Entrenamientos",
      subtitle: "Calendario semanal, minutos y racha",
      tone: "warning",
      icon: <Flame className="w-5 h-5" />,
      headline: `${streak} ${streak === 1 ? "día" : "días"}`,
      detail: `${completedThisWeek}/${body.weeklyWorkoutGoal || 4} días esta sem. · ${weeklyMinutes} min`,
      progressPct: weeklyGoalPct,
      quickAction: {
        label: trainedToday ? "✓ Hoy listo" : "+ Marcar hoy",
        active: trainedToday,
        onClick: () => toggleWorkoutDay(today),
      },
    },
    {
      id: "routines",
      title: "Rutinas y cargas",
      subtitle: "Ejercicios, series y control de kg",
      tone: "accent",
      icon: <Dumbbell className="w-5 h-5" />,
      headline: `${body.routines.length} ${body.routines.length === 1 ? "rutina" : "rutinas"}`,
      detail: `${totalExercises} ejercicios · ${body.routines.slice(0, 2).map((r) => r.name).join(", ") || "Personaliza"}`,
      progressPct: routinePct,
    },
    {
      id: "weight",
      title: "Peso y medidas",
      subtitle: "Evolución corporal, cintura e IMC",
      tone: "success",
      icon: <Scale className="w-5 h-5" />,
      headline: latestWeight ? `${latestWeight.weightKg.toFixed(1)} kg` : "— kg",
      detail:
        bmi !== null && bmiInfo
          ? `IMC ${bmi.toFixed(1)} (${bmiInfo.label}) · Meta ${body.targetWeightKg} kg`
          : `Objetivo: ${body.targetWeightKg} kg`,
      progressPct:
        latestWeight && body.targetWeightKg
          ? Math.max(15, Math.min(100, Math.round(100 - Math.abs(weightGap ?? 0) * 10)))
          : 0,
    },
  ];

  // HUB VIEW: Clean 3-button launcher (matches Salud)
  if (activeModule === null) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Elige un apartado para registrar tus entrenos, rutinas o medidas
            </p>
            <h1 className="text-2xl sm:text-[32px] font-bold tracking-tight leading-tight">
              Cuerpo
            </h1>
          </div>
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <span>Meta semanal:</span>
            <select
              value={body.weeklyWorkoutGoal || 4}
              onChange={(e) => onUpdateBody({ ...body, weeklyWorkoutGoal: Number(e.target.value) || 4 })}
              className="nv-input py-1.5 text-xs font-mono-num"
            >
              {[2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n} días/sem
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {modulesMeta.map((mod) => (
            <div
              key={mod.id}
              role="button"
              tabIndex={0}
              onClick={() => setActiveModule(mod.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setActiveModule(mod.id);
                }
              }}
              className="nv-card nv-card-interactive p-6 flex flex-col justify-between gap-6 cursor-pointer group text-left"
            >
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <IconTile tone={mod.tone} size="md">
                    {mod.icon}
                  </IconTile>
                  <span className="w-8 h-8 rounded-full bg-[var(--surface-alt)] flex items-center justify-center text-[var(--text-soft)] group-hover:bg-[var(--accent)] group-hover:text-[var(--accent-fg)] transition-colors">
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>

                <div>
                  <h2 className="text-lg font-bold tracking-tight group-hover:text-[var(--accent-text)] transition-colors">
                    {mod.title}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">{mod.subtitle}</p>
                </div>

                <div>
                  <p className="text-3xl font-bold font-mono-num tracking-tight">{mod.headline}</p>
                  <p className="text-xs text-[var(--text-soft)] mt-1 tabular-nums truncate">{mod.detail}</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="w-full h-2 rounded-full bg-[var(--surface-alt)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${mod.progressPct}%`,
                      backgroundColor: mod.progressPct >= 100 ? "var(--success)" : "var(--accent)",
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-xs font-semibold text-[var(--accent-text)]">Entrar</span>
                  {mod.quickAction && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        mod.quickAction!.onClick();
                      }}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                        mod.quickAction.active
                          ? "bg-[var(--success-bg)] text-[var(--success)]"
                          : "nv-btn-secondary"
                      }`}
                    >
                      {mod.quickAction.label}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // FOCUSED MODULE VIEW
  return (
    <div className="space-y-6">
      {/* Top Bar: Back + Quick Module Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setActiveModule(null)}
          className="nv-btn-secondary px-4 py-2 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Volver a Cuerpo
        </button>

        <div className="nv-segmented overflow-x-auto">
          {modulesMeta.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveModule(m.id)}
              className={`px-3 py-1.5 text-xs whitespace-nowrap nv-seg-btn ${
                activeModule === m.id ? "nv-seg-btn-active" : ""
              }`}
            >
              {m.title}
            </button>
          ))}
        </div>
      </div>

      {/* MODULE 1: ENTRENAMIENTOS */}
      {activeModule === "workouts" && (
        <section className="nv-card p-6 sm:p-8 space-y-6 max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <IconTile tone="warning" size="md">
                <SectionDuotoneIcon section="body" className="w-5 h-5" active />
              </IconTile>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Entrenamientos</h1>
                <p className="text-xs text-[var(--text-muted)]">
                  Racha activa: <strong className="font-mono-num text-[var(--text)]">{streak} días</strong> ·{" "}
                  {weeklyMinutes} min esta semana ({(weeklyMinutes / 60).toFixed(1)} h)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <span>Meta semanal:</span>
              <select
                value={body.weeklyWorkoutGoal || 4}
                onChange={(e) => onUpdateBody({ ...body, weeklyWorkoutGoal: Number(e.target.value) || 4 })}
                className="nv-input py-1.5 text-xs font-mono-num"
              >
                {[2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n} días/sem
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-[var(--text-muted)] tabular-nums">
              <span>Progreso semanal</span>
              <span className="font-semibold text-[var(--text)]">
                {completedThisWeek}/{body.weeklyWorkoutGoal || 4} días ({weeklyGoalPct}%)
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[var(--surface-alt)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${weeklyGoalPct}%`,
                  backgroundColor: weeklyGoalPct >= 100 ? "var(--success)" : "var(--accent)",
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              value={workoutLabel}
              onChange={(e) => setWorkoutLabel(e.target.value)}
              placeholder="Tipo de sesión (ej. Fuerza, Trote 5K, Natación)"
              className="nv-input sm:col-span-8 text-xs"
            />
            <input
              type="number"
              min={5}
              max={240}
              value={workoutMinutes}
              onChange={(e) => setWorkoutMinutes(e.target.value)}
              placeholder="Minutos"
              className="nv-input sm:col-span-4 text-xs font-mono-num"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5">
            {weekDays.map((d) => {
              const done = Boolean(d.entry?.done);
              const isToday = d.iso === today;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => toggleWorkoutDay(d.iso)}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                    done
                      ? "bg-[var(--accent)] text-[var(--accent-fg)] border-transparent shadow-xs"
                      : isToday
                      ? "bg-[var(--surface-alt)] border-[var(--accent)]"
                      : "bg-[var(--surface-alt)] border-[var(--border)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{d.label}</span>
                    {done && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                  </div>
                  <p className={`text-[11px] truncate ${done ? "opacity-90" : "text-[var(--text-muted)]"}`}>
                    {done ? d.entry?.label : isToday ? "Hoy" : "Descanso"}
                  </p>
                  {done && d.entry?.minutes && (
                    <p className="text-[11px] font-mono-num opacity-85">{d.entry.minutes} min</p>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* MODULE 2: RUTINAS Y CARGAS */}
      {activeModule === "routines" && (
        <section className="nv-card p-6 sm:p-8 space-y-5 max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <IconTile tone="accent" size="md">
                <Dumbbell className="w-5 h-5" />
              </IconTile>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Rutinas y cargas</h1>
                <p className="text-xs text-[var(--text-muted)]">
                  Marca tus ejercicios, actualiza pesos en kg y registra la sesión de hoy en 1 clic.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAddingRoutine((v) => !v)}
              className="nv-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nueva rutina
            </button>
          </div>

          {addingRoutine && (
            <form onSubmit={handleAddRoutine} className="nv-subpanel p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                value={newRoutineName}
                onChange={(e) => setNewRoutineName(e.target.value)}
                placeholder="Nombre (ej. Full Body)"
                required
                className="nv-input text-xs py-1.5"
              />
              <input
                value={newRoutineFocus}
                onChange={(e) => setNewRoutineFocus(e.target.value)}
                placeholder="Enfoque (ej. Fuerza)"
                className="nv-input text-xs py-1.5"
              />
              <div className="flex gap-1.5">
                <button type="submit" className="nv-btn-primary flex-1 py-1.5 text-xs cursor-pointer">
                  Crear
                </button>
                <button
                  type="button"
                  onClick={() => setAddingRoutine(false)}
                  className="nv-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                >
                  ×
                </button>
              </div>
            </form>
          )}

          {/* Routine Selector Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {body.routines.map((rt) => {
              const active = activeRoutine?.id === rt.id;
              return (
                <button
                  key={rt.id}
                  type="button"
                  onClick={() => setActiveRoutineId(rt.id)}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                      : "bg-[var(--surface-alt)] text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {rt.name}
                </button>
              );
            })}
          </div>

          {activeRoutine && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[var(--text-muted)]">{activeRoutine.focus}</span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateRoutine(activeRoutine.id, (r) => ({
                        ...r,
                        exercises: r.exercises.map((e) => ({ ...e, done: false })),
                      }))
                    }
                    className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reiniciar
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWorkoutDay(today, activeRoutine.name, Number(workoutMinutes) || 50)}
                    className="nv-btn-primary px-4 py-1.5 text-xs cursor-pointer"
                  >
                    Registrar hoy
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[var(--border)]">
                {activeRoutine.exercises.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] py-5">
                    Sin ejercicios aún. Agrega el primero abajo.
                  </p>
                ) : (
                  activeRoutine.exercises.map((ex) => (
                    <div key={ex.id} className="py-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          updateRoutine(activeRoutine.id, (r) => ({
                            ...r,
                            exercises: r.exercises.map((item) =>
                              item.id === ex.id ? { ...item, done: !item.done } : item
                            ),
                          }))
                        }
                        className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                            ex.done
                              ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]"
                              : "border-[var(--border-strong)]"
                          }`}
                        >
                          {ex.done && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`text-sm truncate ${
                              ex.done ? "line-through text-[var(--text-soft)]" : "font-medium"
                            }`}
                          >
                            {ex.name}
                          </p>
                          <p className="text-[11px] text-[var(--text-soft)] font-mono-num">
                            {ex.sets}
                            {ex.weightKg ? ` · ${ex.weightKg} kg` : ""}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          step={0.5}
                          min={0}
                          placeholder="kg"
                          value={ex.weightKg ?? ""}
                          onChange={(e) => {
                            const val = e.target.value === "" ? undefined : Number(e.target.value);
                            updateRoutine(activeRoutine.id, (r) => ({
                              ...r,
                              exercises: r.exercises.map((item) =>
                                item.id === ex.id ? { ...item, weightKg: val } : item
                              ),
                            }));
                          }}
                          className="nv-input w-20 py-1 px-2 text-center text-xs font-mono-num"
                          aria-label={`Peso en kg para ${ex.name}`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateRoutine(activeRoutine.id, (r) => ({
                              ...r,
                              exercises: r.exercises.filter((item) => item.id !== ex.id),
                            }))
                          }
                          className="text-[var(--text-soft)] hover:text-[var(--danger)] p-1 cursor-pointer"
                          aria-label={`Quitar ${ex.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleAddExercise} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2">
                <input
                  value={newExName}
                  onChange={(e) => setNewExName(e.target.value)}
                  placeholder="Nuevo ejercicio (ej. Dominadas)"
                  className="nv-input sm:col-span-5 text-xs py-2"
                />
                <input
                  value={newExSets}
                  onChange={(e) => setNewExSets(e.target.value)}
                  placeholder="4 × 10"
                  className="nv-input sm:col-span-3 text-xs py-2 font-mono-num"
                />
                <input
                  type="number"
                  step={0.5}
                  value={newExWeight}
                  onChange={(e) => setNewExWeight(e.target.value)}
                  placeholder="kg"
                  className="nv-input sm:col-span-2 text-xs py-2 font-mono-num"
                />
                <button type="submit" className="nv-btn-primary sm:col-span-2 py-2 text-xs cursor-pointer">
                  + Añadir
                </button>
              </form>
            </div>
          )}
        </section>
      )}

      {/* MODULE 3: PESO Y MEDIDAS */}
      {activeModule === "weight" && (
        <section className="nv-card p-6 sm:p-8 space-y-6 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <IconTile tone="success" size="md">
                <Scale className="w-5 h-5" />
              </IconTile>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Peso y medidas</h1>
                <p className="text-xs text-[var(--text-muted)]">
                  {latestWeight ? `Actual: ${latestWeight.weightKg.toFixed(1)} kg` : "Sin registros"}
                  {weightDelta !== null ? ` (${weightDelta > 0 ? `+${weightDelta}` : weightDelta} kg)` : ""}
                  {bmi !== null && bmiInfo ? ` · IMC ${bmi.toFixed(1)} (${bmiInfo.label})` : ""}
                </p>
              </div>
            </div>
          </div>

          {/* Height & Target Weight config */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--text-soft)] mb-1">Estatura (cm)</label>
              <input
                type="number"
                min={120}
                max={230}
                value={body.heightCm}
                onChange={(e) => onUpdateBody({ ...body, heightCm: Number(e.target.value) || 170 })}
                className="nv-input w-full text-xs font-mono-num py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-soft)] mb-1">Peso objetivo (kg)</label>
              <input
                type="number"
                step={0.5}
                min={35}
                max={200}
                value={body.targetWeightKg}
                onChange={(e) =>
                  onUpdateBody({ ...body, targetWeightKg: Number(e.target.value) || 70 })
                }
                className="nv-input w-full text-xs font-mono-num py-2"
              />
            </div>
          </div>

          {/* Minimal SVG Evolution Sparkline */}
          {chartPoints && (
            <div className="nv-subpanel p-4 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-soft)]">
                <span>Tendencia reciente</span>
                <span className="font-mono-num">Meta {body.targetWeightKg} kg</span>
              </div>
              <svg
                viewBox={`0 0 ${chartPoints.width} ${chartPoints.height}`}
                className="w-full h-32 overflow-visible"
                role="img"
                aria-label="Gráfico de evolución de peso"
              >
                {chartPoints.targetY !== null && (
                  <line
                    x1="12"
                    x2={chartPoints.width - 12}
                    y1={chartPoints.targetY}
                    y2={chartPoints.targetY}
                    stroke="var(--success)"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                    opacity="0.65"
                  />
                )}
                <polygon points={chartPoints.area} fill="var(--accent)" opacity="0.1" />
                <polyline
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={chartPoints.polyline}
                />
                {chartPoints.pts.map((p) => (
                  <g key={p.id}>
                    <circle cx={p.x} cy={p.y} r="4" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2.2" />
                    <text
                      x={p.x}
                      y={p.y - 9}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--text-muted)"
                      className="font-mono-num"
                    >
                      {p.weightKg}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          )}

          {/* Add new measurement */}
          <form onSubmit={handleAddWeight} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="number"
                step={0.1}
                min={30}
                max={250}
                required
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                placeholder="Peso hoy (kg)"
                className="nv-input text-xs font-mono-num py-2"
              />
              <input
                type="number"
                step={0.5}
                min={40}
                max={180}
                value={waistInput}
                onChange={(e) => setWaistInput(e.target.value)}
                placeholder="Cintura cm (opc.)"
                className="nv-input text-xs font-mono-num py-2"
              />
            </div>
            <div className="flex gap-2">
              <input
                value={weightNote}
                onChange={(e) => setWeightNote(e.target.value)}
                placeholder="Nota (ej. En ayunas)"
                className="nv-input flex-1 text-xs py-2"
              />
              <button type="submit" className="nv-btn-primary px-5 py-2 text-xs shrink-0 cursor-pointer">
                Registrar
              </button>
            </div>
          </form>

          {/* Recent weight history */}
          <div className="divide-y divide-[var(--border)] max-h-60 overflow-y-auto pt-1 border-t border-[var(--border)]">
            {[...sortedWeights].reverse().slice(0, 8).map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono-num font-semibold">{item.weightKg.toFixed(1)} kg</span>
                  {item.waistCm && (
                    <span className="text-[var(--text-muted)] font-mono-num"> · {item.waistCm} cm</span>
                  )}
                  <p className="text-[11px] text-[var(--text-soft)]">
                    {formatShortDate(item.date)}
                    {item.note ? ` · ${item.note}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBody({
                      ...body,
                      weightLogs: body.weightLogs.filter((w) => w.id !== item.id),
                    })
                  }
                  className="text-[var(--text-soft)] hover:text-[var(--danger)] p-1 cursor-pointer"
                  aria-label="Eliminar registro de peso"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
