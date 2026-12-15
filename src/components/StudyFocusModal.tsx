import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  X,
  Play,
  Pause,
  RotateCcw,
  Headphones,
  CloudRain,
  Coffee,
  Wind,
  VolumeX,
  Volume2,
  BookOpen,
  CheckSquare,
  Square,
  Sparkles,
  Timer,
} from "lucide-react";
import type { Course, PomodoroSession } from "../types";
import { getStartOfWeekISO, todayISO } from "../utils/helpers";
import { AmbientSoundEngine, type AmbientSoundMode } from "../utils/ambientAudio";
import {
  STUDY_PRESETS,
  type StudyPresetKey,
  type StudyTimerController,
} from "../hooks/useStudyTimer";
import { StudyTutorPanel, type StudyTutorMode } from "./StudyTutorPanel";

interface StudyFocusModalProps {
  open: boolean;
  courses: Course[];
  initialCourseId?: string;
  pomodoroSessions: PomodoroSession[];
  timer: StudyTimerController;
  onClose: () => void;
  onToggleTopic: (courseId: string, topicId: string) => void;
}

const SOUND_OPTIONS: Array<{
  id: AmbientSoundMode;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: "none", label: "Silencio", icon: VolumeX },
  { id: "rain", label: "Lluvia", icon: CloudRain },
  { id: "cafe", label: "Cafetería", icon: Coffee },
  { id: "white", label: "Ruido foco", icon: Wind },
];

export const StudyFocusModal: React.FC<StudyFocusModalProps> = ({
  open,
  courses,
  initialCourseId,
  pomodoroSessions,
  timer,
  onClose,
  onToggleTopic,
}) => {
  const [rightTab, setRightTab] = useState<"topics" | "tutor">("topics");
  const [soundMode, setSoundMode] = useState<AmbientSoundMode>("none");
  const [soundVolume, setSoundVolume] = useState(0.4);
  const [tutorRequest, setTutorRequest] = useState<{
    mode: StudyTutorMode;
    topic?: string;
    nonce: number;
  } | null>(null);

  const soundEngineRef = useRef<AmbientSoundEngine | null>(null);
  const selectedCourseId = timer.courseId || "";

  // Sync initial course when modal opens
  useEffect(() => {
    if (!open) return;
    if (initialCourseId && courses.some((c) => c.id === initialCourseId)) {
      timer.setCourseId(initialCourseId);
    } else if (!timer.courseId && courses.length > 0) {
      timer.setCourseId(courses[0].id);
    }
  }, [open, initialCourseId, courses, timer.courseId, timer.setCourseId]);

  const activeCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? null,
    [courses, selectedCourseId]
  );

  // Escape key closes Focus Mode cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Ambient Web Audio soundscape lifecycle
  useEffect(() => {
    if (!open) {
      soundEngineRef.current?.stop();
      setSoundMode("none");
      return;
    }
    if (!soundEngineRef.current) {
      soundEngineRef.current = new AmbientSoundEngine();
    }
    if (soundMode === "none") {
      soundEngineRef.current.stop();
    } else {
      soundEngineRef.current.start(soundMode, soundVolume);
    }
  }, [open, soundMode]);

  useEffect(() => {
    soundEngineRef.current?.setVolume(soundVolume);
  }, [soundVolume]);

  useEffect(() => {
    return () => {
      soundEngineRef.current?.stop();
    };
  }, []);

  if (!open) return null;

  const {
    preset,
    phase,
    running,
    label: sessionLabel,
    completedCount,
    mm,
    ss,
    progressPct,
  } = timer;

  const weekStart = getStartOfWeekISO(todayISO());
  const weeklyMinutes = pomodoroSessions
    .filter((s) => s.date >= weekStart)
    .reduce((acc, s) => acc + s.minutes, 0);
  const weeklyHours = (weeklyMinutes / 60).toFixed(1);

  const pendingTopics = activeCourse
    ? activeCourse.topics.filter((t) => !t.done)
    : [];
  const doneTopics = activeCourse
    ? activeCourse.topics.filter((t) => t.done)
    : [];

  const handleLaunchTopicTutor = (topicTitle: string, mode: StudyTutorMode = "explain") => {
    timer.setLabel(activeCourse ? `${activeCourse.code}: ${topicTitle}` : topicTitle);
    setRightTab("tutor");
    setTutorRequest((prev) => ({
      mode,
      topic: topicTitle,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--bg)] text-[var(--text)] flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Modo Estudio sin distracciones"
    >
      {/* Minimal Calm Header */}
      <header className="h-16 px-4 sm:px-8 border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0 bg-[var(--surface)]/80 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
            <Headphones className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight leading-tight">Modo Estudio</p>
            <p className="text-[11px] text-[var(--text-muted)] truncate">
              Sin distracciones · {weeklyHours} h esta semana
              {completedCount > 0 ? ` · ${completedCount} bloque(s) hoy` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <select
            value={selectedCourseId}
            onChange={(e) => timer.setCourseId(e.target.value || undefined)}
            className="nv-input text-xs py-1.5 max-w-[180px] sm:max-w-[260px]"
            aria-label="Curso a estudiar"
          >
            <option value="">Sesión libre</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onClose}
            className="nv-btn-secondary h-9 px-3.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      {/* Main Distraction-Free 2-Column Workspace */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-[1140px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Pomodoro Clock + Ambient Soundscapes */}
          <div className="lg:col-span-6 space-y-5">
            <div className="nv-card p-6 sm:p-8 space-y-6">
              {/* Phase & Preset Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="nv-segmented">
                  <button
                    type="button"
                    onClick={() => timer.switchPhase("focus")}
                    className={`px-3.5 py-1.5 text-xs nv-seg-btn ${
                      phase === "focus" ? "nv-seg-btn-active" : ""
                    }`}
                  >
                    Enfoque
                  </button>
                  <button
                    type="button"
                    onClick={() => timer.switchPhase("break")}
                    className={`px-3.5 py-1.5 text-xs nv-seg-btn ${
                      phase === "break" ? "nv-seg-btn-active" : ""
                    }`}
                  >
                    Descanso
                  </button>
                </div>

                <div className="inline-flex items-center gap-1">
                  {(Object.keys(STUDY_PRESETS) as StudyPresetKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => timer.selectPreset(key)}
                      className={`px-2.5 py-1 rounded-[8px] text-[11px] font-semibold font-mono-num transition-colors cursor-pointer ${
                        preset === key
                          ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                          : "text-[var(--text-muted)] hover:bg-[var(--surface-alt)]"
                      }`}
                    >
                      {STUDY_PRESETS[key].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Large Calm Timer */}
              <div className="py-4 text-center space-y-4">
                <p className="text-7xl sm:text-[84px] font-bold font-mono-num tracking-tight leading-none">
                  {mm}:{ss}
                </p>

                <div className="max-w-xs mx-auto h-1.5 rounded-full bg-[var(--surface-alt)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <p className="text-xs text-[var(--text-muted)]">
                  {phase === "focus"
                    ? activeCourse
                      ? `Estudiando ${activeCourse.name}`
                      : "Bloque de concentración profunda"
                    : "Toma agua, estira la vista y respira unos minutos"}
                </p>
              </div>

              {/* Focus Label Input */}
              <input
                value={sessionLabel}
                onChange={(e) => timer.setLabel(e.target.value)}
                placeholder="¿Qué tema o ejercicio vas a terminar en este bloque?"
                className="nv-input w-full text-xs text-center py-2.5"
              />

              {/* Play / Pause / Reset */}
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={timer.toggleRunning}
                  className="nv-btn-primary px-8 py-3 text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {running ? "Pausar" : "Iniciar bloque"}
                </button>
                <button
                  type="button"
                  onClick={timer.reset}
                  className="nv-btn-secondary w-11 h-11 flex items-center justify-center cursor-pointer"
                  aria-label="Reiniciar temporizador"
                  title="Reiniciar"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Ambient Soundscapes Card */}
            <div className="nv-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-[var(--accent-text)]" />
                  <p className="text-xs font-bold">Sonido ambiente opcional</p>
                </div>
                {soundMode !== "none" && (
                  <span className="text-[11px] font-mono-num text-[var(--accent-text)] font-semibold">
                    {Math.round(soundVolume * 100)}%
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SOUND_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = soundMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSoundMode(opt.id)}
                      className={`py-2 px-3 rounded-[10px] text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent)]/25"
                          : "bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {soundMode !== "none" && (
                <div className="flex items-center gap-3 pt-1">
                  <VolumeX className="w-3.5 h-3.5 text-[var(--text-soft)] shrink-0" />
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={soundVolume}
                    onChange={(e) => setSoundVolume(Number(e.target.value))}
                    className="w-full accent-[var(--accent)] cursor-pointer"
                    aria-label="Volumen de sonido ambiente"
                  />
                  <Volume2 className="w-3.5 h-3.5 text-[var(--text-soft)] shrink-0" />
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Active Course Topics + Tutor IA */}
          <div className="lg:col-span-6 nv-card p-6 flex flex-col min-h-[480px] lg:max-h-[calc(100vh-128px)]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--border)]">
              <div className="nv-segmented">
                <button
                  type="button"
                  onClick={() => setRightTab("topics")}
                  className={`px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 nv-seg-btn ${
                    rightTab === "topics" ? "nv-seg-btn-active" : ""
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Temas ({pendingTopics.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab("tutor")}
                  className={`px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 nv-seg-btn ${
                    rightTab === "tutor" ? "nv-seg-btn-active" : ""
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Tutor IA
                </button>
              </div>
            </div>

            {rightTab === "topics" ? (
              <div className="flex-1 overflow-y-auto pt-4 space-y-4">
                {!activeCourse ? (
                  <div className="py-12 text-center space-y-2">
                    <Sparkles className="w-7 h-7 mx-auto text-[var(--text-soft)]" />
                    <p className="text-sm font-semibold">Sesión libre</p>
                    <p className="text-xs text-[var(--text-muted)] max-w-xs mx-auto">
                      Selecciona uno de tus cursos arriba para ver sus temas pendientes del sílabo o
                      usa Tutor IA para resolver cualquier duda.
                    </p>
                  </div>
                ) : activeCourse.topics.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <BookOpen className="w-7 h-7 mx-auto text-[var(--text-soft)]" />
                    <p className="text-sm font-semibold">Sin temas cargados aún</p>
                    <p className="text-xs text-[var(--text-muted)] max-w-xs mx-auto">
                      Cambia a la pestaña Tutor IA para pedir explicaciones, flashcards o un quiz de{" "}
                      {activeCourse.name}.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-soft)]">
                        Pendientes ({pendingTopics.length})
                      </p>
                      {pendingTopics.length === 0 ? (
                        <p className="text-xs text-[var(--success)] font-medium py-3">
                          ¡Completaste todos los temas de este curso!
                        </p>
                      ) : (
                        <div className="divide-y divide-[var(--border)]">
                          {pendingTopics.map((tp) => (
                            <div
                              key={tp.id}
                              className="py-2.5 flex items-center justify-between gap-2.5"
                            >
                              <button
                                type="button"
                                onClick={() => onToggleTopic(activeCourse.id, tp.id)}
                                className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer group"
                              >
                                <Square className="w-4 h-4 text-[var(--text-soft)] group-hover:text-[var(--accent-text)] shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[var(--text)] leading-snug">
                                    {tp.title}
                                  </p>
                                  <p className="text-[10px] text-[var(--text-muted)]">
                                    S{String(tp.week).padStart(2, "0")} · {tp.block}
                                  </p>
                                </div>
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleLaunchTopicTutor(tp.title, "explain")}
                                  className="px-2 py-1 rounded-full bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[10px] font-semibold text-[var(--accent-text)] hover:text-[var(--accent-fg)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  title="Explicar este tema con Tutor IA"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  IA
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    timer.setLabel(`${activeCourse.code}: ${tp.title}`)
                                  }
                                  className="px-2.5 py-1 rounded-full bg-[var(--surface-alt)] hover:bg-[var(--accent-soft)] text-[10px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent-text)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  title="Fijar como tema actual del bloque"
                                >
                                  <Timer className="w-3 h-3" />
                                  Enfocar
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {doneTopics.length > 0 && (
                      <div className="space-y-1 pt-2 border-t border-[var(--border)]">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-soft)]">
                          Repasados ({doneTopics.length})
                        </p>
                        <div className="divide-y divide-[var(--border)]">
                          {doneTopics.map((tp) => (
                            <button
                              key={tp.id}
                              type="button"
                              onClick={() => onToggleTopic(activeCourse.id, tp.id)}
                              className="w-full py-2 flex items-center gap-2.5 text-left opacity-65 hover:opacity-100 transition-opacity cursor-pointer"
                            >
                              <CheckSquare className="w-4 h-4 text-[var(--success)] shrink-0" />
                              <span className="text-xs line-through truncate">{tp.title}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              <StudyTutorPanel
                activeCourse={activeCourse}
                focusedTopic={sessionLabel}
                externalRequest={tutorRequest}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
