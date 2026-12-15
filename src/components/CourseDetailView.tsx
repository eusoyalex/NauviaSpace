import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Check,
  Copy,
  ExternalLink,
  Layers,
  Calculator,
  BookOpen,
  FileText,
  Upload,
  Timer,
  RefreshCw,
  ListTodo,
  Video,
  Pencil,
  RotateCcw,
  CheckSquare,
  Square,
  Sparkles,
  Headphones,
} from "lucide-react";
import type { Course, Evaluation, ParsedSyllabus, TopicItem } from "../types";
import {
  assignTopicBlocksByExams,
  calculateCourseStats,
  calculateMinimumNeeded,
  clampGrade,
  getEvaluationProgress,
  getEvaluationScore,
  sortEvaluationsChronologically,
} from "../utils/academic";
import { parseFormulaBlockToEvaluations } from "../utils/syllabusParser";
import { formatShortDate, sanitizeExternalUrl, uid } from "../utils/helpers";
import { SyllabusImporter } from "./SyllabusImporter";

interface CourseDetailViewProps {
  course: Course;
  onBack: () => void;
  onUpdateCourse: (updated: Course) => void;
  onEditCourse: () => void;
  onStartPomodoro: (label: string, courseId: string) => void;
  onOpenFocusMode?: (courseId: string) => void;
  onSendTopicsToTasks: (course: Course, topics: TopicItem[]) => void;
  onSyncExamsFromSyllabus: (course: Course, parsed: ParsedSyllabus) => void;
}

type CourseTab = "notas" | "simulador" | "temas" | "apuntes" | "silabo";

export const CourseDetailView: React.FC<CourseDetailViewProps> = ({
  course,
  onBack,
  onUpdateCourse,
  onEditCourse,
  onStartPomodoro,
  onOpenFocusMode,
  onSendTopicsToTasks,
  onSyncExamsFromSyllabus,
}) => {
  const [activeTab, setActiveTab] = useState<CourseTab>("notas");
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Add evaluation form
  const [showAddEval, setShowAddEval] = useState(false);
  const [newEvalCode, setNewEvalCode] = useState("");
  const [newEvalName, setNewEvalName] = useState("");
  const [newEvalWeight, setNewEvalWeight] = useState("20");
  const [newEvalWeek, setNewEvalWeek] = useState("8");
  const [newEvalDate, setNewEvalDate] = useState("");
  const [newEvalSusti, setNewEvalSusti] = useState(false);

  // Formula-to-evaluations quick builder
  const [showFormulaEditor, setShowFormulaEditor] = useState(false);
  const [formulaDraft, setFormulaDraft] = useState(course.formulaText || "");
  const [formulaFeedback, setFormulaFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Expanded checklist/sub-grade UI
  const [newChecklistText, setNewChecklistText] = useState<Record<string, string>>({});
  const [newSubName, setNewSubName] = useState<Record<string, string>>({});

  // Simulator state (does NOT alter real grades)
  const [simEvalScores, setSimEvalScores] = useState<Record<string, number | null>>({});
  const [simSubScores, setSimSubScores] = useState<Record<string, number | null>>({});

  // Topics state
  const [topicSearch, setTopicSearch] = useState("");
  const [topicBlockFilter, setTopicBlockFilter] = useState("Todos");
  const [newTopicWeek, setNewTopicWeek] = useState("1");
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [newTopicVideo, setNewTopicVideo] = useState("");
  const [sentTasksFeedback, setSentTasksFeedback] = useState<string | null>(null);

  // Resources state
  const [newBiblio, setNewBiblio] = useState("");
  const [newVideoTitle, setNewVideoTitle] = useState("");
  const [newVideoUrl, setNewVideoUrl] = useState("");

  const stats = useMemo(() => calculateCourseStats(course), [course]);
  const sortedEvals = useMemo(() => sortEvaluationsChronologically(course.evaluations), [course.evaluations]);

  const minToPass = useMemo(
    () => calculateMinimumNeeded(course, course.minPassingGrade),
    [course]
  );
  const minToTarget = useMemo(
    () => calculateMinimumNeeded(course, course.targetGrade),
    [course]
  );

  const simStats = useMemo(
    () =>
      calculateCourseStats(course, {
        evalScores: simEvalScores,
        subScores: simSubScores,
      }),
    [course, simEvalScores, simSubScores]
  );

  const blocks = useMemo(() => {
    const set = new Set<string>();
    course.topics.forEach((t) => set.add(t.block || "General"));
    return ["Todos", ...Array.from(set)];
  }, [course.topics]);

  const filteredTopics = useMemo(() => {
    return [...course.topics]
      .sort((a, b) => a.week - b.week)
      .filter((t) => {
        if (topicBlockFilter !== "Todos" && t.block !== topicBlockFilter) return false;
        if (topicSearch.trim()) {
          const q = topicSearch.toLowerCase();
          return (
            t.title.toLowerCase().includes(q) ||
            (t.weekLabel || "").toLowerCase().includes(q) ||
            t.block.toLowerCase().includes(q)
          );
        }
        return true;
      });
  }, [course.topics, topicBlockFilter, topicSearch]);

  const updateEval = (evalId: string, updater: (ev: Evaluation) => Evaluation) => {
    onUpdateCourse({
      ...course,
      evaluations: course.evaluations.map((ev) => (ev.id === evalId ? updater(ev) : ev)),
    });
  };

  const handleAddEvaluation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvalName.trim()) return;
    const ev: Evaluation = {
      id: uid("ev"),
      code: (newEvalCode.trim() || newEvalName.trim().slice(0, 3)).toUpperCase(),
      name: newEvalName.trim(),
      weight: Math.max(0, Math.min(100, Number(newEvalWeight) || 10)),
      score: null,
      week: Number(newEvalWeek) || undefined,
      date: newEvalDate || undefined,
      replaceableBySusti: newEvalSusti,
      checklist: [],
    };
    onUpdateCourse({ ...course, evaluations: [...course.evaluations, ev] });
    setNewEvalCode("");
    setNewEvalName("");
    setNewEvalWeight("20");
    setNewEvalDate("");
    setShowAddEval(false);
  };

  const handleRebuildFromFormula = (e: React.FormEvent) => {
    e.preventDefault();
    const text = formulaDraft.trim();
    if (!text) return;
    const parsed = parseFormulaBlockToEvaluations(text, undefined, course.startDate);
    if (!parsed.confident || parsed.evaluations.length < 2) {
      setFormulaFeedback({
        type: "err",
        text: "No se detectaron pesos que sumen 100%. Ejemplo válido: PF = (0.30*EP) + (0.30*EF) + (0.30*EC) + (0.10*AEU) o PF = (EP+EF+PP)/3.",
      });
      return;
    }

    const existingByCode = new Map(
      course.evaluations.map((ev) => [ev.code.toUpperCase(), ev] as const)
    );

    const rebuilt: Evaluation[] = parsed.evaluations.map((ev) => {
      const prev = existingByCode.get(ev.code.toUpperCase());
      const isGroup = Boolean(ev.isGroup || (ev.subGrades && ev.subGrades.length > 0));
      return {
        id: prev?.id || uid("ev"),
        code: ev.code || "EV",
        name: ev.name || ev.code || "Evaluación",
        weight: Number(ev.weight) || 0,
        score: isGroup ? null : (prev?.score ?? null),
        week: ev.week ?? prev?.week,
        date: ev.date ?? prev?.date,
        isGroup,
        dropLowest: Boolean(ev.dropLowest),
        replaceableBySusti: ev.replaceableBySusti ?? (ev.code === "EP" || ev.code === "EF"),
        subGrades: isGroup
          ? (ev.subGrades ?? []).map((sg) => {
              const prevSub = prev?.subGrades?.find(
                (ps) => ps.name.toUpperCase() === sg.name.toUpperCase()
              );
              return {
                id: prevSub?.id || uid("sg"),
                name: sg.name,
                score: prevSub?.score ?? null,
                week: sg.week ?? prevSub?.week,
                weight: sg.weight,
              };
            })
          : undefined,
        checklist: prev?.checklist ?? [],
      };
    });

    onUpdateCourse({
      ...course,
      formulaText: parsed.formulaText || text,
      minPassingGrade: parsed.minPassingGrade ?? course.minPassingGrade,
      evaluations: rebuilt,
      topics: assignTopicBlocksByExams(course.topics, rebuilt),
    });
    setFormulaFeedback({
      type: "ok",
      text: `Fórmula aplicada: ${rebuilt.length} evaluaciones exactas (suma 100%).`,
    });
    setTimeout(() => {
      setShowFormulaEditor(false);
      setFormulaFeedback(null);
    }, 1600);
  };

  const handleSplitIntoGroup = (ev: Evaluation) => {
    if (ev.isGroup) {
      const currentAvg = getEvaluationScore(ev);
      updateEval(ev.id, (item) => ({
        ...item,
        isGroup: false,
        score: currentAvg,
        subGrades: undefined,
      }));
    } else {
      updateEval(ev.id, (item) => ({
        ...item,
        isGroup: true,
        dropLowest: item.dropLowest ?? false,
        subGrades: [
          { id: uid("sg"), name: `${item.code}1`, score: item.score },
          { id: uid("sg"), name: `${item.code}2`, score: null },
          { id: uid("sg"), name: `${item.code}3`, score: null },
        ],
      }));
    }
  };

  const handleAddSubGrade = (evalId: string) => {
    const label = (newSubName[evalId] || "").trim();
    updateEval(evalId, (ev) => {
      const existing = ev.subGrades ?? [];
      return {
        ...ev,
        isGroup: true,
        subGrades: [
          ...existing,
          { id: uid("sg"), name: label || `${ev.code}${existing.length + 1}`, score: null },
        ],
      };
    });
    setNewSubName((prev) => ({ ...prev, [evalId]: "" }));
  };

  const handleAddChecklist = (evalId: string) => {
    const text = (newChecklistText[evalId] || "").trim();
    if (!text) return;
    updateEval(evalId, (ev) => ({
      ...ev,
      checklist: [...(ev.checklist ?? []), { id: uid("ck"), text, done: false }],
    }));
    setNewChecklistText((prev) => ({ ...prev, [evalId]: "" }));
  };

  const handleCopyEmail = async () => {
    if (!course.professorEmail) return;
    try {
      await navigator.clipboard.writeText(course.professorEmail);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleReorganizeTopics = () => {
    const updatedTopics = assignTopicBlocksByExams(course.topics, course.evaluations);
    onUpdateCourse({ ...course, topics: updatedTopics });
    setTopicBlockFilter("Todos");
  };

  const handleAddTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopicTitle.trim()) return;
    const wk = Math.max(1, Math.min(18, Number(newTopicWeek) || 1));
    const nextTopic: TopicItem = {
      id: uid("tp"),
      week: wk,
      weekLabel: `Semana ${String(wk).padStart(2, "0")}`,
      title: newTopicTitle.trim(),
      block: "General",
      done: false,
      videoUrl: newTopicVideo.trim() || undefined,
    };
    const allTopics = assignTopicBlocksByExams([...course.topics, nextTopic], course.evaluations);
    onUpdateCourse({ ...course, topics: allTopics });
    setNewTopicTitle("");
    setNewTopicVideo("");
  };

  const handleApplySyllabusToCourse = (parsed: ParsedSyllabus, syncExams: boolean) => {
    const evals: Evaluation[] = (parsed.evaluations ?? []).map((ev) => ({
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
      evals.length > 0 ? evals : course.evaluations
    );

    const updated: Course = {
      ...course,
      name: parsed.name?.trim() || course.name,
      code: parsed.code?.trim().toUpperCase() || course.code,
      credits: Number(parsed.credits) || course.credits,
      minPassingGrade: Number(parsed.minPassingGrade) || course.minPassingGrade,
      professor: parsed.professor || course.professor,
      professorEmail: parsed.professorEmail || course.professorEmail,
      startDate: parsed.startDate || course.startDate,
      formulaText: parsed.formulaText || course.formulaText,
      evaluations: evals.length > 0 ? evals : course.evaluations,
      topics: topics.length > 0 ? topics : course.topics,
      videos: [...course.videos, ...(parsed.videos ?? []).filter((nv) => !course.videos.some((cv) => cv.url === nv.url))],
      bibliography: [
        ...course.bibliography,
        ...(parsed.bibliography ?? []).filter((b) => !course.bibliography.includes(b)),
      ],
      schedule:
        parsed.schedule && parsed.schedule.length > 0
          ? parsed.schedule.map((s) => ({
              id: uid("sch"),
              day: s.day || 1,
              start: s.start || "08:00",
              end: s.end || "10:00",
              room: s.room,
              type: s.type,
            }))
          : course.schedule,
    };

    onUpdateCourse(updated);
    if (syncExams) {
      onSyncExamsFromSyllabus(updated, parsed);
    }
    setActiveTab("notas");
  };

  const riskBadgeStyle =
    stats.risk === "En camino"
      ? "bg-[var(--success-bg)] text-[var(--success)]"
      : stats.risk === "Atención"
      ? "bg-[var(--warning-bg)] text-[var(--warning)]"
      : "bg-[var(--danger-bg)] text-[var(--danger)]";

  const safeClassroom = sanitizeExternalUrl(course.classroomUrl);
  const displayAvg = stats.withSustiAverage ?? stats.finalClosedAverage ?? stats.projectedAverage;
  const maxAllowedAbsences = Math.max(
    0,
    Math.floor((course.attendance.totalPlanned || 32) * (1 - (course.attendance.minPercent || 70) / 100))
  );

  return (
    <div className="space-y-6">
      {/* Top breadcrumb & Course Header */}
      <div className="nv-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="nv-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Volver a Mis Cursos
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${riskBadgeStyle}`}>
              {stats.risk}
            </span>
            {onOpenFocusMode && (
              <button
                type="button"
                onClick={() => onOpenFocusMode(course.id)}
                className="nv-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Headphones className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                Modo Estudio
              </button>
            )}
            <button
              type="button"
              onClick={onEditCourse}
              className="nv-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5" />
              Editar curso
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: course.color }}
              />
              <span className="font-semibold text-[var(--text)]">{course.code}</span>
              <span>·</span>
              <span>Ciclo {course.cycle}</span>
              <span>·</span>
              <span className="tabular-nums">{course.credits} créditos</span>
              <span>·</span>
              <span className="tabular-nums">Mínima {course.minPassingGrade}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{course.name}</h1>
            {course.formulaText && (
              <p className="text-xs text-[var(--text-muted)] font-mono-num">
                {course.formulaText}
              </p>
            )}
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <div className="text-left lg:text-right min-w-[190px] space-y-1.5">
              <p className="text-xs text-[var(--text-muted)]">
                {stats.isComplete ? "Promedio final" : "Promedio proyectado"}
              </p>
              <p className="text-3xl font-bold font-mono-num tracking-tight leading-none">
                {displayAvg !== null ? displayAvg.toFixed(2) : "—"}
                <span className="text-sm font-normal text-[var(--text-soft)]"> / 20</span>
              </p>
              <div className="h-1.5 w-full rounded-full bg-[var(--surface-alt)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(0, stats.gradedWeight))}%`,
                    backgroundColor: course.color,
                  }}
                />
              </div>
              <p className="text-[11px] text-[var(--text-soft)] tabular-nums">
                Evaluado: {stats.gradedWeight.toFixed(0)}% · Acumulado: {stats.earnedPoints.toFixed(2)} pts
              </p>
            </div>
          </div>
        </div>

        {/* 5 Course Tabs */}
        <div className="pt-3 border-t border-[var(--border)] overflow-x-auto">
          <div className="nv-segmented">
            {(
              [
                { id: "notas", label: "Notas", icon: Layers },
                { id: "simulador", label: "Simulador", icon: Calculator },
                { id: "temas", label: `Temas (${course.topics.filter((t) => t.done).length}/${course.topics.length})`, icon: BookOpen },
                { id: "apuntes", label: "Apuntes y Recursos", icon: FileText },
                { id: "silabo", label: "Sílabo", icon: Upload },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 nv-seg-btn ${
                    active ? "nv-seg-btn-active" : ""
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TAB 1: NOTAS */}
      {activeTab === "notas" && (
        <div className="nv-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Evaluaciones ordenadas cronológicamente</h2>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                Suma de pesos actual: {stats.totalWeight}% {Math.abs(stats.totalWeight - 100) > 0.5 ? "(se normaliza automáticamente a 100%)" : "(exacto)"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormulaDraft(course.formulaText || "");
                  setFormulaFeedback(null);
                  setShowFormulaEditor((s) => !s);
                }}
                className="nv-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Aplicar desde fórmula
              </button>
              <button
                type="button"
                onClick={() => setShowAddEval((s) => !s)}
                className="nv-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar evaluación
              </button>
            </div>
          </div>

          {showFormulaEditor && (
            <form onSubmit={handleRebuildFromFormula} className="nv-subpanel p-4 space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold">
                  Pega o escribe la fórmula exacta del sílabo
                </label>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Soporta decimales con coma/espacio, porcentajes, divisores y sub-fórmulas anidadas (en 1 o varias líneas).
                </p>
              </div>
              <textarea
                value={formulaDraft}
                onChange={(e) => setFormulaDraft(e.target.value)}
                rows={3}
                placeholder={"Promedio Final = (EP+EF+PP)/3\nPP* = 0.8*(ΣPC+ΣEC)/4 + 0.2*TEU\nSe elimina la menor nota"}
                className="nv-textarea w-full text-xs font-mono-num"
              />
              {formulaFeedback && (
                <p
                  className={`text-xs font-medium ${
                    formulaFeedback.type === "ok" ? "text-[var(--success)]" : "text-[var(--danger)]"
                  }`}
                >
                  {formulaFeedback.text}
                </p>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFormulaEditor(false)}
                  className="nv-btn-secondary px-3.5 py-1.5 text-xs"
                >
                  Cancelar
                </button>
                <button type="submit" className="nv-btn-primary px-4 py-1.5 text-xs">
                  Generar evaluaciones exactas
                </button>
              </div>
            </form>
          )}

          {showAddEval && (
            <form onSubmit={handleAddEvaluation} className="nv-subpanel p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Sigla</label>
                <input
                  value={newEvalCode}
                  onChange={(e) => setNewEvalCode(e.target.value)}
                  placeholder="PC1"
                  className="nv-input w-full text-xs uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Nombre *</label>
                <input
                  required
                  value={newEvalName}
                  onChange={(e) => setNewEvalName(e.target.value)}
                  placeholder="Práctica Calificada 1"
                  className="nv-input w-full text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Peso (%)</label>
                <input
                  type="number"
                  step={0.5}
                  min={0}
                  max={100}
                  value={newEvalWeight}
                  onChange={(e) => setNewEvalWeight(e.target.value)}
                  className="nv-input w-full text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Semana</label>
                <input
                  type="number"
                  min={1}
                  max={18}
                  value={newEvalWeek}
                  onChange={(e) => setNewEvalWeek(e.target.value)}
                  className="nv-input w-full text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Fecha</label>
                <input
                  type="date"
                  value={newEvalDate}
                  onChange={(e) => setNewEvalDate(e.target.value)}
                  className="nv-input w-full text-xs tabular-nums"
                />
              </div>
              <div className="sm:col-span-6 flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newEvalSusti}
                    onChange={(e) => setNewEvalSusti(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  Reemplazable por examen sustitutorio
                </label>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setShowAddEval(false)} className="nv-btn-secondary px-3.5 py-1.5 text-xs">
                    Cancelar
                  </button>
                  <button type="submit" className="nv-btn-primary px-4 py-1.5 text-xs">
                    Guardar evaluación
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="divide-y divide-[var(--border)]">
            {sortedEvals.map((ev) => {
              const prog = getEvaluationProgress(ev);
              const effective = prog.score;
              const subGrades = ev.subGrades ?? [];
              const droppedSubId = prog.droppedSubId;
              const evaluatedWeightHere = Math.round(ev.weight * prog.gradedFraction * 100) / 100;

              return (
                <div key={ev.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm">{ev.name}</span>
                        <span className="text-xs text-[var(--text-muted)] font-mono-num">
                          {ev.code} · {ev.weight}%
                        </span>
                        {ev.week && (
                          <span className="text-xs text-[var(--text-soft)]">· Sem {ev.week}</span>
                        )}
                        {ev.date && (
                          <span className="text-xs text-[var(--text-soft)]">· {formatShortDate(ev.date)}</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => handleSplitIntoGroup(ev)}
                          className="text-[var(--accent-text)] hover:underline font-medium"
                        >
                          {ev.isGroup ? "Convertir a nota simple" : "Dividir en sub-notas"}
                        </button>
                        <label className="inline-flex items-center gap-1.5 text-[var(--text-muted)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(ev.replaceableBySusti)}
                            onChange={(e) =>
                              updateEval(ev.id, (item) => ({
                                ...item,
                                replaceableBySusti: e.target.checked,
                              }))
                            }
                            className="accent-[var(--accent)]"
                          />
                          Aplica Susti
                        </label>
                        {ev.isGroup && (
                          <label className="inline-flex items-center gap-1.5 text-[var(--text-muted)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(ev.dropLowest)}
                              onChange={(e) =>
                                updateEval(ev.id, (item) => ({
                                  ...item,
                                  dropLowest: e.target.checked,
                                }))
                              }
                              className="accent-[var(--accent)]"
                            />
                            Eliminar la nota más baja
                          </label>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {ev.isGroup ? (
                        <div className="px-4 py-2 rounded-full bg-[var(--surface-alt)] text-sm font-bold font-mono-num">
                          {effective !== null ? effective.toFixed(2) : "—"}
                        </div>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          max={20}
                          step={0.1}
                          placeholder="0–20"
                          value={ev.score === null ? "" : ev.score}
                          onChange={(e) => {
                            const val = e.target.value === "" ? null : clampGrade(Number(e.target.value));
                            updateEval(ev.id, (item) => ({ ...item, score: val }));
                          }}
                          className="nv-input w-24 text-center font-mono-num font-semibold"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCourse({
                            ...course,
                            evaluations: course.evaluations.filter((x) => x.id !== ev.id),
                          })
                        }
                        aria-label={`Eliminar ${ev.name}`}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-soft)] hover:text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Sub-grades group */}
                  {ev.isGroup && (
                    <div className="nv-subpanel p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                        <span className="tabular-nums">
                          {prog.scoredCount}/{prog.totalSubs} registradas ·{" "}
                          <strong className="text-[var(--text)]">
                            {evaluatedWeightHere}% de {ev.weight}%
                          </strong>{" "}
                          evaluado
                        </span>
                        {ev.dropLowest && prog.totalSubs > 1 && (
                          <span>
                            {droppedSubId
                              ? `Menor eliminada (promedia ${prog.countingSlots} mejores)`
                              : `Se elimina la menor al completar las ${prog.totalSubs} notas`}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {subGrades.map((sg) => {
                          const isDropped = droppedSubId === sg.id;
                          return (
                            <div
                              key={sg.id}
                              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--surface)] border border-[var(--border)] ${
                                isDropped ? "opacity-55 line-through" : ""
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-medium truncate">{sg.name}</p>
                                {isDropped && (
                                  <p className="text-[10px] text-[var(--warning)] no-underline">Eliminada</p>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={20}
                                  step={0.1}
                                  placeholder="—"
                                  value={sg.score === null ? "" : sg.score}
                                  onChange={(e) => {
                                    const val =
                                      e.target.value === "" ? null : clampGrade(Number(e.target.value));
                                    updateEval(ev.id, (item) => ({
                                      ...item,
                                      subGrades: (item.subGrades ?? []).map((sub) =>
                                        sub.id === sg.id ? { ...sub, score: val } : sub
                                      ),
                                    }));
                                  }}
                                  className="nv-input w-16 py-1 px-2 text-center text-xs font-mono-num"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateEval(ev.id, (item) => ({
                                      ...item,
                                      subGrades: (item.subGrades ?? []).filter((sub) => sub.id !== sg.id),
                                    }))
                                  }
                                  className="text-[var(--text-soft)] hover:text-[var(--danger)]"
                                  aria-label={`Quitar ${sg.name}`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={newSubName[ev.id] ?? ""}
                          onChange={(e) =>
                            setNewSubName((prev) => ({ ...prev, [ev.id]: e.target.value }))
                          }
                          placeholder={`Nueva sub-nota (ej. ${ev.code}${subGrades.length + 1})`}
                          className="nv-input text-xs py-1.5 flex-1 max-w-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddSubGrade(ev.id)}
                          className="nv-btn-secondary px-3.5 py-1.5 text-xs"
                        >
                          + Sub-nota
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Deliverables / Criteria Checklist per evaluation */}
                  <div className="pl-2 space-y-1.5">
                    {(ev.checklist ?? []).map((ck) => (
                      <div key={ck.id} className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            updateEval(ev.id, (item) => ({
                              ...item,
                              checklist: (item.checklist ?? []).map((c) =>
                                c.id === ck.id ? { ...c, done: !c.done } : c
                              ),
                            }))
                          }
                          className="flex items-center gap-2 text-left min-w-0"
                        >
                          {ck.done ? (
                            <CheckSquare className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-[var(--text-soft)] shrink-0" />
                          )}
                          <span className={ck.done ? "line-through text-[var(--text-soft)]" : "text-[var(--text-muted)]"}>
                            {ck.text}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateEval(ev.id, (item) => ({
                              ...item,
                              checklist: (item.checklist ?? []).filter((c) => c.id !== ck.id),
                            }))
                          }
                          className="text-[var(--text-soft)] hover:text-[var(--danger)]"
                          aria-label="Eliminar criterio"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    <div className="flex items-center gap-2 pt-0.5">
                      <input
                        type="text"
                        value={newChecklistText[ev.id] ?? ""}
                        onChange={(e) =>
                          setNewChecklistText((prev) => ({ ...prev, [ev.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddChecklist(ev.id);
                          }
                        }}
                        placeholder="+ Añadir criterio o entregable para esta evaluación..."
                        className="bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-soft)] border-b border-[var(--border)] focus:border-[var(--accent)] outline-none py-1 flex-1 max-w-md"
                      />
                      {(newChecklistText[ev.id] || "").trim() && (
                        <button
                          type="button"
                          onClick={() => handleAddChecklist(ev.id)}
                          className="text-xs font-semibold text-[var(--accent-text)]"
                        >
                          Añadir
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: SIMULADOR (2 tarjetas ovaladas) */}
      {activeTab === "simulador" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Apartado 1: Mínimo para aprobar */}
          <div className="nv-card p-6 space-y-5">
            <div>
              <p className="text-xs font-semibold text-[var(--accent-text)]">Apartado 1</p>
              <h2 className="text-xl font-bold mt-0.5">Mínimo para aprobar</h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Cálculo exacto según pesos pendientes para llegar a {course.minPassingGrade} (aprobatoria) y a tu meta de {course.targetGrade}.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="nv-subpanel p-4">
                <p className="text-xs text-[var(--text-muted)]">Para aprobar ({course.minPassingGrade})</p>
                <p className="text-2xl font-bold font-mono-num mt-1">
                  {minToPass.alreadyReached
                    ? "¡Aprobado!"
                    : minToPass.pendingWeight > 0
                    ? minToPass.uniformNeeded <= 20
                      ? minToPass.uniformNeeded.toFixed(2)
                      : "> 20 (Susti)"
                    : "Cerrado"}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Promedio mínimo en el {minToPass.pendingWeight.toFixed(0)}% restante
                </p>
              </div>
              <div className="nv-subpanel p-4">
                <p className="text-xs text-[var(--text-muted)]">Para tu meta ({course.targetGrade})</p>
                <p className="text-2xl font-bold font-mono-num mt-1">
                  {minToTarget.alreadyReached
                    ? "¡Meta lograda!"
                    : minToTarget.pendingWeight > 0
                    ? minToTarget.uniformNeeded <= 20
                      ? minToTarget.uniformNeeded.toFixed(2)
                      : "Inalcanzable"
                    : "Cerrado"}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Acumulado actual: {stats.earnedPoints.toFixed(2)} pts
                </p>
              </div>
            </div>

            {minToPass.perEvaluation.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--text)]">
                  Detalle por evaluación pendiente
                </p>
                <div className="divide-y divide-[var(--border)] nv-subpanel px-4">
                  {minToPass.perEvaluation.map((item) => (
                    <div key={item.evalId} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold">
                          {item.code} · {item.name}
                        </p>
                        <p className="text-[var(--text-muted)]">Peso normalizado: {item.weight}%</p>
                      </div>
                      <div className="text-right font-mono-num">
                        <p className="font-bold text-sm">
                          {item.neededAssumingProjected <= 20
                            ? `${Math.max(0, item.neededAssumingProjected).toFixed(2)}`
                            : "> 20.00"}
                        </p>
                        <p className="text-[11px] text-[var(--text-soft)]">
                          si mantienes ritmo
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">
                Todas las evaluaciones ya tienen nota registrada.
              </p>
            )}

            {minToPass.sustiNeededToPass !== null && (
              <div className="nv-subpanel p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold">Cálculo con Sustitutorio</p>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Reemplazando «{minToPass.sustiTargetEval}» para asegurar {course.minPassingGrade}
                  </p>
                </div>
                <span className="text-lg font-bold font-mono-num text-[var(--accent-text)]">
                  {minToPass.sustiNeededToPass <= 20
                    ? `${minToPass.sustiNeededToPass.toFixed(2)}`
                    : "> 20"}
                </span>
              </div>
            )}
          </div>

          {/* Apartado 2: Simulador libre */}
          <div className="nv-card p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[var(--accent-text)]">Apartado 2</p>
                <h2 className="text-xl font-bold mt-0.5">Simulador libre</h2>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Prueba notas hipotéticas (incluso en sub-notas) sin alterar tus notas reales.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSimEvalScores({});
                  setSimSubScores({});
                }}
                className="nv-btn-secondary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reiniciar
              </button>
            </div>

            <div className="nv-subpanel p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Promedio simulado</p>
                <p className="text-3xl font-bold font-mono-num">
                  {(simStats.finalClosedAverage ?? simStats.projectedAverage ?? 0).toFixed(2)}
                </p>
              </div>
              <div className="text-right text-xs space-y-1">
                <span
                  className={`inline-block px-3 py-1 rounded-full font-semibold ${
                    (simStats.finalClosedAverage ?? simStats.projectedAverage ?? 0) >= course.minPassingGrade
                      ? "bg-[var(--success-bg)] text-[var(--success)]"
                      : "bg-[var(--danger-bg)] text-[var(--danger)]"
                  }`}
                >
                  {(simStats.finalClosedAverage ?? simStats.projectedAverage ?? 0) >= course.minPassingGrade
                    ? "Aprueba el curso"
                    : "Bajo la mínima"}
                </span>
                <p className="text-[var(--text-muted)] tabular-nums">
                  Evaluado simulado: {simStats.gradedWeight.toFixed(0)}%
                </p>
              </div>
            </div>

            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {sortedEvals.map((ev) => {
                if (ev.isGroup && ev.subGrades && ev.subGrades.length > 0) {
                  const groupProg = getEvaluationProgress(ev, {
                    evalScores: simEvalScores,
                    subScores: simSubScores,
                  });
                  const groupSim = groupProg.score;
                  return (
                    <div key={ev.id} className="nv-subpanel p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">
                          {ev.code} · {ev.name} ({ev.weight}%)
                          {ev.dropLowest ? " · Elimina menor" : ""}
                        </span>
                        <span className="font-mono-num font-bold">
                          {groupSim !== null ? groupSim.toFixed(2) : "—"}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {ev.subGrades.map((sg) => {
                          const currentVal = Object.prototype.hasOwnProperty.call(simSubScores, sg.id)
                            ? simSubScores[sg.id]
                            : sg.score;
                          const isSimDropped = groupProg.droppedSubId === sg.id;
                          return (
                            <div
                              key={sg.id}
                              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] ${
                                isSimDropped ? "opacity-55 line-through" : ""
                              }`}
                            >
                              <span className="text-xs truncate">{sg.name}</span>
                              <input
                                type="number"
                                min={0}
                                max={20}
                                step={0.5}
                                placeholder="—"
                                value={currentVal === null || currentVal === undefined ? "" : currentVal}
                                onChange={(e) => {
                                  const v = e.target.value === "" ? null : clampGrade(Number(e.target.value));
                                  setSimSubScores((prev) => ({ ...prev, [sg.id]: v }));
                                }}
                                className="nv-input w-14 py-1 px-1.5 text-center text-xs font-mono-num"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                const currentVal = Object.prototype.hasOwnProperty.call(simEvalScores, ev.id)
                  ? simEvalScores[ev.id]
                  : ev.score;
                return (
                  <div
                    key={ev.id}
                    className="nv-subpanel px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">
                        {ev.code} · {ev.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Peso {ev.weight}% {ev.score !== null ? `· Real: ${ev.score}` : "· Pendiente"}
                      </p>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      step={0.5}
                      placeholder="0–20"
                      value={currentVal === null || currentVal === undefined ? "" : currentVal}
                      onChange={(e) => {
                        const v = e.target.value === "" ? null : clampGrade(Number(e.target.value));
                        setSimEvalScores((prev) => ({ ...prev, [ev.id]: v }));
                      }}
                      className="nv-input w-20 text-center text-xs font-mono-num font-semibold"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TEMAS */}
      {activeTab === "temas" && (
        <div className="nv-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={topicSearch}
              onChange={(e) => setTopicSearch(e.target.value)}
              placeholder="Buscar tema o semana..."
              className="nv-input flex-1 min-w-[200px] max-w-sm"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleReorganizeTopics}
                className="nv-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reorganizar por exámenes
              </button>
              <button
                type="button"
                onClick={() => {
                  const pending = filteredTopics.filter((t) => !t.done);
                  if (pending.length === 0) return;
                  onSendTopicsToTasks(course, pending);
                  setSentTasksFeedback(`${pending.length} tema(s) enviados a Tareas.`);
                  setTimeout(() => setSentTasksFeedback(null), 2600);
                }}
                className="nv-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ListTodo className="w-3.5 h-3.5" />
                Pasar pendientes a Tareas
              </button>
            </div>
          </div>

          {sentTasksFeedback && (
            <div className="px-4 py-2.5 rounded-2xl text-xs font-medium bg-[var(--success-bg)] text-[var(--success)]">
              {sentTasksFeedback}
            </div>
          )}

          {/* Exam block filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {blocks.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setTopicBlockFilter(b)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  topicBlockFilter === b
                    ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "bg-[var(--surface-alt)] text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {b}
              </button>
            ))}
          </div>

          {/* Add Topic quick form */}
          <form onSubmit={handleAddTopic} className="nv-subpanel p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="number"
              min={1}
              max={18}
              value={newTopicWeek}
              onChange={(e) => setNewTopicWeek(e.target.value)}
              placeholder="Sem"
              className="nv-input sm:col-span-2 text-xs tabular-nums"
            />
            <input
              type="text"
              value={newTopicTitle}
              onChange={(e) => setNewTopicTitle(e.target.value)}
              placeholder="Nuevo tema del sílabo..."
              className="nv-input sm:col-span-5 text-xs"
            />
            <input
              type="url"
              value={newTopicVideo}
              onChange={(e) => setNewTopicVideo(e.target.value)}
              placeholder="Link de YouTube (opcional)"
              className="nv-input sm:col-span-3 text-xs"
            />
            <button type="submit" className="nv-btn-primary sm:col-span-2 py-2 text-xs">
              + Añadir tema
            </button>
          </form>

          {filteredTopics.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-6 text-center">
              No hay temas registrados con ese filtro. Puedes añadirlos manualmente o importar tu sílabo.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {filteredTopics.map((topic) => {
                const safeVid = sanitizeExternalUrl(topic.videoUrl);
                return (
                  <div
                    key={topic.id}
                    className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCourse({
                            ...course,
                            topics: course.topics.map((t) =>
                              t.id === topic.id ? { ...t, done: !t.done } : t
                            ),
                          })
                        }
                        className="mt-0.5 text-[var(--accent)]"
                        aria-label={`Marcar ${topic.title}`}
                      >
                        {topic.done ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--text-soft)]" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <p className={`text-sm font-medium ${topic.done ? "line-through text-[var(--text-soft)]" : ""}`}>
                          {topic.title}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] mt-0.5">
                          {topic.weekLabel || `Semana ${String(topic.week).padStart(2, "0")}`} · {topic.block}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {safeVid && (
                        <a
                          href={safeVid}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="nv-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1"
                        >
                          <Video className="w-3.5 h-3.5 text-[var(--danger)]" />
                          Video
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onStartPomodoro(`${course.code}: ${topic.title}`, course.id)}
                        className="nv-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1"
                      >
                        <Timer className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                        Pomodoro
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCourse({
                            ...course,
                            topics: course.topics.filter((t) => t.id !== topic.id),
                          })
                        }
                        className="p-1.5 rounded-full text-[var(--text-soft)] hover:text-[var(--danger)]"
                        aria-label="Eliminar tema"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: APUNTES Y RECURSOS */}
      {activeTab === "apuntes" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="nv-card p-6 lg:col-span-2 space-y-3">
            <h2 className="text-lg font-bold">Bloc de apuntes y fórmulas clave</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Guardado automáticamente en tu dispositivo y buscable con Ctrl+K.
            </p>
            <textarea
              value={course.notes}
              onChange={(e) => onUpdateCourse({ ...course, notes: e.target.value })}
              rows={11}
              placeholder="Anota fórmulas, teoremas clave, observaciones del docente o tips para el parcial/final..."
              className="nv-textarea w-full leading-relaxed"
            />
          </div>

          <div className="space-y-5">
            <div className="nv-card p-5 space-y-3">
              <h3 className="text-sm font-bold">Docente y Aula Virtual</h3>
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-sm">{course.professor || "Sin docente registrado"}</p>
                {course.professorEmail && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[var(--text-muted)] truncate">{course.professorEmail}</span>
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      className="nv-btn-secondary px-3 py-1 text-xs inline-flex items-center gap-1 shrink-0"
                    >
                      {copiedEmail ? <Check className="w-3 h-3 text-[var(--success)]" /> : <Copy className="w-3 h-3" />}
                      {copiedEmail ? "Copiado" : "Copiar"}
                    </button>
                  </div>
                )}
              </div>
              {safeClassroom && (
                <a
                  href={safeClassroom}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nv-btn-primary w-full py-2.5 text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir Aula Virtual / Classroom
                </a>
              )}
            </div>

            {/* Videos */}
            <div className="nv-card p-5 space-y-3">
              <h3 className="text-sm font-bold">Videos detectados ({course.videos.length})</h3>
              <div className="space-y-2">
                {course.videos.map((v, i) => {
                  const safe = sanitizeExternalUrl(v.url);
                  return (
                    <div key={i} className="flex items-center justify-between gap-2 text-xs">
                      {safe ? (
                        <a
                          href={safe}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--accent-text)] hover:underline truncate flex items-center gap-1.5"
                        >
                          <Video className="w-3.5 h-3.5 shrink-0" />
                          {v.title}
                        </a>
                      ) : (
                        <span className="text-[var(--text-muted)] truncate">{v.title}</span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCourse({
                            ...course,
                            videos: course.videos.filter((_, idx) => idx !== i),
                          })
                        }
                        className="text-[var(--text-soft)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                <input
                  value={newVideoTitle}
                  onChange={(e) => setNewVideoTitle(e.target.value)}
                  placeholder="Título del video"
                  className="nv-input w-full text-xs py-1.5"
                />
                <div className="flex gap-2">
                  <input
                    value={newVideoUrl}
                    onChange={(e) => setNewVideoUrl(e.target.value)}
                    placeholder="https://youtube.com/..."
                    className="nv-input flex-1 text-xs py-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newVideoUrl.trim()) return;
                      onUpdateCourse({
                        ...course,
                        videos: [
                          ...course.videos,
                          { title: newVideoTitle.trim() || "Video de apoyo", url: newVideoUrl.trim() },
                        ],
                      });
                      setNewVideoTitle("");
                      setNewVideoUrl("");
                    }}
                    className="nv-btn-secondary px-3 py-1.5 text-xs"
                  >
                    Añadir
                  </button>
                </div>
              </div>
            </div>

            {/* Bibliography */}
            <div className="nv-card p-5 space-y-3">
              <h3 className="text-sm font-bold">Bibliografía ({course.bibliography.length})</h3>
              <ul className="space-y-2 text-xs text-[var(--text-muted)]">
                {course.bibliography.map((b, i) => (
                  <li key={i} className="flex items-start justify-between gap-2">
                    <span>{b}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCourse({
                          ...course,
                          bibliography: course.bibliography.filter((_, idx) => idx !== i),
                        })
                      }
                      className="text-[var(--text-soft)] hover:text-[var(--danger)] shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex gap-2 pt-1">
                <input
                  value={newBiblio}
                  onChange={(e) => setNewBiblio(e.target.value)}
                  placeholder="Autor, libro o referencia..."
                  className="nv-input flex-1 text-xs py-1.5"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newBiblio.trim()) return;
                    onUpdateCourse({
                      ...course,
                      bibliography: [...course.bibliography, newBiblio.trim()],
                    });
                    setNewBiblio("");
                  }}
                  className="nv-btn-secondary px-3 py-1.5 text-xs"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SÍLABO */}
      {activeTab === "silabo" && (
        <div className="nv-card p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold">Importar o actualizar desde Sílabo</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Sube el PDF o imagen de tu sílabo para revisar la vista previa antes de aplicar cambios al curso.
            </p>
          </div>
          <SyllabusImporter
            onApply={handleApplySyllabusToCourse}
            submitLabel="Aplicar vista previa a este curso"
          />
        </div>
      )}

      {/* BOTTOM COURSE PANEL: Asistencia, Nota objetivo, Sustitutorio */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Asistencia */}
        <div className="nv-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Asistencia</h3>
            <span
              className={`text-sm font-bold font-mono-num ${
                stats.attendancePercent < (course.attendance.minPercent || 70)
                  ? "text-[var(--danger)]"
                  : stats.attendancePercent <= (course.attendance.minPercent || 70) + 6
                  ? "text-[var(--warning)]"
                  : "text-[var(--success)]"
              }`}
            >
              {stats.attendancePercent}%
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-[var(--surface-alt)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${stats.attendancePercent}%`,
                backgroundColor:
                  stats.attendancePercent < (course.attendance.minPercent || 70)
                    ? "var(--danger)"
                    : "var(--accent)",
              }}
            />
          </div>

          <p className="text-xs text-[var(--text-muted)] tabular-nums">
            Asistencias: {course.attendance.attended} · Faltas: {course.attendance.absences} / máx. {maxAllowedAbsences} (límite {course.attendance.minPercent || 70}%)
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                onUpdateCourse({
                  ...course,
                  attendance: { ...course.attendance, absences: course.attendance.absences + 1 },
                })
              }
              className="nv-btn-secondary px-3 py-1.5 text-xs"
            >
              +1 falta
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateCourse({
                  ...course,
                  attendance: {
                    ...course.attendance,
                    absences: Math.max(0, course.attendance.absences - 1),
                  },
                })
              }
              className="nv-btn-secondary px-3 py-1.5 text-xs"
            >
              -1 falta
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateCourse({
                  ...course,
                  attendance: {
                    ...course.attendance,
                    attended: course.attendance.attended + 1,
                    totalPlanned: Math.max(
                      course.attendance.totalPlanned,
                      course.attendance.attended + 1 + course.attendance.absences
                    ),
                  },
                })
              }
              className="nv-btn-primary px-3 py-1.5 text-xs"
            >
              +1 clase
            </button>
          </div>
        </div>

        {/* Nota objetivo */}
        <div className="nv-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Nota objetivo</h3>
            <span className="text-xs text-[var(--text-muted)]">Escala 0–20</span>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="number"
              min={0}
              max={20}
              step={0.5}
              value={course.targetGrade}
              onChange={(e) =>
                onUpdateCourse({ ...course, targetGrade: clampGrade(Number(e.target.value)) })
              }
              className="nv-input w-24 text-center font-mono-num font-bold text-base"
            />
            <div className="text-xs text-[var(--text-muted)]">
              {minToTarget.alreadyReached ? (
                <span className="text-[var(--success)] font-semibold">¡Objetivo ya asegurado!</span>
              ) : minToTarget.pendingWeight > 0 ? (
                <span>
                  Necesitas <strong className="text-[var(--text)] font-mono-num">{minToTarget.uniformNeeded.toFixed(2)}</strong> en el {minToTarget.pendingWeight.toFixed(0)}% restante
                </span>
              ) : (
                <span>Curso cerrado con {(displayAvg ?? 0).toFixed(2)}</span>
              )}
            </div>
          </div>
          <p className="text-xs text-[var(--text-soft)]">
            {stats.riskReason}
          </p>
        </div>

        {/* Sustitutorio */}
        <div className="nv-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              Sustitutorio
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">
              {stats.isComplete ? "Cálculo exacto" : "Proyectado"}
            </span>
          </div>
          {!stats.hasAnyGrade ? (
            <p className="text-xs text-[var(--text-muted)]">
              Registra al menos 1 nota en el curso para activar el cálculo del examen sustitutorio.
            </p>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.5}
                  placeholder="Nota Susti"
                  value={course.sustitutorioScore === null ? "" : course.sustitutorioScore}
                  onChange={(e) => {
                    const val = e.target.value === "" ? null : clampGrade(Number(e.target.value));
                    onUpdateCourse({ ...course, sustitutorioScore: val });
                  }}
                  className="nv-input w-28 text-center font-mono-num font-bold"
                />
                <div className="text-xs">
                  {stats.withSustiAverage !== null ? (
                    <>
                      <p className="font-semibold text-[var(--accent-text)] font-mono-num">
                        Nuevo promedio: {stats.withSustiAverage.toFixed(2)}
                      </p>
                      <p className="text-[var(--text-muted)]">
                        {stats.sustiReplacedEvalName
                          ? `Reemplaza a ${stats.sustiReplacedEvalName}`
                          : "No mejora ninguna nota elegible"}
                      </p>
                    </>
                  ) : (
                    <p className="text-[var(--text-muted)]">
                      Ingresa tu nota (o estimada) para ver el reemplazo óptimo.
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
