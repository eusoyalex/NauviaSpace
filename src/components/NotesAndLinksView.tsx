import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  ListChecks,
  Pencil,
  Pin,
  Plus,
  Search,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import type {
  DailyKitState,
  QuickLinkItem,
  QuickNoteItem,
  StudentSnippetItem,
} from "../types";
import { formatShortDate, sanitizeExternalUrl, todayISO, uid } from "../utils/helpers";
import { IconTile } from "./NavIcons";

interface NotesAndLinksViewProps {
  dailyKit: DailyKitState;
  onUpdateDailyKit: (next: DailyKitState) => void;
  onSendNoteToTodo: (text: string, note?: string) => void;
}

const NOTE_TAGS: Array<QuickNoteItem["tag"]> = ["General", "Universidad", "Trámites", "Ideas"];
const LINK_CATS: Array<QuickLinkItem["category"]> = ["Campus", "Estudio", "Recursos"];

export const NotesAndLinksView: React.FC<NotesAndLinksViewProps> = ({
  dailyKit,
  onUpdateDailyKit,
  onSendNoteToTodo,
}) => {
  const [activeTab, setActiveTab] = useState<"notas" | "accesos">("notas");

  // Notes state
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState<"Todas" | QuickNoteItem["tag"]>("Todas");
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteTag, setNoteTag] = useState<QuickNoteItem["tag"]>("Universidad");
  const [feedback, setFeedback] = useState<string | null>(null);

  // Quick links state
  const [linkLabel, setLinkLabel] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkCat, setLinkCat] = useState<QuickLinkItem["category"]>("Campus");

  // Student snippets state
  const [snipLabel, setSnipLabel] = useState("");
  const [snipValue, setSnipValue] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const notes = dailyKit.notes ?? [];
  const links = dailyKit.links ?? [];
  const snippets = dailyKit.studentSnippets ?? [];

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (tagFilter !== "Todas" && n.tag !== tagFilter) return false;
        if (q) {
          const hay = `${n.title} ${n.content} ${n.tag}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.updatedAt || "").localeCompare(a.updatedAt || "");
      });
  }, [notes, search, tagFilter]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2600);
  };

  const copyText = async (id: string, value: string, label?: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      if (label) showToast(`Copiado: ${label}`);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      showToast("No se pudo copiar al portapapeles.");
    }
  };

  const openEditNote = (note: QuickNoteItem) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNoteTag(note.tag);
    setShowNoteForm(true);
  };

  const resetNoteForm = () => {
    setEditingNoteId(null);
    setNoteTitle("");
    setNoteContent("");
    setNoteTag("Universidad");
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteContent.trim()) return;
    const today = todayISO();

    if (editingNoteId) {
      onUpdateDailyKit({
        ...dailyKit,
        notes: notes.map((n) =>
          n.id === editingNoteId
            ? {
                ...n,
                title: noteTitle.trim() || "Nota rápida",
                content: noteContent.trim(),
                tag: noteTag,
                updatedAt: today,
              }
            : n
        ),
      });
    } else {
      const next: QuickNoteItem = {
        id: uid("qn"),
        title: noteTitle.trim() || "Nota rápida",
        content: noteContent.trim(),
        tag: noteTag,
        pinned: false,
        updatedAt: today,
      };
      onUpdateDailyKit({
        ...dailyKit,
        notes: [next, ...notes],
      });
    }

    resetNoteForm();
    setShowNoteForm(false);
  };

  const togglePinNote = (id: string) => {
    onUpdateDailyKit({
      ...dailyKit,
      notes: notes.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)),
    });
  };

  const deleteNote = (id: string) => {
    onUpdateDailyKit({
      ...dailyKit,
      notes: notes.filter((n) => n.id !== id),
    });
  };

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkLabel.trim() || !linkUrl.trim()) return;
    const normalizedUrl = /^https?:\/\//i.test(linkUrl.trim())
      ? linkUrl.trim()
      : `https://${linkUrl.trim()}`;
    const safeUrl = sanitizeExternalUrl(normalizedUrl);
    if (!safeUrl) {
      showToast("Ingresa una URL válida (https://...).");
      return;
    }

    const next: QuickLinkItem = {
      id: uid("ql"),
      label: linkLabel.trim(),
      url: safeUrl,
      category: linkCat,
    };
    onUpdateDailyKit({
      ...dailyKit,
      links: [...links, next],
    });
    setLinkLabel("");
    setLinkUrl("");
  };

  const deleteLink = (id: string) => {
    onUpdateDailyKit({
      ...dailyKit,
      links: links.filter((l) => l.id !== id),
    });
  };

  const handleAddSnippet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!snipLabel.trim() || !snipValue.trim()) return;
    const next: StudentSnippetItem = {
      id: uid("sn"),
      label: snipLabel.trim(),
      value: snipValue.trim(),
    };
    onUpdateDailyKit({
      ...dailyKit,
      studentSnippets: [...snippets, next],
    });
    setSnipLabel("");
    setSnipValue("");
  };

  const deleteSnippet = (id: string) => {
    onUpdateDailyKit({
      ...dailyKit,
      studentSnippets: snippets.filter((s) => s.id !== id),
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Notas y Accesos</h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Bloc de bolsillo para apuntes sueltos, tus links diarios y datos de la U listos para copiar.
          </p>
        </div>

        {activeTab === "notas" && (
          <button
            type="button"
            onClick={() => {
              resetNoteForm();
              setShowNoteForm((v) => !v);
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {showNoteForm ? "Cerrar editor" : "Nueva nota"}
          </button>
        )}
      </div>

      {/* Segmented Switcher */}
      <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] max-w-md">
        <button
          type="button"
          onClick={() => setActiveTab("notas")}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
            activeTab === "notas"
              ? "bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs"
              : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)]"
          }`}
        >
          <StickyNote className="w-4 h-4 shrink-0" />
          <span>Notas rápidas</span>
          <span
            className={`text-[10px] font-mono-num px-1.5 py-0.5 rounded-md ${
              activeTab === "notas"
                ? "bg-white/20 text-[var(--accent-fg)]"
                : "bg-[var(--surface-alt)] text-[var(--text-muted)]"
            }`}
          >
            {notes.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("accesos")}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
            activeTab === "accesos"
              ? "bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs"
              : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)]"
          }`}
        >
          <Link2 className="w-4 h-4 shrink-0" />
          <span>Accesos y Datos U</span>
        </button>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] text-xs font-semibold flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* TAB 1: NOTAS RÁPIDAS */}
      {activeTab === "notas" && (
        <div className="space-y-4">
          {showNoteForm && (
            <form onSubmit={handleSaveNote} className="nv-card p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {editingNoteId ? "Editar nota" : "Apunte rápido"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    resetNoteForm();
                    setShowNoteForm(false);
                  }}
                  className="text-[var(--text-soft)] hover:text-[var(--text)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Título breve (ej. Contraseña Wi-Fi Lab, Datos de matrícula...)"
                  className="nv-input sm:col-span-2"
                />
                <select
                  value={noteTag}
                  onChange={(e) => setNoteTag(e.target.value as QuickNoteItem["tag"])}
                  className="nv-input"
                >
                  {NOTE_TAGS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                rows={4}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Escribe tu nota, lista o recordatorio rápido..."
                className="nv-input w-full resize-y text-sm"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetNoteForm();
                    setShowNoteForm(false);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs bg-[var(--surface-alt)] text-[var(--text-muted)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)]"
                >
                  {editingNoteId ? "Guardar cambios" : "Guardar nota"}
                </button>
              </div>
            </form>
          )}

          {/* Filter & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(["Todas", ...NOTE_TAGS] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTagFilter(t)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    tagFilter === t
                      ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                      : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[var(--text-soft)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar en mis notas..."
                className="nv-input w-full !pl-9 text-xs"
              />
            </div>
          </div>

          {filteredNotes.length === 0 ? (
            <div className="nv-card p-10 text-center space-y-2.5">
              <div className="flex justify-center">
                <IconTile tone="accent" size="md">
                  <StickyNote className="w-5 h-5" />
                </IconTile>
              </div>
              <p className="text-sm font-bold">No hay notas aquí</p>
              <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                Guarda datos rápidos, direcciones, claves o ideas del día a día sin perderlos en chats.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredNotes.map((note) => (
                <div
                  key={note.id}
                  className={`nv-card p-5 flex flex-col justify-between gap-3.5 ${
                    note.pinned ? "border-[var(--accent)]/40" : ""
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[var(--surface-alt)] text-[var(--text-muted)]">
                            {note.tag}
                          </span>
                          <span className="text-[10px] text-[var(--text-soft)] font-mono-num">
                            {formatShortDate(note.updatedAt)}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold mt-1.5">{note.title}</h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => togglePinNote(note.id)}
                        title={note.pinned ? "Desfijar nota" : "Fijar arriba"}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          note.pinned
                            ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                            : "text-[var(--text-soft)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)]"
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {note.content && (
                      <p className="text-xs text-[var(--text-muted)] whitespace-pre-line leading-relaxed">
                        {note.content}
                      </p>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSendNoteToTodo(note.title, note.content);
                        showToast(`Enviado a To-Do List: "${note.title}"`);
                      }}
                      className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                      Pasar a To-Do
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(note.id, `${note.title}\n${note.content}`.trim(), note.title)
                        }
                        title="Copiar nota"
                        className="p-1.5 rounded-lg text-[var(--text-soft)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)] cursor-pointer"
                      >
                        {copiedId === note.id ? (
                          <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditNote(note)}
                        title="Editar nota"
                        className="p-1.5 rounded-lg text-[var(--text-soft)] hover:text-[var(--text)] hover:bg-[var(--surface-alt)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteNote(note.id)}
                        title="Eliminar nota"
                        className="p-1.5 rounded-lg text-[var(--text-soft)] hover:text-[var(--danger)] hover:bg-[var(--surface-alt)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ACCESOS Y DATOS DE LA U */}
      {activeTab === "accesos" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Copyable Student Data Snippets */}
          <div className="lg:col-span-5 nv-card p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold">Mis Datos Rápidos (Copiar en 1 clic)</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Tu código de alumno, correo institucional o DNI siempre listos para formularios y asistencias.
              </p>
            </div>

            <div className="space-y-2">
              {snippets.map((sn) => {
                const isCopied = copiedId === sn.id;
                return (
                  <div
                    key={sn.id}
                    className="nv-subpanel p-3 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] text-[var(--text-soft)]">{sn.label}</p>
                      <p className="text-xs font-bold font-mono-num truncate mt-0.5">{sn.value}</p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void copyText(sn.id, sn.value, sn.label)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          isCopied
                            ? "bg-[var(--success-bg)] text-[var(--success)]"
                            : "bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)]"
                        }`}
                      >
                        {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {isCopied ? "Copiado" : "Copiar"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSnippet(sn.id)}
                        title="Eliminar dato"
                        className="p-1.5 rounded-lg text-[var(--text-soft)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddSnippet} className="pt-3 border-t border-[var(--border)] space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={snipLabel}
                  onChange={(e) => setSnipLabel(e.target.value)}
                  placeholder="Etiqueta (ej. Código U)"
                  className="nv-input text-xs !py-1.5"
                />
                <input
                  type="text"
                  value={snipValue}
                  onChange={(e) => setSnipValue(e.target.value)}
                  placeholder="Valor (ej. 20240182)"
                  className="nv-input text-xs !py-1.5 font-mono-num"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl text-xs font-semibold bg-[var(--surface-alt)] border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent-text)] transition-colors cursor-pointer"
              >
                + Guardar dato rápido
              </button>
            </form>
          </div>

          {/* Direct University Links */}
          <div className="lg:col-span-7 nv-card p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold">Accesos directos de la U</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Abre tu Aula Virtual, Intranet, Drive de apuntes o biblioteca en un clic.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {links.map((lk) => {
                const safeHref = sanitizeExternalUrl(lk.url);
                return (
                  <div
                    key={lk.id}
                    className="nv-subpanel p-3.5 flex items-center justify-between gap-2 group"
                  >
                    <a
                      href={safeHref || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 min-w-0 flex-1 hover:text-[var(--accent-text)] transition-colors"
                    >
                      <IconTile tone="accent" size="sm">
                        <ExternalLink className="w-3.5 h-3.5" />
                      </IconTile>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{lk.label}</p>
                        <p className="text-[10px] text-[var(--text-soft)] truncate">
                          {lk.category} · {lk.url.replace(/^https?:\/\//i, "")}
                        </p>
                      </div>
                    </a>

                    <button
                      type="button"
                      onClick={() => deleteLink(lk.id)}
                      title="Quitar acceso"
                      className="p-1.5 rounded-lg text-[var(--text-soft)] hover:text-[var(--danger)] shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddLink} className="pt-3 border-t border-[var(--border)] space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder="Nombre (ej. Intranet SUM)"
                  className="nv-input text-xs !py-1.5"
                />
                <input
                  type="text"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="nv-input text-xs !py-1.5"
                />
                <select
                  value={linkCat}
                  onChange={(e) => setLinkCat(e.target.value as QuickLinkItem["category"])}
                  className="nv-input text-xs !py-1.5"
                >
                  {LINK_CATS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar acceso directo
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
