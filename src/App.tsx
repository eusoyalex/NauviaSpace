import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Menu,
  Search,
  Plus,
  X,
  ShieldAlert,
  ChevronRight,
  ChevronDown,
  Cloud,
  LogIn,
  GraduationCap,
  Sparkles,
  Timer,
} from "lucide-react";
import { onAuthStateChanged, type User } from "firebase/auth";
import type {
  AppState,
  Course,
  CustomReminderItem,
  ParsedSyllabus,
  ReminderPreferences,
  SectionId,
  ThemeId,
  TopicItem,
} from "./types";
import { createSeedState, LEGACY_STORAGE_KEY, STORAGE_KEY } from "./data/seedData";
import { computeBirthdayInfo, diffDaysISO, todayISO, uid } from "./utils/helpers";
import { normalizeReminderPrefs } from "./utils/reminders";
import {
  isSectionEnabled,
  normalizeTodayWidgets,
  normalizeWorkspaceConfig,
} from "./utils/workspaceConfig";
import {
  auth,
  computeSectionHashes,
  loadWorkspaceFromCloud,
  signInWithGoogle,
  signOutCloud,
  subscribeWorkspaceCloud,
  syncChangedWorkspaceToCloud,
  type WorkspaceSectionKey,
} from "./firebase";
import { CoursesView } from "./components/CoursesView";
import { CourseDetailView } from "./components/CourseDetailView";
import { CourseModal } from "./components/CourseModal";
import { CurriculumView } from "./components/CurriculumView";
import { TodayView } from "./components/TodayView";
import { ExpensesView } from "./components/ExpensesView";
import { BirthdaysView } from "./components/BirthdaysView";
import { BodyView } from "./components/BodyView";
import { SportsView } from "./components/SportsView";
import { GoalsView } from "./components/GoalsView";
import { HealthView } from "./components/HealthView";
import { ScheduleView } from "./components/ScheduleView";
import { ExamsView } from "./components/ExamsView";
import { TasksView } from "./components/TasksView";
import { TodoListView } from "./components/TodoListView";
import { NotesAndLinksView } from "./components/NotesAndLinksView";
import { CalendarView } from "./components/CalendarView";
import { SettingsView } from "./components/SettingsView";
import { GlobalSearchModal } from "./components/GlobalSearchModal";
import { RemindersBell } from "./components/RemindersBell";
import { StudyFocusModal } from "./components/StudyFocusModal";
import { NauviaLogoMark, SectionDuotoneIcon, ThemeIcon } from "./components/NavIcons";
import { useStudyTimer } from "./hooks/useStudyTimer";

const THEME_OPTIONS: Array<{
  id: ThemeId;
  label: string;
  hint: string;
  swatchBg: string;
  swatchAccent: string;
}> = [
  { id: "nauvia", label: "Nauvia", hint: "Claro limpio", swatchBg: "#f6f7f9", swatchAccent: "#1d4ed8" },
  { id: "papel", label: "Papel cálido", hint: "Efecto papel", swatchBg: "#f1e9da", swatchAccent: "#165c3e" },
  { id: "negro", label: "Negro", hint: "Oscuro grafito", swatchBg: "#090b10", swatchAccent: "#38bdf8" },
  { id: "azul", label: "Azul oscuro", hint: "Marino profundo", swatchBg: "#060f1d", swatchAccent: "#06d6f5" },
];

const SECTION_LABELS: Record<SectionId, string> = {
  today: "Resumen de Hoy",
  courses: "Mis Cursos",
  curriculum: "Malla Curricular",
  schedule: "Horario Semanal",
  exams: "Exámenes",
  tasks: "Tareas",
  todos: "To-Do List",
  notes: "Notas y Accesos",
  calendar: "Calendario",
  expenses: "Gastos Mensuales",
  birthdays: "Cumpleaños",
  body: "Cuerpo",
  sports: "Deporte",
  goals: "Metas y Proyectos",
  health: "Salud",
  settings: "Configuración",
};

function normalizeAppState(parsed: AppState): AppState {
  const seed = createSeedState();
  const next: AppState = { ...parsed };

  if (
    typeof next.settings?.spaceName === "string" &&
    /^nauvia\s*[—–-]\s*fabricio\s+space$/i.test(next.settings.spaceName.trim())
  ) {
    next.settings = { ...next.settings, spaceName: "Nauvia" };
  }

  if (!Array.isArray(next.todos)) next.todos = seed.todos;
  if (!Array.isArray(next.todoLists)) next.todoLists = seed.todoLists;

  // Hydrate separated Body state and migrate any legacy workouts from health
  if (!next.body) {
    const legacyWorkouts =
      next.health?.workoutsByDate && Object.keys(next.health.workoutsByDate).length > 0
        ? next.health.workoutsByDate
        : seed.body.workoutsByDate;
    next.body = {
      ...seed.body,
      workoutsByDate: legacyWorkouts,
    };
  } else {
    next.body = {
      ...seed.body,
      ...next.body,
      workoutsByDate: next.body.workoutsByDate ?? {},
      weightLogs: Array.isArray(next.body.weightLogs) ? next.body.weightLogs : seed.body.weightLogs,
      routines: Array.isArray(next.body.routines) ? next.body.routines : seed.body.routines,
    };
  }

  // Hydrate new Health fields for existing localStorage users
  next.health = {
    ...seed.health,
    ...(next.health ?? {}),
    waterByDate: next.health?.waterByDate ?? seed.health.waterByDate,
    workoutsByDate: next.health?.workoutsByDate ?? {},
    sleepGoalHours: next.health?.sleepGoalHours ?? seed.health.sleepGoalHours,
    sleepByDate: next.health?.sleepByDate ?? seed.health.sleepByDate,
    energyByDate: next.health?.energyByDate ?? seed.health.energyByDate,
    habits: Array.isArray(next.health?.habits) ? next.health.habits : seed.health.habits,
    habitLogByDate: next.health?.habitLogByDate ?? seed.health.habitLogByDate,
  };

  // Hydrate new Expenses fields (Metas de ahorro) for existing users
  if (next.expenses) {
    next.expenses = {
      ...seed.expenses,
      ...next.expenses,
      savingsGoals: Array.isArray(next.expenses.savingsGoals)
        ? next.expenses.savingsGoals
        : seed.expenses.savingsGoals,
    };
  }

  // Hydrate Malla Curricular for existing users
  if (!next.curriculum || !Array.isArray(next.curriculum.courses)) {
    next.curriculum = seed.curriculum;
  }

  // Hydrate DailyKit (Checklist antes de salir + Notas y Accesos)
  if (!next.dailyKit) {
    next.dailyKit = seed.dailyKit;
  } else if (seed.dailyKit) {
    next.dailyKit = {
      checklistItems: Array.isArray(next.dailyKit.checklistItems)
        ? next.dailyKit.checklistItems
        : seed.dailyKit.checklistItems,
      checklistDoneByDate: next.dailyKit.checklistDoneByDate ?? {},
      notes: Array.isArray(next.dailyKit.notes) ? next.dailyKit.notes : seed.dailyKit.notes,
      links: Array.isArray(next.dailyKit.links) ? next.dailyKit.links : seed.dailyKit.links,
      studentSnippets: Array.isArray(next.dailyKit.studentSnippets)
        ? next.dailyKit.studentSnippets
        : seed.dailyKit.studentSnippets,
      reminders: normalizeReminderPrefs(next.dailyKit.reminders),
      customReminders: Array.isArray(next.dailyKit.customReminders)
        ? next.dailyKit.customReminders
        : seed.dailyKit.customReminders ?? [],
      sports: next.dailyKit.sports?.activities
        ? next.dailyKit.sports
        : next.dailyKit.sports ?? { activities: [] },
      personalGoals: Array.isArray(next.dailyKit.personalGoals?.items)
        ? next.dailyKit.personalGoals
        : seed.dailyKit.personalGoals ?? { items: [] },
      todayWidgets: next.dailyKit.todayWidgets,
      classMarkedByDate: next.dailyKit.classMarkedByDate ?? {},
      workspaceConfig: normalizeWorkspaceConfig(next.dailyKit.workspaceConfig),
    };
  }

  return next;
}

function loadInitialState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      return createSeedState();
    }
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || !Array.isArray(parsed.courses) || !parsed.settings) {
      return createSeedState();
    }
    return normalizeAppState(parsed);
  } catch {
    return createSeedState();
  }
}

export default function App() {
  const [state, setState] = useState<AppState>(loadInitialState);
  const [activeSection, setActiveSection] = useState<SectionId>("today");
  const [openNavGroup, setOpenNavGroup] = useState<"academico" | "vida" | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [courseModalMode, setCourseModalMode] = useState<"create" | "edit" | null>(null);
  const [dismissedBackupBanner, setDismissedBackupBanner] = useState(false);
  const [dismissedBdayBanner, setDismissedBdayBanner] = useState(false);
  const [reminderTestNonce, setReminderTestNonce] = useState(0);
  const [focusMode, setFocusMode] = useState<{ open: boolean; courseId?: string }>({
    open: false,
  });

  const workspaceConfig = useMemo(
    () => normalizeWorkspaceConfig(state.dailyKit?.workspaceConfig),
    [state.dailyKit?.workspaceConfig]
  );

  const handleCompletePomodoro = useCallback((minutes: number, label: string, courseId?: string) => {
    setState((prev) => ({
      ...prev,
      pomodoroSessions: [
        { id: uid("pom"), date: todayISO(), minutes, label, courseId },
        ...prev.pomodoroSessions,
      ],
    }));
  }, []);

  const studyTimer = useStudyTimer(handleCompletePomodoro);

  // Firebase Auth & Cloud Sync state
  const [authReady, setAuthReady] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [cloudError, setCloudError] = useState<string | null>(null);

  const stateRef = useRef<AppState>(state);
  stateRef.current = state;
  const cloudHydratedRef = useRef(false);
  const lastSyncedHashesRef = useRef<Partial<Record<WorkspaceSectionKey | "profile", string>>>({});
  const knownCloudDocsRef = useRef<Set<string>>(new Set());

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      setAuthReady(true);
      if (!user) {
        cloudHydratedRef.current = false;
        lastSyncedHashesRef.current = {};
        knownCloudDocsRef.current = new Set();
        setCloudSyncStatus("idle");
        setCloudError(null);
      }
    });
    return unsub;
  }, []);

  // Load initial cloud workspace + subscribe to real-time cross-device updates once authenticated
  useEffect(() => {
    if (!authReady || !cloudUser) return;
    let cancelled = false;
    let unsubLive: (() => void) | null = null;

    const initCloud = async () => {
      setCloudSyncStatus("syncing");
      setCloudError(null);
      try {
        const remote = await loadWorkspaceFromCloud(cloudUser);
        if (cancelled) return;

        knownCloudDocsRef.current = remote.existingDocKeys;
        if (remote.exists) {
          const merged = normalizeAppState({
            ...stateRef.current,
            ...remote.partialState,
          });
          lastSyncedHashesRef.current = computeSectionHashes(merged);
          cloudHydratedRef.current = true;
          setState(merged);
          setCloudSyncStatus("synced");
        } else {
          // First sign-in: upload current local workspace cleanly
          const hashes = await syncChangedWorkspaceToCloud(
            cloudUser,
            stateRef.current,
            {},
            knownCloudDocsRef.current
          );
          if (cancelled) return;
          lastSyncedHashesRef.current = hashes;
          cloudHydratedRef.current = true;
          setCloudSyncStatus("synced");
        }

        unsubLive = subscribeWorkspaceCloud(
          cloudUser,
          (partial, keys) => {
            if (cancelled) return;
            for (const k of keys) knownCloudDocsRef.current.add(k);
            setState((prev) => {
              const merged = normalizeAppState({ ...prev, ...partial });
              lastSyncedHashesRef.current = computeSectionHashes(merged);
              return merged;
            });
            setCloudSyncStatus("synced");
          },
          (err) => {
            if (cancelled) return;
            setCloudSyncStatus("error");
            setCloudError(
              err instanceof Error && err.message.includes("Quota exceeded")
                ? "Se alcanzó el límite diario gratuito de la nube. Se restablece mañana."
                : "No se pudo mantener la sincronización en vivo."
            );
          }
        );
      } catch (err: unknown) {
        if (cancelled) return;
        setCloudSyncStatus("error");
        setCloudError(
          err instanceof Error && err.message.includes("Quota exceeded")
            ? "Se alcanzó el límite diario gratuito de Firestore. Tus datos locales están a salvo."
            : "No se pudo conectar con la nube. Tus cambios siguen guardándose en este equipo."
        );
      }
    };

    void initCloud();
    return () => {
      cancelled = true;
      if (unsubLive) unsubLive();
    };
  }, [authReady, cloudUser?.uid]);

  // Debounced diff-aware cloud save (writes ONLY changed sections >= 1.5s after edits)
  useEffect(() => {
    if (!authReady || !cloudUser || !cloudHydratedRef.current) return;
    const currentHashes = computeSectionHashes(state);
    const hasChanges = (Object.keys(currentHashes) as Array<WorkspaceSectionKey | "profile">).some(
      (k) => currentHashes[k] !== lastSyncedHashesRef.current[k]
    );
    if (!hasChanges) return;

    const timer = window.setTimeout(async () => {
      setCloudSyncStatus("syncing");
      try {
        const nextHashes = await syncChangedWorkspaceToCloud(
          cloudUser,
          stateRef.current,
          lastSyncedHashesRef.current,
          knownCloudDocsRef.current
        );
        lastSyncedHashesRef.current = nextHashes;
        setCloudSyncStatus("synced");
        setCloudError(null);
      } catch (err: unknown) {
        setCloudSyncStatus("error");
        setCloudError(
          err instanceof Error && err.message.includes("Quota exceeded")
            ? "Límite diario de nube alcanzado. Tus datos siguen guardándose en localStorage."
            : "Error al guardar en la nube. Reintenta con 'Sincronizar ahora'."
        );
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [state, authReady, cloudUser]);

  const handleSignInGoogle = useCallback(async () => {
    setCloudError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (!msg.includes("popup-closed-by-user")) {
        setCloudError("No se pudo iniciar sesión con Google. Verifica que no esté bloqueada la ventana emergente.");
      }
    }
  }, []);

  const handleSignOutCloud = useCallback(async () => {
    try {
      await signOutCloud();
    } catch {
      // Ignore
    }
  }, []);

  const handleManualSyncNow = useCallback(async () => {
    if (!cloudUser) return;
    setCloudSyncStatus("syncing");
    setCloudError(null);
    try {
      const nextHashes = await syncChangedWorkspaceToCloud(
        cloudUser,
        stateRef.current,
        {},
        knownCloudDocsRef.current
      );
      lastSyncedHashesRef.current = nextHashes;
      setCloudSyncStatus("synced");
    } catch {
      setCloudSyncStatus("error");
      setCloudError("No se pudo sincronizar manualmente.");
    }
  }, [cloudUser]);

  // Apply 4-mode theme attribute & dark class
  useEffect(() => {
    const t = state.settings.theme || "nauvia";
    document.documentElement.setAttribute("data-theme", t);
    if (t === "negro" || t === "azul") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [state.settings.theme]);

  // If active section gets disabled in settings, return safely to Resumen de Hoy
  useEffect(() => {
    if (!isSectionEnabled(workspaceConfig, activeSection)) {
      setActiveSection("today");
      setSelectedCourseId(null);
    }
  }, [workspaceConfig, activeSection]);

  // Ctrl+K / Cmd+K global search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        if (!workspaceConfig.features.globalSearch) return;
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [workspaceConfig.features.globalSearch]);

  // Birthday automatic alert & browser Notification API (1 day before & same day)
  const urgentBirthdays = useMemo(() => {
    return state.birthdays
      .map((b) => ({ ...b, info: computeBirthdayInfo(b.date) }))
      .filter((b) => b.info.daysLeft <= 1)
      .sort((a, b) => a.info.daysLeft - b.info.daysLeft);
  }, [state.birthdays]);

  useEffect(() => {
    if (urgentBirthdays.length === 0) return;
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    const today = todayISO();
    const toNotify = urgentBirthdays.filter(
      (b) => !state.settings.birthdayNotifiedKeys.includes(`${b.id}_${today}`)
    );
    if (toNotify.length === 0) return;

    for (const b of toNotify) {
      new Notification(`Cumpleaños: ${b.avatar} ${b.name}`, {
        body: `${b.info.countdownLabel} · Cumple ${b.info.turningAge} años`,
      });
    }

    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        birthdayNotifiedKeys: [
          ...prev.settings.birthdayNotifiedKeys.slice(-20),
          ...toNotify.map((b) => `${b.id}_${today}`),
        ],
      },
    }));
  }, [urgentBirthdays, state.settings.birthdayNotifiedKeys]);

  // 7-day backup warning check (suppressed when signed in, disabled in options, or dismissed)
  const needsBackupWarning = useMemo(() => {
    if (!workspaceConfig.features.backupAlerts || dismissedBackupBanner || cloudUser) return false;
    if (!state.settings.lastBackupAt) return true;
    return diffDaysISO(state.settings.lastBackupAt, todayISO()) > 7;
  }, [state.settings.lastBackupAt, dismissedBackupBanner, cloudUser, workspaceConfig.features.backupAlerts]);

  const handleSelectTheme = (theme: ThemeId) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, theme } }));
  };

  const handleStartPomodoro = useCallback(
    (label: string, courseId?: string) => {
      studyTimer.startFocusBlock(label, courseId);
      setFocusMode({ open: true, courseId });
    },
    [studyTimer.startFocusBlock]
  );

  const syncExamsFromCourse = (course: Course) => {
    const candidates = course.evaluations.filter(
      (ev) => ev.date && (ev.code === "EP" || ev.code === "EF" || ev.code.startsWith("PC") || ev.weight >= 15)
    );
    if (candidates.length === 0) return;
    setState((prev) => {
      const nextExams = [...prev.exams];
      for (const ev of candidates) {
        const title = `${ev.name} — ${course.code}`;
        if (!nextExams.some((e) => e.courseId === course.id && e.title === title)) {
          const lower = `${ev.code} ${ev.name}`.toLowerCase();
          const blockName =
            lower.includes("parcial") || ev.code === "EP"
              ? "Antes del Parcial"
              : lower.includes("final") || ev.code === "EF"
              ? "Antes del Final"
              : `Antes de ${ev.code}`;
          nextExams.push({
            id: uid("ex"),
            courseId: course.id,
            courseName: course.name,
            title,
            date: ev.date!,
            blockName,
          });
        }
      }
      return { ...prev, exams: nextExams };
    });
  };

  const handleSaveCourse = (course: Course, syncExams?: boolean) => {
    setState((prev) => {
      const exists = prev.courses.some((c) => c.id === course.id);
      const courses = exists
        ? prev.courses.map((c) => (c.id === course.id ? course : c))
        : [course, ...prev.courses];
      const cycles = prev.cycles.includes(course.cycle)
        ? prev.cycles
        : [...prev.cycles, course.cycle];
      return { ...prev, courses, cycles };
    });
    if (syncExams) {
      syncExamsFromCourse(course);
    }
    setCourseModalMode(null);
    setActiveSection("courses");
    setSelectedCourseId(course.id);
  };

  const handleDeleteCourse = (courseId: string) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== courseId),
      exams: prev.exams.filter((e) => e.courseId !== courseId),
    }));
    setCourseModalMode(null);
    setSelectedCourseId(null);
  };

  const handleUpdateCourse = (updated: Course) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.id === updated.id ? updated : c)),
    }));
  };

  const handleSendTopicsToTasks = (course: Course, topics: TopicItem[]) => {
    const today = todayISO();
    setState((prev) => {
      const existingTitles = new Set(prev.tasks.map((t) => t.title.toLowerCase()));
      const additions = topics
        .map((tp) => `Repasar ${course.code} (S${String(tp.week).padStart(2, "0")}): ${tp.title}`)
        .filter((title) => !existingTitles.has(title.toLowerCase()))
        .map((title) => ({
          id: uid("tsk"),
          courseId: course.id,
          title,
          priority: "media" as const,
          done: false,
          createdAt: today,
        }));
      return { ...prev, tasks: [...additions, ...prev.tasks] };
    });
  };

  const handleNavigate = (section: SectionId, courseId?: string) => {
    const targetSection = isSectionEnabled(workspaceConfig, section) ? section : "today";
    setActiveSection(targetSection);
    setSelectedCourseId(targetSection === "courses" ? courseId ?? null : null);
    setDrawerOpen(false);
    if (["courses", "curriculum", "schedule", "exams", "tasks", "calendar"].includes(targetSection)) {
      setOpenNavGroup("academico");
    } else if (["todos", "notes", "expenses", "body", "sports", "goals", "health", "birthdays"].includes(targetSection)) {
      setOpenNavGroup("vida");
    }
  };

  const selectedCourse = useMemo(
    () => state.courses.find((c) => c.id === selectedCourseId) ?? null,
    [state.courses, selectedCourseId]
  );

  // Navigation groups with live counters
  const today = todayISO();
  const pendingTasksCount = state.tasks.filter((t) => !t.done).length;
  const pendingTodosCount = (state.todos ?? []).filter((t) => !t.done).length;
  const upcomingExamsCount = state.exams.filter(
    (e) => diffDaysISO(today, e.date) >= 0 && diffDaysISO(today, e.date) <= 14
  ).length;
  const unpaidDebtsCount = state.expenses.debts.filter((d) => !d.paid).length;
  const closeBirthdaysCount = state.birthdays.filter(
    (b) => computeBirthdayInfo(b.date).daysLeft <= 7
  ).length;
  const activeGoalsCount = (state.dailyKit?.personalGoals?.items ?? []).filter(
    (g) => g.status === "activo"
  ).length;

  const showCounters = workspaceConfig.features.showSidebarCounters;

  const rawAccordionGroups: Array<{
    id: "academico" | "vida";
    title: string;
    items: Array<{ id: SectionId; label: string; badge?: number }>;
  }> = [
    {
      id: "academico",
      title: "Académico",
      items: [
        { id: "courses", label: "Mis Cursos", badge: state.courses.length },
        { id: "curriculum", label: "Malla Curricular" },
        { id: "schedule", label: "Horario Semanal" },
        { id: "exams", label: "Exámenes", badge: upcomingExamsCount || undefined },
        { id: "tasks", label: "Tareas", badge: pendingTasksCount || undefined },
        { id: "calendar", label: "Calendario" },
      ],
    },
    {
      id: "vida",
      title: "Vida diaria",
      items: [
        { id: "todos", label: "To-Do List", badge: pendingTodosCount || undefined },
        { id: "goals", label: "Metas y Proyectos", badge: activeGoalsCount || undefined },
        { id: "notes", label: "Notas y Accesos" },
        { id: "expenses", label: "Gastos Mensuales", badge: unpaidDebtsCount || undefined },
        { id: "body", label: "Cuerpo" },
        { id: "sports", label: "Deporte" },
        { id: "health", label: "Salud" },
        { id: "birthdays", label: "Cumpleaños", badge: closeBirthdaysCount || undefined },
      ],
    },
  ];

  const accordionGroups = rawAccordionGroups
    .map((group) => {
      const visibleItems = group.items
        .filter((item) => isSectionEnabled(workspaceConfig, item.id))
        .map((item) => ({
          ...item,
          badge: showCounters ? item.badge : undefined,
        }));
      const summaryCount = showCounters
        ? visibleItems.reduce(
            (acc, item) =>
              item.id === "courses" ? acc : acc + (item.badge ?? 0),
            0
          )
        : 0;
      return {
        ...group,
        items: visibleItems,
        summaryBadge: summaryCount > 0 ? summaryCount : undefined,
      };
    })
    .filter((group) => group.items.length > 0);

  const renderSidebarNav = (isMobileDrawer = false) => (
    <div className="flex flex-col h-full justify-between">
      <div className="space-y-5">
        {/* Brand Block */}
        <div className="flex items-center justify-between gap-2 px-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => handleNavigate("today")}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left group"
          >
            <NauviaLogoMark className="w-8 h-8 transition-transform group-hover:scale-[1.03]" />
            <div className="min-w-0">
              <p className="text-[15px] font-bold tracking-tight leading-none truncate font-display">
                {state.settings.spaceName}
              </p>
              <p className="text-[11px] text-[var(--text-soft)] mt-1 tabular-nums leading-none">
                Ciclo {state.activeCycle}
              </p>
            </div>
          </button>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="w-8 h-8 nv-btn-secondary flex items-center justify-center shrink-0"
              aria-label="Cerrar menú"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Architectural Accordion Navigation */}
        <nav className="space-y-1" aria-label="Navegación principal">
          {/* Top Pinned: Resumen de Hoy */}
          <button
            type="button"
            onClick={() => handleNavigate("today")}
            className={`w-full px-2.5 py-2 rounded-[10px] text-[13.5px] flex items-center justify-between gap-2 border transition-all cursor-pointer ${
              activeSection === "today"
                ? "bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent)]/20 font-semibold"
                : "border-transparent text-[var(--text-muted)] font-medium hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <SectionDuotoneIcon
                section="today"
                active={activeSection === "today"}
                className="w-[17px] h-[17px] shrink-0"
              />
              <span className="truncate">Resumen de Hoy</span>
            </span>
          </button>

          {/* 2 Collapsible Folders: Académico & Vida diaria */}
          <div className="pt-1 space-y-1">
            {accordionGroups.map((group) => {
              const isOpen = openNavGroup === group.id;
              const hasActiveChild = group.items.some((i) => i.id === activeSection);
              const GroupIcon = group.id === "academico" ? GraduationCap : Sparkles;

              return (
                <div key={group.id} className="space-y-0.5">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenNavGroup((prev) => (prev === group.id ? null : group.id))}
                    className={`w-full px-2.5 py-2 rounded-[10px] text-[13px] flex items-center justify-between gap-2 border transition-all cursor-pointer ${
                      hasActiveChild && !isOpen
                        ? "bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent)]/18 font-semibold"
                        : isOpen
                        ? "bg-[var(--surface-alt)]/80 text-[var(--text)] border-[var(--border)] font-semibold"
                        : "border-transparent text-[var(--text-muted)] font-medium hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <GroupIcon className="w-[16px] h-[16px] shrink-0 opacity-85" />
                      <span className="truncate">{group.title}</span>
                    </span>

                    <span className="flex items-center gap-2 shrink-0">
                      {!isOpen && group.summaryBadge !== undefined && group.summaryBadge > 0 && (
                        <span className="text-[11px] font-mono-num font-semibold text-[var(--text-soft)]">
                          {group.summaryBadge}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-[var(--text-soft)] transition-transform duration-150 ${
                          isOpen ? "rotate-180 text-[var(--text)]" : ""
                        }`}
                      />
                    </span>
                  </button>

                  {isOpen && (
                    <div className="ml-3.5 pl-2.5 border-l border-[var(--border)] space-y-0.5 py-1">
                      {group.items.map((item) => {
                        const active = activeSection === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleNavigate(item.id)}
                            className={`w-full px-2.5 py-1.5 rounded-[9px] text-[13px] flex items-center justify-between gap-2 border transition-all cursor-pointer ${
                              active
                                ? "bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent)]/20 font-semibold"
                                : "border-transparent text-[var(--text-muted)] font-medium hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <SectionDuotoneIcon
                                section={item.id}
                                active={active}
                                className="w-[15px] h-[15px] shrink-0"
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {item.badge !== undefined && item.badge > 0 && (
                              <span
                                className={`text-[11px] font-mono-num font-semibold shrink-0 ${
                                  active ? "text-[var(--accent-text)]" : "text-[var(--text-soft)]"
                                }`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Bottom Pinned: Configuración */}
          <div className="pt-2.5 mt-2.5 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={() => handleNavigate("settings")}
              className={`w-full px-2.5 py-2 rounded-[10px] text-[13px] flex items-center justify-between gap-2 border transition-all cursor-pointer ${
                activeSection === "settings"
                  ? "bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent)]/20 font-semibold"
                  : "border-transparent text-[var(--text-muted)] font-medium hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <SectionDuotoneIcon
                  section="settings"
                  active={activeSection === "settings"}
                  className="w-[16px] h-[16px] shrink-0"
                />
                <span className="truncate">Configuración</span>
              </span>
            </button>
          </div>
        </nav>
      </div>

      {/* Bottom Cloud Account + Theme Strip inside Sidebar */}
      <div className="pt-3.5 mt-5 border-t border-[var(--border)] space-y-3">
        {cloudUser ? (
          <button
            type="button"
            onClick={() => handleNavigate("settings")}
            className="w-full px-2.5 py-2 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--border-strong)] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
            title="Gestionar cuenta y sincronización"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {cloudUser.photoURL ? (
                <img
                  src={cloudUser.photoURL}
                  alt={cloudUser.displayName || "Cuenta"}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-[8px] object-cover shrink-0"
                />
              ) : (
                <span className="w-7 h-7 rounded-[8px] bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-bold flex items-center justify-center shrink-0">
                  {(cloudUser.displayName || cloudUser.email || "U").slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate leading-tight">
                  {cloudUser.displayName || "Mi cuenta"}
                </p>
                <p className="text-[10px] text-[var(--text-soft)] truncate mt-0.5">
                  {cloudSyncStatus === "syncing"
                    ? "Sincronizando..."
                    : cloudSyncStatus === "error"
                    ? "Revisar nube"
                    : "Nube activa"}
                </p>
              </div>
            </div>
            <Cloud
              className="w-3.5 h-3.5 shrink-0"
              style={{
                color:
                  cloudSyncStatus === "error"
                    ? "var(--danger)"
                    : "var(--success)",
              }}
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSignInGoogle}
            className="w-full px-3 py-2 nv-btn-secondary text-xs font-semibold flex items-center justify-center gap-2"
          >
            <LogIn className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            <span>Conectar nube</span>
          </button>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-medium text-[var(--text-soft)]">Apariencia</span>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              {THEME_OPTIONS.find((t) => t.id === state.settings.theme)?.label}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1 p-1 rounded-[10px] bg-[var(--surface-alt)] border border-[var(--border)]">
            {THEME_OPTIONS.map((t) => {
              const active = state.settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTheme(t.id)}
                  title={`${t.label} — ${t.hint}`}
                  aria-label={`Cambiar a tema ${t.label}`}
                  className={`h-7 rounded-[7px] flex items-center justify-center transition-all cursor-pointer ${
                    active
                      ? "bg-[var(--surface)] text-[var(--accent-text)] shadow-xs border border-[var(--border)]"
                      : "text-[var(--text-soft)] hover:text-[var(--text)]"
                  }`}
                >
                  <ThemeIcon theme={t.id} className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex">
      {/* Desktop Permanent Sidebar Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[252px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen nv-sidebar px-3.5 py-4 overflow-y-auto z-20">
        {renderSidebarNav(false)}
      </aside>

      {/* Mobile / Tablet Slide-over Navigation Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-black/45 backdrop-blur-xs"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] h-full bg-[var(--surface)] border-r border-[var(--border)] p-4 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarNav(true)}
          </aside>
        </div>
      )}

      {/* Right Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Flush Architectural Top Header Bar */}
        <header className="sticky top-0 z-30 nv-header-bar">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2 sm:gap-4">
            {/* Left: Mobile Menu + Contextual Breadcrumb */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden w-9 h-9 nv-btn-secondary flex items-center justify-center shrink-0"
                aria-label="Abrir menú"
              >
                <Menu className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => handleNavigate("today")}
                className="lg:hidden flex items-center gap-2 min-w-0 cursor-pointer"
              >
                <NauviaLogoMark className="w-7 h-7" />
                <span className="font-bold text-sm tracking-tight truncate font-display">
                  {state.settings.spaceName}
                </span>
              </button>

              {/* Desktop Contextual Breadcrumb */}
              <div className="hidden lg:flex items-center gap-2 text-sm min-w-0">
                <span className="w-7 h-7 rounded-[8px] bg-[var(--accent-soft)] border border-[var(--accent)]/15 text-[var(--accent-text)] inline-flex items-center justify-center shrink-0">
                  <SectionDuotoneIcon
                    section={activeSection}
                    className="w-[15px] h-[15px]"
                    active
                  />
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedCourse) setSelectedCourseId(null);
                  }}
                  className={`font-semibold tracking-tight whitespace-nowrap text-[13.5px] ${
                    selectedCourse
                      ? "text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      : "text-[var(--text)]"
                  }`}
                >
                  {SECTION_LABELS[activeSection]}
                </button>
                {selectedCourse && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--text-soft)] shrink-0" />
                    <span className="font-semibold text-[13.5px] text-[var(--text)] truncate max-w-[260px]">
                      {selectedCourse.name}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Right: Search, Timer (Modo Estudio), Reminders (always on), + Nuevo curso */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {workspaceConfig.features.globalSearch && (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="h-9 px-2.5 sm:px-3 nv-btn-secondary text-xs inline-flex items-center gap-2 whitespace-nowrap"
                  title="Buscar en todo Nauvia (Ctrl+K)"
                >
                  <Search className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="hidden md:inline text-[var(--text-muted)]">Buscar</span>
                  <kbd className="hidden xl:inline text-[10px] font-mono-num text-[var(--text-soft)] px-1.5 py-0.5 rounded-[5px] bg-[var(--surface-alt)] border border-[var(--border)]">
                    Ctrl K
                  </kbd>
                </button>
              )}

              {(workspaceConfig.features.pomodoro || workspaceConfig.features.studyFocusMode) && (
                <button
                  type="button"
                  onClick={() =>
                    setFocusMode({ open: true, courseId: selectedCourseId ?? undefined })
                  }
                  className={`h-9 px-3 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                    studyTimer.running ? "nv-btn-primary" : "nv-btn-secondary"
                  }`}
                  title="Abrir Modo Estudio"
                  aria-label="Cronómetro y Modo Estudio"
                >
                  <Timer className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono-num">
                    {studyTimer.mm}:{studyTimer.ss}
                  </span>
                </button>
              )}

              <RemindersBell
                state={state}
                testNonce={reminderTestNonce}
                onUpdatePrefs={(patch: Partial<ReminderPreferences>) =>
                  setState((prev) => {
                    const baseKit = prev.dailyKit ?? createSeedState().dailyKit!;
                    const nextReminders = normalizeReminderPrefs({
                      ...baseKit.reminders,
                      ...patch,
                    });
                    return {
                      ...prev,
                      dailyKit: {
                        ...baseKit,
                        reminders: nextReminders,
                      },
                    };
                  })
                }
                onUpdateCustomReminders={(nextCustom: CustomReminderItem[]) =>
                  setState((prev) => {
                    const baseKit = prev.dailyKit ?? createSeedState().dailyKit!;
                    return {
                      ...prev,
                      dailyKit: {
                        ...baseKit,
                        customReminders: nextCustom,
                      },
                    };
                  })
                }
                onNavigate={handleNavigate}
              />

              {workspaceConfig.features.quickAddCourse &&
                isSectionEnabled(workspaceConfig, "courses") && (
                  <button
                    type="button"
                    onClick={() => setCourseModalMode("create")}
                    className="nv-btn-primary h-9 px-3 sm:px-3.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Nuevo curso</span>
                  </button>
                )}
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Discreet >7 Days Backup Reminder */}
          {needsBackupWarning && (
            <div className="nv-card px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-[var(--text-muted)]">
                <ShieldAlert className="w-4 h-4 text-[var(--warning)] shrink-0" />
                <span>
                  Han pasado más de 7 días desde tu última copia local. Exporta JSON o Base64 para proteger tus datos.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleNavigate("settings")}
                  className="nv-btn-primary px-3.5 py-1.5 text-xs"
                >
                  Respaldar
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedBackupBanner(true)}
                  className="nv-btn-ghost p-1.5"
                  aria-label="Ocultar aviso"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Automatic Birthday Alert Banner (Today or Tomorrow) */}
          {workspaceConfig.features.birthdayAlerts &&
            isSectionEnabled(workspaceConfig, "birthdays") &&
            urgentBirthdays.length > 0 &&
            !dismissedBdayBanner && (
            <div className="nv-card px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="text-lg">{urgentBirthdays[0].avatar}</span>
                <span>
                  <strong>{urgentBirthdays[0].name}</strong>: {urgentBirthdays[0].info.countdownLabel} (cumple{" "}
                  {urgentBirthdays[0].info.turningAge} años)
                  {urgentBirthdays.length > 1 ? ` y ${urgentBirthdays.length - 1} más.` : "."}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleNavigate("birthdays")}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
                >
                  Ver cumpleaños
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedBdayBanner(true)}
                  className="nv-btn-ghost p-1"
                  aria-label="Cerrar aviso de cumpleaños"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Active Section */}
          {activeSection === "today" && (
            <TodayView
              state={state}
              onToggleExamWeekMode={() =>
                setState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, examWeekMode: !prev.settings.examWeekMode },
                }))
              }
              onOpenCourse={(id) => handleNavigate("courses", id)}
              onNavigate={(sec) => handleNavigate(sec)}
              onToggleTask={(taskId) =>
                setState((prev) => ({
                  ...prev,
                  tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)),
                }))
              }
              onToggleTodo={(todoId) =>
                setState((prev) => ({
                  ...prev,
                  todos: (prev.todos ?? []).map((t) => (t.id === todoId ? { ...t, done: !t.done } : t)),
                }))
              }
              onToggleTopic={(courseId, topicId) =>
                setState((prev) => ({
                  ...prev,
                  courses: prev.courses.map((c) =>
                    c.id === courseId
                      ? {
                          ...c,
                          topics: c.topics.map((tp) =>
                            tp.id === topicId ? { ...tp, done: !tp.done } : tp
                          ),
                        }
                      : c
                  ),
                }))
              }
              onStartPomodoro={handleStartPomodoro}
              onOpenFocusMode={(courseId) => setFocusMode({ open: true, courseId })}
              onChangeCity={(city) =>
                setState((prev) => ({
                  ...prev,
                  health: { ...prev.health, city },
                }))
              }
              onQuickAddWater={(deltaMl) =>
                setState((prev) => {
                  const key = todayISO();
                  const curr = prev.health.waterByDate[key] ?? 0;
                  return {
                    ...prev,
                    health: {
                      ...prev.health,
                      waterByDate: { ...prev.health.waterByDate, [key]: Math.max(0, curr + deltaMl) },
                    },
                  };
                })
              }
              onQuickToggleWorkoutToday={() =>
                setState((prev) => {
                  const key = todayISO();
                  const nextMap = { ...prev.body.workoutsByDate };
                  if (nextMap[key]?.done) {
                    delete nextMap[key];
                  } else {
                    nextMap[key] = { done: true, label: "Entrenamiento del día", minutes: 45 };
                  }
                  return {
                    ...prev,
                    body: { ...prev.body, workoutsByDate: nextMap },
                  };
                })
              }
              onRecordClassAttendance={(courseId, status) =>
                setState((prev) => ({
                  ...prev,
                  courses: prev.courses.map((c) =>
                    c.id === courseId
                      ? {
                          ...c,
                          attendance: {
                            ...c.attendance,
                            attended:
                              status === "present" ? c.attendance.attended + 1 : c.attendance.attended,
                            absences:
                              status === "absent" ? c.attendance.absences + 1 : c.attendance.absences,
                          },
                        }
                      : c
                  ),
                }))
              }
              onUpdateDailyKit={(next) => setState((prev) => ({ ...prev, dailyKit: next }))}
            />
          )}

          {activeSection === "courses" &&
            (selectedCourse ? (
              <CourseDetailView
                course={selectedCourse}
                onBack={() => setSelectedCourseId(null)}
                onUpdateCourse={handleUpdateCourse}
                onEditCourse={() => setCourseModalMode("edit")}
                onStartPomodoro={handleStartPomodoro}
                onOpenFocusMode={(courseId) => setFocusMode({ open: true, courseId })}
                onSendTopicsToTasks={handleSendTopicsToTasks}
                onSyncExamsFromSyllabus={(course, _parsed: ParsedSyllabus) =>
                  syncExamsFromCourse(course)
                }
              />
            ) : (
              <CoursesView
                state={state}
                onSelectCycle={(cycle) => setState((prev) => ({ ...prev, activeCycle: cycle }))}
                onAddCycle={(cycleName) =>
                  setState((prev) => ({
                    ...prev,
                    cycles: prev.cycles.includes(cycleName) ? prev.cycles : [...prev.cycles, cycleName],
                    activeCycle: cycleName,
                  }))
                }
                onSelectCourse={(id) => setSelectedCourseId(id)}
                onOpenNewCourse={() => setCourseModalMode("create")}
                onUpdateGoal={(goalAverage, goalLabel) =>
                  setState((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      cycleGoalAverage: goalAverage,
                      cycleGoalLabel: goalLabel,
                    },
                  }))
                }
              />
            ))}

          {activeSection === "curriculum" && state.curriculum && (
            <CurriculumView
              curriculum={state.curriculum}
              activeCourses={state.courses}
              onUpdateCurriculum={(next) => setState((prev) => ({ ...prev, curriculum: next }))}
            />
          )}

          {activeSection === "expenses" && (
            <ExpensesView
              state={state}
              onUpdateExpenses={(next) => setState((prev) => ({ ...prev, expenses: next }))}
            />
          )}

          {activeSection === "birthdays" && (
            <BirthdaysView
              birthdays={state.birthdays}
              onUpdateBirthdays={(next) => setState((prev) => ({ ...prev, birthdays: next }))}
            />
          )}

          {activeSection === "body" && (
            <BodyView
              body={state.body}
              onUpdateBody={(next) => setState((prev) => ({ ...prev, body: next }))}
            />
          )}

          {activeSection === "sports" && (
            <SportsView
              sports={state.dailyKit?.sports ?? { activities: [] }}
              onUpdateSports={(nextSports) =>
                setState((prev) => {
                  const baseKit = prev.dailyKit ?? createSeedState().dailyKit!;
                  return {
                    ...prev,
                    dailyKit: {
                      ...baseKit,
                      sports: nextSports,
                    },
                  };
                })
              }
            />
          )}

          {activeSection === "goals" && (
            <GoalsView
              personalGoals={state.dailyKit?.personalGoals ?? { items: [] }}
              onUpdateGoals={(nextGoals) =>
                setState((prev) => {
                  const baseKit = prev.dailyKit ?? createSeedState().dailyKit!;
                  return {
                    ...prev,
                    dailyKit: {
                      ...baseKit,
                      personalGoals: nextGoals,
                    },
                  };
                })
              }
              onStartPomodoro={(label) => handleStartPomodoro(label)}
            />
          )}

          {activeSection === "health" && (
            <HealthView
              health={state.health}
              onUpdateHealth={(next) => setState((prev) => ({ ...prev, health: next }))}
            />
          )}

          {activeSection === "schedule" && (
            <ScheduleView
              state={state}
              onUpdateCourse={handleUpdateCourse}
              onToggleSunday={() =>
                setState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, showSunday: !prev.settings.showSunday },
                }))
              }
              onOpenCourse={(id) => handleNavigate("courses", id)}
            />
          )}

          {activeSection === "exams" && (
            <ExamsView
              exams={state.exams}
              courses={state.courses}
              onUpdateExams={(next) => setState((prev) => ({ ...prev, exams: next }))}
              onStartPomodoro={handleStartPomodoro}
            />
          )}

          {activeSection === "tasks" && (
            <TasksView
              tasks={state.tasks}
              courses={state.courses}
              onUpdateTasks={(next) => setState((prev) => ({ ...prev, tasks: next }))}
            />
          )}

          {activeSection === "todos" && (
            <TodoListView
              todos={state.todos ?? []}
              lists={state.todoLists ?? ["Hoy", "Personal", "Trámites", "Compras"]}
              onUpdateTodos={(next) => setState((prev) => ({ ...prev, todos: next }))}
              onUpdateLists={(next) => setState((prev) => ({ ...prev, todoLists: next }))}
            />
          )}

          {activeSection === "notes" && state.dailyKit && (
            <NotesAndLinksView
              dailyKit={state.dailyKit}
              onUpdateDailyKit={(next) => setState((prev) => ({ ...prev, dailyKit: next }))}
              onSendNoteToTodo={(text, note) =>
                setState((prev) => ({
                  ...prev,
                  todos: [
                    {
                      id: uid("td"),
                      text,
                      list: prev.todoLists?.[0] || "Hoy",
                      done: false,
                      note: note || undefined,
                      createdAt: todayISO(),
                    },
                    ...(prev.todos ?? []),
                  ],
                }))
              }
            />
          )}

          {activeSection === "calendar" && (
            <CalendarView state={state} onOpenCourse={(id) => handleNavigate("courses", id)} />
          )}

          {activeSection === "settings" && (
            <SettingsView
              state={state}
              cloudUser={cloudUser}
              cloudSyncStatus={cloudSyncStatus}
              cloudError={cloudError}
              onSignInGoogle={handleSignInGoogle}
              onSignOutCloud={handleSignOutCloud}
              onSyncNow={handleManualSyncNow}
              onChangeTheme={(theme) =>
                setState((prev) => ({ ...prev, settings: { ...prev.settings, theme } }))
              }
              onUpdateSettings={(patch) =>
                setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
              }
              onUpdateReminders={(patch) =>
                setState((prev) => {
                  const baseKit = prev.dailyKit ?? createSeedState().dailyKit!;
                  return {
                    ...prev,
                    dailyKit: {
                      ...baseKit,
                      reminders: normalizeReminderPrefs({
                        ...baseKit.reminders,
                        ...patch,
                      }),
                    },
                  };
                })
              }
              onUpdateWorkspaceConfig={(nextConfig) =>
                setState((prev) => {
                  const baseKit = prev.dailyKit ?? createSeedState().dailyKit!;
                  return {
                    ...prev,
                    dailyKit: {
                      ...baseKit,
                      workspaceConfig: nextConfig,
                    },
                  };
                })
              }
              onUpdateTodayWidgets={(patch) =>
                setState((prev) => {
                  const baseKit = prev.dailyKit ?? createSeedState().dailyKit!;
                  return {
                    ...prev,
                    dailyKit: {
                      ...baseKit,
                      todayWidgets: normalizeTodayWidgets({
                        ...baseKit.todayWidgets,
                        ...patch,
                      }),
                    },
                  };
                })
              }
              onTestReminder={() => setReminderTestNonce((n) => n + 1)}
              onReplaceState={(next) => setState(normalizeAppState(next))}
              onResetDemo={() => setState(createSeedState())}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {workspaceConfig.features.globalSearch && (
        <GlobalSearchModal
          open={searchOpen}
          state={state}
          onClose={() => setSearchOpen(false)}
          onNavigate={handleNavigate}
        />
      )}

      {courseModalMode && (
        <CourseModal
          mode={courseModalMode}
          cycles={state.cycles}
          defaultCycle={state.activeCycle}
          defaultMinGrade={state.settings.defaultMinGrade}
          initialCourse={courseModalMode === "edit" && selectedCourse ? selectedCourse : undefined}
          onClose={() => setCourseModalMode(null)}
          onSave={handleSaveCourse}
          onDelete={handleDeleteCourse}
        />
      )}

      <StudyFocusModal
        open={focusMode.open}
        courses={
          state.activeCycle === "Todos"
            ? state.courses
            : state.courses.filter((c) => c.cycle === state.activeCycle)
        }
        initialCourseId={focusMode.courseId}
        pomodoroSessions={state.pomodoroSessions}
        timer={studyTimer}
        onClose={() => setFocusMode({ open: false })}
        onToggleTopic={(courseId, topicId) =>
          setState((prev) => ({
            ...prev,
            courses: prev.courses.map((c) =>
              c.id === courseId
                ? {
                    ...c,
                    topics: c.topics.map((tp) =>
                      tp.id === topicId ? { ...tp, done: !tp.done } : tp
                    ),
                  }
                : c
            ),
          }))
        }
      />
    </div>
  );
}
