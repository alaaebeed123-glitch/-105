import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { normalizeEmail } from './academyStore';
import type {
  AnnotationPoint,
  AnnotationShape,
  AnnotationStroke,
  AnnotationStrokeKind,
} from '../components/annotation/types';

const MAX_CLOUD_STROKES_PER_PAGE = 300;
const MAX_POINTS_PER_STROKE = 180;
const SIMPLIFY_EPSILON_NORM = 0.35;

const VALID_STROKE_KINDS = new Set<AnnotationStrokeKind>([
  'pen',
  'fountain',
  'pencil',
  'highlighter',
  'tape',
]);

export function buildMushafPageSurfaceId(pageNum: number, studentId?: string | null): string {
  const cleanId = (studentId || '').trim();
  return cleanId ? `mushaf:student:${cleanId}:page:${pageNum}` : `mushaf:page:${pageNum}`;
}

export function parseMushafPageSurfaceId(
  surfaceId: string
): { pageNum: number; studentId?: string } | null {
  const studentMatch = surfaceId.match(/^mushaf:student:([^:]+):page:(\d+)$/);
  if (studentMatch) {
    const pageNum = Number(studentMatch[2]);
    if (Number.isFinite(pageNum) && pageNum >= 1 && pageNum <= 604) {
      return { studentId: studentMatch[1], pageNum };
    }
    return null;
  }
  const plainMatch = surfaceId.match(/^mushaf:page:(\d+)$/);
  if (plainMatch) {
    const pageNum = Number(plainMatch[1]);
    if (Number.isFinite(pageNum) && pageNum >= 1 && pageNum <= 604) {
      return { pageNum };
    }
  }
  return null;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function sqSegDist(p: AnnotationPoint, a: AnnotationPoint, b: AnnotationPoint): number {
  let x = a.x;
  let y = a.y;
  let dx = b.x - x;
  let dy = b.y - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = b.x;
      y = b.y;
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = p.x - x;
  dy = p.y - y;
  return dx * dx + dy * dy;
}

function simplifyPointsRdp(
  points: ReadonlyArray<AnnotationPoint>,
  epsilon: number
): AnnotationPoint[] {
  const len = points.length;
  if (len <= 3) return points.slice();
  const sqEps = epsilon * epsilon;
  const keep = new Uint8Array(len);
  keep[0] = 1;
  keep[len - 1] = 1;

  const stack: number[] = [0, len - 1];
  while (stack.length > 0) {
    const last = stack.pop()!;
    const first = stack.pop()!;
    let maxDist = 0;
    let maxIdx = -1;
    for (let i = first + 1; i < last; i += 1) {
      const dist = sqSegDist(points[i], points[first], points[last]);
      if (dist > maxDist) {
        maxDist = dist;
        maxIdx = i;
      }
    }
    if (maxDist > sqEps && maxIdx !== -1) {
      keep[maxIdx] = 1;
      if (maxIdx - first > 1) {
        stack.push(first, maxIdx);
      }
      if (last - maxIdx > 1) {
        stack.push(maxIdx, last);
      }
    }
  }

  const out: AnnotationPoint[] = [];
  for (let i = 0; i < len; i += 1) {
    if (keep[i]) out.push(points[i]);
  }
  return out;
}

function downsamplePoints(points: ReadonlyArray<AnnotationPoint>): AnnotationPoint[] {
  const len = points.length;
  if (len <= MAX_POINTS_PER_STROKE) {
    return points.slice();
  }
  const out: AnnotationPoint[] = [];
  const step = (len - 1) / (MAX_POINTS_PER_STROKE - 1);
  for (let i = 0; i < MAX_POINTS_PER_STROKE; i += 1) {
    const idx = i === MAX_POINTS_PER_STROKE - 1 ? len - 1 : Math.round(i * step);
    out.push(points[idx]);
  }
  return out;
}

function sanitizePoint(p: AnnotationPoint): AnnotationPoint {
  const clean: AnnotationPoint = {
    x: round1(Number(p.x) || 0),
    y: round1(Number(p.y) || 0),
    pressure: round2(Number.isFinite(p.pressure) ? p.pressure : 0.5),
    t: Math.round(Number(p.t) || 0),
  };
  if (typeof p.tiltX === 'number' && Number.isFinite(p.tiltX)) {
    clean.tiltX = Math.round(p.tiltX);
  }
  if (typeof p.tiltY === 'number' && Number.isFinite(p.tiltY)) {
    clean.tiltY = Math.round(p.tiltY);
  }
  return clean;
}

function packPointsString(points: ReadonlyArray<AnnotationPoint>): string {
  const len = points.length;
  if (len === 0) return '';
  const parts = new Array<string>(len);
  let prevT = Math.round(Number(points[0].t) || 0);
  for (let i = 0; i < len; i += 1) {
    const pt = points[i];
    const x10 = Math.round((Number(pt.x) || 0) * 10);
    const y10 = Math.round((Number(pt.y) || 0) * 10);
    const pr100 = Math.round((Number.isFinite(pt.pressure) ? pt.pressure : 0.5) * 100);
    const curT = Math.round(Number(pt.t) || 0);
    const dt = i === 0 ? 0 : Math.max(0, Math.min(9999, curT - prevT));
    prevT = curT;
    const hasTilt =
      (typeof pt.tiltX === 'number' && Number.isFinite(pt.tiltX) && pt.tiltX !== 0) ||
      (typeof pt.tiltY === 'number' && Number.isFinite(pt.tiltY) && pt.tiltY !== 0);
    if (hasTilt) {
      const tx = Math.round(pt.tiltX || 0);
      const ty = Math.round(pt.tiltY || 0);
      parts[i] = `${x10},${y10},${pr100},${dt},${tx},${ty}`;
    } else if (pr100 !== 50 || (i > 0 && dt !== 16)) {
      parts[i] = `${x10},${y10},${pr100},${dt}`;
    } else {
      parts[i] = `${x10},${y10}`;
    }
  }
  return parts.join(';');
}

function unpackPointsString(packed: string): AnnotationPoint[] {
  if (!packed) return [];
  const segs = packed.split(';');
  const out: AnnotationPoint[] = [];
  let accT = 0;
  for (let i = 0; i < segs.length; i += 1) {
    const seg = segs[i];
    if (!seg) continue;
    const f = seg.split(',');
    if (f.length < 2) continue;
    const x = Number(f[0]) / 10;
    const y = Number(f[1]) / 10;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const pr = f.length >= 3 ? Number(f[2]) / 100 : 0.5;
    const dt = f.length >= 4 ? Number(f[3]) : i === 0 ? 0 : 16;
    accT += Number.isFinite(dt) && dt >= 0 ? dt : 16;
    const pt: AnnotationPoint = {
      x: round1(x),
      y: round1(y),
      pressure: round2(Number.isFinite(pr) ? pr : 0.5),
      t: accT,
    };
    if (f.length >= 6) {
      const tx = Number(f[4]);
      const ty = Number(f[5]);
      if (Number.isFinite(tx)) pt.tiltX = Math.round(tx);
      if (Number.isFinite(ty)) pt.tiltY = Math.round(ty);
    }
    out.push(pt);
  }
  return out;
}

function sanitizeShape(shape: AnnotationShape | undefined): AnnotationShape | undefined {
  if (!shape || typeof shape !== 'object' || !('type' in shape)) return undefined;
  switch (shape.type) {
    case 'line':
      return {
        type: 'line',
        x1: round1(shape.x1),
        y1: round1(shape.y1),
        x2: round1(shape.x2),
        y2: round1(shape.y2),
      };
    case 'arc':
      return {
        type: 'arc',
        x1: round1(shape.x1),
        y1: round1(shape.y1),
        cx: round1(shape.cx),
        cy: round1(shape.cy),
        x2: round1(shape.x2),
        y2: round1(shape.y2),
      };
    case 'ellipse': {
      const out: Extract<AnnotationShape, { type: 'ellipse' }> = {
        type: 'ellipse',
        cx: round1(shape.cx),
        cy: round1(shape.cy),
        rx: round1(shape.rx),
        ry: round1(shape.ry),
      };
      if (typeof shape.rotation === 'number' && Number.isFinite(shape.rotation)) {
        out.rotation = round2(shape.rotation);
      }
      if (typeof shape.isCircle === 'boolean') {
        out.isCircle = shape.isCircle;
      }
      return out;
    }
    case 'polygon':
      return {
        type: 'polygon',
        closed: Boolean(shape.closed),
        points: (shape.points || []).slice(0, 64).map((pt) => ({
          x: round1(pt.x),
          y: round1(pt.y),
        })),
      };
    case 'arrow': {
      const out: Extract<AnnotationShape, { type: 'arrow' }> = {
        type: 'arrow',
        x1: round1(shape.x1),
        y1: round1(shape.y1),
        x2: round1(shape.x2),
        y2: round1(shape.y2),
        leftX: round1(shape.leftX),
        leftY: round1(shape.leftY),
        rightX: round1(shape.rightX),
        rightY: round1(shape.rightY),
      };
      if (typeof shape.cx === 'number' && Number.isFinite(shape.cx)) out.cx = round1(shape.cx);
      if (typeof shape.cy === 'number' && Number.isFinite(shape.cy)) out.cy = round1(shape.cy);
      if (typeof shape.bidirectional === 'boolean') out.bidirectional = shape.bidirectional;
      if (typeof shape.tailLeftX === 'number' && Number.isFinite(shape.tailLeftX)) {
        out.tailLeftX = round1(shape.tailLeftX);
      }
      if (typeof shape.tailLeftY === 'number' && Number.isFinite(shape.tailLeftY)) {
        out.tailLeftY = round1(shape.tailLeftY);
      }
      if (typeof shape.tailRightX === 'number' && Number.isFinite(shape.tailRightX)) {
        out.tailRightX = round1(shape.tailRightX);
      }
      if (typeof shape.tailRightY === 'number' && Number.isFinite(shape.tailRightY)) {
        out.tailRightY = round1(shape.tailRightY);
      }
      return out;
    }
    case 'brace':
      return {
        type: 'brace',
        x1: round1(shape.x1),
        y1: round1(shape.y1),
        x2: round1(shape.x2),
        y2: round1(shape.y2),
        depth: round1(shape.depth),
      };
    case 'curve':
      return {
        type: 'curve',
        points: (shape.points || []).slice(0, 120).map((pt) => ({
          x: round1(pt.x),
          y: round1(pt.y),
        })),
      };
    default:
      return undefined;
  }
}

interface CompactFirestoreStroke {
  id: string;
  kind: AnnotationStrokeKind;
  color: string;
  size: number;
  opacity: number;
  p: string;
  smoothing?: number;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  dashOffset?: number;
  nibAngleDeg?: number;
  revealed?: boolean;
  tapePattern?: 'striped' | 'solid' | 'dots';
  shape?: AnnotationShape;
}

/**
 * Encodes strokes into compact Firestore map objects where all points are packed into a
 * single string `p` instead of hundreds of nested MapValues (~30x-60x smaller & faster writes/pushes).
 */
function encodeStrokesForFirestore(
  strokes: ReadonlyArray<AnnotationStroke>
): CompactFirestoreStroke[] {
  const sliced = strokes.slice(-MAX_CLOUD_STROKES_PER_PAGE);
  const out: CompactFirestoreStroke[] = [];
  for (const s of sliced) {
    if (!s || typeof s.id !== 'string' || !VALID_STROKE_KINDS.has(s.kind)) continue;
    const cleanShape = sanitizeShape(s.shape);
    const rawPoints = Array.isArray(s.points) ? s.points : [];
    const reducedPoints = cleanShape
      ? rawPoints.length >= 2
        ? [rawPoints[0], rawPoints[rawPoints.length - 1]]
        : rawPoints
      : downsamplePoints(simplifyPointsRdp(rawPoints, SIMPLIFY_EPSILON_NORM));
    const packed = packPointsString(reducedPoints);
    if (!packed && !cleanShape) continue;

    const clean: CompactFirestoreStroke = {
      id: s.id.slice(0, 96),
      kind: s.kind,
      color: typeof s.color === 'string' ? s.color.slice(0, 32) : '#0032C4',
      size: round2(Number(s.size) || 3),
      opacity: round2(Number.isFinite(s.opacity) ? s.opacity : 1),
      p: packed,
    };
    if (typeof s.smoothing === 'number' && Number.isFinite(s.smoothing)) {
      clean.smoothing = round2(s.smoothing);
    }
    if (s.lineStyle === 'solid' || s.lineStyle === 'dashed' || s.lineStyle === 'dotted') {
      clean.lineStyle = s.lineStyle;
    }
    if (typeof s.dashOffset === 'number' && Number.isFinite(s.dashOffset)) {
      clean.dashOffset = round1(s.dashOffset);
    }
    if (typeof s.nibAngleDeg === 'number' && Number.isFinite(s.nibAngleDeg)) {
      clean.nibAngleDeg = round1(s.nibAngleDeg);
    }
    if (typeof s.revealed === 'boolean') {
      clean.revealed = s.revealed;
    }
    if (s.tapePattern === 'striped' || s.tapePattern === 'solid' || s.tapePattern === 'dots') {
      clean.tapePattern = s.tapePattern;
    }
    if (cleanShape) {
      clean.shape = cleanShape;
    }
    out.push(clean);
  }
  return out;
}

export function sanitizeStrokesForFirestore(
  strokes: ReadonlyArray<AnnotationStroke | (Partial<AnnotationStroke> & { p?: string })>
): AnnotationStroke[] {
  const sliced = strokes.slice(-MAX_CLOUD_STROKES_PER_PAGE);
  const out: AnnotationStroke[] = [];
  for (const s of sliced) {
    if (!s || typeof s.id !== 'string' || !s.kind || !VALID_STROKE_KINDS.has(s.kind)) continue;
    const packedStr = 'p' in s && typeof s.p === 'string' ? s.p : null;
    const cleanPoints =
      packedStr !== null
        ? unpackPointsString(packedStr)
        : Array.isArray(s.points)
          ? downsamplePoints(s.points).map(sanitizePoint)
          : [];
    const cleanShape = sanitizeShape(s.shape);
    if (cleanPoints.length === 0 && !cleanShape) continue;

    const clean: AnnotationStroke = {
      id: s.id.slice(0, 96),
      kind: s.kind,
      color: typeof s.color === 'string' ? s.color.slice(0, 32) : '#0032C4',
      size: round2(Number(s.size) || 3),
      opacity: round2(typeof s.opacity === 'number' && Number.isFinite(s.opacity) ? s.opacity : 1),
      points: cleanPoints,
    };
    if (typeof s.smoothing === 'number' && Number.isFinite(s.smoothing)) {
      clean.smoothing = round2(s.smoothing);
    }
    if (s.lineStyle === 'solid' || s.lineStyle === 'dashed' || s.lineStyle === 'dotted') {
      clean.lineStyle = s.lineStyle;
    }
    if (typeof s.dashOffset === 'number' && Number.isFinite(s.dashOffset)) {
      clean.dashOffset = round1(s.dashOffset);
    }
    if (typeof s.nibAngleDeg === 'number' && Number.isFinite(s.nibAngleDeg)) {
      clean.nibAngleDeg = round1(s.nibAngleDeg);
    }
    if (typeof s.revealed === 'boolean') {
      clean.revealed = s.revealed;
    }
    if (s.tapePattern === 'striped' || s.tapePattern === 'solid' || s.tapePattern === 'dots') {
      clean.tapePattern = s.tapePattern;
    }
    if (cleanShape) {
      clean.shape = cleanShape;
    }
    out.push(clean);
  }
  return out;
}

function shapeSignature(shape: AnnotationShape | undefined): string {
  if (!shape) return '';
  switch (shape.type) {
    case 'line':
      return `L:${round1(shape.x1)},${round1(shape.y1)},${round1(shape.x2)},${round1(shape.y2)}`;
    case 'arc':
      return `C:${round1(shape.x1)},${round1(shape.y1)},${round1(shape.cx)},${round1(shape.cy)},${round1(shape.x2)},${round1(shape.y2)}`;
    case 'ellipse':
      return `E:${round1(shape.cx)},${round1(shape.cy)},${round1(shape.rx)},${round1(shape.ry)},${round2(shape.rotation ?? 0)},${shape.isCircle ? 1 : 0}`;
    case 'polygon':
      return `P:${shape.closed ? 1 : 0}:${shape.points.map((v) => `${round1(v.x)},${round1(v.y)}`).join(',')}`;
    case 'arrow':
      return `A:${round1(shape.x1)},${round1(shape.y1)},${round1(shape.x2)},${round1(shape.y2)},${shape.bidirectional ? 1 : 0}`;
    case 'brace':
      return `B:${round1(shape.x1)},${round1(shape.y1)},${round1(shape.x2)},${round1(shape.y2)},${round1(shape.depth)}`;
    case 'curve':
      return `U:${shape.points.length}:${shape.points.map((v) => `${round1(v.x)},${round1(v.y)}`).join(',')}`;
    default:
      return '';
  }
}

/**
 * Fast, allocation-light canonical signature that matches identically between
 * local full-resolution strokes and simplified/packed cloud strokes.
 */
export function computeStrokesSignature(strokes: ReadonlyArray<AnnotationStroke>): string {
  if (!strokes || strokes.length === 0) return 'empty';
  const start = Math.max(0, strokes.length - MAX_CLOUD_STROKES_PER_PAGE);
  let count = 0;
  let body = '';
  for (let i = start; i < strokes.length; i += 1) {
    const s = strokes[i];
    if (!s || typeof s.id !== 'string' || !VALID_STROKE_KINDS.has(s.kind)) continue;
    const pts = Array.isArray(s.points) ? s.points : [];
    const cleanShape = s.shape;
    if (pts.length === 0 && !cleanShape) continue;
    count += 1;
    const first = pts[0];
    const last = pts[pts.length - 1];
    body += `${s.id.slice(0, 96)}:${s.kind}:${(typeof s.color === 'string' ? s.color : '#0032C4').slice(0, 32)}:${round2(Number(s.size) || 3)}:${round2(Number.isFinite(s.opacity) ? s.opacity : 1)}:${s.revealed ? 1 : 0}:${first ? `${round1(first.x)},${round1(first.y)}` : ''}:${last ? `${round1(last.x)},${round1(last.y)}` : ''}:${shapeSignature(cleanShape)};`;
  }
  return count === 0 ? 'empty' : `${count}|${body}`;
}

// Track known document existence per (studentId:pageId) so writes skip redundant getDoc round-trips,
// and coalesce rapid in-flight writes to the latest payload for near-instant live sync.
const knownDocExists = new Map<string, boolean>();
const activeDocWriteLoop = new Map<string, Promise<void>>();
const latestPendingDocWrite = new Map<
  string,
  {
    studentId: string;
    pageNum: number;
    pageId: string;
    path: string;
    strokes: CompactFirestoreStroke[];
    updatedByEmail: string;
  }
>();

async function executeSingleDocWrite(payload: {
  studentId: string;
  pageNum: number;
  pageId: string;
  path: string;
  strokes: CompactFirestoreStroke[];
  updatedByEmail: string;
}): Promise<void> {
  const { studentId, pageNum, pageId, path, strokes, updatedByEmail } = payload;
  const docKey = `${studentId}:${pageId}`;
  const ref = doc(db, 'academyStudents', studentId, 'mushafAnnotations', pageId);

  try {
    let exists = knownDocExists.get(docKey);
    if (exists === undefined) {
      const snap = await getDoc(ref);
      exists = snap.exists();
      knownDocExists.set(docKey, exists);
    }

    if (strokes.length === 0) {
      if (exists) {
        knownDocExists.set(docKey, false);
        await deleteDoc(ref);
      }
      return;
    }

    if (exists) {
      try {
        await updateDoc(ref, {
          strokes,
          updatedByEmail,
          updatedAt: serverTimestamp(),
        });
        knownDocExists.set(docKey, true);
        return;
      } catch (updateErr) {
        const code =
          updateErr && typeof updateErr === 'object' && 'code' in updateErr
            ? String((updateErr as { code?: unknown }).code || '')
            : '';
        if (code !== 'not-found') {
          throw updateErr;
        }
        // Fallback if doc was deleted remotely between snapshot and update
        knownDocExists.set(docKey, false);
      }
    }

    await setDoc(ref, {
      id: pageId,
      studentId,
      pageNum,
      strokes,
      updatedByEmail,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    knownDocExists.set(docKey, true);
  } catch (error) {
    knownDocExists.delete(docKey);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveStudentMushafPageAnnotations(opts: {
  studentId: string;
  pageNum: number;
  strokes: ReadonlyArray<AnnotationStroke>;
  actorEmail: string;
}): Promise<void> {
  const studentId = opts.studentId.trim();
  const pageNum = Math.round(opts.pageNum);
  const updatedByEmail = normalizeEmail(opts.actorEmail);
  if (!studentId || !updatedByEmail || pageNum < 1 || pageNum > 604) {
    return;
  }
  const pageId = `page_${pageNum}`;
  const docKey = `${studentId}:${pageId}`;
  const path = `academyStudents/${studentId}/mushafAnnotations/${pageId}`;
  const encoded = encodeStrokesForFirestore(opts.strokes);

  // Store latest desired state; if a write loop is already running for this page,
  // it will immediately flush this latest state once the current write settles (zero backlog).
  latestPendingDocWrite.set(docKey, {
    studentId,
    pageNum,
    pageId,
    path,
    strokes: encoded,
    updatedByEmail,
  });

  const existingLoop = activeDocWriteLoop.get(docKey);
  if (existingLoop) {
    await existingLoop;
    return;
  }

  const loopPromise = (async () => {
    while (true) {
      const nextPayload = latestPendingDocWrite.get(docKey);
      if (!nextPayload) break;
      latestPendingDocWrite.delete(docKey);
      await executeSingleDocWrite(nextPayload);
    }
  })().finally(() => {
    activeDocWriteLoop.delete(docKey);
  });

  activeDocWriteLoop.set(docKey, loopPromise);
  await loopPromise;
}

export interface MushafAnnotationSnapshotMeta {
  hasPendingWrites: boolean;
  fromCache: boolean;
}

export function subscribeStudentMushafPageAnnotations(
  studentId: string,
  pageNum: number,
  onData: (
    strokes: AnnotationStroke[],
    exists: boolean,
    meta: MushafAnnotationSnapshotMeta
  ) => void
): Unsubscribe {
  const cleanId = studentId.trim();
  const safePage = Math.round(pageNum);
  if (!cleanId || safePage < 1 || safePage > 604) {
    return () => {};
  }
  const pageId = `page_${safePage}`;
  const docKey = `${cleanId}:${pageId}`;
  const path = `academyStudents/${cleanId}/mushafAnnotations/${pageId}`;
  const ref = doc(db, 'academyStudents', cleanId, 'mushafAnnotations', pageId);

  return onSnapshot(
    ref,
    (snap) => {
      const meta: MushafAnnotationSnapshotMeta = {
        hasPendingWrites: snap.metadata.hasPendingWrites,
        fromCache: snap.metadata.fromCache,
      };
      const exists = snap.exists();
      if (!meta.hasPendingWrites) {
        knownDocExists.set(docKey, exists);
      }
      if (!exists) {
        onData([], false, meta);
        return;
      }
      const data = snap.data();
      const rawStrokes = Array.isArray(data.strokes)
        ? (data.strokes as Array<Partial<AnnotationStroke> & { p?: string }>)
        : [];
      onData(sanitizeStrokesForFirestore(rawStrokes), true, meta);
    },
    (error) => {
      console.warn(`[mushafAnnotations] subscription warning on ${path}:`, error);
    }
  );
}
