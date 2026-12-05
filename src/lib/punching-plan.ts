import type { PunchingPlanDiagram } from '../modules/types'

export type PlanShape = {
  width: number
  height: number
  label: string
}

export type PunchingPlanGeometry = {
  column: PlanShape
  main: PlanShape
  accounted?: PlanShape
  zone?: PlanShape
  outer?: PlanShape
  maxWidth: number
  maxHeight: number
  centroidX: number
  centroidLabel: string
}

export const PUNCHING_PLAN_COLORS = {
  background: '#f8fbfd',
  grid: '#dfeaf1',
  frame: '#a7bac7',
  column: '#263b53',
  main: '#0064e6',
  accounted: '#007d7a',
  zone: '#a6536b',
  zoneFill: '#f7e8ed',
  outer: '#6f51a5',
  barAccounted: '#007d7a',
  barOuter: '#f8fbfd',
  dimension: '#536b7d',
  axis: '#9bb0be',
} as const

export type PunchingBarPoint = {
  x: number
  y: number
  row: number
  accounted: boolean
}

const dimensionFormat = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 2,
})

const dimensionsLabel = (
  shape: PunchingPlanDiagram['shape'],
  width: number,
  height: number,
) =>
  shape === 'circle'
    ? `Ø ${dimensionFormat.format(width)} мм`
    : `${dimensionFormat.format(width)} × ${dimensionFormat.format(height)} мм`

export const formatPlanDimension = (value: number) =>
  dimensionFormat.format(value)

function addSegmentBars(
  points: PunchingBarPoint[],
  start: { x: number; y: number },
  end: { x: number; y: number },
  pitch: number,
  row: number,
  accounted: boolean,
  includeEnd = false,
) {
  const length = Math.hypot(end.x - start.x, end.y - start.y)
  const divisions = Math.max(1, Math.ceil(length / pitch))
  const last = includeEnd ? divisions : divisions - 1
  for (let index = 0; index <= last; index += 1) {
    const ratio = index / divisions
    points.push({
      x: start.x + (end.x - start.x) * ratio,
      y: start.y + (end.y - start.y) * ratio,
      row,
      accounted,
    })
  }
}

export function getPunchingReinforcementBars(
  diagram: PunchingPlanDiagram,
): PunchingBarPoint[] {
  const reinforcement = diagram.reinforcement
  if (!reinforcement) return []

  const columnWidth = diagram.shape === 'circle'
    ? diagram.diameter
    : diagram.shape === 'wall-end'
      ? diagram.wallThickness
      : diagram.columnX
  const columnHeight = diagram.shape === 'circle'
    ? diagram.diameter
    : diagram.shape === 'wall-end'
      ? diagram.wallThickness
      : diagram.columnY
  const points: PunchingBarPoint[] = []

  reinforcement.rowOffsets.forEach((offset, row) => {
    const accounted = offset <= diagram.h0 + 1e-9
    if (diagram.shape === 'circle') {
      const radius = columnWidth / 2 + offset
      const count = Math.max(
        1,
        Math.ceil((2 * Math.PI * radius) / reinforcement.tangentialSpacing),
      )
      for (let index = 0; index < count; index += 1) {
        const angle = -Math.PI / 2 + (2 * Math.PI * index) / count
        points.push({
          x: radius * Math.cos(angle),
          y: radius * Math.sin(angle),
          row,
          accounted,
        })
      }
      return
    }

    const left = -columnWidth / 2 - offset
    const right = columnWidth / 2 + offset
    const top = -columnHeight / 2 - offset
    const bottom = columnHeight / 2 + offset
    const topLeft = { x: left, y: top }
    const topRight = { x: right, y: top }
    const bottomRight = { x: right, y: bottom }
    const bottomLeft = { x: left, y: bottom }
    const common = [reinforcement.tangentialSpacing, row, accounted] as const

    addSegmentBars(points, topLeft, topRight, ...common)
    addSegmentBars(points, topRight, bottomRight, ...common)
    addSegmentBars(points, bottomRight, bottomLeft, ...common)
    if (diagram.shape === 'wall-end') {
      points.push({ ...bottomLeft, row, accounted })
    } else {
      addSegmentBars(points, bottomLeft, topLeft, ...common)
    }
  })

  return points
}

export function getPunchingPlanGeometry(
  diagram: PunchingPlanDiagram,
): PunchingPlanGeometry {
  const columnWidth = diagram.shape === 'circle'
    ? diagram.diameter
    : diagram.shape === 'wall-end'
      ? diagram.wallThickness
      : diagram.columnX
  const columnHeight = diagram.shape === 'circle'
    ? diagram.diameter
    : diagram.shape === 'wall-end'
      ? diagram.wallThickness
      : diagram.columnY
  const zoneOffset = 2 * (diagram.csw ?? 0)

  const column = {
    width: columnWidth,
    height: columnHeight,
    label: diagram.shape === 'wall-end'
      ? `a = ${dimensionFormat.format(columnHeight)} мм`
      : dimensionsLabel(diagram.shape, columnWidth, columnHeight),
  }
  const main = {
    width: columnWidth + diagram.h0,
    height: columnHeight + diagram.h0,
    label: dimensionsLabel(
      diagram.shape,
      columnWidth + diagram.h0,
      columnHeight + diagram.h0,
    ),
  }
  const accounted = diagram.csw !== undefined
    ? {
        width: columnWidth + 2 * diagram.h0,
        height: columnHeight + 2 * diagram.h0,
        label: dimensionsLabel(
          diagram.shape,
          columnWidth + 2 * diagram.h0,
          columnHeight + 2 * diagram.h0,
        ),
      }
    : undefined
  const zone = diagram.csw !== undefined
    ? {
        width: columnWidth + zoneOffset,
        height: columnHeight + zoneOffset,
        label: `csw = ${dimensionFormat.format(diagram.csw)} мм`,
      }
    : undefined
  const outer = diagram.csw !== undefined
    ? {
        width: columnWidth + zoneOffset + diagram.h0,
        height: columnHeight + zoneOffset + diagram.h0,
        label: dimensionsLabel(
          diagram.shape,
          columnWidth + zoneOffset + diagram.h0,
          columnHeight + zoneOffset + diagram.h0,
        ),
      }
    : undefined

  const centroidX = diagram.shape === 'wall-end'
    ? main.width / 6
    : 0

  return {
    column,
    main,
    accounted,
    zone,
    outer,
    maxWidth: outer?.width ?? main.width,
    maxHeight: outer?.height ?? main.height,
    centroidX,
    centroidLabel: `xc = ${dimensionFormat.format(centroidX)} мм`,
  }
}
