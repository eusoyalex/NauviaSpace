import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Ocurrió un error inesperado.",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("Nauvia ErrorBoundary:", error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = "Ocurrió un problema al sincronizar o mostrar tus datos.";
      if (this.state.message.includes("Quota exceeded")) {
        friendly =
          "Se alcanzó el límite diario gratuito de Firestore. Tus datos siguen seguros en este dispositivo y la cuota se restablece mañana.";
      } else if (this.state.message.includes("permission-denied") || this.state.message.includes("Missing or insufficient permissions")) {
        friendly =
          "No se pudo verificar el permiso en la nube. Intenta recargar o volver a iniciar sesión con tu cuenta de Google.";
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="nv-card max-w-md w-full p-7 space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center bg-[var(--danger-bg)] text-[var(--danger)]">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold">Algo salió mal en Nauvia</h1>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="nv-btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
