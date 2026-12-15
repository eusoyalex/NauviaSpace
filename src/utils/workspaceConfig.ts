import type {
  SectionId,
  TodayBlockId,
  TodayWidgetPrefs,
  ToggleableSectionId,
  WorkspaceConfig,
  WorkspaceFeatureFlags,
} from "../types";

export interface SectionCatalogItem {
  id: ToggleableSectionId;
  group: "academico" | "vida";
  label: string;
  description: string;
}

export const ACADEMIC_SECTION_CATALOG: SectionCatalogItem[] = [
  {
    id: "courses",
    group: "academico",
    label: "Mis Cursos",
    description: "Notas, promedios ponderados, sílabos y asistencias por ciclo.",
  },
  {
    id: "curriculum",
    group: "academico",
    label: "Malla Curricular",
    description: "Avance de créditos, prerrequisitos y plan de carrera.",
  },
  {
    id: "schedule",
    group: "academico",
    label: "Horario Semanal",
    description: "Bloques semanales de clases, aulas y enlaces virtuales.",
  },
  {
    id: "exams",
    group: "academico",
    label: "Exámenes",
    description: "Fechas de prácticas, parciales y finales con cuenta regresiva.",
  },
  {
    id: "tasks",
    group: "academico",
    label: "Tareas",
    description: "Entregas académicas vinculadas a cursos y prioridades.",
  },
  {
    id: "calendar",
    group: "academico",
    label: "Calendario",
    description: "Vista mensual unificada de clases, exámenes, entregas y eventos.",
  },
];

export const DAILY_SECTION_CATALOG: SectionCatalogItem[] = [
  {
    id: "todos",
    group: "vida",
    label: "To-Do List",
    description: "Listas personales de pendientes rápidos, subtareas y trámites.",
  },
  {
    id: "goals",
    group: "vida",
    label: "Metas y Proyectos",
    description: "Objetivos personales, idiomas, portafolio y pasos de avance.",
  },
  {
    id: "notes",
    group: "vida",
    label: "Notas y Accesos",
    description: "Apuntes rápidos, enlaces frecuentes y datos de estudiante.",
  },
  {
    id: "expenses",
    group: "vida",
    label: "Gastos Mensuales",
    description: "Presupuesto en S/, gastos fijos, pasajes, deudas y ahorros.",
  },
  {
    id: "body",
    group: "vida",
    label: "Cuerpo",
    description: "Registro de peso, rutinas de entrenamiento y medidas.",
  },
  {
    id: "sports",
    group: "vida",
    label: "Deporte",
    description: "Días, horarios de práctica y racha de asistencia deportiva.",
  },
  {
    id: "health",
    group: "vida",
    label: "Salud",
    description: "Hidratación diaria, sueño, energía y hábitos de bienestar.",
  },
  {
    id: "birthdays",
    group: "vida",
    label: "Cumpleaños",
    description: "Fechas importantes de amigos y familia con recordatorio.",
  },
];

export const ALL_TOGGLEABLE_SECTIONS: ToggleableSectionId[] = [
  ...ACADEMIC_SECTION_CATALOG.map((s) => s.id),
  ...DAILY_SECTION_CATALOG.map((s) => s.id),
];

const VALID_TOGGLEABLE_SET = new Set<string>(ALL_TOGGLEABLE_SECTIONS);

export const DEFAULT_WORKSPACE_FEATURES: WorkspaceFeatureFlags = {
  pomodoro: true,
  reminders: true,
  studyFocusMode: true,
  examWeekMode: true,
  globalSearch: true,
  quickAddCourse: true,
  birthdayAlerts: true,
  backupAlerts: true,
  showSidebarCounters: true,
};

export const DEFAULT_WORKSPACE_CONFIG: WorkspaceConfig = {
  disabledSections: [],
  features: { ...DEFAULT_WORKSPACE_FEATURES },
};

export function normalizeWorkspaceConfig(raw?: Partial<WorkspaceConfig>): WorkspaceConfig {
  const disabledRaw = Array.isArray(raw?.disabledSections) ? raw.disabledSections : [];
  const disabledSections = Array.from(
    new Set(disabledRaw.filter((id): id is ToggleableSectionId => VALID_TOGGLEABLE_SET.has(id)))
  );

  return {
    disabledSections,
    features: {
      ...DEFAULT_WORKSPACE_FEATURES,
      ...(raw?.features ?? {}),
    },
  };
}

export function isSectionEnabled(config: WorkspaceConfig, section: SectionId): boolean {
  if (section === "today" || section === "settings") return true;
  return !config.disabledSections.includes(section as ToggleableSectionId);
}

export type TodayWidgetToggleKey = Exclude<
  keyof TodayWidgetPrefs,
  "autoHideCompleted" | "sectionOrder"
>;

export interface TodayBlockMeta {
  id: TodayBlockId;
  label: string;
  hint: string;
  widgetKey: TodayWidgetToggleKey;
  layout: "full" | "card";
}

export const TODAY_BLOCK_CATALOG: TodayBlockMeta[] = [
  {
    id: "briefing",
    label: "Resumen Hoy / Mañana",
    hint: "Panorama inteligente del día y adelanto de mañana",
    widgetKey: "showBriefing",
    layout: "full",
  },
  {
    id: "classes",
    label: "Clases de hoy",
    hint: "Horario diario y asistencia rápida",
    widgetKey: "showClasses",
    layout: "card",
  },
  {
    id: "sports",
    label: "Deporte de hoy",
    hint: "Prácticas programadas y racha activa",
    widgetKey: "showSports",
    layout: "card",
  },
  {
    id: "tasks",
    label: "Tareas académicas",
    hint: "Entregas pendientes por curso",
    widgetKey: "showTasks",
    layout: "card",
  },
  {
    id: "exams",
    label: "Próximos exámenes",
    hint: "Cuenta regresiva de evaluaciones",
    widgetKey: "showExams",
    layout: "card",
  },
  {
    id: "todos",
    label: "To-Do prioritarios",
    hint: "Tus 3 pendientes personales clave",
    widgetKey: "showTodos",
    layout: "card",
  },
  {
    id: "goals",
    label: "Metas fijadas",
    hint: "Proyectos personales destacados",
    widgetKey: "showGoals",
    layout: "card",
  },
  {
    id: "routine",
    label: "Hidratación y entreno",
    hint: "Agua diaria y entrenamiento en 1 clic",
    widgetKey: "showRoutine",
    layout: "full",
  },
  {
    id: "backpack",
    label: "Checklist de mochila",
    hint: "Qué llevar antes de salir",
    widgetKey: "showBackpack",
    layout: "full",
  },
  {
    id: "weather",
    label: "Clima local",
    hint: "Temperatura, UV y alertas del día",
    widgetKey: "showWeather",
    layout: "full",
  },
  {
    id: "birthdays",
    label: "Cumpleaños cercanos",
    hint: "Avisos en los próximos 7 días",
    widgetKey: "showBirthdays",
    layout: "full",
  },
];

export const DEFAULT_TODAY_SECTION_ORDER: TodayBlockId[] = TODAY_BLOCK_CATALOG.map((b) => b.id);

const VALID_TODAY_BLOCK_SET = new Set<string>(DEFAULT_TODAY_SECTION_ORDER);

export const TODAY_BLOCK_META_MAP: Record<TodayBlockId, TodayBlockMeta> = TODAY_BLOCK_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<TodayBlockId, TodayBlockMeta>
);

export function normalizeTodayOrder(raw?: TodayBlockId[]): TodayBlockId[] {
  const input = Array.isArray(raw) ? raw : [];
  const seen = new Set<TodayBlockId>();
  const result: TodayBlockId[] = [];
  for (const id of input) {
    if (VALID_TODAY_BLOCK_SET.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  for (const id of DEFAULT_TODAY_SECTION_ORDER) {
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

export const DEFAULT_TODAY_WIDGETS: TodayWidgetPrefs = {
  autoHideCompleted: true,
  showBriefing: true,
  showWeather: true,
  showBackpack: true,
  showRoutine: true,
  showSports: true,
  showGoals: true,
  showKpis: true,
  showClasses: true,
  showTodos: true,
  showExams: true,
  showTasks: true,
  showBirthdays: true,
  sectionOrder: [...DEFAULT_TODAY_SECTION_ORDER],
};

export function normalizeTodayWidgets(raw?: Partial<TodayWidgetPrefs>): TodayWidgetPrefs {
  return {
    ...DEFAULT_TODAY_WIDGETS,
    ...(raw ?? {}),
    sectionOrder: normalizeTodayOrder(raw?.sectionOrder),
  };
}

