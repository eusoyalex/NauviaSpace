import React, { useMemo, useState } from "react";
import {
  Backpack,
  Check,
  CheckCircle2,
  ChevronDown,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { BackpackChecklistItem, ChecklistItemCategory, DailyKitState } from "../types";
import { todayISO, uid } from "../utils/helpers";
import { IconTile } from "./NavIcons";

interface TodayBackpackChecklistProps {
  dailyKit: DailyKitState;
  hasLabToday?: boolean;
  onUpdateDailyKit: (next: DailyKitState) => void;
}

const CATEGORIES: ChecklistItemCategory[] = ["Esencial", "Estudio", "Clima", "Gym"];

export const TodayBackpackChecklist: React.FC<TodayBackpackChecklistProps> = ({
  dailyKit,
  hasLabToday = false,
  onUpdateDailyKit,
}) => {
  const today = todayISO();
  const [expanded, setExpanded] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newCategory, setNewCategory] = useState<ChecklistItemCategory>("Esencial");

  const items = dailyKit.checklistItems ?? [];
  const doneIds = useMemo(
    () => new Set(dailyKit.checklistDoneByDate?.[today] ?? []),
    [dailyKit.checklistDoneByDate, today]
  );

  const doneCount = items.filter((item) => doneIds.has(item.id)).length;
  const totalCount = items.length;
  const allDone = totalCount > 0 && doneCount === totalCount;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const toggleItem = (id: string) => {
    const nextSet = new Set(doneIds);
    if (nextSet.has(id)) nextSet.delete(id);
    else nextSet.add(id);

    onUpdateDailyKit({
      ...dailyKit,
      checklistDoneByDate: {
        ...(dailyKit.checklistDoneByDate ?? {}),
        [today]: Array.from(nextSet),
      },
    });
  };

  const resetToday = () => {
    onUpdateDailyKit({
      ...dailyKit,
      checklistDoneByDate: {
        ...(dailyKit.checklistDoneByDate ?? {}),
        [today]: [],
      },
    });
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    const item: BackpackChecklistItem = {
      id: uid("chk"),
      label: newLabel.trim(),
      category: newCategory,
    };
    onUpdateDailyKit({
      ...dailyKit,
      checklistItems: [...items, item],
    });
    setNewLabel("");
  };

  const removeItem = (id: string) => {
    const nextDone = Array.from(doneIds).filter((x) => x !== id);
    onUpdateDailyKit({
      ...dailyKit,
      checklistItems: items.filter((i) => i.id !== id),
      checklistDoneByDate: {
        ...(dailyKit.checklistDoneByDate ?? {}),
        [today]: nextDone,
      },
    });
  };

  return (
    <section className="nv-card px-5 py-3.5 space-y-3">
      {/* Compact Strip (Always visible, zero clutter) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-3 min-w-0 text-left cursor-pointer flex-1"
        >
          <IconTile tone={allDone ? "success" : "accent"} size="sm">
            {allDone ? <CheckCircle2 className="w-4 h-4" /> : <Backpack className="w-4 h-4" />}
          </IconTile>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold">Checklist antes de salir</p>
              <span
                className={`text-[11px] font-mono-num font-semibold ${
                  allDone ? "text-[var(--success)]" : "text-[var(--text-muted)]"
                }`}
              >
                {allDone ? "¡Todo listo!" : `${doneCount}/${totalCount} listos`}
              </span>
              {hasLabToday && !allDone && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[var(--warning-bg)] text-[var(--warning)]">
                  Hoy tienes Lab
                </span>
              )}
            </div>
            <div className="h-1.5 w-full max-w-[220px] rounded-full bg-[var(--surface-alt)] overflow-hidden mt-1.5">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  allDone ? "bg-[var(--success)]" : "bg-[var(--accent)]"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="nv-btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          <span>{expanded ? "Ocultar" : "Revisar"}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              expanded ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      {/* Expandable Interactive Checklist */}
      {expanded && (
        <div className="pt-3 border-t border-[var(--border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-soft)]">
            <span>Se reinicia automáticamente cada mañana para que no olvides nada.</span>
            {doneCount > 0 && (
              <button
                type="button"
                onClick={resetToday}
                className="inline-flex items-center gap-1 font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Desmarcar todo
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-2">
              Agrega abajo las cosas esenciales que siempre llevas a la universidad.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {items.map((item) => {
                const checked = doneIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                      checked
                        ? "bg-[var(--success-bg)]/60 border-[var(--success)]/25"
                        : "bg-[var(--surface-alt)] border-[var(--border)]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleItem(item.id)}
                      className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
                    >
                      <span
                        className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? "bg-[var(--success)] border-[var(--success)] text-white"
                            : "border-[var(--border-strong)] bg-[var(--surface)]"
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span
                        className={`text-xs truncate ${
                          checked ? "line-through text-[var(--text-muted)]" : "font-medium"
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] text-[var(--text-soft)]">{item.category}</span>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        title="Quitar ítem"
                        className="p-1 rounded-md text-[var(--text-soft)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick Add New Backpack Item */}
          <form onSubmit={handleAddItem} className="flex flex-col sm:flex-row gap-2 pt-1">
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Agregar ítem (ej. Bloqueador, calculadora, bata de lab...)"
              className="nv-input flex-1 !py-1.5 text-xs"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as ChecklistItemCategory)}
              className="nv-input !py-1.5 text-xs sm:w-28"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar
            </button>
          </form>
        </div>
      )}
    </section>
  );
};
