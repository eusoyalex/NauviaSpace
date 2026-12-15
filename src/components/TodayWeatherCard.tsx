import React, { useEffect, useState } from "react";
import {
  CloudRain,
  CloudSun,
  Sun,
  Snowflake,
  Wind,
  AlertTriangle,
  MapPin,
  RefreshCw,
  CheckCircle2,
  Droplets,
  Thermometer,
  Clock,
  Pencil,
  Check,
  X,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { IconTile } from "./NavIcons";

interface HourlyPoint {
  hourLabel: string; // "08:00"
  hourNum: number;
  temp: number;
  apparent: number;
  rainProb: number;
  precipMm: number;
  uv: number;
  windKmh: number;
  code: number;
}

interface WeatherAlert {
  id: string;
  severity: "danger" | "warning" | "info" | "ok";
  kind: "heat" | "uv" | "rain" | "cold" | "wind" | "ok";
  title: string;
  detail: string;
  windowLabel?: string;
}

interface TodayWeatherData {
  cityResolved: string;
  country: string;
  currentTemp: number;
  apparentTemp: number;
  humidity: number;
  windKmh: number;
  weatherCode: number;
  maxTemp: number;
  minTemp: number;
  maxUv: number;
  maxRainProb: number;
  peakHour: string;
  hourly: HourlyPoint[];
  alerts: WeatherAlert[];
}

function weatherDescription(code: number): string {
  if (code === 0) return "Despejado";
  if (code <= 2) return "Mayormente soleado";
  if (code === 3) return "Nublado";
  if (code <= 48) return "Neblina";
  if (code <= 57) return "Llovizna";
  if (code <= 67) return "Lluvia";
  if (code <= 77) return "Nieve / aguanieve";
  if (code <= 82) return "Chubascos";
  return "Tormenta";
}

function formatHourRange(hours: number[]): string | undefined {
  if (hours.length === 0) return undefined;
  const sorted = [...hours].sort((a, b) => a - b);
  const start = `${String(sorted[0]).padStart(2, "0")}:00`;
  const endHour = Math.min(23, sorted[sorted.length - 1] + 1);
  const end = `${String(endHour).padStart(2, "0")}:00`;
  return `${start} – ${end}`;
}

function buildSmartAlerts(hourly: HourlyPoint[], maxTemp: number, minTemp: number, maxUv: number): WeatherAlert[] {
  const alerts: WeatherAlert[] = [];
  const daytime = hourly.filter((h) => h.hourNum >= 6 && h.hourNum <= 22);

  // 1. Extreme or strong heat + avoid-going-out hours
  const extremeHeatHours = daytime
    .filter((h) => h.temp >= 29 || h.apparent >= 31)
    .map((h) => h.hourNum);
  const highHeatHours = daytime
    .filter((h) => h.temp >= 26.5 || h.apparent >= 28)
    .map((h) => h.hourNum);

  if (extremeHeatHours.length > 0 || maxTemp >= 29) {
    const win = formatHourRange(extremeHeatHours.length > 0 ? extremeHeatHours : highHeatHours);
    alerts.push({
      id: "heat_extreme",
      severity: "danger",
      kind: "heat",
      title: "Advertencia de calor intenso",
      windowLabel: win ? `Evita salir entre ${win}` : undefined,
      detail: `Máxima de ${maxTemp}°C. Evita caminar bajo el sol directo en esa franja; lleva agua fría, ropa ligera y busca sombra.`,
    });
  } else if (highHeatHours.length > 0 || maxTemp >= 26.5) {
    const win = formatHourRange(highHeatHours);
    alerts.push({
      id: "heat_high",
      severity: "warning",
      kind: "heat",
      title: "Calor fuerte hoy",
      windowLabel: win ? `Horas de mayor calor: ${win}` : undefined,
      detail: `Llegará a ${maxTemp}°C. Hidrátate con +500 ml extra y evita esfuerzo físico intenso en las horas pico.`,
    });
  }

  // 2. High UV radiation (crucial across Peru even when temp is mild!)
  const highUvHours = daytime.filter((h) => h.uv >= 8).map((h) => h.hourNum);
  const modUvHours = daytime.filter((h) => h.uv >= 6).map((h) => h.hourNum);
  if (highUvHours.length > 0 || maxUv >= 8) {
    const win = formatHourRange(highUvHours.length > 0 ? highUvHours : modUvHours);
    alerts.push({
      id: "uv_high",
      severity: maxUv >= 10 ? "danger" : "warning",
      kind: "uv",
      title: maxUv >= 10 ? `Radiación UV extrema (${Math.round(maxUv)})` : `Radiación UV muy alta (${Math.round(maxUv)})`,
      windowLabel: win ? `No exponerse sin protección: ${win}` : undefined,
      detail: "Usa bloqueador SPF 50+, gorra o lentes oscuros si te trasladas al campus.",
    });
  }

  // 3. Rain / showers forecast
  const rainHours = daytime
    .filter((h) => h.rainProb >= 45 || h.precipMm >= 0.4 || (h.code >= 51 && h.code <= 99))
    .map((h) => h.hourNum);
  if (rainHours.length > 0) {
    const peakRainProb = Math.max(...daytime.map((h) => h.rainProb));
    const win = formatHourRange(rainHours);
    const storm = daytime.some((h) => h.code >= 95);
    alerts.push({
      id: "rain",
      severity: storm || peakRainProb >= 75 ? "danger" : "info",
      kind: "rain",
      title: storm ? "Alerta de tormenta eléctrica" : "Probabilidad de lluvia hoy",
      windowLabel: win ? `Posible lluvia: ${win} (hasta ${peakRainProb}%)` : undefined,
      detail: storm
        ? "Evita espacios abiertos durante la tormenta y protege mochila/laptop."
        : "Lleva paraguas o casaca impermeable y protege tus cuadernos y laptop.",
    });
  }

  // 4. Cold morning or cold night
  const coldHours = daytime
    .filter((h) => h.temp <= 15 || h.apparent <= 14)
    .map((h) => h.hourNum);
  if (coldHours.length > 0 || minTemp <= 14) {
    const morningCold = coldHours.filter((h) => h <= 10);
    const nightCold = coldHours.filter((h) => h >= 17);
    let win: string | undefined;
    if (morningCold.length > 0 && nightCold.length > 0) {
      win = `Mañana (${formatHourRange(morningCold)}) y noche (${formatHourRange(nightCold)})`;
    } else if (nightCold.length > 0) {
      win = `Enfría desde ${String(nightCold[0]).padStart(2, "0")}:00`;
    } else if (morningCold.length > 0) {
      win = `Mañana fría: ${formatHourRange(morningCold)}`;
    }
    alerts.push({
      id: "cold",
      severity: minTemp <= 10 ? "warning" : "info",
      kind: "cold",
      title: minTemp <= 10 ? `Frío intenso (mín. ${minTemp}°C)` : `Baja temperatura hoy (mín. ${minTemp}°C)`,
      windowLabel: win,
      detail:
        minTemp <= 10
          ? "Abrígate bien en capas (chompa gruesa/casaca y bufanda) si sales temprano o vuelves tarde."
          : "Lleva casaca o polera extra, sobre todo si regresas de clases en la tarde/noche.",
    });
  }

  // 5. Strong wind
  const windHours = daytime.filter((h) => h.windKmh >= 28).map((h) => h.hourNum);
  if (windHours.length > 0) {
    const maxWind = Math.round(Math.max(...daytime.map((h) => h.windKmh)));
    alerts.push({
      id: "wind",
      severity: "info",
      kind: "wind",
      title: `Viento fuerte (${maxWind} km/h)`,
      windowLabel: formatHourRange(windHours),
      detail: "Ráfagas notorias al aire libre; una casaca cortavientos te ayudará.",
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: "ok",
      severity: "ok",
      kind: "ok",
      title: "Clima estable y agradable hoy",
      detail: "Sin alertas de calor extremo, lluvia o frío intenso. Buen día para moverte con normalidad.",
    });
  }

  return alerts;
}

interface TodayWeatherCardProps {
  city: string;
  onChangeCity: (city: string) => void;
}

export const TodayWeatherCard: React.FC<TodayWeatherCardProps> = ({ city, onChangeCity }) => {
  const [weather, setWeather] = useState<TodayWeatherData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingCity, setEditingCity] = useState(false);
  const [cityDraft, setCityDraft] = useState(city || "Lima");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setCityDraft(city || "Lima");
  }, [city]);

  const fetchWeather = async (cityName: string) => {
    const q = cityName.trim() || "Lima";
    setLoading(true);
    setError(null);
    try {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=es&format=json`
      );
      if (!geoRes.ok) throw new Error("No se pudo buscar la ciudad.");
      const geoJson = await geoRes.json();
      const place = geoJson?.results?.[0];
      if (!place) throw new Error(`No se encontró la ciudad "${q}".`);

      const wxRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,uv_index,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,uv_index_max,precipitation_probability_max&timezone=auto&forecast_days=1`
      );
      if (!wxRes.ok) throw new Error("Error consultando el clima en Open-Meteo.");
      const wxJson = await wxRes.json();

      const times: string[] = wxJson?.hourly?.time ?? [];
      const temps: number[] = wxJson?.hourly?.temperature_2m ?? [];
      const apparents: number[] = wxJson?.hourly?.apparent_temperature ?? [];
      const rainProbs: number[] = wxJson?.hourly?.precipitation_probability ?? [];
      const precips: number[] = wxJson?.hourly?.precipitation ?? [];
      const uvs: number[] = wxJson?.hourly?.uv_index ?? [];
      const codes: number[] = wxJson?.hourly?.weather_code ?? [];
      const winds: number[] = wxJson?.hourly?.wind_speed_10m ?? [];

      const hourly: HourlyPoint[] = times.map((t, idx) => {
        const hourLabel = t.includes("T") ? t.split("T")[1].slice(0, 5) : `${String(idx).padStart(2, "0")}:00`;
        const hourNum = Number(hourLabel.slice(0, 2)) || idx;
        return {
          hourLabel,
          hourNum,
          temp: Math.round((temps[idx] ?? 20) * 10) / 10,
          apparent: Math.round((apparents[idx] ?? temps[idx] ?? 20) * 10) / 10,
          rainProb: Math.round(rainProbs[idx] ?? 0),
          precipMm: precips[idx] ?? 0,
          uv: Math.round((uvs[idx] ?? 0) * 10) / 10,
          windKmh: Math.round(winds[idx] ?? 0),
          code: codes[idx] ?? 0,
        };
      });

      let peakIdx = 0;
      for (let i = 1; i < hourly.length; i++) {
        if (hourly[i].temp > hourly[peakIdx].temp) peakIdx = i;
      }

      const maxTemp = Math.round((wxJson?.daily?.temperature_2m_max?.[0] ?? 22) * 10) / 10;
      const minTemp = Math.round((wxJson?.daily?.temperature_2m_min?.[0] ?? 15) * 10) / 10;
      const maxUv = Math.round((wxJson?.daily?.uv_index_max?.[0] ?? 0) * 10) / 10;
      const maxRainProb = Math.round(wxJson?.daily?.precipitation_probability_max?.[0] ?? 0);

      const alerts = buildSmartAlerts(hourly, maxTemp, minTemp, maxUv);

      setWeather({
        cityResolved: place.name,
        country: place.country || "",
        currentTemp: Math.round((wxJson?.current?.temperature_2m ?? 20) * 10) / 10,
        apparentTemp: Math.round((wxJson?.current?.apparent_temperature ?? wxJson?.current?.temperature_2m ?? 20) * 10) / 10,
        humidity: Math.round(wxJson?.current?.relative_humidity_2m ?? 0),
        windKmh: Math.round(wxJson?.current?.wind_speed_10m ?? 0),
        weatherCode: wxJson?.current?.weather_code ?? 0,
        maxTemp,
        minTemp,
        maxUv,
        maxRainProb,
        peakHour: hourly[peakIdx]?.hourLabel ?? "13:00",
        hourly,
        alerts,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo consultar el clima.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWeather(city || "Lima");
  }, [city]);

  const handleSaveCity = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cityDraft.trim();
    if (!cleaned) return;
    setEditingCity(false);
    if (cleaned.toLowerCase() === (city || "Lima").toLowerCase()) {
      fetchWeather(cleaned);
    } else {
      onChangeCity(cleaned);
    }
  };

  // Pick 6 key slots across the student's day: 08, 11, 14, 17, 20, 22
  const keySlots = weather
    ? [8, 11, 14, 17, 20, 22]
        .map((h) => weather.hourly.find((p) => p.hourNum === h))
        .filter((x): x is HourlyPoint => Boolean(x))
    : [];

  const renderAlertIcon = (kind: WeatherAlert["kind"]) => {
    switch (kind) {
      case "heat":
        return <Thermometer className="w-4 h-4 shrink-0" />;
      case "uv":
        return <Sun className="w-4 h-4 shrink-0" />;
      case "rain":
        return <CloudRain className="w-4 h-4 shrink-0" />;
      case "cold":
        return <Snowflake className="w-4 h-4 shrink-0" />;
      case "wind":
        return <Wind className="w-4 h-4 shrink-0" />;
      default:
        return <CheckCircle2 className="w-4 h-4 shrink-0" />;
    }
  };

  const alertColors = (severity: WeatherAlert["severity"]) => {
    switch (severity) {
      case "danger":
        return {
          bg: "color-mix(in srgb, var(--danger) 11%, var(--surface-alt))",
          border: "color-mix(in srgb, var(--danger) 30%, transparent)",
          accent: "var(--danger)",
        };
      case "warning":
        return {
          bg: "color-mix(in srgb, var(--warning) 12%, var(--surface-alt))",
          border: "color-mix(in srgb, var(--warning) 30%, transparent)",
          accent: "var(--warning)",
        };
      case "info":
        return {
          bg: "color-mix(in srgb, var(--accent) 10%, var(--surface-alt))",
          border: "color-mix(in srgb, var(--accent) 26%, transparent)",
          accent: "var(--accent-text)",
        };
      default:
        return {
          bg: "color-mix(in srgb, var(--success) 10%, var(--surface-alt))",
          border: "color-mix(in srgb, var(--success) 26%, transparent)",
          accent: "var(--success)",
        };
    }
  };

  const hasWarningAlert = weather?.alerts.some((a) => a.severity === "danger" || a.severity === "warning");
  const topAlert = weather?.alerts[0];
  const extraAlertsCount = weather ? Math.max(0, weather.alerts.length - 1) : 0;

  return (
    <section className="nv-card px-4 sm:px-5 py-3.5 space-y-4">
      {/* Compact Always-Visible Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <IconTile tone={hasWarningAlert ? "warning" : "accent"} size="sm">
            {weather && weather.weatherCode >= 51 ? (
              <CloudRain className="w-4 h-4" />
            ) : weather && weather.maxTemp >= 27 ? (
              <Sun className="w-4 h-4" />
            ) : (
              <CloudSun className="w-4 h-4" />
            )}
          </IconTile>

          {error ? (
            <div className="min-w-0 flex items-center gap-2 text-xs text-[var(--danger)]">
              <span className="truncate">{error}</span>
            </div>
          ) : weather ? (
            <div className="min-w-0 flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-bold font-mono-num tracking-tight">
                  {weather.currentTemp}°C
                </span>
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  {weather.cityResolved} · {weatherDescription(weather.weatherCode)}
                </span>
              </div>

              {topAlert && (
                <div
                  className="inline-flex items-center gap-1.5 text-xs font-medium min-w-0"
                  style={{ color: alertColors(topAlert.severity).accent }}
                >
                  {topAlert.severity === "danger" ? (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    renderAlertIcon(topAlert.kind)
                  )}
                  <span className="truncate">
                    {topAlert.title}
                    {topAlert.windowLabel ? ` (${topAlert.windowLabel})` : ""}
                  </span>
                  {extraAlertsCount > 0 && !expanded && (
                    <span className="text-[11px] font-mono-num opacity-80 shrink-0">
                      +{extraAlertsCount}
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : (
            <span className="text-xs text-[var(--text-muted)]">
              Consultando clima de {city || "Lima"}...
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="nv-btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <span>{expanded ? "Ver menos" : "Ver más"}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Expandable Full Details */}
      {expanded && (
        <div className="pt-3.5 border-t border-[var(--border)] space-y-4">
          {/* City Editor + Refresh */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {editingCity ? (
              <form onSubmit={handleSaveCity} className="flex items-center gap-1.5">
                <input
                  value={cityDraft}
                  onChange={(e) => setCityDraft(e.target.value)}
                  placeholder="Ej. Lima, Cusco, Piura"
                  autoFocus
                  className="nv-input py-1 px-3 text-xs w-40 sm:w-48"
                />
                <button
                  type="submit"
                  className="nv-btn-primary w-7 h-7 flex items-center justify-center cursor-pointer"
                  aria-label="Guardar ciudad"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCity(false);
                    setCityDraft(city || "Lima");
                  }}
                  className="nv-btn-secondary w-7 h-7 flex items-center justify-center cursor-pointer"
                  aria-label="Cancelar"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setEditingCity(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent-text)] transition-colors cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>{weather?.cityResolved || city || "Lima"}</span>
                <Pencil className="w-3 h-3 opacity-70" />
              </button>
            )}

            <button
              type="button"
              onClick={() => fetchWeather(city || "Lima")}
              disabled={loading}
              className="nv-btn-secondary px-3 py-1 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
              Actualizar
            </button>
          </div>

          {error ? (
            <div className="nv-subpanel p-3.5 flex items-center justify-between gap-3 text-xs text-[var(--danger)]">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setEditingCity(true)}
                className="font-semibold underline cursor-pointer shrink-0"
              >
                Cambiar ciudad
              </button>
            </div>
          ) : weather ? (
            <div className="space-y-4">
              {/* Current metrics + All alerts */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-4 nv-subpanel p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-3xl font-bold font-mono-num tracking-tight leading-none">
                        {weather.currentTemp}°C
                      </p>
                      <p className="text-xs font-medium text-[var(--text-muted)] mt-1">
                        {weatherDescription(weather.weatherCode)} · Hum. {weather.humidity}%
                      </p>
                    </div>
                    <div className="text-right text-[11px] font-mono-num text-[var(--text-muted)] space-y-0.5">
                      <p>Máx {weather.maxTemp}°</p>
                      <p>Mín {weather.minTemp}°</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[var(--border)] text-[11px]">
                    <div>
                      <p className="text-[var(--text-soft)]">Sensación</p>
                      <p className="font-semibold font-mono-num mt-0.5">{weather.apparentTemp}°C</p>
                    </div>
                    <div>
                      <p className="text-[var(--text-soft)]">UV máx.</p>
                      <p
                        className={`font-semibold font-mono-num mt-0.5 ${
                          weather.maxUv >= 8
                            ? "text-[var(--danger)]"
                            : weather.maxUv >= 6
                            ? "text-[var(--warning)]"
                            : ""
                        }`}
                      >
                        {weather.maxUv}
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--text-soft)]">Lluvia</p>
                      <p className="font-semibold font-mono-num mt-0.5">{weather.maxRainProb}%</p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-8 flex flex-col gap-2 justify-center">
                  {weather.alerts.map((al) => {
                    const c = alertColors(al.severity);
                    return (
                      <div
                        key={al.id}
                        className="rounded-2xl px-3.5 py-2.5 border flex items-start gap-2.5"
                        style={{ backgroundColor: c.bg, borderColor: c.border }}
                      >
                        <span className="mt-0.5" style={{ color: c.accent }}>
                          {al.severity === "danger" ? (
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                          ) : (
                            renderAlertIcon(al.kind)
                          )}
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                            <p className="text-xs font-bold" style={{ color: c.accent }}>
                              {al.title}
                            </p>
                            {al.windowLabel && (
                              <span
                                className="inline-flex items-center gap-1 text-[11px] font-semibold font-mono-num"
                                style={{ color: c.accent }}
                              >
                                <Clock className="w-3 h-3 shrink-0" />
                                {al.windowLabel}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{al.detail}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Hourly slots */}
              {keySlots.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {keySlots.map((slot) => {
                    const riskyHeatOrUv = slot.uv >= 8 || slot.temp >= 28;
                    const riskyRain = slot.rainProb >= 45 || slot.code >= 51;
                    const riskyCold = slot.temp <= 14;
                    return (
                      <div
                        key={slot.hourLabel}
                        className="rounded-2xl px-3 py-2 text-center border"
                        style={{
                          backgroundColor: riskyHeatOrUv
                            ? "color-mix(in srgb, var(--warning) 9%, var(--surface-alt))"
                            : riskyRain
                            ? "color-mix(in srgb, var(--accent) 9%, var(--surface-alt))"
                            : "var(--surface-alt)",
                          borderColor: riskyHeatOrUv
                            ? "color-mix(in srgb, var(--warning) 28%, transparent)"
                            : riskyRain
                            ? "color-mix(in srgb, var(--accent) 26%, transparent)"
                            : "var(--border)",
                        }}
                      >
                        <p className="text-[11px] font-mono-num text-[var(--text-soft)]">{slot.hourLabel}</p>
                        <p className="text-sm font-bold font-mono-num mt-0.5">{Math.round(slot.temp)}°</p>
                        <div className="flex items-center justify-center gap-1 mt-0.5 text-[10px] font-mono-num text-[var(--text-muted)]">
                          {riskyRain ? (
                            <span className="inline-flex items-center gap-0.5 text-[var(--accent-text)] font-semibold">
                              <Droplets className="w-2.5 h-2.5" />
                              {slot.rainProb}%
                            </span>
                          ) : riskyHeatOrUv ? (
                            <span className="text-[var(--warning)] font-semibold">UV {Math.round(slot.uv)}</span>
                          ) : riskyCold ? (
                            <span className="text-[var(--accent-text)] font-semibold">Frío</span>
                          ) : (
                            <span>UV {Math.round(slot.uv)}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
};
