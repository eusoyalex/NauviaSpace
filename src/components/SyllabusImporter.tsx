import React, { useRef, useState } from "react";
import { Upload, FileText, Sparkles, Check, AlertCircle, Zap, Video, Calendar } from "lucide-react";
import type { ParsedSyllabus } from "../types";
import { analyzeSyllabusWithAPI, parseSyllabusLocally } from "../utils/syllabusParser";
import { assignTopicBlocksByExams } from "../utils/academic";
import { DAY_SHORT, uid } from "../utils/helpers";

interface SyllabusImporterProps {
  onApply: (parsed: ParsedSyllabus, syncExams: boolean) => void;
  submitLabel?: string;
}

export const SyllabusImporter: React.FC<SyllabusImporterProps> = ({
  onApply,
  submitLabel = "Aplicar sílabo al curso",
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileBase64, setFileBase64] = useState<string | undefined>();
  const [mimeType, setMimeType] = useState<string | undefined>();
  const [rawText, setRawText] = useState("");
  const [loadingMode, setLoadingMode] = useState<"fast" | "gemini" | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedSyllabus | null>(null);
  const [syncExams, setSyncExams] = useState(true);

  const isPdfFile = Boolean(
    fileBase64 && (mimeType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf"))
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setDurationMs(null);
    setFileName(file.name);
    setMimeType(file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/png"));

    if (file.type === "text/plain") {
      const reader = new FileReader();
      reader.onload = () => {
        setRawText(String(reader.result || ""));
        setFileBase64(undefined);
      };
      reader.readAsText(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFileBase64(String(reader.result || ""));
    };
    reader.readAsDataURL(file);
  };

  const enrichWithBlocks = (parsed: ParsedSyllabus): ParsedSyllabus => {
    const evals = (parsed.evaluations ?? []).map((e) => ({
      id: uid("ev"),
      code: e.code || "EV",
      name: e.name || e.code || "Evaluación",
      weight: Number(e.weight) || 0,
      score: null,
      week: e.week,
      date: e.date,
      isGroup: Boolean(e.isGroup || (e.subGrades && e.subGrades.length > 0)),
      dropLowest: Boolean(e.dropLowest),
      replaceableBySusti: e.replaceableBySusti,
      subGrades: e.subGrades?.map((sg) => ({
        id: uid("sg"),
        name: sg.name,
        score: null,
        week: sg.week,
        weight: sg.weight,
      })),
    }));
    const rawTopics = (parsed.topics ?? []).map((t) => ({
      id: uid("tp"),
      week: Number(t.week) || 1,
      weekLabel: t.weekLabel,
      title: t.title || "Tema sin título",
      block: t.block || "General",
      done: false,
      videoUrl: t.videoUrl,
    }));
    const blockedTopics = assignTopicBlocksByExams(rawTopics, evals);
    return {
      ...parsed,
      topics: blockedTopics.map((t) => ({
        week: t.week,
        weekLabel: t.weekLabel,
        title: t.title,
        videoUrl: t.videoUrl,
        block: t.block,
      })),
    };
  };

  const handleAnalyzeFast = async () => {
    if (!fileBase64 && !rawText.trim()) {
      setError("Adjunta un PDF o pega el texto del sílabo para leerlo al instante.");
      return;
    }
    setError(null);
    setDurationMs(null);

    // Text-only local instant parse (0ms network)
    if (!fileBase64 && rawText.trim()) {
      const t0 = performance.now();
      const parsed = parseSyllabusLocally(rawText, fileName || undefined);
      setDurationMs(Math.max(1, Math.round(performance.now() - t0)));
      setPreview(enrichWithBlocks(parsed));
      return;
    }

    // PDF instant deterministic extraction via server unpdf (< 1s)
    if (!isPdfFile) {
      setError("Las imágenes requieren «Analizar con Gemini IA». Para PDF o texto puedes usar lectura instantánea.");
      return;
    }

    setLoadingMode("fast");
    const result = await analyzeSyllabusWithAPI({
      fileBase64,
      mimeType,
      rawText: rawText.trim() || undefined,
      fileName: fileName || undefined,
      fastMode: true,
    });
    setLoadingMode(null);

    if (result.data) {
      setDurationMs(result.durationMs ?? null);
      setPreview(enrichWithBlocks(result.data));
    } else {
      setError(result.error || "No se pudo leer el PDF de forma instantánea. Prueba con Gemini IA.");
    }
  };

  const handleAnalyzeGemini = async () => {
    if (!fileBase64 && !rawText.trim()) {
      setError("Adjunta un PDF/imagen o pega el texto del sílabo para analizarlo.");
      return;
    }
    setLoadingMode("gemini");
    setError(null);
    setDurationMs(null);
    const result = await analyzeSyllabusWithAPI({
      fileBase64,
      mimeType,
      rawText: rawText.trim() || undefined,
      fileName: fileName || undefined,
      fastMode: false,
    });
    setLoadingMode(null);
    if (result.data) {
      setDurationMs(result.durationMs ?? null);
      setPreview(enrichWithBlocks(result.data));
    } else {
      setError(result.error || "No se pudo analizar con Gemini.");
    }
  };

  const loading = loadingMode !== null;
  const previewWeightSum = (preview?.evaluations ?? []).reduce((acc, ev) => acc + (Number(ev.weight) || 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Upload PDF / Image */}
        <div
          onClick={() => fileInputRef.current?.click()}
          className="nv-subpanel p-5 border-dashed border-2 cursor-pointer flex flex-col items-center justify-center text-center gap-2 transition-colors hover:border-[var(--accent)]"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,image/png,image/jpeg,image/webp,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="w-11 h-11 rounded-full flex items-center justify-center bg-[var(--accent-soft)] text-[var(--accent-text)]">
            <Upload className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold">
            {fileName ? fileName : "Subir sílabo en PDF o imagen"}
          </p>
          <p className="text-xs text-[var(--text-muted)] max-w-xs">
            Soporta PDF, PNG, JPG o WEBP. Extrae fórmula exacta, sub-fórmulas anidadas (ej. PP*), semanas (01..18 y ordinales), horarios y videos.
          </p>
        </div>

        {/* Paste text for Gemini or instant parser */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            Texto del sílabo (opcional si subes PDF o imagen)
          </label>
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={5}
            placeholder="Ejemplo:&#10;Asignatura: Dibujo Técnico | Código: INE003 | Créditos: 2&#10;Promedio Final = (EP+EF+PP)/3&#10;PP* = 0.8*(ΣPC+ΣEC)/4 + 0.2*TEU&#10;Se elimina la menor nota de las 5 evaluaciones..."
            className="nv-textarea w-full resize-y text-xs leading-relaxed"
          />
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleAnalyzeFast}
          disabled={loading}
          className="nv-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap"
        >
          <Zap className="w-4 h-4" />
          {loadingMode === "fast" ? "Extrayendo PDF..." : "Lectura instantánea PDF/Texto (< 1s)"}
        </button>
        <button
          type="button"
          onClick={handleAnalyzeGemini}
          disabled={loading}
          className="nv-btn-secondary px-4 py-2.5 text-sm inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap"
        >
          <Sparkles className="w-4 h-4" />
          {loadingMode === "gemini" ? "Analizando con Gemini..." : "Analizar con Gemini IA (verificado)"}
        </button>
      </div>

      <p className="text-[11px] text-[var(--text-soft)]">
        Recomendado para PDFs universitarios: <strong>Lectura instantánea</strong> extrae fórmulas, sub-notas y semanas en menos de 1 segundo con matemática exacta. Usa <strong>Gemini IA</strong> para sílabos escaneados o imágenes.
      </p>

      {error && (
        <div className="rounded-2xl p-3.5 text-xs flex items-start gap-2.5 bg-[var(--danger-bg)] text-[var(--danger)] border border-current/20">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-medium">{error}</p>
          </div>
        </div>
      )}

      {/* Preview before applying */}
      {preview && (
        <div className="nv-subpanel p-5 space-y-4 border border-[var(--accent)]/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[var(--accent-text)]">
                Vista previa lista ·{" "}
                {preview.source === "gemini"
                  ? "Gemini IA + verificación matemática"
                  : "Motor determinístico exacto"}
                {durationMs !== null
                  ? ` · ${durationMs < 1000 ? `${durationMs} ms` : `${(durationMs / 1000).toFixed(1)} s`}`
                  : ""}
              </p>
              <h4 className="text-base font-semibold mt-0.5">
                {preview.name || "Curso detectado"}{" "}
                <span className="text-xs font-normal text-[var(--text-muted)]">
                  · {preview.code || "S/C"} · {preview.credits ?? 4} créditos · Mín. {preview.minPassingGrade ?? 10.5}
                </span>
              </h4>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={syncExams}
                onChange={(e) => setSyncExams(e.target.checked)}
                className="accent-[var(--accent)] rounded"
              />
              Crear exámenes estimados en agenda
            </label>
          </div>

          {preview.formulaText && (
            <div className="text-xs px-3.5 py-2.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] font-mono-num break-words">
              <span className="text-[var(--text-muted)] font-sans mr-2">Fórmula:</span>
              {preview.formulaText}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-[var(--text)]">
                  Evaluaciones ({preview.evaluations?.length ?? 0})
                </p>
                <span
                  className={`font-mono-num text-[11px] font-semibold ${
                    Math.abs(previewWeightSum - 100) <= 0.1
                      ? "text-[var(--success)]"
                      : "text-[var(--warning)]"
                  }`}
                >
                  Suma: {previewWeightSum.toFixed(2).replace(/\.00$/, "")}%
                </span>
              </div>
              <div className="space-y-1.5">
                {(preview.evaluations ?? []).map((ev, idx) => (
                  <div key={idx} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2 text-[var(--text-muted)]">
                      <span className="truncate">
                        <strong className="text-[var(--text)]">{ev.code}</strong> · {ev.name}
                        {ev.week ? ` (S${ev.week})` : ""}
                      </span>
                      <span className="font-mono-num shrink-0 font-semibold text-[var(--text)]">
                        {ev.weight}%
                      </span>
                    </div>
                    {ev.subGrades && ev.subGrades.length > 0 && (
                      <p className="text-[11px] text-[var(--text-soft)] pl-2">
                        Sub-notas ({ev.subGrades.length}):{" "}
                        {ev.subGrades.map((s) => `${s.name}${s.week ? ` S${s.week}` : ""}`).join(", ")}
                        {ev.dropLowest ? " · Elimina la menor" : ""}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-1.5">
              <p className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Docente y horarios ({preview.schedule?.length ?? 0})
              </p>
              <p className="text-[var(--text-muted)]">
                {preview.professor || "Docente no detectado"}
                {preview.professorEmail ? ` · ${preview.professorEmail}` : ""}
              </p>
              {preview.startDate && (
                <p className="text-[var(--text-soft)] text-[11px] font-mono-num">
                  Inicio de ciclo: {preview.startDate}
                </p>
              )}
              {(preview.schedule ?? []).map((s, idx) => (
                <p key={idx} className="text-[var(--text-muted)] font-mono-num">
                  {DAY_SHORT[s.day] || "Día"} {s.start}–{s.end} {s.room ? `· ${s.room}` : ""}
                </p>
              ))}
              {(preview.videos?.length ?? 0) > 0 && (
                <p className="text-[var(--accent-text)] flex items-center gap-1 pt-1">
                  <Video className="w-3.5 h-3.5" />
                  {preview.videos?.length} video(s) de YouTube detectados
                </p>
              )}
            </div>
          </div>

          {(preview.topics?.length ?? 0) > 0 && (
            <div className="p-3.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] max-h-44 overflow-y-auto space-y-1.5 text-xs">
              <p className="font-semibold text-[var(--text)]">
                Temario agrupado por exámenes ({preview.topics?.length} semanas)
              </p>
              {preview.topics!.map((t, idx) => (
                <div key={idx} className="flex items-center justify-between gap-3 text-[var(--text-muted)]">
                  <span className="truncate">
                    <strong className="text-[var(--text)]">S{String(t.week).padStart(2, "0")}</strong> · {t.title}
                  </span>
                  <span className="shrink-0 text-[11px] text-[var(--accent-text)]">{t.block}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="nv-btn-secondary px-4 py-2 text-xs"
            >
              Descartar vista previa
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(preview, syncExams);
                setPreview(null);
              }}
              className="nv-btn-primary px-5 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              {submitLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
