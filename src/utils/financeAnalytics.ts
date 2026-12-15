import type { ExpenseCategory, ExpenseState, SavingsGoal } from "../types";

export interface FinancialHealthSummary {
  score: number;
  label: "Excelente" | "Saludable" | "Ajustado" | "En riesgo";
  tone: "ok" | "accent" | "warn" | "danger";
  totalBudget: number;
  savingsReserved: number;
  fixedTotal: number;
  dailyTotal: number;
  totalSpent: number;
  available: number;
  daysInMonth: number;
  daysElapsed: number;
  daysRemaining: number;
  dailyBurnRate: number;
  safeDailyBudget: number;
  projectedEndBalance: number;
  needsAmount: number;
  wantsAmount: number;
  savingsAmount: number;
  needsPct: number;
  wantsPct: number;
  savingsPct: number;
  categoryTotals: Record<ExpenseCategory, number>;
  topCategory: { category: ExpenseCategory; amount: number } | null;
  topVariableCategory: { category: ExpenseCategory; amount: number } | null;
  owedToMe: number;
  iOwe: number;
  alerts: Array<{
    id: string;
    severity: "danger" | "warn" | "ok" | "info";
    title: string;
    detail: string;
  }>;
}

const NEEDS_CATEGORIES: ExpenseCategory[] = [
  "Alimentación",
  "Transporte",
  "Universidad",
  "Salud",
];

const WANTS_CATEGORIES: ExpenseCategory[] = ["Ocio", "Otros"];

export function getMonthDayStats(monthKey: string): {
  daysInMonth: number;
  daysElapsed: number;
  daysRemaining: number;
  isCurrentMonth: boolean;
} {
  const [yStr, mStr] = monthKey.split("-");
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || new Date().getMonth() + 1;
  const daysInMonth = new Date(y, m, 0).getDate();
  const now = new Date();
  const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const isCurrentMonth = monthKey === currentKey;

  if (isCurrentMonth) {
    const todayDay = Math.min(daysInMonth, Math.max(1, now.getDate()));
    return {
      daysInMonth,
      daysElapsed: todayDay,
      daysRemaining: Math.max(1, daysInMonth - todayDay + 1),
      isCurrentMonth: true,
    };
  }

  if (monthKey < currentKey) {
    return { daysInMonth, daysElapsed: daysInMonth, daysRemaining: 1, isCurrentMonth: false };
  }

  return { daysInMonth, daysElapsed: 1, daysRemaining: daysInMonth, isCurrentMonth: false };
}

export function getGoalMetrics(goal: SavingsGoal, fallbackMonthly = 0) {
  const target = Math.max(1, goal.targetAmount);
  const saved = Math.max(0, goal.savedAmount);
  const remaining = Math.max(0, target - saved);
  const pct = Math.min(100, Math.round((saved / target) * 100));
  const completed = saved >= target;
  const monthlyPace = goal.monthlyContribution > 0 ? goal.monthlyContribution : fallbackMonthly;
  const monthsToGoal =
    completed ? 0 : monthlyPace > 0 ? Math.ceil(remaining / monthlyPace) : null;

  let requiredMonthlyForDeadline: number | null = null;
  let monthsUntilDeadline: number | null = null;
  if (goal.deadline && !completed) {
    const today = new Date();
    const dl = new Date(`${goal.deadline}T12:00:00`);
    const diffDays = Math.ceil((dl.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays > 0) {
      monthsUntilDeadline = Math.max(1, Math.ceil(diffDays / 30));
      requiredMonthlyForDeadline = Math.ceil(remaining / monthsUntilDeadline);
    } else {
      monthsUntilDeadline = 0;
      requiredMonthlyForDeadline = remaining;
    }
  }

  return {
    remaining,
    pct,
    completed,
    monthsToGoal,
    monthsUntilDeadline,
    requiredMonthlyForDeadline,
  };
}

export function computeFinancialHealth(
  exp: ExpenseState,
  monthKey: string,
  allCategories: ExpenseCategory[]
): FinancialHealthSummary {
  const monthCfg = exp.months[monthKey] ?? {
    baseBudget: 1200,
    extraIncomes: [],
    savingsReserved: 0,
  };

  const extraIncomeTotal = monthCfg.extraIncomes.reduce((s, i) => s + i.amount, 0);
  const totalBudget = monthCfg.baseBudget + extraIncomeTotal;
  const savingsReserved = monthCfg.savingsReserved || 0;

  const activeFixed = exp.fixedExpenses.filter((f) => !f.paused);
  const fixedTotal = activeFixed.reduce((s, f) => s + f.amount, 0);
  const monthDaily = exp.dailyExpenses.filter((d) => d.month === monthKey);
  const dailyTotal = monthDaily.reduce((s, d) => s + d.amount, 0);
  const totalSpent = fixedTotal + dailyTotal;
  const available = totalBudget - savingsReserved - totalSpent;

  const { daysInMonth, daysElapsed, daysRemaining } = getMonthDayStats(monthKey);
  const dailyBurnRate = dailyTotal / Math.max(1, daysElapsed);
  const projectedDailyTotal = dailyBurnRate * daysInMonth;
  const projectedEndBalance = totalBudget - savingsReserved - fixedTotal - projectedDailyTotal;
  const safeDailyBudget = Math.max(0, available / Math.max(1, daysRemaining));

  const categoryTotals = {} as Record<ExpenseCategory, number>;
  for (const cat of allCategories) categoryTotals[cat] = 0;
  for (const f of activeFixed) categoryTotals[f.category] = (categoryTotals[f.category] ?? 0) + f.amount;
  for (const d of monthDaily) categoryTotals[d.category] = (categoryTotals[d.category] ?? 0) + d.amount;

  const variableByCategory = {} as Record<ExpenseCategory, number>;
  for (const cat of allCategories) variableByCategory[cat] = 0;
  for (const d of monthDaily) {
    variableByCategory[d.category] = (variableByCategory[d.category] ?? 0) + d.amount;
  }

  const sortedAll = allCategories
    .map((c) => ({ category: c, amount: categoryTotals[c] || 0 }))
    .filter((x) => x.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const sortedVar = allCategories
    .map((c) => ({ category: c, amount: variableByCategory[c] || 0 }))
    .filter((x) => x.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const needsAmount = NEEDS_CATEGORIES.reduce((s, c) => s + (categoryTotals[c] || 0), 0);
  const wantsAmount = WANTS_CATEGORIES.reduce((s, c) => s + (categoryTotals[c] || 0), 0);
  const savingsAmount = savingsReserved;

  const denom = Math.max(1, totalBudget);
  const needsPct = Math.round((needsAmount / denom) * 100);
  const wantsPct = Math.round((wantsAmount / denom) * 100);
  const savingsPct = Math.round((savingsAmount / denom) * 100);

  const pendingDebts = exp.debts.filter((d) => !d.paid);
  const owedToMe = pendingDebts
    .filter((d) => d.direction === "me_deben")
    .reduce((s, d) => s + d.amount, 0);
  const iOwe = pendingDebts
    .filter((d) => d.direction === "debo")
    .reduce((s, d) => s + d.amount, 0);

  // Score calculation (0 - 100)
  let score = 62;
  if (totalBudget > 0) {
    // 1. Savings rate (up to +20 pts)
    if (savingsPct >= 20) score += 20;
    else if (savingsPct >= 12) score += 13;
    else if (savingsPct >= 5) score += 6;
    else score -= 8;

    // 2. Current available balance (+12 / -25 pts)
    const availRatio = available / totalBudget;
    if (available < 0) score -= 28;
    else if (availRatio >= 0.25) score += 12;
    else if (availRatio >= 0.1) score += 6;
    else score -= 6;

    // 3. End-of-month projection (+8 / -15 pts)
    if (projectedEndBalance >= 0) score += 8;
    else if (projectedEndBalance < -totalBudget * 0.15) score -= 16;
    else score -= 8;

    // 4. Wants / discretionary ratio
    if (wantsPct > 35) score -= 10;
    else if (wantsPct <= 25) score += 4;

    // 5. Category caps respected
    let exceededCaps = 0;
    for (const cat of allCategories) {
      const cap = exp.categoryCaps[cat];
      if (cap && cap > 0 && categoryTotals[cat] > cap) exceededCaps += 1;
    }
    score -= exceededCaps * 6;
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  let label: FinancialHealthSummary["label"] = "Saludable";
  let tone: FinancialHealthSummary["tone"] = "accent";
  if (score >= 80) {
    label = "Excelente";
    tone = "ok";
  } else if (score >= 60) {
    label = "Saludable";
    tone = "accent";
  } else if (score >= 40) {
    label = "Ajustado";
    tone = "warn";
  } else {
    label = "En riesgo";
    tone = "danger";
  }

  const cur = exp.currency;
  const fmt = (n: number) => `${cur} ${Math.abs(n).toFixed(2)}`;
  const alerts: FinancialHealthSummary["alerts"] = [];

  if (available < 0) {
    alerts.push({
      id: "deficit",
      severity: "danger",
      title: `Déficit actual de ${fmt(available)}`,
      detail: "Ya superaste tu presupuesto disponible del mes. Pausa gastos de ocio y revisa tus cobros pendientes.",
    });
  } else if (projectedEndBalance < 0) {
    alerts.push({
      id: "burn_warn",
      severity: "warn",
      title: `A este ritmo cerrarías con ${fmt(projectedEndBalance)} en rojo`,
      detail: `Tu gasto variable promedio es ${fmt(dailyBurnRate)}/día. Bájalo a ${fmt(safeDailyBudget)}/día para cerrar equilibrado.`,
    });
  } else {
    alerts.push({
      id: "pace_ok",
      severity: "ok",
      title: `Ritmo saludable: proyección +${fmt(projectedEndBalance)}`,
      detail: `Puedes gastar hasta ${fmt(safeDailyBudget)}/día el resto del mes sin tocar tu ahorro.`,
    });
  }

  if (savingsPct < 10 && totalBudget > 0) {
    const suggested = Math.round(totalBudget * 0.15);
    alerts.push({
      id: "low_savings",
      severity: "warn",
      title: `Ahorro mensual bajo (${savingsPct}%)`,
      detail: `Intenta apartar al menos 15% (${cur} ${suggested}) al iniciar el mes para alimentar tus metas.`,
    });
  }

  if (owedToMe > iOwe && owedToMe >= 15) {
    alerts.push({
      id: "yape_collect",
      severity: "info",
      title: `Tienes ${fmt(owedToMe)} por cobrar en Yape/Plin`,
      detail: `Cobrar esos pendientes sumaría ${fmt(owedToMe - iOwe)} netos directos a tu saldo o meta principal.`,
    });
  }

  const goals = exp.savingsGoals ?? [];
  const primaryGoal = goals.find((g) => g.savedAmount < g.targetAmount);
  if (primaryGoal && sortedVar[0] && sortedVar[0].amount >= 30) {
    const trimMonthly = Math.round(sortedVar[0].amount * 0.15);
    if (trimMonthly >= 5) {
      alerts.push({
        id: "goal_boost",
        severity: "info",
        title: `Recortar 15% en ${sortedVar[0].category} acelera "${primaryGoal.name}"`,
        detail: `Equivale a +${cur} ${trimMonthly} extra al mes directo a tu meta (${Math.round(
          ((primaryGoal.savedAmount + trimMonthly) / Math.max(1, primaryGoal.targetAmount)) * 100
        )}% proyectado).`,
      });
    }
  }

  return {
    score,
    label,
    tone,
    totalBudget,
    savingsReserved,
    fixedTotal,
    dailyTotal,
    totalSpent,
    available,
    daysInMonth,
    daysElapsed,
    daysRemaining,
    dailyBurnRate,
    safeDailyBudget,
    projectedEndBalance,
    needsAmount,
    wantsAmount,
    savingsAmount,
    needsPct,
    wantsPct,
    savingsPct,
    categoryTotals,
    topCategory: sortedAll[0] ?? null,
    topVariableCategory: sortedVar[0] ?? null,
    owedToMe,
    iOwe,
    alerts,
  };
}
