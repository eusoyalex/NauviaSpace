export type ThemeId = "nauvia" | "papel" | "negro" | "azul";
export type CurrencySymbol = "S/" | "$" | "€";

export type SectionId =
  | "today"
  | "courses"
  | "curriculum"
  | "expenses"
  | "birthdays"
  | "body"
  | "sports"
  | "goals"
  | "health"
  | "schedule"
  | "exams"
  | "tasks"
  | "todos"
  | "notes"
  | "calendar"
  | "settings";

export type ExpenseCategory =
  | "Alimentación"
  | "Transporte"
  | "Universidad"
  | "Ocio"
  | "Salud"
  | "Otros";

export interface SubGrade {
  id: string;
  name: string;
  score: number | null;
  week?: number;
  weight?: number;
}

export interface EvalChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Evaluation {
  id: string;
  code: string;
  name: string;
  weight: number; // percentage 0..100
  score: number | null;
  week?: number;
  date?: string; // YYYY-MM-DD
  isGroup?: boolean;
  subGrades?: SubGrade[];
  dropLowest?: boolean;
  checklist?: EvalChecklistItem[];
  replaceableBySusti?: boolean;
}

export interface TopicItem {
  id: string;
  week: number;
  weekLabel?: string;
  title: string;
  block: string; // e.g., "Antes de PC1", "Antes del Parcial", "Antes del Final"
  done: boolean;
  videoUrl?: string;
}

export interface CourseScheduleSlot {
  id: string;
  day: number; // 1=Lun .. 7=Dom
  start: string; // HH:MM
  end: string; // HH:MM
  room?: string;
  link?: string;
  type?: string;
}

export interface CourseVideo {
  title: string;
  url: string;
}

export interface CourseAttendance {
  attended: number;
  absences: number;
  totalPlanned: number;
  minPercent: number; // default 70
}

export interface Course {
  id: string;
  cycle: string; // e.g. "2026-I"
  name: string;
  code: string;
  credits: number;
  minPassingGrade: number; // default 10.5
  targetGrade: number; // default 15
  color: string;
  professor: string;
  professorEmail: string;
  startDate: string; // YYYY-MM-DD
  classroomUrl: string;
  formulaText: string;
  evaluations: Evaluation[];
  topics: TopicItem[];
  notes: string;
  bibliography: string[];
  videos: CourseVideo[];
  attendance: CourseAttendance;
  schedule: CourseScheduleSlot[];
  sustitutorioScore: number | null;
  closed?: boolean;
}

export interface ParsedSyllabus {
  name?: string;
  code?: string;
  credits?: number;
  minPassingGrade?: number;
  professor?: string;
  professorEmail?: string;
  startDate?: string;
  formulaText?: string;
  schedule?: Array<{
    day: number;
    start: string;
    end: string;
    room?: string;
    type?: string;
  }>;
  evaluations?: Array<{
    code: string;
    name: string;
    weight: number;
    week?: number;
    date?: string;
    isGroup?: boolean;
    dropLowest?: boolean;
    replaceableBySusti?: boolean;
    subGrades?: Array<{ name: string; week?: number; weight?: number }>;
  }>;
  topics?: Array<{
    week: number;
    weekLabel?: string;
    title: string;
    videoUrl?: string;
    block?: string;
  }>;
  videos?: CourseVideo[];
  bibliography?: string[];
  source?: "gemini" | "local";
}

export interface DailyExpense {
  id: string;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  category: ExpenseCategory;
  description: string;
  amount: number;
}

export interface FixedExpense {
  id: string;
  name: string;
  category: ExpenseCategory;
  amount: number;
  paused?: boolean;
  paidMonths: string[]; // array of YYYY-MM
  isCommuteAuto?: boolean;
}

export interface CommuteLeg {
  id: string;
  name: string;
  costOneWay: number;
  costReturn: number;
}

export interface DebtItem {
  id: string;
  person: string;
  concept: string;
  amount: number;
  direction: "me_deben" | "debo";
  method: "Yape" | "Plin" | "Efectivo";
  paid: boolean;
  date: string;
}

export interface ExtraIncome {
  id: string;
  label: string;
  amount: number;
}

export interface MonthFinanceConfig {
  baseBudget: number;
  extraIncomes: ExtraIncome[];
  savingsReserved: number;
}

export type SavingsGoalCategory = "Emergencia" | "Tecnología" | "Estudios" | "Viaje" | "Personal";

export interface SavingsGoal {
  id: string;
  name: string;
  category: SavingsGoalCategory;
  targetAmount: number;
  savedAmount: number;
  monthlyContribution: number;
  deadline?: string; // YYYY-MM-DD
  createdAt: string; // YYYY-MM-DD
}

export interface ExpenseState {
  currency: CurrencySymbol;
  months: Record<string, MonthFinanceConfig>;
  categoryCaps: Partial<Record<ExpenseCategory, number>>;
  dailyExpenses: DailyExpense[];
  fixedExpenses: FixedExpense[];
  commuteLegs: CommuteLeg[];
  commuteDaysPerWeek: number;
  debts: DebtItem[];
  savingsGoals?: SavingsGoal[];
}

export interface BirthdayItem {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  avatar: string;
  isMine?: boolean;
}

export interface WorkoutEntry {
  done: boolean;
  label: string;
  minutes: number;
}

export interface BodyWeightLog {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg: number;
  waistCm?: number;
  note?: string;
}

export interface RoutineExercise {
  id: string;
  name: string;
  sets: string; // e.g. "4x10"
  weightKg?: number;
  done?: boolean;
}

export interface WorkoutRoutine {
  id: string;
  name: string;
  focus: string; // e.g. "Tren superior", "Pierna", "Cardio"
  exercises: RoutineExercise[];
}

export interface BodyState {
  heightCm: number;
  targetWeightKg: number;
  weeklyWorkoutGoal: number;
  workoutsByDate: Record<string, WorkoutEntry>;
  weightLogs: BodyWeightLog[];
  routines: WorkoutRoutine[];
}

export interface SleepEntry {
  hours: number;
  quality: "mala" | "regular" | "buena" | "excelente";
  bedTime?: string;
  wakeTime?: string;
}

export interface HealthHabit {
  id: string;
  name: string;
}

export interface HealthState {
  city: string;
  waterGoalMl: number;
  waterByDate: Record<string, number>;
  workoutsByDate: Record<string, WorkoutEntry>; // kept for backward compatibility
  sleepGoalHours?: number;
  sleepByDate?: Record<string, SleepEntry>;
  energyByDate?: Record<string, number>; // 1..5
  habits?: HealthHabit[];
  habitLogByDate?: Record<string, string[]>; // date -> completed habit ids
}

export interface ExamItem {
  id: string;
  courseId?: string;
  courseName: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string;
  blockName?: string;
  room?: string;
  notes?: string;
}

export interface TaskItem {
  id: string;
  courseId?: string;
  title: string;
  dueDate?: string; // YYYY-MM-DD
  priority: "alta" | "media" | "baja";
  done: boolean;
  createdAt: string;
}

export interface TodoSubItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TodoItem {
  id: string;
  text: string;
  list: string;
  done: boolean;
  starred?: boolean;
  note?: string;
  subItems?: TodoSubItem[];
  createdAt: string;
}

export interface PomodoroSession {
  id: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  label: string;
  courseId?: string;
}

export interface AppSettings {
  spaceName: string;
  theme: ThemeId;
  defaultMinGrade: number;
  cycleGoalAverage: number; // e.g., 15.5 for Tercio/Quinto/Beca
  cycleGoalLabel: string; // "Tercio Superior" | "Quinto Superior" | "Beca"
  showSunday: boolean;
  lastBackupAt: string | null;
  examWeekMode: boolean;
  birthdayNotifiedKeys: string[];
}

export type CurriculumCourseStatus = "aprobado" | "en_curso" | "pendiente";

export interface CurriculumCourse {
  id: string;
  code: string;
  name: string;
  cycle: number; // 1..12
  credits: number;
  prerequisites: string[]; // course codes or names
  status: CurriculumCourseStatus;
  grade?: number | null;
  type?: "obligatorio" | "electivo";
}

export interface CurriculumState {
  careerName: string;
  university: string;
  planYear: string;
  totalCycles: number;
  requiredCredits: number;
  courses: CurriculumCourse[];
}

export type ChecklistItemCategory = "Esencial" | "Estudio" | "Clima" | "Gym";

export interface BackpackChecklistItem {
  id: string;
  label: string;
  category: ChecklistItemCategory;
}

export interface QuickNoteItem {
  id: string;
  title: string;
  content: string;
  tag: "General" | "Universidad" | "Trámites" | "Ideas";
  pinned: boolean;
  updatedAt: string; // YYYY-MM-DD
}

export interface QuickLinkItem {
  id: string;
  label: string;
  url: string;
  category: "Campus" | "Estudio" | "Recursos";
}

export interface StudentSnippetItem {
  id: string;
  label: string;
  value: string;
}

export interface ReminderPreferences {
  enabled: boolean;
  classLeadMinutes: number; // 10, 15, 20, 30
  examReminders: boolean;
  taskReminders: boolean;
  birthdayReminders: boolean;
  soundEnabled: boolean;
}

export interface CustomReminderItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  note?: string;
  done: boolean;
  createdAt: string;
}

export interface SportScheduleSlot {
  id: string;
  day: number; // 1=Lun .. 7=Dom
  start: string; // HH:MM
  end: string; // HH:MM
  place?: string;
}

export interface SportActivity {
  id: string;
  name: string;
  category: string;
  color: string;
  place?: string;
  schedule: SportScheduleSlot[];
  attendanceByDate: Record<string, "attended" | "missed">;
}

export interface SportsState {
  activities: SportActivity[];
}

export type PersonalGoalCategory =
  | "Idiomas"
  | "Carrera"
  | "Proyecto"
  | "Personal"
  | "Finanzas"
  | "Viajes";

export type PersonalGoalStatus = "activo" | "pausado" | "completado";

export interface PersonalGoalStep {
  id: string;
  title: string;
  done: boolean;
}

export interface PersonalGoalItem {
  id: string;
  title: string;
  category: PersonalGoalCategory;
  color: string;
  motivation?: string;
  targetDate?: string; // YYYY-MM-DD
  status: PersonalGoalStatus;
  pinned?: boolean;
  steps: PersonalGoalStep[];
  createdAt: string;
}

export interface PersonalGoalsState {
  items: PersonalGoalItem[];
}

export type TodayBlockId =
  | "briefing"
  | "classes"
  | "sports"
  | "tasks"
  | "exams"
  | "todos"
  | "goals"
  | "routine"
  | "backpack"
  | "weather"
  | "birthdays";

export interface TodayWidgetPrefs {
  autoHideCompleted: boolean;
  showBriefing: boolean;
  showWeather: boolean;
  showBackpack: boolean;
  showRoutine: boolean;
  showSports: boolean;
  showGoals?: boolean;
  showKpis: boolean;
  showClasses: boolean;
  showTodos: boolean;
  showExams: boolean;
  showTasks: boolean;
  showBirthdays: boolean;
  sectionOrder?: TodayBlockId[];
}

export type ToggleableSectionId =
  | "courses"
  | "curriculum"
  | "schedule"
  | "exams"
  | "tasks"
  | "calendar"
  | "todos"
  | "goals"
  | "notes"
  | "expenses"
  | "body"
  | "sports"
  | "health"
  | "birthdays";

export interface WorkspaceFeatureFlags {
  pomodoro: boolean;
  reminders: boolean;
  studyFocusMode: boolean;
  examWeekMode: boolean;
  globalSearch: boolean;
  quickAddCourse: boolean;
  birthdayAlerts: boolean;
  backupAlerts: boolean;
  showSidebarCounters: boolean;
}

export interface WorkspaceConfig {
  disabledSections: ToggleableSectionId[];
  features: WorkspaceFeatureFlags;
}

export interface DailyKitState {
  checklistItems: BackpackChecklistItem[];
  checklistDoneByDate: Record<string, string[]>;
  notes: QuickNoteItem[];
  links: QuickLinkItem[];
  studentSnippets: StudentSnippetItem[];
  reminders?: ReminderPreferences;
  customReminders?: CustomReminderItem[];
  sports?: SportsState;
  personalGoals?: PersonalGoalsState;
  todayWidgets?: TodayWidgetPrefs;
  classMarkedByDate?: Record<string, Record<string, "present" | "absent">>;
  workspaceConfig?: WorkspaceConfig;
}

export interface AppState {
  version: number;
  cycles: string[];
  activeCycle: string; // cycle name or "Todos"
  courses: Course[];
  curriculum?: CurriculumState;
  dailyKit?: DailyKitState;
  expenses: ExpenseState;
  birthdays: BirthdayItem[];
  body: BodyState;
  health: HealthState;
  exams: ExamItem[];
  tasks: TaskItem[];
  todos: TodoItem[];
  todoLists: string[];
  pomodoroSessions: PomodoroSession[];
  settings: AppSettings;
}
