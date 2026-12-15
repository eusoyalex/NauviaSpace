export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function currentMonthKey(): string {
  return todayISO().slice(0, 7);
}

export function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const [fy, fm, fd] = fromISO.split("-").map(Number);
  const [ty, tm, td] = toISO.split("-").map(Number);
  const a = new Date(fy, (fm || 1) - 1, fd || 1).getTime();
  const b = new Date(ty, (tm || 1) - 1, td || 1).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function formatShortDate(iso?: string): string {
  if (!iso) return "Sin fecha";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${d} ${months[m - 1]} ${y}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const months = [
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre",
  ];
  return `${months[(m || 1) - 1]} ${y}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

export function daysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

export function getWeekdayNumber(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  const jsDay = new Date(y, (m || 1) - 1, d || 1).getDay(); // 0=Sun..6=Sat
  return jsDay === 0 ? 7 : jsDay; // 1=Mon..7=Sun
}

export const DAY_NAMES: Record<number, string> = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
  7: "Domingo",
};

export const DAY_SHORT: Record<number, string> = {
  1: "Lun",
  2: "Mar",
  3: "Mié",
  4: "Jue",
  5: "Vie",
  6: "Sáb",
  7: "Dom",
};

export function sanitizeExternalUrl(url?: string): string | null {
  if (!url || !url.trim()) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function encodeBase64UTF8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeBase64UTF8(base64: string): string {
  const binary = atob(base64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function formatMoney(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${currency} ${safe.toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function computeBirthdayInfo(birthISO: string) {
  const today = todayISO();
  const [ty, tm, td] = today.split("-").map(Number);
  const [by, bm, bd] = birthISO.split("-").map(Number);

  const todayDate = new Date(ty, tm - 1, td);
  let nextYear = ty;
  let nextBday = new Date(nextYear, (bm || 1) - 1, bd || 1);
  if (nextBday.getTime() < todayDate.getTime()) {
    nextYear = ty + 1;
    nextBday = new Date(nextYear, (bm || 1) - 1, bd || 1);
  }
  const daysLeft = Math.round((nextBday.getTime() - todayDate.getTime()) / 86_400_000);
  const turningAge = Math.max(0, nextYear - (by || ty));

  let countdownLabel = `Faltan ${daysLeft} días`;
  if (daysLeft === 0) countdownLabel = "¡Es hoy! 🎉";
  else if (daysLeft === 1) countdownLabel = "¡Mañana! 🔔";

  const nextISO = `${nextYear}-${String(bm).padStart(2, "0")}-${String(bd).padStart(2, "0")}`;

  return { daysLeft, turningAge, countdownLabel, nextISO, month: bm, day: bd };
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildICSFile(events: Array<{
  uid: string;
  summary: string;
  description?: string;
  dateISO: string; // YYYY-MM-DD
  timeHHMM?: string;
  allDay?: boolean;
  yearly?: boolean;
}>): string {
  const escapeICS = (s: string) =>
    s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");

  const nowStamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Nauvia Fabricio Space//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  for (const ev of events) {
    const cleanDate = ev.dateISO.replace(/-/g, "");
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${escapeICS(ev.uid)}@nauvia.space`);
    lines.push(`DTSTAMP:${nowStamp}`);
    if (ev.allDay || !ev.timeHHMM) {
      const nextDate = addDaysISO(ev.dateISO, 1).replace(/-/g, "");
      lines.push(`DTSTART;VALUE=DATE:${cleanDate}`);
      lines.push(`DTEND;VALUE=DATE:${nextDate}`);
    } else {
      const [hh, mm] = ev.timeHHMM.split(":").map((n) => n.padStart(2, "0"));
      const endH = String((Number(hh) + 2) % 24).padStart(2, "0");
      lines.push(`DTSTART:${cleanDate}T${hh}${mm}00`);
      lines.push(`DTEND:${cleanDate}T${endH}${mm}00`);
    }
    if (ev.yearly) {
      lines.push("RRULE:FREQ=YEARLY");
    }
    lines.push(`SUMMARY:${escapeICS(ev.summary)}`);
    if (ev.description) {
      lines.push(`DESCRIPTION:${escapeICS(ev.description)}`);
    }
    lines.push("BEGIN:VALARM");
    lines.push("ACTION:DISPLAY");
    lines.push(`DESCRIPTION:Recordatorio: ${escapeICS(ev.summary)}`);
    lines.push("TRIGGER:-P1D");
    lines.push("END:VALARM");
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function playPomodoroChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.48);
    });
  } catch {
    // Ignore audio context errors when browser blocks autoplay
  }
}

export function getStartOfWeekISO(baseISO = todayISO()): string {
  const wd = getWeekdayNumber(baseISO);
  return addDaysISO(baseISO, -(wd - 1));
}
