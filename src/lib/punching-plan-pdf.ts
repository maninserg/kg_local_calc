import type { jsPDF as JsPDF } from 'jspdf'
import type { PunchingPlanDiagram } from '../modules/types'
import {
  formatPlanDimension,
  getPunchingPlanGeometry,
  getPunchingReinforcementBars,
  PUNCHING_PLAN_COLORS,
} from './punching-plan'
import type { PlanShape } from './punching-plan'

type Rgb = [number, number, number]

const rgb = (hex: string): Rgb => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
]

const setDrawColor = (pdf: JsPDF, color: string) => pdf.setDrawColor(...rgb(color))
const setFillColor = (pdf: JsPDF, color: string) => pdf.setFillColor(...rgb(color))
const setTextColor = (pdf: JsPDF, color: string) => pdf.setTextColor(...rgb(color))

function drawShape(
  pdf: JsPDF,
  diagram: PunchingPlanDiagram,
  shape: PlanShape,
  centerX: number,
  centerY: number,
  scale: number,
  style?: string,
  open = false,
) {
  const width = shape.width * scale
  const height = shape.height * scale

  if (diagram.shape === 'circle') {
    pdf.circle(centerX, centerY, width / 2, style)
    return
  }

  if (diagram.shape === 'wall-end' && open) {
    const left = centerX - width / 2
    const right = centerX + width / 2
    const top = centerY - height / 2
    const bottom = centerY + height / 2

    pdf.line(left, top, right, top)
    pdf.line(right, top, right, bottom)
    pdf.line(right, bottom, left, bottom)
    return
  }

  pdf.rect(centerX - width / 2, centerY - height / 2, width, height, style)
}

function drawHorizontalDimension(
  pdf: JsPDF,
  x1: number,
  x2: number,
  y: number,
  label: string,
  sourceY?: number,
) {
  setDrawColor(pdf, PUNCHING_PLAN_COLORS.dimension)
  setTextColor(pdf, PUNCHING_PLAN_COLORS.dimension)
  pdf.setLineWidth(0.2)
  pdf.setLineDashPattern([], 0)
  if (sourceY !== undefined) {
    pdf.line(x1, sourceY, x1, y + 1.2)
    pdf.line(x2, sourceY, x2, y + 1.2)
  }
  pdf.line(x1, y, x2, y)
  pdf.line(x1, y - 1.2, x1, y + 1.2)
  pdf.line(x2, y - 1.2, x2, y + 1.2)
  pdf.setFont('DejaVuSans', 'normal')
  pdf.setFontSize(6.5)
  const textWidth = pdf.getTextWidth(label)
  setDrawColor(pdf, PUNCHING_PLAN_COLORS.background)
  setFillColor(pdf, PUNCHING_PLAN_COLORS.background)
  pdf.rect((x1 + x2) / 2 - textWidth / 2 - 1, y - 4.2, textWidth + 2, 3.5, 'FD')
  setTextColor(pdf, PUNCHING_PLAN_COLORS.dimension)
  pdf.text(label, (x1 + x2) / 2, y - 1.2, { align: 'center' })
}

function drawSheet(pdf: JsPDF, x: number, y: number, width: number, height: number) {
  setDrawColor(pdf, PUNCHING_PLAN_COLORS.grid)
  setFillColor(pdf, PUNCHING_PLAN_COLORS.background)
  pdf.setLineWidth(0.2)
  pdf.setLineDashPattern([], 0)
  pdf.rect(x, y, width, height, 'FD')

  setDrawColor(pdf, PUNCHING_PLAN_COLORS.grid)
  pdf.setLineWidth(0.12)
  for (let gridX = x + 10; gridX < x + width; gridX += 10) {
    pdf.line(gridX, y, gridX, y + height)
  }
  for (let gridY = y + 10; gridY < y + height; gridY += 10) {
    pdf.line(x, gridY, x + width, gridY)
  }

  setDrawColor(pdf, PUNCHING_PLAN_COLORS.frame)
  pdf.setLineWidth(0.35)
  const corner = 4
  pdf.line(x, y + corner, x, y)
  pdf.line(x, y, x + corner, y)
  pdf.line(x + width - corner, y, x + width, y)
  pdf.line(x + width, y, x + width, y + corner)
  pdf.line(x + width, y + height - corner, x + width, y + height)
  pdf.line(x + width, y + height, x + width - corner, y + height)
  pdf.line(x + corner, y + height, x, y + height)
  pdf.line(x, y + height, x, y + height - corner)

  setTextColor(pdf, PUNCHING_PLAN_COLORS.dimension)
  pdf.setFont('DejaVuSans', 'normal')
  pdf.setFontSize(6.5)
  pdf.text('ПЛАН · РАЗМЕРЫ В ММ', x + 3, y + 5)
}

export function drawPunchingPlanPdf(
  pdf: JsPDF,
  diagram: PunchingPlanDiagram,
  x: number,
  y: number,
  width: number,
) {
  const geometry = getPunchingPlanGeometry(diagram)
  const reinforcement = diagram.reinforcement
  const detailedContours = Boolean(
    geometry.accounted && geometry.zone && geometry.outer,
  )
  const bars = getPunchingReinforcementBars(diagram)
  const centerX = x + width / 2
  const centerY = y + (detailedContours ? 42 : 30)
  const scale = Math.min(
    (width * (detailedContours ? 0.6 : 0.54)) / geometry.maxWidth,
    (detailedContours ? 70 : 54) / geometry.maxHeight,
  )
  const columnRight = centerX + (geometry.column.width * scale) / 2
  const planBottom = centerY + (geometry.maxHeight * scale) / 2

  drawSheet(pdf, x, y, width, detailedContours ? 120 : 64)

  setDrawColor(pdf, PUNCHING_PLAN_COLORS.axis)
  pdf.setLineWidth(0.2)
  pdf.setLineDashPattern([0.8, 1.6], 0)
  pdf.line(
    centerX - (geometry.maxWidth * scale) / 2 - 4,
    centerY,
    centerX + (geometry.maxWidth * scale) / 2 + 4,
    centerY,
  )
  pdf.line(
    centerX,
    centerY - (geometry.maxHeight * scale) / 2 - 4,
    centerX,
    centerY + (geometry.maxHeight * scale) / 2 + 4,
  )
  setTextColor(pdf, PUNCHING_PLAN_COLORS.dimension)
  pdf.setFont('DejaVuSans', 'normal')
  pdf.setFontSize(7)
  pdf.text(
    'X',
    centerX + (geometry.maxWidth * scale) / 2 + 7,
    centerY + 1.5,
  )
  pdf.text(
    'Y',
    centerX - 1,
    centerY - (geometry.maxHeight * scale) / 2 - 7,
  )

  if (diagram.shape === 'wall-end') {
    const columnLeft = centerX - (geometry.column.width * scale) / 2
    const columnTop = centerY - (geometry.column.height * scale) / 2
    const columnBottom = centerY + (geometry.column.height * scale) / 2

    setDrawColor(pdf, PUNCHING_PLAN_COLORS.column)
    pdf.setLineWidth(0.25)
    pdf.setLineDashPattern([1.5, 1.5], 0)
    pdf.line(columnLeft - 8, columnTop, columnLeft, columnTop)
    pdf.line(columnLeft - 8, columnBottom, columnLeft, columnBottom)
  }

  if (geometry.outer) {
    setDrawColor(pdf, PUNCHING_PLAN_COLORS.outer)
    pdf.setLineWidth(0.4)
    pdf.setLineDashPattern([4, 2], 0)
    drawShape(
      pdf,
      diagram,
      geometry.outer,
      centerX,
      centerY,
      scale,
      undefined,
      diagram.shape === 'wall-end',
    )
  }

  if (geometry.zone) {
    setDrawColor(pdf, PUNCHING_PLAN_COLORS.zone)
    setFillColor(pdf, PUNCHING_PLAN_COLORS.zoneFill)
    pdf.setLineWidth(0.35)
    pdf.setLineDashPattern([1, 1.5], 0)
    drawShape(
      pdf,
      diagram,
      geometry.zone,
      centerX,
      centerY,
      scale,
      'FD',
      diagram.shape === 'wall-end',
    )
  }

  if (geometry.accounted) {
    setDrawColor(pdf, PUNCHING_PLAN_COLORS.accounted)
    pdf.setLineWidth(0.42)
    pdf.setLineDashPattern([3, 1.5], 0)
    drawShape(
      pdf,
      diagram,
      geometry.accounted,
      centerX,
      centerY,
      scale,
      undefined,
      diagram.shape === 'wall-end',
    )
  }

  setDrawColor(pdf, PUNCHING_PLAN_COLORS.main)
  pdf.setLineWidth(0.55)
  pdf.setLineDashPattern([], 0)
  drawShape(
    pdf,
    diagram,
    geometry.main,
    centerX,
    centerY,
    scale,
    undefined,
    diagram.shape === 'wall-end',
  )

  setDrawColor(pdf, PUNCHING_PLAN_COLORS.column)
  setFillColor(pdf, PUNCHING_PLAN_COLORS.column)
  drawShape(pdf, diagram, geometry.column, centerX, centerY, scale, 'FD')

  bars.forEach((bar) => {
    const color = bar.accounted
      ? PUNCHING_PLAN_COLORS.barAccounted
      : PUNCHING_PLAN_COLORS.zone
    setDrawColor(pdf, color)
    setFillColor(
      pdf,
      bar.accounted
        ? PUNCHING_PLAN_COLORS.barAccounted
        : PUNCHING_PLAN_COLORS.barOuter,
    )
    pdf.setLineWidth(0.25)
    pdf.circle(
      centerX + bar.x * scale,
      centerY + bar.y * scale,
      bar.accounted ? 0.75 : 0.7,
      'FD',
    )
  })

  if (detailedContours) {
    const labelX = x + width * 0.81
    const callouts = [
      { shape: geometry.main, label: 'Основной контур', labelY: y + 18, fraction: -0.32, color: PUNCHING_PLAN_COLORS.main },
      { shape: geometry.accounted!, label: 'Учёт арматуры', labelY: y + 35, fraction: -0.12, color: PUNCHING_PLAN_COLORS.accounted },
      { shape: geometry.zone!, label: 'Зона армирования', labelY: y + 55, fraction: 0.12, color: PUNCHING_PLAN_COLORS.zone },
      { shape: geometry.outer!, label: 'Внешний контур', labelY: y + 72, fraction: 0.32, color: PUNCHING_PLAN_COLORS.outer },
    ]
    pdf.setFont('DejaVuSans', 'normal')
    pdf.setFontSize(6.2)
    pdf.setLineDashPattern([], 0)
    callouts.forEach((callout) => {
      const radius = callout.shape.width * scale / 2
      const targetY = centerY + callout.fraction * callout.shape.height * scale
      const dy = targetY - centerY
      const xOffset = diagram.shape === 'circle'
        ? Math.sqrt(Math.max(0, radius ** 2 - dy ** 2))
        : radius
      const targetX = centerX + xOffset
      setDrawColor(pdf, callout.color)
      setFillColor(pdf, callout.color)
      setTextColor(pdf, callout.color)
      pdf.setLineWidth(0.22)
      pdf.line(targetX, targetY, labelX - 2.5, callout.labelY - 0.8)
      pdf.circle(targetX, targetY, 0.55, 'F')
      pdf.text(callout.label, labelX, callout.labelY, {
        maxWidth: x + width - labelX,
      })
    })
  }

  if (diagram.shape === 'wall-end') {
    const centroidPositionX = centerX + geometry.centroidX * scale

    setDrawColor(pdf, PUNCHING_PLAN_COLORS.main)
    setFillColor(pdf, PUNCHING_PLAN_COLORS.background)
    pdf.setLineWidth(0.3)
    pdf.circle(centroidPositionX, centerY, 1.1, 'FD')
    setTextColor(pdf, PUNCHING_PLAN_COLORS.background)
    pdf.setFont('DejaVuSans', 'bold')
    pdf.setFontSize(7.5)
    pdf.text('Ц.Т.', centroidPositionX + 2, centerY - 2)
  }

  if (reinforcement) {
    const mainRight = centerX + (geometry.main.width * scale) / 2
    const zoneRight = centerX + (geometry.zone!.width * scale) / 2
    const outerRight = centerX + (geometry.outer!.width * scale) / 2
    const firstRowRight = columnRight + reinforcement.firstOffset * scale
    const secondRowRight = reinforcement.rowOffsets.length > 1
      ? columnRight + reinforcement.rowOffsets[1] * scale
      : undefined
    const firstRowBars = bars.filter((bar) => bar.row === 0)
    const minimumY = Math.min(...firstRowBars.map((bar) => bar.y))
    const topBars = diagram.shape === 'circle'
      ? [...firstRowBars].sort((left, right) => left.y - right.y || left.x - right.x).slice(0, 2)
      : firstRowBars
          .filter((bar) => Math.abs(bar.y - minimumY) < 1e-6)
          .sort((left, right) => left.x - right.x)

    if (topBars.length >= 2) {
      const topY = centerY + topBars[0].y * scale
      drawHorizontalDimension(
        pdf,
        centerX + topBars[0].x * scale,
        centerX + topBars[1].x * scale,
        topY - 5,
        `sw ≤ ${formatPlanDimension(reinforcement.tangentialSpacing)}`,
        topY - 1.5,
      )
    }
    drawHorizontalDimension(
      pdf,
      columnRight,
      mainRight,
      planBottom + 7,
      `h0/2 = ${formatPlanDimension(diagram.h0 / 2)}`,
      planBottom,
    )
    drawHorizontalDimension(
      pdf,
      columnRight,
      firstRowRight,
      planBottom + 15,
      `s0 = ${formatPlanDimension(reinforcement.firstOffset)}`,
      planBottom,
    )
    if (secondRowRight !== undefined) {
      drawHorizontalDimension(
        pdf,
        firstRowRight,
        secondRowRight,
        planBottom + 23,
        `sd = ${formatPlanDimension(reinforcement.radialSpacing)}`,
        planBottom,
      )
    }
    drawHorizontalDimension(
      pdf,
      columnRight,
      zoneRight,
      planBottom + 31,
      `csw = ${formatPlanDimension(diagram.csw!)}`,
      planBottom,
    )
    drawHorizontalDimension(
      pdf,
      zoneRight,
      outerRight,
      planBottom + 39,
      `h0/2 = ${formatPlanDimension(diagram.h0 / 2)}`,
      planBottom,
    )
  }

  const legend = [
    { text: `${diagram.shape === 'wall-end' ? 'Пилон-стена' : 'Колонна'}: ${geometry.column.label}`, color: PUNCHING_PLAN_COLORS.column },
    { text: `Основной контур (0,5h0): ${geometry.main.label}`, color: PUNCHING_PLAN_COLORS.main },
    ...(geometry.accounted
      ? [{ text: `Контур учёта арматуры (h0): ${geometry.accounted.label}`, color: PUNCHING_PLAN_COLORS.accounted }]
      : []),
    ...(reinforcement
      ? [
          { text: `Учитываемые стержни: Ø${formatPlanDimension(reinforcement.diameter)} мм, nуч = ${reinforcement.accountedRows}`, color: PUNCHING_PLAN_COLORS.barAccounted },
          { text: `Ряды: ${reinforcement.rowOffsets.length}; s0 = ${formatPlanDimension(reinforcement.firstOffset)} мм; sd = ${formatPlanDimension(reinforcement.radialSpacing)} мм; незакрашенные — за пирамидой`, color: PUNCHING_PLAN_COLORS.zone },
        ]
      : []),
    ...(geometry.zone
      ? [{ text: `Граница зоны армирования: ${geometry.zone.label}`, color: PUNCHING_PLAN_COLORS.zone }]
      : []),
    ...(geometry.outer
      ? [{ text: `Внешний контур (0,5h0 за зоной): ${geometry.outer.label}`, color: PUNCHING_PLAN_COLORS.outer }]
      : []),
  ]

  const legendStartY = y + (detailedContours ? 126 : 69)
  pdf.setFont('DejaVuSans', 'normal')
  pdf.setFontSize(8)
  legend.forEach((item, index) => {
    const column = index % 2
    const row = Math.floor(index / 2)
    const itemX = x + column * (width / 2)
    const itemY = legendStartY + row * 6
    setDrawColor(pdf, item.color)
    setTextColor(pdf, item.color)
    pdf.setLineWidth(0.55)
    pdf.line(itemX, itemY - 0.8, itemX + 2.8, itemY - 0.8)
    pdf.text(item.text, itemX + 4.2, itemY, {
      maxWidth: width / 2 - 9,
    })
  })

  const captionStartY = legendStartY + Math.ceil(legend.length / 2) * 6 + 5
  setTextColor(pdf, PUNCHING_PLAN_COLORS.dimension)
  pdf.setFontSize(7.5)
  const captionText = `${diagram.shape === 'wall-end'
    ? `Контуры незамкнуты со стороны продолжения стены. Центр тяжести основного контура смещён к свободному торцу: ${geometry.centroidLabel}.`
    : 'Все контуры соосны колонне.'} Пропорции сохранены; размеры указаны в мм.${geometry.accounted ? ' Контур учёта арматуры расположен на h0 от грани площадки и соответствует большему основанию пирамиды продавливания в плане.' : ''}${reinforcement ? ' Закрашенные стержни учитываются в Asw, незакрашенные расположены за пределами пирамиды.' : ''}`
  const caption = pdf.splitTextToSize(captionText, width) as string[]
  pdf.text(caption, x, captionStartY)
  setTextColor(pdf, '#000000')

  return captionStartY + caption.length * 4 + 6
}
