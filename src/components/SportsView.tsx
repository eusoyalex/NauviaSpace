import React, { useMemo, useState } from "react";
import {
  Flame,
  Trophy,
  Clock,
  CalendarDays,
  Plus,
  Check,
  X,
  Trash2,
  MapPin,
  Pencil,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import type { SportActivity, SportScheduleSlot, SportsState } from "../types";
import {
  addDaysISO,
  DAY_NAMES,
  DAY_SHORT,
  formatShortDate,
  getStartOfWeekISO,
  getWeekdayNumber,
  todayISO,
  uid,
} from "../utils/helpers";
import { computeGlobalSportsSummary, computeSportStats } from "../utils/sports";
import { IconTile } from "./NavIcons";

interface SportsViewProps {
  sports: SportsState;
  onUpdateSports: (next: SportsState) => void;
}

const SPORT_CATEGORIES = [
  "Equipo",
  "Individual",
  "Acuático",
  "Raqueta",
  "Combate",
  "Atletismo",
  "Otro",
] as const;

const SPORT_COLORS = [
  "#16a34a",
  "#0284c7",
  "#ea580c",
  "#9333ea",
  "#e11d48",
  "#0d9488",
  "#ca8a04",
] as const;

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export const SportsView: React.FC<SportsViewProps> = ({ sports, onUpdateSports }) => {
  const today = todayISO();
  const weekStart = getStartOfWeekISO(today);

  // Create / edit sport form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("Equipo");
  const [color, setColor] = useState<string>(SPORT_COLORS[0]);
  const [place, setPlace] = useState("");
  const [selectedDays, setSelectedDays] = useState<number[]>([2, 4]);
  const [defaultStart, setDefaultStart] = useState("18:00");
  const [defaultEnd, setDefaultEnd] = useState("19:30");

  // Inline "+ Agregar horario" state per sport card
  const [addingSlotFor, setAddingSlotFor] = useState<string | null>(null);
  const [slotDay, setSlotDay] = useState<number>(1);
  const [slotStart, setSlotStart] = useState("18:00");
  const [slotEnd, setSlotEnd] = useState("19:30");
  const [slotPlace, setSlotPlace] = useState("");

  const activities = sports.activities ?? [];

  const summary = useMemo(
    () => computeGlobalSportsSummary(activities, today),
    [activities, today]
  );

  // Current week Mon..Sun dates
  const weekDays = useMemo(() => {
    return WEEKDAYS.map((wd, idx) => {
      const iso = addDaysISO(weekStart, idx);
      const isToday = iso === today;
      const isFuture = iso > today;
      const items: Array<{
        activity: SportActivity;
        slot: SportScheduleSlot;
        status?: "attended" | "missed";
      }> = [];

      for (const act of activities) {
        for (const sl of act.schedule ?? []) {
          if (sl.day === wd) {
            items.push({
              activity: act,
              slot: sl,
              status: act.attendanceByDate?.[iso],
            });
          }
        }
      }
      items.sort((a, b) => a.slot.start.localeCompare(b.slot.start));
      return { wd, iso, isToday, isFuture, items };
    });
  }, [activities, weekStart, today]);

  const openCreateForm = () => {
    setEditingId(null);
    setName("");
    setCategory("Equipo");
    setColor(SPORT_COLORS[activities.length % SPORT_COLORS.length]);
    setPlace("");
    setSelectedDays([2, 4]);
    setDefaultStart("18:00");
    setDefaultEnd("19:30");
    setFormOpen(true);
  };

  const openEditForm = (act: SportActivity) => {
    setEditingId(act.id);
    setName(act.name);
    setCategory(act.category || "Equipo");
    setColor(act.color || SPORT_COLORS[0]);
    setPlace(act.place || "");
    const existingDays = Array.from(new Set((act.schedule ?? []).map((s) => s.day)));
    setSelectedDays(existingDays.length > 0 ? existingDays : [2, 4]);
    setDefaultStart(act.schedule?.[0]?.start || "18:00");
    setDefaultEnd(act.schedule?.[0]?.end || "19:30");
    setFormOpen(true);
  };

  const toggleDaySelection = (day: number) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  };

  const handleSaveSport = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;

    if (editingId) {
      const updated = activities.map((act) => {
        if (act.id !== editingId) return act;
        return {
          ...act,
          name: cleanName,
          category,
          color,
          place: place.trim() || undefined,
        };
      });
      onUpdateSports({ activities: updated });
    } else {
      const slots: SportScheduleSlot[] = selectedDays.map((day) => ({
        id: uid("sps"),
        day,
        start: defaultStart || "18:00",
        end: defaultEnd || "19:30",
        place: place.trim() || undefined,
      }));
      const created: SportActivity = {
        id: uid("spt"),
        name: cleanName,
        category,
        color,
        place: place.trim() || undefined,
        schedule: slots,
        attendanceByDate: {},
      };
      onUpdateSports({ activities: [created, ...activities] });
    }

    setFormOpen(false);
    setEditingId(null);
  };

  const handleDeleteSport = (id: string) => {
    onUpdateSports({ activities: activities.filter((a) => a.id !== id) });
  };

  const handleSetAttendance = (
    sportId: string,
    dateISO: string,
    status: "attended" | "missed" | null
  ) => {
    onUpdateSports({
      activities: activities.map((act) => {
        if (act.id !== sportId) return act;
        const nextMap = { ...(act.attendanceByDate ?? {}) };
        if (status === null) {
          delete nextMap[dateISO];
        } else {
          nextMap[dateISO] = status;
        }
        return { ...act, attendanceByDate: nextMap };
      }),
    });
  };

  const handleAddSlot = (sportId: string) => {
    onUpdateSports({
      activities: activities.map((act) => {
        if (act.id !== sportId) return act;
        const newSlot: SportScheduleSlot = {
          id: uid("sps"),
          day: slotDay,
          start: slotStart || "18:00",
          end: slotEnd || "19:30",
          place: slotPlace.trim() || act.place || undefined,
        };
        const nextSchedule = [...(act.schedule ?? []), newSlot].sort((a, b) =>
          a.day !== b.day ? a.day - b.day : a.start.localeCompare(b.start)
        );
        return { ...act, schedule: nextSchedule };
      }),
    });
    setAddingSlotFor(null);
    setSlotPlace("");
  };

  const handleRemoveSlot = (sportId: string, slotId: string) => {
    onUpdateSports({
      activities: activities.map((act) =>
        act.id === sportId
          ? { ...act, schedule: (act.schedule ?? []).filter((s) => s.id !== slotId) }
          : act
      ),
    });
  };

  // Last 14 days for visual mini streak strip
  const last14Days = useMemo(() => {
    const arr: Array<{ iso: string; wd: number }> = [];
    for (let offset = -13; offset <= 0; offset++) {
      const iso = addDaysISO(today, offset);
      arr.push({ iso, wd: getWeekdayNumber(iso) });
    }
    return arr;
  }, [today]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Vida diaria · Disciplina deportiva independiente de Cuerpo
          </p>
          <h1 className="text-2xl sm:text-[32px] font-bold tracking-tight leading-tight">
            Deporte
          </h1>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="nv-btn-primary px-4 py-2.5 text-xs inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nuevo deporte
        </button>
      </div>

      {/* Create / Edit Sport Form */}
      {formOpen && (
        <form onSubmit={handleSaveSport} className="nv-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">
              {editingId ? "Editar deporte" : "Agregar deporte y horario"}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="w-8 h-8 rounded-full hover:bg-[var(--surface-alt)] flex items-center justify-center text-[var(--text-muted)] cursor-pointer"
              aria-label="Cerrar formulario"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Deporte</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Fútbol, Natación, Vóley, Tenis..."
                className="nv-input w-full text-sm"
                required
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Categoría</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="nv-input w-full text-sm"
              >
                {SPORT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Lugar / Cancha (opcional)
              </label>
              <input
                value={place}
                onChange={(e) => setPlace(e.target.value)}
                placeholder="Ej. Polideportivo campus"
                className="nv-input w-full text-sm"
              />
            </div>
          </div>

          {!editingId && (
            <div className="nv-subpanel p-4 space-y-3">
              <p className="text-xs font-semibold">Días y horario inicial</p>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((day) => {
                  const active = selectedDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDaySelection(day)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {DAY_SHORT[day]}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 sm:w-80 gap-3">
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">Inicio</label>
                  <input
                    type="time"
                    value={defaultStart}
                    onChange={(e) => setDefaultStart(e.target.value)}
                    className="nv-input w-full text-xs font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">Fin</label>
                  <input
                    type="time"
                    value={defaultEnd}
                    onChange={(e) => setDefaultEnd(e.target.value)}
                    className="nv-input w-full text-xs font-mono-num"
                  />
                </div>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Luego podrás agregar o cambiar horarios distintos para cada día directamente en la tarjeta.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--text-muted)]">Color:</span>
              {SPORT_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  className={`w-6 h-6 rounded-full transition-transform cursor-pointer ${
                    color === swatch ? "scale-110 ring-2 ring-offset-2 ring-[var(--accent)]" : ""
                  }`}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Color ${swatch}`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="nv-btn-secondary px-4 py-2 text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button type="submit" className="nv-btn-primary px-5 py-2 text-xs cursor-pointer">
                {editingId ? "Guardar cambios" : "Crear deporte"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nv-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Racha de asistencia</span>
            <IconTile tone={summary.currentStreak > 0 ? "warning" : "neutral"} size="sm">
              <Flame className="w-4 h-4" />
            </IconTile>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono-num tracking-tight">
            {summary.currentStreak}
            <span className="text-xs font-normal text-[var(--text-muted)] ml-1.5">
              {summary.currentStreak === 1 ? "sesión" : "seguidas"}
            </span>
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Mejor racha: <strong className="text-[var(--text)]">{summary.bestStreak}</strong> sesiones
          </p>
        </div>

        <div className="nv-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Asistencia (30 días)</span>
            <IconTile tone="success" size="sm">
              <Trophy className="w-4 h-4" />
            </IconTile>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono-num tracking-tight">
            {summary.attendanceRatePct}%
          </p>
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-[var(--surface-alt)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--success)] transition-all"
                style={{ width: `${summary.attendanceRatePct}%` }}
              />
            </div>
            <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
              {summary.attended30d} / {summary.scheduled30d} prácticas
            </p>
          </div>
        </div>

        <div className="nv-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Esta semana</span>
            <IconTile tone="accent" size="sm">
              <Clock className="w-4 h-4" />
            </IconTile>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono-num tracking-tight">
            {summary.weeklyHours}
            <span className="text-xs font-normal text-[var(--text-muted)] ml-1">h</span>
          </p>
          <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
            {summary.weeklyAttendedCount} de {summary.weeklyScheduledCount} días cumplidos
          </p>
        </div>

        <div className="nv-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Próxima práctica</span>
            <IconTile tone="accent" size="sm">
              <CalendarDays className="w-4 h-4" />
            </IconTile>
          </div>
          {summary.nextSession ? (
            <>
              <p className="text-sm font-bold leading-snug truncate flex items-center gap-1.5 pt-0.5">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: summary.nextSession.color }}
                />
                {summary.nextSession.sportName}
              </p>
              <p className="text-xs font-semibold font-mono-num text-[var(--accent-text)]">
                {summary.nextSession.label}
              </p>
              {summary.nextSession.place && (
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  {summary.nextSession.place}
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-[var(--text-muted)] pt-1">
              Agrega días y horas a tu deporte para ver tu próximo entrenamiento.
            </p>
          )}
        </div>
      </div>

      {/* Weekly Schedule & 1-Click Attendance Board */}
      <section className="nv-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">Horario semanal y asistencia</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Marca tu asistencia en cada práctica para mantener viva tu racha.
            </p>
          </div>
          <span className="text-[11px] font-mono-num text-[var(--text-soft)]">
            Semana del {formatShortDate(weekStart)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
          {weekDays.map(({ wd, iso, isToday, isFuture, items }) => (
            <div
              key={iso}
              className={`p-3 rounded-2xl border flex flex-col gap-2 min-h-[116px] ${
                isToday
                  ? "bg-[var(--accent-soft)]/50 border-[var(--accent)]/40"
                  : "bg-[var(--surface-alt)]/55 border-[var(--border)]"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`text-xs font-bold ${
                    isToday ? "text-[var(--accent-text)]" : "text-[var(--text)]"
                  }`}
                >
                  {DAY_SHORT[wd]}
                </span>
                <span className="text-[10px] font-mono-num text-[var(--text-soft)]">
                  {iso.slice(8, 10)}
                </span>
              </div>

              {items.length === 0 ? (
                <p className="text-[11px] text-[var(--text-soft)] my-auto text-center py-2">
                  Descanso
                </p>
              ) : (
                <div className="space-y-2">
                  {items.map(({ activity, slot, status }) => (
                    <div
                      key={`${activity.id}_${slot.id}`}
                      className="p-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1.5"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: activity.color }}
                        />
                        <p className="text-[11px] font-bold truncate">{activity.name}</p>
                      </div>
                      <p className="text-[10px] font-mono-num text-[var(--text-muted)]">
                        {slot.start}–{slot.end}
                      </p>

                      {!isFuture && (
                        <div className="flex items-center gap-1 pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleSetAttendance(
                                activity.id,
                                iso,
                                status === "attended" ? null : "attended"
                              )
                            }
                            className={`flex-1 py-1 rounded-lg text-[10px] font-semibold inline-flex items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                              status === "attended"
                                ? "bg-[var(--success)] text-white"
                                : "bg-[var(--surface-alt)] text-[var(--text-muted)] hover:text-[var(--success)]"
                            }`}
                            title="Marcar asistencia"
                          >
                            <Check className="w-3 h-3" />
                            Fui
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleSetAttendance(
                                activity.id,
                                iso,
                                status === "missed" ? null : "missed"
                              )
                            }
                            className={`px-1.5 py-1 rounded-lg text-[10px] font-semibold inline-flex items-center justify-center transition-colors cursor-pointer ${
                              status === "missed"
                                ? "bg-[var(--danger)] text-white"
                                : "bg-[var(--surface-alt)] text-[var(--text-soft)] hover:text-[var(--danger)]"
                            }`}
                            title="Marcar inasistencia"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Sports Cards List */}
      {activities.length === 0 ? (
        <div className="nv-card p-12 text-center space-y-3">
          <Trophy className="w-9 h-9 mx-auto text-[var(--text-soft)]" />
          <div className="space-y-1">
            <p className="text-base font-bold">Aún no registras ningún deporte</p>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              Agrega tu deporte favorito (fútbol, vóley, natación, básquet, tenis, artes marciales...)
              con sus días y horarios para llevar tu racha de asistencia aparte de Cuerpo.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateForm}
            className="nv-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Agregar mi primer deporte
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {activities.map((act) => {
            const st = computeSportStats(act, today);
            const todayStatus = act.attendanceByDate?.[today];
            const scheduledDaySet = new Set((act.schedule ?? []).map((s) => s.day));
            const sortedSchedule = [...(act.schedule ?? [])].sort((a, b) =>
              a.day !== b.day ? a.day - b.day : a.start.localeCompare(b.start)
            );

            return (
              <div key={act.id} className="nv-card p-5 sm:p-6 space-y-4">
                {/* Sport Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: act.color }}
                      />
                      <h3 className="text-lg font-bold tracking-tight truncate">{act.name}</h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--surface-alt)] text-[var(--text-muted)]">
                        {act.category}
                      </span>
                    </div>
                    {act.place && (
                      <p className="text-xs text-[var(--text-muted)] flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{act.place}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(act)}
                      className="w-8 h-8 rounded-full hover:bg-[var(--surface-alt)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      title="Editar deporte"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSport(act.id)}
                      className="w-8 h-8 rounded-full hover:bg-[var(--danger-bg)] flex items-center justify-center text-[var(--text-soft)] hover:text-[var(--danger)] cursor-pointer"
                      title="Eliminar deporte"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Individual Streak & Today Check-in Strip */}
                <div className="nv-subpanel p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <Flame
                        className="w-4 h-4"
                        style={{
                          color: st.currentStreak > 0 ? "var(--warning)" : "var(--text-soft)",
                        }}
                      />
                      <span className="text-sm font-bold font-mono-num">
                        {st.currentStreak}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">en racha</span>
                    </div>
                    <span className="text-[var(--border-strong)]">·</span>
                    <span className="text-xs text-[var(--text-muted)] font-mono-num">
                      {st.attendanceRatePct}% (30d)
                    </span>
                    <span className="text-[var(--border-strong)] hidden sm:inline">·</span>
                    <span className="text-xs text-[var(--text-muted)] font-mono-num hidden sm:inline">
                      Récord {st.bestStreak}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleSetAttendance(
                          act.id,
                          today,
                          todayStatus === "attended" ? null : "attended"
                        )
                      }
                      className={`px-3 py-1.5 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        todayStatus === "attended"
                          ? "bg-[var(--success)] text-white border border-transparent"
                          : "nv-btn-secondary hover:border-[var(--success)]"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Asistí hoy
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleSetAttendance(
                          act.id,
                          today,
                          todayStatus === "missed" ? null : "missed"
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                        todayStatus === "missed"
                          ? "bg-[var(--danger)] text-white border border-transparent"
                          : "nv-btn-secondary text-[var(--text-muted)] hover:border-[var(--danger)]"
                      }`}
                      title="Marcar que no pude ir hoy"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Falté
                    </button>
                  </div>
                </div>

                {/* Days & Hours Schedule */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--text-muted)]">
                      Días y horarios ({sortedSchedule.length})
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingSlotFor(addingSlotFor === act.id ? null : act.id);
                        setSlotPlace(act.place || "");
                      }}
                      className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Agregar horario
                    </button>
                  </div>

                  {sortedSchedule.length === 0 ? (
                    <p className="text-xs text-[var(--text-soft)]">
                      Sin días configurados. Agrega al menos un día y hora para llevar tu racha automática.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {sortedSchedule.map((sl) => (
                        <div
                          key={sl.id}
                          className="pl-3 pr-1.5 py-1.5 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)] text-xs inline-flex items-center gap-2"
                        >
                          <span className="font-bold">{DAY_NAMES[sl.day]}</span>
                          <span className="font-mono-num text-[var(--text-muted)]">
                            {sl.start}–{sl.end}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveSlot(act.id, sl.id)}
                            className="w-5 h-5 rounded-full hover:bg-[var(--danger-bg)] text-[var(--text-soft)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                            title="Quitar horario"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {addingSlotFor === act.id && (
                    <div className="p-3 rounded-2xl bg-[var(--surface-alt)]/70 border border-[var(--border)] grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                      <div>
                        <label className="block text-[10px] text-[var(--text-muted)] mb-1">Día</label>
                        <select
                          value={slotDay}
                          onChange={(e) => setSlotDay(Number(e.target.value))}
                          className="nv-input w-full text-xs py-1.5"
                        >
                          {WEEKDAYS.map((d) => (
                            <option key={d} value={d}>
                              {DAY_NAMES[d]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-[var(--text-muted)] mb-1">Inicio</label>
                        <input
                          type="time"
                          value={slotStart}
                          onChange={(e) => setSlotStart(e.target.value)}
                          className="nv-input w-full text-xs py-1.5 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[var(--text-muted)] mb-1">Fin</label>
                        <input
                          type="time"
                          value={slotEnd}
                          onChange={(e) => setSlotEnd(e.target.value)}
                          className="nv-input w-full text-xs py-1.5 font-mono-num"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddSlot(act.id)}
                        className="nv-btn-primary py-2 text-xs cursor-pointer"
                      >
                        Guardar
                      </button>
                    </div>
                  )}
                </div>

                {/* 14-day Attendance Streak Strip */}
                <div className="pt-3 border-t border-[var(--border)] space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>Últimos 14 días (clic para cambiar)</span>
                    {st.nextSessionLabel && (
                      <span className="font-mono-num text-[var(--accent-text)] font-semibold">
                        Próx: {st.nextSessionLabel}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-14 gap-1">
                    {last14Days.map(({ iso, wd }) => {
                      const mark = act.attendanceByDate?.[iso];
                      const isScheduled = scheduledDaySet.has(wd);
                      const nextStatus: "attended" | "missed" | null =
                        mark === "attended" ? "missed" : mark === "missed" ? null : "attended";

                      return (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => handleSetAttendance(act.id, iso, nextStatus)}
                          title={`${DAY_SHORT[wd]} ${formatShortDate(iso)} · ${
                            mark === "attended"
                              ? "Asistí"
                              : mark === "missed"
                              ? "Falté"
                              : isScheduled
                              ? "Día de práctica (sin marcar)"
                              : "Día libre"
                          }`}
                          className={`h-7 rounded-lg text-[9px] font-bold flex items-center justify-center transition-all cursor-pointer ${
                            mark === "attended"
                              ? "bg-[var(--success)] text-white"
                              : mark === "missed"
                              ? "bg-[var(--danger-bg)] text-[var(--danger)] border border-[var(--danger)]/40"
                              : isScheduled
                              ? "bg-[var(--surface-alt)] border border-dashed border-[var(--accent)]/60 text-[var(--text-muted)]"
                              : "bg-[var(--surface-alt)]/50 text-[var(--text-soft)]"
                          }`}
                        >
                          {DAY_SHORT[wd].slice(0, 1)}
                        </button>
                      );
                    })}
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
