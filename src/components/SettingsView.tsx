import React, { useMemo, useRef, useState } from "react";
import {
  Download,
  Upload,
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  Palette,
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
  BellRing,
  BellOff,
  Volume2,
  VolumeX,
  SlidersHorizontal,
  LayoutGrid,
  ToggleLeft,
  HardDrive,
  GraduationCap,
  Sparkles,
  RotateCcw,
  Wrench,
  Eye,
  ListOrdered,
  Lock,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import type { User } from "firebase/auth";
import type {
  AppState,
  ReminderPreferences,
  ThemeId,
  TodayBlockId,
  TodayWidgetPrefs,
  ToggleableSectionId,
  WorkspaceConfig,
  WorkspaceFeatureFlags,
} from "../types";
import {
  decodeBase64UTF8,
  diffDaysISO,
  downloadTextFile,
  encodeBase64UTF8,
  formatShortDate,
  todayISO,
} from "../utils/helpers";
import {
  CLASS_LEAD_OPTIONS,
  getBrowserNotificationPermission,
  normalizeReminderPrefs,
  requestBrowserNotificationPermission,
  trySendBrowserNotification,
  type BrowserNotifPermission,
} from "../utils/reminders";
import {
  ACADEMIC_SECTION_CATALOG,
  ALL_TOGGLEABLE_SECTIONS,
  DAILY_SECTION_CATALOG,
  DEFAULT_TODAY_SECTION_ORDER,
  DEFAULT_WORKSPACE_FEATURES,
  isSectionEnabled,
  normalizeTodayOrder,
  normalizeTodayWidgets,
  normalizeWorkspaceConfig,
  TODAY_BLOCK_META_MAP,
} from "../utils/workspaceConfig";
import { IconTile, SectionDuotoneIcon, ThemeIcon } from "./NavIcons";

type SettingsTab = "sistema" | "secciones" | "opciones" | "datos";

export const THEMES: Array<{
  id: ThemeId;
  name: string;
  subtitle: string;
  mode: string;
  bg: string;
  card: string;
  text: string;
  accent: string;
}> = [
  {
    id: "nauvia",
    name: "Nauvia",
    subtitle: "Claro alabastro minimalista",
    mode: "Claro 1",
    bg: "#f4f5f7",
    card: "#ffffff",
    text: "#16171a",
    accent: "#0071e3",
  },
  {
    id: "papel",
    name: "Papel cálido",
    subtitle: "Efecto cuaderno de algodón y tinta",
    mode: "Efecto Papel",
    bg: "#f1e9da",
    card: "#fcf9f2",
    text: "#221f19",
    accent: "#1b6b48",
  },
  {
    id: "negro",
    name: "Negro",
    subtitle: "Grafito obsidiana de alto contraste",
    mode: "Oscuro 1",
    bg: "#0a0c11",
    card: "#131720",
    text: "#f3f6fb",
    accent: "#38bdf8",
  },
  {
    id: "azul",
    name: "Azul oscuro",
    subtitle: "Zafiro marino profundo",
    mode: "Oscuro 2",
    bg: "#071120",
    card: "#0e1c32",
    text: "#f2f7fd",
    accent: "#00d4ff",
  },
];

interface SettingsViewProps {
  state: AppState;
  cloudUser: User | null;
  cloudSyncStatus: "idle" | "syncing" | "synced" | "error";
  cloudError: string | null;
  onSignInGoogle: () => void;
  onSignOutCloud: () => void;
  onSyncNow: () => void;
  onChangeTheme: (theme: ThemeId) => void;
  onUpdateSettings: (patch: Partial<AppState["settings"]>) => void;
  onUpdateReminders: (patch: Partial<ReminderPreferences>) => void;
  onUpdateWorkspaceConfig: (next: WorkspaceConfig) => void;
  onUpdateTodayWidgets: (patch: Partial<TodayWidgetPrefs>) => void;
  onTestReminder: () => void;
  onReplaceState: (next: AppState) => void;
  onResetDemo: () => void;
}

const SwitchControl: React.FC<{
  checked: boolean;
  onChange: () => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onChange}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
      checked
        ? "bg-[var(--accent)] border-[var(--accent)]"
        : "bg-[var(--surface-alt)] border-[var(--border-strong)]"
    }`}
  >
    <span
      className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-150 ${
        checked ? "translate-x-[22px]" : "translate-x-[3px]"
      }`}
    />
  </button>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  cloudUser,
  cloudSyncStatus,
  cloudError,
  onSignInGoogle,
  onSignOutCloud,
  onSyncNow,
  onChangeTheme,
  onUpdateSettings,
  onUpdateReminders,
  onUpdateWorkspaceConfig,
  onUpdateTodayWidgets,
  onTestReminder,
  onReplaceState,
  onResetDemo,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>("sistema");
  const [base64Input, setBase64Input] = useState("");
  const [copiedB64, setCopiedB64] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [browserPerm, setBrowserPerm] = useState<BrowserNotifPermission>(() =>
    getBrowserNotificationPermission()
  );

  const reminderPrefs = normalizeReminderPrefs(state.dailyKit?.reminders);
  const workspaceConfig = useMemo(
    () => normalizeWorkspaceConfig(state.dailyKit?.workspaceConfig),
    [state.dailyKit?.workspaceConfig]
  );

  const disabledSet = useMemo(
    () => new Set<ToggleableSectionId>(workspaceConfig.disabledSections),
    [workspaceConfig.disabledSections]
  );

  const academicEnabledCount = ACADEMIC_SECTION_CATALOG.filter((s) => !disabledSet.has(s.id)).length;
  const dailyEnabledCount = DAILY_SECTION_CATALOG.filter((s) => !disabledSet.has(s.id)).length;
  const totalEnabledSections = academicEnabledCount + dailyEnabledCount;
  const totalToggleableSections = ALL_TOGGLEABLE_SECTIONS.length;

  const studyUnifiedEnabled =
    workspaceConfig.features.pomodoro || workspaceConfig.features.studyFocusMode;

  const activeFeatureCount = useMemo(() => {
    const f = workspaceConfig.features;
    const count = [
      f.pomodoro || f.studyFocusMode,
      f.examWeekMode,
      f.globalSearch,
      f.quickAddCourse,
      f.birthdayAlerts,
      f.backupAlerts,
      f.showSidebarCounters,
      state.settings.showSunday,
    ].filter(Boolean).length;
    return count;
  }, [workspaceConfig.features, state.settings.showSunday]);

  const toggleSection = (id: ToggleableSectionId) => {
    const nextDisabled = disabledSet.has(id)
      ? workspaceConfig.disabledSections.filter((x) => x !== id)
      : [...workspaceConfig.disabledSections, id];
    onUpdateWorkspaceConfig({
      ...workspaceConfig,
      disabledSections: nextDisabled,
    });
  };

  const toggleGroupSections = (group: "academico" | "vida") => {
    const groupIds = (
      group === "academico" ? ACADEMIC_SECTION_CATALOG : DAILY_SECTION_CATALOG
    ).map((s) => s.id);
    const anyEnabled = groupIds.some((id) => !disabledSet.has(id));
    const nextDisabledSet = new Set<ToggleableSectionId>(workspaceConfig.disabledSections);
    if (anyEnabled) {
      for (const id of groupIds) nextDisabledSet.add(id);
    } else {
      for (const id of groupIds) nextDisabledSet.delete(id);
    }
    onUpdateWorkspaceConfig({
      ...workspaceConfig,
      disabledSections: Array.from(nextDisabledSet),
    });
  };

  const applySectionPreset = (preset: "all" | "academico" | "vida" | "esencial") => {
    let nextDisabled: ToggleableSectionId[] = [];
    if (preset === "academico") {
      nextDisabled = DAILY_SECTION_CATALOG.map((s) => s.id);
    } else if (preset === "vida") {
      nextDisabled = ACADEMIC_SECTION_CATALOG.map((s) => s.id);
    } else if (preset === "esencial") {
      const keep = new Set<ToggleableSectionId>([
        "courses",
        "schedule",
        "tasks",
        "todos",
        "expenses",
      ]);
      nextDisabled = ALL_TOGGLEABLE_SECTIONS.filter((id) => !keep.has(id));
    }
    onUpdateWorkspaceConfig({
      ...workspaceConfig,
      disabledSections: nextDisabled,
    });
  };

  const toggleFeature = (key: keyof WorkspaceFeatureFlags) => {
    if (key === "pomodoro" || key === "studyFocusMode") {
      const nextVal = !(workspaceConfig.features.pomodoro || workspaceConfig.features.studyFocusMode);
      onUpdateWorkspaceConfig({
        ...workspaceConfig,
        features: {
          ...workspaceConfig.features,
          pomodoro: nextVal,
          studyFocusMode: nextVal,
        },
      });
      return;
    }
    onUpdateWorkspaceConfig({
      ...workspaceConfig,
      features: {
        ...workspaceConfig.features,
        [key]: !workspaceConfig.features[key],
      },
    });
  };

  const todayWidgets = useMemo(
    () => normalizeTodayWidgets(state.dailyKit?.todayWidgets),
    [state.dailyKit?.todayWidgets]
  );

  const todaySectionOrder = useMemo(
    () => normalizeTodayOrder(todayWidgets.sectionOrder),
    [todayWidgets.sectionOrder]
  );

  const isDefaultTodayOrder = useMemo(
    () =>
      todaySectionOrder.length === DEFAULT_TODAY_SECTION_ORDER.length &&
      todaySectionOrder.every((id, idx) => id === DEFAULT_TODAY_SECTION_ORDER[idx]),
    [todaySectionOrder]
  );

  const moveTodayBlockToPosition = (blockId: TodayBlockId, targetIndex: number) => {
    const currentIdx = todaySectionOrder.indexOf(blockId);
    if (currentIdx === -1) return;
    const clamped = Math.max(0, Math.min(todaySectionOrder.length - 1, targetIndex));
    if (clamped === currentIdx) return;
    const next = [...todaySectionOrder];
    const [moved] = next.splice(currentIdx, 1);
    next.splice(clamped, 0, moved);
    onUpdateTodayWidgets({ sectionOrder: next });
  };

  const resetTodayOrder = () => {
    onUpdateTodayWidgets({ sectionOrder: [...DEFAULT_TODAY_SECTION_ORDER] });
  };

  const getTodayBlockStatusNote = (id: TodayBlockId): string | null => {
    const meta = TODAY_BLOCK_META_MAP[id];
    const sectionDisabled = (() => {
      switch (id) {
        case "classes":
          return (
            !isSectionEnabled(workspaceConfig, "courses") &&
            !isSectionEnabled(workspaceConfig, "schedule")
          );
        case "sports":
          return !isSectionEnabled(workspaceConfig, "sports");
        case "tasks":
          return !isSectionEnabled(workspaceConfig, "tasks");
        case "exams":
          return !isSectionEnabled(workspaceConfig, "exams");
        case "todos":
          return !isSectionEnabled(workspaceConfig, "todos");
        case "goals":
          return !isSectionEnabled(workspaceConfig, "goals");
        case "routine":
          return (
            !isSectionEnabled(workspaceConfig, "health") &&
            !isSectionEnabled(workspaceConfig, "body")
          );
        case "birthdays":
          return !isSectionEnabled(workspaceConfig, "birthdays");
        default:
          return false;
      }
    })();

    if (sectionDisabled) return "Sección desactivada";
    if (!todayWidgets[meta.widgetKey]) return "Oculto en Resumen";
    return null;
  };

  const resetAllFeatures = () => {
    onUpdateWorkspaceConfig({
      ...workspaceConfig,
      features: { ...DEFAULT_WORKSPACE_FEATURES },
    });
    onUpdateSettings({ showSunday: false });
  };

  const handleEnableBrowserNotif = async () => {
    const res = await requestBrowserNotificationPermission();
    setBrowserPerm(res);
    if (res === "granted") {
      trySendBrowserNotification(
        "Recordatorios activos en Nauvia",
        `Te avisaremos ${reminderPrefs.classLeadMinutes} min antes de tus clases y entregas.`
      );
    }
  };

  const daysSinceBackup = state.settings.lastBackupAt
    ? diffDaysISO(state.settings.lastBackupAt, todayISO())
    : 999;

  const handleExportJSON = () => {
    const today = todayISO();
    const snapshot: AppState = {
      ...state,
      settings: { ...state.settings, lastBackupAt: today },
    };
    onUpdateSettings({ lastBackupAt: today });
    downloadTextFile(
      `nauvia-space-${today}.json`,
      JSON.stringify(snapshot, null, 2),
      "application/json;charset=utf-8"
    );
    setStatusMsg({ type: "ok", text: "Copia JSON exportada correctamente." });
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "")) as AppState;
        if (!parsed || !Array.isArray(parsed.courses) || !parsed.settings) {
          throw new Error("Estructura de respaldo inválida.");
        }
        onReplaceState({
          ...parsed,
          settings: { ...parsed.settings, lastBackupAt: todayISO() },
        });
        setStatusMsg({ type: "ok", text: "Respaldo JSON importado con éxito." });
      } catch {
        setStatusMsg({
          type: "err",
          text: "El archivo JSON no tiene un formato válido de Nauvia.",
        });
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleCopyBase64 = async () => {
    try {
      const today = todayISO();
      const snapshot: AppState = {
        ...state,
        settings: { ...state.settings, lastBackupAt: today },
      };
      const encoded = encodeBase64UTF8(JSON.stringify(snapshot));
      await navigator.clipboard.writeText(encoded);
      onUpdateSettings({ lastBackupAt: today });
      setCopiedB64(true);
      setStatusMsg({
        type: "ok",
        text: "Respaldo Base64 copiado al portapapeles. Pégalo en tu celular o PC.",
      });
      setTimeout(() => setCopiedB64(false), 2200);
    } catch {
      setStatusMsg({ type: "err", text: "No se pudo copiar al portapapeles." });
    }
  };

  const handleRestoreBase64 = () => {
    if (!base64Input.trim()) return;
    try {
      const decoded = decodeBase64UTF8(base64Input.trim());
      const parsed = JSON.parse(decoded) as AppState;
      if (!parsed || !Array.isArray(parsed.courses) || !parsed.settings) {
        throw new Error("Estructura inválida");
      }
      onReplaceState({
        ...parsed,
        settings: { ...parsed.settings, lastBackupAt: todayISO() },
      });
      setBase64Input("");
      setStatusMsg({ type: "ok", text: "Datos restaurados desde texto Base64." });
    } catch {
      setStatusMsg({
        type: "err",
        text: "Código Base64 inválido o incompleto. Verifica haber copiado todo el texto.",
      });
    }
  };

  const NAV_GROUPS: Array<{
    title: string;
    items: Array<{
      id: SettingsTab;
      label: string;
      subtitle: string;
      icon: React.ComponentType<{ className?: string }>;
    }>;
  }> = [
    {
      title: "Ajustes del sistema",
      items: [
        {
          id: "sistema",
          label: "Sistema y tema",
          subtitle: "Apariencia, notas y avisos",
          icon: SlidersHorizontal,
        },
        {
          id: "datos",
          label: "Cuenta y datos",
          subtitle: cloudUser ? "Nube activa · Respaldos" : "Respaldos JSON y Base64",
          icon: HardDrive,
        },
      ],
    },
    {
      title: "Espacio y módulos",
      items: [
        {
          id: "secciones",
          label: "Secciones",
          subtitle: `${totalEnabledSections} de ${totalToggleableSections} activas`,
          icon: LayoutGrid,
        },
        {
          id: "opciones",
          label: "Opciones",
          subtitle: `${activeFeatureCount} de 8 funciones`,
          icon: ToggleLeft,
        },
      ],
    },
  ];

  const TOOL_OPTION_ROWS: Array<{
    key: keyof WorkspaceFeatureFlags;
    title: string;
    description: string;
  }> = [
    {
      key: "pomodoro",
      title: "Cronómetro y Modo Estudio",
      description: "Muestra el cronómetro en la barra superior para abrir Modo Estudio y registrar horas.",
    },
    {
      key: "examWeekMode",
      title: "Selector Normal / Exámenes",
      description: "Habilita el cambio rápido a vista de Semana de Exámenes en Resumen de Hoy.",
    },
    {
      key: "globalSearch",
      title: "Buscador global (Ctrl + K)",
      description: "Activa el botón de búsqueda y el atajo de teclado para saltar a cualquier contenido.",
    },
    {
      key: "quickAddCourse",
      title: 'Acceso rápido "+ Nuevo curso"',
      description: "Muestra el botón principal de crear curso directamente en la barra superior.",
    },
  ];

  const INTERFACE_OPTION_ROWS: Array<{
    key: keyof WorkspaceFeatureFlags;
    title: string;
    description: string;
  }> = [
    {
      key: "birthdayAlerts",
      title: "Banner de cumpleaños cercanos",
      description: "Muestra el aviso superior cuando hay cumpleaños hoy o mañana.",
    },
    {
      key: "backupAlerts",
      title: "Recordatorio de copia local",
      description: "Avisa discretamente cada 7 días si no has conectado la nube ni exportado respaldo.",
    },
    {
      key: "showSidebarCounters",
      title: "Contadores en el menú lateral",
      description: "Muestra números de tareas, pendientes y cursos junto a cada sección del menú.",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Clean Page Header */}
      <div className="space-y-1 pb-1">
        <p className="text-xs font-medium text-[var(--text-muted)]">
          Personaliza tu espacio, módulos y respaldos
        </p>
        <h1 className="text-2xl sm:text-[32px] font-bold tracking-tight leading-tight">
          Configuración
        </h1>
      </div>

      {/* 2-Column Vertical Settings Shell (Linear / macOS / Notion style) */}
      <div className="grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)] gap-6 items-start">
        {/* Left Vertical Navigation Rail */}
        <aside
          className="nv-card p-3 lg:sticky lg:top-20 space-y-4"
          aria-label="Categorías de configuración"
        >
          {NAV_GROUPS.map((group, groupIdx) => (
            <div
              key={group.title}
              className={groupIdx > 0 ? "pt-3.5 border-t border-[var(--border)] space-y-1.5" : "space-y-1.5"}
            >
              <p className="px-2.5 text-[11px] font-semibold text-[var(--text-soft)]">
                {group.title}
              </p>
              <div
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1"
                role="tablist"
                aria-orientation="vertical"
              >
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full px-2.5 py-2.5 rounded-[11px] border text-left flex items-center gap-3 transition-all cursor-pointer ${
                        active
                          ? "bg-[var(--accent-soft)] border-[var(--accent)]/22 text-[var(--accent-text)]"
                          : "border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-[9px] border flex items-center justify-center shrink-0 transition-colors ${
                          active
                            ? "bg-[var(--surface)] border-[var(--accent)]/25 text-[var(--accent-text)]"
                            : "bg-[var(--surface-alt)] border-[var(--border)] text-[var(--text-muted)]"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[13.5px] leading-tight truncate ${
                            active ? "font-semibold text-[var(--accent-text)]" : "font-medium text-[var(--text)]"
                          }`}
                        >
                          {item.label}
                        </p>
                        <p className="text-[11px] text-[var(--text-soft)] font-mono-num truncate mt-0.5">
                          {item.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Right Active Panel */}
        <div className="min-w-0">
      {/* ===================================================================== */}
      {/* TAB 1: AJUSTES DEL SISTEMA (Apariencia, Preferencias, Recordatorios)  */}
      {/* ===================================================================== */}
      {activeTab === "sistema" && (
        <div className="space-y-6">
          {/* 4 Color Themes with Tactile Paper Swatch */}
          <section className="nv-card p-6 space-y-5">
            <div className="nv-section-head">
              <div className="flex items-center gap-3">
                <IconTile tone="accent" size="sm">
                  <Palette className="w-4 h-4" />
                </IconTile>
                <div>
                  <h2 className="text-base font-bold leading-tight">Apariencia y textura</h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Elige entre Nauvia minimalista, Papel cálido o dos modos oscuros de alto contraste.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {THEMES.map((t) => {
                const active = state.settings.theme === t.id;
                const isPaper = t.id === "papel";
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChangeTheme(t.id)}
                    className={`p-3.5 rounded-[14px] border-2 text-left transition-all cursor-pointer space-y-3 ${
                      isPaper ? "nv-paper-swatch" : ""
                    } ${
                      active
                        ? "border-[var(--accent)] ring-2 ring-[var(--accent-soft)]"
                        : "border-[var(--border)] hover:border-[var(--border-strong)]"
                    }`}
                    style={isPaper ? { color: t.text } : { backgroundColor: t.bg, color: t.text }}
                  >
                    <div
                      className="p-3 rounded-[10px] space-y-2.5 border"
                      style={{
                        backgroundColor: t.card,
                        borderColor: isPaper ? "rgba(94, 76, 48, 0.2)" : "rgba(128,128,128,0.22)",
                        boxShadow: isPaper
                          ? "0 3px 0 -2px rgba(244,237,223,0.9), 0 4px 0 -2px rgba(94,76,48,0.14)"
                          : undefined,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                          <ThemeIcon theme={t.id} className="w-3.5 h-3.5" />
                          <span style={isPaper ? { fontFamily: '"Fraunces", Georgia, serif' } : undefined}>
                            {t.name}
                          </span>
                        </span>
                        <span
                          className="text-[10px] font-bold tracking-tight"
                          style={{ color: t.accent }}
                        >
                          {active ? "Activo" : t.mode}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        <div className="h-1.5 rounded-full w-4/5 opacity-25" style={{ backgroundColor: t.text }} />
                        <div className="h-1.5 rounded-full w-1/2" style={{ backgroundColor: t.accent }} />
                      </div>
                    </div>

                    <div className="px-0.5 space-y-0.5">
                      <p className="text-[11px] font-semibold leading-snug">{t.subtitle}</p>
                      <p className="text-[10px] font-mono-num opacity-70">
                        {t.bg} · {t.accent}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Space & Academic Scale Preferences */}
          <section className="nv-card p-6 space-y-5">
            <div className="nv-section-head">
              <div className="flex items-center gap-3">
                <IconTile tone="neutral" size="sm">
                  <SlidersHorizontal className="w-4 h-4" />
                </IconTile>
                <div>
                  <h2 className="text-base font-bold leading-tight">Preferencias generales del Space</h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Identidad del espacio y parámetros académicos base (escala vigesimal 0–20).
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                  Nombre del Space
                </label>
                <input
                  value={state.settings.spaceName}
                  onChange={(e) => onUpdateSettings({ spaceName: e.target.value })}
                  className="nv-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                  Nota mínima aprobatoria (Perú: 10.5)
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.1}
                  value={state.settings.defaultMinGrade}
                  onChange={(e) =>
                    onUpdateSettings({
                      defaultMinGrade: Math.max(0, Math.min(20, Number(e.target.value) || 10.5)),
                    })
                  }
                  className="nv-input w-full font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                  Meta de promedio del ciclo
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.1}
                  value={state.settings.cycleGoalAverage}
                  onChange={(e) =>
                    onUpdateSettings({
                      cycleGoalAverage: Math.max(0, Math.min(20, Number(e.target.value) || 15)),
                    })
                  }
                  className="nv-input w-full font-mono-num"
                />
              </div>
            </div>
          </section>

          {/* Reminders: Classes, Exams, Tasks & Birthdays */}
          <section className="nv-card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconTile
                  tone={reminderPrefs.enabled ? "accent" : "neutral"}
                  size="sm"
                >
                  {reminderPrefs.enabled ? (
                    <BellRing className="w-4 h-4" />
                  ) : (
                    <BellOff className="w-4 h-4" />
                  )}
                </IconTile>
                <div>
                  <h2 className="text-base font-bold leading-tight">
                    Recordatorios de clase y entregas
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Avisos en pantalla y sonido suave antes de tus clases, exámenes y tareas.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onTestReminder}
                  className="nv-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <BellRing className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                  Probar aviso
                </button>
                <SwitchControl
                  checked={reminderPrefs.enabled}
                  onChange={() => onUpdateReminders({ enabled: !reminderPrefs.enabled })}
                  label="Activar o pausar recordatorios"
                />
              </div>
            </div>

            <div
              className={`space-y-4 ${
                !reminderPrefs.enabled ? "opacity-55 pointer-events-none" : ""
              }`}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="nv-subpanel p-4 space-y-2.5">
                  <p className="text-xs font-semibold">Anticipación antes de cada clase</p>
                  <div className="grid grid-cols-4 gap-2">
                    {CLASS_LEAD_OPTIONS.map((mins) => {
                      const active = reminderPrefs.classLeadMinutes === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => onUpdateReminders({ classLeadMinutes: mins })}
                          className={`py-2 rounded-[10px] text-xs font-semibold font-mono-num transition-colors cursor-pointer ${
                            active
                              ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                              : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                          }`}
                        >
                          {mins} min
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Usa el horario de tus cursos activos del ciclo seleccionado.
                  </p>
                </div>

                <div className="nv-subpanel p-4 space-y-2.5">
                  <p className="text-xs font-semibold">Sonido y notificaciones del navegador</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateReminders({ soundEnabled: !reminderPrefs.soundEnabled })}
                      className={`px-3 py-2 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                        reminderPrefs.soundEnabled
                          ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent-text)]"
                          : "bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)]"
                      }`}
                    >
                      {reminderPrefs.soundEnabled ? (
                        <Volume2 className="w-3.5 h-3.5" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5" />
                      )}
                      {reminderPrefs.soundEnabled ? "Sonido suave activo" : "Silenciado"}
                    </button>

                    {browserPerm === "default" && (
                      <button
                        type="button"
                        onClick={handleEnableBrowserNotif}
                        className="nv-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <BellRing className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                        Activar en navegador
                      </button>
                    )}

                    {browserPerm === "granted" && (
                      <span className="text-xs font-semibold text-[var(--success)] inline-flex items-center gap-1.5 px-1">
                        <Check className="w-3.5 h-3.5" />
                        Navegador autorizado
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {browserPerm === "denied" || browserPerm === "unsupported"
                      ? "Los avisos flotantes dentro de Nauvia siempre funcionarán aunque el navegador bloquee notificaciones."
                      : "Recibe alertas incluso si tienes otra pestaña abierta."}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] pt-2">
                {(
                  [
                    {
                      key: "examReminders",
                      label: "Exámenes próximos",
                      hint: "Avisa entre 24 y 48 horas antes de cada evaluación.",
                      value: reminderPrefs.examReminders,
                    },
                    {
                      key: "taskReminders",
                      label: "Entregas y tareas",
                      hint: "Notifica tareas que vencen hoy o están atrasadas.",
                      value: reminderPrefs.taskReminders,
                    },
                    {
                      key: "birthdayReminders",
                      label: "Cumpleaños",
                      hint: "Recuerda cumpleaños programados para hoy y mañana.",
                      value: reminderPrefs.birthdayReminders,
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold">{item.label}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{item.hint}</p>
                    </div>
                    <SwitchControl
                      checked={item.value}
                      onChange={() => onUpdateReminders({ [item.key]: !item.value })}
                      label={item.label}
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: SECCIONES (Selección independiente: Académico vs Vida diaria)  */}
      {/* ===================================================================== */}
      {activeTab === "secciones" && (
        <div className="space-y-5">
          {/* Top Summary & Quick Presets Bar */}
          <section className="nv-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <IconTile tone="accent" size="sm">
                <LayoutGrid className="w-4 h-4" />
              </IconTile>
              <div className="space-y-0.5">
                <h2 className="text-sm font-bold leading-tight">
                  Elige qué secciones usar en tu espacio
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  <span className="font-mono-num font-semibold text-[var(--text)]">
                    {totalEnabledSections} de {totalToggleableSections}
                  </span>{" "}
                  activas · Ocultar una sección la retira del menú, del buscador y de Resumen de Hoy sin borrar tus datos.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => applySectionPreset("all")}
                className="nv-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap"
              >
                Todo activo
              </button>
              <button
                type="button"
                onClick={() => applySectionPreset("academico")}
                className="nv-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap"
              >
                Solo Académico
              </button>
              <button
                type="button"
                onClick={() => applySectionPreset("vida")}
                className="nv-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap"
              >
                Solo Vida diaria
              </button>
              <button
                type="button"
                onClick={() => applySectionPreset("esencial")}
                className="nv-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap"
              >
                Modo Esencial
              </button>
            </div>
          </section>

          {/* Two Separated Columns: Académico & Vida diaria */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
            {/* BLOQUE ACADÉMICO */}
            <section className="nv-card p-6 space-y-4">
              <div className="nv-section-head">
                <div className="flex items-center gap-3 min-w-0">
                  <IconTile tone="accent" size="sm">
                    <GraduationCap className="w-4 h-4" />
                  </IconTile>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold leading-tight">Académico</h3>
                    <p className="text-xs text-[var(--text-muted)] font-mono-num">
                      {academicEnabledCount} de {ACADEMIC_SECTION_CATALOG.length} activas
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleGroupSections("academico")}
                  className="nv-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
                >
                  {academicEnabledCount > 0 ? "Desactivar grupo" : "Activar todo"}
                </button>
              </div>

              <div className="divide-y divide-[var(--border)]">
                {ACADEMIC_SECTION_CATALOG.map((item) => {
                  const enabled = !disabledSet.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className="py-3.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSection(item.id)}
                        className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <span
                          className={`w-8 h-8 rounded-[9px] border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                            enabled
                              ? "bg-[var(--accent-soft)] border-[var(--accent)]/18 text-[var(--accent-text)]"
                              : "bg-[var(--surface-alt)] border-[var(--border)] text-[var(--text-soft)] opacity-60"
                          }`}
                        >
                          <SectionDuotoneIcon
                            section={item.id}
                            active={enabled}
                            className="w-4 h-4"
                          />
                        </span>
                        <div className={`min-w-0 ${enabled ? "" : "opacity-60"}`}>
                          <p className="text-sm font-semibold leading-snug group-hover:text-[var(--accent-text)] transition-colors">
                            {item.label}
                          </p>
                          <p className="text-xs text-[var(--text-muted)] leading-relaxed mt-0.5">
                            {item.description}
                          </p>
                        </div>
                      </button>

                      <SwitchControl
                        checked={enabled}
                        onChange={() => toggleSection(item.id)}
                        label={`Activar sección ${item.label}`}
                      />
                    </div>
                  );
                })}
              </div>
            </section>

            {/* BLOQUE VIDA DIARIA */}
            <section className="nv-card p-6 space-y-4">
              <div className="nv-section-head">
                <div className="flex items-center gap-3 min-w-0">
                  <IconTile tone="success" size="sm">
                    <Sparkles className="w-4 h-4" />
                  </IconTile>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold leading-tight">Vida diaria</h3>
                    <p className="text-xs text-[var(--text-muted)] font-mono-num">
                      {dailyEnabledCount} de {DAILY_SECTION_CATALOG.length} activas
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleGroupSections("vida")}
                  className="nv-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
                >
                  {dailyEnabledCount > 0 ? "Desactivar grupo" : "Activar todo"}
                </button>
              </div>

              <div className="divide-y divide-[var(--border)]">
                {DAILY_SECTION_CATALOG.map((item) => {
                  const enabled = !disabledSet.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className="py-3.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSection(item.id)}
                        className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <span
                          className={`w-8 h-8 rounded-[9px] border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                            enabled
                              ? "bg-[var(--accent-soft)] border-[var(--accent)]/18 text-[var(--accent-text)]"
                              : "bg-[var(--surface-alt)] border-[var(--border)] text-[var(--text-soft)] opacity-60"
                          }`}
                        >
                          <SectionDuotoneIcon
                            section={item.id}
                            active={enabled}
                            className="w-4 h-4"
                          />
                        </span>
                        <div className={`min-w-0 ${enabled ? "" : "opacity-60"}`}>
                          <p className="text-sm font-semibold leading-snug group-hover:text-[var(--accent-text)] transition-colors">
                            {item.label}
                          </p>
                          <p className="text-xs text-[var(--text-muted)] leading-relaxed mt-0.5">
                            {item.description}
                          </p>
                        </div>
                      </button>

                      <SwitchControl
                        checked={enabled}
                        onChange={() => toggleSection(item.id)}
                        label={`Activar sección ${item.label}`}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <p className="text-xs text-[var(--text-soft)] px-1">
            Resumen de Hoy y Configuración permanecen siempre disponibles para mantener el control de tu espacio.
          </p>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: OPCIONES (Desactivar herramientas, barras y avisos)            */}
      {/* ===================================================================== */}
      {activeTab === "opciones" && (
        <div className="space-y-5">
          <section className="nv-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <IconTile tone="accent" size="sm">
                <ToggleLeft className="w-4 h-4" />
              </IconTile>
              <div className="space-y-0.5">
                <h2 className="text-sm font-bold leading-tight">
                  Activar o desactivar funciones del espacio
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Simplifica la barra superior, el menú lateral y los avisos dejando solo lo que realmente utilizas.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetAllFeatures}
              className="nv-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restablecer opciones
            </button>
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
            {/* Herramientas y barra superior */}
            <section className="nv-card p-6 space-y-4">
              <div className="nv-section-head">
                <div className="flex items-center gap-3">
                  <IconTile tone="neutral" size="sm">
                    <Wrench className="w-4 h-4" />
                  </IconTile>
                  <div>
                    <h3 className="text-base font-bold leading-tight">Herramientas y productividad</h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      Controles visibles en la barra superior y modos de enfoque.
                    </p>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-[var(--border)]">
                {TOOL_OPTION_ROWS.map((row) => {
                  const enabled =
                    row.key === "pomodoro"
                      ? studyUnifiedEnabled
                      : workspaceConfig.features[row.key];
                  return (
                    <div
                      key={row.key}
                      className="py-3.5 first:pt-1 last:pb-0 flex items-center justify-between gap-4"
                    >
                      <button
                        type="button"
                        onClick={() => toggleFeature(row.key)}
                        className={`min-w-0 flex-1 text-left cursor-pointer ${
                          enabled ? "" : "opacity-60"
                        }`}
                      >
                        <p className="text-sm font-semibold leading-snug">{row.title}</p>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed mt-0.5">
                          {row.description}
                        </p>
                      </button>
                      <SwitchControl
                        checked={enabled}
                        onChange={() => toggleFeature(row.key)}
                        label={row.title}
                      />
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Interfaz y avisos */}
            <section className="nv-card p-6 space-y-4">
              <div className="nv-section-head">
                <div className="flex items-center gap-3">
                  <IconTile tone="neutral" size="sm">
                    <Eye className="w-4 h-4" />
                  </IconTile>
                  <div>
                    <h3 className="text-base font-bold leading-tight">Interfaz y avisos</h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      Banners automáticos, contadores visuales y vista de calendario.
                    </p>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-[var(--border)]">
                {INTERFACE_OPTION_ROWS.map((row) => {
                  const enabled = workspaceConfig.features[row.key];
                  return (
                    <div
                      key={row.key}
                      className="py-3.5 first:pt-1 last:pb-0 flex items-center justify-between gap-4"
                    >
                      <button
                        type="button"
                        onClick={() => toggleFeature(row.key)}
                        className={`min-w-0 flex-1 text-left cursor-pointer ${
                          enabled ? "" : "opacity-60"
                        }`}
                      >
                        <p className="text-sm font-semibold leading-snug">{row.title}</p>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed mt-0.5">
                          {row.description}
                        </p>
                      </button>
                      <SwitchControl
                        checked={enabled}
                        onChange={() => toggleFeature(row.key)}
                        label={row.title}
                      />
                    </div>
                  );
                })}

                {/* Show Sunday in Weekly Schedule */}
                <div className="py-3.5 last:pb-0 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ showSunday: !state.settings.showSunday })}
                    className={`min-w-0 flex-1 text-left cursor-pointer ${
                      state.settings.showSunday ? "" : "opacity-60"
                    }`}
                  >
                    <p className="text-sm font-semibold leading-snug">
                      Mostrar domingo en Horario Semanal
                    </p>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed mt-0.5">
                      Incluye la columna del domingo en la grilla de clases semanales.
                    </p>
                  </button>
                  <SwitchControl
                    checked={state.settings.showSunday}
                    onChange={() => onUpdateSettings({ showSunday: !state.settings.showSunday })}
                    label="Mostrar domingo en Horario Semanal"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Orden numerado de Resumen de Hoy */}
          <section className="nv-card p-6 space-y-4">
            <div className="nv-section-head">
              <div className="flex items-center gap-3 min-w-0">
                <IconTile tone="accent" size="sm">
                  <ListOrdered className="w-4 h-4" />
                </IconTile>
                <div className="min-w-0">
                  <h3 className="text-base font-bold leading-tight">Orden de Resumen de Hoy</h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Pulso del mes y estudio va siempre primero (#1). Enumera el orden del resto de bloques (2 al{" "}
                    {todaySectionOrder.length + 1}).
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isDefaultTodayOrder}
                onClick={resetTodayOrder}
                className={`nv-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  isDefaultTodayOrder ? "opacity-45 cursor-not-allowed" : ""
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restablecer orden
              </button>
            </div>

            <div className="divide-y divide-[var(--border)]">
              {/* Posición #1 fija: Pulso del mes y estudio */}
              <div className="py-3 first:pt-1 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className="w-14 h-8 rounded-[9px] bg-[var(--accent-soft)] border border-[var(--accent)]/25 text-[var(--accent-text)] font-mono-num text-xs font-bold flex items-center justify-center shrink-0"
                    aria-label="Posición 1 fija"
                  >
                    1
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-snug truncate">
                      Pulso del mes y estudio
                    </p>
                    <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                      Disponible libre del mes, pasajes por semana y horas de estudio
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-soft)] shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Siempre primero</span>
                </span>
              </div>

              {/* Posiciones #2 a #12 configurables */}
              {todaySectionOrder.map((blockId, idx) => {
                const meta = TODAY_BLOCK_META_MAP[blockId];
                const position = idx + 2;
                const statusNote = getTodayBlockStatusNote(blockId);

                return (
                  <div
                    key={blockId}
                    className="py-3 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <select
                        aria-label={`Posición para ${meta.label}`}
                        value={position}
                        onChange={(e) => {
                          const nextPos = Number(e.target.value);
                          if (!Number.isNaN(nextPos)) {
                            moveTodayBlockToPosition(blockId, nextPos - 2);
                          }
                        }}
                        className="nv-input w-14 h-8 px-2 py-0 text-xs font-mono-num font-bold text-center shrink-0 cursor-pointer"
                      >
                        {todaySectionOrder.map((_, optIdx) => {
                          const num = optIdx + 2;
                          return (
                            <option key={num} value={num}>
                              {num}
                            </option>
                          );
                        })}
                      </select>

                      <div className={`min-w-0 ${statusNote ? "opacity-60" : ""}`}>
                        <p className="text-sm font-semibold leading-snug truncate">
                          {meta.label}
                          {statusNote && (
                            <span className="ml-2 text-[11px] font-medium text-[var(--text-soft)]">
                              · {statusNote}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                          {meta.hint}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTodayBlockToPosition(blockId, idx - 1)}
                        className={`nv-btn-secondary w-8 h-8 flex items-center justify-center ${
                          idx === 0 ? "opacity-35 cursor-not-allowed" : ""
                        }`}
                        aria-label={`Subir ${meta.label}`}
                        title="Subir una posición"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === todaySectionOrder.length - 1}
                        onClick={() => moveTodayBlockToPosition(blockId, idx + 1)}
                        className={`nv-btn-secondary w-8 h-8 flex items-center justify-center ${
                          idx === todaySectionOrder.length - 1
                            ? "opacity-35 cursor-not-allowed"
                            : ""
                        }`}
                        aria-label={`Bajar ${meta.label}`}
                        title="Bajar una posición"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: CUENTA Y DATOS (Nube, Respaldos JSON/Base64 y Restaurar demo)  */}
      {/* ===================================================================== */}
      {activeTab === "datos" && (
        <div className="space-y-6">
          {/* Cloud Account & Real-time Firebase Sync */}
          <section className="nv-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <IconTile tone={cloudUser ? "success" : "accent"} size="sm">
                  {cloudUser ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
                </IconTile>
                <div>
                  <h2 className="text-base font-bold leading-tight">
                    Cuenta y nube (PC ↔ Celular)
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    {cloudUser
                      ? "Sincronización automática activa con Firebase Firestore."
                      : "Inicia sesión con Google para sincronizar todos tus datos en tiempo real entre dispositivos."}
                  </p>
                </div>
              </div>

              {cloudUser ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onSyncNow}
                    disabled={cloudSyncStatus === "syncing"}
                    className="nv-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${cloudSyncStatus === "syncing" ? "animate-spin" : ""}`}
                    />
                    {cloudSyncStatus === "syncing" ? "Sincronizando..." : "Sincronizar ahora"}
                  </button>
                  <button
                    type="button"
                    onClick={onSignOutCloud}
                    className="nv-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Salir
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  className="nv-btn-primary px-4 py-2 text-xs inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Conectar con Google
                </button>
              )}
            </div>

            {cloudUser && (
              <div className="nv-subpanel p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {cloudUser.photoURL ? (
                    <img
                      src={cloudUser.photoURL}
                      alt={cloudUser.displayName || "Cuenta"}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-[10px] object-cover border border-[var(--border)] shrink-0"
                    />
                  ) : (
                    <span className="w-9 h-9 rounded-[10px] bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-xs flex items-center justify-center shrink-0">
                      {(cloudUser.displayName || cloudUser.email || "U").slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">
                      {cloudUser.displayName || "Cuenta conectada"}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">
                      {cloudUser.email}
                    </p>
                  </div>
                </div>
                <span
                  className="text-xs font-semibold"
                  style={{
                    color:
                      cloudSyncStatus === "error"
                        ? "var(--danger)"
                        : cloudSyncStatus === "synced"
                        ? "var(--success)"
                        : "var(--accent-text)",
                  }}
                >
                  {cloudSyncStatus === "syncing"
                    ? "Guardando cambios..."
                    : cloudSyncStatus === "synced"
                    ? "Al día en la nube"
                    : cloudSyncStatus === "error"
                    ? "Error de sincronización"
                    : "Conectado"}
                </span>
              </div>
            )}

            {cloudError && (
              <div className="px-4 py-2.5 rounded-[12px] text-xs font-medium bg-[var(--danger-bg)] text-[var(--danger)]">
                {cloudError}
              </div>
            )}
          </section>

          {/* Local Persistence & Backup Center */}
          <section className="nv-card p-6 space-y-5">
            <div className="flex items-center gap-3">
              <IconTile tone="success" size="sm">
                <ShieldCheck className="w-4 h-4" />
              </IconTile>
              <div>
                <h2 className="text-base font-bold leading-tight">
                  Respaldo local y transferencia (PC ↔ Celular)
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Tus datos se guardan en este dispositivo.{" "}
                  {state.settings.lastBackupAt
                    ? `Última copia: ${formatShortDate(state.settings.lastBackupAt)} (${daysSinceBackup} día(s)).`
                    : "Aún no has exportado una copia."}
                </p>
              </div>
            </div>

            {statusMsg && (
              <div
                className={`px-4 py-3 rounded-[12px] text-xs font-medium ${
                  statusMsg.type === "ok"
                    ? "bg-[var(--success-bg)] text-[var(--success)]"
                    : "bg-[var(--danger-bg)] text-[var(--danger)]"
                }`}
              >
                {statusMsg.text}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* JSON Backup */}
              <div className="nv-subpanel p-5 space-y-3">
                <h3 className="text-sm font-bold">Archivo JSON completo</h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Descarga o importa un archivo `.json` con cursos, notas, gastos, metas, deporte y salud.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportJSON}
                    className="nv-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="nv-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Importar JSON
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportJSON}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Base64 Quick Transfer */}
              <div className="nv-subpanel p-5 space-y-3">
                <h3 className="text-sm font-bold">Respaldo rápido en Base64</h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Copia tu espacio como texto Base64 para enviártelo por mensajería y pegarlo en otro equipo.
                </p>
                <button
                  type="button"
                  onClick={handleCopyBase64}
                  className="nv-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copiedB64 ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedB64 ? "¡Texto Base64 copiado!" : "Copiar respaldo Base64"}
                </button>
                <div className="flex gap-2 pt-1">
                  <input
                    value={base64Input}
                    onChange={(e) => setBase64Input(e.target.value)}
                    placeholder="Pega aquí el texto Base64..."
                    className="nv-input flex-1 text-xs font-mono-num py-1.5"
                  />
                  <button
                    type="button"
                    onClick={handleRestoreBase64}
                    disabled={!base64Input.trim()}
                    className="nv-btn-secondary px-3.5 py-1.5 text-xs disabled:opacity-50 whitespace-nowrap"
                  >
                    Restaurar
                  </button>
                </div>
              </div>
            </div>

            {/* Reset Workspace to Blank (Start from 0) */}
            <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[var(--text-muted)]">
                ¿Quieres borrar todos tus registros y empezar con el espacio en blanco desde 0?
              </p>
              {confirmReset ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemo();
                      setConfirmReset(false);
                      setStatusMsg({ type: "ok", text: "Espacio reiniciado en blanco desde 0." });
                    }}
                    className="px-3.5 py-2 rounded-[10px] text-xs font-semibold bg-[var(--danger)] text-white cursor-pointer hover:opacity-90 transition-opacity whitespace-nowrap"
                  >
                    Sí, empezar desde 0
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="nv-btn-secondary px-3.5 py-2 text-xs whitespace-nowrap"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="nv-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Empezar desde cero
                </button>
              )}
            </div>
          </section>
        </div>
      )}
        </div>
      </div>
    </div>
  );
};
