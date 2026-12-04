import { z } from "zod";

export const openingSchema = z.object({
  id: z.string().min(1).max(50),
  shape: z.enum(["rectangular", "circular"]),
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite(),
  height: z.number().finite(),
  diameter: z.number().finite(),
});

export type OpeningInput = z.infer<typeof openingSchema>;
export type ColumnShape = "rectangular" | "circular" | "pylonEnd";

export interface Point {
  x: number;
  y: number;
}

export interface LineContourElement {
  kind: "line";
  a: Point;
  b: Point;
}

export interface ArcContourElement {
  kind: "arc";
  center: Point;
  radius: number;
  a1: number;
  a2: number;
}

export type ContourElement = LineContourElement | ArcContourElement;

export interface ContourSectionProperties {
  u: number;
  wbx: number;
  wby: number;
  eccentricityX: number;
  eccentricityY: number;
  ibx: number;
  iby: number;
}

export interface OpeningTangent {
  angle: number;
  point: Point;
  contourPoint: Point | null;
}

export interface OpeningEvaluation {
  id: string;
  distance: number;
  limit: number;
  isDimensionValid: boolean;
  overlapsLoadArea: boolean;
  considered: boolean;
  affectsContour: boolean;
  removedLength: number;
  tangents: OpeningTangent[];
}

export interface ExcludedContourElement {
  element: ContourElement;
  openingIds: string[];
}

export interface OpeningsGeometry {
  base: ContourElement[];
  remaining: ContourElement[];
  excluded: ExcludedContourElement[];
  items: OpeningEvaluation[];
  removedLength: number;
  properties: ContourSectionProperties;
}

interface EvaluateOpeningsInput {
  columnShape: ColumnShape;
  slabThickness: number;
  baseA: number;
  baseB: number;
  contourA: number;
  contourB: number;
}

const EPS = 1e-9;
const TAU = 2 * Math.PI;
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
const normalizeAngle = (angle: number) => ((angle % TAU) + TAU) % TAU;
const pointOnRay = (angle: number, radius = 1): Point => ({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });

function angleInInterval(angle: number, start: number, end: number) {
  return normalizeAngle(angle - start) <= normalizeAngle(end - start) + EPS;
}

function elementLength(element: ContourElement) {
  return element.kind === "line"
    ? Math.hypot(element.b.x - element.a.x, element.b.y - element.a.y)
    : element.radius * (element.a2 - element.a1);
}

function elementPoint(element: ContourElement, t: number): Point {
  if (element.kind === "line") {
    return {
      x: element.a.x + (element.b.x - element.a.x) * t,
      y: element.a.y + (element.b.y - element.a.y) * t,
    };
  }
  const angle = element.a1 + (element.a2 - element.a1) * t;
  return {
    x: element.center.x + element.radius * Math.cos(angle),
    y: element.center.y + element.radius * Math.sin(angle),
  };
}

function sliceElement(element: ContourElement, t1: number, t2: number): ContourElement {
  if (element.kind === "line") return { ...element, a: elementPoint(element, t1), b: elementPoint(element, t2) };
  const delta = element.a2 - element.a1;
  return { ...element, a1: element.a1 + delta * t1, a2: element.a1 + delta * t2 };
}

/** Луч из центра грузовой площадки; t — параметр положения на участке контура. */
function rayIntersectionParameter(element: ContourElement, angle: number): number | null {
  const ray = pointOnRay(angle);
  if (element.kind === "arc") {
    const delta = normalizeAngle(angle - element.a1);
    return delta <= element.a2 - element.a1 + EPS ? Math.min(1, delta / (element.a2 - element.a1)) : null;
  }

  const vector = { x: element.b.x - element.a.x, y: element.b.y - element.a.y };
  const denominator = cross(vector, ray);
  if (Math.abs(denominator) < EPS) return null;
  const t = cross(ray, element.a) / denominator;
  const rayDistance = cross(element.a, vector) / cross(ray, vector);
  return t >= -EPS && t <= 1 + EPS && rayDistance >= -EPS ? Math.min(1, Math.max(0, t)) : null;
}

function createLine(a: Point, b: Point): LineContourElement {
  return { kind: "line", a, b };
}

/** Контур в математических осях: X вправо, Y вверх, начало — центр площадки. */
export function createBaseContour(shape: ColumnShape, lx: number, ly: number): ContourElement[] {
  if (shape === "circular") {
    const radius = lx / 2;
    return Array.from({ length: 4 }, (_, index): ArcContourElement => ({
      kind: "arc",
      center: { x: 0, y: 0 },
      radius,
      a1: index * Math.PI / 2,
      a2: (index + 1) * Math.PI / 2,
    }));
  }

  const left = -lx / 2;
  const right = lx / 2;
  const bottom = -ly / 2;
  const top = ly / 2;
  const elements: ContourElement[] = [
    createLine({ x: left, y: bottom }, { x: right, y: bottom }),
    createLine({ x: right, y: bottom }, { x: right, y: top }),
    createLine({ x: right, y: top }, { x: left, y: top }),
  ];
  if (shape === "rectangular") elements.push(createLine({ x: left, y: top }, { x: left, y: bottom }));
  return elements;
}

function openingVertices(opening: OpeningInput): Point[] {
  if (opening.shape === "circular") return [];
  return [
    { x: opening.x - opening.width / 2, y: opening.y - opening.height / 2 },
    { x: opening.x + opening.width / 2, y: opening.y - opening.height / 2 },
    { x: opening.x + opening.width / 2, y: opening.y + opening.height / 2 },
    { x: opening.x - opening.width / 2, y: opening.y + opening.height / 2 },
  ];
}

function dimensionsValid(opening: OpeningInput) {
  return Number.isFinite(opening.x) && Number.isFinite(opening.y) && (opening.shape === "circular"
    ? Number.isFinite(opening.diameter) && opening.diameter > 0
    : Number.isFinite(opening.width) && Number.isFinite(opening.height) && opening.width > 0 && opening.height > 0);
}

/** Минимальное расстояние между границами грузовой площадки и отверстия. */
function distanceToLoadArea(opening: OpeningInput, input: EvaluateOpeningsInput) {
  if (input.columnShape === "circular") {
    if (opening.shape === "circular") {
      return Math.hypot(opening.x, opening.y) - input.baseA / 2 - opening.diameter / 2;
    }
    const dx = Math.max(0, Math.abs(opening.x) - opening.width / 2);
    const dy = Math.max(0, Math.abs(opening.y) - opening.height / 2);
    return Math.hypot(dx, dy) - input.baseA / 2;
  }

  if (opening.shape === "circular") {
    const dx = Math.max(0, Math.abs(opening.x) - input.baseA / 2);
    const dy = Math.max(0, Math.abs(opening.y) - input.baseB / 2);
    return Math.hypot(dx, dy) - opening.diameter / 2;
  }

  const dx = Math.max(0, Math.abs(opening.x) - input.baseA / 2 - opening.width / 2);
  const dy = Math.max(0, Math.abs(opening.y) - input.baseB / 2 - opening.height / 2);
  return Math.hypot(dx, dy);
}

/** Две опорные касательные из начала координат к выпуклому отверстию. */
function openingSector(opening: OpeningInput) {
  const centerAngle = Math.atan2(opening.y, opening.x);
  if (opening.shape === "circular") {
    const centerDistance = Math.hypot(opening.x, opening.y);
    const radius = opening.diameter / 2;
    if (!(centerDistance > radius)) return null;
    const halfAngle = Math.asin(radius / centerDistance);
    const tangentLength = Math.sqrt(centerDistance ** 2 - radius ** 2);
    const perpendicular = { x: -opening.y / centerDistance, y: opening.x / centerDistance };
    const radialScale = radius ** 2 / centerDistance ** 2;
    const tangentScale = radius * tangentLength / centerDistance ** 2;
    return {
      start: centerAngle - halfAngle,
      end: centerAngle + halfAngle,
      points: [
        {
          x: opening.x * radialScale - perpendicular.x * tangentScale,
          y: opening.y * radialScale - perpendicular.y * tangentScale,
        },
        {
          x: opening.x * radialScale + perpendicular.x * tangentScale,
          y: opening.y * radialScale + perpendicular.y * tangentScale,
        },
      ],
    };
  }

  const vertices = openingVertices(opening);
  const relativeAngles = vertices.map((point) => {
    const raw = Math.atan2(point.y, point.x);
    return Math.atan2(Math.sin(raw - centerAngle), Math.cos(raw - centerAngle));
  });
  const minimum = Math.min(...relativeAngles);
  const maximum = Math.max(...relativeAngles);
  return {
    start: centerAngle + minimum,
    end: centerAngle + maximum,
    points: [vertices[relativeAngles.indexOf(minimum)], vertices[relativeAngles.indexOf(maximum)]],
  };
}

function arcContains(element: ArcContourElement, angle: number) {
  return normalizeAngle(angle - element.a1) <= element.a2 - element.a1 + EPS;
}

/** Интегрирование по оставшимся прямым и дуговым участкам тонкого контура. */
export function calculateContourProperties(elements: ContourElement[]): ContourSectionProperties {
  let u = 0;
  let sumX = 0;
  let sumY = 0;
  let ixOrigin = 0;
  let iyOrigin = 0;

  for (const element of elements) {
    const length = elementLength(element);
    if (!(length > 0)) continue;
    u += length;
    if (element.kind === "line") {
      const { a, b } = element;
      sumX += length * (a.x + b.x) / 2;
      sumY += length * (a.y + b.y) / 2;
      ixOrigin += length * (a.y ** 2 + a.y * b.y + b.y ** 2) / 3;
      iyOrigin += length * (a.x ** 2 + a.x * b.x + b.x ** 2) / 3;
    } else {
      const { radius: r, a1, a2 } = element;
      const delta = a2 - a1;
      sumX += r ** 2 * (Math.sin(a2) - Math.sin(a1));
      sumY += -(r ** 2) * (Math.cos(a2) - Math.cos(a1));
      ixOrigin += r ** 3 * (delta / 2 - (Math.sin(2 * a2) - Math.sin(2 * a1)) / 4);
      iyOrigin += r ** 3 * (delta / 2 + (Math.sin(2 * a2) - Math.sin(2 * a1)) / 4);
    }
  }

  if (!(u > EPS)) return { u: 0, wbx: 0, wby: 0, eccentricityX: 0, eccentricityY: 0, ibx: 0, iby: 0 };
  const xc = sumX / u;
  const yc = sumY / u;
  const ibx = Math.max(0, ixOrigin - yc ** 2 * u);
  const iby = Math.max(0, iyOrigin - xc ** 2 * u);
  const xValues: number[] = [];
  const yValues: number[] = [];

  for (const element of elements) {
    xValues.push(elementPoint(element, 0).x, elementPoint(element, 1).x);
    yValues.push(elementPoint(element, 0).y, elementPoint(element, 1).y);
    if (element.kind === "arc") {
      for (const angle of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
        if (arcContains(element, angle)) {
          xValues.push(element.center.x + element.radius * Math.cos(angle));
          yValues.push(element.center.y + element.radius * Math.sin(angle));
        }
      }
    }
  }

  const yExtent = Math.max(...yValues.map((value) => Math.abs(value - yc)), 0);
  const xExtent = Math.max(...xValues.map((value) => Math.abs(value - xc)), 0);
  return {
    u,
    wbx: yExtent > EPS ? ibx / yExtent : 0,
    wby: xExtent > EPS ? iby / xExtent : 0,
    eccentricityX: xc,
    eccentricityY: yc,
    ibx,
    iby,
  };
}

export function evaluateOpenings(
  openings: OpeningInput[],
  input: EvaluateOpeningsInput,
): OpeningsGeometry {
  const base = createBaseContour(input.columnShape, input.contourA, input.contourB);
  const limit = 6 * input.slabThickness;
  const items: OpeningEvaluation[] = openings.map((opening) => {
    const isDimensionValid = dimensionsValid(opening);
    const rawDistance = isDimensionValid ? distanceToLoadArea(opening, input) : 0;
    const distance = Number.isFinite(rawDistance) ? Math.max(0, rawDistance) : 0;
    const overlapsLoadArea = isDimensionValid && rawDistance <= EPS;
    return {
      id: opening.id,
      distance,
      limit,
      isDimensionValid,
      overlapsLoadArea,
      considered: isDimensionValid && !overlapsLoadArea && limit > 0 && rawDistance < limit - EPS,
      affectsContour: false,
      removedLength: 0,
      tangents: [],
    };
  });

  const sectors = openings.map((opening, index) => items[index].considered ? openingSector(opening) : null);
  const active = sectors.flatMap((sector, index) => sector ? [{ sector, openingIndex: index }] : []);
  const remaining: ContourElement[] = [];
  const excluded: ExcludedContourElement[] = [];
  const removedByOpening = openings.map(() => 0);

  for (const element of base) {
    const parameters = [0, 1];
    for (const { sector } of active) {
      for (const angle of [sector.start, sector.end]) {
        const parameter = rayIntersectionParameter(element, angle);
        if (parameter !== null) parameters.push(parameter);
      }
    }
    const unique = parameters
      .sort((a, b) => a - b)
      .filter((value, index, values) => index === 0 || Math.abs(value - values[index - 1]) > EPS);

    for (let index = 0; index < unique.length - 1; index += 1) {
      const start = unique[index];
      const end = unique[index + 1];
      if (end - start <= EPS) continue;
      const part = sliceElement(element, start, end);
      const midpoint = elementPoint(part, 0.5);
      const angle = Math.atan2(midpoint.y, midpoint.x);
      const matching = active.filter(({ sector }) => angleInInterval(angle, sector.start, sector.end));
      const length = elementLength(part);
      for (const { sector, openingIndex } of active) {
        if (angleInInterval(angle, sector.start, sector.end)) removedByOpening[openingIndex] += length;
      }
      if (matching.length > 0) {
        excluded.push({ element: part, openingIds: matching.map(({ openingIndex }) => openings[openingIndex].id) });
      } else {
        remaining.push(part);
      }
    }
  }

  items.forEach((item, index) => {
    const sector = sectors[index];
    item.removedLength = removedByOpening[index];
    item.affectsContour = removedByOpening[index] > EPS;
    if (!sector) return;
    item.tangents = [sector.start, sector.end].map((angle, tangentIndex) => {
      let contourPoint: Point | null = null;
      for (const element of base) {
        const parameter = rayIntersectionParameter(element, angle);
        if (parameter !== null) {
          contourPoint = elementPoint(element, parameter);
          break;
        }
      }
      return { angle, point: sector.points[tangentIndex], contourPoint };
    });
  });

  const removedLength = excluded.reduce((sum, item) => sum + elementLength(item.element), 0);
  return {
    base,
    remaining,
    excluded,
    items,
    removedLength,
    properties: calculateContourProperties(remaining),
  };
}
