import React, { useMemo, useState } from "react";
import {
  Droplets,
  Minus,
  Plus,
  Moon,
  Sparkles,
  Check,
  Trash2,
  ChevronRight,
  ArrowLeft,
} from "lucide-react";
import type { HealthState, SleepEntry } from "../types";
import { addDaysISO, DAY_SHORT, getStartOfWeekISO, todayISO, uid } from "../utils/helpers";
import { IconTile } from "./NavIcons";

type HealthModuleId = "water" | "sleep" | "habits";

const ENERGY_LEVELS = [
  { val: 1, label: "Agotado", tip: "Prioriza agua, comida ligera y una siesta corta de 20 min si puedes." },
  { val: 2, label: "Bajo", tip: "Haz bloques cortos de 25 min y evita sobrecargar la tarde." },
  { val: 3, label: "Estable", tip: "Buen ritmo constante; recuerda hacer pausas activas cada hora." },
  { val: 4, label: "Bien", tip: "Aprovecha esta energía para los cursos o ejercicios más exigentes." },
  { val: 5, label: "A tope", tip: "Nivel óptimo. Protege tu sueño esta noche para mantener la racha." },
] as const;

const SLEEP_QUALITIES: Array<{ id: SleepEntry["quality"]; label: string }> = [
  { id: "mala", label: "Mala" },
  { id: "regular", label: "Regular" },
  { id: "buena", label: "Buena" },
  { id: "excelente", label: "Excelente" },
];

interface HealthViewProps {
  health: HealthState;
  onUpdateHealth: (next: HealthState) => void;
}

export const HealthView: React.FC<HealthViewProps> = ({ health, onUpdateHealth }) => {
  const today = todayISO();
  const weekStart = getStartOfWeekISO(today);

  const [activeModule, setActiveModule] = useState<HealthModuleId | null>(null);
  const [newHabitName, setNewHabitName] = useState("");

  // Hydration metrics
  const waterGoal = health.waterGoalMl || 2500;
  const waterToday = health.waterByDate[today] ?? 0;
  const waterPct = Math.min(100, Math.round((waterToday / waterGoal) * 100));

  const last7Water = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysISO(weekStart, i);
      const ml = health.waterByDate[iso] ?? 0;
      return {
        iso,
        label: DAY_SHORT[i + 1],
        ml,
        pct: Math.min(100, Math.round((ml / waterGoal) * 100)),
      };
    });
  }, [weekStart, health.waterByDate, waterGoal]);

  const waterDaysMet = last7Water.filter((d) => d.ml >= waterGoal).length;

  // Sleep metrics
  const sleepGoal = health.sleepGoalHours ?? 8;
  const sleepMap = health.sleepByDate ?? {};
  const todaySleep = sleepMap[today] ?? { hours: 7.5, quality: "buena" as const };

  const last7Sleep = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysISO(weekStart, i);
      return {
        iso,
        label: DAY_SHORT[i + 1],
        entry: sleepMap[iso],
      };
    });
  }, [weekStart, sleepMap]);

  const avgSleep7 = useMemo(() => {
    const valid = last7Sleep.filter((d) => d.entry && d.entry.hours > 0);
    if (valid.length === 0) return null;
    const sum = valid.reduce((acc, d) => acc + (d.entry?.hours ?? 0), 0);
    return Math.round((sum / valid.length) * 10) / 10;
  }, [last7Sleep]);

  // Energy today
  const energyToday = health.energyByDate?.[today] ?? 4;
  const energyMeta = ENERGY_LEVELS.find((e) => e.val === energyToday) ?? ENERGY_LEVELS[3];

  // Daily Health Habits
  const habits = health.habits ?? [];
  const completedTodayIds = health.habitLogByDate?.[today] ?? [];
  const habitsPct = habits.length > 0 ? Math.round((completedTodayIds.length / habits.length) * 100) : 0;

  const adjustWater = (delta: number) => {
    const nextVal = Math.max(0, waterToday + delta);
    onUpdateHealth({
      ...health,
      waterByDate: { ...health.waterByDate, [today]: nextVal },
    });
  };

  const updateTodaySleep = (patch: Partial<SleepEntry>) => {
    onUpdateHealth({
      ...health,
      sleepByDate: {
        ...sleepMap,
        [today]: { ...todaySleep, ...patch },
      },
    });
  };

  const toggleHabitToday = (habitId: string) => {
    const exists = completedTodayIds.includes(habitId);
    const nextIds = exists
      ? completedTodayIds.filter((id) => id !== habitId)
      : [...completedTodayIds, habitId];
    onUpdateHealth({
      ...health,
      habitLogByDate: { ...(health.habitLogByDate ?? {}), [today]: nextIds },
    });
  };

  const handleAddHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitName.trim()) return;
    onUpdateHealth({
      ...health,
      habits: [...habits, { id: uid("hb"), name: newHabitName.trim() }],
    });
    setNewHabitName("");
  };

  const modulesMeta: Array<{
    id: HealthModuleId;
    title: string;
    subtitle: string;
    tone: "accent" | "neutral" | "success";
    icon: React.ReactNode;
    headline: string;
    detail: string;
    progressPct: number;
    quickAction?: { label: string; onClick: () => void };
  }> = [
    {
      id: "water",
      title: "Hidratación",
      subtitle: "Agua diaria y ritmo de 7 días",
      tone: "accent",
      icon: <Droplets className="w-5 h-5" />,
      headline: `${(waterToday / 1000).toFixed(2)} L`,
      detail: `${Math.floor(waterToday / 250)} vasos · Meta ${(waterGoal / 1000).toFixed(1)} L (${waterPct}%)`,
      progressPct: waterPct,
      quickAction: {
        label: "+250 ml",
        onClick: () => adjustWater(250),
      },
    },
    {
      id: "sleep",
      title: "Sueño y descanso",
      subtitle: "Horas dormidas, calidad y horarios",
      tone: "neutral",
      icon: <Moon className="w-5 h-5" />,
      headline: `${todaySleep.hours} h`,
      detail: `Calidad ${todaySleep.quality}${avgSleep7 !== null ? ` · Prom. ${avgSleep7} h` : ""}`,
      progressPct: Math.min(100, Math.round((todaySleep.hours / sleepGoal) * 100)),
    },
    {
      id: "habits",
      title: "Energía y hábitos",
      subtitle: "Nivel del día y rutina saludable",
      tone: "success",
      icon: <Sparkles className="w-5 h-5" />,
      headline: `${energyMeta.label}`,
      detail: `Energía ${energyToday}/5 · ${completedTodayIds.length}/${habits.length} hábitos hoy`,
      progressPct: habitsPct,
    },
  ];

  // HUB VIEW: Clean interactive launcher buttons
  if (activeModule === null) {
    return (
      <div className="space-y-6">
        <div className="space-y-1 pb-1">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Elige un apartado para registrar y ver tu progreso
          </p>
          <h1 className="text-2xl sm:text-[32px] font-bold tracking-tight leading-tight">
            Salud
          </h1>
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
                  <p className="text-xs text-[var(--text-soft)] mt-1 tabular-nums">{mod.detail}</p>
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
                  <span className="text-xs font-semibold text-[var(--accent-text)]">
                    Entrar
                  </span>
                  {mod.quickAction && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        mod.quickAction!.onClick();
                      }}
                      className="nv-btn-secondary px-3 py-1 text-[11px] font-semibold cursor-pointer"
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
      {/* Top Bar: Back to Health hub + Quick module switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setActiveModule(null)}
          className="nv-btn-secondary px-4 py-2 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Volver a Salud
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

      {/* MODULE 1: HIDRATACIÓN */}
      {activeModule === "water" && (
        <section className="nv-card p-6 sm:p-8 space-y-6 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <IconTile tone="accent" size="md">
                <Droplets className="w-5 h-5" />
              </IconTile>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Hidratación</h1>
                <p className="text-xs text-[var(--text-muted)]">
                  Registra tus vasos y cumple tu meta diaria
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <span>Meta diaria (ml):</span>
              <input
                type="number"
                min={500}
                max={6000}
                step={250}
                value={waterGoal}
                onChange={(e) =>
                  onUpdateHealth({
                    ...health,
                    waterGoalMl: Math.max(500, Number(e.target.value) || 2500),
                  })
                }
                className="nv-input w-24 py-1.5 text-center text-xs font-mono-num"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4 pt-2">
            <div>
              <p className="text-4xl font-bold font-mono-num tracking-tight">
                {waterToday}{" "}
                <span className="text-base font-normal text-[var(--text-muted)]">/ {waterGoal} ml</span>
              </p>
              <p className="text-xs text-[var(--text-soft)] mt-1 tabular-nums">
                {Math.floor(waterToday / 250)} vasos de 250 ml · {waterPct}% hoy · {waterDaysMet}/7 días con meta cumplida
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => adjustWater(-250)}
                className="nv-btn-secondary w-10 h-10 flex items-center justify-center cursor-pointer"
                aria-label="Restar 250 ml"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => adjustWater(250)}
                className="nv-btn-primary px-4 h-10 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                250 ml
              </button>
              <button
                type="button"
                onClick={() => adjustWater(500)}
                className="nv-btn-secondary px-3.5 h-10 text-xs font-semibold cursor-pointer"
              >
                +500 ml
              </button>
              <button
                type="button"
                onClick={() => adjustWater(750)}
                className="nv-btn-secondary px-3.5 h-10 text-xs font-semibold cursor-pointer"
                title="Botella de 750 ml"
              >
                +750 ml
              </button>
            </div>
          </div>

          <div className="w-full h-3 rounded-full bg-[var(--surface-alt)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${waterPct}%`,
                backgroundColor: waterPct >= 100 ? "var(--success)" : "var(--accent)",
              }}
            />
          </div>

          {/* 7-day hydration chart */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--border)]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Historial de la semana</span>
              <span className="font-mono-num text-[var(--text-soft)]">Meta: {(waterGoal / 1000).toFixed(1)} L</span>
            </div>
            <div className="grid grid-cols-7 gap-2.5">
              {last7Water.map((d) => {
                const isToday = d.iso === today;
                return (
                  <div key={d.iso} className="flex flex-col items-center gap-1.5">
                    <div className="w-full h-24 rounded-2xl bg-[var(--surface-alt)] flex items-end overflow-hidden p-1.5">
                      <div
                        className="w-full rounded-xl transition-all duration-300"
                        style={{
                          height: `${Math.max(8, d.pct)}%`,
                          backgroundColor: d.pct >= 100 ? "var(--success)" : "var(--accent)",
                          opacity: d.ml > 0 ? (isToday ? 1 : 0.7) : 0.14,
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                      {d.ml > 0 ? `${(d.ml / 1000).toFixed(1)}L` : "—"}
                    </span>
                    <span
                      className={`text-xs ${
                        isToday ? "font-bold text-[var(--accent-text)]" : "text-[var(--text-soft)]"
                      }`}
                    >
                      {d.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* MODULE 2: SUEÑO Y DESCANSO */}
      {activeModule === "sleep" && (
        <section className="nv-card p-6 sm:p-8 space-y-6 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <IconTile tone="neutral" size="md">
                <Moon className="w-5 h-5" />
              </IconTile>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Sueño y descanso</h1>
                <p className="text-xs text-[var(--text-muted)]">
                  {avgSleep7 !== null
                    ? `Promedio semanal: ${avgSleep7} h · Meta: ${sleepGoal} h`
                    : `Meta diaria: ${sleepGoal} h`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <span>Meta (h):</span>
              <input
                type="number"
                min={4}
                max={12}
                step={0.5}
                value={sleepGoal}
                onChange={(e) =>
                  onUpdateHealth({ ...health, sleepGoalHours: Number(e.target.value) || 8 })
                }
                className="nv-input w-20 py-1.5 text-center text-xs font-mono-num"
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-end justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-muted)]">Horas dormidas anoche</span>
              <span className="text-4xl font-bold font-mono-num tracking-tight">
                {todaySleep.hours} <span className="text-base font-normal text-[var(--text-soft)]">h</span>
              </span>
            </div>
            <input
              type="range"
              min={3}
              max={12}
              step={0.5}
              value={todaySleep.hours}
              onChange={(e) => updateTodaySleep({ hours: Number(e.target.value) })}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="nv-subpanel p-3.5 flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-muted)]">Hora de dormir</span>
                <input
                  type="time"
                  value={todaySleep.bedTime || ""}
                  onChange={(e) => updateTodaySleep({ bedTime: e.target.value })}
                  className="nv-input py-1 px-2.5 text-xs font-mono-num w-28"
                />
              </div>
              <div className="nv-subpanel p-3.5 flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-muted)]">Hora de despertar</span>
                <input
                  type="time"
                  value={todaySleep.wakeTime || ""}
                  onChange={(e) => updateTodaySleep({ wakeTime: e.target.value })}
                  className="nv-input py-1 px-2.5 text-xs font-mono-num w-28"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs font-medium text-[var(--text-muted)]">Calidad del sueño:</span>
              <div className="nv-segmented">
                {SLEEP_QUALITIES.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => updateTodaySleep({ quality: q.id })}
                    className={`px-3 py-1.5 text-xs nv-seg-btn ${
                      todaySleep.quality === q.id ? "nv-seg-btn-active" : ""
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 7-night sleep strip */}
          <div className="space-y-2.5 pt-3 border-t border-[var(--border)]">
            <p className="text-xs font-semibold text-[var(--text-muted)]">Últimas 7 noches</p>
            <div className="grid grid-cols-7 gap-2.5">
              {last7Sleep.map((d) => {
                const hrs = d.entry?.hours ?? 0;
                const pct = Math.min(100, Math.round((hrs / sleepGoal) * 100));
                const isToday = d.iso === today;
                return (
                  <div key={d.iso} className="flex flex-col items-center gap-1.5">
                    <div className="w-full h-24 rounded-2xl bg-[var(--surface-alt)] flex items-end overflow-hidden p-1.5">
                      <div
                        className="w-full rounded-xl transition-all"
                        style={{
                          height: `${Math.max(10, pct)}%`,
                          backgroundColor:
                            hrs >= sleepGoal
                              ? "var(--success)"
                              : hrs >= 6.5
                              ? "var(--accent)"
                              : "var(--warning)",
                          opacity: hrs > 0 ? (isToday ? 1 : 0.72) : 0.14,
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                      {hrs > 0 ? `${hrs}h` : "—"}
                    </span>
                    <span
                      className={`text-xs ${
                        isToday ? "font-bold text-[var(--accent-text)]" : "text-[var(--text-soft)]"
                      }`}
                    >
                      {d.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* MODULE 3: ENERGÍA Y HÁBITOS */}
      {activeModule === "habits" && (
        <section className="nv-card p-6 sm:p-8 space-y-6 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <IconTile tone="success" size="md">
                <Sparkles className="w-5 h-5" />
              </IconTile>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Energía y hábitos</h1>
                <p className="text-xs text-[var(--text-muted)]">
                  Cómo te sientes hoy y tu checklist de bienestar
                </p>
              </div>
            </div>
            <span className="text-xs font-mono-num font-semibold text-[var(--accent-text)]">
              {completedTodayIds.length}/{habits.length} ({habitsPct}%)
            </span>
          </div>

          {/* Energy selector 1..5 */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[var(--text-muted)]">Nivel de energía hoy</p>
            <div className="grid grid-cols-5 gap-1.5 p-1 rounded-2xl bg-[var(--surface-alt)] border border-[var(--border)]">
              {ENERGY_LEVELS.map((lvl) => {
                const active = energyToday === lvl.val;
                return (
                  <button
                    key={lvl.val}
                    type="button"
                    onClick={() =>
                      onUpdateHealth({
                        ...health,
                        energyByDate: { ...(health.energyByDate ?? {}), [today]: lvl.val },
                      })
                    }
                    className={`py-2.5 px-1 rounded-xl text-xs font-semibold transition-all cursor-pointer text-center ${
                      active
                        ? "bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    <span className="block font-mono-num text-[11px] opacity-80">{lvl.val}</span>
                    <span className="block truncate">{lvl.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[var(--text-muted)] px-1">{energyMeta.tip}</p>
          </div>

          {/* Habit checklist */}
          <div className="space-y-3 pt-2 border-t border-[var(--border)]">
            <p className="text-xs font-semibold text-[var(--text-muted)]">Hábitos diarios</p>
            <div className="divide-y divide-[var(--border)]">
              {habits.map((hb) => {
                const done = completedTodayIds.includes(hb.id);
                return (
                  <div key={hb.id} className="py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => toggleHabitToday(hb.id)}
                      className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                          done
                            ? "bg-[var(--success)] border-[var(--success)] text-white"
                            : "border-[var(--border-strong)] hover:border-[var(--accent)]"
                        }`}
                      >
                        {done && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span className={`text-sm ${done ? "line-through text-[var(--text-soft)]" : "font-medium"}`}>
                        {hb.name}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateHealth({
                          ...health,
                          habits: habits.filter((x) => x.id !== hb.id),
                        })
                      }
                      className="text-[var(--text-soft)] hover:text-[var(--danger)] p-1 cursor-pointer"
                      aria-label={`Eliminar hábito ${hb.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddHabit} className="flex gap-2 pt-2">
              <input
                value={newHabitName}
                onChange={(e) => setNewHabitName(e.target.value)}
                placeholder="+ Nuevo hábito diario (ej. Tomar vitaminas, Caminar 15 min)..."
                className="nv-input flex-1 text-xs py-2.5"
              />
              <button type="submit" className="nv-btn-primary px-4 py-2 text-xs cursor-pointer shrink-0">
                Agregar
              </button>
            </form>
          </div>
        </section>
      )}
    </div>
  );
};
