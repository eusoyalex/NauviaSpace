// server.ts
import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { extractText } from "unpdf";

// src/utils/helpers.ts
function todayISO() {
  const d = /* @__PURE__ */ new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function addDaysISO(baseISO, days) {
  const [y, m, d] = baseISO.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

// src/utils/syllabusParser.ts
var SPANISH_MONTHS = {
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
  diciembre: 12
};
var SPANISH_ORDINALS = [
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
  [/primer[ao]?|1[°ºa]/i, 1]
];
var DAY_PATTERNS = [
  [/lunes|lun\.?/i, 1],
  [/martes|mar\.?/i, 2],
  [/mi[eé]rcoles|mi[eé]\.?/i, 3],
  [/jueves|jue\.?/i, 4],
  [/viernes|vie\.?/i, 5],
  [/s[aá]bado|s[aá]b\.?/i, 6],
  [/domingo|dom\.?/i, 7]
];
function round2(n) {
  return Math.round(n * 100) / 100;
}
function normalizeSyllabusText(raw) {
  let t = raw.replace(/[\u{1D400}-\u{1D7FF}]/gu, (ch) => ch.normalize("NFKD"));
  t = t.replace(/\r/g, "").replace(/\u00a0/g, " ").replace(/Ʃ/g, "\u03A3").replace(/[–—]/g, "-").replace(/×/g, "x").replace(/(Decimo\w*)[ \t]*\n[ \t]*([a-z]{1,6})\b/gi, "$1$2").replace(/(https?:\/\/(?:www\.)?(?:youtu\.be|youtu\.b[ \t]*\n[ \t]*e|youtube\.com)[^\s]*)[ \t]*\n[ \t]*([A-Za-z0-9_\-?=&/]{1,20})/g, "$1$2").replace(/https?:\/\/youtu\.b\s*e\//gi, "https://youtu.be/").replace(/https?:\/\/youtu\.\s*be\//gi, "https://youtu.be/");
  t = t.replace(/(https?:\/\/youtu\.be\/[A-Za-z0-9_-]{4,10})[ \t]*\n[ \t]*([A-Za-z0-9_-]{1,7})(?=\s|$)/g, "$1$2");
  return t;
}
function normalizeDecimal(raw) {
  const cleaned = raw.replace(/\s+/g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}
function to24h(timeStr, meridiem) {
  const [hRaw, mRaw] = timeStr.split(":");
  let h = parseInt(hRaw, 10) || 0;
  const m = (mRaw || "00").padStart(2, "0");
  const mer = (meridiem || "").toLowerCase().replace(/\./g, "").trim();
  if (mer === "pm" || mer === "p m") {
    if (h < 12) h += 12;
  } else if (mer === "am" || mer === "a m") {
    if (h === 12) h = 0;
  } else if (mer === "m") {
    if (h === 12) h = 12;
  }
  return `${String(h).padStart(2, "0")}:${m}`;
}
function guessWeekFromCode(code) {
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
function expandCodeName(code, legendMap) {
  const u = code.toUpperCase();
  if (legendMap[u]) return legendMap[u];
  const defaults = {
    EP: "Examen Parcial",
    EF: "Examen Final",
    PP: "Promedio de Pr\xE1cticas",
    PPC: "Promedio de Pr\xE1cticas Calificadas",
    PC: "Pr\xE1cticas Calificadas",
    PC1: "Pr\xE1ctica Calificada 1",
    PC2: "Pr\xE1ctica Calificada 2",
    PC3: "Pr\xE1ctica Calificada 3",
    PC4: "Pr\xE1ctica Calificada 4",
    EC: "Evaluaci\xF3n Continua",
    EC1: "Evaluaci\xF3n Continua 1",
    EC2: "Evaluaci\xF3n Continua 2",
    PLAB: "Promedio de Laboratorio",
    LAB: "Laboratorio",
    TG: "Trabajo Grupal",
    TF: "Trabajo Final",
    TEU: "Trabajo de Extensi\xF3n Universitaria",
    AEU: "Actividad de Extensi\xF3n Universitaria",
    RSU: "Responsabilidad Social Universitaria"
  };
  return defaults[u] ?? code;
}
function normalizeWeightsTo100(items) {
  if (items.length === 0) return items;
  const sum = items.reduce((acc, i) => acc + i.weight, 0);
  if (sum <= 0) return items;
  const scaled = items.map((item) => ({
    ...item,
    weight: round2(item.weight / sum * 100)
  }));
  const newSum = round2(scaled.reduce((acc, i) => acc + i.weight, 0));
  const diff = round2(100 - newSum);
  if (Math.abs(diff) > 0 && Math.abs(diff) <= 0.1) {
    scaled[scaled.length - 1].weight = round2(scaled[scaled.length - 1].weight + diff);
  }
  return scaled;
}
function detectMilestonesFromTopics(topics) {
  const result = { pcs: [], ecs: [] };
  const seenPC = /* @__PURE__ */ new Set();
  const seenEC = /* @__PURE__ */ new Set();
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
    const pcNumMatches = txt.matchAll(/(?:pr[aá]ctica\s+calificada\s*(?:n\s*[°º.]?\s*)?0?([1-6])|\bPC\s*0?([1-6])\b)/gi);
    for (const m of pcNumMatches) {
      const num = m[1] || m[2];
      const label = `PC${num}`;
      if (!seenPC.has(label)) {
        seenPC.add(label);
        result.pcs.push({ name: label, week: row.week });
      }
    }
    const ordPcMap = [
      [/primer[ao]?\s+pr[aá]ctica\s+calificada/i, "PC1"],
      [/segund[ao]\s+pr[aá]ctica\s+calificada/i, "PC2"],
      [/tercer[ao]?\s+pr[aá]ctica\s+calificada/i, "PC3"],
      [/cuart[ao]\s+pr[aá]ctica\s+calificada/i, "PC4"]
    ];
    for (const [rx, label] of ordPcMap) {
      if (rx.test(txt) && !seenPC.has(label)) {
        seenPC.add(label);
        result.pcs.push({ name: label, week: row.week });
      }
    }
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
function extractLegendMap(evalSection) {
  const map = {};
  const lines = evalSection.split("\n").map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const m = line.match(/^([A-Za-z]{2,6}\*?)\s*[:=]\s*([A-Za-zÁÉÍÓÚÑáéíóúñ][^=]{3,75})$/);
    if (!m) continue;
    const code = m[1].replace("*", "").toUpperCase();
    const desc = m[2].replace(/\(\s*\d+(?:[.,]\d+)?\s*%\s*\)/g, "").trim();
    if (["PF", "NF", "PROM"].includes(code)) continue;
    if (/^\d/.test(desc)) continue;
    map[code] = desc;
  }
  return map;
}
function parseFormulaBlockToEvaluations(evalSectionRaw, milestones, startDate) {
  const evalSection = normalizeSyllabusText(evalSectionRaw);
  const lines = evalSection.split("\n").map((l) => l.trim()).filter(Boolean);
  const legendMap = extractLegendMap(evalSection);
  let minPassingGrade;
  const minMatch = evalSection.match(/(?:PF|NF|promedio\s+final|nota\s+m[ií]nima|aprobatoria)\s*(?:>=|≥|:|-)?\s*(\d{1,2}(?:[.,]\s*\d+)?)/i);
  if (minMatch) {
    const v = normalizeDecimal(minMatch[1]);
    if (v >= 10 && v <= 14) minPassingGrade = v;
  }
  const dropLowestGlobal = /se\s+elimina\s+la\s+menor\s+nota|elimina(?:r|ndose)?\s+(?:la\s+)?(?:nota\s+)?m[aá]s\s+baja|menor\s+nota/i.test(
    evalSection
  );
  const mainFormulaLine = lines.find(
    (l) => /^(?:PF|NF|PROMEDIO\s+FINAL|NOTA\s+FINAL)\s*=\s*.+[\+\/\*x]/i.test(l)
  ) || lines.find((l) => /(?:PF|NF|Promedio\s+Final)\s*=\s*.+[\+\/]/i.test(l)) || "";
  const subFormulaLines = lines.filter(
    (l) => l !== mainFormulaLine && /^[A-Z]{2,5}\*?\s*=\s*.*(?:\d+[.,]\d+|\+|\/|\*)/i.test(l) && !/^PF|^NF/i.test(l)
  );
  let evaluations = [];
  let confident = false;
  const rhs = mainFormulaLine ? mainFormulaLine.split("=").slice(1).join("=").trim() : "";
  if (rhs) {
    const cleanedRhs = rhs.replace(/[()]/g, " ");
    const weightedMatches = [
      ...cleanedRhs.matchAll(/(\d+(?:[.,]\s*\d+)?)\s*(%)?\s*(?:[x*·])?\s*([A-Za-z][A-Za-z0-9]{1,8})\b/gi)
    ];
    const parsedWeighted = [];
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
        replaceableBySusti: p.code === "EP" || p.code === "EF"
      }));
      confident = true;
    }
    if (!confident) {
      const divMatch = rhs.match(/\(([^)]+)\)\s*\/\s*(\d+(?:[.,]\d+)?)/);
      if (divMatch) {
        const divisor = Math.max(1, normalizeDecimal(divMatch[2]));
        const parts = divMatch[1].split("+").map((p) => p.trim()).filter(Boolean);
        const parsedDiv = [];
        for (const p of parts) {
          const mult = p.match(/^(\d+(?:[.,]\d+)?)\s*(?:[x*·])?\s*([A-Za-z][A-Za-z0-9]{1,8})$/i);
          const factor = mult ? normalizeDecimal(mult[1]) : 1;
          const code = (mult ? mult[2] : p.replace(/[^A-Za-z0-9]/g, "")).toUpperCase();
          if (!code) continue;
          parsedDiv.push({ code, weight: round2(factor / divisor * 100) });
        }
        const divSum = parsedDiv.reduce((acc, i) => acc + i.weight, 0);
        if (parsedDiv.length >= 2 && divSum >= 95 && divSum <= 105) {
          evaluations = parsedDiv.map((p) => ({
            code: p.code,
            name: expandCodeName(p.code, legendMap),
            weight: p.weight,
            week: guessWeekFromCode(p.code),
            replaceableBySusti: p.code === "EP" || p.code === "EF"
          }));
          confident = true;
        }
      }
    }
  }
  if (!confident) {
    const pctItems = [];
    const seen = /* @__PURE__ */ new Set();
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
        replaceableBySusti: p.code === "EP" || p.code === "EF"
      }));
      confident = true;
    }
  }
  for (const subLine of subFormulaLines) {
    const eqIdx = subLine.indexOf("=");
    if (eqIdx < 0) continue;
    const lhsCode = subLine.slice(0, eqIdx).replace("*", "").trim().toUpperCase();
    const subRhs = subLine.slice(eqIdx + 1).trim();
    const parentIdx = evaluations.findIndex((e) => e.code.toUpperCase() === lhsCode);
    if (parentIdx < 0) continue;
    const parentWeight = evaluations[parentIdx].weight;
    const subTerms = [];
    const sigmaMatch = subRhs.match(
      /(\d+[.,]\s*\d+)\s*(?:[x*·])?\s*\(?\s*([^+)]*(?:Σ|PC|EC)[^)]*)\)?\s*(?:\/\s*(\d+))?/i
    );
    const trailingTerms = [
      ...subRhs.matchAll(/(?:\+|^)\s*(\d+[.,]\s*\d+)\s*(?:[x*·])?\s*([A-Za-z][A-Za-z0-9]{1,8})\b/gi)
    ];
    if (sigmaMatch) {
      const rawFactor = normalizeDecimal(sigmaMatch[1]);
      const factor = rawFactor <= 1 ? rawFactor : rawFactor / 100;
      const exprInside = sigmaMatch[2].toUpperCase();
      const hasPC = /PC/.test(exprInside);
      const hasEC = /EC/.test(exprInside);
      const subList = [];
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
        name: hasPC && hasEC ? "Pr\xE1cticas y Evaluaci\xF3n Continua" : hasPC ? "Pr\xE1cticas Calificadas" : "Evaluaci\xF3n Continua",
        weight: round2(parentWeight * factor),
        week: subList[subList.length - 1]?.week ?? 14,
        isGroup: true,
        dropLowest: dropLowestGlobal,
        subGrades: subList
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
        week: (c === "TEU" || c === "AEU" || c === "RSU") && milestones?.extWeek ? milestones.extWeek : guessWeekFromCode(c),
        replaceableBySusti: false
      });
    }
    const subSum = subTerms.reduce((acc, s) => acc + s.weight, 0);
    if (subTerms.length >= 1 && Math.abs(subSum - parentWeight) <= 2) {
      const exactParent = 100 - evaluations.reduce((acc, e, idx) => idx === parentIdx ? acc : acc + e.weight, 0);
      const ratioSum = subTerms.reduce((acc, s) => acc + s.weight, 0);
      if (ratioSum > 0) {
        let running = 0;
        for (let k = 0; k < subTerms.length; k++) {
          if (k === subTerms.length - 1) {
            subTerms[k].weight = round2(exactParent - running);
          } else {
            subTerms[k].weight = round2(subTerms[k].weight / ratioSum * exactParent);
            running += subTerms[k].weight;
          }
        }
      }
      evaluations.splice(parentIdx, 1, ...subTerms);
    }
  }
  evaluations = evaluations.map((ev) => {
    const u = ev.code.toUpperCase();
    const descLower = `${ev.name} ${legendMap[u] || ""}`.toLowerCase();
    if (u === "EP") {
      return {
        ...ev,
        week: milestones?.epWeek ?? ev.week ?? 8,
        replaceableBySusti: true
      };
    }
    if (u === "EF") {
      return {
        ...ev,
        week: milestones?.efWeek ?? ev.week ?? 16,
        replaceableBySusti: true
      };
    }
    if (u === "AEU" || u === "TEU" || u === "RSU") {
      return {
        ...ev,
        week: milestones?.extWeek ?? ev.week ?? 14
      };
    }
    const isPCGroup = !ev.isGroup && (u === "PPC" || u === "PP" || /promedio\s+de\s+(?:las\s+)?(?:p\.?\s*c\.?|pr[aá]cticas\s+calificadas)/i.test(descLower));
    if (isPCGroup) {
      const subs = milestones && milestones.pcs.length > 0 ? milestones.pcs.map((p) => ({ name: p.name, week: p.week })) : [
        { name: "PC1", week: 4 },
        { name: "PC2", week: 10 }
      ];
      return {
        ...ev,
        isGroup: true,
        dropLowest: dropLowestGlobal,
        week: subs[subs.length - 1]?.week ?? ev.week ?? 12,
        subGrades: subs
      };
    }
    return ev;
  });
  if (evaluations.length > 0) {
    evaluations = normalizeWeightsTo100(evaluations);
  }
  if (startDate) {
    evaluations = evaluations.map((ev) => ({
      ...ev,
      date: ev.date || (ev.week ? addDaysISO(startDate, (ev.week - 1) * 7 + 4) : void 0)
    }));
  }
  const formulaLinesOut = [mainFormulaLine, ...subFormulaLines].filter(Boolean);
  const formulaText = formulaLinesOut.length > 0 ? formulaLinesOut.join("  |  ") : evaluations.map((e) => `${(e.weight / 100).toFixed(2)}\xD7${e.code}`).join(" + ");
  return {
    formulaText,
    minPassingGrade,
    evaluations,
    confident
  };
}
function extractWeeklyTopics(normalizedText) {
  const topicsMap = /* @__PURE__ */ new Map();
  const evalStart = normalizedText.search(
    /\n\s*(?:VII|VIII|7|8)\.\s*(?:RECURSOS|EVALUACI[ÓO]N|Referencias|REFERENCIAS|BIBLIOGRAF)|\n\s*4\.\s*Referencias\s+bibliogr/i
  );
  const progStart = normalizedText.search(
    /(?:V\.\s*PROGRAMACI[ÓO]N|3\.\s*Unidades\s+de\s+aprendizaje|CONTENIDOS\s+TEM[ÁA]TICOS)/i
  );
  const slice = progStart >= 0 ? normalizedText.slice(progStart, evalStart > progStart ? evalStart : void 0) : normalizedText.slice(0, evalStart > 0 ? evalStart : void 0);
  const lines = slice.split("\n").map((l) => l.trim()).filter(Boolean);
  let currentWeek = null;
  let currentLabel = "";
  let buffer = [];
  const flushWeek = () => {
    if (currentWeek === null || currentWeek < 1 || currentWeek > 18) return;
    const rawBlock = buffer.join(" ").replace(/\s+/g, " ").trim();
    if (!rawBlock) return;
    const ytMatch = rawBlock.match(
      /https?:\/\/(?:www\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/))[A-Za-z0-9_\-?=&]+/i
    );
    let cleanTitle = rawBlock.replace(/https?:\/\/\S+/g, "").replace(/Exposici[oó]n\s+dialogada\.?/gi, "").replace(/Exposici[oó]n\s+participativa\.?/gi, "").replace(/Revisi[oó]n\s+del?\s+material\s+de\s+clase\.?/gi, "").replace(/Entrega\s+de\s+separatas\s+de\s+ejercicios\.?/gi, "").replace(/Desarrollo\s+de\s+la\s+pr[aá]ctica\s+dirigida\s+N[°º]?\s*\d+\.?/gi, "").replace(/Resultado\s+del\s+aprendizaje\s*:.*$/i, "").replace(/Nota:\s*EC:.*$/i, "").replace(/VI\.\s*ESTRATEGIAS\s+METODOL[ÓO]GICAS.*?(?=III|IV|12|13|$)/gi, "").replace(/COORDINACI[ÓO]N\s+DE\s+ESTUDIOS\s+GENERALES.*?"/gi, "").replace(/ESCUELAS\s+PROFESIONALES\s+DE\s+INGENIER[ÍI]A\s+INDUSTRIAL.*?”/gi, "").replace(/\s+/g, " ").trim();
    if (cleanTitle.length > 130) {
      cleanTitle = cleanTitle.slice(0, 127).trim() + "...";
    }
    if (!cleanTitle) cleanTitle = `Contenidos Semana ${String(currentWeek).padStart(2, "0")}`;
    if (!topicsMap.has(currentWeek)) {
      topicsMap.set(currentWeek, {
        week: currentWeek,
        weekLabel: currentLabel || `Semana ${String(currentWeek).padStart(2, "0")}`,
        title: cleanTitle,
        videoUrl: ytMatch ? ytMatch[0] : void 0,
        rawText: rawBlock
      });
    }
  };
  for (const line of lines) {
    if (/^(?:COORDINACI[ÓO]N DE ESTUDIOS|ESCUELAS PROFESIONALES|"Año de|“Año de|UNIDAD\s+RESULTADOS|Semana\s+Contenido|DURACION|VI\.\s*ESTRATEGIAS|●\s*(?:Clases|ABP|Estudio|Aula))/i.test(
      line
    )) {
      continue;
    }
    let matchedWeek = null;
    let matchedLabel = "";
    let remainder = "";
    const explicitSem = line.match(/^(?:semana|sem\.?)\s*0?(\d{1,2})\b\s*[:\-–.]?\s*(.*)$/i);
    const bareNum = line.match(/^0?(\d{1,2})(?:\s+([A-Za-zÁÉÍÓÚÑáéíóúñ].*))?$/);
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
      if (n >= 1 && n <= 18 && !topicsMap.has(n) && (currentWeek === null ? n === 1 : n === currentWeek + 1 || n === currentWeek + 2)) {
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
        const ordRx = new RegExp(`^(${rx.source})(?:\\s+semana)?\\b\\s*[:\\-\u2013.]?\\s*(.*)$`, "i");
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
function parseSyllabusLocally(rawText, fileName) {
  const text = normalizeSyllabusText(rawText);
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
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
    name = fileName.replace(/\.(pdf|png|jpg|jpeg|webp|txt)$/i, "").replace(/s[íi]labo/gi, "").replace(/[_-]+/g, " ").trim();
  }
  let credits = 4;
  const credMatch = text.match(/(?:n[úu]mero\s+de\s+)?cr[eé]ditos?\s*[:\-]\s*(\d+(?:[.,]\d+)?)/i);
  if (credMatch) credits = Math.max(1, Math.round(normalizeDecimal(credMatch[1])));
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
  const schedule = [];
  const schedRegex = /(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|lun|mar|mi[eé]|jue|vie|s[aá]b)\s*(?:de\s*)?(\d{1,2}:\d{2})\s*(a\.?\s*m\.?|p\.?\s*m\.?|m\.?)?\s*(?:a|-|hasta)\s*(\d{1,2}:\d{2})\s*(a\.?\s*m\.?|p\.?\s*m\.?|m\.?)?/gi;
  let sm;
  while ((sm = schedRegex.exec(text)) !== null) {
    const dayEntry = DAY_PATTERNS.find(([rx]) => rx.test(sm[1]));
    if (!dayEntry) continue;
    const start = to24h(sm[2], sm[3]);
    const end = to24h(sm[4], sm[5]);
    if (!schedule.some((s) => s.day === dayEntry[1] && s.start === start && s.end === end)) {
      schedule.push({ day: dayEntry[1], start, end });
    }
  }
  const extractedTopics = extractWeeklyTopics(text);
  const milestones = detectMilestonesFromTopics(extractedTopics);
  const evalIdx = text.search(
    /(?:VIII\.\s*EVALUACI[ÓO]N|7\.2\s*Obtenci[oó]n\s+del\s+promedio|F[ÓO]RMULA\s+DE\s+EVALUACI[ÓO]N|SISTEMA\s+DE\s+EVALUACI[ÓO]N)/i
  );
  const evalEndOffset = evalIdx >= 0 ? text.slice(evalIdx + 15).search(/\n\s*(?:IX\.\s*R[ÚU]BRICA|X\.\s*BIBLIOGRAF|8\.\s*Referencias|BIBLIOGRAF[ÍI]A)/i) : -1;
  const evalSlice = evalIdx >= 0 ? text.slice(evalIdx, evalEndOffset > 0 ? evalIdx + 15 + evalEndOffset : evalIdx + 1800) : text;
  const formulaResult = parseFormulaBlockToEvaluations(evalSlice, milestones, startDate);
  const finalEvals = formulaResult.evaluations.length > 0 ? formulaResult.evaluations : [
    {
      code: "PP",
      name: "Promedio de Pr\xE1cticas",
      weight: 30,
      week: 12,
      isGroup: true,
      dropLowest: false,
      subGrades: [
        { name: "PC1", week: 4 },
        { name: "PC2", week: 10 }
      ]
    },
    { code: "EP", name: "Examen Parcial", weight: 30, week: 8, replaceableBySusti: true },
    { code: "EF", name: "Examen Final", weight: 40, week: 16, replaceableBySusti: true }
  ];
  const videos = [];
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
  const bibliography = [];
  const bibIdx = text.search(/(?:X\.\s*BIBLIOGRAF[ÍI]A|8\.1\.\s*Libros\s+de\s+texto|BIBLIOGRAF[ÍI]A)/i);
  if (bibIdx >= 0) {
    const bibSlice = text.slice(bibIdx, bibIdx + 2400);
    const bibLines = bibSlice.split("\n").map((l) => l.trim()).filter((l) => /^(?:[a-zA-Z]\.|\[?\d+\]?\.?)\s+[A-ZÁÉÍÓÚÑ]/.test(l));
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
      videoUrl: t.videoUrl
    })),
    videos,
    bibliography,
    source: "local"
  };
}

// src/utils/curriculumPdfLayout.ts
import { getDocumentProxy, getResolvedPDFJS } from "unpdf";
var ROMAN_MAP = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
  X: 10,
  XI: 11,
  XII: 12
};
var ORDINAL_MAP = {
  PRIMER: 1,
  PRIMERO: 1,
  SEGUNDO: 2,
  TERCER: 3,
  TERCERO: 3,
  CUARTO: 4,
  QUINTO: 5,
  SEXTO: 6,
  SEPTIMO: 7,
  S\u00C9PTIMO: 7,
  OCTAVO: 8,
  NOVENO: 9,
  DECIMO: 10,
  D\u00C9CIMO: 10,
  UNDECIMO: 11,
  UND\u00C9CIMO: 11,
  DUODECIMO: 12,
  DUOD\u00C9CIMO: 12
};
var LOWERCASE_WORDS = /* @__PURE__ */ new Set([
  "a",
  "al",
  "con",
  "de",
  "del",
  "e",
  "el",
  "en",
  "la",
  "las",
  "los",
  "o",
  "para",
  "por",
  "sin",
  "u",
  "y"
]);
var KEEP_UPPER_WORDS = /* @__PURE__ */ new Set([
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
  "IA",
  "AI",
  "TI",
  "TIC",
  "3D",
  "2D",
  "CAD",
  "CAM",
  "ERP",
  "SIG",
  "BIM",
  "SQL",
  "PLC",
  "IOT",
  "CNC",
  "BPM",
  "MRP",
  "ISO",
  "EP",
  "UNMSM",
  "UNI",
  "PUCP",
  "UPC",
  "UTP",
  "USIL",
  "UPN",
  "UCV"
]);
function parseCycleNumber(raw) {
  const clean = raw.trim().toUpperCase().replace(/[°º.]/g, "");
  if (ROMAN_MAP[clean]) return ROMAN_MAP[clean];
  if (ORDINAL_MAP[clean]) return ORDINAL_MAP[clean];
  const n = Number(clean);
  if (Number.isInteger(n) && n >= 1 && n <= 12) return n;
  return null;
}
function matchCycleHeader(str) {
  const trimmed = str.trim();
  if (trimmed.length > 32) return null;
  const prefixMatch = trimmed.match(
    /^(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I|1[0-2]|[1-9]|PRIMER[O]?|SEGUNDO|TERCER[O]?|CUARTO|QUINTO|SEXTO|S[EÉ]PTIMO|OCTAVO|NOVENO|D[EÉ]CIMO)[°º.\s-]*(?:SEMESTRE|CICLO|NIVEL|PERIODO)$/i
  );
  if (prefixMatch) return parseCycleNumber(prefixMatch[1]);
  const suffixMatch = trimmed.match(
    /^(?:SEMESTRE|CICLO|NIVEL|PERIODO)\s*[:.-]?\s*(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I|1[0-2]|[1-9])[°º.]?$/i
  );
  if (suffixMatch) return parseCycleNumber(suffixMatch[1]);
  return null;
}
function toSpanishTitleCase(raw) {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  const hasLower = /[a-záéíóúñ]/.test(cleaned);
  const hasUpper = /[A-ZÁÉÍÓÚÑ]/.test(cleaned);
  if (hasLower && hasUpper) {
    return cleaned;
  }
  const words = cleaned.split(" ");
  return words.map((word, idx) => {
    const bare = word.replace(/^[(["']+|[,.;:)\]"]+$/g, "");
    const upperBare = bare.toUpperCase();
    if (KEEP_UPPER_WORDS.has(upperBare)) {
      return word.toUpperCase();
    }
    if (/^\d+(?:\.\d+)?$/.test(bare)) {
      return word;
    }
    const lower = word.toLocaleLowerCase("es-PE");
    if (idx > 0 && LOWERCASE_WORDS.has(bare.toLocaleLowerCase("es-PE"))) {
      return lower;
    }
    return lower.replace(/[a-záéíóúñ]/i, (ch) => ch.toLocaleUpperCase("es-PE"));
  }).join(" ");
}
function isMetricsLine(str) {
  const s = str.trim();
  return /\b\d+(?:\.\d+)?\s*CR\b/i.test(s) || /\bCR\s*[:.]?\s*\d+(?:\.\d+)?\b/i.test(s) || /\b\d+\s*HT\b.*\b\d+\s*HP\b/i.test(s) || /^\d+(?:\.\d+)?\s*cr[eé]d/i.test(s);
}
function extractCreditsFromText(str) {
  const m1 = str.match(/\b(\d+(?:\.\d+)?)\s*(?:CR|CR[EÉ]D(?:ITOS?)?)\b/i);
  if (m1) {
    const val = Number(m1[1]);
    if (val >= 0 && val <= 16) return val;
  }
  const m2 = str.match(/\b(?:CR|CR[EÉ]D(?:ITOS?)?)\s*[:.]?\s*(\d+(?:\.\d+)?)\b/i);
  if (m2) {
    const val = Number(m2[1]);
    if (val >= 0 && val <= 16) return val;
  }
  return null;
}
function extractCodeFromLines(lines) {
  if (lines.length < 2) return { code: null, remainingLines: lines };
  const first = lines[0].trim();
  if (/^(?:[A-Z]{2,5}[- ]?\d{2,6}[A-Z0-9]?|\d{3,4}[A-Z]\d{3,5})$/.test(first) && !/^\d+\s*CR/i.test(first)) {
    return { code: first.replace(/\s+/g, ""), remainingLines: lines.slice(1) };
  }
  return { code: null, remainingLines: lines };
}
function decodeConstructPath(flat) {
  const subpaths = [];
  let current = [];
  let i = 0;
  const len = flat.length;
  while (i < len) {
    const op = flat[i++];
    if (op === 0) {
      if (current.length > 0) {
        subpaths.push({ points: current, closed: false });
      }
      const x = flat[i++];
      const y = flat[i++];
      if (Number.isFinite(x) && Number.isFinite(y)) {
        current = [{ x, y }];
      } else {
        current = [];
      }
    } else if (op === 1) {
      const x = flat[i++];
      const y = flat[i++];
      if (Number.isFinite(x) && Number.isFinite(y)) {
        current.push({ x, y });
      }
    } else if (op === 2) {
      const x3 = flat[i + 4];
      const y3 = flat[i + 5];
      i += 6;
      if (Number.isFinite(x3) && Number.isFinite(y3)) {
        current.push({ x: x3, y: y3 });
      }
    } else if (op === 3) {
      const x2 = flat[i + 2];
      const y2 = flat[i + 3];
      i += 4;
      if (Number.isFinite(x2) && Number.isFinite(y2)) {
        current.push({ x: x2, y: y2 });
      }
    } else if (op === 4) {
      if (current.length > 0) {
        subpaths.push({ points: current, closed: true });
        current = [];
      }
    } else if (op === 5) {
      const x = flat[i++];
      const y = flat[i++];
      const w = flat[i++];
      const h = flat[i++];
      if (current.length > 0) {
        subpaths.push({ points: current, closed: false });
        current = [];
      }
      if ([x, y, w, h].every(Number.isFinite)) {
        subpaths.push({
          points: [
            { x, y },
            { x: x + w, y },
            { x: x + w, y: y + h },
            { x, y: y + h }
          ],
          closed: true
        });
      }
    } else {
      break;
    }
  }
  if (current.length > 0) {
    subpaths.push({ points: current, closed: false });
  }
  return subpaths;
}
function getBounds(pts) {
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const p of pts) {
    if (p.x < x1) x1 = p.x;
    if (p.y < y1) y1 = p.y;
    if (p.x > x2) x2 = p.x;
    if (p.y > y2) y2 = p.y;
  }
  return { x1, y1, x2, y2, w: x2 - x1, h: y2 - y1 };
}
async function extractVectorGeometry(page) {
  const rects = [];
  const segments = [];
  try {
    const pdfjs = await getResolvedPDFJS();
    const OPS = pdfjs.OPS;
    const ops = await page.getOperatorList();
    for (let i = 0; i < ops.fnArray.length; i++) {
      if (ops.fnArray[i] !== OPS.constructPath) continue;
      const args = ops.argsArray[i];
      if (!Array.isArray(args) || args.length < 2) continue;
      const paintOp = args[0];
      const dataArr = args[1];
      if (!Array.isArray(dataArr) || !dataArr[0]) continue;
      const subpaths = decodeConstructPath(dataArr[0]);
      if (subpaths.length === 0) continue;
      if (paintOp === OPS.stroke || paintOp === OPS.closeStroke || paintOp === OPS.fillStroke) {
        for (const sp of subpaths) {
          for (let j = 0; j + 1 < sp.points.length; j++) {
            const p1 = sp.points[j];
            const p2 = sp.points[j + 1];
            const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            if (dist >= 2) {
              segments.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
            }
          }
        }
      }
      if (paintOp === OPS.fill || paintOp === OPS.eoFill || paintOp === OPS.fillStroke || paintOp === OPS.eoFillStroke) {
        let shaftSeg = null;
        let arrowTip = null;
        for (const sp of subpaths) {
          if (sp.points.length < 3) continue;
          const b = getBounds(sp.points);
          if (b.w >= 28 && b.w <= 180 && b.h >= 14 && b.h <= 90) {
            rects.push(b);
            continue;
          }
          if (b.h <= 2.2 && b.w >= 4) {
            const midY = (b.y1 + b.y2) / 2;
            shaftSeg = { x1: b.x1, y1: midY, x2: b.x2, y2: midY };
            continue;
          }
          if (b.w <= 2.2 && b.h >= 4) {
            const midX = (b.x1 + b.x2) / 2;
            shaftSeg = { x1: midX, y1: b.y1, x2: midX, y2: b.y2 };
            continue;
          }
          if (sp.points.length <= 5 && b.w >= 1 && b.w <= 9 && b.h >= 1 && b.h <= 9) {
            let tip = sp.points[0];
            let bestScore = -1;
            const cx = (b.x1 + b.x2) / 2;
            const cy = (b.y1 + b.y2) / 2;
            for (const pt of sp.points) {
              const d = Math.hypot(pt.x - cx, pt.y - cy);
              if (d > bestScore) {
                bestScore = d;
                tip = pt;
              }
            }
            const maxX = Math.max(...sp.points.map((p) => p.x));
            const rightPts = sp.points.filter((p) => Math.abs(p.x - maxX) < 0.4);
            if (rightPts.length === 1) {
              tip = rightPts[0];
            }
            arrowTip = tip;
          }
        }
        if (shaftSeg) {
          if (arrowTip) {
            shaftSeg.arrowTip = arrowTip;
            const d1 = Math.hypot(shaftSeg.x1 - arrowTip.x, shaftSeg.y1 - arrowTip.y);
            const d2 = Math.hypot(shaftSeg.x2 - arrowTip.x, shaftSeg.y2 - arrowTip.y);
            if (d2 <= d1 && d2 <= 6) {
              shaftSeg.x2 = arrowTip.x;
              shaftSeg.y2 = arrowTip.y;
            } else if (d1 < d2 && d1 <= 6) {
              shaftSeg.x1 = arrowTip.x;
              shaftSeg.y1 = arrowTip.y;
            }
          }
          segments.push(shaftSeg);
        }
      }
    }
  } catch (err) {
    console.warn("[curriculumPdfLayout] Vector geometry extraction skipped:", err);
  }
  return { rects, segments };
}
function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
function touchesBoxEdge(px, py, box, edge, tol = 4.2) {
  if (edge === "left") {
    return Math.abs(px - box.x1) <= tol && py >= box.y1 - 2.5 && py <= box.y2 + 2.5;
  }
  if (edge === "right") {
    return Math.abs(px - box.x2) <= tol && py >= box.y1 - 2.5 && py <= box.y2 + 2.5;
  }
  if (edge === "top") {
    return Math.abs(py - box.y2) <= tol && px >= box.x1 - 2.5 && px <= box.x2 + 2.5;
  }
  return Math.abs(py - box.y1) <= tol && px >= box.x1 - 2.5 && px <= box.x2 + 2.5;
}
function traceVectorPrerequisites(courses, segments) {
  if (segments.length === 0 || courses.length === 0) return 0;
  const connectorSegs = segments.filter((seg) => {
    for (const c of courses) {
      if (!c._box) continue;
      const b = c._box;
      const onLeft = Math.abs(seg.x1 - b.x1) < 1.2 && Math.abs(seg.x2 - b.x1) < 1.2 && Math.min(seg.y1, seg.y2) >= b.y1 - 1.5 && Math.max(seg.y1, seg.y2) <= b.y2 + 1.5;
      const onRight = Math.abs(seg.x1 - b.x2) < 1.2 && Math.abs(seg.x2 - b.x2) < 1.2 && Math.min(seg.y1, seg.y2) >= b.y1 - 1.5 && Math.max(seg.y1, seg.y2) <= b.y2 + 1.5;
      const onTop = Math.abs(seg.y1 - b.y2) < 1.2 && Math.abs(seg.y2 - b.y2) < 1.2 && Math.min(seg.x1, seg.x2) >= b.x1 - 1.5 && Math.max(seg.x1, seg.x2) <= b.x2 + 1.5;
      const onBottom = Math.abs(seg.y1 - b.y1) < 1.2 && Math.abs(seg.y2 - b.y1) < 1.2 && Math.min(seg.x1, seg.x2) >= b.x1 - 1.5 && Math.max(seg.x1, seg.x2) <= b.x2 + 1.5;
      if (onLeft || onRight || onTop || onBottom) return false;
    }
    return true;
  });
  const n = connectorSegs.length;
  if (n === 0) return 0;
  const adj = Array.from({ length: n }, () => []);
  const ENDPOINT_TOL = 2;
  for (let i = 0; i < n; i++) {
    const a = connectorSegs[i];
    for (let j = i + 1; j < n; j++) {
      const b = connectorSegs[j];
      const touches = pointToSegmentDist(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2) <= ENDPOINT_TOL || pointToSegmentDist(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2) <= ENDPOINT_TOL || pointToSegmentDist(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2) <= ENDPOINT_TOL || pointToSegmentDist(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2) <= ENDPOINT_TOL;
      if (touches) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
  }
  const segIncomingTargets = Array.from({ length: n }, () => []);
  const segOutgoingSources = Array.from({ length: n }, () => []);
  for (let sIdx = 0; sIdx < n; sIdx++) {
    const seg = connectorSegs[sIdx];
    const endpoints = [
      { x: seg.x1, y: seg.y1, isTip: Boolean(seg.arrowTip && Math.hypot(seg.x1 - seg.arrowTip.x, seg.y1 - seg.arrowTip.y) <= 2) },
      { x: seg.x2, y: seg.y2, isTip: Boolean(seg.arrowTip && Math.hypot(seg.x2 - seg.arrowTip.x, seg.y2 - seg.arrowTip.y) <= 2) }
    ];
    for (let cIdx = 0; cIdx < courses.length; cIdx++) {
      const box = courses[cIdx]._box;
      if (!box) continue;
      for (const ep of endpoints) {
        if (ep.isTip) {
          if (touchesBoxEdge(ep.x, ep.y, box, "left", 4.5) || touchesBoxEdge(ep.x, ep.y, box, "top", 4.5) || touchesBoxEdge(ep.x, ep.y, box, "bottom", 4.5)) {
            if (!segIncomingTargets[sIdx].includes(cIdx)) segIncomingTargets[sIdx].push(cIdx);
          }
        } else {
          if (touchesBoxEdge(ep.x, ep.y, box, "right", 4.2)) {
            if (!segOutgoingSources[sIdx].includes(cIdx)) segOutgoingSources[sIdx].push(cIdx);
          }
          if (!seg.arrowTip && touchesBoxEdge(ep.x, ep.y, box, "left", 4.2)) {
            if (!segIncomingTargets[sIdx].includes(cIdx)) segIncomingTargets[sIdx].push(cIdx);
          }
        }
      }
    }
  }
  let edgeCount = 0;
  const courseNameCounts = /* @__PURE__ */ new Map();
  for (const c of courses) {
    const k = c.name.toLowerCase();
    courseNameCounts.set(k, (courseNameCounts.get(k) || 0) + 1);
  }
  for (let startSeg = 0; startSeg < n; startSeg++) {
    const targets = segIncomingTargets[startSeg];
    if (targets.length === 0) continue;
    for (const targetIdx of targets) {
      const targetCourse = courses[targetIdx];
      const targetBox = targetCourse._box;
      if (!targetBox) continue;
      const visited = /* @__PURE__ */ new Set([startSeg]);
      const queue = [startSeg];
      const foundSources = /* @__PURE__ */ new Set();
      while (queue.length > 0) {
        const cur = queue.shift();
        for (const srcIdx of segOutgoingSources[cur]) {
          if (srcIdx !== targetIdx && courses[srcIdx].cycle < targetCourse.cycle) {
            foundSources.add(srcIdx);
          }
        }
        for (const next of adj[cur]) {
          if (visited.has(next)) continue;
          const nextSeg = connectorSegs[next];
          if (Math.min(nextSeg.x1, nextSeg.x2) > targetBox.x1 + 4) continue;
          visited.add(next);
          queue.push(next);
        }
      }
      for (const srcIdx of foundSources) {
        const src = courses[srcIdx];
        const token = (courseNameCounts.get(src.name.toLowerCase()) || 0) > 1 ? src.code : src.name;
        if (!targetCourse.prerequisites.includes(token)) {
          targetCourse.prerequisites.push(token);
          edgeCount += 1;
        }
      }
    }
  }
  return edgeCount;
}
async function extractSpatialCurriculumFromPdf(pdfBytes, fileName) {
  const pdf = await getDocumentProxy(pdfBytes);
  if (!pdf || pdf.numPages === 0 || pdf.numPages > 4) {
    return null;
  }
  let bestPageNum = -1;
  let bestHeaders = [];
  let bestItems = [];
  let bestPageHeight = 600;
  for (let p = 1; p <= pdf.numPages; p++) {
    const page2 = await pdf.getPage(p);
    const vp = page2.getViewport({ scale: 1 });
    const tc = await page2.getTextContent();
    const rawItems = tc.items || [];
    const items = [];
    for (const raw of rawItems) {
      const str = (raw.str || "").replace(/\s+/g, " ").trim();
      if (!str || !Array.isArray(raw.transform) || raw.transform.length < 6) continue;
      const x = raw.transform[4];
      const y = raw.transform[5];
      const w = Number.isFinite(raw.width) ? Math.max(0, raw.width) : str.length * 4;
      const h = Number.isFinite(raw.height) && raw.height > 0 ? raw.height : Math.abs(raw.transform[3]) || 6;
      items.push({
        str,
        x,
        y,
        w,
        h,
        xCenter: x + w / 2,
        yCenter: y + h / 2
      });
    }
    const candidateHeaders = [];
    for (const it of items) {
      const cycle = matchCycleHeader(it.str);
      if (cycle !== null) {
        candidateHeaders.push({
          cycle,
          label: it.str,
          x: it.x,
          y: it.y,
          w: it.w,
          h: it.h,
          xCenter: it.xCenter
        });
      }
    }
    const bands = [];
    for (const h of candidateHeaders) {
      let placed = false;
      for (const band of bands) {
        if (Math.abs(band[0].y - h.y) <= 18) {
          band.push(h);
          placed = true;
          break;
        }
      }
      if (!placed) bands.push([h]);
    }
    for (const band of bands) {
      const distinct = /* @__PURE__ */ new Map();
      for (const h of band) {
        if (!distinct.has(h.cycle)) distinct.set(h.cycle, h);
      }
      const cols = Array.from(distinct.values()).sort((a, b) => a.xCenter - b.xCenter);
      if (cols.length >= 3 && cols.length > bestHeaders.length) {
        bestHeaders = cols;
        bestItems = items;
        bestPageNum = p;
        bestPageHeight = vp.height;
      }
    }
  }
  if (bestPageNum === -1 || bestHeaders.length < 3) {
    return null;
  }
  const page = await pdf.getPage(bestPageNum);
  const { rects: vectorRects, segments: vectorSegments } = await extractVectorGeometry(page);
  const headerY = bestHeaders.reduce((s, h) => s + h.y, 0) / bestHeaders.length;
  const columns = bestHeaders.map((h, idx) => {
    const prevX = idx > 0 ? (bestHeaders[idx - 1].xCenter + h.xCenter) / 2 : -Infinity;
    const nextX = idx + 1 < bestHeaders.length ? (h.xCenter + bestHeaders[idx + 1].xCenter) / 2 : Infinity;
    return {
      ...h,
      minX: prevX,
      maxX: nextX
    };
  });
  const titleItems = bestItems.filter((it) => it.y > headerY + 6).sort((a, b) => b.y - a.y || a.x - b.x);
  const fullTitle = titleItems.map((t) => t.str).join(" ").trim();
  let planYear = String((/* @__PURE__ */ new Date()).getFullYear());
  const yearMatch = (fullTitle + " " + (fileName || "")).match(/\b(20[1-3]\d)\b/);
  if (yearMatch) planYear = yearMatch[1];
  let careerName = "";
  const careerRegex = /(?:DE\s+LA\s+(?:E\.?P\.?|ESCUELA\s+PROFESIONAL|CARRERA|FACULTAD)\s+DE\s+|CARRERA\s+DE\s+|MALLA\s+CURRICULAR\s*(?:20\d\d)?\s*(?:DE\s+LA\s+E\.?P\.?\s*DE\s+|DE\s+)?)(.+)$/i;
  const cm = fullTitle.match(careerRegex);
  if (cm && cm[1]) {
    careerName = toSpanishTitleCase(cm[1].replace(/\b20\d\d\b/g, "").trim());
  } else if (fullTitle) {
    careerName = toSpanishTitleCase(
      fullTitle.replace(/MALLA\s+CURRICULAR|PLAN\s+DE\s+ESTUDIOS/gi, "").replace(/\b20\d\d\b/g, "").trim()
    );
  }
  if (!careerName || careerName.length < 3) {
    careerName = toSpanishTitleCase(
      (fileName || "Mi Carrera Universitaria").replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim()
    );
  }
  const headerCreditsByCycle = {};
  let lowestHeaderY = headerY;
  for (const it of bestItems) {
    if (it.y <= headerY + 2 && it.y >= headerY - 22) {
      const m = it.str.match(/(?:cr[eé]ditos?|cr\.?)\s*[:.]?\s*(\d{1,2})\b/i);
      if (m) {
        const col = columns.find((c) => it.xCenter >= c.minX && it.xCenter < c.maxX);
        if (col) {
          headerCreditsByCycle[col.cycle] = Number(m[1]);
          if (it.y < lowestHeaderY) lowestHeaderY = it.y;
        }
      }
    }
  }
  const legendBoundaryLimitY = bestPageHeight * 0.35;
  let legendMaxY = -Infinity;
  for (const it of bestItems) {
    if (it.y > legendBoundaryLimitY) continue;
    if (/^(?:NOTAS|LEYENDA|RESUMEN|TOTAL|CR\s*:|HT\s*:|HP\s*:|TH\s*:|ASIGNATURAS\s+(?:GENERALES|ESPEC[IÍ]FIC|DE\s+ESPECIALIDAD|ELECTIVAS|OBLIGATORIAS))/i.test(
      it.str
    )) {
      if (it.y > legendMaxY) legendMaxY = it.y;
    }
  }
  let legendTotalCredits = null;
  const totalLabel = bestItems.find(
    (it) => it.y <= legendBoundaryLimitY && /^TOTAL(?:\s+DE\s+CR[EÉ]DITOS)?$/i.test(it.str)
  );
  if (totalLabel) {
    const numNearTotal = bestItems.filter(
      (it) => Math.abs(it.y - totalLabel.y) <= 8 && it.x > totalLabel.x && /^\d{2,3}$/.test(it.str)
    ).sort((a, b) => a.x - b.x)[0];
    if (numNearTotal) {
      const val = Number(numNearTotal.str);
      if (val >= 100 && val <= 400) legendTotalCredits = val;
    }
  }
  const minCourseY = legendMaxY > -Infinity ? legendMaxY + 8 : 0;
  const maxCourseY = lowestHeaderY - 4;
  const diagramRects = [];
  for (const r of vectorRects) {
    const midY = (r.y1 + r.y2) / 2;
    if (midY < minCourseY || midY > maxCourseY) continue;
    const dup = diagramRects.some(
      (ex) => Math.abs(ex.x1 - r.x1) <= 3 && Math.abs(ex.y1 - r.y1) <= 3 && Math.abs(ex.x2 - r.x2) <= 3 && Math.abs(ex.y2 - r.y2) <= 3
    );
    if (!dup) diagramRects.push(r);
  }
  const bodyItems = bestItems.filter((it) => it.y >= minCourseY && it.y <= maxCourseY);
  const courses = [];
  for (const col of columns) {
    const colItems = bodyItems.filter((it) => it.xCenter >= col.minX && it.xCenter < col.maxX).sort((a, b) => b.y - a.y || a.x - b.x);
    if (colItems.length === 0) continue;
    const colRects = diagramRects.filter((r) => {
      const cx = (r.x1 + r.x2) / 2;
      return cx >= col.minX && cx < col.maxX;
    }).sort((a, b) => b.y2 - a.y2);
    const groups = [];
    if (colRects.length >= 2) {
      const assigned = /* @__PURE__ */ new Set();
      for (const rect of colRects) {
        const inside = colItems.filter(
          (it) => !assigned.has(it) && it.xCenter >= rect.x1 - 3 && it.xCenter <= rect.x2 + 3 && it.yCenter >= rect.y1 - 3 && it.yCenter <= rect.y2 + 3
        );
        if (inside.length > 0) {
          inside.forEach((it) => assigned.add(it));
          groups.push({
            items: inside.sort((a, b) => b.y - a.y || a.x - b.x),
            box: { x1: rect.x1, y1: rect.y1, x2: rect.x2, y2: rect.y2 }
          });
        }
      }
    } else {
      let current = [];
      let prevY = colItems[0].y;
      let prevH = Math.max(colItems[0].h, 4);
      for (const it of colItems) {
        const yGap = prevY - it.y;
        const gapThreshold = Math.max(14, prevH * 3.1);
        if (current.length > 0 && yGap > gapThreshold) {
          groups.push({ items: current });
          current = [];
        }
        current.push(it);
        prevY = it.y;
        prevH = Math.max(it.h, 4);
        if (isMetricsLine(it.str)) {
          groups.push({ items: current });
          current = [];
        }
      }
      if (current.length > 0) {
        groups.push({ items: current });
      }
    }
    let colCourseIdx = 0;
    for (const grp of groups) {
      const lineBuckets = [];
      for (const it of grp.items) {
        const bucket = lineBuckets.find((b) => Math.abs(b.y - it.y) <= 2.2);
        if (bucket) {
          bucket.parts.push(it);
        } else {
          lineBuckets.push({ y: it.y, parts: [it] });
        }
      }
      const lines = lineBuckets.sort((a, b) => b.y - a.y).map(
        (b) => b.parts.sort((a, c) => a.x - c.x).map((p) => p.str).join(" ").replace(/\s+/g, " ").trim()
      ).filter(Boolean);
      if (lines.length === 0) continue;
      let credits = null;
      const nonMetricLines = [];
      for (const line of lines) {
        if (isMetricsLine(line)) {
          const cr = extractCreditsFromText(line);
          if (cr !== null) credits = cr;
        } else {
          const inlineCr = extractCreditsFromText(line);
          if (inlineCr !== null && credits === null) {
            credits = inlineCr;
            const stripped = line.replace(/\b\d+(?:\.\d+)?\s*(?:CR|CR[EÉ]D(?:ITOS?)?)\b.*$/i, "").trim();
            if (stripped) nonMetricLines.push(stripped);
          } else {
            nonMetricLines.push(line);
          }
        }
      }
      const { code: detectedCode, remainingLines } = extractCodeFromLines(nonMetricLines);
      const rawName = remainingLines.join(" ").replace(/\s+/g, " ").trim();
      if (!rawName || rawName.length < 3) continue;
      if (/^(?:cr[eé]ditos?|total|notas|leyenda)$/i.test(rawName)) continue;
      colCourseIdx += 1;
      const cleanName = toSpanishTitleCase(rawName);
      const isElective = /\belectiv[oa]s?\b/i.test(cleanName);
      const fallbackBox = grp.box ?? {
        x1: Math.min(...grp.items.map((i) => i.x)) - 4,
        y1: Math.min(...grp.items.map((i) => i.y)) - 4,
        x2: Math.max(...grp.items.map((i) => i.x + i.w)) + 4,
        y2: Math.max(...grp.items.map((i) => i.y + i.h)) + 4
      };
      courses.push({
        code: detectedCode || `C${col.cycle}-${colCourseIdx}`,
        name: cleanName.slice(0, 120),
        cycle: col.cycle,
        credits: credits ?? 3,
        prerequisites: [],
        type: isElective ? "electivo" : "obligatorio",
        _box: fallbackBox
      });
    }
  }
  const distinctCycles = new Set(courses.map((c) => c.cycle)).size;
  if (courses.length < 10 || distinctCycles < 3) {
    return null;
  }
  const vectorEdgesFound = traceVectorPrerequisites(courses, vectorSegments);
  const sumCredits = courses.reduce((s, c) => s + c.credits, 0);
  const headerCreditsSum = Object.values(headerCreditsByCycle).reduce((s, v) => s + v, 0);
  const maxCycle = courses.reduce((m, c) => Math.max(m, c.cycle), columns.length);
  const requiredCredits = legendTotalCredits || headerCreditsSum || sumCredits || 200;
  const transcriptLines = [
    `T\xCDTULO: ${fullTitle || careerName}`,
    `TOTAL CR\xC9DITOS: ${requiredCredits}`
  ];
  for (const col of columns) {
    const colCourses = courses.filter((c) => c.cycle === col.cycle);
    const hdrCr = headerCreditsByCycle[col.cycle];
    transcriptLines.push(
      `
=== CICLO ${col.cycle} (${col.label}${hdrCr ? ` | Cr\xE9ditos: ${hdrCr}` : ""}) ===`
    );
    for (const c of colCourses) {
      const prereqNote = c.prerequisites.length > 0 ? ` | Prerreq: ${c.prerequisites.join(", ")}` : "";
      transcriptLines.push(
        `- [${c.code}] ${c.name} (${c.credits} cr, ${c.type}${prereqNote})`
      );
    }
  }
  return {
    careerName: careerName.slice(0, 100),
    university: "",
    planYear,
    totalCycles: Math.max(maxCycle, columns.length),
    requiredCredits,
    courses: courses.map(({ _box: _unused, ...rest }) => rest),
    headerCreditsByCycle,
    vectorEdgesFound,
    structuredTranscript: transcriptLines.join("\n")
  };
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var ALLOWED_MIME_TYPES = /* @__PURE__ */ new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "text/plain"
]);
var MAX_BASE64_LENGTH = 15 * 1024 * 1024;
var MAX_TEXT_LENGTH = 2e5;
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
var syllabusResponseSchema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING, description: "Nombre oficial del curso" },
    code: { type: Type.STRING, description: "C\xF3digo del curso (ej. INE003, INO204, IND2613)" },
    credits: { type: Type.NUMBER, description: "N\xFAmero de cr\xE9ditos acad\xE9micos" },
    minPassingGrade: { type: Type.NUMBER, description: "Nota m\xEDnima aprobatoria (10.5 por defecto)" },
    professor: { type: Type.STRING, description: "Nombre del docente responsable o primero de la lista" },
    professorEmail: { type: Type.STRING, description: "Correo institucional del docente" },
    startDate: { type: Type.STRING, description: "Fecha de inicio YYYY-MM-DD si aparece" },
    formulaText: {
      type: Type.STRING,
      description: "F\xF3rmula exacta de evaluaci\xF3n incluyendo sub-f\xF3rmulas (ej. PF = (EP+EF+PP)/3 | PP* = 0.8*(\u03A3PC+\u03A3EC)/4 + 0.2*TEU)"
    },
    schedule: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          day: { type: Type.INTEGER, description: "1=Lunes..7=Domingo" },
          start: { type: Type.STRING, description: "HH:MM (24h)" },
          end: { type: Type.STRING, description: "HH:MM (24h)" },
          room: { type: Type.STRING },
          type: { type: Type.STRING }
        }
      }
    },
    evaluations: {
      type: Type.ARRAY,
      description: "Componentes reales cuya suma de weight sea EXACTAMENTE 100. Si hay sub-f\xF3rmula (ej. PP* = 0.8*(\u03A3PC+\u03A3EC)/4 + 0.2*TEU dentro de PF=(EP+EF+PP)/3), expande a EP=33.33, EF=33.33, PC+EC=26.67 (isGroup=true, dropLowest=true, subGrades=EC1,PC1,PC2,PC3,EC2), TEU=6.67.",
      items: {
        type: Type.OBJECT,
        properties: {
          code: { type: Type.STRING },
          name: { type: Type.STRING },
          weight: { type: Type.NUMBER },
          week: { type: Type.INTEGER },
          date: { type: Type.STRING },
          isGroup: { type: Type.BOOLEAN },
          dropLowest: { type: Type.BOOLEAN },
          replaceableBySusti: { type: Type.BOOLEAN },
          subGrades: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                week: { type: Type.INTEGER },
                weight: { type: Type.NUMBER }
              }
            }
          }
        }
      }
    },
    topics: {
      type: Type.ARRAY,
      description: "Todas las semanas del temario (1 a 16/18), con t\xEDtulo limpio y conciso (m\xE1x 100 caracteres)",
      items: {
        type: Type.OBJECT,
        properties: {
          week: { type: Type.INTEGER },
          weekLabel: { type: Type.STRING },
          title: { type: Type.STRING },
          videoUrl: { type: Type.STRING }
        }
      }
    },
    videos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          url: { type: Type.STRING }
        }
      }
    },
    bibliography: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    }
  }
};
var SYLLABUS_SYSTEM_PROMPT = `Eres un analizador ultra-preciso de s\xEDlabos universitarios del Per\xFA (UNMSM, UNI, PUCP, UPC, UTP, etc.) en escala 0\u201320.
Reglas obligatorias:
1. F\xD3RMULAS Y PESOS (EXACTITUD 100%):
   - Suma de weights en evaluations DEBE ser exactamente 100.
   - Ejemplo 1: "PF = (EP+EF+PP)/3" con "PP* = 0.8*(\u03A3PC+\u03A3EC)/4 + 0.2*TEU" y "Se elimina la menor nota de las 5 (PCs y ECs)" =>
     EP: 33.33 (sem 8, replaceableBySusti:true), EF: 33.33 (sem 16, replaceableBySusti:true), PC+EC: 26.67 (isGroup:true, dropLowest:true, subGrades con EC1, PC1, PC2, PC3, EC2 y sus semanas exactas), TEU: 6.67.
   - Ejemplo 2: "PF = (0, 30 x EP) + (0, 30 \xD7 EF) + (0, 30 \xD7 EC) + (0,10 \xD7 AEU)" con "EC: Promedio de P.C." y PC1(s5), PC2(s10), PC3(s13) =>
     EP: 30 (sem 8, replaceableBySusti:true), EF: 30 (sem 15, replaceableBySusti:true), EC: 30 (isGroup:true, dropLowest:false, subGrades: PC1 s5, PC2 s10, PC3 s13), AEU: 10 (sem 14).
   - Ejemplo 3: "NF = 0.20 PPC + 0.30 EP + 0.30 EF + 0.20 PLab" con PC1(s4), PC2(s12) =>
     PPC: 20 (isGroup:true, dropLowest:false, subGrades: PC1 s4, PC2 s12), EP: 30 (sem 8, replaceableBySusti:true), EF: 30 (sem 16, replaceableBySusti:true), PLab: 20.
2. TEMARIO: Extrae todas las semanas 1..16 (n\xFAmeros u ordinales Primera..Decimosexta), resumiendo el t\xEDtulo principal en <= 95 caracteres.
3. HORARIOS: Convierte "8:00 am - 11:00 am" -> "08:00"-"11:00" y "12:00 m - 3:00 pm" -> "12:00"-"15:00".
4. VIDEOS: Repara URLs de YouTube partidas por saltos de l\xEDnea.
Responde solo JSON v\xE1lido.`;
function compactTextForGemini(text) {
  const cleaned = text.replace(/IX\.\s*R[ÚU]BRICAS[\s\S]*?(?=X\.\s*BIBLIOGRAF|$)/i, "\n[R\xFAbricas omitidas]\n").replace(/COORDINACI[ÓO]N DE ESTUDIOS GENERALES\s*\n\s*"Año[^"]*"\s*/gi, "").replace(/ESCUELAS PROFESIONALES DE INGENIER[ÍI]A INDUSTRIAL\s*\n\s*"Año[^”"]*[”"]\s*/gi, "").replace(/\n{3,}/g, "\n\n");
  return cleaned.slice(0, 14e3);
}
function verifyAndMergeWithDeterministic(geminiData, deterministic) {
  if (!deterministic) {
    if (geminiData.formulaText) {
      const check = parseFormulaBlockToEvaluations(geminiData.formulaText);
      const gemSum = (geminiData.evaluations ?? []).reduce((a, e) => a + (Number(e.weight) || 0), 0);
      if (check.confident && (gemSum < 98 || gemSum > 102 || !geminiData.evaluations?.length)) {
        geminiData.evaluations = check.evaluations;
      }
    }
    return geminiData;
  }
  const detEvalSum = (deterministic.evaluations ?? []).reduce((a, e) => a + e.weight, 0);
  const detHasExactFormula = deterministic.evaluations && deterministic.evaluations.length >= 2 && Math.abs(detEvalSum - 100) <= 0.5 && Boolean(deterministic.formulaText && deterministic.formulaText.includes("="));
  const evaluations = detHasExactFormula ? deterministic.evaluations : geminiData.evaluations && geminiData.evaluations.length > 0 ? geminiData.evaluations : deterministic.evaluations;
  const formulaText = detHasExactFormula && deterministic.formulaText ? deterministic.formulaText : geminiData.formulaText || deterministic.formulaText;
  const gemTopics = geminiData.topics ?? [];
  const detTopics = deterministic.topics ?? [];
  const topics = gemTopics.length >= Math.max(4, Math.floor(detTopics.length * 0.75)) ? gemTopics : detTopics.length > 0 ? detTopics : gemTopics;
  const videoMap = /* @__PURE__ */ new Map();
  for (const v of [...geminiData.videos ?? [], ...deterministic.videos ?? []]) {
    if (v.url && !videoMap.has(v.url)) videoMap.set(v.url, v);
  }
  return {
    name: geminiData.name || deterministic.name,
    code: geminiData.code || deterministic.code,
    credits: geminiData.credits || deterministic.credits,
    minPassingGrade: deterministic.minPassingGrade || geminiData.minPassingGrade || 10.5,
    professor: geminiData.professor || deterministic.professor,
    professorEmail: geminiData.professorEmail || deterministic.professorEmail,
    startDate: deterministic.startDate || geminiData.startDate,
    formulaText,
    schedule: (geminiData.schedule?.length ?? 0) > 0 ? geminiData.schedule : deterministic.schedule,
    evaluations,
    topics,
    videos: Array.from(videoMap.values()),
    bibliography: (geminiData.bibliography?.length ?? 0) > 0 ? geminiData.bibliography : deterministic.bibliography,
    source: "gemini"
  };
}
function createApiApp() {
  const app = express();
  app.use(express.json({ limit: "16mb" }));
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(getGeminiClient()) });
  });
  app.post("/api/parse-syllabus", async (req, res) => {
    const t0 = Date.now();
    try {
      const { fileBase64, mimeType, rawText, fileName, fastMode } = req.body ?? {};
      if (fileBase64 !== void 0 && typeof fileBase64 !== "string") {
        return res.status(400).json({ error: "Formato de archivo inv\xE1lido." });
      }
      if (rawText !== void 0 && typeof rawText !== "string") {
        return res.status(400).json({ error: "Texto de s\xEDlabo inv\xE1lido." });
      }
      if (!fileBase64 && (!rawText || !rawText.trim())) {
        return res.status(400).json({ error: "Debes adjuntar un PDF/imagen o pegar el texto del s\xEDlabo." });
      }
      if (fileBase64 && fileBase64.length > MAX_BASE64_LENGTH) {
        return res.status(413).json({ error: "El archivo supera el l\xEDmite m\xE1ximo permitido (11 MB)." });
      }
      if (rawText && rawText.length > MAX_TEXT_LENGTH) {
        return res.status(413).json({ error: "El texto pegado es demasiado extenso." });
      }
      const normalizedMime = typeof mimeType === "string" ? mimeType.toLowerCase() : "text/plain";
      if (fileBase64 && !ALLOWED_MIME_TYPES.has(normalizedMime)) {
        return res.status(400).json({ error: "Tipo de archivo no soportado. Usa PDF, PNG, JPG o WEBP." });
      }
      let extractedPdfText = "";
      if (fileBase64 && normalizedMime === "application/pdf") {
        try {
          const cleanedB64 = fileBase64.replace(/^data:[^;]+;base64,/, "");
          const buf = new Uint8Array(Buffer.from(cleanedB64, "base64"));
          const pdfResult = await extractText(buf, { mergePages: true });
          extractedPdfText = normalizeSyllabusText(pdfResult.text || "");
        } catch (pdfErr) {
          console.warn("[parse-syllabus] PDF text extraction skipped, falling back to multimodal:", pdfErr);
        }
      }
      const combinedText = [extractedPdfText, rawText?.trim() || ""].filter(Boolean).join("\n\n");
      const deterministic = combinedText.length >= 120 ? parseSyllabusLocally(combinedText, fileName) : null;
      if (fastMode && deterministic) {
        return res.json({
          data: { ...deterministic, source: "local" },
          source: "local",
          durationMs: Date.now() - t0
        });
      }
      const ai = getGeminiClient();
      if (!ai) {
        if (deterministic) {
          return res.json({
            data: { ...deterministic, source: "local" },
            source: "local",
            durationMs: Date.now() - t0
          });
        }
        return res.status(503).json({
          error: "GEMINI_API_KEY no configurada en el servidor. Puedes usar la lectura r\xE1pida local o pegar el texto.",
          code: "NO_API_KEY"
        });
      }
      const parts = [];
      const hasExtractedPdfText = extractedPdfText.length >= 300;
      if (fileBase64 && !hasExtractedPdfText) {
        const cleanedBase64 = fileBase64.replace(/^data:[^;]+;base64,/, "");
        parts.push({
          inlineData: {
            mimeType: normalizedMime === "image/jpg" ? "image/jpeg" : normalizedMime,
            data: cleanedBase64
          }
        });
      }
      const promptLines = [
        `Extrae en JSON este s\xEDlabo universitario peruano${fileName ? ` (${String(fileName).slice(0, 120)})` : ""}.`
      ];
      if (combinedText) {
        promptLines.push("\n--- TEXTO DEL S\xCDLABO ---\n" + compactTextForGemini(combinedText));
      }
      parts.push({ text: promptLines.join("\n") });
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: { parts },
        config: {
          systemInstruction: SYLLABUS_SYSTEM_PROMPT,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: syllabusResponseSchema
        }
      });
      const text = (response.text ?? "").trim();
      if (!text) {
        if (deterministic) {
          return res.json({ data: deterministic, source: "local", durationMs: Date.now() - t0 });
        }
        return res.status(502).json({ error: "Gemini devolvi\xF3 una respuesta vac\xEDa." });
      }
      const geminiParsed = JSON.parse(text);
      const verified = verifyAndMergeWithDeterministic(geminiParsed, deterministic);
      return res.json({
        data: verified,
        source: "gemini",
        durationMs: Date.now() - t0
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error desconocido al analizar el s\xEDlabo.";
      console.error("[parse-syllabus]", message);
      return res.status(500).json({
        error: `No se pudo procesar con Gemini: ${message}`,
        code: "GEMINI_ERROR"
      });
    }
  });
  const financialAdviceSchema = {
    type: Type.OBJECT,
    properties: {
      headline: {
        type: Type.STRING,
        description: "Titular breve y claro de m\xE1ximo 90 caracteres sobre el estado financiero actual."
      },
      diagnosis: {
        type: Type.STRING,
        description: "Diagn\xF3stico claro y emp\xE1tico en 2 a 3 oraciones usando los montos reales del mes."
      },
      quickAnswer: {
        type: Type.STRING,
        description: "Respuesta directa y pr\xE1ctica a la pregunta espec\xEDfica del estudiante si hizo una; si no, un resumen ejecutivo del mes."
      },
      actionSteps: {
        type: Type.ARRAY,
        description: "Exactamente 3 acciones concretas y realizables esta semana con montos reales.",
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            detail: { type: Type.STRING },
            impact: { type: Type.STRING, description: "Impacto estimado breve, ej. 'Ahorras ~S/ 45/mes'" }
          },
          required: ["title", "detail", "impact"]
        }
      },
      goalStrategy: {
        type: Type.STRING,
        description: "Estrategia concreta de 1-2 oraciones para avanzar sus metas de ahorro este mes."
      }
    },
    required: ["headline", "diagnosis", "quickAnswer", "actionSteps", "goalStrategy"]
  };
  function buildLocalFinancialAdvice(payload) {
    const cur = payload.currency || "S/";
    const totalBudget = Number(payload.totalBudget) || 0;
    const available = Number(payload.available) || 0;
    const projected = Number(payload.projectedEndBalance) || 0;
    const safeDaily = Math.max(0, Number(payload.safeDailyBudget) || 0);
    const savingsReserved = Number(payload.savingsReserved) || 0;
    const categories = Array.isArray(payload.categoryBreakdown) ? payload.categoryBreakdown : [];
    const topCat = [...categories].sort((a, b) => b.amount - a.amount)[0];
    const owedToMe = Number(payload.debts?.owedToMe) || 0;
    const iOwe = Number(payload.debts?.iOwe) || 0;
    const goals = Array.isArray(payload.goals) ? payload.goals : [];
    const primaryGoal = goals.find((g) => g.savedAmount < g.targetAmount);
    const fmt = (n) => `${cur} ${Math.abs(n).toFixed(2)}`;
    const headline = available < 0 ? `Est\xE1s en d\xE9ficit por ${fmt(available)} este mes` : projected < 0 ? `Tu ritmo actual proyecta un ajuste de ${fmt(projected)}` : `Vas por buen camino con ${fmt(available)} disponibles`;
    const diagnosis = `De tu presupuesto total de ${fmt(totalBudget)}, ya apartaste ${fmt(savingsReserved)} para ahorro y te quedan ${fmt(Math.max(0, available))} para los pr\xF3ximos ${Math.max(1, Number(payload.daysRemaining) || 1)} d\xEDas (tope sugerido: ${fmt(safeDaily)}/d\xEDa). ${topCat && topCat.amount > 0 ? `Tu categor\xEDa m\xE1s alta es ${topCat.category} (${fmt(topCat.amount)}).` : "Todav\xEDa tienes margen limpio para planificar tus gastos variables."}`;
    const actionSteps = [];
    if (topCat && topCat.amount > 0) {
      const cut15 = Math.round(topCat.amount * 0.15 * 100) / 100;
      actionSteps.push({
        title: `Recorta 15% en ${topCat.category}`,
        detail: `Define un tope semanal estricto en ${topCat.category} y prioriza opciones m\xE1s econ\xF3micas en campus o casa.`,
        impact: `Libera ~${fmt(cut15)}/mes`
      });
    } else {
      actionSteps.push({
        title: "Respeta tu tope diario",
        detail: `Mant\xE9n tus gastos variables diarios por debajo de ${fmt(safeDaily)} para cerrar el mes sin sobresaltos.`,
        impact: "Cierre sin d\xE9ficit"
      });
    }
    if (owedToMe > 0) {
      actionSteps.push({
        title: "Cobra tus Yape/Plin pendientes",
        detail: `Tienes ${fmt(owedToMe)} por cobrar${iOwe > 0 ? ` (y debes ${fmt(iOwe)})` : ""}. Enviar un recordatorio amable recupera liquidez inmediata.`,
        impact: `+${fmt(owedToMe)} al bolsillo`
      });
    } else {
      actionSteps.push({
        title: "Separa tu ahorro apenas ingreses dinero",
        detail: `Aplica la regla de pagarte primero: traslada tu ahorro mensual (${fmt(savingsReserved)}) a tus metas antes de gastar en ocio.`,
        impact: `${fmt(savingsReserved)} protegidos`
      });
    }
    actionSteps.push({
      title: "Revisa suscripciones y gastos hormiga",
      detail: "Los caf\xE9s, snacks y comisiones peque\xF1as suelen absorber 10-15% del presupuesto estudiantil sin notarse.",
      impact: `Ahorro potencial ~${fmt(Math.max(30, totalBudget * 0.08))}/mes`
    });
    const goalStrategy = primaryGoal ? `Prioriza "${primaryGoal.name}": te faltan ${fmt(Math.max(0, primaryGoal.targetAmount - primaryGoal.savedAmount))}. Si le destinas ${fmt(Math.max(50, primaryGoal.monthlyContribution || savingsReserved || 100))}/mes, podr\xE1s acercarte con constancia sin descuidar tus gastos fijos.` : "Crea al menos una meta de fondo de emergencia (equivalente a 1 mes de gastos b\xE1sicos) para protegerte ante imprevistos universitarios.";
    const q = (payload.question || "").trim();
    const quickAnswer = q ? available <= 0 ? `Con saldo actual en ${fmt(available)}, conviene frenar gastos no esenciales esta semana y priorizar solo alimentaci\xF3n y transporte hasta equilibrar el mes.` : `Considerando tu saldo disponible de ${fmt(available)} y tu tope diario seguro de ${fmt(safeDaily)}, puedes asignar hasta ${fmt(Math.min(available * 0.25, safeDaily * 2))} en un gusto puntual sin comprometer tu cierre de mes ni tu ahorro.` : diagnosis;
    return {
      headline,
      diagnosis,
      quickAnswer,
      actionSteps,
      goalStrategy,
      source: "local"
    };
  }
  app.post("/api/financial-advice", async (req, res) => {
    try {
      const payload = req.body ?? {};
      const cleanCurrency = typeof payload.currency === "string" ? payload.currency.slice(0, 4) : "S/";
      const cleanQuestion = typeof payload.question === "string" ? payload.question.trim().slice(0, 400) : "";
      const sanitized = {
        currency: cleanCurrency,
        month: typeof payload.month === "string" ? payload.month.slice(0, 10) : "",
        totalBudget: Number(payload.totalBudget) || 0,
        savingsReserved: Number(payload.savingsReserved) || 0,
        fixedTotal: Number(payload.fixedTotal) || 0,
        dailyTotal: Number(payload.dailyTotal) || 0,
        totalSpent: Number(payload.totalSpent) || 0,
        available: Number(payload.available) || 0,
        safeDailyBudget: Number(payload.safeDailyBudget) || 0,
        projectedEndBalance: Number(payload.projectedEndBalance) || 0,
        daysElapsed: Number(payload.daysElapsed) || 1,
        daysRemaining: Number(payload.daysRemaining) || 1,
        healthScore: Number(payload.healthScore) || 50,
        categoryBreakdown: Array.isArray(payload.categoryBreakdown) ? payload.categoryBreakdown.slice(0, 10).map((c) => ({
          category: String(c.category || "").slice(0, 30),
          amount: Number(c.amount) || 0,
          cap: c.cap == null ? null : Number(c.cap) || 0
        })) : [],
        debts: {
          owedToMe: Number(payload.debts?.owedToMe) || 0,
          iOwe: Number(payload.debts?.iOwe) || 0
        },
        goals: Array.isArray(payload.goals) ? payload.goals.slice(0, 12).map((g) => ({
          name: String(g.name || "").slice(0, 80),
          savedAmount: Number(g.savedAmount) || 0,
          targetAmount: Number(g.targetAmount) || 0,
          monthlyContribution: Number(g.monthlyContribution) || 0,
          deadline: g.deadline ? String(g.deadline).slice(0, 15) : void 0
        })) : [],
        question: cleanQuestion
      };
      const ai = getGeminiClient();
      if (!ai) {
        return res.json({ data: buildLocalFinancialAdvice(sanitized) });
      }
      const systemPrompt = [
        "Eres el asesor financiero personal de un estudiante universitario en Per\xFA.",
        "Usa siempre la moneda indicada (normalmente S/) y cifras exactas del resumen enviado.",
        "S\xE9 directo, pr\xE1ctico, realista y amigable (sin sermones largos ni jerga bancaria innecesaria).",
        "No inventes gastos ni ingresos que no est\xE9n en el resumen.",
        "Responde estrictamente en JSON seg\xFAn el esquema solicitado."
      ].join(" ");
      const userPrompt = [
        "Resumen financiero del mes del estudiante:",
        JSON.stringify(sanitized),
        cleanQuestion ? `Pregunta espec\xEDfica del estudiante: "${cleanQuestion}"` : "Haz un diagn\xF3stico completo del mes, detecta oportunidades de ahorro y da un plan para acelerar sus metas."
      ].join("\n\n");
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: financialAdviceSchema
        }
      });
      const raw = (response.text ?? "").trim();
      if (!raw) {
        return res.json({ data: buildLocalFinancialAdvice(sanitized) });
      }
      const parsed = JSON.parse(raw);
      return res.json({
        data: {
          headline: String(parsed.headline || ""),
          diagnosis: String(parsed.diagnosis || ""),
          quickAnswer: String(parsed.quickAnswer || ""),
          actionSteps: Array.isArray(parsed.actionSteps) ? parsed.actionSteps.slice(0, 4) : [],
          goalStrategy: String(parsed.goalStrategy || ""),
          source: "gemini"
        }
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error al consultar asesor financiero.";
      console.warn("[financial-advice] fallback to local:", message);
      return res.json({ data: buildLocalFinancialAdvice(req.body ?? {}) });
    }
  });
  const curriculumResponseSchema = {
    type: Type.OBJECT,
    properties: {
      careerName: {
        type: Type.STRING,
        description: "Nombre de la carrera universitaria detectada."
      },
      university: {
        type: Type.STRING,
        description: "Nombre de la universidad si aparece en el documento."
      },
      planYear: {
        type: Type.STRING,
        description: "A\xF1o o c\xF3digo del plan de estudios (ej. '2023', '2024')."
      },
      totalCycles: {
        type: Type.INTEGER,
        description: "N\xFAmero total de ciclos o semestres (ej. 10)."
      },
      requiredCredits: {
        type: Type.INTEGER,
        description: "Total de cr\xE9ditos requeridos para egresar si aparece; si no, suma total de cr\xE9ditos."
      },
      courses: {
        type: Type.ARRAY,
        description: "Lista completa de cursos de todos los ciclos detectados en la malla o plan de estudios.",
        items: {
          type: Type.OBJECT,
          properties: {
            code: {
              type: Type.STRING,
              description: "C\xF3digo del curso (ej. '201W0101', 'MA101'). Si no tiene, genera uno corto como 'C1-01'."
            },
            name: {
              type: Type.STRING,
              description: "Nombre limpio del curso."
            },
            cycle: {
              type: Type.INTEGER,
              description: "N\xFAmero de ciclo o semestre (1 a 12)."
            },
            credits: {
              type: Type.NUMBER,
              description: "N\xFAmero de cr\xE9ditos del curso (por defecto 3 o 4 si no se especifica)."
            },
            prerequisites: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "C\xF3digos o nombres exactos de los cursos prerrequisito (o requisitos de cr\xE9ditos como '120 cr\xE9ditos'). Vac\xEDo si no tiene."
            },
            type: {
              type: Type.STRING,
              description: "'obligatorio' o 'electivo'"
            }
          },
          required: ["code", "name", "cycle", "credits", "prerequisites"]
        }
      }
    },
    required: ["careerName", "university", "planYear", "totalCycles", "requiredCredits", "courses"]
  };
  function parseRomanOrNumCycle(raw) {
    const clean = raw.trim().toUpperCase();
    const romanMap = {
      I: 1,
      II: 2,
      III: 3,
      IV: 4,
      V: 5,
      VI: 6,
      VII: 7,
      VIII: 8,
      IX: 9,
      X: 10,
      XI: 11,
      XII: 12,
      PRIMERO: 1,
      PRIMER: 1,
      SEGUNDO: 2,
      TERCERO: 3,
      TERCER: 3,
      CUARTO: 4,
      QUINTO: 5,
      SEXTO: 6,
      SEPTIMO: 7,
      S\u00C9PTIMO: 7,
      OCTAVO: 8,
      NOVENO: 9,
      DECIMO: 10,
      D\u00C9CIMO: 10
    };
    if (romanMap[clean]) return romanMap[clean];
    const num = Number(clean);
    if (Number.isInteger(num) && num >= 1 && num <= 12) return num;
    return null;
  }
  function parseCurriculumLocally(text, fileName) {
    const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length >= 3);
    let currentCycle = 1;
    let maxCycle = 1;
    const courses = [];
    const seenKeys = /* @__PURE__ */ new Set();
    for (const line of lines) {
      const cycleHeading = line.match(
        /(?:CICLO|SEMESTRE|NIVEL)\s*[:.-]?\s*(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I|1[0-2]|[1-9])\b/i
      );
      if (cycleHeading && line.length <= 45) {
        const parsed = parseRomanOrNumCycle(cycleHeading[1]);
        if (parsed) {
          currentCycle = parsed;
          if (parsed > maxCycle) maxCycle = parsed;
          continue;
        }
      }
      const ordinalHeading = line.match(
        /^(PRIMER|PRIMERO|SEGUNDO|TERCER|TERCERO|CUARTO|QUINTO|SEXTO|S[EÉ]PTIMO|OCTAVO|NOVENO|D[EÉ]CIMO)\s+(?:CICLO|SEMESTRE)/i
      );
      if (ordinalHeading) {
        const parsed = parseRomanOrNumCycle(ordinalHeading[1]);
        if (parsed) {
          currentCycle = parsed;
          if (parsed > maxCycle) maxCycle = parsed;
          continue;
        }
      }
      if (/^(c[oó]digo|asignatura|curso|cr[eé]ditos|horas|total|subtotal)/i.test(line)) {
        continue;
      }
      const rowMatch = line.match(
        /^([A-Z0-9]{3,12}(?:-[A-Z0-9]{1,5})?)\s+([A-ZÁÉÍÓÚÑa-záéíóúñ0-9,./()\- ]{4,90}?)\s+(\d(?:\.5)?)\b(.*)$/
      );
      if (rowMatch) {
        const code = rowMatch[1].trim();
        const name = rowMatch[2].trim().replace(/[-–:]+$/, "").trim();
        const credits = Math.max(1, Math.min(12, Number(rowMatch[3]) || 3));
        const tail = (rowMatch[4] || "").trim();
        const prereqs = [];
        const codeMatches = tail.match(/\b[A-Z]{2,5}[0-9]{2,6}[A-Z0-9]*\b/g);
        if (codeMatches) {
          for (const pc of codeMatches) {
            if (pc !== code && !prereqs.includes(pc)) prereqs.push(pc);
          }
        }
        const dedupKey = `${currentCycle}:${code}:${name.toLowerCase()}`;
        if (!seenKeys.has(dedupKey) && name.length >= 4 && !/^\d+$/.test(name)) {
          seenKeys.add(dedupKey);
          courses.push({
            code,
            name,
            cycle: currentCycle,
            credits,
            prerequisites: prereqs,
            type: /electiv/i.test(line) ? "electivo" : "obligatorio"
          });
        }
      }
    }
    if (courses.length < 3) return null;
    const totalCredits = courses.reduce((s, c) => s + c.credits, 0);
    const baseTitle = (fileName || "Plan de Estudios").replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
    return {
      careerName: baseTitle.slice(0, 80) || "Mi Carrera Universitaria",
      university: "Importado desde PDF",
      planYear: String((/* @__PURE__ */ new Date()).getFullYear()),
      totalCycles: Math.max(maxCycle, 10),
      requiredCredits: Math.max(totalCredits, 180),
      courses
    };
  }
  function compactCurriculumPages(pages) {
    if (pages.length === 0) return "";
    const cleanedPages = pages.map(
      (p) => p.replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim()
    );
    const scored = cleanedPages.map((text, idx) => {
      if (!text) return { idx, text, score: -100 };
      const cycleHits = (text.match(/\b(?:ciclo|semestre|nivel|periodo)\b/gi) || []).length;
      const metaHits = (text.match(/\b(?:cr[eé]d|cr\.|requisitos?|prerrequisitos?|obligatorio|electivo|asignatura|c[oó]digo)\b/gi) || []).length;
      const codeHits = Math.min(
        25,
        (text.match(/\b(?:[A-Z]{2,5}[- ]?\d{2,6}[A-Z0-9]*|\d{3,4}[A-Z]\d{3,5})\b/g) || []).length
      );
      const fillerHits = (text.match(/\b(?:sumilla|perfil del egresado|misi[oó]n|visi[oó]n|bibliograf[ií]a|resoluci[oó]n|reglamento|justificaci[oó]n)\b/gi) || []).length;
      const score = cycleHits * 5 + metaHits * 2 + codeHits - fillerHits * 6;
      return { idx, text, score };
    });
    const headerSnippet = cleanedPages[0] ? cleanedPages[0].slice(0, 650) : "";
    const bestPages = scored.filter((p) => p.text.length > 40).sort((a, b) => b.score - a.score).slice(0, 12).sort((a, b) => a.idx - b.idx);
    const chunks = [];
    if (headerSnippet && (!bestPages.length || bestPages[0].idx !== 0)) {
      chunks.push(`--- PORTADA ---
${headerSnippet}`);
    }
    let totalLen = chunks.join("\n").length;
    const MAX_COMPACT_CHARS = 15e3;
    for (const p of bestPages) {
      if (totalLen >= MAX_COMPACT_CHARS) break;
      const remaining = MAX_COMPACT_CHARS - totalLen;
      const slice = p.text.slice(0, remaining);
      chunks.push(`--- P\xC1G ${p.idx + 1} ---
${slice}`);
      totalLen += slice.length + 20;
    }
    return chunks.join("\n\n");
  }
  function normalizeCourseKey(text) {
    return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function mergeSpatialDiagramWithGemini(spatial, geminiParsed) {
    const rawGemCourses = Array.isArray(geminiParsed.courses) ? geminiParsed.courses : [];
    const gemByCode = /* @__PURE__ */ new Map();
    const gemByName = /* @__PURE__ */ new Map();
    for (const gc of rawGemCourses) {
      if (!gc) continue;
      const gCode = typeof gc.code === "string" ? normalizeCourseKey(gc.code) : "";
      const gName = typeof gc.name === "string" ? normalizeCourseKey(gc.name) : "";
      if (gCode && !gemByCode.has(gCode)) gemByCode.set(gCode, gc);
      if (gName && !gemByName.has(gName)) gemByName.set(gName, gc);
    }
    const spatialByCode = /* @__PURE__ */ new Map();
    const spatialByName = /* @__PURE__ */ new Map();
    for (const sc of spatial.courses) {
      spatialByCode.set(normalizeCourseKey(sc.code), sc);
      spatialByName.set(normalizeCourseKey(sc.name), sc);
    }
    const resolvePrereqToEarlierCode = (rawPrereq, targetCycle) => {
      const clean = rawPrereq.trim();
      if (!clean || /^(ninguno|none|n\/a|-|—)$/i.test(clean)) return null;
      if (/\d+\s*cr[ée]d/i.test(clean)) return clean;
      const key = normalizeCourseKey(clean);
      const exact = spatialByCode.get(key) ?? spatialByName.get(key);
      if (exact && exact.cycle < targetCycle) return exact.code;
      if (key.length >= 5) {
        const matches = spatial.courses.filter(
          (sc) => sc.cycle < targetCycle && (normalizeCourseKey(sc.name) === key || normalizeCourseKey(sc.name).includes(key) || key.includes(normalizeCourseKey(sc.name)))
        );
        if (matches.length === 1) return matches[0].code;
      }
      return null;
    };
    const mergedCourses = spatial.courses.map((sc) => {
      const codeKey = normalizeCourseKey(sc.code);
      const nameKey = normalizeCourseKey(sc.name);
      const gemMatch = gemByCode.get(codeKey) ?? gemByName.get(nameKey);
      const resolvedPrereqs = [];
      if (gemMatch && Array.isArray(gemMatch.prerequisites)) {
        for (const p of gemMatch.prerequisites) {
          if (typeof p !== "string") continue;
          const resolved = resolvePrereqToEarlierCode(p, sc.cycle);
          if (resolved && resolved !== sc.code && !resolvedPrereqs.includes(resolved)) {
            resolvedPrereqs.push(resolved);
          }
        }
      }
      const gemType = gemMatch?.type === "electivo" || sc.type === "electivo" ? "electivo" : "obligatorio";
      const finalPrereqs = resolvedPrereqs.length > 0 ? resolvedPrereqs : sc.prerequisites;
      return {
        code: sc.code,
        name: sc.name,
        cycle: sc.cycle,
        credits: sc.credits,
        prerequisites: finalPrereqs.slice(0, 6),
        type: gemType
      };
    });
    const gemCareer = typeof geminiParsed.careerName === "string" && geminiParsed.careerName.trim().length >= 3 ? geminiParsed.careerName.trim() : spatial.careerName;
    const gemUni = typeof geminiParsed.university === "string" && geminiParsed.university.trim().length >= 2 ? geminiParsed.university.trim() : spatial.university;
    const gemYear = typeof geminiParsed.planYear === "string" && /\d{4}/.test(geminiParsed.planYear) ? geminiParsed.planYear.trim() : spatial.planYear;
    return {
      careerName: gemCareer.slice(0, 100),
      university: gemUni.slice(0, 100),
      planYear: gemYear.slice(0, 20),
      totalCycles: spatial.totalCycles,
      requiredCredits: spatial.requiredCredits,
      courses: mergedCourses
    };
  }
  app.post("/api/parse-curriculum", async (req, res) => {
    const t0 = Date.now();
    try {
      const { fileBase64, mimeType, fileName, forceAI } = req.body ?? {};
      if (typeof fileBase64 !== "string" || !fileBase64.trim()) {
        return res.status(400).json({ error: "Debes subir el PDF de tu plan de estudios." });
      }
      if (fileBase64.length > MAX_BASE64_LENGTH) {
        return res.status(413).json({ error: "El PDF supera el l\xEDmite m\xE1ximo permitido (11 MB)." });
      }
      const normalizedMime = typeof mimeType === "string" ? mimeType.toLowerCase() : "application/pdf";
      if (normalizedMime !== "application/pdf" && !fileName?.toLowerCase?.().endsWith(".pdf")) {
        return res.status(400).json({ error: "Solo se admiten archivos en formato PDF." });
      }
      const cleanedB64 = fileBase64.replace(/^data:[^;]+;base64,/, "");
      const pdfBytes = new Uint8Array(Buffer.from(cleanedB64, "base64"));
      let spatialDiagram = null;
      try {
        spatialDiagram = await extractSpatialCurriculumFromPdf(pdfBytes, fileName);
      } catch (spatialErr) {
        console.warn("[parse-curriculum] Spatial 2D extraction skipped:", spatialErr);
      }
      if (!forceAI && spatialDiagram && spatialDiagram.vectorEdgesFound >= 5) {
        return res.json({
          data: {
            careerName: spatialDiagram.careerName,
            university: spatialDiagram.university,
            planYear: spatialDiagram.planYear,
            totalCycles: spatialDiagram.totalCycles,
            requiredCredits: spatialDiagram.requiredCredits,
            courses: spatialDiagram.courses
          },
          source: "local",
          durationMs: Date.now() - t0
        });
      }
      let extractedPages = [];
      let fullPdfText = "";
      if (!spatialDiagram) {
        try {
          const pdfResult = await extractText(pdfBytes, { mergePages: false });
          extractedPages = Array.isArray(pdfResult.text) ? pdfResult.text.map((p) => String(p || "")) : [];
          fullPdfText = extractedPages.join("\n\n").trim();
        } catch (pdfErr) {
          console.warn("[parse-curriculum] PDF text extraction skipped, using multimodal:", pdfErr);
        }
      }
      const localFallback = !spatialDiagram && fullPdfText.length >= 120 ? parseCurriculumLocally(fullPdfText, fileName) : null;
      const distinctLocalCycles = localFallback ? new Set(localFallback.courses.map((c) => c.cycle)).size : 0;
      if (!forceAI && !spatialDiagram && localFallback && localFallback.courses.length >= 14 && distinctLocalCycles >= 4) {
        return res.json({
          data: localFallback,
          source: "local",
          durationMs: Date.now() - t0
        });
      }
      const ai = getGeminiClient();
      if (!ai) {
        if (spatialDiagram) {
          return res.json({
            data: {
              careerName: spatialDiagram.careerName,
              university: spatialDiagram.university,
              planYear: spatialDiagram.planYear,
              totalCycles: spatialDiagram.totalCycles,
              requiredCredits: spatialDiagram.requiredCredits,
              courses: spatialDiagram.courses
            },
            source: "local",
            durationMs: Date.now() - t0
          });
        }
        if (localFallback) {
          return res.json({ data: localFallback, source: "local", durationMs: Date.now() - t0 });
        }
        return res.status(503).json({
          error: "No se pudo leer este PDF sin IA. Aseg\xFArate de que el PDF tenga texto seleccionable.",
          code: "NO_API_KEY"
        });
      }
      const hasSelectableText = fullPdfText.length >= 220;
      const shouldAttachPdfBinary = Boolean(spatialDiagram) || !hasSelectableText || extractedPages.length > 0 && extractedPages.length <= 3;
      const parts = [];
      if (shouldAttachPdfBinary) {
        parts.push({
          inlineData: {
            mimeType: "application/pdf",
            data: cleanedB64
          }
        });
      }
      const promptLines = [];
      if (spatialDiagram) {
        promptLines.push(
          `Analiza visualmente el diagrama de la malla curricular adjunta${fileName ? ` (${String(fileName).slice(0, 100)})` : ""}.`,
          "YA EXTRAJIMOS con coordenadas 2D exactas todos los cursos, sus c\xF3digos, su ciclo/semestre y sus cr\xE9ditos (lista verificada abajo).",
          "REGLAS OBLIGATORIAS:",
          "1. Conserva TODOS los cursos de la lista verificada con su MISMO code, MISMO cycle y MISMOS credits. NO cambies ning\xFAn curso de ciclo ni omitas ninguno.",
          "2. Observa las L\xCDNEAS / FLECHAS conectoras en el diagrama del PDF para identificar los prerrequisitos de cada curso. En 'prerequisites', escribe los c\xF3digos exactos (ej. 'I-06', 'II-05') de los cursos previos conectados que desembocan en cada caja.",
          "3. Confirma 'type' ('obligatorio' o 'electivo') seg\xFAn la leyenda de colores y nombres, adem\xE1s de 'careerName', 'university' y 'planYear'.",
          "\n--- LISTA VERIFICADA POR COLUMNAS (NO CAMBIAR CICLOS NI CR\xC9DITOS) ---\n" + spatialDiagram.structuredTranscript
        );
      } else {
        const compactText = hasSelectableText ? compactCurriculumPages(extractedPages) : "";
        promptLines.push(
          `Extrae en JSON la malla curricular completa del PDF${fileName ? ` (${String(fileName).slice(0, 100)})` : ""}.`,
          "Devuelve todos los cursos con: code, name, cycle (1-12), credits, prerequisites (c\xF3digos o nombres), type ('obligatorio'|'electivo').",
          "Respeta estrictamente la columna/ciclo al que pertenece cada curso y verifica que la suma de cr\xE9ditos por ciclo coincida con los encabezados."
        );
        if (compactText) {
          promptLines.push("\n" + compactText);
        }
      }
      parts.push({ text: promptLines.join("\n") });
      const systemInstruction = spatialDiagram ? "Analista visual experto en mallas curriculares universitarias del Per\xFA. Trazas l\xEDneas/flechas de prerrequisitos con alta precisi\xF3n respetando exactamente los ciclos y cr\xE9ditos verificados por columna. Responde solo JSON v\xE1lido." : "Extractor ultra-preciso de planes de estudio universitarios peruanos. Devuelve solo JSON v\xE1lido y completo respetando exactamente los ciclos, cr\xE9ditos y prerrequisitos de cada curso.";
      const tryModel = async (model, level) => {
        return ai.models.generateContent({
          model,
          contents: { parts },
          config: {
            systemInstruction,
            ...level ? { thinkingConfig: { thinkingLevel: level } } : {},
            responseMimeType: "application/json",
            responseSchema: curriculumResponseSchema
          }
        });
      };
      let response;
      try {
        response = await tryModel("gemini-4-hydrogen", ThinkingLevel.LOW);
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        console.warn("[parse-curriculum] primary model busy, falling back to gemini-3.5-flash-lite:", msg);
        try {
          await new Promise((r) => setTimeout(r, 700));
          response = await tryModel("gemini-3.5-flash-lite", null);
        } catch (secondaryErr) {
          const msg2 = secondaryErr instanceof Error ? secondaryErr.message : String(secondaryErr);
          console.warn("[parse-curriculum] secondary model failed:", msg2);
          if (spatialDiagram) {
            return res.json({
              data: {
                careerName: spatialDiagram.careerName,
                university: spatialDiagram.university,
                planYear: spatialDiagram.planYear,
                totalCycles: spatialDiagram.totalCycles,
                requiredCredits: spatialDiagram.requiredCredits,
                courses: spatialDiagram.courses
              },
              source: "local",
              durationMs: Date.now() - t0
            });
          }
          if (localFallback) {
            return res.json({ data: localFallback, source: "local", durationMs: Date.now() - t0 });
          }
          const isBusy = /503|429|UNAVAILABLE|high demand|RESOURCE_EXHAUSTED/i.test(`${msg} ${msg2}`);
          return res.status(isBusy ? 503 : 500).json({
            error: isBusy ? "El lector con IA est\xE1 con alta demanda en este instante. Intenta subir el PDF de nuevo en unos segundos." : "No se pudo analizar este PDF. Verifica que no est\xE9 protegido o intenta de nuevo.",
            code: isBusy ? "MODEL_BUSY" : "PARSE_ERROR"
          });
        }
      }
      const raw = (response.text ?? "").trim();
      if (!raw) {
        if (spatialDiagram) {
          return res.json({
            data: {
              careerName: spatialDiagram.careerName,
              university: spatialDiagram.university,
              planYear: spatialDiagram.planYear,
              totalCycles: spatialDiagram.totalCycles,
              requiredCredits: spatialDiagram.requiredCredits,
              courses: spatialDiagram.courses
            },
            source: "local",
            durationMs: Date.now() - t0
          });
        }
        if (localFallback) {
          return res.json({ data: localFallback, source: "local", durationMs: Date.now() - t0 });
        }
        return res.status(502).json({ error: "No se obtuvo respuesta al analizar el PDF." });
      }
      const parsed = JSON.parse(raw);
      if (spatialDiagram) {
        const verifiedData = mergeSpatialDiagramWithGemini(spatialDiagram, parsed);
        return res.json({
          data: verifiedData,
          source: "gemini",
          durationMs: Date.now() - t0
        });
      }
      const rawCourses = Array.isArray(parsed.courses) ? parsed.courses : [];
      const sanitizedCourses = rawCourses.filter((c) => c && typeof c.name === "string" && c.name.trim().length > 0).slice(0, 140).map((c, idx) => ({
        code: String(c.code || `C${Number(c.cycle) || 1}-${idx + 1}`).trim().slice(0, 24),
        name: String(c.name || "").trim().slice(0, 120),
        cycle: Math.max(1, Math.min(12, Math.round(Number(c.cycle) || 1))),
        credits: Math.max(0, Math.min(16, Number(c.credits) || 3)),
        prerequisites: Array.isArray(c.prerequisites) ? c.prerequisites.map((p) => String(p || "").trim()).filter((p) => p.length > 0 && !/^(ninguno|none|n\/a|-|—)$/i.test(p)).slice(0, 8) : [],
        type: c.type === "electivo" ? "electivo" : "obligatorio"
      }));
      if (sanitizedCourses.length === 0) {
        if (localFallback) {
          return res.json({ data: localFallback, source: "local", durationMs: Date.now() - t0 });
        }
        return res.status(422).json({
          error: "No se detectaron cursos en el PDF. Verifica que el archivo contenga tu malla curricular."
        });
      }
      const maxDetectedCycle = sanitizedCourses.reduce((m, c) => Math.max(m, c.cycle), 1);
      const sumCredits = sanitizedCourses.reduce((s, c) => s + c.credits, 0);
      return res.json({
        data: {
          careerName: String(parsed.careerName || "Mi Carrera Universitaria").trim().slice(0, 100),
          university: String(parsed.university || "").trim().slice(0, 100),
          planYear: String(parsed.planYear || (/* @__PURE__ */ new Date()).getFullYear()).trim().slice(0, 20),
          totalCycles: Math.max(maxDetectedCycle, Math.min(12, Number(parsed.totalCycles) || maxDetectedCycle)),
          requiredCredits: Math.max(1, Math.round(Number(parsed.requiredCredits) || sumCredits || 200)),
          courses: sanitizedCourses
        },
        source: "gemini",
        durationMs: Date.now() - t0
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error desconocido al leer el PDF.";
      console.error("[parse-curriculum]", message);
      const isBusy = /503|429|UNAVAILABLE|high demand/i.test(message);
      return res.status(isBusy ? 503 : 500).json({
        error: isBusy ? "El servicio de lectura IA est\xE1 saturado temporalmente. Intenta de nuevo en unos segundos." : `No se pudo analizar el PDF: ${message}`,
        code: isBusy ? "MODEL_BUSY" : "PARSE_ERROR"
      });
    }
  });
  const studyTutorSchema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: "T\xEDtulo corto y claro de la respuesta o pr\xE1ctica." },
      summary: {
        type: Type.STRING,
        description: "Explicaci\xF3n clara y directa (o resumen ejecutivo en modo summary)."
      },
      keyPoints: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "Entre 3 y 6 conceptos, f\xF3rmulas o ideas clave concretas."
      },
      example: {
        type: Type.STRING,
        description: "Ejemplo pr\xE1ctico resuelto paso a paso (\xFAtil en modo explain)."
      },
      examTips: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "2 a 3 consejos breves sobre errores comunes o preguntas t\xEDpicas de examen."
      },
      quiz: {
        type: Type.ARRAY,
        description: "4 preguntas de opci\xF3n m\xFAltiple (solo cuando mode === 'quiz').",
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctIndex: { type: Type.INTEGER, description: "\xCDndice 0..3 de la opci\xF3n correcta." },
            explanation: { type: Type.STRING, description: "Explicaci\xF3n breve de por qu\xE9 es correcta." }
          },
          required: ["question", "options", "correctIndex", "explanation"]
        }
      },
      flashcards: {
        type: Type.ARRAY,
        description: "5 tarjetas de repaso pregunta/respuesta (solo cuando mode === 'flashcards').",
        items: {
          type: Type.OBJECT,
          properties: {
            front: { type: Type.STRING, description: "Pregunta, concepto o f\xF3rmula." },
            back: { type: Type.STRING, description: "Respuesta concisa y clara." }
          },
          required: ["front", "back"]
        }
      }
    },
    required: ["title", "summary"]
  };
  app.post("/api/study-tutor", async (req, res) => {
    try {
      const body = req.body ?? {};
      const mode = body.mode === "quiz" || body.mode === "flashcards" || body.mode === "summary" || body.mode === "explain" ? body.mode : "explain";
      const courseName = typeof body.courseName === "string" ? body.courseName.trim().slice(0, 120) : "";
      const courseCode = typeof body.courseCode === "string" ? body.courseCode.trim().slice(0, 24) : "";
      const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 200) : "";
      const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 4500) : "";
      const question = typeof body.question === "string" ? body.question.trim().slice(0, 500) : "";
      const pendingTopics = Array.isArray(body.pendingTopics) ? body.pendingTopics.filter((t) => typeof t === "string" && t.trim().length > 0).slice(0, 8).map((t) => t.trim().slice(0, 110)) : [];
      if (!courseName && !topic && !notes && !question) {
        return res.status(400).json({
          error: "Escribe una pregunta, selecciona un curso o agrega apuntes para usar el Tutor IA."
        });
      }
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: "El Tutor IA requiere configurar GEMINI_API_KEY en Settings > Secrets del proyecto."
        });
      }
      const modeInstructions = {
        explain: "Explica el tema o responde la duda de forma clara, estructurada y con nivel universitario. Incluye: summary claro, 4-5 keyPoints concretos (incluye f\xF3rmulas si aplica), un example pr\xE1ctico paso a paso y 2-3 examTips. Deja quiz y flashcards vac\xEDos.",
        quiz: "Crea exactamente 4 preguntas de pr\xE1ctica tipo examen universitario (4 alternativas claras cada una, exactamente 1 correcta, con explanation breve y pedag\xF3gica). Incluye title y un summary breve del enfoque del quiz.",
        flashcards: "Crea exactamente 5 flashcards de repaso r\xE1pido (front: pregunta o concepto puntual; back: respuesta directa y f\xE1cil de memorizar). Incluye title y un summary breve.",
        summary: "Sintetiza los apuntes y temas pendientes en una ficha de repaso ultra-limpia antes de examen: summary claro, 5-6 keyPoints ordenados, y 2-3 examTips. Si los apuntes est\xE1n vac\xEDos, genera una gu\xEDa de repaso basada en el curso y temas pendientes."
      };
      const systemInstruction = [
        "Eres un tutor universitario claro, preciso y directo en espa\xF1ol (contexto universitario de Per\xFA).",
        "No uses rellenos ni saludos largos; ve directo al aprendizaje \xFAtil.",
        modeInstructions[mode],
        "Responde estrictamente en JSON v\xE1lido conforme al esquema."
      ].join(" ");
      const contextLines = [
        courseName ? `Curso: ${courseCode ? `${courseCode} \u2014 ` : ""}${courseName}` : "Sesi\xF3n libre de estudio",
        topic ? `Tema enfocado: ${topic}` : "",
        pendingTopics.length > 0 ? `Temas pendientes del s\xEDlabo: ${pendingTopics.join(" | ")}` : "",
        notes ? `Apuntes actuales del estudiante:
${notes}` : "",
        question ? `Consulta espec\xEDfica del estudiante: "${question}"` : ""
      ].filter(Boolean);
      const userPrompt = contextLines.join("\n\n");
      const invokeModel = async (model) => {
        return ai.models.generateContent({
          model,
          contents: userPrompt,
          config: {
            systemInstruction,
            ...model === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {},
            responseMimeType: "application/json",
            responseSchema: studyTutorSchema
          }
        });
      };
      let response;
      let usedModel = "gemini-4-hydrogen";
      try {
        response = await invokeModel("gemini-4-hydrogen");
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const isTransient = /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i.test(msg);
        if (!isTransient) throw primaryErr;
        console.warn("[study-tutor] gemini-4-hydrogen busy, retrying with gemini-3.5-flash-lite");
        usedModel = "gemini-3.5-flash-lite";
        response = await invokeModel("gemini-3.5-flash-lite");
      }
      const raw = (response.text ?? "").trim();
      if (!raw) {
        return res.status(502).json({
          error: "El Tutor IA devolvi\xF3 una respuesta vac\xEDa. Intenta de nuevo."
        });
      }
      const parsed = JSON.parse(raw);
      const cleanQuiz = Array.isArray(parsed.quiz) ? parsed.quiz.filter(
        (q) => typeof q?.question === "string" && Array.isArray(q?.options) && q.options.length >= 2
      ).slice(0, 5).map((q) => {
        const opts = q.options.slice(0, 4).map((o) => String(o));
        const idx = Math.max(0, Math.min(opts.length - 1, Math.round(Number(q.correctIndex) || 0)));
        return {
          question: q.question.trim(),
          options: opts,
          correctIndex: idx,
          explanation: String(q.explanation || "").trim()
        };
      }) : [];
      const cleanCards = Array.isArray(parsed.flashcards) ? parsed.flashcards.filter(
        (f) => typeof f?.front === "string" && typeof f?.back === "string"
      ).slice(0, 8).map((f) => ({
        front: f.front.trim(),
        back: f.back.trim()
      })) : [];
      return res.json({
        data: {
          mode,
          model: usedModel,
          title: String(parsed.title || topic || courseName || "Gu\xEDa de estudio").trim(),
          summary: String(parsed.summary || "").trim(),
          keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.map((k) => String(k).trim()).filter(Boolean).slice(0, 8) : [],
          example: typeof parsed.example === "string" ? parsed.example.trim() : "",
          examTips: Array.isArray(parsed.examTips) ? parsed.examTips.map((k) => String(k).trim()).filter(Boolean).slice(0, 5) : [],
          quiz: cleanQuiz,
          flashcards: cleanCards
        }
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error desconocido en Tutor IA.";
      console.error("[study-tutor]", message);
      const isBusy = /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand/i.test(message);
      return res.status(isBusy ? 503 : 500).json({
        error: isBusy ? "El Tutor IA est\xE1 con alta demanda en este momento. Intenta nuevamente en unos segundos." : `No se pudo generar la respuesta: ${message}`
      });
    }
  });
  return app;
}
async function startServer() {
  const app = createApiApp();
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vitePkg = "vite";
    const { createServer: createViteServer } = await import(
      /* @vite-ignore */
      vitePkg
    );
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build not found");
      }
    });
  }
  const PORT = Number(process.env.PORT) || 3e3;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Nauvia \u2014 Fabricio Space running on http://0.0.0.0:${PORT}`);
  });
}
if (!process.env.VERCEL) {
  startServer();
}
export {
  createApiApp
};
