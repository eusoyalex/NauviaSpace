import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BellOff,
  BellRing,
  BookOpen,
  Cake,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Clock3,
  FileCheck2,
  Pin,
  Plus,
  SlidersHorizontal,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
  ArrowUpRight,
} from "lucide-react";
import type {
  AppState,
  CustomReminderItem,
  ReminderPreferences,
  SectionId,
} from "../types";
import { addDaysISO, diffDaysISO, formatShortDate, todayISO, uid } from "../utils/helpers";
import {
  CLASS_LEAD_OPTIONS,
  computeActiveReminders,
  getBrowserNotificationPermission,
  normalizeReminderPrefs,
  playReminderChime,
  requestBrowserNotificationPermission,
  trySendBrowserNotification,
  type ActiveReminder,
  type BrowserNotifPermission,
  type ReminderKind,
} from "../utils/reminders";
import { IconTile } from "./NavIcons";

const NOTIFIED_STORAGE_KEY = "nauvia_notified_reminders_v1";

function loadNotifiedSet(): Set<string> {
  try {
    const raw = sessionStorage.getItem(NOTIFIED_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr)
      ? new Set(arr.filter((v): v is string => typeof v === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

function saveNotifiedSet(set: Set<string>) {
  try {
    const trimmed = Array.from(set).slice(-120);
    sessionStorage.setItem(NOTIFIED_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

function getKindMeta(kind: ReminderKind) {
  switch (kind) {
    case "class":
      return { icon: Clock, tone: "accent" as const, label: "Clase" };
    case "exam":
      return { icon: FileCheck2, tone: "danger" as const, label: "Examen" };
    case "task":
      return { icon: ClipboardCheck, tone: "warning" as const, label: "Entrega" };
    case "birthday":
      return { icon: Cake, tone: "success" as const, label: "Cumpleaños" };
    case "custom":
      return { icon: Pin, tone: "accent" as const, label: "Personalizado" };
    case "sport":
      return { icon: Trophy, tone: "success" as const, label: "Deporte" };
  }
}

function getUrgencyBadgeClass(urgency: ActiveReminder["urgency"]) {
  if (urgency === "now") {
    return "bg-[var(--danger-bg)] text-[var(--danger)]";
  }
  if (urgency === "soon") {
    return "bg-[var(--warning-bg)] text-[var(--warning)]";
  }
  if (urgency === "today") {
    return "bg-[var(--accent-soft)] text-[var(--accent-text)]";
  }
  return "bg-[var(--surface-alt)] text-[var(--text-muted)]";
}

function defaultNextTimeHHMM(): string {
  const dt = new Date(Date.now() + 60 * 60_000);
  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = dt.getMinutes() < 30 ? "30" : "00";
  return `${hh}:${mm}`;
}

interface ToastItem {
  key: string;
  reminder: ActiveReminder;
  isTest?: boolean;
}

interface SnoozedItem {
  snoozeId: string;
  reminder: ActiveReminder;
  fireAt: number; // ms epoch
}

interface RemindersBellProps {
  state: AppState;
  testNonce?: number;
  onUpdatePrefs: (patch: Partial<ReminderPreferences>) => void;
  onUpdateCustomReminders: (next: CustomReminderItem[]) => void;
  onNavigate: (section: SectionId, courseId?: string) => void;
}

export const RemindersBell: React.FC<RemindersBellProps> = ({
  state,
  testNonce = 0,
  onUpdatePrefs,
  onUpdateCustomReminders,
  onNavigate,
}) => {
  const [open, setOpen] = useState(false);
  const [showQuickPrefs, setShowQuickPrefs] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [snoozedList, setSnoozedList] = useState<SnoozedItem[]>([]);
  const [snoozeFeedback, setSnoozeFeedback] = useState<string | null>(null);
  const [browserPerm, setBrowserPerm] = useState<BrowserNotifPermission>(() =>
    getBrowserNotificationPermission()
  );

  // Quick custom reminder form state
  const [newTitle, setNewTitle] = useState("");
  const [newDate, setNewDate] = useState(() => todayISO());
  const [newTime, setNewTime] = useState(() => defaultNextTimeHHMM());
  const [newNote, setNewNote] = useState("");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const notifiedRef = useRef<Set<string>>(loadNotifiedSet());
  const initialMountRef = useRef(true);
  const lastTestNonceRef = useRef(testNonce);

  const prefs = useMemo(
    () => normalizeReminderPrefs(state.dailyKit?.reminders),
    [state.dailyKit?.reminders]
  );

  const customReminders = useMemo(
    () => state.dailyKit?.customReminders ?? [],
    [state.dailyKit?.customReminders]
  );

  // Live 15s clock tick so upcoming classes & snoozes trigger promptly
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const activeReminders = useMemo(
    () => computeActiveReminders(state, prefs, now),
    [state, prefs, now]
  );

  // Future custom reminders beyond tomorrow (so user can see & manage them too)
  const futureCustomReminders = useMemo(() => {
    const today = todayISO();
    return customReminders
      .filter((r) => !r.done && diffDaysISO(today, r.date) > 1)
      .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  }, [customReminders]);

  const urgentCount = useMemo(
    () => activeReminders.filter((r) => r.urgency === "now" || r.urgency === "soon").length,
    [activeReminders]
  );

  const pushToast = useCallback((reminder: ActiveReminder, isTest = false) => {
    const key = `${reminder.id}_${Date.now()}`;
    setToasts((prev) => [{ key, reminder, isTest }, ...prev].slice(0, 3));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.key !== key));
    }, 12_000);
  }, []);

  // Snooze a floating toast for 5 or 10 minutes
  const handleSnoozeToast = useCallback(
    (toastKey: string, reminder: ActiveReminder, minutes: number) => {
      setToasts((prev) => prev.filter((t) => t.key !== toastKey));
      const fireAt = Date.now() + minutes * 60_000;
      const snoozedReminder: ActiveReminder = {
        ...reminder,
        badge: `Pospuesto (${minutes} min)`,
        urgency: "soon",
      };
      setSnoozedList((prev) => [
        ...prev.filter((s) => s.reminder.id !== reminder.id),
        { snoozeId: uid("snz"), reminder: snoozedReminder, fireAt },
      ]);
      setSnoozeFeedback(`Te volveremos a avisar en ${minutes} min.`);
      window.setTimeout(() => setSnoozeFeedback(null), 3200);
    },
    []
  );

  // Fire snoozed reminders right when their timer expires
  useEffect(() => {
    if (snoozedList.length === 0) return;
    const check = () => {
      const nowMs = Date.now();
      const due = snoozedList.filter((item) => nowMs >= item.fireAt);
      if (due.length === 0) return;

      setSnoozedList((prev) => prev.filter((item) => nowMs < item.fireAt));
      due.forEach((item) => {
        pushToast(item.reminder);
        trySendBrowserNotification(item.reminder.title, item.reminder.subtitle);
      });
      if (prefs.soundEnabled) {
        playReminderChime();
      }
    };

    check();
    const id = window.setInterval(check, 5_000);
    return () => window.clearInterval(id);
  }, [snoozedList, prefs.soundEnabled, pushToast]);

  const triggerTestReminder = useCallback(() => {
    const sample: ActiveReminder = activeReminders[0] ?? {
      id: "test_sample",
      kind: "class",
      urgency: "soon",
      title: "Aviso de prueba · Próxima clase",
      subtitle: `Te avisaremos ${prefs.classLeadMinutes} min antes de cada clase y entrega importante.`,
      badge: `En ${prefs.classLeadMinutes} min`,
      targetSection: "schedule",
      shouldToast: true,
      sortWeight: 0,
    };

    pushToast(sample, true);
    if (prefs.soundEnabled) {
      playReminderChime();
    }
    trySendBrowserNotification(sample.title, sample.subtitle);
  }, [activeReminders, prefs.classLeadMinutes, prefs.soundEnabled, pushToast]);

  // Allow external trigger (e.g. from SettingsView)
  useEffect(() => {
    if (testNonce > 0 && testNonce !== lastTestNonceRef.current) {
      lastTestNonceRef.current = testNonce;
      triggerTestReminder();
    }
  }, [testNonce, triggerTestReminder]);

  // Background check: fire toast + optional sound + browser notification once per reminder key per day
  useEffect(() => {
    if (!prefs.enabled) return;

    const freshUrgent = activeReminders.filter(
      (r) => r.shouldToast && !notifiedRef.current.has(r.id)
    );
    if (freshUrgent.length === 0) {
      initialMountRef.current = false;
      return;
    }

    const toFire = initialMountRef.current ? freshUrgent.slice(0, 1) : freshUrgent.slice(0, 2);
    initialMountRef.current = false;

    for (const item of freshUrgent) {
      notifiedRef.current.add(item.id);
    }
    saveNotifiedSet(notifiedRef.current);

    toFire.forEach((item) => {
      pushToast(item);
      trySendBrowserNotification(item.title, item.subtitle);
    });

    if (prefs.soundEnabled && toFire.length > 0) {
      playReminderChime();
    }
  }, [activeReminders, prefs.enabled, prefs.soundEnabled, pushToast]);

  const handleRequestBrowserNotif = async () => {
    const res = await requestBrowserNotificationPermission();
    setBrowserPerm(res);
    if (res === "granted") {
      trySendBrowserNotification(
        "Recordatorios activos en Nauvia",
        `Te avisaremos ${prefs.classLeadMinutes} min antes de tus clases y entregas.`
      );
    }
  };

  const handleCreateCustomReminder = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) return;

    const created: CustomReminderItem = {
      id: uid("crem"),
      title: cleanTitle,
      date: newDate || todayISO(),
      time: newTime || "09:00",
      note: newNote.trim() || undefined,
      done: false,
      createdAt: todayISO(),
    };
    onUpdateCustomReminders([created, ...customReminders]);
    setNewTitle("");
    setNewNote("");
    setNewDate(todayISO());
    setNewTime(defaultNextTimeHHMM());
    setShowNewForm(false);
  };

  const handleToggleCustomDone = (id: string) => {
    onUpdateCustomReminders(
      customReminders.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    );
  };

  const handleDeleteCustom = (id: string) => {
    onUpdateCustomReminders(customReminders.filter((item) => item.id !== id));
  };

  const handleOpenReminder = (item: ActiveReminder) => {
    setOpen(false);
    onNavigate(item.targetSection, item.targetCourseId);
  };

  const badgeCount = prefs.enabled ? activeReminders.length : 0;
  const todayStr = todayISO();
  const tomorrowStr = addDaysISO(todayStr, 1);

  return (
    <>
      {/* Top-bar Bell Trigger & Popover */}
      <div className="relative" ref={containerRef}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="relative w-9 h-9 nv-btn-secondary flex items-center justify-center shrink-0"
          title={
            prefs.enabled
              ? `Recordatorios (${activeReminders.length} activos)`
              : "Recordatorios pausados"
          }
          aria-label="Abrir recordatorios"
        >
          {!prefs.enabled ? (
            <BellOff className="w-4 h-4 text-[var(--text-soft)]" />
          ) : urgentCount > 0 || snoozedList.length > 0 ? (
            <BellRing className="w-4 h-4 text-[var(--accent-text)]" />
          ) : (
            <Bell className="w-4 h-4 text-[var(--text-muted)]" />
          )}

          {badgeCount > 0 && (
            <span
              className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-[6px] text-[10px] font-bold font-mono-num flex items-center justify-center shadow-xs ${
                urgentCount > 0
                  ? "bg-[var(--danger)] text-white"
                  : "bg-[var(--accent)] text-[var(--accent-fg)]"
              }`}
            >
              {badgeCount > 9 ? "9+" : badgeCount}
            </span>
          )}
        </button>

        {open && (
          <div
            className="absolute right-0 top-11 z-50 w-[346px] sm:w-[392px] max-w-[calc(100vw-1.25rem)] nv-card overflow-hidden"
            style={{ boxShadow: "var(--shadow-float)" }}
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold tracking-tight">Recordatorios</p>
                  <span className="text-[11px] font-mono-num text-[var(--text-soft)]">
                    {prefs.enabled
                      ? `${activeReminders.length} ${activeReminders.length === 1 ? "aviso" : "avisos"}`
                      : "Pausado"}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Clases ({prefs.classLeadMinutes} min antes), entregas y avisos propios
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowNewForm((v) => !v);
                    if (!showNewForm) setShowQuickPrefs(false);
                  }}
                  className={`h-8 px-2.5 rounded-[9px] text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                    showNewForm
                      ? "bg-[var(--accent)] text-[var(--accent-fg)] border-transparent"
                      : "bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent)]/18 hover:opacity-90"
                  }`}
                  title="Crear recordatorio rápido con hora"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nuevo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickPrefs((v) => !v);
                    if (!showQuickPrefs) setShowNewForm(false);
                  }}
                  className={`w-8 h-8 rounded-[9px] flex items-center justify-center transition-colors cursor-pointer ${
                    showQuickPrefs
                      ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                      : "hover:bg-[var(--surface-alt)] text-[var(--text-muted)]"
                  }`}
                  title="Ajustes rápidos de avisos"
                  aria-label="Ajustes rápidos"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quick Custom Reminder Form */}
            {showNewForm && (
              <form
                onSubmit={handleCreateCustomReminder}
                className="px-4 py-3.5 bg-[var(--surface-alt)]/70 border-b border-[var(--border)] space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[var(--text)]">Nuevo aviso rápido</p>
                  <div className="nv-segmented">
                    <button
                      type="button"
                      onClick={() => setNewDate(todayStr)}
                      className={`px-2 py-0.5 text-[10px] nv-seg-btn ${
                        newDate === todayStr ? "nv-seg-btn-active" : ""
                      }`}
                    >
                      Hoy
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewDate(tomorrowStr)}
                      className={`px-2 py-0.5 text-[10px] nv-seg-btn ${
                        newDate === tomorrowStr ? "nv-seg-btn-active" : ""
                      }`}
                    >
                      Mañana
                    </button>
                  </div>
                </div>

                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ej. Recoger constancia o pagar pensión"
                  className="nv-input w-full text-xs py-2"
                  autoFocus
                  required
                />

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="nv-input w-full text-xs py-1.5 font-mono-num"
                    required
                  />
                  <input
                    type="time"
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    className="nv-input w-full text-xs py-1.5 font-mono-num"
                    required
                  />
                </div>

                <input
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="Nota opcional (ej. Pabellón A / llevar DNI)"
                  className="nv-input w-full text-xs py-1.5"
                />

                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setShowNewForm(false)}
                    className="nv-btn-ghost px-3 py-1.5 text-[11px]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="nv-btn-primary px-3.5 py-1.5 text-[11px] inline-flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Guardar aviso
                  </button>
                </div>
              </form>
            )}

            {/* Inline Quick Preferences Panel */}
            {showQuickPrefs && (
              <div className="px-4 py-3 bg-[var(--surface-alt)]/60 border-b border-[var(--border)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                    Avisos automáticos
                  </p>
                  <button
                    type="button"
                    onClick={() => onUpdatePrefs({ enabled: !prefs.enabled })}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                      prefs.enabled
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]"
                    }`}
                  >
                    {prefs.enabled ? "Activados" : "Pausados"}
                  </button>
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-[var(--text-muted)] mb-1.5">
                    Avisar antes de cada clase
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {CLASS_LEAD_OPTIONS.map((mins) => {
                      const active = prefs.classLeadMinutes === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => onUpdatePrefs({ classLeadMinutes: mins })}
                          className={`py-1.5 rounded-xl text-[11px] font-semibold font-mono-num transition-colors cursor-pointer ${
                            active
                              ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                              : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                          }`}
                        >
                          {mins} min
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                      prefs.soundEnabled
                        ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent-text)]"
                        : "bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)]"
                    }`}
                  >
                    {prefs.soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                    Sonido
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdatePrefs({ examReminders: !prefs.examReminders })}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                      prefs.examReminders
                        ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent-text)]"
                        : "bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)]"
                    }`}
                  >
                    Exámenes
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdatePrefs({ taskReminders: !prefs.taskReminders })}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                      prefs.taskReminders
                        ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent-text)]"
                        : "bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)]"
                    }`}
                  >
                    Entregas
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdatePrefs({ birthdayReminders: !prefs.birthdayReminders })}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                      prefs.birthdayReminders
                        ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent-text)]"
                        : "bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)]"
                    }`}
                  >
                    Cumples
                  </button>
                </div>

                {browserPerm === "default" && (
                  <button
                    type="button"
                    onClick={handleRequestBrowserNotif}
                    className="w-full py-2 px-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] text-[11px] font-semibold text-[var(--text)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                    Activar notificaciones del navegador
                  </button>
                )}
                {browserPerm === "granted" && (
                  <p className="text-[11px] text-[var(--success)] flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Notificaciones del navegador activas
                  </p>
                )}
              </div>
            )}

            {/* Snoozed Reminders Strip */}
            {snoozedList.length > 0 && (
              <div className="px-3.5 py-2.5 bg-[var(--warning-bg)]/55 border-b border-[var(--border)] space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--warning)] flex items-center gap-1">
                  <Clock3 className="w-3 h-3" />
                  Pospuestos ({snoozedList.length})
                </p>
                {snoozedList.map((s) => {
                  const minsLeft = Math.max(1, Math.ceil((s.fireAt - Date.now()) / 60_000));
                  return (
                    <div
                      key={s.snoozeId}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="truncate font-medium text-[var(--text)]">
                        {s.reminder.title}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono-num text-[10px] font-semibold text-[var(--warning)]">
                          en {minsLeft}m
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSnoozedList((prev) => prev.filter((x) => x.snoozeId !== s.snoozeId))
                          }
                          className="p-0.5 rounded text-[var(--text-soft)] hover:text-[var(--text)] cursor-pointer"
                          title="Cancelar posposición"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Active Reminders List */}
            <div className="max-h-[340px] overflow-y-auto p-2 space-y-1">
              {!prefs.enabled ? (
                <div className="px-4 py-8 text-center space-y-2">
                  <BellOff className="w-7 h-7 mx-auto text-[var(--text-soft)]" />
                  <p className="text-xs font-semibold text-[var(--text)]">
                    Recordatorios en pausa
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Actívalos desde ajustes rápidos para recibir avisos antes de tus clases y entregas.
                  </p>
                </div>
              ) : activeReminders.length === 0 && futureCustomReminders.length === 0 ? (
                <div className="px-4 py-7 text-center space-y-2">
                  <CheckCircle2 className="w-7 h-7 mx-auto text-[var(--success)]" />
                  <p className="text-xs font-semibold text-[var(--text)]">Todo al día por ahora</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Sin clases ni entregas urgentes. Usa{" "}
                    <span className="font-semibold text-[var(--text)]">+ Nuevo</span> para programar un aviso puntual.
                  </p>
                </div>
              ) : (
                <>
                  {activeReminders.map((item) => {
                    const meta = getKindMeta(item.kind);
                    const Icon = meta.icon;
                    const isCustom = item.kind === "custom" && Boolean(item.customReminderId);
                    return (
                      <div
                        key={item.id}
                        className="w-full p-2.5 rounded-2xl hover:bg-[var(--surface-alt)] transition-colors flex items-start gap-2.5 group"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            isCustom && item.customReminderId
                              ? handleToggleCustomDone(item.customReminderId)
                              : handleOpenReminder(item)
                          }
                          className="shrink-0 cursor-pointer"
                          title={isCustom ? "Marcar aviso como completado" : "Ir al detalle"}
                        >
                          <IconTile tone={meta.tone} size="sm">
                            <Icon className="w-4 h-4" />
                          </IconTile>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenReminder(item)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getUrgencyBadgeClass(
                                item.urgency
                              )}`}
                            >
                              {item.badge}
                            </span>
                            {!isCustom && (
                              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-soft)] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                            )}
                          </div>
                          <p className="text-xs font-semibold text-[var(--text)] truncate mt-1">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5">
                            {item.subtitle}
                          </p>
                        </button>

                        {isCustom && item.customReminderId && (
                          <div className="flex items-center gap-1 shrink-0 pt-0.5">
                            <button
                              type="button"
                              onClick={() => handleToggleCustomDone(item.customReminderId!)}
                              className="w-6 h-6 rounded-full hover:bg-[var(--success-bg)] text-[var(--text-soft)] hover:text-[var(--success)] flex items-center justify-center cursor-pointer"
                              title="Marcar listo"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustom(item.customReminderId!)}
                              className="w-6 h-6 rounded-full hover:bg-[var(--danger-bg)] text-[var(--text-soft)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                              title="Eliminar aviso"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Future custom reminders (> tomorrow) */}
                  {futureCustomReminders.length > 0 && (
                    <div className="pt-2 mt-1 border-t border-[var(--border)] px-1.5 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-soft)] px-1.5">
                        Próximos avisos programados
                      </p>
                      {futureCustomReminders.map((crem) => (
                        <div
                          key={crem.id}
                          className="px-2 py-2 rounded-xl hover:bg-[var(--surface-alt)] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--text)] truncate">
                              {crem.title}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {formatShortDate(crem.date)} · {crem.time}
                              {crem.note ? ` · ${crem.note}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleCustomDone(crem.id)}
                              className="w-6 h-6 rounded-full hover:bg-[var(--success-bg)] text-[var(--text-soft)] hover:text-[var(--success)] flex items-center justify-center cursor-pointer"
                              title="Marcar listo"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustom(crem.id)}
                              className="w-6 h-6 rounded-full hover:bg-[var(--danger-bg)] text-[var(--text-soft)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                              title="Eliminar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer actions */}
            <div className="px-3.5 py-2.5 border-t border-[var(--border)] bg-[var(--surface-alt)]/40 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={triggerTestReminder}
                className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <BellRing className="w-3 h-3" />
                Probar aviso
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate("settings");
                }}
                className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
              >
                <BookOpen className="w-3 h-3" />
                Configuración
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Non-intrusive Floating Live Toast Stack (top-right below header) */}
      {(toasts.length > 0 || snoozeFeedback) && (
        <div
          className="fixed top-[72px] right-3 sm:right-5 z-50 w-[346px] max-w-[calc(100vw-1.5rem)] space-y-2 pointer-events-none"
          aria-live="polite"
        >
          {snoozeFeedback && (
            <div
              className="pointer-events-auto nv-card px-3.5 py-2.5 border border-[var(--accent)]/35 flex items-center gap-2 text-xs font-semibold text-[var(--accent-text)]"
              style={{ boxShadow: "var(--shadow-float)" }}
            >
              <Clock3 className="w-3.5 h-3.5 shrink-0" />
              <span>{snoozeFeedback}</span>
            </div>
          )}

          {toasts.map(({ key, reminder }) => {
            const meta = getKindMeta(reminder.kind);
            const Icon = meta.icon;
            return (
              <div
                key={key}
                className="pointer-events-auto nv-card p-3.5 border border-[var(--accent)]/35 flex items-start gap-3 animate-fade-in"
                style={{ boxShadow: "var(--shadow-float)" }}
              >
                <IconTile tone={meta.tone} size="sm">
                  <Icon className="w-4 h-4" />
                </IconTile>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getUrgencyBadgeClass(
                        reminder.urgency
                      )}`}
                    >
                      {reminder.badge}
                    </span>
                    <span className="text-[10px] font-semibold text-[var(--text-soft)]">
                      {meta.label}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[var(--text)] mt-1 leading-snug">
                    {reminder.title}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                    {reminder.subtitle}
                  </p>

                  {/* Action row: Open + Snooze 5m / 10m */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setToasts((prev) => prev.filter((t) => t.key !== key));
                        onNavigate(reminder.targetSection, reminder.targetCourseId);
                      }}
                      className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] text-[11px] font-semibold inline-flex items-center gap-1 hover:opacity-90 cursor-pointer"
                    >
                      Abrir
                      <ArrowUpRight className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSnoozeToast(key, reminder, 5)}
                      className="px-2.5 py-1 rounded-full bg-[var(--surface-alt)] hover:bg-[var(--border)]/60 text-[var(--text-muted)] hover:text-[var(--text)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      title="Posponer este aviso 5 minutos"
                    >
                      <Clock3 className="w-3 h-3" />
                      +5 min
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSnoozeToast(key, reminder, 10)}
                      className="px-2.5 py-1 rounded-full bg-[var(--surface-alt)] hover:bg-[var(--border)]/60 text-[var(--text-muted)] hover:text-[var(--text)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      title="Posponer este aviso 10 minutos"
                    >
                      +10 min
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setToasts((prev) => prev.filter((t) => t.key !== key))}
                  className="w-6 h-6 rounded-full hover:bg-[var(--surface-alt)] flex items-center justify-center text-[var(--text-soft)] hover:text-[var(--text)] shrink-0 cursor-pointer"
                  aria-label="Cerrar aviso"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
