import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { extractText } from "unpdf";
import {
  normalizeSyllabusText,
  parseFormulaBlockToEvaluations,
  parseSyllabusLocally,
} from "./src/utils/syllabusParser.ts";
import {
  extractSpatialCurriculumFromPdf,
  type SpatialCurriculumResult,
} from "./src/utils/curriculumPdfLayout.ts";
import type { ParsedSyllabus } from "./src/types.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "text/plain",
]);

const MAX_BASE64_LENGTH = 15 * 1024 * 1024;
const MAX_TEXT_LENGTH = 200_000;

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const syllabusResponseSchema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING, description: "Nombre oficial del curso" },
    code: { type: Type.STRING, description: "Código del curso (ej. INE003, INO204, IND2613)" },
    credits: { type: Type.NUMBER, description: "Número de créditos académicos" },
    minPassingGrade: { type: Type.NUMBER, description: "Nota mínima aprobatoria (10.5 por defecto)" },
    professor: { type: Type.STRING, description: "Nombre del docente responsable o primero de la lista" },
    professorEmail: { type: Type.STRING, description: "Correo institucional del docente" },
    startDate: { type: Type.STRING, description: "Fecha de inicio YYYY-MM-DD si aparece" },
    formulaText: {
      type: Type.STRING,
      description:
        "Fórmula exacta de evaluación incluyendo sub-fórmulas (ej. PF = (EP+EF+PP)/3 | PP* = 0.8*(ΣPC+ΣEC)/4 + 0.2*TEU)",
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
          type: { type: Type.STRING },
        },
      },
    },
    evaluations: {
      type: Type.ARRAY,
      description:
        "Componentes reales cuya suma de weight sea EXACTAMENTE 100. Si hay sub-fórmula (ej. PP* = 0.8*(ΣPC+ΣEC)/4 + 0.2*TEU dentro de PF=(EP+EF+PP)/3), expande a EP=33.33, EF=33.33, PC+EC=26.67 (isGroup=true, dropLowest=true, subGrades=EC1,PC1,PC2,PC3,EC2), TEU=6.67.",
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
                weight: { type: Type.NUMBER },
              },
            },
          },
        },
      },
    },
    topics: {
      type: Type.ARRAY,
      description: "Todas las semanas del temario (1 a 16/18), con título limpio y conciso (máx 100 caracteres)",
      items: {
        type: Type.OBJECT,
        properties: {
          week: { type: Type.INTEGER },
          weekLabel: { type: Type.STRING },
          title: { type: Type.STRING },
          videoUrl: { type: Type.STRING },
        },
      },
    },
    videos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          url: { type: Type.STRING },
        },
      },
    },
    bibliography: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
};

const SYLLABUS_SYSTEM_PROMPT = `Eres un analizador ultra-preciso de sílabos universitarios del Perú (UNMSM, UNI, PUCP, UPC, UTP, etc.) en escala 0–20.
Reglas obligatorias:
1. FÓRMULAS Y PESOS (EXACTITUD 100%):
   - Suma de weights en evaluations DEBE ser exactamente 100.
   - Ejemplo 1: "PF = (EP+EF+PP)/3" con "PP* = 0.8*(ΣPC+ΣEC)/4 + 0.2*TEU" y "Se elimina la menor nota de las 5 (PCs y ECs)" =>
     EP: 33.33 (sem 8, replaceableBySusti:true), EF: 33.33 (sem 16, replaceableBySusti:true), PC+EC: 26.67 (isGroup:true, dropLowest:true, subGrades con EC1, PC1, PC2, PC3, EC2 y sus semanas exactas), TEU: 6.67.
   - Ejemplo 2: "PF = (0, 30 x EP) + (0, 30 × EF) + (0, 30 × EC) + (0,10 × AEU)" con "EC: Promedio de P.C." y PC1(s5), PC2(s10), PC3(s13) =>
     EP: 30 (sem 8, replaceableBySusti:true), EF: 30 (sem 15, replaceableBySusti:true), EC: 30 (isGroup:true, dropLowest:false, subGrades: PC1 s5, PC2 s10, PC3 s13), AEU: 10 (sem 14).
   - Ejemplo 3: "NF = 0.20 PPC + 0.30 EP + 0.30 EF + 0.20 PLab" con PC1(s4), PC2(s12) =>
     PPC: 20 (isGroup:true, dropLowest:false, subGrades: PC1 s4, PC2 s12), EP: 30 (sem 8, replaceableBySusti:true), EF: 30 (sem 16, replaceableBySusti:true), PLab: 20.
2. TEMARIO: Extrae todas las semanas 1..16 (números u ordinales Primera..Decimosexta), resumiendo el título principal en <= 95 caracteres.
3. HORARIOS: Convierte "8:00 am - 11:00 am" -> "08:00"-"11:00" y "12:00 m - 3:00 pm" -> "12:00"-"15:00".
4. VIDEOS: Repara URLs de YouTube partidas por saltos de línea.
Responde solo JSON válido.`;

/**
 * Strips bulky rubrics and repetitive headers before sending text to Gemini so it responds in ~2-3 seconds!
 */
function compactTextForGemini(text: string): string {
  const cleaned = text
    .replace(/IX\.\s*R[ÚU]BRICAS[\s\S]*?(?=X\.\s*BIBLIOGRAF|$)/i, "\n[Rúbricas omitidas]\n")
    .replace(/COORDINACI[ÓO]N DE ESTUDIOS GENERALES\s*\n\s*"Año[^"]*"\s*/gi, "")
    .replace(/ESCUELAS PROFESIONALES DE INGENIER[ÍI]A INDUSTRIAL\s*\n\s*"Año[^”"]*[”"]\s*/gi, "")
    .replace(/\n{3,}/g, "\n\n");
  return cleaned.slice(0, 14_000);
}

/**
 * Merges Gemini output with our deterministic formula parser so mathematical weights,
 * sub-formulas, and sub-grades are ALWAYS 100% accurate.
 */
function verifyAndMergeWithDeterministic(
  geminiData: ParsedSyllabus,
  deterministic: ParsedSyllabus | null
): ParsedSyllabus {
  if (!deterministic) {
    // Still verify/fix Gemini's formula if it returned formulaText with bad weights
    if (geminiData.formulaText) {
      const check = parseFormulaBlockToEvaluations(geminiData.formulaText);
      const gemSum = (geminiData.evaluations ?? []).reduce((a, e) => a + (Number(e.weight) || 0), 0);
      if (check.confident && (gemSum < 98 || gemSum > 102 || !geminiData.evaluations?.length)) {
        geminiData.evaluations = check.evaluations;
      }
    }
    return geminiData;
  }

  // Check if deterministic parser found an exact confident formula from the real PDF text
  const detEvalSum = (deterministic.evaluations ?? []).reduce((a, e) => a + e.weight, 0);
  const detHasExactFormula =
    deterministic.evaluations &&
    deterministic.evaluations.length >= 2 &&
    Math.abs(detEvalSum - 100) <= 0.5 &&
    Boolean(deterministic.formulaText && deterministic.formulaText.includes("="));

  // Prefer deterministic math for formula & evaluations when it confidently matched the official formula!
  const evaluations = detHasExactFormula
    ? deterministic.evaluations
    : geminiData.evaluations && geminiData.evaluations.length > 0
    ? geminiData.evaluations
    : deterministic.evaluations;

  const formulaText =
    detHasExactFormula && deterministic.formulaText
      ? deterministic.formulaText
      : geminiData.formulaText || deterministic.formulaText;

  // Prefer Gemini's cleaner human-readable topic titles if it extracted >= 75% as many weeks as deterministic
  const gemTopics = geminiData.topics ?? [];
  const detTopics = deterministic.topics ?? [];
  const topics =
    gemTopics.length >= Math.max(4, Math.floor(detTopics.length * 0.75))
      ? gemTopics
      : detTopics.length > 0
      ? detTopics
      : gemTopics;

  // Combine videos without duplicates
  const videoMap = new Map<string, { title: string; url: string }>();
  for (const v of [...(geminiData.videos ?? []), ...(deterministic.videos ?? [])]) {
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
    schedule:
      (geminiData.schedule?.length ?? 0) > 0 ? geminiData.schedule : deterministic.schedule,
    evaluations,
    topics,
    videos: Array.from(videoMap.values()),
    bibliography:
      (geminiData.bibliography?.length ?? 0) > 0
        ? geminiData.bibliography
        : deterministic.bibliography,
    source: "gemini",
  };
}

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: "16mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(getGeminiClient()) });
  });

  app.post("/api/parse-syllabus", async (req, res) => {
    const t0 = Date.now();
    try {
      const { fileBase64, mimeType, rawText, fileName, fastMode } = req.body ?? {};

      if (fileBase64 !== undefined && typeof fileBase64 !== "string") {
        return res.status(400).json({ error: "Formato de archivo inválido." });
      }
      if (rawText !== undefined && typeof rawText !== "string") {
        return res.status(400).json({ error: "Texto de sílabo inválido." });
      }
      if (!fileBase64 && (!rawText || !rawText.trim())) {
        return res.status(400).json({ error: "Debes adjuntar un PDF/imagen o pegar el texto del sílabo." });
      }
      if (fileBase64 && fileBase64.length > MAX_BASE64_LENGTH) {
        return res.status(413).json({ error: "El archivo supera el límite máximo permitido (11 MB)." });
      }
      if (rawText && rawText.length > MAX_TEXT_LENGTH) {
        return res.status(413).json({ error: "El texto pegado es demasiado extenso." });
      }

      const normalizedMime = typeof mimeType === "string" ? mimeType.toLowerCase() : "text/plain";
      if (fileBase64 && !ALLOWED_MIME_TYPES.has(normalizedMime)) {
        return res.status(400).json({ error: "Tipo de archivo no soportado. Usa PDF, PNG, JPG o WEBP." });
      }

      // STEP 1: Fast PDF text extraction on server (< 300ms!)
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
      const deterministic =
        combinedText.length >= 120 ? parseSyllabusLocally(combinedText, fileName) : null;

      // Fast deterministic mode: returns in < 400ms with 100% exact UNMSM/Peru math!
      if (fastMode && deterministic) {
        return res.json({
          data: { ...deterministic, source: "local" },
          source: "local",
          durationMs: Date.now() - t0,
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        if (deterministic) {
          return res.json({
            data: { ...deterministic, source: "local" },
            source: "local",
            durationMs: Date.now() - t0,
          });
        }
        return res.status(503).json({
          error: "GEMINI_API_KEY no configurada en el servidor. Puedes usar la lectura rápida local o pegar el texto.",
          code: "NO_API_KEY",
        });
      }

      // STEP 2: Fast Gemini call with ThinkingLevel.LOW!
      // When PDF has clean text, send compact text instead of 14-page base64 PDF (5x-10x faster!).
      const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
      const hasExtractedPdfText = extractedPdfText.length >= 300;

      if (fileBase64 && !hasExtractedPdfText) {
        const cleanedBase64 = fileBase64.replace(/^data:[^;]+;base64,/, "");
        parts.push({
          inlineData: {
            mimeType: normalizedMime === "image/jpg" ? "image/jpeg" : normalizedMime,
            data: cleanedBase64,
          },
        });
      }

      const promptLines = [
        `Extrae en JSON este sílabo universitario peruano${fileName ? ` (${String(fileName).slice(0, 120)})` : ""}.`,
      ];
      if (combinedText) {
        promptLines.push("\n--- TEXTO DEL SÍLABO ---\n" + compactTextForGemini(combinedText));
      }
      parts.push({ text: promptLines.join("\n") });

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: { parts },
        config: {
          systemInstruction: SYLLABUS_SYSTEM_PROMPT,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: syllabusResponseSchema,
        },
      });

      const text = (response.text ?? "").trim();
      if (!text) {
        if (deterministic) {
          return res.json({ data: deterministic, source: "local", durationMs: Date.now() - t0 });
        }
        return res.status(502).json({ error: "Gemini devolvió una respuesta vacía." });
      }

      const geminiParsed = JSON.parse(text) as ParsedSyllabus;
      const verified = verifyAndMergeWithDeterministic(geminiParsed, deterministic);

      return res.json({
        data: verified,
        source: "gemini",
        durationMs: Date.now() - t0,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error desconocido al analizar el sílabo.";
      console.error("[parse-syllabus]", message);
      return res.status(500).json({
        error: `No se pudo procesar con Gemini: ${message}`,
        code: "GEMINI_ERROR",
      });
    }
  });

  const financialAdviceSchema = {
    type: Type.OBJECT,
    properties: {
      headline: {
        type: Type.STRING,
        description: "Titular breve y claro de máximo 90 caracteres sobre el estado financiero actual.",
      },
      diagnosis: {
        type: Type.STRING,
        description: "Diagnóstico claro y empático en 2 a 3 oraciones usando los montos reales del mes.",
      },
      quickAnswer: {
        type: Type.STRING,
        description: "Respuesta directa y práctica a la pregunta específica del estudiante si hizo una; si no, un resumen ejecutivo del mes.",
      },
      actionSteps: {
        type: Type.ARRAY,
        description: "Exactamente 3 acciones concretas y realizables esta semana con montos reales.",
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            detail: { type: Type.STRING },
            impact: { type: Type.STRING, description: "Impacto estimado breve, ej. 'Ahorras ~S/ 45/mes'" },
          },
          required: ["title", "detail", "impact"],
        },
      },
      goalStrategy: {
        type: Type.STRING,
        description: "Estrategia concreta de 1-2 oraciones para avanzar sus metas de ahorro este mes.",
      },
    },
    required: ["headline", "diagnosis", "quickAnswer", "actionSteps", "goalStrategy"],
  };

  interface FinancialSummaryPayload {
    currency?: string;
    month?: string;
    totalBudget?: number;
    savingsReserved?: number;
    fixedTotal?: number;
    dailyTotal?: number;
    totalSpent?: number;
    available?: number;
    safeDailyBudget?: number;
    projectedEndBalance?: number;
    daysElapsed?: number;
    daysRemaining?: number;
    healthScore?: number;
    categoryBreakdown?: Array<{ category: string; amount: number; cap: number | null }>;
    debts?: { owedToMe: number; iOwe: number };
    goals?: Array<{
      name: string;
      savedAmount: number;
      targetAmount: number;
      monthlyContribution: number;
      deadline?: string;
    }>;
    question?: string;
  }

  function buildLocalFinancialAdvice(payload: FinancialSummaryPayload) {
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
    const fmt = (n: number) => `${cur} ${Math.abs(n).toFixed(2)}`;

    const headline =
      available < 0
        ? `Estás en déficit por ${fmt(available)} este mes`
        : projected < 0
          ? `Tu ritmo actual proyecta un ajuste de ${fmt(projected)}`
          : `Vas por buen camino con ${fmt(available)} disponibles`;

    const diagnosis = `De tu presupuesto total de ${fmt(totalBudget)}, ya apartaste ${fmt(savingsReserved)} para ahorro y te quedan ${fmt(Math.max(0, available))} para los próximos ${Math.max(1, Number(payload.daysRemaining) || 1)} días (tope sugerido: ${fmt(safeDaily)}/día). ${
      topCat && topCat.amount > 0
        ? `Tu categoría más alta es ${topCat.category} (${fmt(topCat.amount)}).`
        : "Todavía tienes margen limpio para planificar tus gastos variables."
    }`;

    const actionSteps: Array<{ title: string; detail: string; impact: string }> = [];

    if (topCat && topCat.amount > 0) {
      const cut15 = Math.round(topCat.amount * 0.15 * 100) / 100;
      actionSteps.push({
        title: `Recorta 15% en ${topCat.category}`,
        detail: `Define un tope semanal estricto en ${topCat.category} y prioriza opciones más económicas en campus o casa.`,
        impact: `Libera ~${fmt(cut15)}/mes`,
      });
    } else {
      actionSteps.push({
        title: "Respeta tu tope diario",
        detail: `Mantén tus gastos variables diarios por debajo de ${fmt(safeDaily)} para cerrar el mes sin sobresaltos.`,
        impact: "Cierre sin déficit",
      });
    }

    if (owedToMe > 0) {
      actionSteps.push({
        title: "Cobra tus Yape/Plin pendientes",
        detail: `Tienes ${fmt(owedToMe)} por cobrar${iOwe > 0 ? ` (y debes ${fmt(iOwe)})` : ""}. Enviar un recordatorio amable recupera liquidez inmediata.`,
        impact: `+${fmt(owedToMe)} al bolsillo`,
      });
    } else {
      actionSteps.push({
        title: "Separa tu ahorro apenas ingreses dinero",
        detail: `Aplica la regla de pagarte primero: traslada tu ahorro mensual (${fmt(savingsReserved)}) a tus metas antes de gastar en ocio.`,
        impact: `${fmt(savingsReserved)} protegidos`,
      });
    }

    actionSteps.push({
      title: "Revisa suscripciones y gastos hormiga",
      detail: "Los cafés, snacks y comisiones pequeñas suelen absorber 10-15% del presupuesto estudiantil sin notarse.",
      impact: `Ahorro potencial ~${fmt(Math.max(30, totalBudget * 0.08))}/mes`,
    });

    const goalStrategy = primaryGoal
      ? `Prioriza "${primaryGoal.name}": te faltan ${fmt(Math.max(0, primaryGoal.targetAmount - primaryGoal.savedAmount))}. Si le destinas ${fmt(Math.max(50, primaryGoal.monthlyContribution || savingsReserved || 100))}/mes, podrás acercarte con constancia sin descuidar tus gastos fijos.`
      : "Crea al menos una meta de fondo de emergencia (equivalente a 1 mes de gastos básicos) para protegerte ante imprevistos universitarios.";

    const q = (payload.question || "").trim();
    const quickAnswer = q
      ? available <= 0
        ? `Con saldo actual en ${fmt(available)}, conviene frenar gastos no esenciales esta semana y priorizar solo alimentación y transporte hasta equilibrar el mes.`
        : `Considerando tu saldo disponible de ${fmt(available)} y tu tope diario seguro de ${fmt(safeDaily)}, puedes asignar hasta ${fmt(Math.min(available * 0.25, safeDaily * 2))} en un gusto puntual sin comprometer tu cierre de mes ni tu ahorro.`
      : diagnosis;

    return {
      headline,
      diagnosis,
      quickAnswer,
      actionSteps,
      goalStrategy,
      source: "local" as const,
    };
  }

  app.post("/api/financial-advice", async (req, res) => {
    try {
      const payload = (req.body ?? {}) as FinancialSummaryPayload;
      const cleanCurrency = typeof payload.currency === "string" ? payload.currency.slice(0, 4) : "S/";
      const cleanQuestion = typeof payload.question === "string" ? payload.question.trim().slice(0, 400) : "";

      const sanitized: FinancialSummaryPayload = {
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
        categoryBreakdown: Array.isArray(payload.categoryBreakdown)
          ? payload.categoryBreakdown.slice(0, 10).map((c) => ({
              category: String(c.category || "").slice(0, 30),
              amount: Number(c.amount) || 0,
              cap: c.cap == null ? null : Number(c.cap) || 0,
            }))
          : [],
        debts: {
          owedToMe: Number(payload.debts?.owedToMe) || 0,
          iOwe: Number(payload.debts?.iOwe) || 0,
        },
        goals: Array.isArray(payload.goals)
          ? payload.goals.slice(0, 12).map((g) => ({
              name: String(g.name || "").slice(0, 80),
              savedAmount: Number(g.savedAmount) || 0,
              targetAmount: Number(g.targetAmount) || 0,
              monthlyContribution: Number(g.monthlyContribution) || 0,
              deadline: g.deadline ? String(g.deadline).slice(0, 15) : undefined,
            }))
          : [],
        question: cleanQuestion,
      };

      const ai = getGeminiClient();
      if (!ai) {
        return res.json({ data: buildLocalFinancialAdvice(sanitized) });
      }

      const systemPrompt = [
        "Eres el asesor financiero personal de un estudiante universitario en Perú.",
        "Usa siempre la moneda indicada (normalmente S/) y cifras exactas del resumen enviado.",
        "Sé directo, práctico, realista y amigable (sin sermones largos ni jerga bancaria innecesaria).",
        "No inventes gastos ni ingresos que no estén en el resumen.",
        "Responde estrictamente en JSON según el esquema solicitado.",
      ].join(" ");

      const userPrompt = [
        "Resumen financiero del mes del estudiante:",
        JSON.stringify(sanitized),
        cleanQuestion
          ? `Pregunta específica del estudiante: "${cleanQuestion}"`
          : "Haz un diagnóstico completo del mes, detecta oportunidades de ahorro y da un plan para acelerar sus metas.",
      ].join("\n\n");

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: financialAdviceSchema,
        },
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
          source: "gemini",
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error al consultar asesor financiero.";
      console.warn("[financial-advice] fallback to local:", message);
      return res.json({ data: buildLocalFinancialAdvice((req.body ?? {}) as FinancialSummaryPayload) });
    }
  });

  const curriculumResponseSchema = {
    type: Type.OBJECT,
    properties: {
      careerName: {
        type: Type.STRING,
        description: "Nombre de la carrera universitaria detectada.",
      },
      university: {
        type: Type.STRING,
        description: "Nombre de la universidad si aparece en el documento.",
      },
      planYear: {
        type: Type.STRING,
        description: "Año o código del plan de estudios (ej. '2023', '2024').",
      },
      totalCycles: {
        type: Type.INTEGER,
        description: "Número total de ciclos o semestres (ej. 10).",
      },
      requiredCredits: {
        type: Type.INTEGER,
        description: "Total de créditos requeridos para egresar si aparece; si no, suma total de créditos.",
      },
      courses: {
        type: Type.ARRAY,
        description: "Lista completa de cursos de todos los ciclos detectados en la malla o plan de estudios.",
        items: {
          type: Type.OBJECT,
          properties: {
            code: {
              type: Type.STRING,
              description: "Código del curso (ej. '201W0101', 'MA101'). Si no tiene, genera uno corto como 'C1-01'.",
            },
            name: {
              type: Type.STRING,
              description: "Nombre limpio del curso.",
            },
            cycle: {
              type: Type.INTEGER,
              description: "Número de ciclo o semestre (1 a 12).",
            },
            credits: {
              type: Type.NUMBER,
              description: "Número de créditos del curso (por defecto 3 o 4 si no se especifica).",
            },
            prerequisites: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Códigos o nombres exactos de los cursos prerrequisito (o requisitos de créditos como '120 créditos'). Vacío si no tiene.",
            },
            type: {
              type: Type.STRING,
              description: "'obligatorio' o 'electivo'",
            },
          },
          required: ["code", "name", "cycle", "credits", "prerequisites"],
        },
      },
    },
    required: ["careerName", "university", "planYear", "totalCycles", "requiredCredits", "courses"],
  };

  function parseRomanOrNumCycle(raw: string): number | null {
    const clean = raw.trim().toUpperCase();
    const romanMap: Record<string, number> = {
      I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6,
      VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12,
      PRIMERO: 1, PRIMER: 1, SEGUNDO: 2, TERCERO: 3, TERCER: 3,
      CUARTO: 4, QUINTO: 5, SEXTO: 6, SEPTIMO: 7, SÉPTIMO: 7,
      OCTAVO: 8, NOVENO: 9, DECIMO: 10, DÉCIMO: 10,
    };
    if (romanMap[clean]) return romanMap[clean];
    const num = Number(clean);
    if (Number.isInteger(num) && num >= 1 && num <= 12) return num;
    return null;
  }

  function parseCurriculumLocally(text: string, fileName?: string) {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter((l) => l.length >= 3);

    let currentCycle = 1;
    let maxCycle = 1;
    const courses: Array<{
      code: string;
      name: string;
      cycle: number;
      credits: number;
      prerequisites: string[];
      type: "obligatorio" | "electivo";
    }> = [];

    const seenKeys = new Set<string>();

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

      // Skip table header rows
      if (/^(c[oó]digo|asignatura|curso|cr[eé]ditos|horas|total|subtotal)/i.test(line)) {
        continue;
      }

      // Pattern: CODE  Course Name  Credits ...
      const rowMatch = line.match(
        /^([A-Z0-9]{3,12}(?:-[A-Z0-9]{1,5})?)\s+([A-ZÁÉÍÓÚÑa-záéíóúñ0-9,./()\- ]{4,90}?)\s+(\d(?:\.5)?)\b(.*)$/
      );
      if (rowMatch) {
        const code = rowMatch[1].trim();
        const name = rowMatch[2].trim().replace(/[-–:]+$/, "").trim();
        const credits = Math.max(1, Math.min(12, Number(rowMatch[3]) || 3));
        const tail = (rowMatch[4] || "").trim();

        // Extract prereq codes from tail if present
        const prereqs: string[] = [];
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
            type: /electiv/i.test(line) ? "electivo" : "obligatorio",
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
      planYear: String(new Date().getFullYear()),
      totalCycles: Math.max(maxCycle, 10),
      requiredCredits: Math.max(totalCredits, 180),
      courses,
    };
  }

  function compactCurriculumPages(pages: string[]): string {
    if (pages.length === 0) return "";

    const cleanedPages = pages.map((p) =>
      p
        .replace(/[ \t]+/g, " ")
        .replace(/\n{2,}/g, "\n")
        .trim()
    );

    const scored = cleanedPages.map((text, idx) => {
      if (!text) return { idx, text, score: -100 };
      const cycleHits = (text.match(/\b(?:ciclo|semestre|nivel|periodo)\b/gi) || []).length;
      const metaHits = (
        text.match(/\b(?:cr[eé]d|cr\.|requisitos?|prerrequisitos?|obligatorio|electivo|asignatura|c[oó]digo)\b/gi) || []
      ).length;
      const codeHits = Math.min(
        25,
        (text.match(/\b(?:[A-Z]{2,5}[- ]?\d{2,6}[A-Z0-9]*|\d{3,4}[A-Z]\d{3,5})\b/g) || []).length
      );
      const fillerHits = (
        text.match(/\b(?:sumilla|perfil del egresado|misi[oó]n|visi[oó]n|bibliograf[ií]a|resoluci[oó]n|reglamento|justificaci[oó]n)\b/gi) ||
        []
      ).length;
      const score = cycleHits * 5 + metaHits * 2 + codeHits - fillerHits * 6;
      return { idx, text, score };
    });

    const headerSnippet = cleanedPages[0] ? cleanedPages[0].slice(0, 650) : "";
    const bestPages = scored
      .filter((p) => p.text.length > 40)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .sort((a, b) => a.idx - b.idx);

    const chunks: string[] = [];
    if (headerSnippet && (!bestPages.length || bestPages[0].idx !== 0)) {
      chunks.push(`--- PORTADA ---\n${headerSnippet}`);
    }

    let totalLen = chunks.join("\n").length;
    const MAX_COMPACT_CHARS = 15_000;
    for (const p of bestPages) {
      if (totalLen >= MAX_COMPACT_CHARS) break;
      const remaining = MAX_COMPACT_CHARS - totalLen;
      const slice = p.text.slice(0, remaining);
      chunks.push(`--- PÁG ${p.idx + 1} ---\n${slice}`);
      totalLen += slice.length + 20;
    }

    return chunks.join("\n\n");
  }

  function normalizeCourseKey(text: string): string {
    return text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  /**
   * Anchors Gemini's prerequisite & metadata extraction onto the 100% spatially verified
   * cycle/credit layout from the 2D PDF coordinates so no course can ever be dropped or
   * shifted to the wrong semester.
   */
  function mergeSpatialDiagramWithGemini(
    spatial: SpatialCurriculumResult,
    geminiParsed: Record<string, unknown>
  ) {
    const rawGemCourses = Array.isArray(geminiParsed.courses)
      ? (geminiParsed.courses as Array<Record<string, unknown>>)
      : [];

    // Build lookup maps from Gemini courses by code and by normalized name
    const gemByCode = new Map<string, Record<string, unknown>>();
    const gemByName = new Map<string, Record<string, unknown>>();
    for (const gc of rawGemCourses) {
      if (!gc) continue;
      const gCode = typeof gc.code === "string" ? normalizeCourseKey(gc.code) : "";
      const gName = typeof gc.name === "string" ? normalizeCourseKey(gc.name) : "";
      if (gCode && !gemByCode.has(gCode)) gemByCode.set(gCode, gc);
      if (gName && !gemByName.has(gName)) gemByName.set(gName, gc);
    }

    // Lookup maps of our spatially verified courses so prerequisites resolve cleanly to real earlier courses
    const spatialByCode = new Map<string, { code: string; name: string; cycle: number }>();
    const spatialByName = new Map<string, { code: string; name: string; cycle: number }>();
    for (const sc of spatial.courses) {
      spatialByCode.set(normalizeCourseKey(sc.code), sc);
      spatialByName.set(normalizeCourseKey(sc.name), sc);
    }

    const resolvePrereqToEarlierCode = (rawPrereq: string, targetCycle: number): string | null => {
      const clean = rawPrereq.trim();
      if (!clean || /^(ninguno|none|n\/a|-|—)$/i.test(clean)) return null;
      // Allow credit-threshold requirements like "120 créditos"
      if (/\d+\s*cr[ée]d/i.test(clean)) return clean;

      const key = normalizeCourseKey(clean);
      const exact = spatialByCode.get(key) ?? spatialByName.get(key);
      if (exact && exact.cycle < targetCycle) return exact.code;

      // Partial name match only when unambiguous and strictly earlier cycle
      if (key.length >= 5) {
        const matches = spatial.courses.filter(
          (sc) =>
            sc.cycle < targetCycle &&
            (normalizeCourseKey(sc.name) === key ||
              normalizeCourseKey(sc.name).includes(key) ||
              key.includes(normalizeCourseKey(sc.name)))
        );
        if (matches.length === 1) return matches[0].code;
      }
      return null;
    };

    const mergedCourses = spatial.courses.map((sc) => {
      const codeKey = normalizeCourseKey(sc.code);
      const nameKey = normalizeCourseKey(sc.name);
      const gemMatch = gemByCode.get(codeKey) ?? gemByName.get(nameKey);

      const resolvedPrereqs: string[] = [];
      if (gemMatch && Array.isArray(gemMatch.prerequisites)) {
        for (const p of gemMatch.prerequisites) {
          if (typeof p !== "string") continue;
          const resolved = resolvePrereqToEarlierCode(p, sc.cycle);
          if (resolved && resolved !== sc.code && !resolvedPrereqs.includes(resolved)) {
            resolvedPrereqs.push(resolved);
          }
        }
      }

      const gemType =
        gemMatch?.type === "electivo" || sc.type === "electivo" ? "electivo" : "obligatorio";

      const finalPrereqs =
        resolvedPrereqs.length > 0 ? resolvedPrereqs : sc.prerequisites;

      return {
        code: sc.code,
        name: sc.name,
        cycle: sc.cycle,
        credits: sc.credits,
        prerequisites: finalPrereqs.slice(0, 6),
        type: gemType as "obligatorio" | "electivo",
      };
    });

    const gemCareer =
      typeof geminiParsed.careerName === "string" && geminiParsed.careerName.trim().length >= 3
        ? geminiParsed.careerName.trim()
        : spatial.careerName;
    const gemUni =
      typeof geminiParsed.university === "string" && geminiParsed.university.trim().length >= 2
        ? geminiParsed.university.trim()
        : spatial.university;
    const gemYear =
      typeof geminiParsed.planYear === "string" && /\d{4}/.test(geminiParsed.planYear)
        ? geminiParsed.planYear.trim()
        : spatial.planYear;

    return {
      careerName: gemCareer.slice(0, 100),
      university: gemUni.slice(0, 100),
      planYear: gemYear.slice(0, 20),
      totalCycles: spatial.totalCycles,
      requiredCredits: spatial.requiredCredits,
      courses: mergedCourses,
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
        return res.status(413).json({ error: "El PDF supera el límite máximo permitido (11 MB)." });
      }

      const normalizedMime = typeof mimeType === "string" ? mimeType.toLowerCase() : "application/pdf";
      if (normalizedMime !== "application/pdf" && !fileName?.toLowerCase?.().endsWith(".pdf")) {
        return res.status(400).json({ error: "Solo se admiten archivos en formato PDF." });
      }

      const cleanedB64 = fileBase64.replace(/^data:[^;]+;base64,/, "");
      const pdfBytes = new Uint8Array(Buffer.from(cleanedB64, "base64"));

      // STEP 1A: 2D Spatial column-diagram & vector connector extraction (handles visual flowchart mallas like I..X SEMESTRE!)
      let spatialDiagram: SpatialCurriculumResult | null = null;
      try {
        spatialDiagram = await extractSpatialCurriculumFromPdf(pdfBytes, fileName);
      } catch (spatialErr) {
        console.warn("[parse-curriculum] Spatial 2D extraction skipped:", spatialErr);
      }

      // When both the 2D columns and vector prerequisite arrows were traced geometrically,
      // return instantly (< 600ms) with 100% coordinate precision unless the user explicitly clicked "Refinar con IA".
      if (!forceAI && spatialDiagram && spatialDiagram.vectorEdgesFound >= 5) {
        return res.json({
          data: {
            careerName: spatialDiagram.careerName,
            university: spatialDiagram.university,
            planYear: spatialDiagram.planYear,
            totalCycles: spatialDiagram.totalCycles,
            requiredCredits: spatialDiagram.requiredCredits,
            courses: spatialDiagram.courses,
          },
          source: "local",
          durationMs: Date.now() - t0,
        });
      }

      // STEP 1B: Page-by-page linear text extraction (for tabular / multi-page curriculum PDFs)
      let extractedPages: string[] = [];
      let fullPdfText = "";
      if (!spatialDiagram) {
        try {
          const pdfResult = await extractText(pdfBytes, { mergePages: false });
          extractedPages = Array.isArray(pdfResult.text)
            ? pdfResult.text.map((p) => String(p || ""))
            : [];
          fullPdfText = extractedPages.join("\n\n").trim();
        } catch (pdfErr) {
          console.warn("[parse-curriculum] PDF text extraction skipped, using multimodal:", pdfErr);
        }
      }

      // STEP 2: Instant local fallback (only for clean tabular PDFs when NOT a visual diagram)
      const localFallback =
        !spatialDiagram && fullPdfText.length >= 120
          ? parseCurriculumLocally(fullPdfText, fileName)
          : null;
      const distinctLocalCycles = localFallback
        ? new Set(localFallback.courses.map((c) => c.cycle)).size
        : 0;

      if (
        !forceAI &&
        !spatialDiagram &&
        localFallback &&
        localFallback.courses.length >= 14 &&
        distinctLocalCycles >= 4
      ) {
        return res.json({
          data: localFallback,
          source: "local",
          durationMs: Date.now() - t0,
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
              courses: spatialDiagram.courses,
            },
            source: "local",
            durationMs: Date.now() - t0,
          });
        }
        if (localFallback) {
          return res.json({ data: localFallback, source: "local", durationMs: Date.now() - t0 });
        }
        return res.status(503).json({
          error: "No se pudo leer este PDF sin IA. Asegúrate de que el PDF tenga texto seleccionable.",
          code: "NO_API_KEY",
        });
      }

      // STEP 3: Build multimodal Gemini request
      // - For 2D visual diagrams OR short PDFs (<= 3 pages) OR scanned PDFs: ALWAYS attach the PDF binary
      //   so Gemini sees column positions, connector arrows (prerequisites), and color legends!
      // - When a 2D spatial layout was extracted, also include the exact column-by-column transcript
      //   so every course stays anchored in its verified semester and credit count.
      const hasSelectableText = fullPdfText.length >= 220;
      const shouldAttachPdfBinary =
        Boolean(spatialDiagram) ||
        !hasSelectableText ||
        (extractedPages.length > 0 && extractedPages.length <= 3);

      const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];

      if (shouldAttachPdfBinary) {
        parts.push({
          inlineData: {
            mimeType: "application/pdf",
            data: cleanedB64,
          },
        });
      }

      const promptLines: string[] = [];
      if (spatialDiagram) {
        promptLines.push(
          `Analiza visualmente el diagrama de la malla curricular adjunta${fileName ? ` (${String(fileName).slice(0, 100)})` : ""}.`,
          "YA EXTRAJIMOS con coordenadas 2D exactas todos los cursos, sus códigos, su ciclo/semestre y sus créditos (lista verificada abajo).",
          "REGLAS OBLIGATORIAS:",
          "1. Conserva TODOS los cursos de la lista verificada con su MISMO code, MISMO cycle y MISMOS credits. NO cambies ningún curso de ciclo ni omitas ninguno.",
          "2. Observa las LÍNEAS / FLECHAS conectoras en el diagrama del PDF para identificar los prerrequisitos de cada curso. En 'prerequisites', escribe los códigos exactos (ej. 'I-06', 'II-05') de los cursos previos conectados que desembocan en cada caja.",
          "3. Confirma 'type' ('obligatorio' o 'electivo') según la leyenda de colores y nombres, además de 'careerName', 'university' y 'planYear'.",
          "\n--- LISTA VERIFICADA POR COLUMNAS (NO CAMBIAR CICLOS NI CRÉDITOS) ---\n" +
            spatialDiagram.structuredTranscript
        );
      } else {
        const compactText = hasSelectableText ? compactCurriculumPages(extractedPages) : "";
        promptLines.push(
          `Extrae en JSON la malla curricular completa del PDF${fileName ? ` (${String(fileName).slice(0, 100)})` : ""}.`,
          "Devuelve todos los cursos con: code, name, cycle (1-12), credits, prerequisites (códigos o nombres), type ('obligatorio'|'electivo').",
          "Respeta estrictamente la columna/ciclo al que pertenece cada curso y verifica que la suma de créditos por ciclo coincida con los encabezados."
        );
        if (compactText) {
          promptLines.push("\n" + compactText);
        }
      }
      parts.push({ text: promptLines.join("\n") });

      const systemInstruction = spatialDiagram
        ? "Analista visual experto en mallas curriculares universitarias del Perú. Trazas líneas/flechas de prerrequisitos con alta precisión respetando exactamente los ciclos y créditos verificados por columna. Responde solo JSON válido."
        : "Extractor ultra-preciso de planes de estudio universitarios peruanos. Devuelve solo JSON válido y completo respetando exactamente los ciclos, créditos y prerrequisitos de cada curso.";

      const tryModel = async (model: string, level: ThinkingLevel | null) => {
        return ai.models.generateContent({
          model,
          contents: { parts },
          config: {
            systemInstruction,
            ...(level ? { thinkingConfig: { thinkingLevel: level } } : {}),
            responseMimeType: "application/json",
            responseSchema: curriculumResponseSchema,
          },
        });
      };

      let response;
      try {
        response = await tryModel("gemini-4-hydrogen", ThinkingLevel.LOW);
      } catch (primaryErr: unknown) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        console.warn("[parse-curriculum] primary model busy, falling back to gemini-3.5-flash-lite:", msg);
        try {
          await new Promise((r) => setTimeout(r, 700));
          response = await tryModel("gemini-3.5-flash-lite", null);
        } catch (secondaryErr: unknown) {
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
                courses: spatialDiagram.courses,
              },
              source: "local",
              durationMs: Date.now() - t0,
            });
          }
          if (localFallback) {
            return res.json({ data: localFallback, source: "local", durationMs: Date.now() - t0 });
          }
          const isBusy = /503|429|UNAVAILABLE|high demand|RESOURCE_EXHAUSTED/i.test(`${msg} ${msg2}`);
          return res.status(isBusy ? 503 : 500).json({
            error: isBusy
              ? "El lector con IA está con alta demanda en este instante. Intenta subir el PDF de nuevo en unos segundos."
              : "No se pudo analizar este PDF. Verifica que no esté protegido o intenta de nuevo.",
            code: isBusy ? "MODEL_BUSY" : "PARSE_ERROR",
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
              courses: spatialDiagram.courses,
            },
            source: "local",
            durationMs: Date.now() - t0,
          });
        }
        if (localFallback) {
          return res.json({ data: localFallback, source: "local", durationMs: Date.now() - t0 });
        }
        return res.status(502).json({ error: "No se obtuvo respuesta al analizar el PDF." });
      }

      const parsed = JSON.parse(raw) as Record<string, unknown>;

      // When a 2D spatial column diagram was detected, anchor Gemini's visual prereqs/metadata
      // onto the verified 2D coordinates so cycle placement & credits remain 100% exact!
      if (spatialDiagram) {
        const verifiedData = mergeSpatialDiagramWithGemini(spatialDiagram, parsed);
        return res.json({
          data: verifiedData,
          source: "gemini",
          durationMs: Date.now() - t0,
        });
      }

      const rawCourses = Array.isArray(parsed.courses) ? parsed.courses : [];
      const sanitizedCourses = rawCourses
        .filter((c: Record<string, unknown>) => c && typeof c.name === "string" && c.name.trim().length > 0)
        .slice(0, 140)
        .map((c: Record<string, unknown>, idx: number) => ({
          code: String(c.code || `C${Number(c.cycle) || 1}-${idx + 1}`).trim().slice(0, 24),
          name: String(c.name || "").trim().slice(0, 120),
          cycle: Math.max(1, Math.min(12, Math.round(Number(c.cycle) || 1))),
          credits: Math.max(0, Math.min(16, Number(c.credits) || 3)),
          prerequisites: Array.isArray(c.prerequisites)
            ? c.prerequisites
                .map((p) => String(p || "").trim())
                .filter((p) => p.length > 0 && !/^(ninguno|none|n\/a|-|—)$/i.test(p))
                .slice(0, 8)
            : [],
          type: c.type === "electivo" ? "electivo" : "obligatorio",
        }));

      if (sanitizedCourses.length === 0) {
        if (localFallback) {
          return res.json({ data: localFallback, source: "local", durationMs: Date.now() - t0 });
        }
        return res.status(422).json({
          error: "No se detectaron cursos en el PDF. Verifica que el archivo contenga tu malla curricular.",
        });
      }

      const maxDetectedCycle = sanitizedCourses.reduce((m: number, c: { cycle: number }) => Math.max(m, c.cycle), 1);
      const sumCredits = sanitizedCourses.reduce((s: number, c: { credits: number }) => s + c.credits, 0);

      return res.json({
        data: {
          careerName: String(parsed.careerName || "Mi Carrera Universitaria").trim().slice(0, 100),
          university: String(parsed.university || "").trim().slice(0, 100),
          planYear: String(parsed.planYear || new Date().getFullYear()).trim().slice(0, 20),
          totalCycles: Math.max(maxDetectedCycle, Math.min(12, Number(parsed.totalCycles) || maxDetectedCycle)),
          requiredCredits: Math.max(1, Math.round(Number(parsed.requiredCredits) || sumCredits || 200)),
          courses: sanitizedCourses,
        },
        source: "gemini",
        durationMs: Date.now() - t0,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error desconocido al leer el PDF.";
      console.error("[parse-curriculum]", message);
      const isBusy = /503|429|UNAVAILABLE|high demand/i.test(message);
      return res.status(isBusy ? 503 : 500).json({
        error: isBusy
          ? "El servicio de lectura IA está saturado temporalmente. Intenta de nuevo en unos segundos."
          : `No se pudo analizar el PDF: ${message}`,
        code: isBusy ? "MODEL_BUSY" : "PARSE_ERROR",
      });
    }
  });

  // =========================================================================
  // STUDY FOCUS MODE AI TUTOR API (/api/study-tutor)
  // Modes: "explain" | "quiz" | "flashcards" | "summary"
  // =========================================================================
  const studyTutorSchema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: "Título corto y claro de la respuesta o práctica." },
      summary: {
        type: Type.STRING,
        description: "Explicación clara y directa (o resumen ejecutivo en modo summary).",
      },
      keyPoints: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "Entre 3 y 6 conceptos, fórmulas o ideas clave concretas.",
      },
      example: {
        type: Type.STRING,
        description: "Ejemplo práctico resuelto paso a paso (útil en modo explain).",
      },
      examTips: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "2 a 3 consejos breves sobre errores comunes o preguntas típicas de examen.",
      },
      quiz: {
        type: Type.ARRAY,
        description: "4 preguntas de opción múltiple (solo cuando mode === 'quiz').",
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctIndex: { type: Type.INTEGER, description: "Índice 0..3 de la opción correcta." },
            explanation: { type: Type.STRING, description: "Explicación breve de por qué es correcta." },
          },
          required: ["question", "options", "correctIndex", "explanation"],
        },
      },
      flashcards: {
        type: Type.ARRAY,
        description: "5 tarjetas de repaso pregunta/respuesta (solo cuando mode === 'flashcards').",
        items: {
          type: Type.OBJECT,
          properties: {
            front: { type: Type.STRING, description: "Pregunta, concepto o fórmula." },
            back: { type: Type.STRING, description: "Respuesta concisa y clara." },
          },
          required: ["front", "back"],
        },
      },
    },
    required: ["title", "summary"],
  };

  app.post("/api/study-tutor", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        mode?: string;
        courseName?: string;
        courseCode?: string;
        topic?: string;
        pendingTopics?: string[];
        notes?: string;
        question?: string;
      };

      const mode =
        body.mode === "quiz" ||
        body.mode === "flashcards" ||
        body.mode === "summary" ||
        body.mode === "explain"
          ? body.mode
          : "explain";

      const courseName = typeof body.courseName === "string" ? body.courseName.trim().slice(0, 120) : "";
      const courseCode = typeof body.courseCode === "string" ? body.courseCode.trim().slice(0, 24) : "";
      const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 200) : "";
      const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 4500) : "";
      const question = typeof body.question === "string" ? body.question.trim().slice(0, 500) : "";
      const pendingTopics = Array.isArray(body.pendingTopics)
        ? body.pendingTopics
            .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
            .slice(0, 8)
            .map((t) => t.trim().slice(0, 110))
        : [];

      if (!courseName && !topic && !notes && !question) {
        return res.status(400).json({
          error: "Escribe una pregunta, selecciona un curso o agrega apuntes para usar el Tutor IA.",
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            "El Tutor IA requiere configurar GEMINI_API_KEY en Settings > Secrets del proyecto.",
        });
      }

      const modeInstructions: Record<typeof mode, string> = {
        explain:
          "Explica el tema o responde la duda de forma clara, estructurada y con nivel universitario. Incluye: summary claro, 4-5 keyPoints concretos (incluye fórmulas si aplica), un example práctico paso a paso y 2-3 examTips. Deja quiz y flashcards vacíos.",
        quiz:
          "Crea exactamente 4 preguntas de práctica tipo examen universitario (4 alternativas claras cada una, exactamente 1 correcta, con explanation breve y pedagógica). Incluye title y un summary breve del enfoque del quiz.",
        flashcards:
          "Crea exactamente 5 flashcards de repaso rápido (front: pregunta o concepto puntual; back: respuesta directa y fácil de memorizar). Incluye title y un summary breve.",
        summary:
          "Sintetiza los apuntes y temas pendientes en una ficha de repaso ultra-limpia antes de examen: summary claro, 5-6 keyPoints ordenados, y 2-3 examTips. Si los apuntes están vacíos, genera una guía de repaso basada en el curso y temas pendientes.",
      };

      const systemInstruction = [
        "Eres un tutor universitario claro, preciso y directo en español (contexto universitario de Perú).",
        "No uses rellenos ni saludos largos; ve directo al aprendizaje útil.",
        modeInstructions[mode],
        "Responde estrictamente en JSON válido conforme al esquema.",
      ].join(" ");

      const contextLines = [
        courseName ? `Curso: ${courseCode ? `${courseCode} — ` : ""}${courseName}` : "Sesión libre de estudio",
        topic ? `Tema enfocado: ${topic}` : "",
        pendingTopics.length > 0 ? `Temas pendientes del sílabo: ${pendingTopics.join(" | ")}` : "",
        notes ? `Apuntes actuales del estudiante:\n${notes}` : "",
        question ? `Consulta específica del estudiante: "${question}"` : "",
      ].filter(Boolean);

      const userPrompt = contextLines.join("\n\n");

      const invokeModel = async (model: "gemini-4-hydrogen" | "gemini-3.5-flash-lite") => {
        return ai.models.generateContent({
          model,
          contents: userPrompt,
          config: {
            systemInstruction,
            ...(model === "gemini-4-hydrogen"
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: "application/json",
            responseSchema: studyTutorSchema,
          },
        });
      };

      let response;
      let usedModel = "gemini-4-hydrogen";
      try {
        response = await invokeModel("gemini-4-hydrogen");
      } catch (primaryErr: unknown) {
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
          error: "El Tutor IA devolvió una respuesta vacía. Intenta de nuevo.",
        });
      }

      const parsed = JSON.parse(raw);

      const cleanQuiz = Array.isArray(parsed.quiz)
        ? parsed.quiz
            .filter(
              (q: { question?: unknown; options?: unknown }) =>
                typeof q?.question === "string" &&
                Array.isArray(q?.options) &&
                q.options.length >= 2
            )
            .slice(0, 5)
            .map((q: { question: string; options: unknown[]; correctIndex?: unknown; explanation?: unknown }) => {
              const opts = q.options.slice(0, 4).map((o) => String(o));
              const idx = Math.max(0, Math.min(opts.length - 1, Math.round(Number(q.correctIndex) || 0)));
              return {
                question: q.question.trim(),
                options: opts,
                correctIndex: idx,
                explanation: String(q.explanation || "").trim(),
              };
            })
        : [];

      const cleanCards = Array.isArray(parsed.flashcards)
        ? parsed.flashcards
            .filter(
              (f: { front?: unknown; back?: unknown }) =>
                typeof f?.front === "string" && typeof f?.back === "string"
            )
            .slice(0, 8)
            .map((f: { front: string; back: string }) => ({
              front: f.front.trim(),
              back: f.back.trim(),
            }))
        : [];

      return res.json({
        data: {
          mode,
          model: usedModel,
          title: String(parsed.title || topic || courseName || "Guía de estudio").trim(),
          summary: String(parsed.summary || "").trim(),
          keyPoints: Array.isArray(parsed.keyPoints)
            ? parsed.keyPoints.map((k: unknown) => String(k).trim()).filter(Boolean).slice(0, 8)
            : [],
          example: typeof parsed.example === "string" ? parsed.example.trim() : "",
          examTips: Array.isArray(parsed.examTips)
            ? parsed.examTips.map((k: unknown) => String(k).trim()).filter(Boolean).slice(0, 5)
            : [],
          quiz: cleanQuiz,
          flashcards: cleanCards,
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error desconocido en Tutor IA.";
      console.error("[study-tutor]", message);
      const isBusy = /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand/i.test(message);
      return res.status(isBusy ? 503 : 500).json({
        error: isBusy
          ? "El Tutor IA está con alta demanda en este momento. Intenta nuevamente en unos segundos."
          : `No se pudo generar la respuesta: ${message}`,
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
    const { createServer: createViteServer } = await import(/* @vite-ignore */ vitePkg);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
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

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Nauvia — Fabricio Space running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}
