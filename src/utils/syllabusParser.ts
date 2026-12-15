import type { ParsedSyllabus } from "../types.ts";
import { addDaysISO, todayISO } from "./helpers.ts";

const SPANISH_MONTHS: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

const SPANISH_ORDINALS: Array<[RegExp, number]> = [
  [/decimo\s*octav[ao]|d[eé]cimo\s*octav[ao]|18[°ºa]/i, 18],
  [/decimo\s*s[eé]ptim[ao]|d[eé]cimo\s*s[eé]ptim[ao]|17[°ºa]/i, 17],
  [/decimo\s*sext[ao]|d[eé]cimo\s*sext[ao]|16[°ºa]/i, 16],
  [/decimo\s*quint[ao]|d[eé]cimo\s*quint[ao]|15[°ºa]/i, 15],
  [/decimo\s*cuart[ao]|d[eé]cimo\s*cuart[ao]|14[°ºa]/i, 14],
  [/decimo\s*tercer[ao]?|d[eé]cimo\s*tercer[ao]?|13[°ºa]/i, 13],
  [/duod[eé]cim[ao]|doceav[ao]|12[°ºa]/i, 12],
  [/und[eé]cim[ao]|onceav[ao]|11[°ºa]/i, 11],
  [/d[eé]cim[ao]|decim[ao]|10[°ºa]/i, 10],
  [/noven[ao]|9[°ºa]/i, 9],
  [/octav[ao]|8[°ºa]/i, 8],
  [/s[eé]ptim[ao]|septim[ao]|7[°ºa]/i, 7],
  [/sext[ao]|6[°ºa]/i, 6],
  [/quint[ao]|5[°ºa]/i, 5],
  [/cuart[ao]|4[°ºa]/i, 4],
  [/tercer[ao]?|3[°ºa]/i, 3],
  [/segund[ao]|2[°ºa]/i, 2],
  [/primer[ao]?|1[°ºa]/i, 1],
];

const DAY_PATTERNS: Array<[RegExp, number]> = [
  [/lunes|lun\.?/i, 1],
  [/martes|mar\.?/i, 2],
  [/mi[eé]rcoles|mi[eé]\.?/i, 3],
  [/jueves|jue\.?/i, 4],
  [/viernes|vie\.?/i, 5],
  [/s[aá]bado|s[aá]b\.?/i, 6],
  [/domingo|dom\.?/i, 7],
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Normalizes Unicode Mathematical Bold/Italic symbols (e.g. 𝐏𝐅 = (𝟎, 3𝟎 x 𝐄𝐏)),
 * weird sigmas (Ʃ -> Σ), non-breaking spaces, and PDF line-wrap splits in ordinals/URLs.
 */
export function normalizeSyllabusText(raw: string): string {
  // Only NFKD-normalize Mathematical Alphanumeric Symbols (U+1D400..U+1D7FF) so Spanish accents stay intact
  let t = raw.replace(/[\u{1D400}-\u{1D7FF}]/gu, (ch) => ch.normalize("NFKD"));
  t = t
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/Ʃ/g, "Σ")
    .replace(/[–—]/g, "-")
    .replace(/×/g, "x")
    // Rejoin split Spanish ordinals across newlines with optional spaces (e.g. "Decimocua \nrta")
    .replace(/(Decimo\w*)[ \t]*\n[ \t]*([a-z]{1,6})\b/gi, "$1$2")
    // Rejoin broken YouTube URLs across newlines in narrow table columns
    .replace(/(https?:\/\/(?:www\.)?(?:youtu\.be|youtu\.b[ \t]*\n[ \t]*e|youtube\.com)[^\s]*)[ \t]*\n[ \t]*([A-Za-z0-9_\-?=&/]{1,20})/g, "$1$2")
    .replace(/https?:\/\/youtu\.b\s*e\//gi, "https://youtu.be/")
    .replace(/https?:\/\/youtu\.\s*be\//gi, "https://youtu.be/");

  // Second pass for URLs split across 2 newlines (e.g. https://youtu.be/xfvuQSJD2H\nM)
  t = t.replace(/(https?:\/\/youtu\.be\/[A-Za-z0-9_-]{4,10})[ \t]*\n[ \t]*([A-Za-z0-9_-]{1,7})(?=\s|$)/g, "$1$2");
  return t;
}

function normalizeDecimal(raw: string): number {
  const cleaned = raw.replace(/\s+/g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function to24h(timeStr: string, meridiem?: string): string {
  const [hRaw, mRaw] = timeStr.split(":");
  let h = parseInt(hRaw, 10) || 0;
  const m = (mRaw || "00").padStart(2, "0");
  const mer = (meridiem || "").toLowerCase().replace(/\./g, "").trim();
  if (mer === "pm" || mer === "p m") {
    if (h < 12) h += 12;
  } else if (mer === "am" || mer === "a m") {
    if (h === 12) h = 0;
  } else if (mer === "m") {
    // Peruvian "12:00 m" = mediodía (12:00)
    if (h === 12) h = 12;
  }
  return `${String(h).padStart(2, "0")}:${m}`;
}

function guessWeekFromCode(code: string): number {
  const u = code.toUpperCase();
  if (u === "EC1") return 3;
  if (u === "PC1") return 4;
  if (u === "PC2") return 9;
  if (u === "EP" || u.includes("PARCIAL")) return 8;
  if (u === "PC3") return 13;
  if (u === "EC2") return 14;
  if (u === "PC4") return 14;
  if (u === "TEU" || u === "AEU" || u === "RSU" || u.includes("EXTENSI")) return 14;
  if (u === "PLAB" || u === "LAB") return 15;
  if (u === "EF" || u.includes("FINAL")) return 16;
  return 10;
}

function expandCodeName(code: string, legendMap: Record<string, string>): string {
  const u = code.toUpperCase();
  if (legendMap[u]) return legendMap[u];
  const defaults: Record<string, string> = {
    EP: "Examen Parcial",
    EF: "Examen Final",
    PP: "Promedio de Prácticas",
    PPC: "Promedio de Prácticas Calificadas",
    PC: "Prácticas Calificadas",
    PC1: "Práctica Calificada 1",
    PC2: "Práctica Calificada 2",
    PC3: "Práctica Calificada 3",
    PC4: "Práctica Calificada 4",
    EC: "Evaluación Continua",
    EC1: "Evaluación Continua 1",
    EC2: "Evaluación Continua 2",
    PLAB: "Promedio de Laboratorio",
    LAB: "Laboratorio",
    TG: "Trabajo Grupal",
    TF: "Trabajo Final",
    TEU: "Trabajo de Extensión Universitaria",
    AEU: "Actividad de Extensión Universitaria",
    RSU: "Responsabilidad Social Universitaria",
  };
  return defaults[u] ?? code;
}

/**
 * Normalizes weights so they sum to exactly 100.00%.
 */
function normalizeWeightsTo100<T extends { weight: number }>(items: T[]): T[] {
  if (items.length === 0) return items;
  const sum = items.reduce((acc, i) => acc + i.weight, 0);
  if (sum <= 0) return items;
  const scaled = items.map((item) => ({
    ...item,
    weight: round2((item.weight / sum) * 100),
  }));
  const newSum = round2(scaled.reduce((acc, i) => acc + i.weight, 0));
  const diff = round2(100 - newSum);
  if (Math.abs(diff) > 0 && Math.abs(diff) <= 0.1) {
    scaled[scaled.length - 1].weight = round2(scaled[scaled.length - 1].weight + diff);
  }
  return scaled;
}

interface DetectedMilestones {
  epWeek?: number;
  efWeek?: number;
  extWeek?: number;
  pcs: Array<{ name: string; week: number }>;
  ecs: Array<{ name: string; week: number }>;
}

/**
 * Scans the weekly programming table for real evaluation milestones (PC1..PC4, EC1..EC2, EP, EF, AEU/TEU).
 */
function detectMilestonesFromTopics(
  topics: Array<{ week: number; rawText: string }>
): DetectedMilestones {
  const result: DetectedMilestones = { pcs: [], ecs: [] };
  const seenPC = new Set<string>();
  const seenEC = new Set<string>();

  for (const row of topics) {
    const txt = row.rawText;
    if (/examen\s+parcial|\bEP\b/i.test(txt) && !result.epWeek) {
      result.epWeek = row.week;
    }
    if (/examen\s+final|\bEF\b/i.test(txt) && !result.efWeek) {
      result.efWeek = row.week;
    }
    if (/informe\s+final.*extensi[oó]n|extensi[oó]n\s+universitaria|\bTEU\b|\bAEU\b/i.test(txt)) {
      result.extWeek = row.week;
    }

    // Numbered PCs: "Práctica Calificada 01", "Practica Calificada N° 2", "Práctica Calificada N ° 3", "PC1"
    const pcNumMatches = txt.matchAll(/(?:pr[aá]ctica\s+calificada\s*(?:n\s*[°º.]?\s*)?0?([1-6])|\bPC\s*0?([1-6])\b)/gi);
    for (const m of pcNumMatches) {
      const num = m[1] || m[2];
      const label = `PC${num}`;
      if (!seenPC.has(label)) {
        seenPC.add(label);
        result.pcs.push({ name: label, week: row.week });
      }
    }

    // Ordinal PCs: "PRIMERA PRACTICA CALIFICADA", "SEGUNDA PRACTICA CALIFICADA"
    const ordPcMap: Array<[RegExp, string]> = [
      [/primer[ao]?\s+pr[aá]ctica\s+calificada/i, "PC1"],
      [/segund[ao]\s+pr[aá]ctica\s+calificada/i, "PC2"],
      [/tercer[ao]?\s+pr[aá]ctica\s+calificada/i, "PC3"],
      [/cuart[ao]\s+pr[aá]ctica\s+calificada/i, "PC4"],
    ];
    for (const [rx, label] of ordPcMap) {
      if (rx.test(txt) && !seenPC.has(label)) {
        seenPC.add(label);
        result.pcs.push({ name: label, week: row.week });
      }
    }

    // EC1, EC2...
    const ecMatches = txt.matchAll(/\bEC\s*0?([1-6])\b/gi);
    for (const m of ecMatches) {
      const label = `EC${m[1]}`;
      if (!seenEC.has(label)) {
        seenEC.add(label);
        result.ecs.push({ name: label, week: row.week });
      }
    }
  }

  result.pcs.sort((a, b) => a.week - b.week);
  result.ecs.sort((a, b) => a.week - b.week);
  return result;
}

/**
 * Extracts legend definitions like:
 *   EP: Examen Parcial (30%)
 *   PPC = Promedio de Prácticas Calificadas
 *   EC: Evaluación Continua (Promedio de P.C.) (30%)
 */
function extractLegendMap(evalSection: string): Record<string, string> {
  const map: Record<string, string> = {};
  const lines = evalSection.split("\n").map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const m = line.match(/^([A-Za-z]{2,6}\*?)\s*[:=]\s*([A-Za-zÁÉÍÓÚÑáéíóúñ][^=]{3,75})$/);
    if (!m) continue;
    const code = m[1].replace("*", "").toUpperCase();
    const desc = m[2].replace(/\(\s*\d+(?:[.,]\d+)?\s*%\s*\)/g, "").trim();
    if (["PF", "NF", "PROM"].includes(code)) continue;
    if (/^\d/.test(desc)) continue; // skip formula lines like PP* = 0.8*(...)
    map[code] = desc;
  }
  return map;
}

/**
 * Parses a formula block (main formula + optional sub-formula + legend + milestones)
 * into exact weighted evaluations summing to 100%.
 */
export function parseFormulaBlockToEvaluations(
  evalSectionRaw: string,
  milestones?: DetectedMilestones,
  startDate?: string
): {
  formulaText: string;
  minPassingGrade?: number;
  evaluations: NonNullable<ParsedSyllabus["evaluations"]>;
  confident: boolean;
} {
  const evalSection = normalizeSyllabusText(evalSectionRaw);
  const lines = evalSection.split("\n").map((l) => l.trim()).filter(Boolean);
  const legendMap = extractLegendMap(evalSection);

  // Min passing grade
  let minPassingGrade: number | undefined;
  const minMatch = evalSection.match(/(?:PF|NF|promedio\s+final|nota\s+m[ií]nima|aprobatoria)\s*(?:>=|≥|:|-)?\s*(\d{1,2}(?:[.,]\s*\d+)?)/i);
  if (minMatch) {
    const v = normalizeDecimal(minMatch[1]);
    if (v >= 10 && v <= 14) minPassingGrade = v;
  }

  // Drop lowest detection
  const dropLowestGlobal =
    /se\s+elimina\s+la\s+menor\s+nota|elimina(?:r|ndose)?\s+(?:la\s+)?(?:nota\s+)?m[aá]s\s+baja|menor\s+nota/i.test(
      evalSection
    );

  // Locate main formula line (PF = ..., NF = ..., Promedio Final = ...)
  const mainFormulaLine =
    lines.find((l) =>
      /^(?:PF|NF|PROMEDIO\s+FINAL|NOTA\s+FINAL)\s*=\s*.+[\+\/\*x]/i.test(l)
    ) ||
    lines.find((l) => /(?:PF|NF|Promedio\s+Final)\s*=\s*.+[\+\/]/i.test(l)) ||
    "";

  // Locate nested sub-formula line (e.g. PP* = 0.8*(ΣPC+ΣEC)/4)+0.2*TEU)
  const subFormulaLines = lines.filter(
    (l) =>
      l !== mainFormulaLine &&
      /^[A-Z]{2,5}\*?\s*=\s*.*(?:\d+[.,]\d+|\+|\/|\*)/i.test(l) &&
      !/^PF|^NF/i.test(l)
  );

  let evaluations: NonNullable<ParsedSyllabus["evaluations"]> = [];
  let confident = false;

  // Extract RHS of main formula
  const rhs = mainFormulaLine ? mainFormulaLine.split("=").slice(1).join("=").trim() : "";

  if (rhs) {
    // Pattern A: Weighted decimal sum — supports:
    //  "(0, 30 x EP) + (0, 30 x EF) + (0, 30 x EC) + (0,10 x AEU)"
    //  "0.20 PPC + 0.30 EP + 0.30 EF + 0.20 PLab"
    //  "0.3*EP + 0.4*EF + 0.3*PP"
    //  "30% EP + 30% EF + 40% PP"
    const cleanedRhs = rhs.replace(/[()]/g, " ");
    const weightedMatches = [
      ...cleanedRhs.matchAll(/(\d+(?:[.,]\s*\d+)?)\s*(%)?\s*(?:[x*·])?\s*([A-Za-z][A-Za-z0-9]{1,8})\b/gi),
    ];
    const parsedWeighted: Array<{ code: string; weight: number }> = [];
    for (const m of weightedMatches) {
      const rawNum = normalizeDecimal(m[1]);
      const hasPct = Boolean(m[2]);
      const code = m[3].replace("*", "").toUpperCase();
      if (["PF", "NF", "DE", "EL", "LA", "EN"].includes(code)) continue;
      const w = hasPct ? rawNum : rawNum <= 1.001 ? round2(rawNum * 100) : rawNum;
      if (w > 0 && w <= 100) {
        parsedWeighted.push({ code, weight: w });
      }
    }

    const weightedSum = parsedWeighted.reduce((acc, i) => acc + i.weight, 0);
    if (parsedWeighted.length >= 2 && weightedSum >= 95 && weightedSum <= 105) {
      evaluations = parsedWeighted.map((p) => ({
        code: p.code,
        name: expandCodeName(p.code, legendMap),
        weight: p.weight,
        week: guessWeekFromCode(p.code),
        replaceableBySusti: p.code === "EP" || p.code === "EF",
      }));
      confident = true;
    }

    // Pattern B: Divisor formula — e.g. "(EP+EF+PP)/3" or "(EP + 2*EF + PP) / 4"
    if (!confident) {
      const divMatch = rhs.match(/\(([^)]+)\)\s*\/\s*(\d+(?:[.,]\d+)?)/);
      if (divMatch) {
        const divisor = Math.max(1, normalizeDecimal(divMatch[2]));
        const parts = divMatch[1].split("+").map((p) => p.trim()).filter(Boolean);
        const parsedDiv: Array<{ code: string; weight: number }> = [];
        for (const p of parts) {
          const mult = p.match(/^(\d+(?:[.,]\d+)?)\s*(?:[x*·])?\s*([A-Za-z][A-Za-z0-9]{1,8})$/i);
          const factor = mult ? normalizeDecimal(mult[1]) : 1;
          const code = (mult ? mult[2] : p.replace(/[^A-Za-z0-9]/g, "")).toUpperCase();
          if (!code) continue;
          parsedDiv.push({ code, weight: round2((factor / divisor) * 100) });
        }
        const divSum = parsedDiv.reduce((acc, i) => acc + i.weight, 0);
        if (parsedDiv.length >= 2 && divSum >= 95 && divSum <= 105) {
          evaluations = parsedDiv.map((p) => ({
            code: p.code,
            name: expandCodeName(p.code, legendMap),
            weight: p.weight,
            week: guessWeekFromCode(p.code),
            replaceableBySusti: p.code === "EP" || p.code === "EF",
          }));
          confident = true;
        }
      }
    }
  }

  // Pattern C: Explicit percentages in legend lines e.g. "EP: Examen Parcial (30%)"
  if (!confident) {
    const pctItems: Array<{ code: string; name: string; weight: number }> = [];
    const seen = new Set<string>();
    for (const line of lines) {
      const m = line.match(/^([A-Za-z0-9]{2,6})\s*[:\-]\s*([^()\n]{3,65})(?:\([^)]*\))?\s*\(\s*(\d{1,2}(?:[.,]\d+)?)\s*%\s*\)/i);
      if (m) {
        const code = m[1].toUpperCase();
        const w = normalizeDecimal(m[3]);
        if (!seen.has(code) && w > 0 && w <= 80 && !/asistencia/i.test(m[2])) {
          seen.add(code);
          pctItems.push({ code, name: m[2].trim(), weight: w });
        }
      }
    }
    const pctSum = pctItems.reduce((acc, i) => acc + i.weight, 0);
    if (pctItems.length >= 2 && pctSum >= 95 && pctSum <= 105) {
      evaluations = pctItems.map((p) => ({
        code: p.code,
        name: p.name,
        weight: p.weight,
        week: guessWeekFromCode(p.code),
        replaceableBySusti: p.code === "EP" || p.code === "EF",
      }));
      confident = true;
    }
  }

  // Expand nested sub-formulas! (e.g. PP* = 0.8*(ΣPC+ΣEC)/4)+0.2*TEU inside PF = (EP+EF+PP)/3)
  for (const subLine of subFormulaLines) {
    const eqIdx = subLine.indexOf("=");
    if (eqIdx < 0) continue;
    const lhsCode = subLine.slice(0, eqIdx).replace("*", "").trim().toUpperCase();
    const subRhs = subLine.slice(eqIdx + 1).trim();
    const parentIdx = evaluations.findIndex((e) => e.code.toUpperCase() === lhsCode);
    if (parentIdx < 0) continue;

    const parentWeight = evaluations[parentIdx].weight;

    // Split top-level '+' terms outside parentheses? Actually handles "0.8*(ΣPC+ΣEC)/4)+0.2*TEU" cleanly via regex!
    // Look for terms like: "0.8*(ΣPC+ΣEC)/4" and "0.2*TEU"
    const subTerms: NonNullable<ParsedSyllabus["evaluations"]> = [];

    // 1) Detect group term with Σ or (PC+EC) e.g. 0.8*(ΣPC+ΣEC)/4
    const sigmaMatch = subRhs.match(
      /(\d+[.,]\s*\d+)\s*(?:[x*·])?\s*\(?\s*([^+)]*(?:Σ|PC|EC)[^)]*)\)?\s*(?:\/\s*(\d+))?/i
    );
    // 2) Detect standalone weighted terms like + 0.2*TEU or + 0.20 TEU
    const trailingTerms = [
      ...subRhs.matchAll(/(?:\+|^)\s*(\d+[.,]\s*\d+)\s*(?:[x*·])?\s*([A-Za-z][A-Za-z0-9]{1,8})\b/gi),
    ];

    if (sigmaMatch) {
      const rawFactor = normalizeDecimal(sigmaMatch[1]);
      const factor = rawFactor <= 1 ? rawFactor : rawFactor / 100;
      const exprInside = sigmaMatch[2].toUpperCase();
      const hasPC = /PC/.test(exprInside);
      const hasEC = /EC/.test(exprInside);

      const subList: Array<{ name: string; week?: number }> = [];
      if (hasPC && milestones?.pcs.length) {
        milestones.pcs.forEach((p) => subList.push({ name: p.name, week: p.week }));
      }
      if (hasEC && milestones?.ecs.length) {
        milestones.ecs.forEach((e) => subList.push({ name: e.name, week: e.week }));
      }
      if (subList.length === 0) {
        if (hasPC && hasEC) {
          subList.push(
            { name: "EC1", week: 3 },
            { name: "PC1", week: 4 },
            { name: "PC2", week: 9 },
            { name: "PC3", week: 13 },
            { name: "EC2", week: 14 }
          );
        } else if (hasPC) {
          subList.push(
            { name: "PC1", week: 4 },
            { name: "PC2", week: 8 },
            { name: "PC3", week: 12 },
            { name: "PC4", week: 14 }
          );
        }
      }
      subList.sort((a, b) => (a.week ?? 99) - (b.week ?? 99));

      subTerms.push({
        code: hasPC && hasEC ? "PC+EC" : hasPC ? "PC" : "EC",
        name:
          hasPC && hasEC
            ? "Prácticas y Evaluación Continua"
            : hasPC
            ? "Prácticas Calificadas"
            : "Evaluación Continua",
        weight: round2(parentWeight * factor),
        week: subList[subList.length - 1]?.week ?? 14,
        isGroup: true,
        dropLowest: dropLowestGlobal,
        subGrades: subList,
      });
    }

    for (const tm of trailingTerms) {
      const rawFactor = normalizeDecimal(tm[1]);
      const factor = rawFactor <= 1 ? rawFactor : rawFactor / 100;
      const c = tm[2].toUpperCase();
      if (["PC", "EC", "PP", "PF", "NF"].includes(c) && sigmaMatch) continue;
      if (subTerms.some((s) => s.code === c)) continue;
      subTerms.push({
        code: c,
        name: expandCodeName(c, legendMap),
        weight: round2(parentWeight * factor),
        week:
          (c === "TEU" || c === "AEU" || c === "RSU") && milestones?.extWeek
            ? milestones.extWeek
            : guessWeekFromCode(c),
        replaceableBySusti: false,
      });
    }

    const subSum = subTerms.reduce((acc, s) => acc + s.weight, 0);
    if (subTerms.length >= 1 && Math.abs(subSum - parentWeight) <= 2) {
      // Scale subTerms cleanly to exact parentWeight (e.g. 26.67 + 6.67 = 33.34 to balance 33.33 + 33.33)
      const exactParent = 100 - evaluations.reduce((acc, e, idx) => (idx === parentIdx ? acc : acc + e.weight), 0);
      const ratioSum = subTerms.reduce((acc, s) => acc + s.weight, 0);
      if (ratioSum > 0) {
        let running = 0;
        for (let k = 0; k < subTerms.length; k++) {
          if (k === subTerms.length - 1) {
            subTerms[k].weight = round2(exactParent - running);
          } else {
            subTerms[k].weight = round2((subTerms[k].weight / ratioSum) * exactParent);
            running += subTerms[k].weight;
          }
        }
      }
      evaluations.splice(parentIdx, 1, ...subTerms);
    }
  }

  // Enrich each evaluation with detected weeks & sub-grades from milestones (e.g. PPC -> PC1, PC2; EC (Promedio de P.C.) -> PC1, PC2, PC3)
  evaluations = evaluations.map((ev) => {
    const u = ev.code.toUpperCase();
    const descLower = `${ev.name} ${legendMap[u] || ""}`.toLowerCase();

    if (u === "EP") {
      return {
        ...ev,
        week: milestones?.epWeek ?? ev.week ?? 8,
        replaceableBySusti: true,
      };
    }
    if (u === "EF") {
      return {
        ...ev,
        week: milestones?.efWeek ?? ev.week ?? 16,
        replaceableBySusti: true,
      };
    }
    if (u === "AEU" || u === "TEU" || u === "RSU") {
      return {
        ...ev,
        week: milestones?.extWeek ?? ev.week ?? 14,
      };
    }

    // If evaluation represents "Promedio de Prácticas Calificadas" (PPC, PP, or EC with "Promedio de P.C.")
    const isPCGroup =
      !ev.isGroup &&
      (u === "PPC" ||
        u === "PP" ||
        /promedio\s+de\s+(?:las\s+)?(?:p\.?\s*c\.?|pr[aá]cticas\s+calificadas)/i.test(descLower));

    if (isPCGroup) {
      const subs =
        milestones && milestones.pcs.length > 0
          ? milestones.pcs.map((p) => ({ name: p.name, week: p.week }))
          : [
              { name: "PC1", week: 4 },
              { name: "PC2", week: 10 },
            ];
      return {
        ...ev,
        isGroup: true,
        dropLowest: dropLowestGlobal,
        week: subs[subs.length - 1]?.week ?? ev.week ?? 12,
        subGrades: subs,
      };
    }

    return ev;
  });

  if (evaluations.length > 0) {
    evaluations = normalizeWeightsTo100(evaluations);
  }

  // Estimate dates from startDate
  if (startDate) {
    evaluations = evaluations.map((ev) => ({
      ...ev,
      date: ev.date || (ev.week ? addDaysISO(startDate, (ev.week - 1) * 7 + 4) : undefined),
    }));
  }

  const formulaLinesOut = [mainFormulaLine, ...subFormulaLines].filter(Boolean);
  const formulaText =
    formulaLinesOut.length > 0
      ? formulaLinesOut.join("  |  ")
      : evaluations.map((e) => `${(e.weight / 100).toFixed(2)}×${e.code}`).join(" + ");

  return {
    formulaText,
    minPassingGrade,
    evaluations,
    confident,
  };
}

/**
 * Extracts weekly topics from both numbered tables ("01", "1") and Spanish ordinal tables ("Primera".."Decimosexta").
 */
function extractWeeklyTopics(normalizedText: string): Array<{
  week: number;
  weekLabel: string;
  title: string;
  videoUrl?: string;
  rawText: string;
}> {
  const topicsMap = new Map<
    number,
    { week: number; weekLabel: string; title: string; videoUrl?: string; rawText: string }
  >();

  // Restrict search before VII. RECURSOS / VIII. EVALUACIÓN / 4. Referencias (NOTE: do NOT stop at VI. ESTRATEGIAS since PDF text streams can interleave it before weeks 12..16!)
  const evalStart = normalizedText.search(
    /\n\s*(?:VII|VIII|7|8)\.\s*(?:RECURSOS|EVALUACI[ÓO]N|Referencias|REFERENCIAS|BIBLIOGRAF)|\n\s*4\.\s*Referencias\s+bibliogr/i
  );
  const progStart = normalizedText.search(
    /(?:V\.\s*PROGRAMACI[ÓO]N|3\.\s*Unidades\s+de\s+aprendizaje|CONTENIDOS\s+TEM[ÁA]TICOS)/i
  );
  const slice =
    progStart >= 0
      ? normalizedText.slice(progStart, evalStart > progStart ? evalStart : undefined)
      : normalizedText.slice(0, evalStart > 0 ? evalStart : undefined);

  const lines = slice.split("\n").map((l) => l.trim()).filter(Boolean);

  let currentWeek: number | null = null;
  let currentLabel = "";
  let buffer: string[] = [];

  const flushWeek = () => {
    if (currentWeek === null || currentWeek < 1 || currentWeek > 18) return;
    const rawBlock = buffer.join(" ").replace(/\s+/g, " ").trim();
    if (!rawBlock) return;

    const ytMatch = rawBlock.match(
      /https?:\/\/(?:www\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/))[A-Za-z0-9_\-?=&]+/i
    );
    let cleanTitle = rawBlock
      .replace(/https?:\/\/\S+/g, "")
      .replace(/Exposici[oó]n\s+dialogada\.?/gi, "")
      .replace(/Exposici[oó]n\s+participativa\.?/gi, "")
      .replace(/Revisi[oó]n\s+del?\s+material\s+de\s+clase\.?/gi, "")
      .replace(/Entrega\s+de\s+separatas\s+de\s+ejercicios\.?/gi, "")
      .replace(/Desarrollo\s+de\s+la\s+pr[aá]ctica\s+dirigida\s+N[°º]?\s*\d+\.?/gi, "")
      .replace(/Resultado\s+del\s+aprendizaje\s*:.*$/i, "")
      .replace(/Nota:\s*EC:.*$/i, "")
      .replace(/VI\.\s*ESTRATEGIAS\s+METODOL[ÓO]GICAS.*?(?=III|IV|12|13|$)/gi, "")
      .replace(/COORDINACI[ÓO]N\s+DE\s+ESTUDIOS\s+GENERALES.*?"/gi, "")
      .replace(/ESCUELAS\s+PROFESIONALES\s+DE\s+INGENIER[ÍI]A\s+INDUSTRIAL.*?”/gi, "")
      .replace(/\s+/g, " ")
      .trim();

    if (cleanTitle.length > 130) {
      cleanTitle = cleanTitle.slice(0, 127).trim() + "...";
    }
    if (!cleanTitle) cleanTitle = `Contenidos Semana ${String(currentWeek).padStart(2, "0")}`;

    if (!topicsMap.has(currentWeek)) {
      topicsMap.set(currentWeek, {
        week: currentWeek,
        weekLabel: currentLabel || `Semana ${String(currentWeek).padStart(2, "0")}`,
        title: cleanTitle,
        videoUrl: ytMatch ? ytMatch[0] : undefined,
        rawText: rawBlock,
      });
    }
  };

  for (const line of lines) {
    if (
      /^(?:COORDINACI[ÓO]N DE ESTUDIOS|ESCUELAS PROFESIONALES|"Año de|“Año de|UNIDAD\s+RESULTADOS|Semana\s+Contenido|DURACION|VI\.\s*ESTRATEGIAS|●\s*(?:Clases|ABP|Estudio|Aula))/i.test(
        line
      )
    ) {
      continue;
    }

    let matchedWeek: number | null = null;
    let matchedLabel = "";
    let remainder = "";

    const explicitSem = line.match(/^(?:semana|sem\.?)\s*0?(\d{1,2})\b\s*[:\-–.]?\s*(.*)$/i);
    const bareNum = line.match(/^0?(\d{1,2})(?:\s+([A-Za-zÁÉÍÓÚÑáéíóúñ].*))?$/);
    // Also detect week numbers appended at the end of a cell sentence (e.g. "de seno y coseno. 4" or "región plana. 6")
    const trailingNum = line.match(/\.\s+(\d{1,2})$/);

    if (explicitSem) {
      const n = parseInt(explicitSem[1], 10);
      if (n >= 1 && n <= 18) {
        matchedWeek = n;
        matchedLabel = `Semana ${String(n).padStart(2, "0")}`;
        remainder = explicitSem[2] || "";
      }
    } else if (bareNum) {
      const n = parseInt(bareNum[1], 10);
      if (
        n >= 1 &&
        n <= 18 &&
        !topicsMap.has(n) &&
        (currentWeek === null ? n === 1 : n === currentWeek + 1 || n === currentWeek + 2)
      ) {
        matchedWeek = n;
        matchedLabel = `Semana ${String(n).padStart(2, "0")}`;
        remainder = bareNum[2] || "";
      }
    } else if (trailingNum && currentWeek !== null) {
      const n = parseInt(trailingNum[1], 10);
      if (n === currentWeek + 1 && n <= 18 && !topicsMap.has(n)) {
        matchedWeek = n;
        matchedLabel = `Semana ${String(n).padStart(2, "0")}`;
        remainder = "";
      }
    } else {
      for (const [rx, num] of SPANISH_ORDINALS) {
        const ordRx = new RegExp(`^(${rx.source})(?:\\s+semana)?\\b\\s*[:\\-–.]?\\s*(.*)$`, "i");
        const m = line.match(ordRx);
        if (m && !/pr[aá]ctica\s+calificada/i.test(line)) {
          if (!topicsMap.has(num) && (currentWeek === null ? num <= 2 : num >= currentWeek)) {
            matchedWeek = num;
            matchedLabel = `${m[1].trim()} Semana`;
            remainder = m[2] || "";
            break;
          }
        }
      }
    }

    if (matchedWeek !== null) {
      flushWeek();
      currentWeek = matchedWeek;
      currentLabel = matchedLabel;
      buffer = remainder ? [remainder] : [];
    } else if (currentWeek !== null) {
      buffer.push(line);
    }
  }
  flushWeek();

  return Array.from(topicsMap.values()).sort((a, b) => a.week - b.week);
}

/**
 * Full deterministic Peruvian university syllabus parser (UNMSM, UNI, PUCP, UPC, UTP, etc.).
 * Runs in < 5ms with exact mathematical formula parsing.
 */
export function parseSyllabusLocally(rawText: string, fileName?: string): ParsedSyllabus {
  const text = normalizeSyllabusText(rawText);
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);

  // 1. Course Name & Code
  let name = "";
  let code = "";
  for (const line of lines.slice(0, 40)) {
    if (!name) {
      const nameMatch = line.match(/(?:nombre\s+de\s+la\s+asignatura|asignatura|curso|materia)\s*[:\-]\s*(.+)/i);
      if (nameMatch) name = nameMatch[1].trim();
    }
    if (!name) {
      const silaboTitle = line.match(/^S[ÍI]LABO\s+(?:DE|DEL)\s+(.+)$/i);
      if (silaboTitle) name = silaboTitle[1].trim();
    }
    if (!code) {
      const codeMatch = line.match(/c[oó]digo(?:\s+de\s+la\s+asignatura|\s+del\s+curso)?\s*[:\-]\s*([A-Z0-9\-_]{3,16})/i);
      if (codeMatch) code = codeMatch[1].trim().toUpperCase();
    }
  }
  if (!name && fileName) {
    name = fileName
      .replace(/\.(pdf|png|jpg|jpeg|webp|txt)$/i, "")
      .replace(/s[íi]labo/gi, "")
      .replace(/[_-]+/g, " ")
      .trim();
  }

  // 2. Credits
  let credits = 4;
  const credMatch = text.match(/(?:n[úu]mero\s+de\s+)?cr[eé]ditos?\s*[:\-]\s*(\d+(?:[.,]\d+)?)/i);
  if (credMatch) credits = Math.max(1, Math.round(normalizeDecimal(credMatch[1])));

  // 3. Professor & Email
  let professor = "";
  let professorEmail = "";
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) professorEmail = emailMatch[0];

  const profMatch = text.match(
    /(?:profesor\s+responsable|docente\s+responsable|docentes?|profesores|profesor(?:a)?)\s*[:\-]\s*([^\n,|]{4,70})/i
  );
  if (profMatch && !/correos?\s+electr/i.test(profMatch[1])) {
    professor = profMatch[1].replace(/\.$/, "").trim();
  } else {
    const profWithEmail = lines.find((l) => emailMatch && l.includes(emailMatch[0]));
    if (profWithEmail && emailMatch) {
      const candidate = profWithEmail.replace(emailMatch[0], "").trim();
      if (candidate.length >= 5) professor = candidate;
    }
  }

  // 4. Start Date (ISO, DD/MM/YYYY, or Spanish "24 de agosto de 2026")
  let startDate = todayISO();
  const dateISO = text.match(/(?:fecha\s+de\s+inicio|inicio)[^\d]{0,20}(\d{4}-\d{2}-\d{2})/i);
  const dateDMY = text.match(/(?:fecha\s+de\s+inicio|inicio)[^\d]{0,20}(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/i);
  const dateSpanish = text.match(
    /(?:fecha\s+de\s+inicio|inicio)[^\d]{0,20}(\d{1,2})\s+de\s+([a-záéíóúñ]+)\s+(?:de|del)\s+(\d{4})/i
  );
  if (dateISO) {
    startDate = dateISO[1];
  } else if (dateDMY) {
    startDate = `${dateDMY[3]}-${dateDMY[2].padStart(2, "0")}-${dateDMY[1].padStart(2, "0")}`;
  } else if (dateSpanish) {
    const mon = SPANISH_MONTHS[dateSpanish[2].toLowerCase()];
    if (mon) {
      startDate = `${dateSpanish[3]}-${String(mon).padStart(2, "0")}-${dateSpanish[1].padStart(2, "0")}`;
    }
  }

  // 5. Schedule detection (supports "Lunes 08:00-11:00" AND "Lunes de 8:00 am - 11:00 am" AND "Lunes de 12:00 m - 3:00 pm")
  const schedule: NonNullable<ParsedSyllabus["schedule"]> = [];
  const schedRegex =
    /(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|lun|mar|mi[eé]|jue|vie|s[aá]b)\s*(?:de\s*)?(\d{1,2}:\d{2})\s*(a\.?\s*m\.?|p\.?\s*m\.?|m\.?)?\s*(?:a|-|hasta)\s*(\d{1,2}:\d{2})\s*(a\.?\s*m\.?|p\.?\s*m\.?|m\.?)?/gi;
  let sm: RegExpExecArray | null;
  while ((sm = schedRegex.exec(text)) !== null) {
    const dayEntry = DAY_PATTERNS.find(([rx]) => rx.test(sm![1]));
    if (!dayEntry) continue;
    const start = to24h(sm[2], sm[3]);
    const end = to24h(sm[4], sm[5]);
    if (!schedule.some((s) => s.day === dayEntry[1] && s.start === start && s.end === end)) {
      schedule.push({ day: dayEntry[1], start, end });
    }
  }

  // 6. Weekly Topics & Milestones
  const extractedTopics = extractWeeklyTopics(text);
  const milestones = detectMilestonesFromTopics(extractedTopics);

  // 7. Locate Evaluation Section specifically (so rubrics/bibliography never pollute formulas)
  const evalIdx = text.search(
    /(?:VIII\.\s*EVALUACI[ÓO]N|7\.2\s*Obtenci[oó]n\s+del\s+promedio|F[ÓO]RMULA\s+DE\s+EVALUACI[ÓO]N|SISTEMA\s+DE\s+EVALUACI[ÓO]N)/i
  );
  const evalEndOffset =
    evalIdx >= 0
      ? text.slice(evalIdx + 15).search(/\n\s*(?:IX\.\s*R[ÚU]BRICA|X\.\s*BIBLIOGRAF|8\.\s*Referencias|BIBLIOGRAF[ÍI]A)/i)
      : -1;
  const evalSlice =
    evalIdx >= 0
      ? text.slice(evalIdx, evalEndOffset > 0 ? evalIdx + 15 + evalEndOffset : evalIdx + 1800)
      : text;

  const formulaResult = parseFormulaBlockToEvaluations(evalSlice, milestones, startDate);

  // Fallback evaluations ONLY if nothing detected
  const finalEvals =
    formulaResult.evaluations.length > 0
      ? formulaResult.evaluations
      : [
          {
            code: "PP",
            name: "Promedio de Prácticas",
            weight: 30,
            week: 12,
            isGroup: true,
            dropLowest: false,
            subGrades: [
              { name: "PC1", week: 4 },
              { name: "PC2", week: 10 },
            ],
          },
          { code: "EP", name: "Examen Parcial", weight: 30, week: 8, replaceableBySusti: true },
          { code: "EF", name: "Examen Final", weight: 40, week: 16, replaceableBySusti: true },
        ];

  // 8. Extract YouTube videos across normalized text
  const videos: NonNullable<ParsedSyllabus["videos"]> = [];
  const ytGlobal = text.matchAll(
    /https?:\/\/(?:www\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/))[A-Za-z0-9_\-?=&]+/gi
  );
  let vIdx = 1;
  for (const m of ytGlobal) {
    const url = m[0].replace(/[.,;)]+$/, "");
    if (url.length >= 20 && !videos.some((v) => v.url === url)) {
      videos.push({ title: `Video de clase ${vIdx++}`, url });
    }
  }

  // 9. Extract Bibliography
  const bibliography: string[] = [];
  const bibIdx = text.search(/(?:X\.\s*BIBLIOGRAF[ÍI]A|8\.1\.\s*Libros\s+de\s+texto|BIBLIOGRAF[ÍI]A)/i);
  if (bibIdx >= 0) {
    const bibSlice = text.slice(bibIdx, bibIdx + 2400);
    const bibLines = bibSlice
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => /^(?:[a-zA-Z]\.|\[?\d+\]?\.?)\s+[A-ZÁÉÍÓÚÑ]/.test(l));
    for (const bl of bibLines.slice(0, 10)) {
      bibliography.push(bl.replace(/^(?:[a-zA-Z]\.|\[?\d+\]?\.?)\s+/, "").trim());
    }
  }

  return {
    name: name || "Nuevo Curso",
    code: code || "CUR101",
    credits,
    minPassingGrade: formulaResult.minPassingGrade ?? 10.5,
    professor,
    professorEmail,
    startDate,
    formulaText: formulaResult.formulaText,
    schedule,
    evaluations: finalEvals,
    topics: extractedTopics.map((t) => ({
      week: t.week,
      weekLabel: t.weekLabel,
      title: t.title,
      videoUrl: t.videoUrl,
    })),
    videos,
    bibliography,
    source: "local",
  };
}

export async function analyzeSyllabusWithAPI(params: {
  fileBase64?: string;
  mimeType?: string;
  rawText?: string;
  fileName?: string;
  fastMode?: boolean;
}): Promise<{
  data: ParsedSyllabus | null;
  error?: string;
  durationMs?: number;
  canUseLocalFallback?: boolean;
}> {
  try {
    const res = await fetch("/api/parse-syllabus", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const rawTextResp = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = rawTextResp ? (JSON.parse(rawTextResp) as Record<string, unknown>) : {};
    } catch {
      return {
        data: null,
        error:
          res.status === 413
            ? "El archivo PDF es demasiado grande para el servidor (límite 4 MB). Intenta comprimirlo o pegar el texto."
            : `El servidor devolvió un error inesperado (${res.status}). Intenta de nuevo en unos segundos.`,
        canUseLocalFallback: Boolean(params.rawText && params.rawText.trim().length > 20),
      };
    }
    if (!res.ok) {
      return {
        data: null,
        error:
          typeof json.error === "string"
            ? json.error
            : "Error al conectar con el servidor de análisis.",
        canUseLocalFallback: Boolean(params.rawText && params.rawText.trim().length > 20),
      };
    }
    return {
      data: {
        ...(json.data as ParsedSyllabus),
        source: (json.source as "gemini" | "local") || "gemini",
      },
      durationMs: typeof json.durationMs === "number" ? json.durationMs : undefined,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error de red al analizar el sílabo.";
    return {
      data: null,
      error: msg,
      canUseLocalFallback: Boolean(params.rawText && params.rawText.trim().length > 20),
    };
  }
}
