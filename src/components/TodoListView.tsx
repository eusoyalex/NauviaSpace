import React, { useMemo, useState } from "react";
import {
  Plus,
  Check,
  Star,
  Trash2,
  ChevronDown,
  ChevronRight,
  ListChecks,
  CheckCircle2,
  X,
} from "lucide-react";
import type { TodoItem } from "../types";
import { todayISO, uid } from "../utils/helpers";
import { IconTile, SectionDuotoneIcon } from "./NavIcons";

interface TodoListViewProps {
  todos: TodoItem[];
  lists: string[];
  onUpdateTodos: (next: TodoItem[]) => void;
  onUpdateLists: (next: string[]) => void;
}

export const TodoListView: React.FC<TodoListViewProps> = ({
  todos,
  lists,
  onUpdateTodos,
  onUpdateLists,
}) => {
  const [activeList, setActiveList] = useState<string>("Todas");
  const [newText, setNewText] = useState("");
  const [newTargetList, setNewTargetList] = useState<string>(lists[0] || "Hoy");
  const [newStarred, setNewStarred] = useState(false);

  // Add custom list inline
  const [addingList, setAddingList] = useState(false);
  const [newListName, setNewListName] = useState("");

  // Expanded details (note + sub-steps)
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [subStepDrafts, setSubStepDrafts] = useState<Record<string, string>>({});
  const [showCompleted, setShowCompleted] = useState(true);

  const visibleTodos = useMemo(() => {
    const filtered =
      activeList === "Todas"
        ? todos
        : activeList === "Destacados"
        ? todos.filter((t) => t.starred)
        : todos.filter((t) => t.list === activeList);

    return [...filtered].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (Boolean(a.starred) !== Boolean(b.starred)) return a.starred ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [todos, activeList]);

  const pendingTodos = useMemo(() => visibleTodos.filter((t) => !t.done), [visibleTodos]);
  const completedTodos = useMemo(() => visibleTodos.filter((t) => t.done), [visibleTodos]);

  const totalCount = visibleTodos.length;
  const doneCount = completedTodos.length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newText.trim();
    if (!cleaned) return;
    const target =
      activeList !== "Todas" && activeList !== "Destacados"
        ? activeList
        : newTargetList || lists[0] || "Hoy";

    const item: TodoItem = {
      id: uid("td"),
      text: cleaned,
      list: target,
      done: false,
      starred: activeList === "Destacados" ? true : newStarred,
      createdAt: todayISO(),
    };
    onUpdateTodos([item, ...todos]);
    setNewText("");
    setNewStarred(false);
  };

  const handleAddList = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newListName.trim();
    if (!cleaned) return;
    if (!lists.includes(cleaned)) {
      onUpdateLists([...lists, cleaned]);
    }
    setActiveList(cleaned);
    setNewTargetList(cleaned);
    setNewListName("");
    setAddingList(false);
  };

  const updateTodo = (id: string, updater: (item: TodoItem) => TodoItem) => {
    onUpdateTodos(todos.map((t) => (t.id === id ? updater(t) : t)));
  };

  const handleAddSubStep = (todoId: string) => {
    const draft = (subStepDrafts[todoId] || "").trim();
    if (!draft) return;
    updateTodo(todoId, (item) => ({
      ...item,
      subItems: [...(item.subItems ?? []), { id: uid("tds"), text: draft, done: false }],
    }));
    setSubStepDrafts((prev) => ({ ...prev, [todoId]: "" }));
  };

  const handleClearCompleted = () => {
    const visibleDoneIds = new Set(completedTodos.map((t) => t.id));
    onUpdateTodos(todos.filter((t) => !visibleDoneIds.has(t.id)));
  };

  const renderTodoRow = (item: TodoItem) => {
    const isExpanded = expandedId === item.id;
    const subItems = item.subItems ?? [];
    const subDone = subItems.filter((s) => s.done).length;

    return (
      <div key={item.id} className="py-3.5 first:pt-1 last:pb-1 space-y-2.5">
        <div className="flex items-start gap-3">
          {/* Circular tactile checkbox */}
          <button
            type="button"
            onClick={() => updateTodo(item.id, (t) => ({ ...t, done: !t.done }))}
            aria-label={item.done ? "Marcar como pendiente" : "Completar pendiente"}
            className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all cursor-pointer ${
              item.done
                ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]"
                : "border-[var(--border-strong)] hover:border-[var(--accent)]"
            }`}
          >
            {item.done && <Check className="w-3 h-3 stroke-[3]" />}
          </button>

          {/* Main text & quiet unboxed metadata */}
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setExpandedId(isExpanded ? null : item.id)}
              className="text-left w-full cursor-pointer group"
            >
              <p
                className={`text-sm leading-snug transition-colors ${
                  item.done
                    ? "line-through text-[var(--text-soft)]"
                    : "font-medium text-[var(--text)] group-hover:text-[var(--accent-text)]"
                }`}
              >
                {item.text}
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[var(--text-soft)]">
                <span>{item.list}</span>
                {subItems.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums inline-flex items-center gap-1">
                      <ListChecks className="w-3 h-3" />
                      {subDone}/{subItems.length} pasos
                    </span>
                  </>
                )}
                {item.note && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[240px]">{item.note}</span>
                  </>
                )}
              </div>
            </button>
          </div>

          {/* Right actions: Star, Expand, Delete */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => updateTodo(item.id, (t) => ({ ...t, starred: !t.starred }))}
              aria-label={item.starred ? "Quitar destacado" : "Destacar"}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                item.starred
                  ? "text-[var(--warning)] bg-[var(--warning-bg)]"
                  : "text-[var(--text-soft)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${item.starred ? "fill-current" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => setExpandedId(isExpanded ? null : item.id)}
              aria-label="Ver detalles y pasos"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-soft)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)] cursor-pointer"
            >
              {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onUpdateTodos(todos.filter((t) => t.id !== item.id))}
              aria-label="Eliminar"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-soft)] hover:text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Inline Expanded Details: Move list, Note, Sub-steps */}
        {isExpanded && (
          <div className="ml-8 nv-subpanel p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-[var(--text-soft)] mb-1">Nota rápida</label>
                <input
                  type="text"
                  value={item.note ?? ""}
                  onChange={(e) => updateTodo(item.id, (t) => ({ ...t, note: e.target.value }))}
                  placeholder="Añade un detalle o recordatorio..."
                  className="nv-input w-full text-xs py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-soft)] mb-1">Lista</label>
                <select
                  value={item.list}
                  onChange={(e) => updateTodo(item.id, (t) => ({ ...t, list: e.target.value }))}
                  className="nv-input w-full text-xs py-1.5"
                >
                  {lists.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Sub-steps checklist */}
            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">Sub-pasos</p>
              {subItems.map((sub) => (
                <div key={sub.id} className="flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      updateTodo(item.id, (t) => ({
                        ...t,
                        subItems: (t.subItems ?? []).map((s) =>
                          s.id === sub.id ? { ...s, done: !s.done } : s
                        ),
                      }))
                    }
                    className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
                  >
                    <span
                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        sub.done
                          ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]"
                          : "border-[var(--border-strong)]"
                      }`}
                    >
                      {sub.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                    <span className={sub.done ? "line-through text-[var(--text-soft)]" : "text-[var(--text)]"}>
                      {sub.text}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateTodo(item.id, (t) => ({
                        ...t,
                        subItems: (t.subItems ?? []).filter((s) => s.id !== sub.id),
                      }))
                    }
                    className="text-[var(--text-soft)] hover:text-[var(--danger)] cursor-pointer"
                    aria-label="Quitar paso"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={subStepDrafts[item.id] ?? ""}
                  onChange={(e) =>
                    setSubStepDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddSubStep(item.id);
                    }
                  }}
                  placeholder="+ Añadir sub-paso y pulsar Enter..."
                  className="bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-soft)] border-b border-[var(--border)] focus:border-[var(--accent)] outline-none py-1 flex-1"
                />
                {(subStepDrafts[item.id] || "").trim() && (
                  <button
                    type="button"
                    onClick={() => handleAddSubStep(item.id)}
                    className="text-xs font-semibold text-[var(--accent-text)] cursor-pointer"
                  >
                    Añadir
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
            Lista rápida personal (independiente de Tareas académicas) · {pendingTodos.length} pendiente(s)
          </p>
          <h1 className="text-2xl sm:text-[32px] font-bold tracking-tight leading-tight">
            To-Do List
          </h1>
        </div>

        {/* List Filter Tabs + Add Custom List */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="nv-segmented overflow-x-auto max-w-full">
            {["Todas", "Destacados", ...lists].map((listName) => {
              const active = activeList === listName;
              const count =
                listName === "Todas"
                  ? todos.filter((t) => !t.done).length
                  : listName === "Destacados"
                  ? todos.filter((t) => !t.done && t.starred).length
                  : todos.filter((t) => !t.done && t.list === listName).length;
              return (
                <button
                  key={listName}
                  type="button"
                  onClick={() => {
                    setActiveList(listName);
                    if (listName !== "Todas" && listName !== "Destacados") {
                      setNewTargetList(listName);
                    }
                  }}
                  className={`px-3 py-1.5 text-xs whitespace-nowrap inline-flex items-center gap-1.5 nv-seg-btn ${
                    active ? "nv-seg-btn-active" : ""
                  }`}
                >
                  <span>{listName}</span>
                  {count > 0 && (
                    <span className="font-mono-num text-[10px] text-[var(--text-soft)]">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {addingList ? (
            <form onSubmit={handleAddList} className="flex items-center gap-1.5">
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="Ej. Lecturas"
                autoFocus
                className="nv-input w-28 py-1.5 text-xs"
              />
              <button type="submit" className="nv-btn-primary px-3 py-1.5 text-xs cursor-pointer">
                Crear
              </button>
              <button
                type="button"
                onClick={() => setAddingList(false)}
                className="nv-btn-secondary px-2.5 py-1.5 text-xs cursor-pointer"
              >
                ×
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingList(true)}
              className="nv-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Lista
            </button>
          )}
        </div>
      </div>

      {/* Quick Capture Bar */}
      <form onSubmit={handleAddTodo} className="nv-card p-4 sm:p-5 flex flex-wrap items-center gap-2.5">
        <IconTile tone="accent" size="sm">
          <SectionDuotoneIcon section="todos" className="w-4 h-4" active />
        </IconTile>

        <input
          type="text"
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder={`Escribe un pendiente rápido${activeList !== "Todas" && activeList !== "Destacados" ? ` en ${activeList}` : ""} y pulsa Enter...`}
          className="nv-input flex-1 min-w-[200px]"
        />

        {(activeList === "Todas" || activeList === "Destacados") && (
          <select
            value={newTargetList}
            onChange={(e) => setNewTargetList(e.target.value)}
            className="nv-input text-xs py-2"
            aria-label="Lista destino"
          >
            {lists.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={() => setNewStarred((s) => !s)}
          title="Marcar como destacado"
          aria-label="Marcar como destacado"
          className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
            newStarred
              ? "bg-[var(--warning-bg)] border-transparent text-[var(--warning)]"
              : "nv-btn-secondary"
          }`}
        >
          <Star className={`w-4 h-4 ${newStarred ? "fill-current" : ""}`} />
        </button>

        <button
          type="submit"
          className="nv-btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Agregar
        </button>
      </form>

      {/* Progress & Active Checklist Sheet */}
      <div className="nv-card p-6 space-y-5">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--text)]">{activeList}</span>
              <span className="text-[var(--text-soft)]">·</span>
              <span className="text-[var(--text-muted)] tabular-nums">
                {doneCount} de {totalCount} completados ({progressPct}%)
              </span>
            </div>
            {completedTodos.length > 0 && (
              <button
                type="button"
                onClick={handleClearCompleted}
                className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors cursor-pointer"
              >
                Limpiar completados
              </button>
            )}
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--surface-alt)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Pending items */}
        {pendingTodos.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <div className="mx-auto w-fit">
              <IconTile tone="success" size="md">
                <CheckCircle2 className="w-5 h-5" />
              </IconTile>
            </div>
            <p className="text-sm font-semibold">
              {completedTodos.length > 0
                ? "¡Lista completada al 100%!"
                : `No hay pendientes en ${activeList}`}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Agrega cualquier recordatorio rápido en la barra superior para empezar.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {pendingTodos.map(renderTodoRow)}
          </div>
        )}

        {/* Completed items collapsible */}
        {completedTodos.length > 0 && (
          <div className="pt-4 border-t border-[var(--border)] space-y-2">
            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              {showCompleted ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              Completados ({completedTodos.length})
            </button>
            {showCompleted && (
              <div className="divide-y divide-[var(--border)] opacity-80">
                {completedTodos.map(renderTodoRow)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
