import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  GraduationCap,
  Laptop,
  Minus,
  PiggyBank,
  Plane,
  Plus,
  Shield,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import type { CurrencySymbol, SavingsGoal, SavingsGoalCategory } from "../types";
import { getGoalMetrics } from "../utils/financeAnalytics";
import { formatMoney, todayISO, uid } from "../utils/helpers";
import { IconTile } from "./NavIcons";

interface SavingsGoalsPanelProps {
  currency: CurrencySymbol;
  goals: SavingsGoal[];
  monthlySavingsReserved: number;
  onChangeGoals: (nextGoals: SavingsGoal[]) => void;
}

const GOAL_CATEGORIES: {
  id: SavingsGoalCategory;
  label: string;
  icon: React.FC<{ className?: string }>;
  tone: "success" | "accent" | "warning" | "neutral";
}[] = [
  { id: "Emergencia", label: "Emergencia", icon: Shield, tone: "success" },
  { id: "Tecnología", label: "Tecnología", icon: Laptop, tone: "accent" },
  { id: "Estudios", label: "Estudios", icon: GraduationCap, tone: "accent" },
  { id: "Viaje", label: "Viaje", icon: Plane, tone: "warning" },
  { id: "Personal", label: "Personal", icon: Sparkles, tone: "neutral" },
];

export const SavingsGoalsPanel: React.FC<SavingsGoalsPanelProps> = ({
  currency,
  goals,
  monthlySavingsReserved,
  onChangeGoals,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<SavingsGoalCategory>("Emergencia");
  const [targetAmount, setTargetAmount] = useState("");
  const [savedAmount, setSavedAmount] = useState("");
  const [monthlyContribution, setMonthlyContribution] = useState("150");
  const [deadline, setDeadline] = useState("");
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});

  const totals = useMemo(() => {
    const totalSaved = goals.reduce((s, g) => s + Math.max(0, g.savedAmount), 0);
    const totalTarget = goals.reduce((s, g) => s + Math.max(0, g.targetAmount), 0);
    const totalMonthlyPlan = goals
      .filter((g) => g.savedAmount < g.targetAmount)
      .reduce((s, g) => s + Math.max(0, g.monthlyContribution), 0);
    const completedCount = goals.filter((g) => g.savedAmount >= g.targetAmount).length;
    const globalPct =
      totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;
    return { totalSaved, totalTarget, totalMonthlyPlan, completedCount, globalPct };
  }, [goals]);

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(targetAmount);
    const saved = Math.max(0, Number(savedAmount) || 0);
    const monthly = Math.max(0, Number(monthlyContribution) || 0);
    if (!name.trim() || !target || target <= 0) return;

    const next: SavingsGoal = {
      id: uid("sg"),
      name: name.trim(),
      category,
      targetAmount: target,
      savedAmount: Math.min(saved, target),
      monthlyContribution: monthly,
      deadline: deadline || undefined,
      createdAt: todayISO(),
    };
    onChangeGoals([next, ...goals]);
    setName("");
    setTargetAmount("");
    setSavedAmount("");
    setMonthlyContribution("150");
    setDeadline("");
    setShowForm(false);
  };

  const adjustSaved = (id: string, delta: number) => {
    onChangeGoals(
      goals.map((g) => {
        if (g.id !== id) return g;
        const nextSaved = Math.max(0, Math.round((g.savedAmount + delta) * 100) / 100);
        return { ...g, savedAmount: nextSaved };
      })
    );
  };

  const applyCustomDelta = (id: string, sign: 1 | -1) => {
    const raw = Number(customAmounts[id]);
    if (!raw || raw <= 0) return;
    adjustSaved(id, sign * raw);
    setCustomAmounts((prev) => ({ ...prev, [id]: "" }));
  };

  const removeGoal = (id: string) => {
    onChangeGoals(goals.filter((g) => g.id !== id));
  };

  return (
    <div className="space-y-5">
      {/* KPI Overview Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nv-card p-5 space-y-1">
          <p className="text-xs text-[var(--text-muted)]">Ahorrado en metas</p>
          <p className="text-xl font-bold font-mono-num text-[var(--success)]">
            {formatMoney(totals.totalSaved, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-soft)]">
            {goals.length} {goals.length === 1 ? "meta activa" : "metas registradas"}
          </p>
        </div>

        <div className="nv-card p-5 space-y-1">
          <p className="text-xs text-[var(--text-muted)]">Meta combinada</p>
          <p className="text-xl font-bold font-mono-num">
            {formatMoney(totals.totalTarget, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-soft)] font-mono-num">
            Faltan {formatMoney(Math.max(0, totals.totalTarget - totals.totalSaved), currency)}
          </p>
        </div>

        <div className="nv-card p-5 space-y-1.5">
          <p className="text-xs text-[var(--text-muted)]">Progreso global</p>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-bold font-mono-num text-[var(--accent-text)]">
              {totals.globalPct}%
            </span>
            <span className="text-[11px] text-[var(--text-soft)]">
              ({totals.completedCount}/{goals.length} logradas)
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[var(--surface-alt)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${totals.globalPct}%` }}
            />
          </div>
        </div>

        <div className="nv-card p-5 space-y-1">
          <p className="text-xs text-[var(--text-muted)]">Aporte mensual planeado</p>
          <p className="text-xl font-bold font-mono-num">
            {formatMoney(totals.totalMonthlyPlan, currency)}
          </p>
          <p className="text-[11px]">
            {monthlySavingsReserved > 0 ? (
              totals.totalMonthlyPlan <= monthlySavingsReserved ? (
                <span className="text-[var(--success)]">
                  Cubierto con tu ahorro del mes ({formatMoney(monthlySavingsReserved, currency)})
                </span>
              ) : (
                <span className="text-[var(--warning)]">
                  Tu ahorro apartado actual es {formatMoney(monthlySavingsReserved, currency)}
                </span>
              )
            ) : (
              <span className="text-[var(--text-soft)]">
                Configura tu ahorro mensual en Movimientos
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Header Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <Target className="w-4 h-4 text-[var(--accent-text)]" />
            Tus alcancías y objetivos
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Suma depósitos rápidos y calcula en cuántos meses alcanzas cada objetivo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 flex items-center gap-1.5 transition-opacity"
        >
          <Plus className="w-4 h-4" />
          {showForm ? "Cerrar formulario" : "Nueva meta"}
        </button>
      </div>

      {/* Add Goal Form */}
      {showForm && (
        <form onSubmit={handleAddGoal} className="nv-card p-5 space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Crear nueva meta de ahorro
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div className="lg:col-span-2">
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Nombre de la meta
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Fondo de emergencia, Laptop nueva, Viaje de promoción..."
                className="nv-input w-full"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Categoría</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SavingsGoalCategory)}
                className="nv-input w-full"
              >
                {GOAL_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Meta objetivo ({currency})
              </label>
              <input
                type="number"
                required
                min="1"
                step="0.5"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="1000"
                className="nv-input w-full font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Ya tengo ahorrado ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={savedAmount}
                onChange={(e) => setSavedAmount(e.target.value)}
                placeholder="0"
                className="nv-input w-full font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Aporte mensual planeado ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="5"
                value={monthlyContribution}
                onChange={(e) => setMonthlyContribution(e.target.value)}
                placeholder="150"
                className="nv-input w-full font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Fecha objetivo (opcional)
              </label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="nv-input w-full"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--surface-alt)] text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90"
            >
              Guardar meta
            </button>
          </div>
        </form>
      )}

      {/* Goals Grid */}
      {goals.length === 0 ? (
        <div className="nv-card p-8 text-center space-y-2.5">
          <div className="flex justify-center">
            <IconTile tone="accent" size="md">
              <PiggyBank className="w-5 h-5" />
            </IconTile>
          </div>
          <p className="text-sm font-bold">Aún no tienes metas de ahorro</p>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
            Empieza con un fondo de emergencia universitario o una meta concreta como renovar tu
            laptop o un viaje.
          </p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="mt-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)]"
          >
            + Crear mi primera meta
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {goals.map((goal) => {
            const meta =
              GOAL_CATEGORIES.find((c) => c.id === goal.category) ?? GOAL_CATEGORIES[0];
            const GoalIcon = meta.icon;
            const metrics = getGoalMetrics(goal, monthlySavingsReserved);
            const customVal = customAmounts[goal.id] ?? "";

            return (
              <div key={goal.id} className="nv-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3.5">
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <IconTile tone={metrics.completed ? "success" : meta.tone} size="sm">
                        {metrics.completed ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <GoalIcon className="w-4 h-4" />
                        )}
                      </IconTile>
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">{goal.name}</div>
                        <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span>{goal.category}</span>
                          {goal.monthlyContribution > 0 && (
                            <span className="font-mono-num">
                              · Plan: {formatMoney(goal.monthlyContribution, currency)}/mes
                            </span>
                          )}
                          {goal.deadline && (
                            <span className="font-mono-num">· Fecha: {goal.deadline}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeGoal(goal.id)}
                      title="Eliminar meta"
                      className="p-1.5 rounded-lg text-[var(--text-soft)] hover:text-[var(--danger)] hover:bg-[var(--surface-alt)] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Progress & Amounts */}
                  <div>
                    <div className="flex items-baseline justify-between gap-2 mb-1.5">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-lg font-bold font-mono-num">
                          {formatMoney(goal.savedAmount, currency)}
                        </span>
                        <span className="text-xs text-[var(--text-muted)] font-mono-num">
                          / {formatMoney(goal.targetAmount, currency)}
                        </span>
                      </div>
                      <span
                        className={`text-xs font-bold font-mono-num ${
                          metrics.completed
                            ? "text-[var(--success)]"
                            : "text-[var(--accent-text)]"
                        }`}
                      >
                        {metrics.pct}%
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-[var(--surface-alt)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          metrics.completed ? "bg-[var(--success)]" : "bg-[var(--accent)]"
                        }`}
                        style={{ width: `${metrics.pct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[11px] text-[var(--text-muted)]">
                      {metrics.completed ? (
                        <span className="text-[var(--success)] font-semibold">
                          Meta cumplida. ¡Buen trabajo!
                        </span>
                      ) : (
                        <>
                          <span className="font-mono-num">
                            Faltan {formatMoney(metrics.remaining, currency)}
                          </span>
                          <span>
                            {metrics.monthsToGoal !== null
                              ? `~${metrics.monthsToGoal} ${
                                  metrics.monthsToGoal === 1 ? "mes" : "meses"
                                } al ritmo actual`
                              : "Sin aporte mensual definido"}
                          </span>
                        </>
                      )}
                    </div>

                    {!metrics.completed &&
                      metrics.requiredMonthlyForDeadline !== null &&
                      metrics.monthsUntilDeadline !== null &&
                      metrics.monthsUntilDeadline > 0 &&
                      goal.monthlyContribution < metrics.requiredMonthlyForDeadline && (
                        <div className="mt-2.5 px-3 py-2 rounded-xl bg-[var(--warning-bg)] text-[11px] text-[var(--warning)]">
                          Para llegar a la fecha ({goal.deadline}), necesitas aportar{" "}
                          <strong className="font-mono-num">
                            {currency} {metrics.requiredMonthlyForDeadline}/mes
                          </strong>
                          .
                        </div>
                      )}
                  </div>
                </div>

                {/* Quick Deposit / Withdraw Actions */}
                <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[20, 50, 100].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => adjustSaved(goal.id, amt)}
                        className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold font-mono-num bg-[var(--surface-alt)] border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent-text)] transition-colors"
                      >
                        +{currency} {amt}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={customVal}
                      onChange={(e) =>
                        setCustomAmounts((prev) => ({ ...prev, [goal.id]: e.target.value }))
                      }
                      placeholder="Otro"
                      className="nv-input w-20 !py-1.5 !px-2.5 text-xs font-mono-num"
                    />
                    <button
                      type="button"
                      onClick={() => applyCustomDelta(goal.id, 1)}
                      title="Sumar depósito"
                      className="p-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCustomDelta(goal.id, -1)}
                      title="Retirar monto"
                      className="p-1.5 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
