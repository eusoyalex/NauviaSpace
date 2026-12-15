import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  X,
  BookOpen,
  FileText,
  ListTodo,
  ListChecks,
  CalendarClock,
  Wallet,
  ArrowLeftRight,
  Cake,
  GraduationCap,
  Flag,
} from "lucide-react";
import type { AppState, SectionId } from "../types";
import { formatMoney, formatShortDate } from "../utils/helpers";
import { isSectionEnabled, normalizeWorkspaceConfig } from "../utils/workspaceConfig";

interface SearchResult {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  section: SectionId;
  courseId?: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface GlobalSearchModalProps {
  open: boolean;
  state: AppState;
  onClose: () => void;
  onNavigate: (section: SectionId, courseId?: string) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  state,
  onClose,
  onNavigate,
}) => {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const list: SearchResult[] = [];

    // Courses & Notes & Topics
    for (const c of state.courses) {
      if (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.professor.toLowerCase().includes(q)
      ) {
        list.push({
          id: `c_${c.id}`,
          category: "Curso",
          title: `${c.code} · ${c.name}`,
          subtitle: `${c.cycle} · ${c.credits} créditos${c.professor ? ` · ${c.professor}` : ""}`,
          section: "courses",
          courseId: c.id,
          icon: GraduationCap,
        });
      }
      if (c.notes && c.notes.toLowerCase().includes(q)) {
        list.push({
          id: `n_${c.id}`,
          category: "Apuntes",
          title: `Apuntes de ${c.code} · ${c.name}`,
          subtitle: c.notes.slice(0, 90),
          section: "courses",
          courseId: c.id,
          icon: FileText,
        });
      }
      for (const t of c.topics) {
        if (t.title.toLowerCase().includes(q) || t.block.toLowerCase().includes(q)) {
          list.push({
            id: `tp_${t.id}`,
            category: "Tema",
            title: t.title,
            subtitle: `${c.code} · Semana ${t.week} · ${t.block}`,
            section: "courses",
            courseId: c.id,
            icon: BookOpen,
          });
        }
      }
    }

    // Tasks
    for (const t of state.tasks) {
      if (t.title.toLowerCase().includes(q)) {
        list.push({
          id: `tk_${t.id}`,
          category: "Tarea",
          title: t.title,
          subtitle: `${t.done ? "Completada" : "Pendiente"}${t.dueDate ? ` · ${formatShortDate(t.dueDate)}` : ""}`,
          section: "tasks",
          icon: ListTodo,
        });
      }
    }

    // Personal To-Do List
    for (const td of state.todos ?? []) {
      if (
        td.text.toLowerCase().includes(q) ||
        td.list.toLowerCase().includes(q) ||
        (td.note || "").toLowerCase().includes(q)
      ) {
        list.push({
          id: `td_${td.id}`,
          category: `To-Do · ${td.list}`,
          title: td.text,
          subtitle: td.done ? "Completado" : td.note || "Pendiente",
          section: "todos",
          icon: ListChecks,
        });
      }
    }

    // Exams
    for (const ex of state.exams) {
      if (
        ex.title.toLowerCase().includes(q) ||
        ex.courseName.toLowerCase().includes(q) ||
        (ex.notes || "").toLowerCase().includes(q)
      ) {
        list.push({
          id: `ex_${ex.id}`,
          category: "Examen",
          title: ex.title,
          subtitle: `${ex.courseName} · ${formatShortDate(ex.date)}`,
          section: "exams",
          icon: CalendarClock,
        });
      }
    }

    // Daily & Fixed Expenses
    for (const d of state.expenses.dailyExpenses) {
      if (d.description.toLowerCase().includes(q) || d.category.toLowerCase().includes(q)) {
        list.push({
          id: `exp_${d.id}`,
          category: "Gasto",
          title: d.description,
          subtitle: `${d.category} · ${formatMoney(d.amount, state.expenses.currency)} · ${formatShortDate(d.date)}`,
          section: "expenses",
          icon: Wallet,
        });
      }
    }
    for (const f of state.expenses.fixedExpenses) {
      if (f.name.toLowerCase().includes(q)) {
        list.push({
          id: `fix_${f.id}`,
          category: "Gasto fijo",
          title: f.name,
          subtitle: `${formatMoney(f.amount, state.expenses.currency)} / mes`,
          section: "expenses",
          icon: Wallet,
        });
      }
    }

    // Debts
    for (const dbt of state.expenses.debts) {
      if (dbt.person.toLowerCase().includes(q) || dbt.concept.toLowerCase().includes(q)) {
        list.push({
          id: `dbt_${dbt.id}`,
          category: dbt.direction === "me_deben" ? "Me deben" : "Debo",
          title: `${dbt.person} · ${dbt.concept}`,
          subtitle: `${formatMoney(dbt.amount, state.expenses.currency)} · ${dbt.method} · ${dbt.paid ? "Saldado" : "Pendiente"}`,
          section: "expenses",
          icon: ArrowLeftRight,
        });
      }
    }

    // Birthdays
    for (const b of state.birthdays) {
      if (b.name.toLowerCase().includes(q)) {
        list.push({
          id: `bd_${b.id}`,
          category: "Cumpleaños",
          title: `${b.avatar} ${b.name}`,
          subtitle: formatShortDate(b.date),
          section: "birthdays",
          icon: Cake,
        });
      }
    }

    // Personal Goals & Projects
    for (const g of state.dailyKit?.personalGoals?.items ?? []) {
      const matchStep = g.steps.some((s) => s.title.toLowerCase().includes(q));
      if (
        g.title.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        (g.motivation || "").toLowerCase().includes(q) ||
        matchStep
      ) {
        const doneCount = g.steps.filter((s) => s.done).length;
        list.push({
          id: `pg_${g.id}`,
          category: "Meta / Proyecto",
          title: g.title,
          subtitle: `${g.category} · ${doneCount}/${g.steps.length} pasos${
            g.targetDate ? ` · ${formatShortDate(g.targetDate)}` : ""
          }`,
          section: "goals",
          icon: Flag,
        });
      }
    }

    const workspaceConfig = normalizeWorkspaceConfig(state.dailyKit?.workspaceConfig);
    return list
      .filter((r) => isSectionEnabled(workspaceConfig, r.section))
      .slice(0, 24);
  }, [query, state]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="nv-card w-full max-w-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[var(--border)]">
          <Search className="w-5 h-5 text-[var(--accent-text)] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar cursos, apuntes, temas, tareas, exámenes, gastos, deudas o cumpleaños..."
            className="bg-transparent w-full text-sm outline-none text-[var(--text)] placeholder:text-[var(--text-soft)]"
          />
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--surface-alt)]"
            aria-label="Cerrar buscador"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3">
          {!query.trim() ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)] space-y-1">
              <p className="font-medium">Buscador Global de Nauvia (Ctrl + K)</p>
              <p>Escribe cualquier palabra para buscar al instante en todo tu espacio.</p>
            </div>
          ) : results.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              No hay coincidencias para «{query}».
            </div>
          ) : (
            <div className="space-y-1">
              {results.map((r) => {
                const Icon = r.icon;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      onNavigate(r.section, r.courseId);
                      onClose();
                    }}
                    className="w-full px-3.5 py-2.5 rounded-2xl hover:bg-[var(--surface-alt)] flex items-center gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{r.title}</p>
                      <p className="text-xs text-[var(--text-muted)] truncate">{r.subtitle}</p>
                    </div>
                    <span className="text-[11px] font-medium text-[var(--text-soft)] shrink-0">
                      {r.category}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
