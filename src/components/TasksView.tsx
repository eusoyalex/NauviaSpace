import React, { useMemo, useState } from "react";
import { Plus, Trash2, CheckSquare, Square, Search, Sparkles } from "lucide-react";
import type { Course, TaskItem } from "../types";
import { formatShortDate, todayISO, uid } from "../utils/helpers";

interface TasksViewProps {
  tasks: TaskItem[];
  courses: Course[];
  onUpdateTasks: (next: TaskItem[]) => void;
}

type TaskFilter = "todas" | "pendientes" | "vencidas" | "listas";

export const TasksView: React.FC<TasksViewProps> = ({ tasks, courses, onUpdateTasks }) => {
  const today = todayISO();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<TaskFilter>("pendientes");
  const [courseFilter, setCourseFilter] = useState("todos");

  const [title, setTitle] = useState("");
  const [courseId, setCourseId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<"alta" | "media" | "baja">("media");

  const filtered = useMemo(() => {
    return tasks
      .filter((t) => {
        if (filter === "pendientes" && t.done) return false;
        if (filter === "listas" && !t.done) return false;
        if (filter === "vencidas" && (t.done || !t.dueDate || t.dueDate >= today)) return false;
        if (courseFilter !== "todos" && (t.courseId || "general") !== courseFilter) return false;
        if (search.trim()) {
          return t.title.toLowerCase().includes(search.toLowerCase());
        }
        return true;
      })
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return (a.dueDate || "9999").localeCompare(b.dueDate || "9999");
      });
  }, [tasks, filter, courseFilter, search, today]);

  const completedCount = tasks.filter((t) => t.done).length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const item: TaskItem = {
      id: uid("tsk"),
      title: title.trim(),
      courseId: courseId || undefined,
      dueDate: dueDate || undefined,
      priority,
      done: false,
      createdAt: today,
    };
    onUpdateTasks([item, ...tasks]);
    setTitle("");
    setDueDate("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Tareas</h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5 tabular-nums">
            {tasks.filter((t) => !t.done).length} pendientes · {completedCount} completadas
          </p>
        </div>

        {completedCount > 0 && (
          <button
            type="button"
            onClick={() => onUpdateTasks(tasks.filter((t) => !t.done))}
            className="nv-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 self-start"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Limpiar completadas ({completedCount})
          </button>
        )}
      </div>

      {/* Add Task Form */}
      <form onSubmit={handleAdd} className="nv-card p-5 grid grid-cols-1 sm:grid-cols-12 gap-3">
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Nueva tarea o entregable..."
          className="nv-input sm:col-span-5 text-xs"
        />
        <select
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
          className="nv-input sm:col-span-3 text-xs"
        >
          <option value="">General (sin curso)</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="nv-input sm:col-span-2 text-xs tabular-nums"
        />
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as "alta" | "media" | "baja")}
          className="nv-input sm:col-span-1 text-xs"
        >
          <option value="alta">Alta</option>
          <option value="media">Media</option>
          <option value="baja">Baja</option>
        </select>
        <button type="submit" className="nv-btn-primary sm:col-span-1 py-2 text-xs inline-flex items-center justify-center">
          <Plus className="w-4 h-4" />
        </button>
      </form>

      {/* Search + Filters */}
      <div className="nv-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[var(--text-soft)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar tareas..."
              className="nv-input w-full pl-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="nv-segmented">
              {(
                [
                  { id: "todas", label: "Todas" },
                  { id: "pendientes", label: "Pendientes" },
                  { id: "vencidas", label: "Vencidas" },
                  { id: "listas", label: "Listas" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`px-3 py-1.5 text-xs nv-seg-btn ${
                    filter === f.id ? "nv-seg-btn-active" : ""
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="nv-input text-xs py-1.5"
            >
              <option value="todos">Todos los cursos</option>
              <option value="general">Generales</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)] py-8 text-center">
            No se encontraron tareas con los filtros actuales.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {filtered.map((task) => {
              const course = courses.find((c) => c.id === task.courseId);
              const overdue = !task.done && task.dueDate && task.dueDate < today;
              return (
                <div key={task.id} className="py-3.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTasks(
                        tasks.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t))
                      )
                    }
                    className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    {task.done ? (
                      <CheckSquare className="w-4 h-4 text-[var(--accent)] mt-0.5 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-[var(--text-soft)] mt-0.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className={`text-sm font-medium ${task.done ? "line-through text-[var(--text-soft)]" : ""}`}>
                        {task.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {course ? `${course.code} · ` : "General · "}
                        Prioridad {task.priority}
                        {task.dueDate ? ` · ${formatShortDate(task.dueDate)}` : ""}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    {overdue && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--danger-bg)] text-[var(--danger)]">
                        Vencida
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onUpdateTasks(tasks.filter((t) => t.id !== task.id))}
                      className="p-1.5 rounded-full text-[var(--text-soft)] hover:text-[var(--danger)]"
                      aria-label="Eliminar tarea"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
