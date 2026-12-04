import type { PunchingPlanDiagram } from '../modules/types'

export type PlanShape = {
  width: number
  height: number
  label: string
}

export type PunchingPlanGeometry = {
  column: PlanShape
  main: PlanShape
  zone?: PlanShape
  outer?: PlanShape
  maxWidth: number
  maxHeight: number
  centroidX: number
  centroidLabel: string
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
    zone,
    outer,
    maxWidth: outer?.width ?? main.width,
    maxHeight: outer?.height ?? main.height,
    centroidX,
    centroidLabel: `xc = ${dimensionFormat.format(centroidX)} мм`,
  }
}
