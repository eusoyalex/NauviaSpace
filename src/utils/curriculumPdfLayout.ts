import { getDocumentProxy, getResolvedPDFJS } from "unpdf";

export interface SpatialCurriculumCourse {
  code: string;
  name: string;
  cycle: number;
  credits: number;
  prerequisites: string[];
  type: "obligatorio" | "electivo";
  /** Internal box bounds in PDF coordinates (used for vector connector tracing). */
  _box?: { x1: number; y1: number; x2: number; y2: number };
}

export interface SpatialCurriculumResult {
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
  headerCreditsByCycle: Record<number, number>;
  vectorEdgesFound: number;
  structuredTranscript: string;
}

interface TextItem2D {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
  xCenter: number;
  yCenter: number;
}

interface CycleHeader {
  cycle: number;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  xCenter: number;
}

interface Rect2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  w: number;
  h: number;
}

interface Segment2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Optional arrowhead tip if this segment ends in a drawn arrow triangle */
  arrowTip?: { x: number; y: number };
}

const ROMAN_MAP: Record<string, number> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
  X: 10,
  XI: 11,
  XII: 12,
};

const ORDINAL_MAP: Record<string, number> = {
  PRIMER: 1,
  PRIMERO: 1,
  SEGUNDO: 2,
  TERCER: 3,
  TERCERO: 3,
  CUARTO: 4,
  QUINTO: 5,
  SEXTO: 6,
  SEPTIMO: 7,
  SÉPTIMO: 7,
  OCTAVO: 8,
  NOVENO: 9,
  DECIMO: 10,
  DÉCIMO: 10,
  UNDECIMO: 11,
  UNDÉCIMO: 11,
  DUODECIMO: 12,
  DUODÉCIMO: 12,
};

const LOWERCASE_WORDS = new Set([
  "a",
  "al",
  "con",
  "de",
  "del",
  "e",
  "el",
  "en",
  "la",
  "las",
  "los",
  "o",
  "para",
  "por",
  "sin",
  "u",
  "y",
]);

const KEEP_UPPER_WORDS = new Set([
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
  "IA",
  "AI",
  "TI",
  "TIC",
  "3D",
  "2D",
  "CAD",
  "CAM",
  "ERP",
  "SIG",
  "BIM",
  "SQL",
  "PLC",
  "IOT",
  "CNC",
  "BPM",
  "MRP",
  "ISO",
  "EP",
  "UNMSM",
  "UNI",
  "PUCP",
  "UPC",
  "UTP",
  "USIL",
  "UPN",
  "UCV",
]);

function parseCycleNumber(raw: string): number | null {
  const clean = raw
    .trim()
    .toUpperCase()
    .replace(/[°º.]/g, "");
  if (ROMAN_MAP[clean]) return ROMAN_MAP[clean];
  if (ORDINAL_MAP[clean]) return ORDINAL_MAP[clean];
  const n = Number(clean);
  if (Number.isInteger(n) && n >= 1 && n <= 12) return n;
  return null;
}

function matchCycleHeader(str: string): number | null {
  const trimmed = str.trim();
  if (trimmed.length > 32) return null;

  // "I SEMESTRE", "II CICLO", "1° SEMESTRE", "PRIMER CICLO"
  const prefixMatch = trimmed.match(
    /^(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I|1[0-2]|[1-9]|PRIMER[O]?|SEGUNDO|TERCER[O]?|CUARTO|QUINTO|SEXTO|S[EÉ]PTIMO|OCTAVO|NOVENO|D[EÉ]CIMO)[°º.\s-]*(?:SEMESTRE|CICLO|NIVEL|PERIODO)$/i
  );
  if (prefixMatch) return parseCycleNumber(prefixMatch[1]);

  // "CICLO I", "SEMESTRE II", "NIVEL 3"
  const suffixMatch = trimmed.match(
    /^(?:SEMESTRE|CICLO|NIVEL|PERIODO)\s*[:.-]?\s*(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I|1[0-2]|[1-9])[°º.]?$/i
  );
  if (suffixMatch) return parseCycleNumber(suffixMatch[1]);

  return null;
}

function toSpanishTitleCase(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";

  // If already mixed case with meaningful lowercase letters, preserve it cleanly
  const hasLower = /[a-záéíóúñ]/.test(cleaned);
  const hasUpper = /[A-ZÁÉÍÓÚÑ]/.test(cleaned);
  if (hasLower && hasUpper) {
    return cleaned;
  }

  const words = cleaned.split(" ");
  return words
    .map((word, idx) => {
      const bare = word.replace(/^[(["']+|[,.;:)\]"]+$/g, "");
      const upperBare = bare.toUpperCase();
      if (KEEP_UPPER_WORDS.has(upperBare)) {
        return word.toUpperCase();
      }
      if (/^\d+(?:\.\d+)?$/.test(bare)) {
        return word;
      }
      const lower = word.toLocaleLowerCase("es-PE");
      if (idx > 0 && LOWERCASE_WORDS.has(bare.toLocaleLowerCase("es-PE"))) {
        return lower;
      }
      return lower.replace(/[a-záéíóúñ]/i, (ch) => ch.toLocaleUpperCase("es-PE"));
    })
    .join(" ");
}

function isMetricsLine(str: string): boolean {
  const s = str.trim();
  return (
    /\b\d+(?:\.\d+)?\s*CR\b/i.test(s) ||
    /\bCR\s*[:.]?\s*\d+(?:\.\d+)?\b/i.test(s) ||
    /\b\d+\s*HT\b.*\b\d+\s*HP\b/i.test(s) ||
    /^\d+(?:\.\d+)?\s*cr[eé]d/i.test(s)
  );
}

function extractCreditsFromText(str: string): number | null {
  const m1 = str.match(/\b(\d+(?:\.\d+)?)\s*(?:CR|CR[EÉ]D(?:ITOS?)?)\b/i);
  if (m1) {
    const val = Number(m1[1]);
    if (val >= 0 && val <= 16) return val;
  }
  const m2 = str.match(/\b(?:CR|CR[EÉ]D(?:ITOS?)?)\s*[:.]?\s*(\d+(?:\.\d+)?)\b/i);
  if (m2) {
    const val = Number(m2[1]);
    if (val >= 0 && val <= 16) return val;
  }
  return null;
}

function extractCodeFromLines(lines: string[]): { code: string | null; remainingLines: string[] } {
  if (lines.length < 2) return { code: null, remainingLines: lines };
  const first = lines[0].trim();
  // Official Peruvian course code pattern on its own line (e.g. "MA101", "INO204", "IND-2613", "2024101")
  if (
    /^(?:[A-Z]{2,5}[- ]?\d{2,6}[A-Z0-9]?|\d{3,4}[A-Z]\d{3,5})$/.test(first) &&
    !/^\d+\s*CR/i.test(first)
  ) {
    return { code: first.replace(/\s+/g, ""), remainingLines: lines.slice(1) };
  }
  return { code: null, remainingLines: lines };
}

/**
 * Decodes PDF.js constructPath subpaths into polygon / polyline point lists.
 * PDF.js constructPath flat array format:
 *   0 (moveTo): x, y
 *   1 (lineTo): x, y
 *   2 (curveTo): x1, y1, x2, y2, x3, y3
 *   3 (curveTo2 / curveTo3): x1, y1, x2, y2
 *   4 (closePath): no args
 *   5 (rectangle): x, y, w, h
 */
function decodeConstructPath(
  flat: ArrayLike<number>
): Array<{ points: Array<{ x: number; y: number }>; closed: boolean }> {
  const subpaths: Array<{ points: Array<{ x: number; y: number }>; closed: boolean }> = [];
  let current: Array<{ x: number; y: number }> = [];
  let i = 0;
  const len = flat.length;

  while (i < len) {
    const op = flat[i++];
    if (op === 0) {
      // moveTo
      if (current.length > 0) {
        subpaths.push({ points: current, closed: false });
      }
      const x = flat[i++];
      const y = flat[i++];
      if (Number.isFinite(x) && Number.isFinite(y)) {
        current = [{ x, y }];
      } else {
        current = [];
      }
    } else if (op === 1) {
      // lineTo
      const x = flat[i++];
      const y = flat[i++];
      if (Number.isFinite(x) && Number.isFinite(y)) {
        current.push({ x, y });
      }
    } else if (op === 2) {
      // curveTo (6 coords) -> approximate endpoint
      const x3 = flat[i + 4];
      const y3 = flat[i + 5];
      i += 6;
      if (Number.isFinite(x3) && Number.isFinite(y3)) {
        current.push({ x: x3, y: y3 });
      }
    } else if (op === 3) {
      // quad/cubic shorthand (4 coords)
      const x2 = flat[i + 2];
      const y2 = flat[i + 3];
      i += 4;
      if (Number.isFinite(x2) && Number.isFinite(y2)) {
        current.push({ x: x2, y: y2 });
      }
    } else if (op === 4) {
      // closePath
      if (current.length > 0) {
        subpaths.push({ points: current, closed: true });
        current = [];
      }
    } else if (op === 5) {
      // rectangle (x, y, w, h)
      const x = flat[i++];
      const y = flat[i++];
      const w = flat[i++];
      const h = flat[i++];
      if (current.length > 0) {
        subpaths.push({ points: current, closed: false });
        current = [];
      }
      if ([x, y, w, h].every(Number.isFinite)) {
        subpaths.push({
          points: [
            { x, y },
            { x: x + w, y },
            { x: x + w, y: y + h },
            { x, y: y + h },
          ],
          closed: true,
        });
      }
    } else {
      // Unknown op code — stop parsing this constructPath safely
      break;
    }
  }

  if (current.length > 0) {
    subpaths.push({ points: current, closed: false });
  }

  return subpaths;
}

function getBounds(pts: Array<{ x: number; y: number }>): Rect2D {
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const p of pts) {
    if (p.x < x1) x1 = p.x;
    if (p.y < y1) y1 = p.y;
    if (p.x > x2) x2 = p.x;
    if (p.y > y2) y2 = p.y;
  }
  return { x1, y1, x2, y2, w: x2 - x1, h: y2 - y1 };
}

/**
 * Extracts vector course boxes and connector line segments (including arrowheads)
 * from a PDF page's operator list.
 */
async function extractVectorGeometry(page: {
  getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[][] }>;
}): Promise<{ rects: Rect2D[]; segments: Segment2D[] }> {
  const rects: Rect2D[] = [];
  const segments: Segment2D[] = [];

  try {
    const pdfjs = await getResolvedPDFJS();
    const OPS = pdfjs.OPS;
    const ops = await page.getOperatorList();

    for (let i = 0; i < ops.fnArray.length; i++) {
      if (ops.fnArray[i] !== OPS.constructPath) continue;
      const args = ops.argsArray[i];
      if (!Array.isArray(args) || args.length < 2) continue;

      const paintOp = args[0] as number;
      const dataArr = args[1] as Array<ArrayLike<number>>;
      if (!Array.isArray(dataArr) || !dataArr[0]) continue;

      const subpaths = decodeConstructPath(dataArr[0]);
      if (subpaths.length === 0) continue;

      // Case A: Stroked polyline connector segments
      if (paintOp === OPS.stroke || paintOp === OPS.closeStroke || paintOp === OPS.fillStroke) {
        for (const sp of subpaths) {
          for (let j = 0; j + 1 < sp.points.length; j++) {
            const p1 = sp.points[j];
            const p2 = sp.points[j + 1];
            const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            if (dist >= 2.0) {
              segments.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
            }
          }
        }
      }

      // Case B: Filled shapes — either course boxes OR thin shafts + arrowheads (Excel/PPT style!)
      if (paintOp === OPS.fill || paintOp === OPS.eoFill || paintOp === OPS.fillStroke || paintOp === OPS.eoFillStroke) {
        // Check for shaft + arrowhead pair inside the same constructPath (classic Office arrow export)
        let shaftSeg: Segment2D | null = null;
        let arrowTip: { x: number; y: number } | null = null;

        for (const sp of subpaths) {
          if (sp.points.length < 3) continue;
          const b = getBounds(sp.points);

          // Course box candidate: medium rectangle (width 28..180pt, height 14..90pt)
          if (b.w >= 28 && b.w <= 180 && b.h >= 14 && b.h <= 90) {
            rects.push(b);
            continue;
          }

          // Thin horizontal or vertical shaft drawn as a filled rectangle
          if (b.h <= 2.2 && b.w >= 4.0) {
            const midY = (b.y1 + b.y2) / 2;
            shaftSeg = { x1: b.x1, y1: midY, x2: b.x2, y2: midY };
            continue;
          }
          if (b.w <= 2.2 && b.h >= 4.0) {
            const midX = (b.x1 + b.x2) / 2;
            shaftSeg = { x1: midX, y1: b.y1, x2: midX, y2: b.y2 };
            continue;
          }

          // Small triangle arrowhead (3-4 points, bounding box <= 9pt x 9pt)
          if (sp.points.length <= 5 && b.w >= 1.0 && b.w <= 9.0 && b.h >= 1.0 && b.h <= 9.0) {
            // Find the vertex furthest from the midpoint of the other vertices (the arrow tip)
            let tip = sp.points[0];
            let bestScore = -1;
            const cx = (b.x1 + b.x2) / 2;
            const cy = (b.y1 + b.y2) / 2;
            for (const pt of sp.points) {
              // In a horizontal right-pointing arrow, the tip has max X (or min X if left-pointing)
              const d = Math.hypot(pt.x - cx, pt.y - cy);
              if (d > bestScore) {
                bestScore = d;
                tip = pt;
              }
            }
            // Refine tip for axis-aligned arrowheads: pick unique extreme vertex
            const maxX = Math.max(...sp.points.map((p) => p.x));
            const rightPts = sp.points.filter((p) => Math.abs(p.x - maxX) < 0.4);
            if (rightPts.length === 1) {
              tip = rightPts[0];
            }
            arrowTip = tip;
          }
        }

        if (shaftSeg) {
          if (arrowTip) {
            shaftSeg.arrowTip = arrowTip;
            // Extend shaft endpoint to the arrowTip so it cleanly reaches the target box border
            const d1 = Math.hypot(shaftSeg.x1 - arrowTip.x, shaftSeg.y1 - arrowTip.y);
            const d2 = Math.hypot(shaftSeg.x2 - arrowTip.x, shaftSeg.y2 - arrowTip.y);
            if (d2 <= d1 && d2 <= 6) {
              shaftSeg.x2 = arrowTip.x;
              shaftSeg.y2 = arrowTip.y;
            } else if (d1 < d2 && d1 <= 6) {
              shaftSeg.x1 = arrowTip.x;
              shaftSeg.y1 = arrowTip.y;
            }
          }
          segments.push(shaftSeg);
        }
      }
    }
  } catch (err) {
    console.warn("[curriculumPdfLayout] Vector geometry extraction skipped:", err);
  }

  return { rects, segments };
}

function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/**
 * Checks whether an endpoint touches a specific edge of a course box.
 */
function touchesBoxEdge(
  px: number,
  py: number,
  box: { x1: number; y1: number; x2: number; y2: number },
  edge: "left" | "right" | "top" | "bottom",
  tol = 4.2
): boolean {
  if (edge === "left") {
    return Math.abs(px - box.x1) <= tol && py >= box.y1 - 2.5 && py <= box.y2 + 2.5;
  }
  if (edge === "right") {
    return Math.abs(px - box.x2) <= tol && py >= box.y1 - 2.5 && py <= box.y2 + 2.5;
  }
  if (edge === "top") {
    return Math.abs(py - box.y2) <= tol && px >= box.x1 - 2.5 && px <= box.x2 + 2.5;
  }
  return Math.abs(py - box.y1) <= tol && px >= box.x1 - 2.5 && px <= box.x2 + 2.5;
}

/**
 * Traces prerequisite edges between course boxes using extracted vector connector lines.
 * Important geometric invariant:
 *   - Two segments connect ONLY at endpoints or T-junctions (where an endpoint lands on another segment),
 *     NEVER at perpendicular mid-segment X-crossings!
 *   - Prerequisites strictly flow from an earlier cycle (source.cycle < target.cycle).
 */
function traceVectorPrerequisites(
  courses: SpatialCurriculumCourse[],
  segments: Segment2D[]
): number {
  if (segments.length === 0 || courses.length === 0) return 0;

  // Filter out box-border segments (segments that lie completely along a course box border)
  const connectorSegs = segments.filter((seg) => {
    for (const c of courses) {
      if (!c._box) continue;
      const b = c._box;
      const onLeft =
        Math.abs(seg.x1 - b.x1) < 1.2 &&
        Math.abs(seg.x2 - b.x1) < 1.2 &&
        Math.min(seg.y1, seg.y2) >= b.y1 - 1.5 &&
        Math.max(seg.y1, seg.y2) <= b.y2 + 1.5;
      const onRight =
        Math.abs(seg.x1 - b.x2) < 1.2 &&
        Math.abs(seg.x2 - b.x2) < 1.2 &&
        Math.min(seg.y1, seg.y2) >= b.y1 - 1.5 &&
        Math.max(seg.y1, seg.y2) <= b.y2 + 1.5;
      const onTop =
        Math.abs(seg.y1 - b.y2) < 1.2 &&
        Math.abs(seg.y2 - b.y2) < 1.2 &&
        Math.min(seg.x1, seg.x2) >= b.x1 - 1.5 &&
        Math.max(seg.x1, seg.x2) <= b.x2 + 1.5;
      const onBottom =
        Math.abs(seg.y1 - b.y1) < 1.2 &&
        Math.abs(seg.y2 - b.y1) < 1.2 &&
        Math.min(seg.x1, seg.x2) >= b.x1 - 1.5 &&
        Math.max(seg.x1, seg.x2) <= b.x2 + 1.5;
      if (onLeft || onRight || onTop || onBottom) return false;
    }
    return true;
  });

  const n = connectorSegs.length;
  if (n === 0) return 0;

  // Build adjacency list between segments:
  // Connect segment i and segment j if an endpoint of i is within 3.2pt of segment j (or vice versa),
  // AND they are not just crossing in the middle (endpoint must be close to the other segment!).
  const adj: number[][] = Array.from({ length: n }, () => []);
  const ENDPOINT_TOL = 2.0;

  for (let i = 0; i < n; i++) {
    const a = connectorSegs[i];
    for (let j = i + 1; j < n; j++) {
      const b = connectorSegs[j];
      const touches =
        pointToSegmentDist(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2) <= ENDPOINT_TOL ||
        pointToSegmentDist(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2) <= ENDPOINT_TOL ||
        pointToSegmentDist(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2) <= ENDPOINT_TOL ||
        pointToSegmentDist(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2) <= ENDPOINT_TOL;
      if (touches) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
  }

  // Map each segment's endpoints to touching course boxes (left edge = incoming target, right edge = outgoing source)
  const segIncomingTargets: number[][] = Array.from({ length: n }, () => []);
  const segOutgoingSources: number[][] = Array.from({ length: n }, () => []);

  for (let sIdx = 0; sIdx < n; sIdx++) {
    const seg = connectorSegs[sIdx];
    const endpoints = [
      { x: seg.x1, y: seg.y1, isTip: Boolean(seg.arrowTip && Math.hypot(seg.x1 - seg.arrowTip.x, seg.y1 - seg.arrowTip.y) <= 2) },
      { x: seg.x2, y: seg.y2, isTip: Boolean(seg.arrowTip && Math.hypot(seg.x2 - seg.arrowTip.x, seg.y2 - seg.arrowTip.y) <= 2) },
    ];

    for (let cIdx = 0; cIdx < courses.length; cIdx++) {
      const box = courses[cIdx]._box;
      if (!box) continue;

      for (const ep of endpoints) {
        // Incoming target: arrowhead tip touching left/top/bottom edge, OR plain endpoint touching left edge
        if (ep.isTip) {
          if (
            touchesBoxEdge(ep.x, ep.y, box, "left", 4.5) ||
            touchesBoxEdge(ep.x, ep.y, box, "top", 4.5) ||
            touchesBoxEdge(ep.x, ep.y, box, "bottom", 4.5)
          ) {
            if (!segIncomingTargets[sIdx].includes(cIdx)) segIncomingTargets[sIdx].push(cIdx);
          }
        } else {
          if (touchesBoxEdge(ep.x, ep.y, box, "right", 4.2)) {
            if (!segOutgoingSources[sIdx].includes(cIdx)) segOutgoingSources[sIdx].push(cIdx);
          }
          if (!seg.arrowTip && touchesBoxEdge(ep.x, ep.y, box, "left", 4.2)) {
            if (!segIncomingTargets[sIdx].includes(cIdx)) segIncomingTargets[sIdx].push(cIdx);
          }
        }
      }
    }
  }

  // BFS from each connected component of connector segments
  // Even better: for each target course reached by an incoming segment, walk the connected wire graph
  // backwards (only traversing to segments with x <= targetBox.x1 + 3) to collect all source boxes!
  let edgeCount = 0;
  const courseNameCounts = new Map<string, number>();
  for (const c of courses) {
    const k = c.name.toLowerCase();
    courseNameCounts.set(k, (courseNameCounts.get(k) || 0) + 1);
  }

  for (let startSeg = 0; startSeg < n; startSeg++) {
    const targets = segIncomingTargets[startSeg];
    if (targets.length === 0) continue;

    for (const targetIdx of targets) {
      const targetCourse = courses[targetIdx];
      const targetBox = targetCourse._box;
      if (!targetBox) continue;

      const visited = new Set<number>([startSeg]);
      const queue: number[] = [startSeg];
      const foundSources = new Set<number>();

      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const srcIdx of segOutgoingSources[cur]) {
          if (srcIdx !== targetIdx && courses[srcIdx].cycle < targetCourse.cycle) {
            foundSources.add(srcIdx);
          }
        }

        for (const next of adj[cur]) {
          if (visited.has(next)) continue;
          const nextSeg = connectorSegs[next];
          // Don't wander past the target box's left edge into a different downstream chain
          if (Math.min(nextSeg.x1, nextSeg.x2) > targetBox.x1 + 4) continue;
          // If this neighbor segment is itself an incoming arrow to a DIFFERENT box, don't cross through it unless it's a shared bus
          visited.add(next);
          queue.push(next);
        }
      }

      // If multiple courses share a wire, prefer direct sources from earlier cycles
      for (const srcIdx of foundSources) {
        const src = courses[srcIdx];
        const token =
          (courseNameCounts.get(src.name.toLowerCase()) || 0) > 1 ? src.code : src.name;
        if (!targetCourse.prerequisites.includes(token)) {
          targetCourse.prerequisites.push(token);
          edgeCount += 1;
        }
      }
    }
  }

  return edgeCount;
}

/**
 * Detects and extracts a multi-column 2D visual curriculum diagram PDF
 * using exact text coordinates + vector boxes & connector lines.
 * Returns null if the PDF is NOT a horizontal multi-column diagram.
 */
export async function extractSpatialCurriculumFromPdf(
  pdfBytes: Uint8Array,
  fileName?: string
): Promise<SpatialCurriculumResult | null> {
  const pdf = await getDocumentProxy(pdfBytes);
  if (!pdf || pdf.numPages === 0 || pdf.numPages > 4) {
    return null;
  }

  // Inspect page 1 (or find first page with >= 3 horizontal cycle column headers)
  let bestPageNum = -1;
  let bestHeaders: CycleHeader[] = [];
  let bestItems: TextItem2D[] = [];
  let bestPageHeight = 600;

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const rawItems = (tc.items || []) as Array<{
      str?: string;
      transform?: number[];
      width?: number;
      height?: number;
    }>;

    const items: TextItem2D[] = [];
    for (const raw of rawItems) {
      const str = (raw.str || "").replace(/\s+/g, " ").trim();
      if (!str || !Array.isArray(raw.transform) || raw.transform.length < 6) continue;
      const x = raw.transform[4];
      const y = raw.transform[5];
      const w = Number.isFinite(raw.width) ? Math.max(0, raw.width!) : str.length * 4;
      const h =
        Number.isFinite(raw.height) && raw.height! > 0
          ? raw.height!
          : Math.abs(raw.transform[3]) || 6;
      items.push({
        str,
        x,
        y,
        w,
        h,
        xCenter: x + w / 2,
        yCenter: y + h / 2,
      });
    }

    // Find cycle headers
    const candidateHeaders: CycleHeader[] = [];
    for (const it of items) {
      const cycle = matchCycleHeader(it.str);
      if (cycle !== null) {
        candidateHeaders.push({
          cycle,
          label: it.str,
          x: it.x,
          y: it.y,
          w: it.w,
          h: it.h,
          xCenter: it.xCenter,
        });
      }
    }

    // Group headers into horizontal Y-bands (tolerance 18pt) and pick the widest band with >= 3 distinct cycles
    const bands: CycleHeader[][] = [];
    for (const h of candidateHeaders) {
      let placed = false;
      for (const band of bands) {
        if (Math.abs(band[0].y - h.y) <= 18) {
          band.push(h);
          placed = true;
          break;
        }
      }
      if (!placed) bands.push([h]);
    }

    for (const band of bands) {
      const distinct = new Map<number, CycleHeader>();
      for (const h of band) {
        if (!distinct.has(h.cycle)) distinct.set(h.cycle, h);
      }
      const cols = Array.from(distinct.values()).sort((a, b) => a.xCenter - b.xCenter);
      if (cols.length >= 3 && cols.length > bestHeaders.length) {
        bestHeaders = cols;
        bestItems = items;
        bestPageNum = p;
        bestPageHeight = vp.height;
      }
    }
  }

  if (bestPageNum === -1 || bestHeaders.length < 3) {
    return null;
  }

  const page = await pdf.getPage(bestPageNum);
  const { rects: vectorRects, segments: vectorSegments } = await extractVectorGeometry(page);

  const headerY = bestHeaders.reduce((s, h) => s + h.y, 0) / bestHeaders.length;

  // Compute column horizontal intervals [minX, maxX)
  const columns = bestHeaders.map((h, idx) => {
    const prevX = idx > 0 ? (bestHeaders[idx - 1].xCenter + h.xCenter) / 2 : -Infinity;
    const nextX =
      idx + 1 < bestHeaders.length ? (h.xCenter + bestHeaders[idx + 1].xCenter) / 2 : Infinity;
    return {
      ...h,
      minX: prevX,
      maxX: nextX,
    };
  });

  // Extract header title & plan year (above headerY + 6)
  const titleItems = bestItems
    .filter((it) => it.y > headerY + 6)
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const fullTitle = titleItems.map((t) => t.str).join(" ").trim();

  let planYear = String(new Date().getFullYear());
  const yearMatch = (fullTitle + " " + (fileName || "")).match(/\b(20[1-3]\d)\b/);
  if (yearMatch) planYear = yearMatch[1];

  let careerName = "";
  const careerRegex =
    /(?:DE\s+LA\s+(?:E\.?P\.?|ESCUELA\s+PROFESIONAL|CARRERA|FACULTAD)\s+DE\s+|CARRERA\s+DE\s+|MALLA\s+CURRICULAR\s*(?:20\d\d)?\s*(?:DE\s+LA\s+E\.?P\.?\s*DE\s+|DE\s+)?)(.+)$/i;
  const cm = fullTitle.match(careerRegex);
  if (cm && cm[1]) {
    careerName = toSpanishTitleCase(cm[1].replace(/\b20\d\d\b/g, "").trim());
  } else if (fullTitle) {
    careerName = toSpanishTitleCase(
      fullTitle
        .replace(/MALLA\s+CURRICULAR|PLAN\s+DE\s+ESTUDIOS/gi, "")
        .replace(/\b20\d\d\b/g, "")
        .trim()
    );
  }
  if (!careerName || careerName.length < 3) {
    careerName = toSpanishTitleCase(
      (fileName || "Mi Carrera Universitaria")
        .replace(/\.[^.]+$/, "")
        .replace(/[_-]+/g, " ")
        .trim()
    );
  }

  // Extract per-column header credit totals ("Créditos: 22") just below headerY
  const headerCreditsByCycle: Record<number, number> = {};
  let lowestHeaderY = headerY;
  for (const it of bestItems) {
    if (it.y <= headerY + 2 && it.y >= headerY - 22) {
      const m = it.str.match(/(?:cr[eé]ditos?|cr\.?)\s*[:.]?\s*(\d{1,2})\b/i);
      if (m) {
        const col = columns.find((c) => it.xCenter >= c.minX && it.xCenter < c.maxX);
        if (col) {
          headerCreditsByCycle[col.cycle] = Number(m[1]);
          if (it.y < lowestHeaderY) lowestHeaderY = it.y;
        }
      }
    }
  }

  // Find bottom legend / summary cutoff Y (NOTAS, LEYENDA, TOTAL, ASIGNATURAS GENERALES)
  // Search in lower 35% of page
  const legendBoundaryLimitY = bestPageHeight * 0.35;
  let legendMaxY = -Infinity;
  for (const it of bestItems) {
    if (it.y > legendBoundaryLimitY) continue;
    if (
      /^(?:NOTAS|LEYENDA|RESUMEN|TOTAL|CR\s*:|HT\s*:|HP\s*:|TH\s*:|ASIGNATURAS\s+(?:GENERALES|ESPEC[IÍ]FIC|DE\s+ESPECIALIDAD|ELECTIVAS|OBLIGATORIAS))/i.test(
        it.str
      )
    ) {
      if (it.y > legendMaxY) legendMaxY = it.y;
    }
  }

  // Also extract TOTAL credits from legend if present (e.g., "TOTAL" followed on same Y band by "218")
  let legendTotalCredits: number | null = null;
  const totalLabel = bestItems.find(
    (it) => it.y <= legendBoundaryLimitY && /^TOTAL(?:\s+DE\s+CR[EÉ]DITOS)?$/i.test(it.str)
  );
  if (totalLabel) {
    const numNearTotal = bestItems
      .filter(
        (it) =>
          Math.abs(it.y - totalLabel.y) <= 8 &&
          it.x > totalLabel.x &&
          /^\d{2,3}$/.test(it.str)
      )
      .sort((a, b) => a.x - b.x)[0];
    if (numNearTotal) {
      const val = Number(numNearTotal.str);
      if (val >= 100 && val <= 400) legendTotalCredits = val;
    }
  }

  const minCourseY = legendMaxY > -Infinity ? legendMaxY + 8 : 0;
  const maxCourseY = lowestHeaderY - 4;

  // Deduplicate vector course boxes within the diagram area (PDF often draws both fill + border rect for each box)
  const diagramRects: Rect2D[] = [];
  for (const r of vectorRects) {
    const midY = (r.y1 + r.y2) / 2;
    if (midY < minCourseY || midY > maxCourseY) continue;
    const dup = diagramRects.some(
      (ex) =>
        Math.abs(ex.x1 - r.x1) <= 3 &&
        Math.abs(ex.y1 - r.y1) <= 3 &&
        Math.abs(ex.x2 - r.x2) <= 3 &&
        Math.abs(ex.y2 - r.y2) <= 3
    );
    if (!dup) diagramRects.push(r);
  }

  // Filter body text items strictly inside course area
  const bodyItems = bestItems.filter((it) => it.y >= minCourseY && it.y <= maxCourseY);

  const courses: SpatialCurriculumCourse[] = [];

  for (const col of columns) {
    const colItems = bodyItems
      .filter((it) => it.xCenter >= col.minX && it.xCenter < col.maxX)
      .sort((a, b) => b.y - a.y || a.x - b.x);

    if (colItems.length === 0) continue;

    // Check if vector rectangles cleanly enclose this column's items
    const colRects = diagramRects
      .filter((r) => {
        const cx = (r.x1 + r.x2) / 2;
        return cx >= col.minX && cx < col.maxX;
      })
      .sort((a, b) => b.y2 - a.y2);

    const groups: Array<{ items: TextItem2D[]; box?: { x1: number; y1: number; x2: number; y2: number } }> = [];

    if (colRects.length >= 2) {
      // Group text items by exact enclosing vector rectangle!
      const assigned = new Set<TextItem2D>();
      for (const rect of colRects) {
        const inside = colItems.filter(
          (it) =>
            !assigned.has(it) &&
            it.xCenter >= rect.x1 - 3 &&
            it.xCenter <= rect.x2 + 3 &&
            it.yCenter >= rect.y1 - 3 &&
            it.yCenter <= rect.y2 + 3
        );
        if (inside.length > 0) {
          inside.forEach((it) => assigned.add(it));
          groups.push({
            items: inside.sort((a, b) => b.y - a.y || a.x - b.x),
            box: { x1: rect.x1, y1: rect.y1, x2: rect.x2, y2: rect.y2 },
          });
        }
      }
    } else {
      // Fallback: cluster vertically using metrics lines ("2CR 1HT 2HP 3TH") + vertical gaps
      // First merge text items on the same horizontal line (within 2.5pt Y)
      let current: TextItem2D[] = [];
      let prevY = colItems[0].y;
      let prevH = Math.max(colItems[0].h, 4);

      for (const it of colItems) {
        const yGap = prevY - it.y;
        const gapThreshold = Math.max(14, prevH * 3.1);

        if (current.length > 0 && yGap > gapThreshold) {
          groups.push({ items: current });
          current = [];
        }

        current.push(it);
        prevY = it.y;
        prevH = Math.max(it.h, 4);

        // If this item is a metrics line (e.g., "2CR 1HT 2HP 3TH"), it closes the current course box
        if (isMetricsLine(it.str)) {
          groups.push({ items: current });
          current = [];
        }
      }
      if (current.length > 0) {
        groups.push({ items: current });
      }
    }

    let colCourseIdx = 0;
    for (const grp of groups) {
      // Merge items on the same Y-line (within 2.2pt) left-to-right
      const lineBuckets: Array<{ y: number; parts: TextItem2D[] }> = [];
      for (const it of grp.items) {
        const bucket = lineBuckets.find((b) => Math.abs(b.y - it.y) <= 2.2);
        if (bucket) {
          bucket.parts.push(it);
        } else {
          lineBuckets.push({ y: it.y, parts: [it] });
        }
      }
      const lines = lineBuckets
        .sort((a, b) => b.y - a.y)
        .map((b) =>
          b.parts
            .sort((a, c) => a.x - c.x)
            .map((p) => p.str)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim()
        )
        .filter(Boolean);

      if (lines.length === 0) continue;

      let credits: number | null = null;
      const nonMetricLines: string[] = [];

      for (const line of lines) {
        if (isMetricsLine(line)) {
          const cr = extractCreditsFromText(line);
          if (cr !== null) credits = cr;
        } else {
          const inlineCr = extractCreditsFromText(line);
          if (inlineCr !== null && credits === null) {
            credits = inlineCr;
            const stripped = line
              .replace(/\b\d+(?:\.\d+)?\s*(?:CR|CR[EÉ]D(?:ITOS?)?)\b.*$/i, "")
              .trim();
            if (stripped) nonMetricLines.push(stripped);
          } else {
            nonMetricLines.push(line);
          }
        }
      }

      const { code: detectedCode, remainingLines } = extractCodeFromLines(nonMetricLines);
      const rawName = remainingLines.join(" ").replace(/\s+/g, " ").trim();
      if (!rawName || rawName.length < 3) continue;
      if (/^(?:cr[eé]ditos?|total|notas|leyenda)$/i.test(rawName)) continue;

      colCourseIdx += 1;
      const cleanName = toSpanishTitleCase(rawName);
      const isElective = /\belectiv[oa]s?\b/i.test(cleanName);

      // Compute approximate box if vector box wasn't available
      const fallbackBox = grp.box ?? {
        x1: Math.min(...grp.items.map((i) => i.x)) - 4,
        y1: Math.min(...grp.items.map((i) => i.y)) - 4,
        x2: Math.max(...grp.items.map((i) => i.x + i.w)) + 4,
        y2: Math.max(...grp.items.map((i) => i.y + i.h)) + 4,
      };

      courses.push({
        code: detectedCode || `C${col.cycle}-${colCourseIdx}`,
        name: cleanName.slice(0, 120),
        cycle: col.cycle,
        credits: credits ?? 3,
        prerequisites: [],
        type: isElective ? "electivo" : "obligatorio",
        _box: fallbackBox,
      });
    }
  }

  // Must have detected a meaningful curriculum diagram (>= 10 courses across >= 3 cycles)
  const distinctCycles = new Set(courses.map((c) => c.cycle)).size;
  if (courses.length < 10 || distinctCycles < 3) {
    return null;
  }

  // Trace vector prerequisite connector lines directly from the PDF geometry!
  const vectorEdgesFound = traceVectorPrerequisites(courses, vectorSegments);

  const sumCredits = courses.reduce((s, c) => s + c.credits, 0);
  const headerCreditsSum = Object.values(headerCreditsByCycle).reduce((s, v) => s + v, 0);
  const maxCycle = courses.reduce((m, c) => Math.max(m, c.cycle), columns.length);
  const requiredCredits = legendTotalCredits || headerCreditsSum || sumCredits || 200;

  // Build structured column-by-column transcript (used if Gemini enriches prerequisites/metadata)
  const transcriptLines: string[] = [
    `TÍTULO: ${fullTitle || careerName}`,
    `TOTAL CRÉDITOS: ${requiredCredits}`,
  ];
  for (const col of columns) {
    const colCourses = courses.filter((c) => c.cycle === col.cycle);
    const hdrCr = headerCreditsByCycle[col.cycle];
    transcriptLines.push(
      `\n=== CICLO ${col.cycle} (${col.label}${hdrCr ? ` | Créditos: ${hdrCr}` : ""}) ===`
    );
    for (const c of colCourses) {
      const prereqNote =
        c.prerequisites.length > 0 ? ` | Prerreq: ${c.prerequisites.join(", ")}` : "";
      transcriptLines.push(
        `- [${c.code}] ${c.name} (${c.credits} cr, ${c.type}${prereqNote})`
      );
    }
  }

  return {
    careerName: careerName.slice(0, 100),
    university: "",
    planYear,
    totalCycles: Math.max(maxCycle, columns.length),
    requiredCredits,
    courses: courses.map(({ _box: _unused, ...rest }) => rest),
    headerCreditsByCycle,
    vectorEdgesFound,
    structuredTranscript: transcriptLines.join("\n"),
  };
}
