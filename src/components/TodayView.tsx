import React, { useMemo, useRef, useState } from "react";
import {
  Flame,
  Timer,
  CheckSquare,
  Square,
  ChevronRight,
  ChevronDown,
  Bus,
  BookOpen,
  ArrowUpRight,
  Droplets,
  Plus,
  Check,
  CheckCircle2,
  Star,
  AlertTriangle,
  Dumbbell,
  Headphones,
  SlidersHorizontal,
  Sparkles,
  RotateCcw,
  Eye,
  EyeOff,
  Trophy,
  Flag,
  Moon,
  X,
} from "lucide-react";
import type { AppState, DailyKitState, SectionId, TodayBlockId, TodayWidgetPrefs } from "../types";
import {
  computeBirthdayInfo,
  currentMonthKey,
  DAY_NAMES,
  diffDaysISO,
  formatMoney,
  formatShortDate,
  getStartOfWeekISO,
  getWeekdayNumber,
  todayISO,
} from "../utils/helpers";
import { getAttendanceRiskInfo } from "../utils/academic";
import { computeSportStats } from "../utils/sports";
import {
  DEFAULT_TODAY_WIDGETS,
  isSectionEnabled,
  normalizeTodayOrder,
  normalizeTodayWidgets,
  normalizeWorkspaceConfig,
  TODAY_BLOCK_META_MAP,
  type TodayWidgetToggleKey,
} from "../utils/workspaceConfig";
import { IconTile, SectionDuotoneIcon } from "./NavIcons";
import { TodayWeatherCard } from "./TodayWeatherCard";
import { TodayBackpackChecklist } from "./TodayBackpackChecklist";
import { TodayBriefingCard } from "./TodayBriefingCard";

interface TodayViewProps {
  state: AppState;
  onToggleExamWeekMode: () => void;
  onOpenCourse: (courseId: string) => void;
  onNavigate: (section: SectionId) => void;
  onToggleTask: (taskId: string) => void;
  onToggleTodo: (todoId: string) => void;
  onToggleTopic: (courseId: string, topicId: string) => void;
  onStartPomodoro: (label: string, courseId?: string) => void;
  onOpenFocusMode: (courseId?: string) => void;
  onChangeCity: (city: string) => void;
  onQuickAddWater: (deltaMl: number) => void;
  onQuickToggleWorkoutToday: () => void;
  onRecordClassAttendance: (courseId: string, status: "present" | "absent") => void;
  onUpdateDailyKit: (next: DailyKitState) => void;
}

const WIDGET_TOGGLE_ITEMS: Array<{
  key: TodayWidgetToggleKey;
  label: string;
  hint: string;
}> = [
  { key: "showKpis", label: "Pulso del mes y estudio", hint: "Siempre #1 · Saldo, pasajes y estudio" },
  { key: "showBriefing", label: "Resumen Hoy / Mañana", hint: "Panorama inteligente del día" },
  { key: "showClasses", label: "Clases de hoy", hint: "Horario diario y asistencia rápida" },
  { key: "showSports", label: "Deporte de hoy", hint: "Prácticas programadas y racha" },
  { key: "showGoals", label: "Metas fijadas", hint: "Proyectos personales destacados" },
  { key: "showTasks", label: "Tareas académicas", hint: "Entregas pendientes por curso" },
  { key: "showExams", label: "Próximos exámenes", hint: "Cuenta regresiva de evaluaciones" },
  { key: "showTodos", label: "To-Do prioritarios", hint: "Tus 3 pendientes personales clave" },
  { key: "showRoutine", label: "Hidratación y entreno", hint: "Agua diaria y gimnasio en 1 clic" },
  { key: "showBackpack", label: "Checklist de mochila", hint: "Qué llevar antes de salir" },
  { key: "showWeather", label: "Clima local", hint: "Temperatura, UV y alertas del día" },
  { key: "showBirthdays", label: "Cumpleaños cercanos", hint: "Avisos en los próximos 7 días" },
];

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Buenos días";
  if (hr < 19) return "Buenas tardes";
  return "Buenas noches";
}

function getBaseDailyKit(kit?: DailyKitState): DailyKitState {
  return (
    kit ?? {
      checklistItems: [],
      checklistDoneByDate: {},
      notes: [],
      links: [],
      studentSnippets: [],
    }
  );
}

export const TodayView: React.FC<TodayViewProps> = ({
  state,
  onToggleExamWeekMode,
  onOpenCourse,
  onNavigate,
  onToggleTask,
  onToggleTodo,
  onToggleTopic,
  onStartPomodoro,
  onOpenFocusMode,
  onChangeCity,
  onQuickAddWater,
  onQuickToggleWorkoutToday,
  onRecordClassAttendance,
  onUpdateDailyKit,
}) => {
  const today = todayISO();
  const todayWeekday = getWeekdayNumber(today);
  const thisMonth = currentMonthKey();
  const weekStart = getStartOfWeekISO(today);

  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [showHiddenDrawer, setShowHiddenDrawer] = useState(false);
  const [tempRevealAll, setTempRevealAll] = useState(false);
  const [tomorrowNonce, setTomorrowNonce] = useState(0);
  const briefingRef = useRef<HTMLDivElement | null>(null);

  const dailyKit = useMemo(() => getBaseDailyKit(state.dailyKit), [state.dailyKit]);
  const widgetPrefs = useMemo(
    () => normalizeTodayWidgets(dailyKit.todayWidgets),
    [dailyKit.todayWidgets]
  );
  const workspaceConfig = useMemo(
    () => normalizeWorkspaceConfig(dailyKit.workspaceConfig),
    [dailyKit.workspaceConfig]
  );
  const secOn = (sec: SectionId) => isSectionEnabled(workspaceConfig, sec);

  // Persisted class attendance marks for today
  const markedClassesToday = useMemo(
    () => dailyKit.classMarkedByDate?.[today] ?? {},
    [dailyKit.classMarkedByDate, today]
  );

  const effectiveAutoHide = widgetPrefs.autoHideCompleted && !tempRevealAll;

  const updateWidgetPrefs = (patch: Partial<TodayWidgetPrefs>) => {
    const nextPrefs = { ...widgetPrefs, ...patch };
    onUpdateDailyKit({
      ...dailyKit,
      todayWidgets: nextPrefs,
    });
  };

  const handleMarkClass = (courseId: string, slotKey: string, status: "present" | "absent") => {
    onRecordClassAttendance(courseId, status);
    onUpdateDailyKit({
      ...dailyKit,
      classMarkedByDate: {
        ...(dailyKit.classMarkedByDate ?? {}),
        [today]: {
          ...markedClassesToday,
          [slotKey]: status,
        },
      },
    });
  };

  const handleSetSportAttendanceToday = (
    activityId: string,
    status: "attended" | "missed" | null
  ) => {
    const currentSports = dailyKit.sports ?? { activities: [] };
    const nextActivities = currentSports.activities.map((act) => {
      if (act.id !== activityId) return act;
      const nextAttendance = { ...(act.attendanceByDate ?? {}) };
      if (status === null) {
        delete nextAttendance[today];
      } else {
        nextAttendance[today] = status;
      }
      return { ...act, attendanceByDate: nextAttendance };
    });

    onUpdateDailyKit({
      ...dailyKit,
      sports: {
        ...currentSports,
        activities: nextActivities,
      },
    });
  };

  const handleToggleGoalStep = (goalId: string, stepId: string) => {
    const currentGoals = dailyKit.personalGoals ?? { items: [] };
    onUpdateDailyKit({
      ...dailyKit,
      personalGoals: {
        items: currentGoals.items.map((g) =>
          g.id === goalId
            ? {
                ...g,
                steps: g.steps.map((s) => (s.id === stepId ? { ...s, done: !s.done } : s)),
              }
            : g
        ),
      },
    });
  };

  const activeCourses = useMemo(
    () =>
      state.activeCycle === "Todos"
        ? state.courses
        : state.courses.filter((c) => c.cycle === state.activeCycle),
    [state.courses, state.activeCycle]
  );

  // Today's classes + attendance risk per class
  const todaysClasses = useMemo(() => {
    const list: Array<{
      slotKey: string;
      courseId: string;
      courseName: string;
      courseCode: string;
      color: string;
      start: string;
      end: string;
      room?: string;
      type?: string;
      attendance: ReturnType<typeof getAttendanceRiskInfo>;
    }> = [];
    for (const c of activeCourses) {
      const attendance = getAttendanceRiskInfo(c);
      for (const s of c.schedule) {
        if (s.day === todayWeekday) {
          list.push({
            slotKey: `${c.id}_${s.start}`,
            courseId: c.id,
            courseName: c.name,
            courseCode: c.code,
            color: c.color,
            start: s.start,
            end: s.end,
            room: s.room,
            type: s.type,
            attendance,
          });
        }
      }
    }
    return list.sort((a, b) => a.start.localeCompare(b.start));
  }, [activeCourses, todayWeekday]);

  const unmarkedClasses = useMemo(
    () => todaysClasses.filter((cls) => !markedClassesToday[cls.slotKey]),
    [todaysClasses, markedClassesToday]
  );

  // Today's scheduled sports (from Deporte)
  const todaysSports = useMemo(() => {
    const activities = dailyKit.sports?.activities ?? [];
    const list: Array<{
      activityId: string;
      name: string;
      category: string;
      color: string;
      start: string;
      end: string;
      place?: string;
      statusToday: "attended" | "missed" | null;
      streak: number;
    }> = [];

    for (const act of activities) {
      const slotsToday = (act.schedule ?? [])
        .filter((s) => s.day === todayWeekday)
        .sort((a, b) => a.start.localeCompare(b.start));
      if (slotsToday.length === 0) continue;

      const stats = computeSportStats(act, today);
      const firstSlot = slotsToday[0];
      list.push({
        activityId: act.id,
        name: act.name,
        category: act.category,
        color: act.color,
        start: firstSlot.start,
        end: firstSlot.end,
        place: firstSlot.place || act.place,
        statusToday: act.attendanceByDate?.[today] ?? null,
        streak: stats.currentStreak,
      });
    }

    return list.sort((a, b) => a.start.localeCompare(b.start));
  }, [dailyKit.sports, todayWeekday, today]);

  const pendingSportsToday = useMemo(
    () => todaysSports.filter((sp) => sp.statusToday === null),
    [todaysSports]
  );

  // Courses near or over 30% absence disqualification limit
  const attendanceAlerts = useMemo(() => {
    return activeCourses
      .filter((c) => !c.closed)
      .map((course) => ({ course, info: getAttendanceRiskInfo(course) }))
      .filter((x) => x.info.status !== "seguro")
      .sort((a, b) => a.info.remainingAbsences - b.info.remainingAbsences);
  }, [activeCourses]);

  // Exams in next 12 days (for Exam Week Mode) & all upcoming exams
  const upcomingExams = useMemo(() => {
    return state.exams
      .map((ex) => ({ ...ex, daysLeft: diffDaysISO(today, ex.date) }))
      .filter((ex) => ex.daysLeft >= 0)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [state.exams, today]);

  const examWeekExams = useMemo(
    () => upcomingExams.filter((ex) => ex.daysLeft <= 12),
    [upcomingExams]
  );

  // Weekly study hours
  const weeklyStudyHours = useMemo(() => {
    const mins = state.pomodoroSessions
      .filter((s) => s.date >= weekStart)
      .reduce((acc, s) => acc + s.minutes, 0);
    return Math.round((mins / 60) * 10) / 10;
  }, [state.pomodoroSessions, weekStart]);

  // Finance summary for current month
  const financeSummary = useMemo(() => {
    const mConf = state.expenses.months[thisMonth] ?? {
      baseBudget: 1200,
      extraIncomes: [],
      savingsReserved: 0,
    };
    const totalIncome =
      mConf.baseBudget + mConf.extraIncomes.reduce((acc, i) => acc + i.amount, 0);
    const fixedTotal = state.expenses.fixedExpenses
      .filter((f) => !f.paused)
      .reduce((acc, f) => acc + f.amount, 0);
    const dailyTotal = state.expenses.dailyExpenses
      .filter((d) => d.month === thisMonth)
      .reduce((acc, d) => acc + d.amount, 0);
    const freeBalance = totalIncome - fixedTotal - dailyTotal - mConf.savingsReserved;
    const dailyCommute = state.expenses.commuteLegs.reduce(
      (acc, l) => acc + l.costOneWay + l.costReturn,
      0
    );
    const weeklyCommute = dailyCommute * state.expenses.commuteDaysPerWeek;
    return { freeBalance, weeklyCommute, spent: fixedTotal + dailyTotal };
  }, [state.expenses, thisMonth]);

  // Pending academic tasks
  const pendingTasks = useMemo(() => {
    return state.tasks
      .filter((t) => !t.done)
      .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))
      .slice(0, 5);
  }, [state.tasks]);

  // Top 3 priority personal To-Do List items
  const priorityTodos = useMemo(() => {
    return (state.todos ?? [])
      .filter((t) => !t.done)
      .sort((a, b) => {
        if (Boolean(a.starred) !== Boolean(b.starred)) return a.starred ? -1 : 1;
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      })
      .slice(0, 3);
  }, [state.todos]);

  // Quick daily wellness pulse (Water + Workout + Backpack)
  const waterGoal = state.health.waterGoalMl || 2500;
  const waterToday = state.health.waterByDate[today] ?? 0;
  const waterPct = Math.min(100, Math.round((waterToday / waterGoal) * 100));
  const waterDone = waterToday >= waterGoal;

  const todayWorkout = state.body?.workoutsByDate?.[today];
  const trainedToday = Boolean(todayWorkout?.done);

  const backpackTotal = dailyKit.checklistItems?.length ?? 0;
  const backpackDoneCount = (dailyKit.checklistDoneByDate?.[today] ?? []).filter((id) =>
    dailyKit.checklistItems.some((item) => item.id === id)
  ).length;
  const backpackAllDone = backpackTotal > 0 && backpackDoneCount === backpackTotal;

  // Upcoming birthdays <= 7 days
  const upcomingBirthdays = useMemo(() => {
    return state.birthdays
      .map((b) => ({ ...b, info: computeBirthdayInfo(b.date) }))
      .filter((b) => b.info.daysLeft <= 7)
      .sort((a, b) => a.info.daysLeft - b.info.daysLeft);
  }, [state.birthdays]);

  // Pinned active personal goals
  const pinnedGoals = useMemo(() => {
    return (dailyKit.personalGoals?.items ?? []).filter(
      (g) => g.status === "activo" && g.pinned
    );
  }, [dailyKit.personalGoals]);

  // Determine which cards are visible in Zona 1 (Accionable)
  const classesEnabled = secOn("courses") || secOn("schedule");
  const visibleClassesList = effectiveAutoHide ? unmarkedClasses : todaysClasses;
  const showClassesCard =
    classesEnabled &&
    widgetPrefs.showClasses &&
    (!effectiveAutoHide || visibleClassesList.length > 0);

  const visibleSportsList = effectiveAutoHide ? pendingSportsToday : todaysSports;
  const showSportsCard =
    secOn("sports") &&
    widgetPrefs.showSports &&
    todaysSports.length > 0 &&
    (!effectiveAutoHide || visibleSportsList.length > 0);

  const showGoalsCard =
    secOn("goals") &&
    (widgetPrefs.showGoals ?? true) &&
    pinnedGoals.length > 0;

  const showTasksCard =
    secOn("tasks") &&
    widgetPrefs.showTasks &&
    (!effectiveAutoHide || pendingTasks.length > 0);

  const showExamsCard =
    secOn("exams") &&
    widgetPrefs.showExams &&
    (!effectiveAutoHide || upcomingExams.length > 0);

  const showTodosCard =
    secOn("todos") &&
    widgetPrefs.showTodos &&
    (!effectiveAutoHide || priorityTodos.length > 0);

  // Determine which items are visible in Zona 2 (Rutina rápida)
  const showWaterBox =
    secOn("health") && widgetPrefs.showRoutine && (!effectiveAutoHide || !waterDone);
  const showWorkoutBox =
    secOn("body") && widgetPrefs.showRoutine && (!effectiveAutoHide || !trainedToday);
  const showBackpackCard =
    widgetPrefs.showBackpack &&
    Boolean(state.dailyKit) &&
    (!effectiveAutoHide || (!backpackAllDone && backpackTotal > 0));
  const showWeatherCard = widgetPrefs.showWeather;

  // Collect completed & auto-hidden items for the discreet bottom drawer
  const completedSummaryItems = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      detail: string;
      undoLabel?: string;
      onUndo?: () => void;
    }> = [];

    if (todaysClasses.length > 0 && unmarkedClasses.length === 0) {
      items.push({
        id: "classes",
        label: "Clases de hoy",
        detail: `${todaysClasses.length}/${todaysClasses.length} registradas`,
      });
    } else if (todaysClasses.length > unmarkedClasses.length && unmarkedClasses.length > 0) {
      const done = todaysClasses.length - unmarkedClasses.length;
      items.push({
        id: "classes_partial",
        label: "Clases registradas",
        detail: `${done} de ${todaysClasses.length}`,
      });
    }

    for (const sp of todaysSports) {
      if (sp.statusToday !== null) {
        items.push({
          id: `sport_${sp.activityId}`,
          label: sp.name,
          detail: sp.statusToday === "attended" ? "Asistencia marcada" : "Marcado como falta",
          undoLabel: "Deshacer",
          onUndo: () => handleSetSportAttendanceToday(sp.activityId, null),
        });
      }
    }

    if (backpackAllDone) {
      items.push({
        id: "backpack",
        label: "Checklist de mochila",
        detail: `${backpackDoneCount}/${backpackTotal} listos`,
      });
    }

    if (waterDone) {
      items.push({
        id: "water",
        label: "Meta de hidratación",
        detail: `${(waterToday / 1000).toFixed(2)} L cumplidos`,
      });
    }

    if (trainedToday) {
      items.push({
        id: "workout",
        label: "Entrenamiento de hoy",
        detail: todayWorkout?.label || "Completado",
        undoLabel: "Deshacer",
        onUndo: onQuickToggleWorkoutToday,
      });
    }

    return items;
  }, [
    todaysClasses.length,
    unmarkedClasses.length,
    todaysSports,
    backpackAllDone,
    backpackDoneCount,
    backpackTotal,
    waterDone,
    waterToday,
    trainedToday,
    todayWorkout?.label,
    onQuickToggleWorkoutToday,
  ]);

  // "Día despejado" state: when smart hiding is ON and zero pending actionable items remain
  const isDayClear =
    effectiveAutoHide &&
    (!classesEnabled || unmarkedClasses.length === 0) &&
    (!secOn("sports") || pendingSportsToday.length === 0) &&
    (!secOn("tasks") || pendingTasks.length === 0) &&
    (!secOn("todos") || priorityTodos.length === 0);

  const isWidgetSectionDisabled = (key: TodayWidgetToggleKey) => {
    switch (key) {
      case "showKpis":
        return !secOn("expenses") && !workspaceConfig.features.pomodoro;
      case "showClasses":
        return !classesEnabled;
      case "showSports":
        return !secOn("sports");
      case "showGoals":
        return !secOn("goals");
      case "showTasks":
        return !secOn("tasks");
      case "showExams":
        return !secOn("exams");
      case "showTodos":
        return !secOn("todos");
      case "showRoutine":
        return !secOn("health") && !secOn("body");
      case "showBirthdays":
        return !secOn("birthdays");
      default:
        return false;
    }
  };

  const orderedBlocks = useMemo(
    () => normalizeTodayOrder(widgetPrefs.sectionOrder),
    [widgetPrefs.sectionOrder]
  );

  const showPulseBlock =
    widgetPrefs.showKpis && (secOn("expenses") || workspaceConfig.features.pomodoro);
  const showRoutineBlock = showWaterBox || showWorkoutBox;
  const showBirthdaysBlock =
    secOn("birthdays") && widgetPrefs.showBirthdays && upcomingBirthdays.length > 0;

  const isBlockVisible = (id: TodayBlockId): boolean => {
    switch (id) {
      case "briefing":
        return widgetPrefs.showBriefing;
      case "classes":
        return showClassesCard;
      case "sports":
        return showSportsCard;
      case "tasks":
        return showTasksCard;
      case "exams":
        return showExamsCard;
      case "todos":
        return showTodosCard;
      case "goals":
        return showGoalsCard;
      case "routine":
        return showRoutineBlock;
      case "backpack":
        return showBackpackCard && Boolean(state.dailyKit);
      case "weather":
        return showWeatherCard;
      case "birthdays":
        return showBirthdaysBlock;
    }
  };

  const orderedLayoutGroups = useMemo(() => {
    const groups: Array<
      | { kind: "full"; id: TodayBlockId }
      | { kind: "cards"; ids: TodayBlockId[] }
    > = [];

    for (const id of orderedBlocks) {
      if (!isBlockVisible(id)) continue;
      const meta = TODAY_BLOCK_META_MAP[id];
      if (meta.layout === "card") {
        const last = groups[groups.length - 1];
        if (last && last.kind === "cards") {
          last.ids.push(id);
        } else {
          groups.push({ kind: "cards", ids: [id] });
        }
      } else {
        groups.push({ kind: "full", id });
      }
    }

    return groups;
  }, [
    orderedBlocks,
    widgetPrefs.showBriefing,
    showClassesCard,
    showSportsCard,
    showTasksCard,
    showExamsCard,
    showTodosCard,
    showGoalsCard,
    showRoutineBlock,
    showBackpackCard,
    state.dailyKit,
    showWeatherCard,
    showBirthdaysBlock,
  ]);

  const hiddenWidgetsCount = WIDGET_TOGGLE_ITEMS.filter(
    (w) => !widgetPrefs[w.key] || isWidgetSectionDisabled(w.key)
  ).length;
  const examWeekEnabled = workspaceConfig.features.examWeekMode && secOn("exams");
  const examWeekMode = examWeekEnabled && state.settings.examWeekMode;

  const handlePreviewTomorrow = () => {
    if (!widgetPrefs.showBriefing) {
      updateWidgetPrefs({ showBriefing: true });
    }
    setTomorrowNonce((n) => n + 1);
    window.setTimeout(() => {
      briefingRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 50);
  };

  return (
    <div className="space-y-6">
      {/* Header + Personalizar + Modo Estudio + Semana de Exámenes */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            {DAY_NAMES[todayWeekday]} · {formatShortDate(today)} · Ciclo {state.activeCycle}
          </p>
          <h1 className="text-2xl sm:text-[32px] font-bold tracking-tight leading-tight">
            {examWeekMode ? "Modo Semana de Exámenes" : `${getGreeting()}`}
          </h1>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {examWeekEnabled && (
            <div
              className="nv-segmented"
              role="tablist"
              aria-label="Modo de vista del resumen"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!examWeekMode}
                onClick={() => {
                  if (examWeekMode) onToggleExamWeekMode();
                }}
                className={`nv-seg-btn px-3.5 py-1.5 text-xs whitespace-nowrap ${
                  !examWeekMode ? "nv-seg-btn-active" : ""
                }`}
              >
                Normal
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={examWeekMode}
                onClick={() => {
                  if (!examWeekMode) onToggleExamWeekMode();
                }}
                className={`nv-seg-btn px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap ${
                  examWeekMode ? "nv-seg-btn-active" : ""
                }`}
              >
                <Flame className="w-3.5 h-3.5 shrink-0" />
                <span>Exámenes</span>
              </button>
            </div>
          )}

          {!examWeekMode && (
            <button
              type="button"
              onClick={() => setCustomizeOpen((o) => !o)}
              className={`w-9 h-9 flex items-center justify-center shrink-0 ${
                customizeOpen ? "nv-btn-primary" : "nv-btn-secondary"
              }`}
              aria-label="Personalizar bloques de Resumen de Hoy"
              title={
                hiddenWidgetsCount > 0
                  ? `Personalizar bloques (${WIDGET_TOGGLE_ITEMS.length - hiddenWidgetsCount}/${WIDGET_TOGGLE_ITEMS.length} activos)`
                  : "Personalizar bloques de Resumen de Hoy"
              }
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* PANEL PERSONALIZAR RESUMEN DE HOY */}
      {!examWeekMode && customizeOpen && (
        <section className="nv-card p-5 space-y-4">
          <div className="nv-section-head pb-3">
            <div className="flex items-center gap-2.5">
              <IconTile tone="accent" size="sm">
                <SlidersHorizontal className="w-4 h-4" />
              </IconTile>
              <div>
                <h2 className="text-[14px] font-bold leading-tight">
                  Personalizar Resumen de Hoy
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Elige qué bloques mostrar y activa el ocultado inteligente.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => updateWidgetPrefs(DEFAULT_TODAY_WIDGETS)}
                className="nv-btn-ghost px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Restablecer
              </button>
              <button
                type="button"
                onClick={() => setCustomizeOpen(false)}
                className="nv-btn-secondary w-8 h-8 flex items-center justify-center"
                aria-label="Cerrar personalización"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Master Smart Auto-Hide Toggle */}
          <button
            type="button"
            onClick={() => {
              setTempRevealAll(false);
              updateWidgetPrefs({ autoHideCompleted: !widgetPrefs.autoHideCompleted });
            }}
            className={`w-full p-3.5 rounded-[12px] border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
              widgetPrefs.autoHideCompleted
                ? "bg-[var(--accent-soft)] border-[var(--accent)]/25"
                : "bg-[var(--surface-alt)] border-[var(--border)]"
            }`}
          >
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-bold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                Ocultado automático inteligente (Modo Limpio)
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Oculta lo que ya completaste hoy y los apartados vacíos para mostrar solo lo pendiente.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-[8px] text-[11px] font-semibold shrink-0 ${
                widgetPrefs.autoHideCompleted
                  ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]"
              }`}
            >
              {widgetPrefs.autoHideCompleted ? "Activo" : "Inactivo"}
            </span>
          </button>

          {/* Individual Widget Switches */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {WIDGET_TOGGLE_ITEMS.map((item) => {
              const lockedOff = isWidgetSectionDisabled(item.key);
              const active = Boolean(widgetPrefs[item.key]) && !lockedOff;
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={lockedOff}
                  onClick={() => updateWidgetPrefs({ [item.key]: !widgetPrefs[item.key] })}
                  className={`px-3 py-2.5 rounded-[10px] border text-left flex items-center justify-between gap-2 transition-colors ${
                    lockedOff
                      ? "bg-[var(--surface-alt)]/40 border-[var(--border)] opacity-50 cursor-not-allowed"
                      : active
                      ? "bg-[var(--surface)] border-[var(--border-strong)] cursor-pointer"
                      : "bg-[var(--surface-alt)]/60 border-[var(--border)] opacity-65 cursor-pointer"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{item.label}</p>
                    <p className="text-[10px] text-[var(--text-soft)] truncate">
                      {lockedOff ? "Desactivada en Configuración" : item.hint}
                    </p>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-[6px] flex items-center justify-center shrink-0 ${
                      active
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "bg-[var(--surface-alt)] border border-[var(--border-strong)] text-transparent"
                    }`}
                  >
                    <Check className="w-3 h-3" />
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border)]">
            <p className="text-[11px] text-[var(--text-soft)]">
              Pulso del mes y estudio va siempre primero. Puedes enumerar el orden del resto en Opciones.
            </p>
            <button
              type="button"
              onClick={() => onNavigate("settings")}
              className="nv-btn-ghost px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-text)] inline-flex items-center gap-1"
            >
              Ordenar en Configuración
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </section>
      )}

      {/* MODO SEMANA DE EXÁMENES */}
      {examWeekMode ? (
        <div className="space-y-5">
          <div className="nv-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <IconTile tone="warning">
                <Flame className="w-5 h-5" />
              </IconTile>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold">
                  Enfoque total: {examWeekExams.length} examen(es) en los próximos 12 días
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Distracciones ocultas. Repasa los temas pendientes por bloque y lanza Pomodoro directo.
                </p>
              </div>
            </div>
            <span className="font-mono-num text-xs font-semibold text-[var(--accent-text)]">
              {weeklyStudyHours} h estudiadas esta semana
            </span>
          </div>

          {examWeekExams.length === 0 ? (
            <div className="nv-card p-12 text-center space-y-2">
              <p className="text-base font-semibold">No tienes exámenes en los próximos 12 días</p>
              <p className="text-xs text-[var(--text-muted)]">
                Programa nuevos exámenes en la sección Exámenes o desactiva este modo.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {examWeekExams.map((ex) => {
                const course = state.courses.find((c) => c.id === ex.courseId);
                const pendingTopics = course
                  ? course.topics.filter(
                      (t) => !t.done && (!ex.blockName || t.block === ex.blockName)
                    )
                  : [];

                return (
                  <div key={ex.id} className="nv-card p-6 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-[var(--accent-text)]">
                          {ex.daysLeft === 0
                            ? "Hoy"
                            : ex.daysLeft === 1
                            ? "Mañana"
                            : `En ${ex.daysLeft} días`}{" "}
                          · {formatShortDate(ex.date)} {ex.time ? `· ${ex.time}` : ""}
                        </p>
                        <h3 className="text-lg font-bold">{ex.title}</h3>
                        <p className="text-xs text-[var(--text-muted)]">
                          {ex.courseName} {ex.room ? `· ${ex.room}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartPomodoro(`Repaso: ${ex.title}`, ex.courseId)}
                        className="nv-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Timer className="w-3.5 h-3.5" />
                        Pomodoro
                      </button>
                    </div>

                    <div className="space-y-2 pt-3 border-t border-[var(--border)]">
                      <p className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5" />
                        Temas pendientes {ex.blockName ? `(${ex.blockName})` : ""} · {pendingTopics.length}
                      </p>
                      {pendingTopics.length === 0 ? (
                        <p className="text-xs text-[var(--success)] font-medium py-2">
                          Todos los temas de este bloque están repasados.
                        </p>
                      ) : (
                        <div className="divide-y divide-[var(--border)]">
                          {pendingTopics.map((tp) => (
                            <div
                              key={tp.id}
                              className="py-2.5 flex items-center justify-between gap-2"
                            >
                              <button
                                type="button"
                                onClick={() => course && onToggleTopic(course.id, tp.id)}
                                className="flex items-center gap-2.5 text-left text-xs min-w-0 cursor-pointer"
                              >
                                <Square className="w-3.5 h-3.5 text-[var(--text-soft)] shrink-0" />
                                <span className="truncate font-medium">
                                  S{String(tp.week).padStart(2, "0")} · {tp.title}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onStartPomodoro(`${course?.code || "Estudio"}: ${tp.title}`, course?.id)
                                }
                                className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline shrink-0 cursor-pointer"
                              >
                                25m
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* RESUMEN DE HOY — PULSO SIEMPRE PRIMERO + ORDEN NUMERADO DESDE OPCIONES */
        <div className="space-y-5">
          {/* #1 FIJO SIEMPRE PRIMERO — PULSO DEL MES Y ESTUDIO */}
          {showPulseBlock && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-0.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-soft)]">
                  Pulso del mes y estudio
                </p>
              </div>
              <div
                className={`grid grid-cols-1 ${
                  secOn("expenses") && workspaceConfig.features.pomodoro
                    ? "sm:grid-cols-3"
                    : secOn("expenses")
                    ? "sm:grid-cols-2"
                    : ""
                } gap-4`}
              >
                {secOn("expenses") && (
                  <button
                    type="button"
                    onClick={() => onNavigate("expenses")}
                    className="nv-card nv-card-interactive p-4 text-left cursor-pointer space-y-2.5 group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <IconTile tone="accent" size="sm">
                        <SectionDuotoneIcon section="expenses" className="w-4 h-4" active />
                      </IconTile>
                      <ArrowUpRight className="w-4 h-4 text-[var(--text-soft)] group-hover:text-[var(--accent-text)] transition-colors" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[var(--text-muted)]">
                        Disponible libre del mes
                      </p>
                      <p className="text-2xl font-bold font-mono-num tracking-tight mt-0.5">
                        {formatMoney(financeSummary.freeBalance, state.expenses.currency)}
                      </p>
                      <p className="text-[11px] text-[var(--text-soft)] font-mono-num mt-0.5">
                        Gastado {formatMoney(financeSummary.spent, state.expenses.currency)}
                      </p>
                    </div>
                  </button>
                )}

                {secOn("expenses") && (
                  <button
                    type="button"
                    onClick={() => onNavigate("expenses")}
                    className="nv-card nv-card-interactive p-4 text-left cursor-pointer space-y-2.5 group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <IconTile tone="success" size="sm">
                        <Bus className="w-4 h-4" />
                      </IconTile>
                      <ArrowUpRight className="w-4 h-4 text-[var(--text-soft)] group-hover:text-[var(--accent-text)] transition-colors" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[var(--text-muted)]">
                        Pasajes por semana
                      </p>
                      <p className="text-2xl font-bold font-mono-num tracking-tight mt-0.5">
                        {formatMoney(financeSummary.weeklyCommute, state.expenses.currency)}
                      </p>
                      <p className="text-[11px] text-[var(--text-soft)] tabular-nums mt-0.5">
                        {state.expenses.commuteDaysPerWeek} días/sem ·{" "}
                        {state.expenses.commuteLegs.length} tramos
                      </p>
                    </div>
                  </button>
                )}

                {workspaceConfig.features.pomodoro && (
                  <div className="nv-card p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <IconTile tone="warning" size="sm">
                        <Timer className="w-4 h-4" />
                      </IconTile>
                      <span className="text-[11px] font-medium text-[var(--text-soft)]">
                        Esta semana
                      </span>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[var(--text-muted)]">Horas de estudio</p>
                      <p className="text-2xl font-bold font-mono-num tracking-tight mt-0.5">
                        {weeklyStudyHours} h
                      </p>
                      <p className="text-[11px] text-[var(--text-soft)] tabular-nums mt-0.5">
                        {state.pomodoroSessions.filter((s) => s.date >= weekStart).length} sesiones
                        Pomodoro
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Alerta crítica de inhabilitación por faltas (límite 30%) */}
          {secOn("courses") && attendanceAlerts.length > 0 && (
            <section
              className="nv-card px-5 py-4 space-y-2.5 border"
              style={{
                borderColor: attendanceAlerts.some(
                  (a) => a.info.status === "inhabilitado" || a.info.status === "critico"
                )
                  ? "color-mix(in srgb, var(--danger) 35%, transparent)"
                  : "color-mix(in srgb, var(--warning) 35%, transparent)",
              }}
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle
                  className="w-4 h-4 shrink-0"
                  style={{
                    color: attendanceAlerts.some(
                      (a) => a.info.status === "inhabilitado" || a.info.status === "critico"
                    )
                      ? "var(--danger)"
                      : "var(--warning)",
                  }}
                />
                <p className="text-xs font-bold">
                  Control de inhabilitación por faltas (máx. 30%)
                </p>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {attendanceAlerts.map(({ course, info }) => {
                  const isSevere = info.status === "inhabilitado" || info.status === "critico";
                  return (
                    <button
                      key={course.id}
                      type="button"
                      onClick={() => onOpenCourse(course.id)}
                      className="w-full py-2 first:pt-0.5 last:pb-0 flex flex-wrap items-center justify-between gap-2 text-left hover:opacity-85 transition-opacity cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: course.color }}
                        />
                        <span className="text-xs font-semibold truncate">
                          {course.code} · {course.name}
                        </span>
                      </div>
                      <span
                        className="text-xs font-mono-num font-semibold shrink-0"
                        style={{ color: isSevere ? "var(--danger)" : "var(--warning)" }}
                      >
                        {info.status === "inhabilitado"
                          ? `Inhabilitado (${info.absencePercent}% faltas · ${info.absences}/${info.maxAllowedAbsences})`
                          : info.remainingAbsences <= 0
                          ? `Al límite (${info.absences}/${info.maxAllowedAbsences} faltas · 0 restantes)`
                          : `${info.absences}/${info.maxAllowedAbsences} faltas · te queda${
                              info.remainingAbsences === 1 ? "" : "n"
                            } ${info.remainingAbsences}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* ESTADO "DÍA DESPEJADO" (Cuando ya no quedan pendientes accionables hoy) */}
          {isDayClear && (
            <section className="nv-card px-6 py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <IconTile tone="success" size="md">
                  <CheckCircle2 className="w-5 h-5" />
                </IconTile>
                <div className="space-y-1">
                  <h2 className="text-base font-bold leading-tight">
                    Día despejado — todo al día por hoy
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] max-w-lg leading-relaxed">
                    No tienes clases sin registrar, prácticas deportivas pendientes ni tareas en cola.
                    Puedes descansar o revisar qué te espera mañana.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handlePreviewTomorrow}
                  className="nv-btn-primary h-9 px-3.5 text-xs inline-flex items-center gap-1.5"
                >
                  <Moon className="w-3.5 h-3.5" />
                  Ver adelanto de mañana
                </button>
                {workspaceConfig.features.studyFocusMode && (
                  <button
                    type="button"
                    onClick={() => onOpenFocusMode()}
                    className="nv-btn-secondary h-9 px-3.5 text-xs inline-flex items-center gap-1.5"
                  >
                    <Headphones className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                    Modo Estudio
                  </button>
                )}
              </div>
            </section>
          )}

          {/* BLOQUES ORDENABLES (#2 al #12 configurados en Configuración → Opciones) */}
          {orderedLayoutGroups.map((group, groupIdx) => {
            const renderBlock = (id: TodayBlockId) => {
              switch (id) {
                case "briefing":
                  return (
                    <div key="briefing" ref={briefingRef}>
                      <TodayBriefingCard
                        state={state}
                        switchToTomorrowNonce={tomorrowNonce}
                        onOpenCourse={onOpenCourse}
                        onNavigate={onNavigate}
                        onOpenFocusMode={onOpenFocusMode}
                      />
                    </div>
                  );

                case "classes":
                  return (
                    <section key="classes" className="nv-card p-5 flex flex-col justify-between gap-4">
                      <div className="space-y-3.5">
                        <div className="nv-section-head">
                          <div className="flex items-center gap-2.5">
                            <IconTile tone="accent" size="sm">
                              <SectionDuotoneIcon section="schedule" className="w-4 h-4" active />
                            </IconTile>
                            <div>
                              <h2 className="text-[15px] font-bold leading-tight">Clases de hoy</h2>
                              <p className="text-[11px] text-[var(--text-soft)]">
                                {DAY_NAMES[todayWeekday]} ·{" "}
                                {effectiveAutoHide
                                  ? `${visibleClassesList.length} por registrar`
                                  : "Marca asistencia rápida"}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onNavigate("schedule")}
                            className="nv-btn-ghost px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)]"
                          >
                            Ver horario
                          </button>
                        </div>

                        {visibleClassesList.length === 0 ? (
                          <p className="text-sm text-[var(--text-muted)] py-4">
                            No tienes clases programadas para hoy.
                          </p>
                        ) : (
                          <div className="divide-y divide-[var(--border)]">
                            {visibleClassesList.map((cls) => {
                              const logged = markedClassesToday[cls.slotKey];
                              const attRisk = cls.attendance.status !== "seguro";
                              return (
                                <div
                                  key={cls.slotKey}
                                  className="py-3 first:pt-1 last:pb-0 flex flex-wrap items-center justify-between gap-2.5"
                                >
                                  <button
                                    type="button"
                                    onClick={() => onOpenCourse(cls.courseId)}
                                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                                  >
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: cls.color }}
                                    />
                                    <div className="min-w-0">
                                      <p className="text-sm font-semibold truncate group-hover:text-[var(--accent-text)] transition-colors">
                                        {cls.courseName}
                                      </p>
                                      <p className="text-xs text-[var(--text-muted)] font-mono-num">
                                        {cls.start}–{cls.end} {cls.room ? `· ${cls.room}` : ""}
                                      </p>
                                      <p
                                        className="text-[11px] font-mono-num mt-0.5"
                                        style={{
                                          color:
                                            cls.attendance.status === "inhabilitado" ||
                                            cls.attendance.status === "critico"
                                              ? "var(--danger)"
                                              : attRisk
                                              ? "var(--warning)"
                                              : "var(--text-soft)",
                                        }}
                                      >
                                        Asist. {cls.attendance.attendancePercent}% ·{" "}
                                        {cls.attendance.remainingAbsences <= 0
                                          ? "Sin margen de faltas"
                                          : `${cls.attendance.remainingAbsences} falta${
                                              cls.attendance.remainingAbsences === 1 ? "" : "s"
                                            } disp.`}
                                      </p>
                                    </div>
                                  </button>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {logged ? (
                                      <span
                                        className="text-[11px] font-semibold px-2.5 py-1 rounded-[8px]"
                                        style={{
                                          backgroundColor:
                                            logged === "present"
                                              ? "var(--success-bg)"
                                              : "var(--danger-bg)",
                                          color:
                                            logged === "present" ? "var(--success)" : "var(--danger)",
                                        }}
                                      >
                                        {logged === "present" ? "Asistió" : "Faltó"}
                                      </span>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleMarkClass(cls.courseId, cls.slotKey, "present")
                                          }
                                          className="nv-btn-secondary px-2.5 py-1 text-[11px] font-semibold hover:text-[var(--success)]"
                                        >
                                          Asistí
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleMarkClass(cls.courseId, cls.slotKey, "absent")
                                          }
                                          className="nv-btn-secondary px-2.5 py-1 text-[11px] font-semibold hover:text-[var(--danger)]"
                                        >
                                          Falté
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </section>
                  );

                case "sports":
                  return (
                    <section key="sports" className="nv-card p-5 space-y-3.5">
                      <div className="nv-section-head">
                        <div className="flex items-center gap-2.5">
                          <IconTile tone="success" size="sm">
                            <Trophy className="w-4 h-4" />
                          </IconTile>
                          <div>
                            <h2 className="text-[15px] font-bold leading-tight">Deporte de hoy</h2>
                            <p className="text-[11px] text-[var(--text-soft)]">
                              Práctica programada · Mantén tu racha activa
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate("sports")}
                          className="nv-btn-ghost px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)]"
                        >
                          Ver Deporte
                        </button>
                      </div>

                      <div className="divide-y divide-[var(--border)]">
                        {visibleSportsList.map((sp) => (
                          <div
                            key={sp.activityId}
                            className="py-3 first:pt-1 last:pb-0 flex flex-wrap items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: sp.color }}
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold truncate">{sp.name}</p>
                                <p className="text-xs text-[var(--text-muted)] font-mono-num">
                                  {sp.start}–{sp.end}
                                  {sp.place ? ` · ${sp.place}` : ""}
                                </p>
                                <p className="text-[11px] text-[var(--text-soft)] mt-0.5 inline-flex items-center gap-1">
                                  <Flame className="w-3 h-3 text-[var(--warning)]" />
                                  Racha actual:{" "}
                                  <strong className="font-mono-num text-[var(--text)]">
                                    {sp.streak}
                                  </strong>
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {sp.statusToday ? (
                                <button
                                  type="button"
                                  onClick={() => handleSetSportAttendanceToday(sp.activityId, null)}
                                  className="text-[11px] font-semibold px-2.5 py-1 rounded-[8px] cursor-pointer"
                                  style={{
                                    backgroundColor:
                                      sp.statusToday === "attended"
                                        ? "var(--success-bg)"
                                        : "var(--danger-bg)",
                                    color:
                                      sp.statusToday === "attended"
                                        ? "var(--success)"
                                        : "var(--danger)",
                                  }}
                                  title="Clic para deshacer"
                                >
                                  {sp.statusToday === "attended" ? "Asistí" : "Falté"}
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSetSportAttendanceToday(sp.activityId, "attended")
                                    }
                                    className="nv-btn-secondary px-2.5 py-1 text-[11px] font-semibold hover:text-[var(--success)]"
                                  >
                                    Asistí
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSetSportAttendanceToday(sp.activityId, "missed")
                                    }
                                    className="nv-btn-secondary px-2.5 py-1 text-[11px] font-semibold hover:text-[var(--danger)]"
                                  >
                                    Falté
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  );

                case "tasks":
                  return (
                    <section key="tasks" className="nv-card p-5 space-y-3.5">
                      <div className="nv-section-head">
                        <div className="flex items-center gap-2.5">
                          <IconTile tone="neutral" size="sm">
                            <SectionDuotoneIcon section="tasks" className="w-4 h-4" active />
                          </IconTile>
                          <div>
                            <h2 className="text-[15px] font-bold leading-tight">Tareas académicas</h2>
                            <p className="text-[11px] text-[var(--text-soft)] tabular-nums">
                              {pendingTasks.length} en cola
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate("tasks")}
                          className="nv-btn-ghost px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)]"
                        >
                          Gestionar
                        </button>
                      </div>

                      {pendingTasks.length === 0 ? (
                        <p className="text-sm text-[var(--text-muted)] py-4">
                          Todo al día. Sin tareas pendientes.
                        </p>
                      ) : (
                        <div className="divide-y divide-[var(--border)]">
                          {pendingTasks.map((t) => {
                            const course = state.courses.find((c) => c.id === t.courseId);
                            const overdue = t.dueDate && t.dueDate < today;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => onToggleTask(t.id)}
                                className="w-full py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface-alt)]/60 -mx-2 px-2 rounded-[9px] transition-colors cursor-pointer"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {t.done ? (
                                    <CheckSquare className="w-4 h-4 text-[var(--accent)] shrink-0" />
                                  ) : (
                                    <Square className="w-4 h-4 text-[var(--text-soft)] shrink-0" />
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-medium truncate">{t.title}</p>
                                    <p className="text-[11px] text-[var(--text-soft)]">
                                      {course ? `${course.code} · ` : ""}
                                      {t.dueDate ? formatShortDate(t.dueDate) : "Sin fecha"}
                                    </p>
                                  </div>
                                </div>
                                {overdue && (
                                  <span className="text-[11px] font-semibold text-[var(--danger)] shrink-0">
                                    Vencida
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );

                case "exams":
                  return (
                    <section key="exams" className="nv-card p-5 space-y-3.5">
                      <div className="nv-section-head">
                        <div className="flex items-center gap-2.5">
                          <IconTile tone="danger" size="sm">
                            <SectionDuotoneIcon section="exams" className="w-4 h-4" active />
                          </IconTile>
                          <div>
                            <h2 className="text-[15px] font-bold leading-tight">Próximos exámenes</h2>
                            <p className="text-[11px] text-[var(--text-soft)]">Cuenta regresiva</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate("exams")}
                          className="nv-btn-ghost px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)]"
                        >
                          Ver todos
                        </button>
                      </div>

                      {upcomingExams.length === 0 ? (
                        <p className="text-sm text-[var(--text-muted)] py-4">
                          Sin exámenes próximos registrados.
                        </p>
                      ) : (
                        <div className="divide-y divide-[var(--border)]">
                          {upcomingExams.slice(0, 4).map((ex) => (
                            <div
                              key={ex.id}
                              className="py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold truncate">{ex.title}</p>
                                <p className="text-xs text-[var(--text-muted)]">
                                  {formatShortDate(ex.date)} {ex.time ? `· ${ex.time}` : ""}{" "}
                                  {ex.room ? `· ${ex.room}` : ""}
                                </p>
                              </div>
                              <span
                                className={`text-xs font-semibold font-mono-num shrink-0 ${
                                  ex.daysLeft <= 3
                                    ? "text-[var(--danger)]"
                                    : ex.daysLeft <= 7
                                    ? "text-[var(--warning)]"
                                    : "text-[var(--accent-text)]"
                                }`}
                              >
                                {ex.daysLeft === 0
                                  ? "Hoy"
                                  : ex.daysLeft === 1
                                  ? "Mañana"
                                  : `En ${ex.daysLeft} d`}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  );

                case "todos":
                  return (
                    <section key="todos" className="nv-card p-5 space-y-3.5">
                      <div className="nv-section-head">
                        <div className="flex items-center gap-2.5">
                          <IconTile tone="success" size="sm">
                            <SectionDuotoneIcon section="todos" className="w-4 h-4" active />
                          </IconTile>
                          <div>
                            <h2 className="text-[15px] font-bold leading-tight">To-Do prioritarios</h2>
                            <p className="text-[11px] text-[var(--text-soft)]">
                              Tus 3 pendientes personales clave
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate("todos")}
                          className="nv-btn-ghost px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)]"
                        >
                          Abrir To-Do
                        </button>
                      </div>

                      {priorityTodos.length === 0 ? (
                        <p className="text-sm text-[var(--text-muted)] py-4">
                          Sin pendientes en tu To-Do List. Todo despejado por ahora.
                        </p>
                      ) : (
                        <div className="divide-y divide-[var(--border)]">
                          {priorityTodos.map((td) => (
                            <button
                              key={td.id}
                              type="button"
                              onClick={() => onToggleTodo(td.id)}
                              className="w-full py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface-alt)]/60 -mx-2 px-2 rounded-[9px] transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-4 h-4 rounded-full border-2 border-[var(--border-strong)] shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold truncate">{td.text}</p>
                                  <p className="text-[11px] text-[var(--text-soft)]">
                                    {td.list}
                                    {td.subItems && td.subItems.length > 0
                                      ? ` · ${td.subItems.filter((s) => s.done).length}/${td.subItems.length} pasos`
                                      : ""}
                                  </p>
                                </div>
                              </div>
                              {td.starred && (
                                <Star className="w-3.5 h-3.5 text-[var(--warning)] fill-current shrink-0" />
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  );

                case "goals":
                  return (
                    <section key="goals" className="nv-card p-5 space-y-3.5">
                      <div className="nv-section-head">
                        <div className="flex items-center gap-2.5">
                          <IconTile tone="accent" size="sm">
                            <Flag className="w-4 h-4" />
                          </IconTile>
                          <div>
                            <h2 className="text-[15px] font-bold leading-tight">Metas fijadas</h2>
                            <p className="text-[11px] text-[var(--text-soft)]">
                              Avanza un paso hoy en tus proyectos personales
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate("goals")}
                          className="nv-btn-ghost px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)]"
                        >
                          Ver metas
                        </button>
                      </div>

                      <div className="divide-y divide-[var(--border)]">
                        {pinnedGoals.slice(0, 3).map((goal) => {
                          const total = goal.steps.length;
                          const done = goal.steps.filter((s) => s.done).length;
                          const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                          const nextStep = goal.steps.find((s) => !s.done);

                          return (
                            <div key={goal.id} className="py-3 first:pt-1 last:pb-0 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: goal.color }}
                                  />
                                  <p className="text-xs font-bold truncate">{goal.title}</p>
                                </div>
                                <span className="text-[11px] font-mono-num font-semibold text-[var(--text-muted)] shrink-0">
                                  {pct}%
                                </span>
                              </div>

                              <div className="h-1.5 w-full rounded-full bg-[var(--surface-alt)] overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{ width: `${pct}%`, backgroundColor: goal.color }}
                                />
                              </div>

                              {nextStep ? (
                                <button
                                  type="button"
                                  onClick={() => handleToggleGoalStep(goal.id, nextStep.id)}
                                  className="w-full text-left flex items-center gap-2 text-xs text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                                >
                                  <Square className="w-3.5 h-3.5 text-[var(--text-soft)] shrink-0" />
                                  <span className="truncate">Siguiente: {nextStep.title}</span>
                                </button>
                              ) : (
                                <p className="text-[11px] text-[var(--success)] font-medium">
                                  Todos los pasos actuales completados
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );

                case "routine":
                  return (
                    <div
                      key="routine"
                      className={`grid grid-cols-1 ${
                        showWaterBox && showWorkoutBox ? "md:grid-cols-2" : ""
                      } gap-3.5`}
                    >
                      {showWaterBox && (
                        <div className="nv-card px-4 py-3 flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => onNavigate("health")}
                            className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                          >
                            <IconTile tone={waterDone ? "success" : "accent"} size="sm">
                              <Droplets className="w-4 h-4" />
                            </IconTile>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold group-hover:text-[var(--accent-text)] transition-colors">
                                Hidratación de hoy
                              </p>
                              <p className="text-xs text-[var(--text-muted)] font-mono-num">
                                {(waterToday / 1000).toFixed(2)} / {(waterGoal / 1000).toFixed(1)} L (
                                {waterPct}%)
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickAddWater(250)}
                            className="nv-btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1 shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            250 ml
                          </button>
                        </div>
                      )}

                      {showWorkoutBox && (
                        <div className="nv-card px-4 py-3 flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => onNavigate("body")}
                            className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                          >
                            <IconTile tone={trainedToday ? "success" : "warning"} size="sm">
                              <Dumbbell className="w-4 h-4" />
                            </IconTile>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold group-hover:text-[var(--accent-text)] transition-colors">
                                Entrenamiento de hoy
                              </p>
                              <p className="text-xs text-[var(--text-muted)] truncate">
                                {trainedToday
                                  ? `${todayWorkout?.label || "Completado"}${
                                      todayWorkout?.minutes ? ` · ${todayWorkout.minutes} min` : ""
                                    }`
                                  : "Sin registrar todavía"}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={onQuickToggleWorkoutToday}
                            className={`px-3 py-1.5 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                              trainedToday
                                ? "bg-[var(--success-bg)] text-[var(--success)] border border-[var(--success)]/20"
                                : "nv-btn-secondary"
                            }`}
                          >
                            {trainedToday ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Hecho
                              </>
                            ) : (
                              "Marcar hoy"
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  );

                case "backpack":
                  return state.dailyKit ? (
                    <TodayBackpackChecklist
                      key="backpack"
                      dailyKit={state.dailyKit}
                      hasLabToday={todaysClasses.some(
                        (c) => /lab/i.test(c.type || "") || /lab/i.test(c.courseName)
                      )}
                      onUpdateDailyKit={onUpdateDailyKit}
                    />
                  ) : null;

                case "weather":
                  return (
                    <TodayWeatherCard
                      key="weather"
                      city={state.health.city || "Lima"}
                      onChangeCity={onChangeCity}
                    />
                  );

                case "birthdays":
                  return (
                    <section key="birthdays" className="nv-card p-5 space-y-3">
                      <div className="nv-section-head pb-2.5">
                        <div className="flex items-center gap-2.5">
                          <IconTile tone="success" size="sm">
                            <SectionDuotoneIcon section="birthdays" className="w-4 h-4" active />
                          </IconTile>
                          <h2 className="text-sm font-bold leading-tight">
                            Cumpleaños cercanos (próximos 7 días)
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate("birthdays")}
                          className="nv-btn-ghost px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)] inline-flex items-center gap-1"
                        >
                          Ver todos
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {upcomingBirthdays.map((b) => (
                          <div
                            key={b.id}
                            className="nv-subpanel px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-xl shrink-0">{b.avatar}</span>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">{b.name}</p>
                                <p className="text-[11px] text-[var(--text-muted)]">
                                  {b.info.turningAge} años · {formatShortDate(b.info.nextISO)}
                                </p>
                              </div>
                            </div>
                            <span className="text-[11px] font-semibold text-[var(--accent-text)] shrink-0">
                              {b.info.countdownLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  );
              }
            };

            if (group.kind === "cards") {
              return (
                <div
                  key={`cards-${groupIdx}-${group.ids.join("-")}`}
                  className={`grid grid-cols-1 ${
                    group.ids.length > 1 ? "lg:grid-cols-2" : ""
                  } gap-5`}
                >
                  {group.ids.map((id) => renderBlock(id))}
                </div>
              );
            }

            return renderBlock(group.id);
          })}

          {/* 6. BARRA DISCRETA "COMPLETADO HOY" (Solo cuando el ocultado automático está activo) */}
          {widgetPrefs.autoHideCompleted && (completedSummaryItems.length > 0 || tempRevealAll) && (
            <section className="nv-subpanel px-4 py-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowHiddenDrawer((v) => !v)}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)]" />
                  <span>
                    {completedSummaryItems.length}{" "}
                    {completedSummaryItems.length === 1
                      ? "bloque completado hoy"
                      : "bloques completados hoy"}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      showHiddenDrawer ? "rotate-180" : ""
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setTempRevealAll((v) => !v)}
                  className="nv-btn-ghost px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1.5"
                >
                  {tempRevealAll ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Volver a ocultar completados
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Mostrar todo temporalmente
                    </>
                  )}
                </button>
              </div>

              {showHiddenDrawer && completedSummaryItems.length > 0 && (
                <div className="pt-2.5 border-t border-[var(--border)] flex flex-wrap gap-2">
                  {completedSummaryItems.map((item) => (
                    <div
                      key={item.id}
                      className="px-3 py-1.5 rounded-[9px] bg-[var(--surface)] border border-[var(--border)] text-[11px] flex items-center gap-2"
                    >
                      <Check className="w-3 h-3 text-[var(--success)] shrink-0" />
                      <span className="font-semibold text-[var(--text)]">{item.label}</span>
                      <span className="text-[var(--text-soft)]">· {item.detail}</span>
                      {item.onUndo && (
                        <button
                          type="button"
                          onClick={item.onUndo}
                          className="ml-1 font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                        >
                          {item.undoLabel || "Deshacer"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
