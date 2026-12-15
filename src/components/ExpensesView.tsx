import React, { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Bus,
  CalendarDays,
  Check,
  Pause,
  Play,
  Pencil,
  AlertTriangle,
  PiggyBank,
  ArrowLeftRight,
  TrendingUp,
  Target,
  Sparkles,
  Wallet,
} from "lucide-react";
import type {
  AppState,
  CurrencySymbol,
  DailyExpense,
  DebtItem,
  ExpenseCategory,
  ExpenseState,
  FixedExpense,
} from "../types";
import {
  currentMonthKey,
  daysInMonth,
  formatMoney,
  formatMonthLabel,
  formatShortDate,
  shiftMonthKey,
  todayISO,
  uid,
} from "../utils/helpers";
import { computeFinancialHealth } from "../utils/financeAnalytics";
import { SavingsGoalsPanel } from "./SavingsGoalsPanel";
import { FinancialAdvisorPanel } from "./FinancialAdvisorPanel";

const CATEGORIES: ExpenseCategory[] = [
  "Alimentación",
  "Transporte",
  "Universidad",
  "Ocio",
  "Salud",
  "Otros",
];

interface ExpensesViewProps {
  state: AppState;
  onUpdateExpenses: (next: ExpenseState) => void;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({ state, onUpdateExpenses }) => {
  const exp = state.expenses;
  const [activeTab, setActiveTab] = useState<"movimientos" | "metas" | "asesor">("movimientos");
  const [monthKey, setMonthKey] = useState(currentMonthKey());
  const [categoryFilter, setCategoryFilter] = useState<string>("Todas");
  const [editingBudget, setEditingBudget] = useState(false);

  const financialHealth = useMemo(
    () => computeFinancialHealth(exp, monthKey, CATEGORIES),
    [exp, monthKey]
  );
  const savingsGoals = exp.savingsGoals ?? [];

  // Extra income input
  const [newIncLabel, setNewIncLabel] = useState("");
  const [newIncAmount, setNewIncAmount] = useState("");

  // Daily expense form
  const [editingDailyId, setEditingDailyId] = useState<string | null>(null);
  const [dailyDate, setDailyDate] = useState(todayISO());
  const [dailyCat, setDailyCat] = useState<ExpenseCategory>("Alimentación");
  const [dailyDesc, setDailyDesc] = useState("");
  const [dailyAmount, setDailyAmount] = useState("");

  // Fixed expense form
  const [editingFixedId, setEditingFixedId] = useState<string | null>(null);
  const [fixName, setFixName] = useState("");
  const [fixCat, setFixCat] = useState<ExpenseCategory>("Otros");
  const [fixAmount, setFixAmount] = useState("");

  // Commute leg form
  const [legName, setLegName] = useState("");
  const [legOneWay, setLegOneWay] = useState("");
  const [legReturn, setLegReturn] = useState("");
  const [commuteFeedback, setCommuteFeedback] = useState<string | null>(null);

  // Debts (Yape/Plin) form
  const [debtPerson, setDebtPerson] = useState("");
  const [debtConcept, setDebtConcept] = useState("");
  const [debtAmount, setDebtAmount] = useState("");
  const [debtDir, setDebtDir] = useState<"me_deben" | "debo">("me_deben");
  const [debtMethod, setDebtMethod] = useState<"Yape" | "Plin" | "Efectivo">("Yape");

  // Category caps editor toggle
  const [showCaps, setShowCaps] = useState(false);

  const monthConfig = exp.months[monthKey] ?? {
    baseBudget: 1200,
    extraIncomes: [],
    savingsReserved: 200,
  };

  const updateMonthConfig = (patch: Partial<typeof monthConfig>) => {
    onUpdateExpenses({
      ...exp,
      months: {
        ...exp.months,
        [monthKey]: { ...monthConfig, ...patch },
      },
    });
  };

  const monthDailyExpenses = useMemo(
    () =>
      exp.dailyExpenses
        .filter((d) => d.month === monthKey)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [exp.dailyExpenses, monthKey]
  );

  const filteredDaily = useMemo(
    () =>
      categoryFilter === "Todas"
        ? monthDailyExpenses
        : monthDailyExpenses.filter((d) => d.category === categoryFilter),
    [monthDailyExpenses, categoryFilter]
  );

  const totals = useMemo(() => {
    const extraTotal = monthConfig.extraIncomes.reduce((acc, i) => acc + i.amount, 0);
    const totalIncome = monthConfig.baseBudget + extraTotal;
    const fixedTotal = exp.fixedExpenses
      .filter((f) => !f.paused)
      .reduce((acc, f) => acc + f.amount, 0);
    const dailyTotal = monthDailyExpenses.reduce((acc, d) => acc + d.amount, 0);
    const savings = monthConfig.savingsReserved;
    const freeBalance = totalIncome - fixedTotal - dailyTotal - savings;

    const totalDays = daysInMonth(monthKey);
    const nowMonth = currentMonthKey();
    const todayDay = Number(todayISO().slice(8, 10)) || 1;
    const remainingDays =
      monthKey === nowMonth ? Math.max(1, totalDays - todayDay + 1) : totalDays;
    const suggestedDaily = freeBalance > 0 ? freeBalance / remainingDays : 0;

    return {
      extraTotal,
      totalIncome,
      fixedTotal,
      dailyTotal,
      savings,
      freeBalance,
      remainingDays,
      suggestedDaily,
    };
  }, [monthConfig, exp.fixedExpenses, monthDailyExpenses, monthKey]);

  // Commute math
  const commuteStats = useMemo(() => {
    const perDay = exp.commuteLegs.reduce((acc, l) => acc + l.costOneWay + l.costReturn, 0);
    const perWeek = perDay * exp.commuteDaysPerWeek;
    const perMonth = perWeek * 4;
    return { perDay, perWeek, perMonth };
  }, [exp.commuteLegs, exp.commuteDaysPerWeek]);

  // Category spending + caps (80% & 100%)
  const categoryUsage = useMemo(() => {
    const map: Record<ExpenseCategory, number> = {
      Alimentación: 0,
      Transporte: 0,
      Universidad: 0,
      Ocio: 0,
      Salud: 0,
      Otros: 0,
    };
    for (const d of monthDailyExpenses) {
      map[d.category] = (map[d.category] || 0) + d.amount;
    }
    return CATEGORIES.map((cat) => {
      const spent = map[cat];
      const cap = exp.categoryCaps[cat] ?? 0;
      const pct = cap > 0 ? Math.round((spent / cap) * 100) : 0;
      return { cat, spent, cap, pct };
    });
  }, [monthDailyExpenses, exp.categoryCaps]);

  // 6-month comparative chart data
  const sixMonthsData = useMemo(() => {
    const fixedActive = exp.fixedExpenses
      .filter((f) => !f.paused)
      .reduce((acc, f) => acc + f.amount, 0);
    const list: Array<{ month: string; label: string; daily: number; fixed: number; total: number }> = [];
    for (let i = -5; i <= 0; i++) {
      const mk = shiftMonthKey(monthKey, i);
      const daily = exp.dailyExpenses
        .filter((d) => d.month === mk)
        .reduce((acc, d) => acc + d.amount, 0);
      const fixed = daily > 0 || mk === monthKey ? fixedActive : 0;
      list.push({
        month: mk,
        label: formatMonthLabel(mk).slice(0, 3),
        daily,
        fixed,
        total: daily + fixed,
      });
    }
    const maxVal = Math.max(100, ...list.map((m) => m.total));
    return { list, maxVal };
  }, [exp.dailyExpenses, exp.fixedExpenses, monthKey]);

  // Count unique weekdays from active schedule
  const handleUseScheduleDays = () => {
    const activeCourses =
      state.activeCycle === "Todos"
        ? state.courses
        : state.courses.filter((c) => c.cycle === state.activeCycle);
    const uniqueDays = new Set<number>();
    activeCourses.forEach((c) => c.schedule.forEach((s) => uniqueDays.add(s.day)));
    const count = uniqueDays.size || 5;
    onUpdateExpenses({ ...exp, commuteDaysPerWeek: count });
    setCommuteFeedback(`Detectados ${count} días distintos en tu horario semanal.`);
    setTimeout(() => setCommuteFeedback(null), 2600);
  };

  const handleAddCommuteToday = () => {
    if (commuteStats.perDay <= 0) return;
    const today = todayISO();
    const item: DailyExpense = {
      id: uid("exp"),
      date: today,
      month: today.slice(0, 7),
      category: "Transporte",
      description: `Pasaje universidad (${exp.commuteLegs.map((l) => l.name).join(" + ")})`,
      amount: Math.round(commuteStats.perDay * 100) / 100,
    };
    onUpdateExpenses({ ...exp, dailyExpenses: [item, ...exp.dailyExpenses] });
    setCommuteFeedback(`Registrado ${formatMoney(commuteStats.perDay, exp.currency)} en gastos de hoy.`);
    setTimeout(() => setCommuteFeedback(null), 2600);
  };

  const handlePinCommuteToFixed = () => {
    if (commuteStats.perMonth <= 0) return;
    const existing = exp.fixedExpenses.find((f) => f.isCommuteAuto);
    const nextFixed: FixedExpense[] = existing
      ? exp.fixedExpenses.map((f) =>
          f.id === existing.id
            ? { ...f, amount: Math.round(commuteStats.perMonth * 100) / 100, paused: false }
            : f
        )
      : [
          ...exp.fixedExpenses,
          {
            id: uid("fix"),
            name: "Pasajes mensuales (Casa ↔ U)",
            category: "Transporte",
            amount: Math.round(commuteStats.perMonth * 100) / 100,
            paidMonths: [],
            isCommuteAuto: true,
          },
        ];
    onUpdateExpenses({ ...exp, fixedExpenses: nextFixed });
    setCommuteFeedback("Fijado en Gastos fijos mensuales.");
    setTimeout(() => setCommuteFeedback(null), 2600);
  };

  const handleSaveDaily = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(dailyAmount);
    if (!dailyDesc.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const targetMonth = dailyDate.slice(0, 7) || monthKey;
    if (editingDailyId) {
      onUpdateExpenses({
        ...exp,
        dailyExpenses: exp.dailyExpenses.map((d) =>
          d.id === editingDailyId
            ? { ...d, date: dailyDate, month: targetMonth, category: dailyCat, description: dailyDesc.trim(), amount: amt }
            : d
        ),
      });
      setEditingDailyId(null);
    } else {
      const next: DailyExpense = {
        id: uid("exp"),
        date: dailyDate,
        month: targetMonth,
        category: dailyCat,
        description: dailyDesc.trim(),
        amount: amt,
      };
      onUpdateExpenses({ ...exp, dailyExpenses: [next, ...exp.dailyExpenses] });
    }
    setDailyDesc("");
    setDailyAmount("");
  };

  const handleSaveFixed = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(fixAmount);
    if (!fixName.trim() || !Number.isFinite(amt) || amt <= 0) return;
    if (editingFixedId) {
      onUpdateExpenses({
        ...exp,
        fixedExpenses: exp.fixedExpenses.map((f) =>
          f.id === editingFixedId
            ? { ...f, name: fixName.trim(), category: fixCat, amount: amt }
            : f
        ),
      });
      setEditingFixedId(null);
    } else {
      onUpdateExpenses({
        ...exp,
        fixedExpenses: [
          ...exp.fixedExpenses,
          { id: uid("fix"), name: fixName.trim(), category: fixCat, amount: amt, paidMonths: [] },
        ],
      });
    }
    setFixName("");
    setFixAmount("");
  };

  const handleAddDebt = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(debtAmount);
    if (!debtPerson.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const item: DebtItem = {
      id: uid("dbt"),
      person: debtPerson.trim(),
      concept: debtConcept.trim() || "Pago compartido",
      amount: amt,
      direction: debtDir,
      method: debtMethod,
      paid: false,
      date: todayISO(),
    };
    onUpdateExpenses({ ...exp, debts: [item, ...exp.debts] });
    setDebtPerson("");
    setDebtConcept("");
    setDebtAmount("");
  };

  const meDebenTotal = exp.debts
    .filter((d) => !d.paid && d.direction === "me_deben")
    .reduce((acc, d) => acc + d.amount, 0);
  const deboTotal = exp.debts
    .filter((d) => !d.paid && d.direction === "debo")
    .reduce((acc, d) => acc + d.amount, 0);

  return (
    <div className="space-y-6">
      {/* Header + Month Navigator + Currency */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Gastos Mensuales</h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Presupuesto, pasajes diarios, metas de ahorro y asesor financiero personal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-[11px] bg-[var(--surface)] border border-[var(--border-strong)] shadow-xs">
            <button
              type="button"
              onClick={() => setMonthKey(shiftMonthKey(monthKey, -1))}
              className="w-7 h-7 rounded-[7px] flex items-center justify-center hover:bg-[var(--surface-alt)] cursor-pointer transition-colors"
              aria-label="Mes anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 text-xs font-semibold min-w-[116px] text-center">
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

          <div className="nv-segmented">
            {(["S/", "$", "€"] as CurrencySymbol[]).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => onUpdateExpenses({ ...exp, currency: cur })}
                className={`px-2.5 py-1.5 text-xs nv-seg-btn ${
                  exp.currency === cur ? "nv-seg-btn-active" : ""
                }`}
              >
                {cur}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Segmented Section Tabs */}
      <div className="nv-segmented w-full grid grid-cols-3">
        <button
          type="button"
          onClick={() => setActiveTab("movimientos")}
          className={`flex items-center justify-center gap-2 py-2 px-3 text-xs sm:text-sm nv-seg-btn ${
            activeTab === "movimientos" ? "nv-seg-btn-active" : ""
          }`}
        >
          <Wallet className="w-4 h-4 shrink-0" />
          <span className="truncate">Movimientos</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("metas")}
          className={`flex items-center justify-center gap-2 py-2 px-3 text-xs sm:text-sm nv-seg-btn ${
            activeTab === "metas" ? "nv-seg-btn-active" : ""
          }`}
        >
          <Target className="w-4 h-4 shrink-0" />
          <span className="truncate">Metas de ahorro</span>
          <span className="text-[11px] font-mono-num text-[var(--text-soft)] hidden sm:inline">
            {savingsGoals.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("asesor")}
          className={`flex items-center justify-center gap-2 py-2 px-3 text-xs sm:text-sm nv-seg-btn ${
            activeTab === "asesor" ? "nv-seg-btn-active" : ""
          }`}
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span className="truncate">Asesor financiero</span>
          <span className="text-[11px] font-mono-num text-[var(--text-soft)] hidden sm:inline">
            {financialHealth.score}/100
          </span>
        </button>
      </div>

      {activeTab === "metas" && (
        <SavingsGoalsPanel
          currency={exp.currency}
          goals={savingsGoals}
          monthlySavingsReserved={monthConfig.savingsReserved}
          onChangeGoals={(nextGoals) => onUpdateExpenses({ ...exp, savingsGoals: nextGoals })}
        />
      )}

      {activeTab === "asesor" && (
        <FinancialAdvisorPanel
          exp={exp}
          selectedMonth={monthKey}
          categories={CATEGORIES}
          health={financialHealth}
          onJumpToGoals={() => setActiveTab("metas")}
        />
      )}

      {activeTab === "movimientos" && (
        <div className="space-y-6">
          {/* 5 Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="nv-card p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[var(--text-muted)]">Dinero del mes</p>
            <button
              type="button"
              onClick={() => setEditingBudget((v) => !v)}
              className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
            >
              {editingBudget ? "Listo" : "Editar"}
            </button>
          </div>
          <p className="text-xl font-bold font-mono-num">
            {formatMoney(totals.totalIncome, exp.currency)}
          </p>
          <p className="text-[11px] text-[var(--text-soft)] font-mono-num">
            Base {formatMoney(monthConfig.baseBudget, exp.currency)} + {formatMoney(totals.extraTotal, exp.currency)} extra
          </p>
        </div>

        <div className="nv-card p-5 space-y-1.5">
          <p className="text-xs text-[var(--text-muted)]">Gastos fijos</p>
          <p className="text-xl font-bold font-mono-num">
            {formatMoney(totals.fixedTotal, exp.currency)}
          </p>
          <p className="text-[11px] text-[var(--text-soft)] tabular-nums">
            {exp.fixedExpenses.filter((f) => !f.paused).length} activos este mes
          </p>
        </div>

        <div className="nv-card p-5 space-y-1.5">
          <p className="text-xs text-[var(--text-muted)]">Gastos diarios</p>
          <p className="text-xl font-bold font-mono-num">
            {formatMoney(totals.dailyTotal, exp.currency)}
          </p>
          <p className="text-[11px] text-[var(--text-soft)] tabular-nums">
            {monthDailyExpenses.length} movimientos
          </p>
        </div>

        <div className="nv-card p-5 space-y-1.5">
          <p className="text-xs text-[var(--text-muted)] flex items-center gap-1">
            <PiggyBank className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            Ahorro apartado
          </p>
          <p className="text-xl font-bold font-mono-num">
            {formatMoney(totals.savings, exp.currency)}
          </p>
          <p className="text-[11px] text-[var(--text-soft)]">Descontado del libre</p>
        </div>

        <div className="nv-card p-5 space-y-1.5 border-[var(--accent)]/40">
          <p className="text-xs text-[var(--text-muted)]">Disponible libre</p>
          <p
            className={`text-xl font-bold font-mono-num ${
              totals.freeBalance < 0 ? "text-[var(--danger)]" : "text-[var(--success)]"
            }`}
          >
            {formatMoney(totals.freeBalance, exp.currency)}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
            Sugerido: {formatMoney(totals.suggestedDaily, exp.currency)} / día ({totals.remainingDays} d)
          </p>
        </div>
      </div>

      {/* Inline Budget + Extra Incomes + Savings Editor */}
      {editingBudget && (
        <div className="nv-card p-5 space-y-4">
          <h3 className="text-sm font-bold">Configurar ingresos y ahorro de {formatMonthLabel(monthKey)}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Presupuesto base mensual ({exp.currency})
              </label>
              <input
                type="number"
                min={0}
                step={10}
                value={monthConfig.baseBudget}
                onChange={(e) => updateMonthConfig({ baseBudget: Math.max(0, Number(e.target.value) || 0) })}
                className="nv-input w-full font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Ahorro apartado ({exp.currency}) — se descuenta del disponible libre
              </label>
              <input
                type="number"
                min={0}
                step={10}
                value={monthConfig.savingsReserved}
                onChange={(e) => updateMonthConfig({ savingsReserved: Math.max(0, Number(e.target.value) || 0) })}
                className="nv-input w-full font-mono-num"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--border)]">
            <p className="text-xs font-semibold">Ingresos extra del mes</p>
            <div className="space-y-1.5">
              {monthConfig.extraIncomes.map((inc) => (
                <div key={inc.id} className="nv-subpanel px-3.5 py-2 flex items-center justify-between text-xs">
                  <span>{inc.label}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num font-semibold text-[var(--success)]">
                      +{formatMoney(inc.amount, exp.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateMonthConfig({
                          extraIncomes: monthConfig.extraIncomes.filter((i) => i.id !== inc.id),
                        })
                      }
                      className="text-[var(--text-soft)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <input
                value={newIncLabel}
                onChange={(e) => setNewIncLabel(e.target.value)}
                placeholder="Concepto (ej. Clases particulares, freelance)"
                className="nv-input flex-1 min-w-[200px] text-xs"
              />
              <input
                type="number"
                min={0}
                step={0.5}
                value={newIncAmount}
                onChange={(e) => setNewIncAmount(e.target.value)}
                placeholder="Monto"
                className="nv-input w-28 text-xs font-mono-num"
              />
              <button
                type="button"
                onClick={() => {
                  const amt = Number(newIncAmount);
                  if (!newIncLabel.trim() || !Number.isFinite(amt) || amt <= 0) return;
                  updateMonthConfig({
                    extraIncomes: [
                      ...monthConfig.extraIncomes,
                      { id: uid("inc"), label: newIncLabel.trim(), amount: amt },
                    ],
                  });
                  setNewIncLabel("");
                  setNewIncAmount("");
                }}
                className="nv-btn-primary px-4 py-2 text-xs"
              >
                + Ingreso extra
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pasajes semanales (Casa <-> Universidad) */}
      <div className="nv-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Bus className="w-5 h-5 text-[var(--accent-text)]" />
              Pasajes semanales (Casa ↔ Universidad)
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 font-mono-num">
              Por día: {formatMoney(commuteStats.perDay, exp.currency)} · Por semana:{" "}
              {formatMoney(commuteStats.perWeek, exp.currency)} · Por mes (4 sem):{" "}
              {formatMoney(commuteStats.perMonth, exp.currency)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddCommuteToday}
              className="nv-btn-primary px-4 py-2 text-xs whitespace-nowrap"
            >
              + Pasaje hoy
            </button>
            <button
              type="button"
              onClick={handlePinCommuteToFixed}
              className="nv-btn-secondary px-4 py-2 text-xs whitespace-nowrap"
            >
              Fijar mes en gastos fijos
            </button>
          </div>
        </div>

        {commuteFeedback && (
          <div className="px-4 py-2 rounded-2xl text-xs font-medium bg-[var(--success-bg)] text-[var(--success)]">
            {commuteFeedback}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-[var(--text-muted)]">Días por semana:</span>
          <input
            type="number"
            min={1}
            max={7}
            value={exp.commuteDaysPerWeek}
            onChange={(e) =>
              onUpdateExpenses({
                ...exp,
                commuteDaysPerWeek: Math.max(1, Math.min(7, Number(e.target.value) || 1)),
              })
            }
            className="nv-input w-20 text-center font-mono-num py-1.5"
          />
          <button
            type="button"
            onClick={handleUseScheduleDays}
            className="nv-btn-secondary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
          >
            <CalendarDays className="w-3.5 h-3.5" />
            Usar días de mi horario
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {exp.commuteLegs.map((leg) => (
            <div key={leg.id} className="nv-subpanel px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{leg.name}</p>
                <p className="text-xs text-[var(--text-muted)] font-mono-num">
                  Ida {formatMoney(leg.costOneWay, exp.currency)} · Vuelta{" "}
                  {formatMoney(leg.costReturn, exp.currency)} · Total{" "}
                  {formatMoney(leg.costOneWay + leg.costReturn, exp.currency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateExpenses({
                    ...exp,
                    commuteLegs: exp.commuteLegs.filter((l) => l.id !== leg.id),
                  })
                }
                className="text-[var(--text-soft)] hover:text-[var(--danger)]"
                aria-label={`Eliminar tramo ${leg.name}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
          <input
            value={legName}
            onChange={(e) => setLegName(e.target.value)}
            placeholder="Nuevo tramo (ej. Combi, Metro, Corredor)"
            className="nv-input sm:col-span-5 text-xs"
          />
          <input
            type="number"
            min={0}
            step={0.1}
            value={legOneWay}
            onChange={(e) => setLegOneWay(e.target.value)}
            placeholder={`Ida (${exp.currency})`}
            className="nv-input sm:col-span-2 text-xs font-mono-num"
          />
          <input
            type="number"
            min={0}
            step={0.1}
            value={legReturn}
            onChange={(e) => setLegReturn(e.target.value)}
            placeholder={`Vuelta (${exp.currency})`}
            className="nv-input sm:col-span-2 text-xs font-mono-num"
          />
          <button
            type="button"
            onClick={() => {
              if (!legName.trim()) return;
              const ow = Math.max(0, Number(legOneWay) || 0);
              const rt = legReturn === "" ? ow : Math.max(0, Number(legReturn) || 0);
              onUpdateExpenses({
                ...exp,
                commuteLegs: [
                  ...exp.commuteLegs,
                  { id: uid("leg"), name: legName.trim(), costOneWay: ow, costReturn: rt },
                ],
              });
              setLegName("");
              setLegOneWay("");
              setLegReturn("");
            }}
            className="nv-btn-secondary sm:col-span-3 py-2 text-xs font-semibold"
          >
            + Agregar tramo
          </button>
        </div>
      </div>

      {/* Main Split: Gastos Diarios + Category Caps | Gastos Fijos + Debts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Gastos Diarios (7 cols) */}
        <div className="nv-card p-6 lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Gastos diarios</h2>
            <button
              type="button"
              onClick={() => setShowCaps((v) => !v)}
              className="nv-btn-secondary px-3.5 py-1.5 text-xs"
            >
              {showCaps ? "Ocultar topes" : "Topes por categoría"}
            </button>
          </div>

          {/* Alerts for 80% / 100% category caps */}
          {categoryUsage.some((c) => c.cap > 0 && c.pct >= 80) && (
            <div className="space-y-2">
              {categoryUsage
                .filter((c) => c.cap > 0 && c.pct >= 80)
                .map((c) => (
                  <div
                    key={c.cat}
                    className={`px-4 py-2.5 rounded-2xl text-xs flex items-center justify-between gap-2 ${
                      c.pct >= 100
                        ? "bg-[var(--danger-bg)] text-[var(--danger)]"
                        : "bg-[var(--warning-bg)] text-[var(--warning)]"
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      {c.cat}: {c.pct >= 100 ? "Tope superado" : "Cerca del tope"} ({c.pct}%)
                    </span>
                    <span className="font-mono-num font-semibold">
                      {formatMoney(c.spent, exp.currency)} / {formatMoney(c.cap, exp.currency)}
                    </span>
                  </div>
                ))}
            </div>
          )}

          {showCaps && (
            <div className="nv-subpanel p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {CATEGORIES.map((cat) => (
                <div key={cat}>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                    Tope {cat}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10}
                    placeholder="Sin tope"
                    value={exp.categoryCaps[cat] ?? ""}
                    onChange={(e) => {
                      const val = e.target.value === "" ? undefined : Math.max(0, Number(e.target.value) || 0);
                      onUpdateExpenses({
                        ...exp,
                        categoryCaps: { ...exp.categoryCaps, [cat]: val },
                      });
                    }}
                    className="nv-input w-full text-xs py-1.5 font-mono-num"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Add / Edit daily expense */}
          <form onSubmit={handleSaveDaily} className="nv-subpanel p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="date"
              value={dailyDate}
              onChange={(e) => setDailyDate(e.target.value)}
              className="nv-input sm:col-span-3 text-xs tabular-nums"
            />
            <select
              value={dailyCat}
              onChange={(e) => setDailyCat(e.target.value as ExpenseCategory)}
              className="nv-input sm:col-span-3 text-xs"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={dailyDesc}
              onChange={(e) => setDailyDesc(e.target.value)}
              placeholder="Descripción (ej. Almuerzo, copias)"
              className="nv-input sm:col-span-4 text-xs"
            />
            <input
              type="number"
              required
              min={0.01}
              step={0.1}
              value={dailyAmount}
              onChange={(e) => setDailyAmount(e.target.value)}
              placeholder={exp.currency}
              className="nv-input sm:col-span-2 text-xs font-mono-num"
            />
            <div className="sm:col-span-12 flex justify-end gap-2">
              {editingDailyId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingDailyId(null);
                    setDailyDesc("");
                    setDailyAmount("");
                  }}
                  className="nv-btn-secondary px-3.5 py-1.5 text-xs"
                >
                  Cancelar edición
                </button>
              )}
              <button type="submit" className="nv-btn-primary px-4 py-1.5 text-xs inline-flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" />
                {editingDailyId ? "Actualizar gasto" : "Registrar gasto"}
              </button>
            </div>
          </form>

          {/* Category filter pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {["Todas", ...CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  categoryFilter === cat
                    ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "bg-[var(--surface-alt)] text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredDaily.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-6 text-center">
              Sin gastos diarios registrados para este filtro.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)] max-h-[380px] overflow-y-auto pr-1">
              {filteredDaily.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{item.description}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {item.category} · {formatShortDate(item.date)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-bold font-mono-num">
                      {formatMoney(item.amount, exp.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDailyId(item.id);
                        setDailyDate(item.date);
                        setDailyCat(item.category);
                        setDailyDesc(item.description);
                        setDailyAmount(String(item.amount));
                      }}
                      className="p-1.5 rounded-full text-[var(--text-soft)] hover:text-[var(--text)]"
                      aria-label="Editar gasto"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateExpenses({
                          ...exp,
                          dailyExpenses: exp.dailyExpenses.filter((d) => d.id !== item.id),
                        })
                      }
                      className="p-1.5 rounded-full text-[var(--text-soft)] hover:text-[var(--danger)]"
                      aria-label="Eliminar gasto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right column (5 cols): Gastos Fijos + Me deben / Debo (Yape · Plin) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Gastos Fijos Mensuales */}
          <div className="nv-card p-6 space-y-4">
            <h2 className="text-lg font-bold">Gastos fijos mensuales</h2>

            <form onSubmit={handleSaveFixed} className="grid grid-cols-12 gap-2">
              <input
                value={fixName}
                onChange={(e) => setFixName(e.target.value)}
                placeholder="Ej. Plan móvil, Netflix"
                className="nv-input col-span-6 text-xs"
              />
              <input
                type="number"
                min={0.1}
                step={0.1}
                value={fixAmount}
                onChange={(e) => setFixAmount(e.target.value)}
                placeholder={exp.currency}
                className="nv-input col-span-3 text-xs font-mono-num"
              />
              <button type="submit" className="nv-btn-primary col-span-3 text-xs py-2">
                {editingFixedId ? "Guardar" : "+ Fijo"}
              </button>
            </form>

            <div className="space-y-2">
              {exp.fixedExpenses.map((fix) => {
                const isPaid = fix.paidMonths.includes(monthKey);
                return (
                  <div
                    key={fix.id}
                    className={`nv-subpanel px-3.5 py-3 flex items-center justify-between gap-2 ${
                      fix.paused ? "opacity-55" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{fix.name}</p>
                      <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
                        {formatMoney(fix.amount, exp.currency)} · {fix.paused ? "Pausado" : isPaid ? "Pagado" : "Pendiente"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateExpenses({
                            ...exp,
                            fixedExpenses: exp.fixedExpenses.map((f) => {
                              if (f.id !== fix.id) return f;
                              const paidMonths = isPaid
                                ? f.paidMonths.filter((m) => m !== monthKey)
                                : [...f.paidMonths, monthKey];
                              return { ...f, paidMonths };
                            }),
                          })
                        }
                        title={isPaid ? "Marcar pendiente" : "Marcar pagado este mes"}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 ${
                          isPaid
                            ? "bg-[var(--success-bg)] text-[var(--success)]"
                            : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]"
                        }`}
                      >
                        <Check className="w-3 h-3" />
                        {isPaid ? "Pagado" : "Pagar"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateExpenses({
                            ...exp,
                            fixedExpenses: exp.fixedExpenses.map((f) =>
                              f.id === fix.id ? { ...f, paused: !f.paused } : f
                            ),
                          })
                        }
                        title={fix.paused ? "Reanudar" : "Pausar"}
                        className="p-1.5 rounded-full text-[var(--text-soft)] hover:text-[var(--text)]"
                      >
                        {fix.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFixedId(fix.id);
                          setFixName(fix.name);
                          setFixCat(fix.category);
                          setFixAmount(String(fix.amount));
                        }}
                        className="p-1.5 rounded-full text-[var(--text-soft)] hover:text-[var(--text)]"
                        aria-label="Editar gasto fijo"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateExpenses({
                            ...exp,
                            fixedExpenses: exp.fixedExpenses.filter((f) => f.id !== fix.id),
                          })
                        }
                        className="p-1.5 rounded-full text-[var(--text-soft)] hover:text-[var(--danger)]"
                        aria-label="Eliminar gasto fijo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Me deben / Debo (Yape · Plin) */}
          <div className="nv-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-[var(--accent-text)]" />
                Me deben / Debo (Yape · Plin)
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="nv-subpanel p-3">
                <p className="text-[var(--text-muted)]">Me deben</p>
                <p className="text-base font-bold font-mono-num text-[var(--success)] mt-0.5">
                  +{formatMoney(meDebenTotal, exp.currency)}
                </p>
              </div>
              <div className="nv-subpanel p-3">
                <p className="text-[var(--text-muted)]">Debo</p>
                <p className="text-base font-bold font-mono-num text-[var(--danger)] mt-0.5">
                  -{formatMoney(deboTotal, exp.currency)}
                </p>
              </div>
            </div>

            <form onSubmit={handleAddDebt} className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={debtDir}
                  onChange={(e) => setDebtDir(e.target.value as "me_deben" | "debo")}
                  className="nv-input text-xs py-1.5"
                >
                  <option value="me_deben">Me deben</option>
                  <option value="debo">Debo</option>
                </select>
                <select
                  value={debtMethod}
                  onChange={(e) => setDebtMethod(e.target.value as "Yape" | "Plin" | "Efectivo")}
                  className="nv-input text-xs py-1.5"
                >
                  <option value="Yape">Yape</option>
                  <option value="Plin">Plin</option>
                  <option value="Efectivo">Efectivo</option>
                </select>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <input
                  value={debtPerson}
                  onChange={(e) => setDebtPerson(e.target.value)}
                  placeholder="Nombre"
                  className="nv-input col-span-5 text-xs py-1.5"
                />
                <input
                  value={debtConcept}
                  onChange={(e) => setDebtConcept(e.target.value)}
                  placeholder="Concepto"
                  className="nv-input col-span-4 text-xs py-1.5"
                />
                <input
                  type="number"
                  min={0.1}
                  step={0.1}
                  value={debtAmount}
                  onChange={(e) => setDebtAmount(e.target.value)}
                  placeholder={exp.currency}
                  className="nv-input col-span-3 text-xs py-1.5 font-mono-num"
                />
              </div>
              <button type="submit" className="nv-btn-secondary w-full py-2 text-xs font-semibold">
                + Registrar movimiento Yape / Plin
              </button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {exp.debts.map((dbt) => (
                <div
                  key={dbt.id}
                  className={`nv-subpanel px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                    dbt.paid ? "opacity-55" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <p className={`text-xs font-semibold truncate ${dbt.paid ? "line-through" : ""}`}>
                      {dbt.person} · {dbt.concept}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {dbt.direction === "me_deben" ? "Me debe" : "Le debo"} · {dbt.method} ·{" "}
                      <span className="font-mono-num font-semibold text-[var(--text)]">
                        {formatMoney(dbt.amount, exp.currency)}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateExpenses({
                          ...exp,
                          debts: exp.debts.map((d) =>
                            d.id === dbt.id ? { ...d, paid: !d.paid } : d
                          ),
                        })
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                        dbt.paid
                          ? "bg-[var(--success-bg)] text-[var(--success)]"
                          : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]"
                      }`}
                    >
                      {dbt.paid ? "Cobrado/Pagado" : "Pendiente"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateExpenses({
                          ...exp,
                          debts: exp.debts.filter((d) => d.id !== dbt.id),
                        })
                      }
                      className="text-[var(--text-soft)] hover:text-[var(--danger)]"
                      aria-label="Eliminar registro"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Gráfica comparativa de los últimos 6 meses */}
      <div className="nv-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[var(--accent-text)]" />
              Comparativa de gastos — Últimos 6 meses
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Suma total de gastos fijos + gastos diarios por mes.
            </p>
          </div>
          <span className="text-xs text-[var(--text-muted)] font-mono-num">
            Máximo: {formatMoney(sixMonthsData.maxVal, exp.currency)}
          </span>
        </div>

        <div className="grid grid-cols-6 gap-3 items-end h-52 pt-6 px-2">
          {sixMonthsData.list.map((m) => {
            const pct = Math.max(4, Math.round((m.total / sixMonthsData.maxVal) * 100));
            const isCurrent = m.month === monthKey;
            return (
              <div key={m.month} className="flex flex-col items-center gap-2 h-full justify-end">
                <span className="text-[11px] font-mono-num text-[var(--text-muted)] text-center">
                  {m.total > 0 ? `${exp.currency}${Math.round(m.total)}` : "0"}
                </span>
                <div className="w-full max-w-[54px] h-32 rounded-2xl bg-[var(--surface-alt)] flex items-end overflow-hidden p-1">
                  <div
                    className="w-full rounded-xl transition-all duration-300"
                    style={{
                      height: `${pct}%`,
                      backgroundColor: isCurrent ? "var(--accent)" : "var(--border-strong)",
                    }}
                  />
                </div>
                <span
                  className={`text-xs font-semibold ${
                    isCurrent ? "text-[var(--accent-text)]" : "text-[var(--text-muted)]"
                  }`}
                >
                  {m.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
        </div>
      )}
    </div>
  );
};
