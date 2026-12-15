import React, { useMemo, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  FileUp,
  GitBranch,
  GraduationCap,
  Link2,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import type {
  Course,
  CurriculumCourse,
  CurriculumCourseStatus,
  CurriculumState,
} from "../types";
import {
  computeCurriculumStats,
  formatCycleRoman,
  normalizeTextKey,
} from "../utils/curriculumHelpers";
import { calculateCourseStats } from "../utils/academic";
import { uid } from "../utils/helpers";
import { IconTile } from "./NavIcons";

interface CurriculumViewProps {
  curriculum: CurriculumState;
  activeCourses: Course[];
  onUpdateCurriculum: (next: CurriculumState) => void;
}

type StatusFilter = "todos" | "desbloqueados" | "en_curso" | "aprobados" | "bloqueados";

interface ParsedCurriculumPreview {
  careerName: string;
  university: string;
  planYear: string;
  totalCycles: number;
  requiredCredits: number;
  courses: Array<{
    code: string;
    name: string;
    cycle: number;
    credits: number;
    prerequisites: string[];
    type: "obligatorio" | "electivo";
  }>;
  source?: string;
  durationMs?: number;
}

const NEXT_STATUS: Record<CurriculumCourseStatus, CurriculumCourseStatus> = {
  pendiente: "en_curso",
  en_curso: "aprobado",
  aprobado: "pendiente",
};

export const CurriculumView: React.FC<CurriculumViewProps> = ({
  curriculum,
  activeCourses,
  onUpdateCurriculum,
}) => {
  const [filter, setFilter] = useState<StatusFilter>("todos");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Career metadata inline edit
  const [editingHeader, setEditingHeader] = useState(false);
  const [careerDraft, setCareerDraft] = useState(curriculum.careerName);
  const [uniDraft, setUniDraft] = useState(curriculum.university);
  const [reqCreditsDraft, setReqCreditsDraft] = useState(String(curriculum.requiredCredits || 200));

  // PDF-only importer panel
  const [showImporter, setShowImporter] = useState(false);
  const [importing, setImporting] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [importError, setImportError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedCurriculumPreview | null>(null);
  const [lastUploadedPdf, setLastUploadedPdf] = useState<{
    fileBase64: string;
    fileName: string;
  } | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Add / edit course form
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [cCode, setCCode] = useState("");
  const [cName, setCName] = useState("");
  const [cCycle, setCCycle] = useState("1");
  const [cCredits, setCCredits] = useState("4");
  const [cPrereqs, setCPrereqs] = useState("");
  const [cStatus, setCStatus] = useState<CurriculumCourseStatus>("pendiente");
  const [cGrade, setCGrade] = useState("");
  const [cType, setCType] = useState<"obligatorio" | "electivo">("obligatorio");

  const stats = useMemo(() => computeCurriculumStats(curriculum), [curriculum]);

  const selectedCourse = useMemo(
    () => curriculum.courses.find((c) => c.id === selectedId) ?? null,
    [curriculum.courses, selectedId]
  );

  const selectedInfo = selectedCourse ? stats.graph.get(selectedCourse.id) ?? null : null;

  // Highlight sets when a course is selected
  const highlightedPrereqIds = useMemo(() => {
    const set = new Set<string>();
    if (selectedInfo) {
      selectedInfo.resolvedPrereqs.forEach((p) => {
        if (p.course) set.add(p.course.id);
      });
    }
    return set;
  }, [selectedInfo]);

  const highlightedUnlocksIds = useMemo(() => {
    const set = new Set<string>();
    if (selectedInfo) {
      selectedInfo.unlocks.forEach((u) => set.add(u.id));
    }
    return set;
  }, [selectedInfo]);

  // Group courses by cycle
  const cyclesList = useMemo(() => {
    const query = search.trim().toLowerCase();
    const map = new Map<number, CurriculumCourse[]>();

    for (const c of curriculum.courses) {
      const info = stats.graph.get(c.id);
      const isUnlocked = info?.isUnlocked ?? true;

      if (filter === "aprobados" && c.status !== "aprobado") continue;
      if (filter === "en_curso" && c.status !== "en_curso") continue;
      if (filter === "desbloqueados" && !(c.status === "pendiente" && isUnlocked)) continue;
      if (filter === "bloqueados" && !(c.status === "pendiente" && !isUnlocked)) continue;

      if (query) {
        const hay = `${c.code} ${c.name} ${c.prerequisites.join(" ")}`.toLowerCase();
        if (!hay.includes(query)) continue;
      }

      const list = map.get(c.cycle) ?? [];
      list.push(c);
      map.set(c.cycle, list);
    }

    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [curriculum.courses, stats.graph, filter, search]);

  const updateCourse = (id: string, patch: Partial<CurriculumCourse>) => {
    onUpdateCurriculum({
      ...curriculum,
      courses: curriculum.courses.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  };

  const cycleCourseStatus = (course: CurriculumCourse, e: React.MouseEvent) => {
    e.stopPropagation();
    updateCourse(course.id, { status: NEXT_STATUS[course.status] });
  };

  const deleteCourse = (id: string) => {
    onUpdateCurriculum({
      ...curriculum,
      courses: curriculum.courses.filter((c) => c.id !== id),
    });
    if (selectedId === id) setSelectedId(null);
  };

  const openEditCourse = (c: CurriculumCourse) => {
    setEditingCourseId(c.id);
    setCCode(c.code);
    setCName(c.name);
    setCCycle(String(c.cycle));
    setCCredits(String(c.credits));
    setCPrereqs(c.prerequisites.join(", "));
    setCStatus(c.status);
    setCGrade(c.grade != null ? String(c.grade) : "");
    setCType(c.type ?? "obligatorio");
    setShowCourseForm(true);
  };

  const resetCourseForm = () => {
    setEditingCourseId(null);
    setCCode("");
    setCName("");
    setCCycle("1");
    setCCredits("4");
    setCPrereqs("");
    setCStatus("pendiente");
    setCGrade("");
    setCType("obligatorio");
  };

  const handleSaveCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    const cycleNum = Math.max(1, Math.min(12, Math.round(Number(cCycle) || 1)));
    const creditsNum = Math.max(0, Math.min(16, Number(cCredits) || 3));
    const prereqsArr = cPrereqs
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const gradeNum = cGrade.trim() !== "" ? Math.max(0, Math.min(20, Number(cGrade))) : null;

    if (editingCourseId) {
      updateCourse(editingCourseId, {
        code: cCode.trim() || `C${cycleNum}`,
        name: cName.trim(),
        cycle: cycleNum,
        credits: creditsNum,
        prerequisites: prereqsArr,
        status: cStatus,
        grade: Number.isFinite(gradeNum as number) ? gradeNum : null,
        type: cType,
      });
    } else {
      const next: CurriculumCourse = {
        id: uid("mc"),
        code: cCode.trim() || `C${cycleNum}-${curriculum.courses.length + 1}`,
        name: cName.trim(),
        cycle: cycleNum,
        credits: creditsNum,
        prerequisites: prereqsArr,
        status: cStatus,
        grade: Number.isFinite(gradeNum as number) ? gradeNum : null,
        type: cType,
      };
      onUpdateCurriculum({
        ...curriculum,
        totalCycles: Math.max(curriculum.totalCycles, cycleNum),
        courses: [...curriculum.courses, next],
      });
    }

    resetCourseForm();
    setShowCourseForm(false);
  };

  const handleSaveHeader = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCurriculum({
      ...curriculum,
      careerName: careerDraft.trim() || curriculum.careerName,
      university: uniDraft.trim(),
      requiredCredits: Math.max(1, Number(reqCreditsDraft) || curriculum.requiredCredits),
    });
    setEditingHeader(false);
  };

  const handleSyncFromMyCourses = () => {
    if (activeCourses.length === 0) {
      setSyncNotice("No tienes cursos registrados en Mis Cursos todavía.");
      setTimeout(() => setSyncNotice(null), 3000);
      return;
    }

    let updatedCount = 0;
    const nextCourses = curriculum.courses.map((mc) => {
      const mcNameKey = normalizeTextKey(mc.name);
      const mcCodeKey = normalizeTextKey(mc.code);
      const match = activeCourses.find((ac) => {
        const acNameKey = normalizeTextKey(ac.name);
        return (
          acNameKey === mcNameKey ||
          (mcCodeKey.length >= 4 && acNameKey.includes(mcCodeKey)) ||
          (mcNameKey.length >= 6 && (acNameKey.includes(mcNameKey) || mcNameKey.includes(acNameKey)))
        );
      });
      if (!match) return mc;

      const cStats = calculateCourseStats(match);
      const effectiveGrade =
        cStats.withSustiAverage ?? cStats.finalClosedAverage ?? cStats.projectedAverage;
      if (match.closed && effectiveGrade !== null && effectiveGrade >= match.minPassingGrade) {
        updatedCount += 1;
        return {
          ...mc,
          status: "aprobado" as const,
          grade: Math.round(effectiveGrade * 10) / 10,
        };
      }
      if (mc.status !== "aprobado") {
        updatedCount += 1;
        return { ...mc, status: "en_curso" as const };
      }
      return mc;
    });

    if (updatedCount > 0) {
      onUpdateCurriculum({ ...curriculum, courses: nextCourses });
      setSyncNotice(`Se sincronizaron ${updatedCount} cursos desde Mis Cursos.`);
    } else {
      setSyncNotice("No se encontraron coincidencias nuevas con Mis Cursos.");
    }
    setTimeout(() => setSyncNotice(null), 3500);
  };

  const parseCurriculumPdf = async (
    fileBase64: string,
    fileName: string,
    forceAI = false
  ) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setImporting(true);
    setElapsedMs(0);
    setImportError(null);
    if (!forceAI) setPreview(null);

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 200);

    try {
      const res = await fetch("/api/parse-curriculum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          fileBase64,
          mimeType: "application/pdf",
          fileName,
          forceAI,
        }),
      });
      const rawResp = await res.text();
      let json: { data?: ParsedCurriculumPreview; source?: string; durationMs?: number; error?: string } = {};
      try {
        json = rawResp ? JSON.parse(rawResp) : {};
      } catch {
        throw new Error(
          res.status === 413
            ? "El PDF supera el límite de tamaño del servidor (4 MB). Intenta comprimirlo antes de subirlo."
            : `El servidor devolvió un error inesperado (${res.status}). Intenta nuevamente.`
        );
      }
      if (!res.ok || !json.data) {
        throw new Error(json?.error || "No se pudo leer el PDF del plan de estudios.");
      }
      setPreview({
        ...json.data,
        source: json.source,
        durationMs: typeof json.durationMs === "number" ? json.durationMs : Date.now() - startedAt,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setImportError("Lectura cancelada.");
      } else {
        setImportError(err instanceof Error ? err.message : "Error al procesar el PDF.");
      }
    } finally {
      window.clearInterval(timer);
      setImporting(false);
    }
  };

  const handleFileSelected = (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setImportError("Por favor selecciona un archivo PDF (.pdf).");
      return;
    }
    if (file.size > 11 * 1024 * 1024) {
      setImportError("El PDF supera los 11 MB permitidos.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) {
        setImportError("No se pudo leer el PDF seleccionado.");
        return;
      }
      setLastUploadedPdf({ fileBase64: dataUrl, fileName: file.name });
      void parseCurriculumPdf(dataUrl, file.name, false);
    };
    reader.onerror = () => setImportError("Error al leer el PDF local.");
    reader.readAsDataURL(file);
  };

  const applyImportedPlan = (mode: "replace" | "merge") => {
    if (!preview) return;
    const importedCourses: CurriculumCourse[] = preview.courses.map((c) => ({
      id: uid("mc"),
      code: c.code,
      name: c.name,
      cycle: c.cycle,
      credits: c.credits,
      prerequisites: c.prerequisites,
      status: "pendiente",
      grade: null,
      type: c.type,
    }));

    let nextCourses: CurriculumCourse[];
    if (mode === "replace") {
      nextCourses = importedCourses;
    } else {
      const existingKeys = new Set(
        curriculum.courses.map((c) => `${normalizeTextKey(c.code)}:${normalizeTextKey(c.name)}`)
      );
      const additions = importedCourses.filter(
        (c) => !existingKeys.has(`${normalizeTextKey(c.code)}:${normalizeTextKey(c.name)}`)
      );
      nextCourses = [...curriculum.courses, ...additions];
    }

    onUpdateCurriculum({
      careerName: preview.careerName || curriculum.careerName,
      university: preview.university || curriculum.university,
      planYear: preview.planYear || curriculum.planYear,
      totalCycles: preview.totalCycles || curriculum.totalCycles,
      requiredCredits: preview.requiredCredits || curriculum.requiredCredits,
      courses: nextCourses,
    });

    setCareerDraft(preview.careerName || curriculum.careerName);
    setUniDraft(preview.university || curriculum.university);
    setReqCreditsDraft(String(preview.requiredCredits || curriculum.requiredCredits));
    setPreview(null);
    setLastUploadedPdf(null);
    setShowImporter(false);
    setSelectedId(null);
    setSyncNotice(`Plan de estudios cargado (${importedCourses.length} cursos detectados).`);
    setTimeout(() => setSyncNotice(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Header + Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Malla Curricular</h1>
            <button
              type="button"
              onClick={() => {
                setCareerDraft(curriculum.careerName);
                setUniDraft(curriculum.university);
                setReqCreditsDraft(String(curriculum.requiredCredits));
                setEditingHeader((v) => !v);
              }}
              className="p-1.5 rounded-lg text-[var(--text-soft)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)] transition-colors"
              title="Editar datos de la carrera"
            >
              <Pencil className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-[var(--text-muted)] mt-0.5 truncate">
            {curriculum.careerName}
            {curriculum.university ? ` · ${curriculum.university}` : ""}
            {curriculum.planYear ? ` · Plan ${curriculum.planYear}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncFromMyCourses}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent-text)] flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sincronizar Mis Cursos
          </button>

          <button
            type="button"
            onClick={() => {
              resetCourseForm();
              setShowCourseForm((v) => !v);
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent-text)] flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Agregar curso
          </button>

          <button
            type="button"
            onClick={() => setShowImporter((v) => !v)}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 flex items-center gap-1.5 transition-opacity"
          >
            <FileUp className="w-3.5 h-3.5" />
            {showImporter ? "Cerrar importador" : "Subir Plan (PDF)"}
          </button>
        </div>
      </div>

      {syncNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] text-xs font-semibold flex items-center justify-between gap-2">
          <span>{syncNotice}</span>
          <button type="button" onClick={() => setSyncNotice(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline Career Info Editor */}
      {editingHeader && (
        <form onSubmit={handleSaveHeader} className="nv-card p-5 space-y-3.5">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Datos de tu carrera
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Carrera</label>
              <input
                type="text"
                value={careerDraft}
                onChange={(e) => setCareerDraft(e.target.value)}
                className="nv-input w-full"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Universidad</label>
              <input
                type="text"
                value={uniDraft}
                onChange={(e) => setUniDraft(e.target.value)}
                placeholder="Ej. UNMSM, UNI, PUCP, UPC, UTP..."
                className="nv-input w-full"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Créditos para egresar
              </label>
              <input
                type="number"
                min="20"
                max="400"
                value={reqCreditsDraft}
                onChange={(e) => setReqCreditsDraft(e.target.value)}
                className="nv-input w-full font-mono-num"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingHeader(false)}
              className="px-3.5 py-1.5 rounded-xl text-xs bg-[var(--surface-alt)] text-[var(--text-muted)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)]"
            >
              Guardar cambios
            </button>
          </div>
        </form>
      )}

      {/* Fast PDF-Only Plan Importer */}
      {showImporter && (
        <div className="nv-card p-5 space-y-4 border-[var(--accent)]/30">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <IconTile tone="accent" size="sm">
                <Sparkles className="w-4 h-4" />
              </IconTile>
              <div>
                <h2 className="text-sm font-bold">Importar Plan de Estudios (PDF)</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Lectura rápida optimizada para PDFs universitarios: filtramos solo las páginas de cursos y detectamos ciclos, créditos y prerrequisitos.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                abortRef.current?.abort();
                setShowImporter(false);
              }}
              className="p-1.5 rounded-lg text-[var(--text-soft)] hover:text-[var(--text)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Focused PDF Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!importing) handleFileSelected(e.dataTransfer.files?.[0]);
            }}
            onClick={() => !importing && fileInputRef.current?.click()}
            className={`nv-subpanel p-6 border-2 border-dashed border-[var(--border-strong)] hover:border-[var(--accent)] flex flex-col items-center justify-center text-center gap-2 transition-colors ${
              importing ? "cursor-default" : "cursor-pointer"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                handleFileSelected(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {importing ? (
              <>
                <Loader2 className="w-7 h-7 text-[var(--accent-text)] animate-spin" />
                <p className="text-xs font-semibold">
                  Analizando tu PDF...{" "}
                  <span className="font-mono-num text-[var(--accent-text)]">
                    {(elapsedMs / 1000).toFixed(1)}s
                  </span>
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Filtrando páginas de malla y extrayendo ciclos, créditos y prerrequisitos
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    abortRef.current?.abort();
                  }}
                  className="mt-1 px-3 py-1 rounded-lg text-[11px] font-semibold bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                >
                  Cancelar
                </button>
              </>
            ) : (
              <>
                <FileUp className="w-7 h-7 text-[var(--accent-text)]" />
                <p className="text-xs font-bold">Haz clic o arrastra el PDF de tu Plan de Estudios</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Solo formato PDF (máx. 11 MB) · Lectura rápida automática
                </p>
              </>
            )}
          </div>

          {importError && (
            <div className="p-3 rounded-xl bg-[var(--danger-bg)] text-xs text-[var(--danger)]">
              {importError}
            </div>
          )}

          {/* Extracted Preview */}
          {preview && (
            <div className="nv-subpanel p-4 space-y-3 border border-[var(--accent)]/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
                    {preview.careerName}
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {preview.courses.length} cursos detectados · {preview.totalCycles} ciclos ·{" "}
                    {preview.requiredCredits} créditos
                    {typeof preview.durationMs === "number"
                      ? ` · Listo en ${(preview.durationMs / 1000).toFixed(1)}s`
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {preview.source === "local" && lastUploadedPdf && (
                    <button
                      type="button"
                      disabled={importing}
                      onClick={() =>
                        void parseCurriculumPdf(
                          lastUploadedPdf.fileBase64,
                          lastUploadedPdf.fileName,
                          true
                        )
                      }
                      className="px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--surface)] border border-[var(--border)] text-[var(--accent-text)] hover:border-[var(--accent)]"
                    >
                      Refinar con IA
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => applyImportedPlan("merge")}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)]"
                  >
                    Combinar con actual
                  </button>
                  <button
                    type="button"
                    onClick={() => applyImportedPlan("replace")}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)]"
                  >
                    Reemplazar mi malla
                  </button>
                </div>
              </div>

              <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 border-t border-[var(--border)]">
                {preview.courses.slice(0, 24).map((c, i) => (
                  <div
                    key={`${c.code}-${i}`}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[11px] flex items-center justify-between gap-2"
                  >
                    <span className="truncate">
                      <strong className="font-mono-num text-[var(--accent-text)]">C{c.cycle}</strong>{" "}
                      {c.name}
                    </span>
                    <span className="font-mono-num text-[var(--text-soft)] shrink-0">
                      {c.credits}cr
                    </span>
                  </div>
                ))}
                {preview.courses.length > 24 && (
                  <div className="px-2.5 py-1.5 text-[11px] text-[var(--text-muted)]">
                    +{preview.courses.length - 24} cursos más listos para importar...
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Single Course Form */}
      {showCourseForm && (
        <form onSubmit={handleSaveCourse} className="nv-card p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {editingCourseId ? "Editar curso de la malla" : "Agregar curso a la malla"}
            </div>
            <button
              type="button"
              onClick={() => {
                resetCourseForm();
                setShowCourseForm(false);
              }}
              className="text-[var(--text-soft)] hover:text-[var(--text)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Código</label>
              <input
                type="text"
                value={cCode}
                onChange={(e) => setCCode(e.target.value)}
                placeholder="Ej. MA301"
                className="nv-input w-full font-mono-num"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-[var(--text-muted)] mb-1">Nombre del curso</label>
              <input
                type="text"
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="Ej. Ecuaciones Diferenciales"
                className="nv-input w-full"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Ciclo (1–12)</label>
              <input
                type="number"
                min="1"
                max="12"
                value={cCycle}
                onChange={(e) => setCCycle(e.target.value)}
                className="nv-input w-full font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Créditos</label>
              <input
                type="number"
                min="0"
                max="16"
                step="0.5"
                value={cCredits}
                onChange={(e) => setCCredits(e.target.value)}
                className="nv-input w-full font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Estado</label>
              <select
                value={cStatus}
                onChange={(e) => setCStatus(e.target.value as CurriculumCourseStatus)}
                className="nv-input w-full"
              >
                <option value="pendiente">Pendiente</option>
                <option value="en_curso">En curso</option>
                <option value="aprobado">Aprobado</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Nota final (0–20, opcional)
              </label>
              <input
                type="number"
                min="0"
                max="20"
                step="0.5"
                value={cGrade}
                onChange={(e) => setCGrade(e.target.value)}
                placeholder="Ej. 16"
                className="nv-input w-full font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Tipo</label>
              <select
                value={cType}
                onChange={(e) => setCType(e.target.value as "obligatorio" | "electivo")}
                className="nv-input w-full"
              >
                <option value="obligatorio">Obligatorio</option>
                <option value="electivo">Electivo</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Prerrequisitos (separados por coma: códigos o nombres exactos)
              </label>
              <input
                type="text"
                value={cPrereqs}
                onChange={(e) => setCPrereqs(e.target.value)}
                placeholder="Ej. MA101, FI101 (déjalo vacío si no tiene)"
                className="nv-input w-full"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                resetCourseForm();
                setShowCourseForm(false);
              }}
              className="px-3.5 py-2 rounded-xl text-xs bg-[var(--surface-alt)] text-[var(--text-muted)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)]"
            >
              {editingCourseId ? "Actualizar curso" : "Guardar curso"}
            </button>
          </div>
        </form>
      )}

      {/* 4 Progress KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nv-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--text-muted)]">Avance de carrera</span>
            <GraduationCap className="w-4 h-4 text-[var(--accent-text)]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold font-mono-num text-[var(--accent-text)]">
              {stats.progressPct}%
            </span>
            <span className="text-xs text-[var(--text-muted)] font-mono-num">
              {stats.approvedCredits} / {stats.targetCredits} cr
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--surface-alt)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${stats.progressPct}%` }}
            />
          </div>
        </div>

        <div className="nv-card p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--text-muted)]">Cursos aprobados</span>
            <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
          </div>
          <div className="text-2xl font-extrabold font-mono-num text-[var(--success)]">
            {stats.approvedCount}
            <span className="text-sm font-normal text-[var(--text-soft)]">
              {" "}
              / {stats.totalCount}
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
            {stats.inProgressCount} en curso ({stats.inProgressCredits} cr)
          </p>
        </div>

        <div className="nv-card p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--text-muted)]">Listos para llevar</span>
            <Unlock className="w-4 h-4 text-[var(--accent-text)]" />
          </div>
          <div className="text-2xl font-extrabold font-mono-num">
            {stats.unlockedCount}
            <span className="text-xs font-medium text-[var(--text-muted)] ml-1.5">
              desbloqueados
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
            {stats.lockedCount} bloqueados por prerrequisitos
          </p>
        </div>

        <div className="nv-card p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--text-muted)]">
              {stats.weightedAverage !== null ? "Ponderado acumulado" : "Para egresar"}
            </span>
            <Award className="w-4 h-4 text-[var(--warning)]" />
          </div>
          <div className="text-2xl font-extrabold font-mono-num">
            {stats.weightedAverage !== null ? (
              <span>
                {stats.weightedAverage.toFixed(2)}
                <span className="text-xs font-normal text-[var(--text-soft)]"> / 20</span>
              </span>
            ) : (
              <span>~{stats.estCyclesLeft} ciclos</span>
            )}
          </div>
          <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
            Faltan {stats.remainingCredits} cr (~{stats.estCyclesLeft}{" "}
            {stats.estCyclesLeft === 1 ? "ciclo" : "ciclos"})
          </p>
        </div>
      </div>

      {/* Interactive Selected Course Inspector (Prereq Chain & Quick Controls) */}
      {selectedCourse && selectedInfo && (
        <div className="nv-card p-5 space-y-3.5 border-[var(--accent)]/40">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold font-mono-num px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  {selectedCourse.code}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  {formatCycleRoman(selectedCourse.cycle)} · {selectedCourse.credits} créditos
                  {selectedCourse.type === "electivo" ? " · Electivo" : ""}
                </span>
              </div>
              <h3 className="text-base font-bold">{selectedCourse.name}</h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-alt)] border border-[var(--border)]">
                {(
                  [
                    { id: "pendiente", label: "Pendiente" },
                    { id: "en_curso", label: "En curso" },
                    { id: "aprobado", label: "Aprobado" },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => updateCourse(selectedCourse.id, { status: st.id })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      selectedCourse.status === st.id
                        ? st.id === "aprobado"
                          ? "bg-[var(--success)] text-white"
                          : st.id === "en_curso"
                            ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                            : "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {selectedCourse.status === "aprobado" && (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[var(--text-muted)]">Nota:</span>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    step="0.5"
                    value={selectedCourse.grade ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateCourse(selectedCourse.id, {
                        grade: val === "" ? null : Math.max(0, Math.min(20, Number(val))),
                      });
                    }}
                    placeholder="0-20"
                    className="nv-input w-16 !py-1 !px-2 text-xs font-mono-num text-center"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() => openEditCourse(selectedCourse)}
                className="p-2 rounded-xl bg-[var(--surface-alt)] text-[var(--text-muted)] hover:text-[var(--text)]"
                title="Editar curso"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => deleteCourse(selectedCourse.id)}
                className="p-2 rounded-xl bg-[var(--surface-alt)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                title="Eliminar curso"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-2 rounded-xl bg-[var(--surface-alt)] text-[var(--text-muted)] hover:text-[var(--text)]"
                title="Cerrar detalle"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[var(--border)]">
            {/* Direct Prerequisites */}
            <div className="nv-subpanel p-3 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[var(--warning)]" />
                Prerrequisitos ({selectedInfo.resolvedPrereqs.length})
              </div>
              {selectedInfo.resolvedPrereqs.length === 0 ? (
                <p className="text-xs text-[var(--text-soft)]">Sin prerrequisitos directos.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectedInfo.resolvedPrereqs.map((p, idx) => (
                    <button
                      key={`${p.token}-${idx}`}
                      type="button"
                      disabled={!p.course}
                      onClick={() => p.course && setSelectedId(p.course.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 border transition-colors ${
                        p.met
                          ? "bg-[var(--success-bg)] text-[var(--success)] border-transparent"
                          : "bg-[var(--warning-bg)] text-[var(--warning)] border-transparent"
                      }`}
                    >
                      {p.met ? <Check className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      <span>{p.course ? `${p.course.code} · ${p.course.name}` : p.token}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Courses this unlocks */}
            <div className="nv-subpanel p-3 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                Desbloquea ({selectedInfo.unlocks.length})
              </div>
              {selectedInfo.unlocks.length === 0 ? (
                <p className="text-xs text-[var(--text-soft)]">
                  No es prerrequisito directo de cursos posteriores.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectedInfo.unlocks.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setSelectedId(u.id)}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent-text)] hover:opacity-85 transition-opacity"
                    >
                      C{u.cycle} · {u.code} {u.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "todos", label: `Todos (${stats.totalCount})` },
              { id: "desbloqueados", label: `Desbloqueados (${stats.unlockedCount})` },
              { id: "en_curso", label: `En curso (${stats.inProgressCount})` },
              { id: "aprobados", label: `Aprobados (${stats.approvedCount})` },
              { id: "bloqueados", label: `Bloqueados (${stats.lockedCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                filter === f.id
                  ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-[var(--text-soft)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar curso o código..."
            className="nv-input w-full !pl-9 text-xs"
          />
        </div>
      </div>

      {/* Helper tip */}
      <p className="text-[11px] text-[var(--text-soft)]">
        Tip: haz clic en un curso para ver qué prerrequisitos necesita y qué cursos desbloquea; haz clic en su ícono de estado para cambiar rápido entre Pendiente → En curso → Aprobado.
      </p>

      {/* Cycle-by-Cycle Visual Roadmap */}
      {cyclesList.length === 0 ? (
        <div className="nv-card p-10 text-center space-y-3">
          <div className="flex justify-center">
            <IconTile tone="accent" size="md">
              <BookOpen className="w-5 h-5" />
            </IconTile>
          </div>
          <p className="text-sm font-bold">No hay cursos para este filtro</p>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
            Cambia el filtro, agrega cursos manualmente o sube el PDF de tu plan de estudios.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {cyclesList.map(([cycleNum, cycleCourses]) => {
            const cycleCredits = cycleCourses.reduce((s, c) => s + (c.credits || 0), 0);
            const cycleApproved = cycleCourses.filter((c) => c.status === "aprobado").length;
            const allApproved = cycleCourses.length > 0 && cycleApproved === cycleCourses.length;

            return (
              <div key={cycleNum} className="nv-card p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border)]">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                        allApproved
                          ? "bg-[var(--success-bg)] text-[var(--success)]"
                          : "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                      }`}
                    >
                      {formatCycleRoman(cycleNum)}
                    </span>
                    <span className="text-xs text-[var(--text-muted)] font-mono-num">
                      {cycleCourses.length} cursos · {cycleCredits} créditos
                    </span>
                  </div>

                  <span className="text-[11px] font-mono-num text-[var(--text-soft)]">
                    {cycleApproved}/{cycleCourses.length} aprobados
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {cycleCourses.map((course) => {
                    const info = stats.graph.get(course.id);
                    const isUnlocked = info?.isUnlocked ?? true;
                    const isSelected = selectedId === course.id;
                    const isPrereqHighlight = highlightedPrereqIds.has(course.id);
                    const isUnlocksHighlight = highlightedUnlocksIds.has(course.id);

                    let borderClass = "border-[var(--border)]";
                    if (isSelected) {
                      borderClass = "border-[var(--accent)] ring-2 ring-[var(--accent)]/25";
                    } else if (isPrereqHighlight) {
                      borderClass = "border-[var(--warning)] ring-2 ring-[var(--warning)]/25";
                    } else if (isUnlocksHighlight) {
                      borderClass = "border-[var(--accent)] ring-2 ring-[var(--accent)]/20";
                    } else if (course.status === "aprobado") {
                      borderClass = "border-[var(--success)]/35";
                    } else if (course.status === "en_curso") {
                      borderClass = "border-[var(--accent)]/45";
                    }

                    const isBlockedPending = course.status === "pendiente" && !isUnlocked;

                    return (
                      <div
                        key={course.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedId(isSelected ? null : course.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedId(isSelected ? null : course.id);
                          }
                        }}
                        className={`text-left p-3.5 rounded-2xl border bg-[var(--surface-alt)] hover:bg-[var(--surface-hover)] transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${borderClass} ${
                          isBlockedPending && !isSelected && !isUnlocksHighlight ? "opacity-75" : ""
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold font-mono-num text-[var(--text-muted)] truncate">
                              {course.code}
                            </span>

                            <button
                              type="button"
                              onClick={(e) => cycleCourseStatus(course, e)}
                              title="Cambiar estado (Pendiente → En curso → Aprobado)"
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors shrink-0 ${
                                course.status === "aprobado"
                                  ? "bg-[var(--success-bg)] text-[var(--success)]"
                                  : course.status === "en_curso"
                                    ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                                    : isUnlocked
                                      ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]"
                                      : "bg-[var(--surface)] text-[var(--text-soft)] border border-[var(--border)]"
                              }`}
                            >
                              {course.status === "aprobado" ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  {course.grade != null ? `Aprob. ${course.grade}` : "Aprobado"}
                                </>
                              ) : course.status === "en_curso" ? (
                                <>
                                  <Clock className="w-3 h-3" />
                                  En curso
                                </>
                              ) : isUnlocked ? (
                                <>
                                  <Unlock className="w-3 h-3 text-[var(--accent-text)]" />
                                  Listo
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3 h-3" />
                                  Bloqueado
                                </>
                              )}
                            </button>
                          </div>

                          <div className="text-xs font-bold leading-snug line-clamp-2">
                            {course.name}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)] text-[10px] text-[var(--text-muted)]">
                          <span className="font-mono-num font-semibold">
                            {course.credits} cr
                            {course.type === "electivo" ? " · Elec." : ""}
                          </span>

                          {isPrereqHighlight ? (
                            <span className="text-[var(--warning)] font-bold">Prerrequisito</span>
                          ) : isUnlocksHighlight ? (
                            <span className="text-[var(--accent-text)] font-bold">Se desbloquea</span>
                          ) : isBlockedPending && info && info.missingPrereqs.length > 0 ? (
                            <span className="truncate max-w-[140px]" title={info.missingPrereqs.join(", ")}>
                              Req: {info.missingPrereqs.join(", ")}
                            </span>
                          ) : info && info.unlocks.length > 0 ? (
                            <span className="font-mono-num">
                              Abre {info.unlocks.length}{" "}
                              {info.unlocks.length === 1 ? "curso" : "cursos"}
                            </span>
                          ) : (
                            <span className="text-[var(--text-soft)]">Sin req.</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
