import React, { useEffect, useState } from "react";
import {
  Sparkles,
  Brain,
  HelpCircle,
  Layers,
  FileText,
  Send,
  Loader2,
  CheckCircle2,
  XCircle,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import type { Course } from "../types";

export type StudyTutorMode = "explain" | "quiz" | "flashcards" | "summary";

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface FlashcardItem {
  front: string;
  back: string;
}

interface StudyTutorResult {
  mode: StudyTutorMode;
  model: string;
  title: string;
  summary: string;
  keyPoints: string[];
  example: string;
  examTips: string[];
  quiz: QuizQuestion[];
  flashcards: FlashcardItem[];
}

interface StudyTutorPanelProps {
  activeCourse: Course | null;
  focusedTopic: string;
  externalRequest?: { mode: StudyTutorMode; topic?: string; nonce: number } | null;
}

const MODE_CARDS: Array<{
  id: StudyTutorMode;
  label: string;
  hint: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: "explain", label: "Explicar tema", hint: "Concepto + ejemplo", icon: Brain },
  { id: "quiz", label: "Mini Quiz", hint: "4 preguntas", icon: HelpCircle },
  { id: "flashcards", label: "Flashcards", hint: "5 tarjetas", icon: Layers },
  { id: "summary", label: "Ficha repaso", hint: "Síntesis clave", icon: FileText },
];

export const StudyTutorPanel: React.FC<StudyTutorPanelProps> = ({
  activeCourse,
  focusedTopic,
  externalRequest,
}) => {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeMode, setActiveMode] = useState<StudyTutorMode>("explain");
  const [result, setResult] = useState<StudyTutorResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Interactive Quiz state
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});

  // Interactive Flashcard state
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  const runTutor = async (mode: StudyTutorMode, overrideTopic?: string, customQuestion?: string) => {
    setLoading(true);
    setError(null);
    setActiveMode(mode);
    setSelectedAnswers({});
    setCardIndex(0);
    setCardFlipped(false);

    const pendingTopics = activeCourse
      ? activeCourse.topics.filter((t) => !t.done).map((t) => t.title)
      : [];

    const notesSource = activeCourse?.notes || "";
    const targetTopic = (overrideTopic ?? focusedTopic).trim();
    const targetQuestion = (customQuestion ?? question).trim();

    try {
      const res = await fetch("/api/study-tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          courseName: activeCourse?.name || "",
          courseCode: activeCourse?.code || "",
          topic: targetTopic,
          pendingTopics,
          notes: notesSource,
          question: targetQuestion,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          typeof json?.error === "string"
            ? json.error
            : `Error ${res.status} al consultar el Tutor IA.`
        );
        return;
      }

      if (json?.data) {
        setResult(json.data as StudyTutorResult);
        if (customQuestion) setQuestion("");
      } else {
        setError("Respuesta inesperada del Tutor IA.");
      }
    } catch {
      setError("No se pudo conectar con el servidor de Tutor IA.");
    } finally {
      setLoading(false);
    }
  };

  // Triggered when student clicks "Explicar" or "Quiz" directly on a syllabus topic
  useEffect(() => {
    if (!externalRequest || externalRequest.nonce === 0) return;
    void runTutor(externalRequest.mode, externalRequest.topic, "");
  }, [externalRequest?.nonce]);

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || loading) return;
    void runTutor("explain", focusedTopic, question.trim());
  };

  const quizAnsweredCount = Object.keys(selectedAnswers).length;
  const quizScore = result?.quiz.reduce((acc, q, idx) => {
    return acc + (selectedAnswers[idx] === q.correctIndex ? 1 : 0);
  }, 0) ?? 0;

  const currentCard = result?.flashcards?.[cardIndex];

  return (
    <div className="flex-1 flex flex-col pt-4 space-y-4 overflow-y-auto min-h-0">
      {/* Quick 4-Mode Action Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {MODE_CARDS.map((card) => {
          const Icon = card.icon;
          const isCurrent = result?.mode === card.id || (loading && activeMode === card.id);
          return (
            <button
              key={card.id}
              type="button"
              disabled={loading}
              onClick={() => void runTutor(card.id)}
              className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer disabled:opacity-60 ${
                isCurrent
                  ? "bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent-text)]"
                  : "bg-[var(--surface-alt)] border-[var(--border)] hover:border-[var(--accent)]/40 text-[var(--text)]"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11px] font-bold truncate">{card.label}</span>
              </div>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5 truncate">{card.hint}</p>
            </button>
          );
        })}
      </div>

      {/* Free-text Question Input */}
      <form onSubmit={handleAskSubmit} className="flex items-center gap-2">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={
            activeCourse
              ? `Pregunta una duda de ${activeCourse.code}...`
              : "Pregunta cualquier duda o concepto que estés estudiando..."
          }
          className="nv-input flex-1 text-xs py-2"
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="nv-btn-primary h-9 px-3.5 text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          Enviar
        </button>
      </form>

      {/* Error State */}
      {error && (
        <div className="p-3.5 rounded-2xl bg-[var(--danger-bg)] text-[var(--danger)] text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="leading-snug">{error}</p>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="py-10 text-center space-y-2.5">
          <Loader2 className="w-6 h-6 mx-auto text-[var(--accent-text)] animate-spin" />
          <p className="text-xs font-semibold text-[var(--text)]">
            {activeMode === "quiz"
              ? "Preparando mini quiz de práctica..."
              : activeMode === "flashcards"
              ? "Generando flashcards de repaso..."
              : activeMode === "summary"
              ? "Sintetizando tus apuntes..."
              : "Preparando explicación clara..."}
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Usando contexto de {activeCourse ? activeCourse.name : "tu sesión actual"}
          </p>
        </div>
      )}

      {/* Empty Initial State */}
      {!loading && !result && !error && (
        <div className="py-8 px-4 text-center space-y-2 rounded-2xl bg-[var(--surface-alt)]/50 border border-dashed border-[var(--border)]">
          <Sparkles className="w-6 h-6 mx-auto text-[var(--accent-text)]" />
          <p className="text-xs font-bold text-[var(--text)]">Tutor IA listo para tu sesión</p>
          <p className="text-[11px] text-[var(--text-muted)] max-w-sm mx-auto leading-relaxed">
            Elige una acción arriba (explicación, mini quiz, flashcards o ficha de repaso) o escribe
            tu duda puntual sobre{" "}
            <span className="font-semibold text-[var(--text)]">
              {focusedTopic || activeCourse?.name || "lo que estás estudiando"}
            </span>
            .
          </p>
        </div>
      )}

      {/* Results Display */}
      {!loading && result && (
        <div className="space-y-4 pb-2">
          <div className="min-w-0">
            <p className="text-sm font-bold text-[var(--text)] leading-snug">{result.title}</p>
            {result.summary && (
              <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                {result.summary}
              </p>
            )}
          </div>

          {/* Interactive Quiz View */}
          {result.mode === "quiz" && result.quiz.length > 0 && (
            <div className="space-y-3">
              {quizAnsweredCount === result.quiz.length && (
                <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)] text-xs font-bold flex items-center justify-between">
                  <span>
                    Resultado: {quizScore} / {result.quiz.length} correctas
                  </span>
                  <button
                    type="button"
                    onClick={() => void runTutor("quiz")}
                    className="underline text-[11px] cursor-pointer"
                  >
                    Otro quiz
                  </button>
                </div>
              )}

              {result.quiz.map((q, qIdx) => {
                const chosen = selectedAnswers[qIdx];
                const isAnswered = chosen !== undefined;
                return (
                  <div
                    key={qIdx}
                    className="p-3.5 rounded-2xl bg-[var(--surface-alt)]/60 border border-[var(--border)] space-y-2.5"
                  >
                    <p className="text-xs font-semibold text-[var(--text)] leading-snug">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = optIdx === q.correctIndex;
                        const isChosen = chosen === optIdx;
                        let style =
                          "bg-[var(--surface)] border-[var(--border)] hover:border-[var(--accent)] text-[var(--text)]";
                        if (isAnswered) {
                          if (isCorrect) {
                            style =
                              "bg-[var(--success-bg)] border-[var(--success)]/40 text-[var(--success)] font-semibold";
                          } else if (isChosen && !isCorrect) {
                            style =
                              "bg-[var(--danger-bg)] border-[var(--danger)]/40 text-[var(--danger)]";
                          } else {
                            style = "bg-[var(--surface)] border-[var(--border)] opacity-60";
                          }
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={isAnswered}
                            onClick={() =>
                              setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                            }
                            className={`w-full px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-default ${style}`}
                          >
                            <span>{opt}</span>
                            {isAnswered && isCorrect && (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {isAnswered && isChosen && !isCorrect && (
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {isAnswered && q.explanation && (
                      <p className="text-[11px] text-[var(--text-muted)] pt-1 border-t border-[var(--border)] leading-snug">
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Interactive Flashcards View */}
          {result.mode === "flashcards" && currentCard && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setCardFlipped((f) => !f)}
                className="w-full min-h-[170px] p-6 rounded-2xl bg-[var(--surface-alt)] border border-[var(--border)] hover:border-[var(--accent)]/50 transition-all text-center flex flex-col items-center justify-center gap-3 cursor-pointer"
              >
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  {cardFlipped ? "Respuesta" : `Tarjeta ${cardIndex + 1} de ${result.flashcards.length}`}
                </span>
                <p className="text-sm font-semibold text-[var(--text)] leading-relaxed max-w-md">
                  {cardFlipped ? currentCard.back : currentCard.front}
                </p>
                <span className="text-[11px] text-[var(--text-soft)] inline-flex items-center gap-1">
                  <RotateCw className="w-3 h-3" />
                  Toca para {cardFlipped ? "ver la pregunta" : "ver la respuesta"}
                </span>
              </button>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={cardIndex === 0}
                  onClick={() => {
                    setCardIndex((i) => Math.max(0, i - 1));
                    setCardFlipped(false);
                  }}
                  className="nv-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Anterior
                </button>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">
                  {cardIndex + 1} / {result.flashcards.length}
                </span>
                <button
                  type="button"
                  disabled={cardIndex >= result.flashcards.length - 1}
                  onClick={() => {
                    setCardIndex((i) => Math.min(result.flashcards.length - 1, i + 1));
                    setCardFlipped(false);
                  }}
                  className="nv-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  Siguiente
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Explain / Summary Key Points, Example & Exam Tips */}
          {result.keyPoints.length > 0 && (
            <div className="p-4 rounded-2xl bg-[var(--surface-alt)]/60 border border-[var(--border)] space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-soft)]">
                Puntos clave
              </p>
              <ul className="space-y-1.5 text-xs text-[var(--text)] leading-relaxed">
                {result.keyPoints.map((pt, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] mt-1.5 shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.example && (
            <div className="p-4 rounded-2xl bg-[var(--accent-soft)]/50 border border-[var(--accent)]/20 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-text)]">
                Ejemplo aplicado
              </p>
              <p className="text-xs text-[var(--text)] leading-relaxed whitespace-pre-line">
                {result.example}
              </p>
            </div>
          )}

          {result.examTips.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-[var(--warning-bg)]/50 border border-[var(--border)] space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--warning)]">
                Tips para el examen
              </p>
              <ul className="space-y-1 text-xs text-[var(--text)] leading-snug">
                {result.examTips.map((tip, i) => (
                  <li key={i}>• {tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
