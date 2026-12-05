import type {
  ModuleInput,
  PunchingHole,
  PunchingHoleResult,
  PunchingPlanDiagram,
} from '../modules/types'

const TAU = 2 * Math.PI
const EPSILON = 1e-8
export const MAX_PUNCHING_HOLES = 8

export type PunchingContourPart =
  | {
      kind: 'line'
      x1: number
      y1: number
      x2: number
      y2: number
      length: number
      active: boolean
      excludedBy: string[]
    }
  | {
      kind: 'arc'
      radius: number
      startAngle: number
      endAngle: number
      length: number
      active: boolean
      excludedBy: string[]
    }

export type PunchingContourMetrics = {
  totalPerimeter: number
  perimeter: number
  excludedLength: number
  centroidX: number
  centroidY: number
  modulusX: number
  modulusY: number
  parts: PunchingContourPart[]
}

export type PunchingHoleGeometry = {
  hole: PunchingHole
  gap: number
  influenceLimit: number
  withinInfluence: boolean
  sector: { start: number; end: number }
  tangentRays: Array<{ x: number; y: number }>
}

export type PunchingHoleAnalysis = {
  main: PunchingContourMetrics
  outer?: PunchingContourMetrics
  holes: PunchingHoleResult[]
  holeGeometry: PunchingHoleGeometry[]
  hasAccountedHoles: boolean
}

export type PunchingContourInput = Pick<
  PunchingPlanDiagram,
  'shape' | 'h0' | 'slabThickness' | 'csw'
> &
  (
    | { shape: 'rectangle'; columnX: number; columnY: number }
    | { shape: 'circle'; diameter: number }
    | { shape: 'wall-end'; wallThickness: number }
  ) & { holes: PunchingHole[] }

type BaseLine = {
  kind: 'line'
  x1: number
  y1: number
  x2: number
  y2: number
}

type BaseArc = {
  kind: 'arc'
  radius: number
  startAngle: number
  endAngle: number
}

type BasePart = BaseLine | BaseArc

type Point = { x: number; y: number }

const normalizeAngle = (angle: number) => {
  const normalized = angle % TAU
  return normalized < 0 ? normalized + TAU : normalized
}

const signedAngleDifference = (angle: number, reference: number) =>
  Math.atan2(Math.sin(angle - reference), Math.cos(angle - reference))

const angleInSector = (
  angle: number,
  sector: { start: number; end: number },
) => {
  const span = sector.end - sector.start
  const offset = normalizeAngle(angle - sector.start)
  return offset <= span + EPSILON || Math.abs(offset - TAU) <= EPSILON
}

const cross = (
  first: { x: number; y: number },
  second: { x: number; y: number },
) => first.x * second.y - first.y * second.x

const rectangleDistanceToOrigin = (
  x: number,
  y: number,
  width: number,
  height: number,
) => Math.hypot(
  Math.max(Math.abs(x) - width / 2, 0),
  Math.max(Math.abs(y) - height / 2, 0),
)

function rectanglePairGap(
  first: { x: number; y: number; width: number; height: number },
  second: { x: number; y: number; width: number; height: number },
) {
  const gapX = Math.max(
    Math.abs(first.x - second.x) - (first.width + second.width) / 2,
    0,
  )
  const gapY = Math.max(
    Math.abs(first.y - second.y) - (first.height + second.height) / 2,
    0,
  )
  return Math.hypot(gapX, gapY)
}

function holePairGap(first: PunchingHole, second: PunchingHole) {
  if (first.shape === 'circle' && second.shape === 'circle') {
    return Math.hypot(first.x - second.x, first.y - second.y) -
      (first.diameter! + second.diameter!) / 2
  }
  if (first.shape === 'rectangle' && second.shape === 'rectangle') {
    return rectanglePairGap(
      { x: first.x, y: first.y, width: first.width!, height: first.height! },
      { x: second.x, y: second.y, width: second.width!, height: second.height! },
    )
  }
  const rectangle = first.shape === 'rectangle' ? first : second
  const circle = first.shape === 'circle' ? first : second
  return rectangleDistanceToOrigin(
    circle.x - rectangle.x,
    circle.y - rectangle.y,
    rectangle.width!,
    rectangle.height!,
  ) - circle.diameter! / 2
}

function getColumn(input: PunchingContourInput) {
  if (input.shape === 'circle') {
    return {
      shape: 'circle' as const,
      radius: input.diameter / 2,
      width: input.diameter,
      height: input.diameter,
    }
  }
  const width = input.shape === 'wall-end' ? input.wallThickness : input.columnX
  const height = input.shape === 'wall-end' ? input.wallThickness : input.columnY
  return { shape: 'rectangle' as const, width, height }
}

function getHoleGap(input: PunchingContourInput, hole: PunchingHole) {
  const column = getColumn(input)
  if (column.shape === 'circle') {
    return hole.shape === 'circle'
      ? Math.hypot(hole.x, hole.y) - column.radius - hole.diameter! / 2
      : rectangleDistanceToOrigin(hole.x, hole.y, hole.width!, hole.height!) -
          column.radius
  }

  if (hole.shape === 'circle') {
    return rectangleDistanceToOrigin(
      hole.x,
      hole.y,
      column.width,
      column.height,
    ) - hole.diameter! / 2
  }

  return rectanglePairGap(
    { x: 0, y: 0, width: column.width, height: column.height },
    { x: hole.x, y: hole.y, width: hole.width!, height: hole.height! },
  )
}

function getHoleSector(hole: PunchingHole) {
  if (hole.shape === 'circle') {
    const radius = hole.diameter! / 2
    const distance = Math.hypot(hole.x, hole.y)
    const centerAngle = Math.atan2(hole.y, hole.x)
    const halfAngle = Math.asin(radius / distance)
    const tangentLength = Math.sqrt(distance ** 2 - radius ** 2)
    const start = centerAngle - halfAngle
    const end = centerAngle + halfAngle
    return {
      sector: { start, end },
      tangentRays: [start, end].map((angle) => ({
        x: tangentLength * Math.cos(angle),
        y: tangentLength * Math.sin(angle),
      })),
    }
  }

  const corners = [
    { x: hole.x - hole.width! / 2, y: hole.y - hole.height! / 2 },
    { x: hole.x + hole.width! / 2, y: hole.y - hole.height! / 2 },
    { x: hole.x + hole.width! / 2, y: hole.y + hole.height! / 2 },
    { x: hole.x - hole.width! / 2, y: hole.y + hole.height! / 2 },
  ]
  const centerAngle = Math.atan2(hole.y, hole.x)
  const rays = corners.map((point) => ({
    point,
    angle: Math.atan2(point.y, point.x),
    relativeAngle: signedAngleDifference(Math.atan2(point.y, point.x), centerAngle),
  }))
  const first = rays.reduce((minimum, ray) =>
    ray.relativeAngle < minimum.relativeAngle ? ray : minimum,
  )
  const second = rays.reduce((maximum, ray) =>
    ray.relativeAngle > maximum.relativeAngle ? ray : maximum,
  )
  return {
    sector: { start: first.angle, end: first.angle + second.relativeAngle - first.relativeAngle },
    tangentRays: [first.point, second.point],
  }
}

function validateHoleGeometry(input: PunchingContourInput, holes: PunchingHole[]) {
  if (!Number.isFinite(input.slabThickness) || input.slabThickness <= 0) {
    throw new Error('Введите положительную толщину плиты h.')
  }
  if (holes.length > MAX_PUNCHING_HOLES) {
    throw new Error(`Можно задать не более ${MAX_PUNCHING_HOLES} отверстий.`)
  }

  holes.forEach((hole, index) => {
    const label = `Отверстие ${index + 1}`
    if (![hole.x, hole.y].every(Number.isFinite)) {
      throw new Error(`${label}: координаты центра должны быть числами.`)
    }
    if (hole.shape === 'circle') {
      if (!Number.isFinite(hole.diameter) || hole.diameter! <= 0) {
        throw new Error(`${label}: диаметр должен быть больше нуля.`)
      }
    } else if (
      !Number.isFinite(hole.width) ||
      !Number.isFinite(hole.height) ||
      hole.width! <= 0 ||
      hole.height! <= 0
    ) {
      throw new Error(`${label}: ширина и высота должны быть больше нуля.`)
    }

    if (getHoleGap(input, hole) <= EPSILON) {
      throw new Error(
        `${label} пересекает грузовую площадку или касается её. Измените положение или размеры.`,
      )
    }
    for (let otherIndex = 0; otherIndex < index; otherIndex += 1) {
      if (holePairGap(hole, holes[otherIndex]) <= EPSILON) {
        throw new Error(
          `${label} пересекает отверстие ${otherIndex + 1} или касается его. Разнесите отверстия.`,
        )
      }
    }
  })
}

export function parsePunchingHoles(input: ModuleInput): PunchingHole[] {
  const count = input.holeCount ?? 0
  if (!Number.isInteger(count) || count < 0 || count > MAX_PUNCHING_HOLES) {
    throw new Error(`Число отверстий должно быть целым: от 0 до ${MAX_PUNCHING_HOLES}.`)
  }

  return Array.from({ length: count }, (_, index) => {
    const number = index + 1
    const shapeCode = input[`hole${number}Shape`]
    if (shapeCode !== 0 && shapeCode !== 1) {
      throw new Error(`Отверстие ${number}: выберите прямоугольную или круглую форму.`)
    }
    const common = {
      id: `hole-${number}`,
      x: input[`hole${number}X`],
      y: input[`hole${number}Y`],
    }
    return shapeCode === 1
      ? { ...common, shape: 'circle', diameter: input[`hole${number}Diameter`] }
      : {
          ...common,
          shape: 'rectangle',
          width: input[`hole${number}Width`],
          height: input[`hole${number}Height`],
        }
  })
}

function createBaseParts(input: PunchingContourInput, offset: number): BasePart[] {
  const column = getColumn(input)
  if (column.shape === 'circle') {
    const radius = column.radius + offset
    return Array.from({ length: 4 }, (_, index) => ({
      kind: 'arc',
      radius,
      startAngle: index * Math.PI / 2,
      endAngle: (index + 1) * Math.PI / 2,
    }))
  }

  const left = -column.width / 2 - offset
  const right = column.width / 2 + offset
  const top = -column.height / 2 - offset
  const bottom = column.height / 2 + offset
  const parts: BasePart[] = [
    { kind: 'line', x1: left, y1: top, x2: right, y2: top },
    { kind: 'line', x1: right, y1: top, x2: right, y2: bottom },
    { kind: 'line', x1: right, y1: bottom, x2: left, y2: bottom },
  ]
  if (input.shape !== 'wall-end') {
    parts.push({ kind: 'line', x1: left, y1: bottom, x2: left, y2: top })
  }
  return parts
}

function splitLine(line: BaseLine, sectors: Array<{ start: number; end: number }>) {
  const dx = line.x2 - line.x1
  const dy = line.y2 - line.y1
  const segment = { x: dx, y: dy }
  const start = { x: line.x1, y: line.y1 }
  const parameters = [0, 1]

  for (const sector of sectors) {
    for (const angle of [sector.start, sector.end]) {
      const ray = { x: Math.cos(angle), y: Math.sin(angle) }
      const denominator = cross(ray, segment)
      if (Math.abs(denominator) <= EPSILON) continue
      const rayDistance = cross(start, segment) / denominator
      const parameter = cross(start, ray) / cross(ray, segment)
      if (
        rayDistance >= -EPSILON &&
        parameter > EPSILON &&
        parameter < 1 - EPSILON
      ) {
        parameters.push(parameter)
      }
    }
  }

  return [...new Set(parameters.map((value) => Number(value.toFixed(12))))]
    .sort((first, second) => first - second)
}

function splitArc(
  arc: BaseArc,
  sectors: Array<{ start: number; end: number }>,
) {
  const span = arc.endAngle - arc.startAngle
  const angles = [arc.startAngle, arc.endAngle]
  for (const sector of sectors) {
    for (const boundary of [sector.start, sector.end]) {
      const offset = normalizeAngle(boundary - arc.startAngle)
      if (offset > EPSILON && offset < span - EPSILON) {
        angles.push(arc.startAngle + offset)
      }
    }
  }
  return [...new Set(angles.map((value) => Number(value.toFixed(12))))]
    .sort((first, second) => first - second)
}

function createContourParts(
  baseParts: BasePart[],
  holeGeometry: PunchingHoleGeometry[],
): PunchingContourPart[] {
  const influential = holeGeometry.filter((detail) => detail.withinInfluence)
  const sectors = influential.map((detail) => detail.sector)
  const parts: PunchingContourPart[] = []

  for (const base of baseParts) {
    if (base.kind === 'line') {
      const parameters = splitLine(base, sectors)
      const length = Math.hypot(base.x2 - base.x1, base.y2 - base.y1)
      for (let index = 0; index < parameters.length - 1; index += 1) {
        const start = parameters[index]
        const end = parameters[index + 1]
        const middle = (start + end) / 2
        const pointAt = (parameter: number): Point => ({
          x: base.x1 + (base.x2 - base.x1) * parameter,
          y: base.y1 + (base.y2 - base.y1) * parameter,
        })
        const first = pointAt(start)
        const second = pointAt(end)
        const midpoint = pointAt(middle)
        const angle = Math.atan2(midpoint.y, midpoint.x)
        const excludedBy = influential
          .filter((detail) => angleInSector(angle, detail.sector))
          .map((detail) => detail.hole.id)
        parts.push({
          kind: 'line',
          x1: first.x,
          y1: first.y,
          x2: second.x,
          y2: second.y,
          length: length * (end - start),
          active: excludedBy.length === 0,
          excludedBy,
        })
      }
    } else {
      const angles = splitArc(base, sectors)
      for (let index = 0; index < angles.length - 1; index += 1) {
        const startAngle = angles[index]
        const endAngle = angles[index + 1]
        const middleAngle = (startAngle + endAngle) / 2
        const excludedBy = influential
          .filter((detail) => angleInSector(middleAngle, detail.sector))
          .map((detail) => detail.hole.id)
        parts.push({
          kind: 'arc',
          radius: base.radius,
          startAngle,
          endAngle,
          length: base.radius * (endAngle - startAngle),
          active: excludedBy.length === 0,
          excludedBy,
        })
      }
    }
  }
  return parts
}

function arcContainsAngle(startAngle: number, endAngle: number, angle: number) {
  return normalizeAngle(angle - startAngle) <= endAngle - startAngle + EPSILON
}

function getMaximumDistances(parts: PunchingContourPart[], centroidX: number, centroidY: number) {
  let maximumX = 0
  let maximumY = 0
  const update = (x: number, y: number) => {
    maximumX = Math.max(maximumX, Math.abs(x - centroidX))
    maximumY = Math.max(maximumY, Math.abs(y - centroidY))
  }

  for (const part of parts) {
    if (!part.active) continue
    if (part.kind === 'line') {
      update(part.x1, part.y1)
      update(part.x2, part.y2)
      continue
    }

    const angles = [part.startAngle, part.endAngle]
    for (let quadrant = -4; quadrant <= 8; quadrant += 1) {
      const angle = quadrant * Math.PI / 2
      if (arcContainsAngle(part.startAngle, part.endAngle, angle)) {
        angles.push(angle)
      }
    }
    for (const angle of angles) {
      update(part.radius * Math.cos(angle), part.radius * Math.sin(angle))
    }
  }
  return { maximumX, maximumY }
}

function calculateMetrics(parts: PunchingContourPart[]): PunchingContourMetrics {
  const activeParts = parts.filter((part) => part.active)
  const totalPerimeter = parts.reduce((sum, part) => sum + part.length, 0)
  const perimeter = activeParts.reduce((sum, part) => sum + part.length, 0)
  if (perimeter <= EPSILON) {
    throw new Error('Отверстия исключают весь расчётный контур. Измените их положение или размеры.')
  }

  let integralX = 0
  let integralY = 0
  let integralX2 = 0
  let integralY2 = 0
  for (const part of activeParts) {
    if (part.kind === 'line') {
      integralX += part.length * (part.x1 + part.x2) / 2
      integralY += part.length * (part.y1 + part.y2) / 2
      integralX2 += part.length *
        (part.x1 ** 2 + part.x1 * part.x2 + part.x2 ** 2) / 3
      integralY2 += part.length *
        (part.y1 ** 2 + part.y1 * part.y2 + part.y2 ** 2) / 3
    } else {
      const { radius: r, startAngle: a, endAngle: b } = part
      const delta = b - a
      integralX += r ** 2 * (Math.sin(b) - Math.sin(a))
      integralY += r ** 2 * (-Math.cos(b) + Math.cos(a))
      integralX2 += r ** 3 *
        (delta / 2 + (Math.sin(2 * b) - Math.sin(2 * a)) / 4)
      integralY2 += r ** 3 *
        (delta / 2 - (Math.sin(2 * b) - Math.sin(2 * a)) / 4)
    }
  }

  const centroidX = integralX / perimeter
  const centroidY = integralY / perimeter
  const { maximumX, maximumY } = getMaximumDistances(parts, centroidX, centroidY)
  const inertiaX = Math.max(0, integralX2 - perimeter * centroidX ** 2)
  const inertiaY = Math.max(0, integralY2 - perimeter * centroidY ** 2)
  if (maximumX <= EPSILON || maximumY <= EPSILON) {
    throw new Error('Не удалось определить моменты сопротивления расчётного контура.')
  }

  return {
    totalPerimeter,
    perimeter,
    excludedLength: totalPerimeter - perimeter,
    centroidX,
    centroidY,
    modulusX: inertiaX / maximumX,
    modulusY: inertiaY / maximumY,
    parts,
  }
}

function analyzeContour(
  input: PunchingContourInput,
  offset: number,
  holeGeometry: PunchingHoleGeometry[],
) {
  return calculateMetrics(
    createContourParts(createBaseParts(input, offset), holeGeometry),
  )
}

export function analyzePunchingContours(
  input: PunchingContourInput,
): PunchingHoleAnalysis {
  validateHoleGeometry(input, input.holes)
  const influenceLimit = 6 * input.slabThickness
  const holeGeometry = input.holes.map((hole) => {
    const gap = getHoleGap(input, hole)
    const { sector, tangentRays } = getHoleSector(hole)
    return {
      hole,
      gap,
      influenceLimit,
      withinInfluence: gap < influenceLimit,
      sector,
      tangentRays,
    }
  })

  const main = analyzeContour(input, input.h0 / 2, holeGeometry)
  const outer = input.csw !== undefined
    ? analyzeContour(input, input.csw + input.h0 / 2, holeGeometry)
    : undefined
  const holes = holeGeometry.map((detail) => {
    const excludedLength = main.parts
      .filter((part) => part.excludedBy.includes(detail.hole.id))
      .reduce((sum, part) => sum + part.length, 0)
    const outerExcludedLength = outer?.parts
      .filter((part) => part.excludedBy.includes(detail.hole.id))
      .reduce((sum, part) => sum + part.length, 0)
    const accounted = detail.withinInfluence && excludedLength > EPSILON
    const status = !detail.withinInfluence
      ? 'Нет — расстояние ≥ 6h'
      : !accounted
        ? 'Нет — сектор вне основного контура'
        : 'Да — часть контура исключена'
    return {
      ...detail.hole,
      gap: detail.gap,
      influenceLimit,
      withinInfluence: detail.withinInfluence,
      accounted,
      excludedLength,
      ...(outerExcludedLength !== undefined ? { outerExcludedLength } : {}),
      status,
    }
  })

  return {
    main,
    outer,
    holes,
    holeGeometry,
    hasAccountedHoles: main.excludedLength > EPSILON,
  }
}

export function getPunchingContourInput(
  diagram: PunchingPlanDiagram,
): PunchingContourInput {
  const common = {
    h0: diagram.h0,
    slabThickness: diagram.slabThickness,
    csw: diagram.csw,
    holes: diagram.holes ?? [],
  }
  return diagram.shape === 'circle'
    ? { ...common, shape: 'circle', diameter: diagram.diameter }
    : diagram.shape === 'wall-end'
      ? { ...common, shape: 'wall-end', wallThickness: diagram.wallThickness }
      : {
          ...common,
          shape: 'rectangle',
          columnX: diagram.columnX,
          columnY: diagram.columnY,
        }
}

export function analyzePunchingDiagram(diagram: PunchingPlanDiagram) {
  return analyzePunchingContours(getPunchingContourInput(diagram))
}
