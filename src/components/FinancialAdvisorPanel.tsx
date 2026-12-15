import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Info,
  Loader2,
  Send,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { ExpenseCategory, ExpenseState } from "../types";
import type { FinancialHealthSummary } from "../utils/financeAnalytics";
import { formatMoney } from "../utils/helpers";
import { IconTile } from "./NavIcons";

interface FinancialAdvisorPanelProps {
  exp: ExpenseState;
  selectedMonth: string;
  categories: ExpenseCategory[];
  health: FinancialHealthSummary;
  onJumpToGoals: () => void;
}

interface AdvisorReport {
  headline: string;
  diagnosis: string;
  quickAnswer: string;
  actionSteps: Array<{ title: string; detail: string; impact: string }>;
  goalStrategy: string;
  source: "gemini" | "local";
}

const QUICK_PROMPTS = [
  "Analiza mi mes actual y dime en qué recortar",
  "¿Cuánto puedo gastar este fin de semana sin descuadrar mi mes?",
  "¿Cómo acelero mis metas de ahorro con mi presupuesto actual?",
  "¿Cómo mejorar mi regla 50/30/20 como estudiante?",
];

export const FinancialAdvisorPanel: React.FC<FinancialAdvisorPanelProps> = ({
  exp,
  selectedMonth,
  categories,
  health,
  onJumpToGoals,
}) => {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<AdvisorReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cur = exp.currency;

  const requestAdvice = async (customQuestion?: string) => {
    const q = (customQuestion ?? question).trim();
    setLoading(true);
    setError(null);
    try {
      const payload = {
        currency: cur,
        month: selectedMonth,
        totalBudget: health.totalBudget,
        savingsReserved: health.savingsReserved,
        fixedTotal: health.fixedTotal,
        dailyTotal: health.dailyTotal,
        totalSpent: health.totalSpent,
        available: health.available,
        safeDailyBudget: health.safeDailyBudget,
        projectedEndBalance: health.projectedEndBalance,
        daysElapsed: health.daysElapsed,
        daysRemaining: health.daysRemaining,
        healthScore: health.score,
        categoryBreakdown: categories
          .map((cat) => ({
            category: cat,
            amount: health.categoryTotals[cat] || 0,
            cap: exp.categoryCaps[cat] ?? null,
          }))
          .filter((c) => c.amount > 0 || c.cap !== null),
        debts: {
          owedToMe: health.owedToMe,
          iOwe: health.iOwe,
        },
        goals: (exp.savingsGoals ?? []).map((g) => ({
          name: g.name,
          savedAmount: g.savedAmount,
          targetAmount: g.targetAmount,
          monthlyContribution: g.monthlyContribution,
          deadline: g.deadline,
        })),
        question: q,
      };

      const res = await fetch("/api/financial-advice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error("No se pudo conectar con el asesor financiero.");
      }

      const json = (await res.json()) as { data?: AdvisorReport };
      if (!json.data) throw new Error("Respuesta vacía del asesor.");
      setReport(json.data);
      if (customQuestion) setQuestion(customQuestion);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ocurrió un error al analizar tus finanzas.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    requestAdvice(question);
  };

  const iconTone: "success" | "accent" | "warning" | "danger" =
    health.tone === "ok"
      ? "success"
      : health.tone === "accent"
        ? "accent"
        : health.tone === "warn"
          ? "warning"
          : "danger";

  const scoreColorClass =
    health.tone === "ok"
      ? "text-[var(--success)]"
      : health.tone === "accent"
        ? "text-[var(--accent-text)]"
        : health.tone === "warn"
          ? "text-[var(--warning)]"
          : "text-[var(--danger)]";

  const scoreBarClass =
    health.tone === "ok"
      ? "bg-[var(--success)]"
      : health.tone === "accent"
        ? "bg-[var(--accent)]"
        : health.tone === "warn"
          ? "bg-[var(--warning)]"
          : "bg-[var(--danger)]";

  const rules503020 = [
    {
      label: "Necesidades",
      target: 50,
      actual: health.needsPct,
      amount: health.needsAmount,
      hint: "Comida, transporte, U y salud",
      barClass: health.needsPct > 60 ? "bg-[var(--warning)]" : "bg-[var(--accent)]",
    },
    {
      label: "Gustos y ocio",
      target: 30,
      actual: health.wantsPct,
      amount: health.wantsAmount,
      hint: "Salidas, suscripciones y otros",
      barClass: health.wantsPct > 32 ? "bg-[var(--danger)]" : "bg-[var(--accent-text)]",
    },
    {
      label: "Ahorro y metas",
      target: 20,
      actual: health.savingsPct,
      amount: health.savingsAmount,
      hint: "Apartado mensual para tus metas",
      barClass: health.savingsPct >= 15 ? "bg-[var(--success)]" : "bg-[var(--warning)]",
    },
  ];

  return (
    <div className="space-y-5">
      {/* Row 1: Live Financial Health Score + 50/30/20 Student Rule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 nv-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <IconTile tone={iconTone} size="sm">
                <Compass className="w-4 h-4" />
              </IconTile>
              <div>
                <div className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                  Salud financiera del mes
                </div>
                <div className={`text-sm font-bold ${scoreColorClass}`}>{health.label}</div>
              </div>
            </div>
            <div className="text-right">
              <span className={`text-3xl font-extrabold font-mono-num ${scoreColorClass}`}>
                {health.score}
              </span>
              <span className="text-xs text-[var(--text-soft)] font-mono-num">/100</span>
            </div>
          </div>

          <div className="h-2 rounded-full bg-[var(--surface-alt)] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${scoreBarClass}`}
              style={{ width: `${health.score}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[var(--border)]">
            <div>
              <div className="text-[10px] text-[var(--text-soft)] uppercase">Tope hoy</div>
              <div className="text-sm font-bold font-mono-num mt-0.5">
                {formatMoney(health.safeDailyBudget, cur)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--text-soft)] uppercase">Ritmo diario</div>
              <div className="text-sm font-bold font-mono-num mt-0.5">
                {formatMoney(health.dailyBurnRate, cur)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--text-soft)] uppercase">Cierre est.</div>
              <div
                className={`text-sm font-bold font-mono-num mt-0.5 flex items-center gap-0.5 ${
                  health.projectedEndBalance >= 0
                    ? "text-[var(--success)]"
                    : "text-[var(--danger)]"
                }`}
              >
                {health.projectedEndBalance >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {health.projectedEndBalance >= 0 ? "+" : "-"}
                  {formatMoney(Math.abs(health.projectedEndBalance), cur)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 50 / 30 / 20 Student Rule */}
        <div className="lg:col-span-7 nv-card p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold">Distribución 50 / 30 / 20</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Compara tus gastos actuales frente al balance ideal para estudiantes
              </div>
            </div>
            <span className="text-[11px] font-mono-num text-[var(--text-soft)]">
              Base: {formatMoney(health.totalBudget, cur)}
            </span>
          </div>

          <div className="space-y-3">
            {rules503020.map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold">{item.label}</span>
                    <span className="text-[11px] text-[var(--text-soft)] hidden sm:inline truncate">
                      · {item.hint}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono-num">
                    <span className="text-[var(--text-muted)]">
                      {formatMoney(item.amount, cur)}
                    </span>
                    <span className="font-bold w-10 text-right">{item.actual}%</span>
                    <span className="text-[10px] text-[var(--text-soft)] w-14 text-right">
                      (ideal {item.target}%)
                    </span>
                  </div>
                </div>
                <div className="relative h-2 rounded-full bg-[var(--surface-alt)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${item.barClass}`}
                    style={{ width: `${Math.min(100, item.actual)}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[var(--text)] opacity-45"
                    style={{ left: `${item.target}%` }}
                    title={`Meta ideal: ${item.target}%`}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Instant Automatic Insights */}
      <div className="nv-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Diagnóstico automático en tiempo real
          </div>
          <button
            type="button"
            onClick={onJumpToGoals}
            className="text-xs font-semibold text-[var(--accent-text)] hover:underline flex items-center gap-1"
          >
            Ver metas de ahorro
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {health.alerts.map((al) => {
            const Icon =
              al.severity === "danger" || al.severity === "warn"
                ? AlertTriangle
                : al.severity === "ok"
                  ? CheckCircle2
                  : Info;
            const toneClass =
              al.severity === "danger"
                ? "text-[var(--danger)]"
                : al.severity === "warn"
                  ? "text-[var(--warning)]"
                  : al.severity === "ok"
                    ? "text-[var(--success)]"
                    : "text-[var(--accent-text)]";

            return (
              <div key={al.id} className="nv-subpanel p-3.5 flex items-start gap-2.5">
                <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${toneClass}`} />
                <div className="min-w-0">
                  <div className="text-xs font-bold">{al.title}</div>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    {al.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Row 3: Interactive Personal Financial Advisor */}
      <div className="nv-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <IconTile tone="accent" size="sm">
              <Sparkles className="w-4 h-4" />
            </IconTile>
            <div>
              <h3 className="text-sm font-bold">Asesor Financiero Personal</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Analiza tus gastos reales del mes, tus metas y responde dudas concretas en {cur}.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => requestAdvice("")}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-60 flex items-center gap-1.5 transition-opacity"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {loading ? "Analizando..." : "Generar plan del mes"}
          </button>
        </div>

        {/* Question Form */}
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={`Ej. "¿Me alcanza para gastar ${cur} 70 este sábado sin afectar mi ahorro?"`}
            className="nv-input flex-1"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-alt)] border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent-text)] disabled:opacity-60 flex items-center justify-center gap-1.5 shrink-0 transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            Preguntar
          </button>
        </form>

        {/* Quick Prompts */}
        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => requestAdvice(prompt)}
              className="px-3 py-1.5 rounded-xl text-[11px] font-medium bg-[var(--surface-alt)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--accent)] transition-colors text-left"
            >
              {prompt}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[var(--danger-bg)] text-xs text-[var(--danger)]">
            {error}
          </div>
        )}

        {/* Structured Advisor Report */}
        {report && (
          <div className="pt-4 border-t border-[var(--border)] space-y-4">
            <div className="nv-subpanel p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold">{report.headline}</div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                  {report.source === "gemini" ? "Análisis IA" : "Análisis local"}
                </span>
              </div>
              {report.quickAnswer && report.quickAnswer !== report.diagnosis && (
                <p className="text-xs font-medium leading-relaxed">{report.quickAnswer}</p>
              )}
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">{report.diagnosis}</p>
            </div>

            {report.actionSteps.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-soft)]">
                  Plan de acción recomendado
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {report.actionSteps.map((step, idx) => (
                    <div
                      key={`${step.title}-${idx}`}
                      className="nv-subpanel p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div>
                        <div className="text-xs font-bold">
                          {idx + 1}. {step.title}
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-relaxed">
                          {step.detail}
                        </p>
                      </div>
                      <div className="text-[11px] font-semibold font-mono-num text-[var(--success)] pt-2 border-t border-[var(--border)]">
                        {step.impact}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {report.goalStrategy && (
              <div className="nv-subpanel p-3.5 flex items-start gap-2.5">
                <Target className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Estrategia para tus metas
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    {report.goalStrategy}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
