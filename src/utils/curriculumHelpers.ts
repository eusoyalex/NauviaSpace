import type { CurriculumCourse, CurriculumState } from "../types";

export const ROMAN_CYCLES = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
];

export function formatCycleRoman(cycle: number): string {
  const idx = Math.max(1, Math.min(ROMAN_CYCLES.length, Math.round(cycle))) - 1;
  return `Ciclo ${ROMAN_CYCLES[idx] ?? cycle}`;
}

export function normalizeTextKey(val: string): string {
  return val
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Matches a prerequisite string (code like "MA101" or course name like "Cálculo I")
 * against the courses in the curriculum.
 */
export function resolvePrerequisiteCourse(
  prereqToken: string,
  allCourses: CurriculumCourse[]
): CurriculumCourse | undefined {
  const clean = prereqToken.trim();
  if (!clean) return undefined;
  const key = normalizeTextKey(clean);
  if (!key) return undefined;

  // 1. Exact code match
  const byCode = allCourses.find((c) => normalizeTextKey(c.code) === key);
  if (byCode) return byCode;

  // 2. Exact name match
  const byName = allCourses.find((c) => normalizeTextKey(c.name) === key);
  if (byName) return byName;

  // 3. Partial containment (handles "Cálculo I (MA101)" or slight variations)
  return allCourses.find((c) => {
    const ck = normalizeTextKey(c.code);
    const nk = normalizeTextKey(c.name);
    return (ck.length >= 3 && key.includes(ck)) || (nk.length >= 6 && (key.includes(nk) || nk.includes(key)));
  });
}

export interface CoursePrerequisiteInfo {
  isUnlocked: boolean;
  resolvedPrereqs: Array<{ token: string; course?: CurriculumCourse; met: boolean }>;
  missingPrereqs: string[];
  unlocks: CurriculumCourse[];
}

export function computeCurriculumGraph(courses: CurriculumCourse[]): Map<string, CoursePrerequisiteInfo> {
  const map = new Map<string, CoursePrerequisiteInfo>();

  // Pre-build reverse unlocks list
  const unlocksMap = new Map<string, CurriculumCourse[]>();
  for (const c of courses) unlocksMap.set(c.id, []);

  for (const c of courses) {
    const resolved = (c.prerequisites ?? [])
      .map((token) => token.trim())
      .filter((token) => token.length > 0 && !/^(ninguno|none|n\/a|-|—|sin\s+prerrequisito)$/i.test(token))
      .map((token) => {
        const match = resolvePrerequisiteCourse(token, courses);
        if (match && match.id !== c.id) {
          const list = unlocksMap.get(match.id);
          if (list && !list.some((x) => x.id === c.id)) {
            list.push(c);
          }
          return { token, course: match, met: match.status === "aprobado" };
        }
        // Check credit-requirement strings like "100 créditos"
        return { token, course: undefined, met: false };
      });

    // Credit-based prereqs: evaluate against total approved credits
    const approvedCredits = courses
      .filter((x) => x.status === "aprobado")
      .reduce((s, x) => s + (x.credits || 0), 0);

    const evaluated = resolved.map((r) => {
      if (r.course) return r;
      const credMatch = r.token.match(/(\d{2,3})\s*(cr[eé]d|cr\b)/i);
      if (credMatch) {
        const needed = Number(credMatch[1]);
        return { ...r, met: approvedCredits >= needed };
      }
      // If unknown text token that doesn't match any course, treat as met so it doesn't permanently deadlock
      return { ...r, met: true };
    });

    const missing = evaluated
      .filter((r) => !r.met)
      .map((r) => (r.course ? `${r.course.code || r.course.name}` : r.token));

    map.set(c.id, {
      isUnlocked: missing.length === 0,
      resolvedPrereqs: evaluated,
      missingPrereqs: missing,
      unlocks: [],
    });
  }

  for (const c of courses) {
    const info = map.get(c.id);
    if (info) {
      info.unlocks = unlocksMap.get(c.id) ?? [];
    }
  }

  return map;
}

export function computeCurriculumStats(curriculum: CurriculumState) {
  const courses = curriculum.courses ?? [];
  const graph = computeCurriculumGraph(courses);

  const approvedCourses = courses.filter((c) => c.status === "aprobado");
  const inProgressCourses = courses.filter((c) => c.status === "en_curso");
  const pendingCourses = courses.filter((c) => c.status === "pendiente");

  const approvedCredits = approvedCourses.reduce((s, c) => s + (Number(c.credits) || 0), 0);
  const inProgressCredits = inProgressCourses.reduce((s, c) => s + (Number(c.credits) || 0), 0);
  const totalPlanCredits = courses.reduce((s, c) => s + (Number(c.credits) || 0), 0);
  const targetCredits = Math.max(1, curriculum.requiredCredits || totalPlanCredits || 200);
  const progressPct = Math.min(100, Math.round((approvedCredits / targetCredits) * 100));

  const unlockedPending = pendingCourses.filter((c) => graph.get(c.id)?.isUnlocked);
  const lockedPending = pendingCourses.filter((c) => !graph.get(c.id)?.isUnlocked);

  // Weighted average across approved courses that have a grade
  let gradeWeightedSum = 0;
  let gradeCredits = 0;
  for (const c of approvedCourses) {
    if (typeof c.grade === "number" && Number.isFinite(c.grade) && c.grade >= 0) {
      const cr = Math.max(1, Number(c.credits) || 1);
      gradeWeightedSum += c.grade * cr;
      gradeCredits += cr;
    }
  }
  const weightedAverage = gradeCredits > 0 ? gradeWeightedSum / gradeCredits : null;

  const remainingCredits = Math.max(0, targetCredits - approvedCredits);
  const estCyclesLeft = remainingCredits > 0 ? Math.ceil(remainingCredits / 20) : 0;

  return {
    graph,
    approvedCount: approvedCourses.length,
    inProgressCount: inProgressCourses.length,
    pendingCount: pendingCourses.length,
    totalCount: courses.length,
    approvedCredits,
    inProgressCredits,
    totalPlanCredits,
    targetCredits,
    remainingCredits,
    progressPct,
    unlockedCount: unlockedPending.length,
    lockedCount: lockedPending.length,
    weightedAverage,
    estCyclesLeft,
  };
}
