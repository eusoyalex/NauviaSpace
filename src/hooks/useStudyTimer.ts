import { useCallback, useEffect, useRef, useState } from "react";
import { playPomodoroChime } from "../utils/helpers";

export type StudyPresetKey = "classic" | "deep" | "sprint";
export type StudyPhase = "focus" | "break";

export const STUDY_PRESETS: Record<
  StudyPresetKey,
  { label: string; focusMin: number; breakMin: number }
> = {
  classic: { label: "25 / 5", focusMin: 25, breakMin: 5 },
  deep: { label: "50 / 10", focusMin: 50, breakMin: 10 },
  sprint: { label: "15 / 3", focusMin: 15, breakMin: 3 },
};

export interface StudyTimerController {
  preset: StudyPresetKey;
  phase: StudyPhase;
  secondsLeft: number;
  totalPhaseSeconds: number;
  running: boolean;
  label: string;
  courseId?: string;
  completedCount: number;
  mm: string;
  ss: string;
  progressPct: number;
  setLabel: (label: string) => void;
  setCourseId: (courseId?: string) => void;
  selectPreset: (preset: StudyPresetKey) => void;
  switchPhase: (phase: StudyPhase) => void;
  toggleRunning: () => void;
  reset: () => void;
  startFocusBlock: (label: string, courseId?: string) => void;
}

export function useStudyTimer(
  onCompleteSession: (minutes: number, label: string, courseId?: string) => void
): StudyTimerController {
  const [preset, setPreset] = useState<StudyPresetKey>("classic");
  const [phase, setPhase] = useState<StudyPhase>("focus");
  const [secondsLeft, setSecondsLeft] = useState(STUDY_PRESETS.classic.focusMin * 60);
  const [running, setRunning] = useState(false);
  const [label, setLabel] = useState("Bloque de concentración");
  const [courseId, setCourseId] = useState<string | undefined>(undefined);
  const [completedCount, setCompletedCount] = useState(0);

  const completedGuardRef = useRef(false);

  const totalPhaseSeconds =
    (phase === "focus" ? STUDY_PRESETS[preset].focusMin : STUDY_PRESETS[preset].breakMin) * 60;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setRunning(false);
          if (!completedGuardRef.current) {
            completedGuardRef.current = true;
            playPomodoroChime();
            if (phase === "focus") {
              const focusMins = STUDY_PRESETS[preset].focusMin;
              onCompleteSession(
                focusMins,
                label.trim() || "Sesión de estudio",
                courseId
              );
              setCompletedCount((c) => c + 1);
            }
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, phase, preset, label, courseId, onCompleteSession]);

  const selectPreset = useCallback((nextPreset: StudyPresetKey) => {
    setPreset(nextPreset);
    setPhase("focus");
    setSecondsLeft(STUDY_PRESETS[nextPreset].focusMin * 60);
    setRunning(false);
    completedGuardRef.current = false;
  }, []);

  const switchPhase = useCallback(
    (nextPhase: StudyPhase) => {
      setPhase(nextPhase);
      setSecondsLeft(
        (nextPhase === "focus"
          ? STUDY_PRESETS[preset].focusMin
          : STUDY_PRESETS[preset].breakMin) * 60
      );
      setRunning(false);
      completedGuardRef.current = false;
    },
    [preset]
  );

  const reset = useCallback(() => {
    setSecondsLeft(totalPhaseSeconds);
    setRunning(false);
    completedGuardRef.current = false;
  }, [totalPhaseSeconds]);

  const toggleRunning = useCallback(() => {
    setSecondsLeft((prev) => (prev === 0 ? totalPhaseSeconds : prev));
    completedGuardRef.current = false;
    setRunning((r) => !r);
  }, [totalPhaseSeconds]);

  const startFocusBlock = useCallback(
    (nextLabel: string, nextCourseId?: string) => {
      setLabel(nextLabel);
      setCourseId(nextCourseId);
      setPhase("focus");
      setSecondsLeft(STUDY_PRESETS[preset].focusMin * 60);
      completedGuardRef.current = false;
      setRunning(true);
    },
    [preset]
  );

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round(((totalPhaseSeconds - secondsLeft) / totalPhaseSeconds) * 100))
  );

  return {
    preset,
    phase,
    secondsLeft,
    totalPhaseSeconds,
    running,
    label,
    courseId,
    completedCount,
    mm,
    ss,
    progressPct,
    setLabel,
    setCourseId,
    selectPreset,
    switchPhase,
    toggleRunning,
    reset,
    startFocusBlock,
  };
}
