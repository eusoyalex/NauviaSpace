import React, { useEffect, useRef, useState } from "react";
import { Timer, Play, Pause, RotateCcw, X, Volume2, Headphones } from "lucide-react";
import type { PomodoroSession } from "../types";
import { getStartOfWeekISO, playPomodoroChime, todayISO } from "../utils/helpers";

export interface PomodoroControlRef {
  startWithLabel: (label: string, courseId?: string) => void;
}

interface PomodoroWidgetProps {
  sessions: PomodoroSession[];
  activeLabel: string;
  activeCourseId?: string;
  externalTrigger?: { label: string; courseId?: string; nonce: number } | null;
  onChangeLabel: (label: string) => void;
  onCompleteSession: (minutes: number, label: string, courseId?: string) => void;
  onOpenFocusMode?: () => void;
}

type ModeKey = "focus" | "short" | "long";

const MODE_MINUTES: Record<ModeKey, number> = {
  focus: 25,
  short: 5,
  long: 15,
};

export const PomodoroWidget: React.FC<PomodoroWidgetProps> = ({
  sessions,
  activeLabel,
  activeCourseId,
  externalTrigger,
  onChangeLabel,
  onCompleteSession,
  onOpenFocusMode,
}) => {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ModeKey>("focus");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const completedRef = useRef(false);

  // Trigger from Topics or Exam Week Mode
  useEffect(() => {
    if (!externalTrigger) return;
    setMode("focus");
    setSecondsLeft(25 * 60);
    setRunning(true);
    setOpen(true);
    completedRef.current = false;
  }, [externalTrigger]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setRunning(false);
          if (!completedRef.current) {
            completedRef.current = true;
            playPomodoroChime();
            if (mode === "focus") {
              onCompleteSession(MODE_MINUTES.focus, activeLabel || "Sesión de estudio", activeCourseId);
            }
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, activeLabel, activeCourseId, onCompleteSession]);

  const switchMode = (nextMode: ModeKey) => {
    setMode(nextMode);
    setSecondsLeft(MODE_MINUTES[nextMode] * 60);
    setRunning(false);
    completedRef.current = false;
  };

  const resetTimer = () => {
    setSecondsLeft(MODE_MINUTES[mode] * 60);
    setRunning(false);
    completedRef.current = false;
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  const weekStart = getStartOfWeekISO(todayISO());
  const weeklyMinutes = sessions
    .filter((s) => s.date >= weekStart)
    .reduce((acc, s) => acc + s.minutes, 0);
  const weeklyHours = (weeklyMinutes / 60).toFixed(1);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`h-9 px-3 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
          running ? "nv-btn-primary" : "nv-btn-secondary"
        }`}
        title="Temporizador Pomodoro"
      >
        <Timer className="w-3.5 h-3.5 shrink-0" />
        <span className="font-mono-num">
          {mm}:{ss}
        </span>
      </button>

      {open && (
        <div
          className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-11 z-50 w-[calc(100vw-24px)] sm:w-80 nv-card p-4 space-y-4"
          style={{ boxShadow: "var(--shadow-float)" }}
        >
          <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border)]">
            <p className="text-sm font-bold flex items-center gap-1.5">
              <Timer className="w-4 h-4 text-[var(--accent-text)]" />
              Pomodoro
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={playPomodoroChime}
                title="Probar sonido Web Audio"
                className="p-1.5 rounded-[8px] text-[var(--text-soft)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)] cursor-pointer transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-[8px] text-[var(--text-soft)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)] cursor-pointer transition-colors"
                aria-label="Cerrar Pomodoro"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="nv-segmented w-full grid grid-cols-3">
            {(
              [
                { id: "focus", label: "25 min" },
                { id: "short", label: "5 min" },
                { id: "long", label: "15 min" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => switchMode(m.id)}
                className={`py-1.5 text-xs nv-seg-btn ${
                  mode === m.id ? "nv-seg-btn-active" : ""
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="text-center py-2">
            <p className="text-5xl font-bold font-mono-num tracking-tight">
              {mm}:{ss}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              {mode === "focus" ? "Bloque de concentración" : "Descanso activo"}
            </p>
          </div>

          <input
            value={activeLabel}
            onChange={(e) => onChangeLabel(e.target.value)}
            placeholder="¿Qué estás estudiando?"
            className="nv-input w-full text-xs py-2"
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (secondsLeft === 0) resetTimer();
                completedRef.current = false;
                setRunning((r) => !r);
              }}
              className="nv-btn-primary flex-1 py-2 text-xs inline-flex items-center justify-center gap-1.5"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {running ? "Pausar" : "Iniciar"}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              className="nv-btn-secondary w-9 h-9 flex items-center justify-center"
              aria-label="Reiniciar reloj"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Registro semanal</span>
            <span className="font-mono-num font-bold text-[var(--text)]">
              {weeklyHours} h ({weeklyMinutes} min)
            </span>
          </div>

          {onOpenFocusMode && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenFocusMode();
              }}
              className="w-full py-2 px-3 rounded-[10px] bg-[var(--accent-soft)] border border-[var(--accent)]/18 text-[var(--accent-text)] hover:opacity-90 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-opacity cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5" />
              Modo Estudio en pantalla completa
            </button>
          )}
        </div>
      )}
    </div>
  );
};
