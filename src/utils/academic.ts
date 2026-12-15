import type { Course, CourseScheduleSlot, Evaluation, TopicItem } from "../types";

export function clampGrade(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(20, n));
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface EvalProgressDetail {
  score: number | null;
  gradedFraction: number; // 0..1 of this evaluation's weight that is currently graded
  pendingFraction: number; // 0..1 remaining
  droppedSubId: string | null;
  countingSlots: number;
  scoredCount: number;
  totalSubs: number;
}

/**
 * Computes exact score AND proportional graded fraction for an evaluation.
 * Crucial for Peruvian courses with grouped sub-grades (e.g. EC = Promedio of PC1..PC3,
 * or PP* = 0.8*(ΣPC+ΣEC)/4 where 1 lowest of 5 is dropped).
 */
export function getEvaluationProgress(
  ev: Evaluation,
  overrides?: {
    evalScores?: Record<string, number | null>;
    subScores?: Record<string, number | null>;
  }
): EvalProgressDetail {
  if (ev.isGroup && ev.subGrades && ev.subGrades.length > 0) {
    const totalSubs = ev.subGrades.length;
    const countingSlots = ev.dropLowest && totalSubs > 1 ? totalSubs - 1 : totalSubs;

    const scoredItems = ev.subGrades
      .map((sg) => {
        const val =
          overrides?.subScores && Object.prototype.hasOwnProperty.call(overrides.subScores, sg.id)
            ? overrides.subScores[sg.id]
            : sg.score;
        return { id: sg.id, score: val, weight: sg.weight ?? 1 };
      })
      .filter((x): x is { id: string; score: number; weight: number } => x.score !== null && Number.isFinite(x.score));

    if (scoredItems.length === 0) {
      return {
        score: null,
        gradedFraction: 0,
        pendingFraction: 1,
        droppedSubId: null,
        countingSlots,
        scoredCount: 0,
        totalSubs,
      };
    }

    let itemsToAvg = [...scoredItems];
    let droppedSubId: string | null = null;

    // Only drop the lowest sub-grade once we have MORE graded items than countingSlots
    // (i.e. all N sub-grades entered, e.g. 5 of 5 when 4 count -> drops the 1 lowest!).
    if (ev.dropLowest && itemsToAvg.length > countingSlots) {
      let minIdx = 0;
      for (let i = 1; i < itemsToAvg.length; i++) {
        if (itemsToAvg[i].score < itemsToAvg[minIdx].score) minIdx = i;
      }
      droppedSubId = itemsToAvg[minIdx].id;
      itemsToAvg.splice(minIdx, 1);
    }

    const totalW = itemsToAvg.reduce((acc, item) => acc + (item.weight > 0 ? item.weight : 1), 0);
    const weightedSum = itemsToAvg.reduce(
      (acc, item) => acc + clampGrade(item.score) * (item.weight > 0 ? item.weight : 1),
      0
    );
    const avg = totalW > 0 ? round2(weightedSum / totalW) : null;

    // Exact proportional weight graded inside this group:
    // e.g. 1 of 3 PCs graded => 1/3 of EC's 30% weight (= 10% graded, 20% pending)
    // e.g. 3 of 5 PCs+ECs (drop lowest => 4 count) => 3/4 of 26.67% (= 20% graded, 6.67% pending)
    // e.g. 5 of 5 PCs+ECs (drop lowest => 4 count) => 4/4 = 100% of 26.67% graded!
    const effectiveCount = Math.min(itemsToAvg.length, countingSlots);
    const gradedFraction = countingSlots > 0 ? Math.min(1, effectiveCount / countingSlots) : 1;

    return {
      score: avg,
      gradedFraction,
      pendingFraction: Math.max(0, 1 - gradedFraction),
      droppedSubId,
      countingSlots,
      scoredCount: scoredItems.length,
      totalSubs,
    };
  }

  const raw =
    overrides?.evalScores && Object.prototype.hasOwnProperty.call(overrides.evalScores, ev.id)
      ? overrides.evalScores[ev.id]
      : ev.score;

  if (raw === null || raw === undefined || !Number.isFinite(raw)) {
    return {
      score: null,
      gradedFraction: 0,
      pendingFraction: 1,
      droppedSubId: null,
      countingSlots: 1,
      scoredCount: 0,
      totalSubs: 1,
    };
  }

  return {
    score: round2(clampGrade(raw)),
    gradedFraction: 1,
    pendingFraction: 0,
    droppedSubId: null,
    countingSlots: 1,
    scoredCount: 1,
    totalSubs: 1,
  };
}

/**
 * Returns the effective score (0..20) for an evaluation, handling sub-grade groups
 * and optional "drop lowest" rule.
 */
export function getEvaluationScore(
  ev: Evaluation,
  overrides?: {
    evalScores?: Record<string, number | null>;
    subScores?: Record<string, number | null>;
  }
): number | null {
  return getEvaluationProgress(ev, overrides).score;
}

export interface CourseGradeSummary {
  totalWeight: number;
  gradedWeight: number;
  pendingWeight: number;
  earnedPoints: number; // exact points already secured out of 20
  projectedAverage: number | null; // exact weighted average over graded weight so far
  finalClosedAverage: number | null; // exact final grade when 100% of weight is graded
  withSustiAverage: number | null; // exact/projected average with sustitutorio
  sustiReplacedEvalId: string | null;
  sustiReplacedEvalName: string | null;
  hasAnyGrade: boolean;
  isComplete: boolean;
  attendancePercent: number;
  risk: "En camino" | "Atención" | "En riesgo";
  riskReason: string;
}

export function calculateCourseStats(
  course: Course,
  overrides?: {
    evalScores?: Record<string, number | null>;
    subScores?: Record<string, number | null>;
    sustitutorioScore?: number | null;
  }
): CourseGradeSummary {
  const totalWeight = course.evaluations.reduce((acc, ev) => acc + (ev.weight || 0), 0);
  const normFactor = totalWeight > 0 ? 100 / totalWeight : 0;

  let gradedWeight = 0;
  let earnedPoints = 0;
  const scoredEvals: Array<{ ev: Evaluation; score: number; gradedNormW: number; fullNormW: number }> = [];

  for (const ev of course.evaluations) {
    const prog = getEvaluationProgress(ev, overrides);
    const fullNormW = (ev.weight || 0) * normFactor;
    if (prog.score !== null && prog.gradedFraction > 0) {
      const gradedNormW = fullNormW * prog.gradedFraction;
      gradedWeight += gradedNormW;
      earnedPoints += prog.score * (gradedNormW / 100);
      scoredEvals.push({ ev, score: prog.score, gradedNormW, fullNormW });
    }
  }

  const hasAnyGrade = scoredEvals.length > 0;
  const pendingWeight = Math.max(0, round2(100 - gradedWeight));
  const isComplete = totalWeight > 0 && pendingWeight <= 0.1;

  const projectedAverage =
    hasAnyGrade && gradedWeight > 0 ? round2((earnedPoints / gradedWeight) * 100) : null;
  const finalClosedAverage = isComplete ? round2(earnedPoints) : null;

  // Sustitutorio computation
  const sustiVal =
    overrides && Object.prototype.hasOwnProperty.call(overrides, "sustitutorioScore")
      ? overrides.sustitutorioScore
      : course.sustitutorioScore;

  let withSustiAverage: number | null = null;
  let sustiReplacedEvalId: string | null = null;
  let sustiReplacedEvalName: string | null = null;

  if (hasAnyGrade && sustiVal !== null && sustiVal !== undefined && Number.isFinite(sustiVal)) {
    const eligible = scoredEvals.filter((x) => x.ev.replaceableBySusti !== false);
    const pool = eligible.length > 0 ? eligible : scoredEvals;
    let bestGain = 0;
    let bestCandidate: { ev: Evaluation; score: number; gradedNormW: number } | null = null;
    for (const item of pool) {
      const gain = (clampGrade(sustiVal) - item.score) * (item.gradedNormW / 100);
      if (gain > bestGain) {
        bestGain = gain;
        bestCandidate = item;
      }
    }
    const newEarned = earnedPoints + bestGain;
    withSustiAverage = isComplete
      ? round2(newEarned)
      : round2((newEarned / gradedWeight) * 100);
    if (bestCandidate) {
      sustiReplacedEvalId = bestCandidate.ev.id;
      sustiReplacedEvalName = bestCandidate.ev.name;
    }
  }

  const totalSessions = Math.max(
    course.attendance.attended + course.attendance.absences,
    course.attendance.totalPlanned || 1
  );
  const attendancePercent =
    totalSessions > 0
      ? Math.max(0, Math.min(100, Math.round(((totalSessions - course.attendance.absences) / totalSessions) * 100)))
      : 100;

  // Risk assessment
  const activeAvg = withSustiAverage ?? finalClosedAverage ?? projectedAverage;
  let risk: "En camino" | "Atención" | "En riesgo" = "En camino";
  let riskReason = "Rendimiento y asistencia saludables";

  const minAttendance = course.attendance.minPercent || 70;
  const maxPossibleGrade = round2(earnedPoints + (pendingWeight / 100) * 20);

  if (attendancePercent < minAttendance) {
    risk = "En riesgo";
    riskReason = `Asistencia (${attendancePercent}%) bajo el mínimo (${minAttendance}%)`;
  } else if (activeAvg !== null && activeAvg < course.minPassingGrade - 0.5) {
    risk = "En riesgo";
    riskReason = `Promedio (${activeAvg.toFixed(2)}) por debajo de ${course.minPassingGrade}`;
  } else if (maxPossibleGrade < course.minPassingGrade && hasAnyGrade) {
    risk = "En riesgo";
    riskReason = "Requiere sustitutorio para aprobar";
  } else if (
    attendancePercent <= minAttendance + 6 ||
    (activeAvg !== null && activeAvg < course.minPassingGrade + 1.5)
  ) {
    risk = "Atención";
    riskReason =
      attendancePercent <= minAttendance + 6
        ? `Margen ajustado de asistencias (${attendancePercent}%)`
        : `Cerca de la nota mínima (${course.minPassingGrade})`;
  }

  return {
    totalWeight: round2(totalWeight),
    gradedWeight: round2(gradedWeight),
    pendingWeight,
    earnedPoints: round2(earnedPoints),
    projectedAverage,
    finalClosedAverage,
    withSustiAverage,
    sustiReplacedEvalId,
    sustiReplacedEvalName,
    hasAnyGrade,
    isComplete,
    attendancePercent,
    risk,
    riskReason,
  };
}

export interface AttendanceRiskInfo {
  totalSessions: number;
  absences: number;
  attended: number;
  minPercent: number;
  maxAbsencePercent: number;
  absencePercent: number;
  attendancePercent: number;
  maxAllowedAbsences: number;
  remainingAbsences: number;
  status: "seguro" | "alerta" | "critico" | "inhabilitado";
}

/**
 * Computes exact absence margin against the 30% disqualification limit (or custom course minPercent).
 */
export function getAttendanceRiskInfo(course: Course): AttendanceRiskInfo {
  const minPercent = course.attendance.minPercent || 70;
  const maxAbsencePercent = Math.max(1, 100 - minPercent);
  const totalSessions = Math.max(
    course.attendance.attended + course.attendance.absences,
    course.attendance.totalPlanned || 16
  );
  const absences = Math.max(0, course.attendance.absences || 0);
  const attended = Math.max(0, course.attendance.attended || 0);
  const maxAllowedAbsences = Math.floor((totalSessions * maxAbsencePercent) / 100);
  const remainingAbsences = maxAllowedAbsences - absences;
  const absencePercent = Math.min(100, Math.round((absences / totalSessions) * 100));
  const attendancePercent = Math.max(0, 100 - absencePercent);

  let status: AttendanceRiskInfo["status"] = "seguro";
  if (absences > maxAllowedAbsences || attendancePercent < minPercent) {
    status = "inhabilitado";
  } else if (remainingAbsences <= 1 || absencePercent >= maxAbsencePercent - 6) {
    status = "critico";
  } else if (remainingAbsences <= 2 || absencePercent >= maxAbsencePercent - 12) {
    status = "alerta";
  }

  return {
    totalSessions,
    absences,
    attended,
    minPercent,
    maxAbsencePercent,
    absencePercent,
    attendancePercent,
    maxAllowedAbsences,
    remainingAbsences,
    status,
  };
}

/**
 * Calculates minimum needed grades on remaining evaluations (including partially completed sub-grade groups!)
 */
export function calculateMinimumNeeded(course: Course, goalGrade: number) {
  const stats = calculateCourseStats(course);
  const totalWeight = stats.totalWeight || 100;
  const normFactor = 100 / totalWeight;

  const pendingItems: Array<{
    evalId: string;
    code: string;
    name: string;
    pendingNormW: number;
  }> = [];

  for (const ev of course.evaluations) {
    const prog = getEvaluationProgress(ev);
    const fullNormW = (ev.weight || 0) * normFactor;
    const pendingNormW = round2(fullNormW * prog.pendingFraction);
    if (pendingNormW > 0.1) {
      const suffix =
        ev.isGroup && prog.scoredCount > 0
          ? ` (${prog.countingSlots - Math.min(prog.scoredCount, prog.countingSlots)} sub-nota(s) pendiente(s))`
          : "";
      pendingItems.push({
        evalId: ev.id,
        code: ev.code,
        name: `${ev.name}${suffix}`,
        pendingNormW,
      });
    }
  }

  const remainingPointsNeeded = Math.max(0, goalGrade - stats.earnedPoints);
  const uniformNeeded =
    stats.pendingWeight > 0 ? round2((remainingPointsNeeded / stats.pendingWeight) * 100) : 0;

  const perEvaluation = pendingItems.map((item) => {
    const otherPendingW = Math.max(0, stats.pendingWeight - item.pendingNormW);
    const assumingOthers = Math.min(
      20,
      Math.max(course.minPassingGrade, stats.projectedAverage ?? course.minPassingGrade)
    );
    const neededHere =
      item.pendingNormW > 0
        ? round2(((goalGrade - stats.earnedPoints - (otherPendingW / 100) * assumingOthers) / item.pendingNormW) * 100)
        : 0;
    const neededIfOthersZero =
      item.pendingNormW > 0 ? round2(((goalGrade - stats.earnedPoints) / item.pendingNormW) * 100) : 0;
    return {
      evalId: item.evalId,
      code: item.code,
      name: item.name,
      weight: item.pendingNormW,
      uniformNeeded: Math.max(0, uniformNeeded),
      neededAssumingProjected: Math.max(0, neededHere),
      neededAlone: Math.max(0, neededIfOthersZero),
      achievable: uniformNeeded <= 20,
    };
  });

  // Sustitutorio needed score to pass (replacing the lowest eligible graded eval)
  let sustiNeededToPass: number | null = null;
  let sustiTargetEval: string | null = null;
  if (stats.hasAnyGrade) {
    const scored = course.evaluations
      .map((ev) => {
        const prog = getEvaluationProgress(ev);
        const normW = (ev.weight || 0) * normFactor * prog.gradedFraction;
        return { ev, score: prog.score, normW };
      })
      .filter((x): x is { ev: Evaluation; score: number; normW: number } => x.score !== null && x.normW > 0);
    const eligible = scored.filter((x) => x.ev.replaceableBySusti !== false);
    const pool = eligible.length > 0 ? eligible : scored;
    if (pool.length > 0) {
      let bestScoreNeeded = Infinity;
      for (const item of pool) {
        const basePoints = stats.isComplete
          ? stats.earnedPoints
          : stats.earnedPoints +
            (stats.pendingWeight / 100) * Math.min(20, stats.projectedAverage ?? course.minPassingGrade);
        const deficit = goalGrade - basePoints;
        const neededSusti = round2(item.score + deficit / (item.normW / 100));
        if (neededSusti < bestScoreNeeded) {
          bestScoreNeeded = neededSusti;
          sustiTargetEval = item.ev.name;
        }
      }
      sustiNeededToPass = Math.max(0, round2(bestScoreNeeded));
    }
  }

  return {
    alreadyReached: stats.earnedPoints >= goalGrade,
    uniformNeeded: Math.max(0, uniformNeeded),
    achievableUniform: uniformNeeded <= 20,
    pendingWeight: stats.pendingWeight,
    earnedPoints: stats.earnedPoints,
    perEvaluation,
    sustiNeededToPass,
    sustiTargetEval,
  };
}

export function calculateCycleWeightedMetrics(
  courses: Course[],
  allCourses: Course[],
  goalAverage: number
) {
  let closedWeightedSum = 0;
  let closedCredits = 0;
  let projectedWeightedSum = 0;
  let projectedCredits = 0;
  let totalCredits = 0;

  const impactList: Array<{ course: Course; credits: number; sharePercent: number; avg: number | null }> = [];

  for (const c of courses) {
    const st = calculateCourseStats(c);
    totalCredits += c.credits;
    const effectiveClosed =
      c.closed || st.isComplete ? (st.withSustiAverage ?? st.finalClosedAverage ?? st.projectedAverage) : null;
    if (effectiveClosed !== null) {
      closedWeightedSum += effectiveClosed * c.credits;
      closedCredits += c.credits;
    }
    const effectiveProj = st.withSustiAverage ?? st.finalClosedAverage ?? st.projectedAverage;
    if (effectiveProj !== null) {
      projectedWeightedSum += effectiveProj * c.credits;
      projectedCredits += c.credits;
    }
    impactList.push({
      course: c,
      credits: c.credits,
      sharePercent: 0,
      avg: effectiveProj,
    });
  }

  for (const item of impactList) {
    item.sharePercent = totalCredits > 0 ? round2((item.credits / totalCredits) * 100) : 0;
  }

  let histSum = 0;
  let histCredits = 0;
  for (const c of allCourses) {
    const st = calculateCourseStats(c);
    const val = st.withSustiAverage ?? st.finalClosedAverage ?? st.projectedAverage;
    if (val !== null) {
      histSum += val * c.credits;
      histCredits += c.credits;
    }
  }

  const highestImpact =
    [...impactList]
      .filter((i) => !i.course.closed)
      .sort((a, b) => {
        const aHeadroom = a.avg !== null ? Math.max(0, 20 - a.avg) : 10;
        const bHeadroom = b.avg !== null ? Math.max(0, 20 - b.avg) : 10;
        return b.credits * (1 + bHeadroom / 20) - a.credits * (1 + aHeadroom / 20);
      })[0] ??
    impactList[0] ??
    null;

  const projectedAvg = projectedCredits > 0 ? round2(projectedWeightedSum / projectedCredits) : null;
  const closedAvg = closedCredits > 0 ? round2(closedWeightedSum / closedCredits) : null;
  const historicalAvg = histCredits > 0 ? round2(histSum / histCredits) : null;
  const gapToGoal = projectedAvg !== null ? round2(goalAverage - projectedAvg) : null;

  return {
    closedAvg,
    projectedAvg,
    historicalAvg,
    totalCredits,
    highestImpact,
    gapToGoal,
  };
}

/**
 * Organizes syllabus topics into exam blocks ("Antes de PC1", "Antes del Parcial", etc.)
 * based on evaluation milestone weeks (including sub-grade weeks like PC1, PC2, PC3!).
 */
export function assignTopicBlocksByExams(topics: TopicItem[], evaluations: Evaluation[]): TopicItem[] {
  const milestones: Array<{ week: number; label: string }> = [];

  for (const ev of evaluations) {
    if (ev.isGroup && ev.subGrades && ev.subGrades.length > 0) {
      for (const sg of ev.subGrades) {
        if (sg.week && sg.week > 0) {
          milestones.push({ week: sg.week, label: `Antes de ${sg.name}` });
        }
      }
      continue;
    }
    if (ev.week && ev.week > 0) {
      const lower = `${ev.code} ${ev.name}`.toLowerCase();
      let label = `Antes de ${ev.code || ev.name}`;
      if (lower.includes("parcial") || ev.code.toUpperCase() === "EP") {
        label = "Antes del Parcial";
      } else if (lower.includes("final") || ev.code.toUpperCase() === "EF") {
        label = "Antes del Final";
      } else if (["TEU", "AEU", "RSU", "PLAB"].includes(ev.code.toUpperCase())) {
        continue; // don't split study blocks around lab/extension deliverables
      }
      milestones.push({ week: ev.week, label });
    }
  }

  milestones.sort((a, b) => a.week - b.week);

  // Deduplicate same-week milestones (prefer Parcial / Final over PC if same week)
  const uniqueMilestones: Array<{ week: number; label: string }> = [];
  for (const m of milestones) {
    const existingIdx = uniqueMilestones.findIndex((u) => u.week === m.week);
    if (existingIdx < 0) {
      uniqueMilestones.push(m);
    } else if (m.label.includes("Parcial") || m.label.includes("Final")) {
      uniqueMilestones[existingIdx] = m;
    }
  }

  const effectiveMilestones =
    uniqueMilestones.length > 0
      ? uniqueMilestones
      : [
          { week: 4, label: "Antes de PC1" },
          { week: 8, label: "Antes del Parcial" },
          { week: 12, label: "Antes de PC2" },
          { week: 16, label: "Antes del Final" },
        ];

  return topics.map((t) => {
    const found = effectiveMilestones.find((m) => t.week <= m.week);
    const block = found ? found.label : effectiveMilestones[effectiveMilestones.length - 1].label;
    return { ...t, block };
  });
}

export interface ScheduleConflict {
  day: number;
  slotA: { courseId: string; courseName: string; slot: CourseScheduleSlot };
  slotB: { courseId: string; courseName: string; slot: CourseScheduleSlot };
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function detectScheduleConflicts(courses: Course[]): ScheduleConflict[] {
  const all: Array<{ courseId: string; courseName: string; slot: CourseScheduleSlot }> = [];
  for (const c of courses) {
    for (const s of c.schedule) {
      all.push({ courseId: c.id, courseName: c.name, slot: s });
    }
  }
  const conflicts: ScheduleConflict[] = [];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      if (a.slot.day !== b.slot.day) continue;
      const aStart = toMinutes(a.slot.start);
      const aEnd = toMinutes(a.slot.end);
      const bStart = toMinutes(b.slot.start);
      const bEnd = toMinutes(b.slot.end);
      if (aStart < bEnd && bStart < aEnd) {
        conflicts.push({ day: a.slot.day, slotA: a, slotB: b });
      }
    }
  }
  return conflicts;
}

export function sortEvaluationsChronologically(evals: Evaluation[]): Evaluation[] {
  return [...evals].sort((a, b) => {
    if (a.date && b.date && a.date !== b.date) return a.date.localeCompare(b.date);
    const wa = a.week ?? 99;
    const wb = b.week ?? 99;
    if (wa !== wb) return wa - wb;
    return a.name.localeCompare(b.name);
  });
}
