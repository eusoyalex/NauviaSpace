import type { AppState } from "../types";
import { todayISO } from "../utils/helpers";
import {
  DEFAULT_TODAY_WIDGETS,
  DEFAULT_WORKSPACE_CONFIG,
} from "../utils/workspaceConfig";

export const LEGACY_STORAGE_KEY = "nauvia_fabricio_space_v1";
export const STORAGE_KEY = "nauvia_space_v2";

function getDefaultCycleLabel(): string {
  const now = new Date();
  const year = now.getFullYear();
  const term = now.getMonth() >= 7 ? "II" : "I";
  return `${year}-${term}`;
}

export function createSeedState(): AppState {
  const today = todayISO();
  const defaultCycle = getDefaultCycleLabel();

  return {
    version: 2,
    cycles: [defaultCycle],
    activeCycle: defaultCycle,
    courses: [],
    expenses: {
      currency: "S/",
      months: {},
      categoryCaps: {},
      dailyExpenses: [],
      fixedExpenses: [],
      commuteLegs: [],
      commuteDaysPerWeek: 5,
      debts: [],
      savingsGoals: [],
    },
    birthdays: [],
    body: {
      heightCm: 0,
      targetWeightKg: 0,
      weeklyWorkoutGoal: 4,
      workoutsByDate: {},
      weightLogs: [],
      routines: [],
    },
    health: {
      city: "Lima",
      waterGoalMl: 2000,
      waterByDate: {},
      workoutsByDate: {},
      sleepGoalHours: 8,
      sleepByDate: {},
      energyByDate: {},
      habits: [],
      habitLogByDate: {},
    },
    exams: [],
    tasks: [],
    todoLists: ["Hoy", "Personal"],
    todos: [],
    pomodoroSessions: [],
    curriculum: {
      careerName: "",
      university: "",
      planYear: "",
      totalCycles: 10,
      requiredCredits: 200,
      courses: [],
    },
    dailyKit: {
      checklistItems: [],
      checklistDoneByDate: {},
      notes: [],
      links: [],
      studentSnippets: [],
      reminders: {
        enabled: true,
        classLeadMinutes: 15,
        examReminders: true,
        taskReminders: true,
        birthdayReminders: true,
        soundEnabled: true,
      },
      customReminders: [],
      sports: {
        activities: [],
      },
      personalGoals: {
        items: [],
      },
      todayWidgets: {
        ...DEFAULT_TODAY_WIDGETS,
      },
      classMarkedByDate: {},
      workspaceConfig: {
        ...DEFAULT_WORKSPACE_CONFIG,
      },
    },
    settings: {
      spaceName: "Nauvia",
      theme: "nauvia",
      defaultMinGrade: 10.5,
      cycleGoalAverage: 15,
      cycleGoalLabel: "Tercio Superior",
      showSunday: false,
      lastBackupAt: today,
      examWeekMode: false,
      birthdayNotifiedKeys: [],
    },
  };
}
