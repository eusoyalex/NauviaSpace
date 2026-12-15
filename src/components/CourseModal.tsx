import React, { useState } from "react";
import { X, Trash2 } from "lucide-react";
import type { Course, ParsedSyllabus } from "../types";
import { SyllabusImporter } from "./SyllabusImporter";
import { todayISO, uid } from "../utils/helpers";
import { assignTopicBlocksByExams } from "../utils/academic";
import { parseFormulaBlockToEvaluations } from "../utils/syllabusParser";

const COURSE_COLORS = [
  "#0071e3",
  "#1b6b48",
  "#d97706",
  "#dc2626",
  "#6366f1",
  "#0891b2",
  "#9333ea",
  "#e11d48",
];

interface CourseModalProps {
  mode: "create" | "edit";
  cycles: string[];
  defaultCycle: string;
  defaultMinGrade: number;
  initialCourse?: Course;
  onClose: () => void;
  onSave: (course: Course, syncExams?: boolean) => void;
  onDelete?: (courseId: string) => void;
}

export const CourseModal: React.FC<CourseModalProps> = ({
  mode,
  cycles,
  defaultCycle,
  defaultMinGrade,
  initialCourse,
  onClose,
  onSave,
  onDelete,
}) => {
  const [tab, setTab] = useState<"manual" | "syllabus">(mode === "create" ? "manual" : "manual");
  const [name, setName] = useState(initialCourse?.name ?? "");
  const [code, setCode] = useState(initialCourse?.code ?? "");
  const [cycle, setCycle] = useState(
    initialCourse?.cycle ?? (defaultCycle === "Todos" ? cycles[cycles.length - 1] || "2026-II" : defaultCycle)
  );
  const [credits, setCredits] = useState(String(initialCourse?.credits ?? 4));
  const [minPassingGrade, setMinPassingGrade] = useState(
    String(initialCourse?.minPassingGrade ?? defaultMinGrade)
  );
  const [targetGrade, setTargetGrade] = useState(String(initialCourse?.targetGrade ?? 15));
  const [color, setColor] = useState(initialCourse?.color ?? COURSE_COLORS[0]);
  const [professor, setProfessor] = useState(initialCourse?.professor ?? "");
  const [professorEmail, setProfessorEmail] = useState(initialCourse?.professorEmail ?? "");
  const [classroomUrl, setClassroomUrl] = useState(initialCourse?.classroomUrl ?? "");
  const [startDate, setStartDate] = useState(initialCourse?.startDate ?? todayISO());
  const [formulaText, setFormulaText] = useState(
    initialCourse?.formulaText ?? "PF = 0.30*EP + 0.40*EF + 0.30*PP"
  );
  const [closed, setClosed] = useState(Boolean(initialCourse?.closed));
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const parsedFormula = !initialCourse && formulaText.trim()
      ? parseFormulaBlockToEvaluations(formulaText.trim(), undefined, startDate)
      : null;
    const manualEvaluations =
      parsedFormula && parsedFormula.confident && parsedFormula.evaluations.length >= 2
        ? parsedFormula.evaluations.map((ev) => ({
            id: uid("ev"),
            code: ev.code || "EV",
            name: ev.name || ev.code || "Evaluación",
            weight: Number(ev.weight) || 0,
            score: null,
            week: ev.week,
            date: ev.date,
            isGroup: Boolean(ev.isGroup || (ev.subGrades && ev.subGrades.length > 0)),
            dropLowest: Boolean(ev.dropLowest),
            replaceableBySusti: ev.replaceableBySusti ?? (ev.code === "EP" || ev.code === "EF"),
            subGrades: ev.subGrades?.map((sg) => ({
              id: uid("sg"),
              name: sg.name,
              score: null,
              week: sg.week,
              weight: sg.weight,
            })),
          }))
        : [
            {
              id: uid("ev"),
              code: "PP",
              name: "Promedio de Prácticas",
              weight: 30,
              score: null,
              week: 12,
              isGroup: true,
              dropLowest: true,
              subGrades: [
                { id: uid("sg"), name: "PC1", score: null, week: 4 },
                { id: uid("sg"), name: "PC2", score: null, week: 7 },
                { id: uid("sg"), name: "PC3", score: null, week: 11 },
                { id: uid("sg"), name: "PC4", score: null, week: 14 },
              ],
            },
            {
              id: uid("ev"),
              code: "EP",
              name: "Examen Parcial",
              weight: 30,
              score: null,
              week: 8,
              replaceableBySusti: true,
            },
            {
              id: uid("ev"),
              code: "EF",
              name: "Examen Final",
              weight: 40,
              score: null,
              week: 16,
              replaceableBySusti: true,
            },
          ];

    const base: Course = initialCourse
      ? {
          ...initialCourse,
          name: name.trim(),
          code: code.trim().toUpperCase() || "CUR",
          cycle,
          credits: Math.max(1, Number(credits) || 3),
          minPassingGrade: Math.max(0, Math.min(20, Number(minPassingGrade) || defaultMinGrade)),
          targetGrade: Math.max(0, Math.min(20, Number(targetGrade) || 15)),
          color,
          professor: professor.trim(),
          professorEmail: professorEmail.trim(),
          classroomUrl: classroomUrl.trim(),
          startDate,
          formulaText: formulaText.trim(),
          closed,
        }
      : {
          id: uid("crs"),
          cycle,
          name: name.trim(),
          code: code.trim().toUpperCase() || "CUR101",
          credits: Math.max(1, Number(credits) || 4),
          minPassingGrade: Math.max(0, Math.min(20, Number(minPassingGrade) || defaultMinGrade)),
          targetGrade: Math.max(0, Math.min(20, Number(targetGrade) || 15)),
          color,
          professor: professor.trim(),
          professorEmail: professorEmail.trim(),
          startDate,
          classroomUrl: classroomUrl.trim(),
          formulaText: formulaText.trim() || "PF = 0.30*EP + 0.40*EF + 0.30*PP",
          evaluations: manualEvaluations,
          topics: [],
          notes: "",
          bibliography: [],
          videos: [],
          attendance: { attended: 0, absences: 0, totalPlanned: 32, minPercent: 70 },
          schedule: [],
          sustitutorioScore: null,
          closed: false,
        };

    onSave(base, false);
  };

  const handleApplySyllabus = (parsed: ParsedSyllabus, syncExams: boolean) => {
    const evals = (parsed.evaluations ?? []).map((ev) => ({
      id: uid("ev"),
      code: ev.code || "EV",
      name: ev.name || ev.code || "Evaluación",
      weight: Number(ev.weight) || 0,
      score: null,
      week: ev.week,
      date: ev.date,
      isGroup: Boolean(ev.isGroup || (ev.subGrades && ev.subGrades.length > 0)),
      dropLowest: Boolean(ev.dropLowest),
      replaceableBySusti: ev.replaceableBySusti ?? (ev.code === "EP" || ev.code === "EF"),
      subGrades: ev.subGrades?.map((sg) => ({
        id: uid("sg"),
        name: sg.name,
        score: null,
        week: sg.week,
        weight: sg.weight,
      })),
    }));

    const topics = assignTopicBlocksByExams(
      (parsed.topics ?? []).map((t) => ({
        id: uid("tp"),
        week: Number(t.week) || 1,
        weekLabel: t.weekLabel,
        title: t.title,
        block: t.block || "General",
        done: false,
        videoUrl: t.videoUrl,
      })),
      evals
    );

    const schedule = (parsed.schedule ?? []).map((s) => ({
      id: uid("sch"),
      day: s.day || 1,
      start: s.start || "08:00",
      end: s.end || "10:00",
      room: s.room,
      type: s.type,
    }));

    const course: Course = {
      id: uid("crs"),
      cycle,
      name: parsed.name?.trim() || "Curso importado",
      code: (parsed.code || "CUR101").toUpperCase(),
      credits: Math.max(1, Number(parsed.credits) || 4),
      minPassingGrade: Number(parsed.minPassingGrade) || defaultMinGrade,
      targetGrade: 15,
      color,
      professor: parsed.professor || "",
      professorEmail: parsed.professorEmail || "",
      startDate: parsed.startDate || todayISO(),
      classroomUrl: "",
      formulaText: parsed.formulaText || "",
      evaluations: evals,
      topics,
      notes: "",
      bibliography: parsed.bibliography ?? [],
      videos: parsed.videos ?? [],
      attendance: { attended: 0, absences: 0, totalPlanned: 32, minPercent: 70 },
      schedule,
      sustitutorioScore: null,
      closed: false,
    };

    onSave(course, syncExams);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="nv-card w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight">
              {mode === "create" ? "Nuevo curso" : "Editar curso"}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Escala vigesimal peruana (0 a 20) · Mínima aprobatoria {defaultMinGrade}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-8 h-8 flex items-center justify-center nv-btn-secondary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === "create" && (
          <div className="nv-segmented w-fit">
            <button
              type="button"
              onClick={() => setTab("manual")}
              className={`px-3.5 py-1.5 text-xs whitespace-nowrap nv-seg-btn ${
                tab === "manual" ? "nv-seg-btn-active" : ""
              }`}
            >
              Creación rápida
            </button>
            <button
              type="button"
              onClick={() => setTab("syllabus")}
              className={`px-3.5 py-1.5 text-xs whitespace-nowrap nv-seg-btn ${
                tab === "syllabus" ? "nv-seg-btn-active" : ""
              }`}
            >
              Leer sílabo PDF / Imagen (IA)
            </button>
          </div>
        )}

        {tab === "syllabus" && mode === "create" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs text-[var(--text-muted)]">Ciclo destino:</label>
              <select
                value={cycle}
                onChange={(e) => setCycle(e.target.value)}
                className="nv-input text-xs py-1.5"
              >
                {cycles.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1.5 ml-auto">
                {COURSE_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setColor(col)}
                    className={`w-5 h-5 rounded-full transition-transform ${
                      color === col ? "scale-125 ring-2 ring-offset-2 ring-[var(--accent)]" : ""
                    }`}
                    style={{ backgroundColor: col }}
                    aria-label={`Color ${col}`}
                  />
                ))}
              </div>
            </div>
            <SyllabusImporter
              onApply={handleApplySyllabus}
              submitLabel="Crear curso desde sílabo"
            />
          </div>
        ) : (
          <form onSubmit={handleManualSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Nombre del curso *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Cálculo Integral"
                  className="nv-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Código
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="MAT204"
                  className="nv-input w-full uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Ciclo
                </label>
                <select
                  value={cycle}
                  onChange={(e) => setCycle(e.target.value)}
                  className="nv-input w-full"
                >
                  {cycles.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Créditos
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  step={0.5}
                  value={credits}
                  onChange={(e) => setCredits(e.target.value)}
                  className="nv-input w-full tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Nota mínima
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.1}
                  value={minPassingGrade}
                  onChange={(e) => setMinPassingGrade(e.target.value)}
                  className="nv-input w-full tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Nota objetivo
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.5}
                  value={targetGrade}
                  onChange={(e) => setTargetGrade(e.target.value)}
                  className="nv-input w-full tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Docente
                </label>
                <input
                  type="text"
                  value={professor}
                  onChange={(e) => setProfessor(e.target.value)}
                  placeholder="Dr. Carlos Mendoza"
                  className="nv-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Correo del docente
                </label>
                <input
                  type="email"
                  value={professorEmail}
                  onChange={(e) => setProfessorEmail(e.target.value)}
                  placeholder="docente@universidad.edu.pe"
                  className="nv-input w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Enlace Aula Virtual / Classroom
                </label>
                <input
                  type="url"
                  value={classroomUrl}
                  onChange={(e) => setClassroomUrl(e.target.value)}
                  placeholder="https://classroom.google.com/..."
                  className="nv-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Fecha de inicio de ciclo
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="nv-input w-full tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Fórmula de evaluación
              </label>
              <input
                type="text"
                value={formulaText}
                onChange={(e) => setFormulaText(e.target.value)}
                placeholder="PF = (EP + EF + PP)/3"
                className="nv-input w-full font-mono-num text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--text-muted)]">Color:</span>
                {COURSE_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setColor(col)}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      color === col ? "scale-115 ring-2 ring-offset-2 ring-[var(--accent)]" : ""
                    }`}
                    style={{ backgroundColor: col }}
                    aria-label={`Color ${col}`}
                  />
                ))}
              </div>
              {mode === "edit" && (
                <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={closed}
                    onChange={(e) => setClosed(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  Curso cerrado (incluir en promedio cerrado)
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--border)]">
              {mode === "edit" && initialCourse && onDelete ? (
                confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onDelete(initialCourse.id)}
                      className="px-4 py-2 rounded-full text-xs font-semibold bg-[var(--danger)] text-white"
                    >
                      Confirmar eliminación
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="nv-btn-secondary px-3 py-2 text-xs"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="px-3.5 py-2 rounded-full text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Eliminar curso
                  </button>
                )
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button type="button" onClick={onClose} className="nv-btn-secondary px-4 py-2 text-sm">
                  Cancelar
                </button>
                <button type="submit" className="nv-btn-primary px-5 py-2 text-sm">
                  {mode === "create" ? "Crear curso" : "Guardar cambios"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
