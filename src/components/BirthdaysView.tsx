import React, { useMemo, useState } from "react";
import { Plus, Trash2, Pencil, Bell, Download, Cake } from "lucide-react";
import type { BirthdayItem } from "../types";
import {
  buildICSFile,
  computeBirthdayInfo,
  downloadTextFile,
  formatShortDate,
  uid,
} from "../utils/helpers";

const ANIMAL_AVATARS = [
  "🐶",
  "🐱",
  "🦊",
  "🐼",
  "🐨",
  "🦁",
  "🐰",
  "🐻",
  "🐸",
  "🦉",
  "🐧",
  "🦋",
  "🐢",
  "🦄",
  "🐙",
  "🐬",
];

interface BirthdaysViewProps {
  birthdays: BirthdayItem[];
  onUpdateBirthdays: (next: BirthdayItem[]) => void;
}

export const BirthdaysView: React.FC<BirthdaysViewProps> = ({
  birthdays,
  onUpdateBirthdays,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [date, setDate] = useState("2005-06-15");
  const [avatar, setAvatar] = useState("🦊");
  const [isMine, setIsMine] = useState(false);
  const [notifStatus, setNotifStatus] = useState<string | null>(null);

  const sorted = useMemo(() => {
    return birthdays
      .map((b) => ({ ...b, info: computeBirthdayInfo(b.date) }))
      .sort((a, b) => a.info.daysLeft - b.info.daysLeft);
  }, [birthdays]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !date) return;

    if (editingId) {
      onUpdateBirthdays(
        birthdays.map((b) =>
          b.id === editingId
            ? { ...b, name: name.trim(), date, avatar, isMine }
            : isMine
            ? { ...b, isMine: false }
            : b
        )
      );
      setEditingId(null);
    } else {
      const cleaned = isMine ? birthdays.map((b) => ({ ...b, isMine: false })) : birthdays;
      onUpdateBirthdays([
        ...cleaned,
        { id: uid("bd"), name: name.trim(), date, avatar, isMine },
      ]);
    }
    setName("");
    setIsMine(false);
  };

  const handleRequestNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifStatus("Tu navegador no soporta notificaciones nativas.");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      setNotifStatus("Notificaciones activadas: te avisaremos 1 día antes y el mismo día.");
      const soon = sorted.filter((b) => b.info.daysLeft <= 1);
      if (soon.length > 0) {
        new Notification("Cumpleaños cercano en Nauvia", {
          body: `${soon[0].avatar} ${soon[0].name}: ${soon[0].info.countdownLabel}`,
        });
      }
    } else {
      setNotifStatus("Permiso de notificaciones denegado en el navegador.");
    }
  };

  const handleExportICS = (items: typeof sorted, filename: string) => {
    const ics = buildICSFile(
      items.map((b) => ({
        uid: b.id,
        summary: `🎂 Cumpleaños de ${b.name} (${b.info.turningAge} años)`,
        description: `Recordatorio automático de Nauvia — Fabricio Space. Cumple ${b.info.turningAge} años.`,
        dateISO: b.info.nextISO,
        allDay: true,
        yearly: true,
      }))
    );
    downloadTextFile(filename, ics, "text/calendar;charset=utf-8");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Cumpleaños</h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Ordenados por cercanía, con aviso 1 día antes y exportación a calendario (.ics).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRequestNotifications}
            className="nv-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Bell className="w-3.5 h-3.5" />
            Activar avisos
          </button>
          <button
            type="button"
            onClick={() => handleExportICS(sorted, "cumpleanos-nauvia.ics")}
            disabled={sorted.length === 0}
            className="nv-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar todos (.ics)
          </button>
        </div>
      </div>

      {notifStatus && (
        <div className="nv-card px-5 py-3 text-xs font-medium text-[var(--accent-text)]">
          {notifStatus}
        </div>
      )}

      {/* Add / Edit form */}
      <form onSubmit={handleSubmit} className="nv-card p-6 space-y-4">
        <h2 className="text-base font-bold">
          {editingId ? "Editar cumpleaños" : "Agregar cumpleaños"}
        </h2>

        <div className="space-y-2">
          <p className="text-xs text-[var(--text-muted)]">Elige un avatar:</p>
          <div className="flex flex-wrap gap-2">
            {ANIMAL_AVATARS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setAvatar(em)}
                className={`w-10 h-10 rounded-full text-xl flex items-center justify-center transition-transform cursor-pointer ${
                  avatar === em
                    ? "bg-[var(--accent-soft)] ring-2 ring-[var(--accent)] scale-110"
                    : "bg-[var(--surface-alt)] hover:scale-105"
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre (ej. Lucía, Papá, Mateo)"
            className="nv-input sm:col-span-5"
          />
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="nv-input sm:col-span-3 tabular-nums"
          />
          <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs font-medium text-[var(--text-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={isMine}
              onChange={(e) => setIsMine(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Es el mío
          </label>
          <div className="sm:col-span-2 flex gap-2 justify-end">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setName("");
                  setIsMine(false);
                }}
                className="nv-btn-secondary px-3 py-2 text-xs"
              >
                ×
              </button>
            )}
            <button type="submit" className="nv-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1 whitespace-nowrap">
              <Plus className="w-3.5 h-3.5" />
              {editingId ? "Guardar" : "Agregar"}
            </button>
          </div>
        </div>
      </form>

      {/* Cards grid sorted by proximity */}
      {sorted.length === 0 ? (
        <div className="nv-card p-10 text-center space-y-2">
          <Cake className="w-8 h-8 mx-auto text-[var(--text-soft)]" />
          <p className="text-sm font-semibold">Aún no hay cumpleaños guardados</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sorted.map((b) => {
            const isUrgent = b.info.daysLeft <= 1;
            return (
              <div
                key={b.id}
                className={`nv-card p-5 flex flex-col justify-between gap-4 ${
                  isUrgent ? "border-[var(--accent)]" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-[var(--surface-alt)] flex items-center justify-center text-3xl shrink-0">
                      {b.avatar}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold truncate">{b.name}</h3>
                        {b.isMine && (
                          <span className="text-[11px] font-semibold text-[var(--accent-text)]">
                            · Mío
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {formatShortDate(b.date)}
                      </p>
                      <p className="text-xs text-[var(--text-soft)] tabular-nums">
                        Cumplirá {b.info.turningAge} años
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold tabular-nums ${
                      b.info.daysLeft === 0
                        ? "bg-[var(--success-bg)] text-[var(--success)]"
                        : b.info.daysLeft === 1
                        ? "bg-[var(--warning-bg)] text-[var(--warning)]"
                        : "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                    }`}
                  >
                    {b.info.countdownLabel}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleExportICS([b], `cumple-${b.name.toLowerCase().replace(/\s+/g, "-")}.ics`)}
                      title="Exportar a calendario (.ics) con alarma 1 día antes"
                      className="p-1.5 rounded-full text-[var(--text-soft)] hover:text-[var(--accent-text)]"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(b.id);
                        setName(b.name);
                        setDate(b.date);
                        setAvatar(b.avatar);
                        setIsMine(Boolean(b.isMine));
                      }}
                      className="p-1.5 rounded-full text-[var(--text-soft)] hover:text-[var(--text)]"
                      aria-label={`Editar ${b.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateBirthdays(birthdays.filter((item) => item.id !== b.id))
                      }
                      className="p-1.5 rounded-full text-[var(--text-soft)] hover:text-[var(--danger)]"
                      aria-label={`Eliminar ${b.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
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
