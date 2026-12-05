import type { jsPDF as JsPDF } from 'jspdf'
import { analyzePunchingDiagram } from './punching-holes'
import type { PunchingContourPart } from './punching-holes'
import {
  formatPlanDimension,
  getPunchingPlanGeometry,
  PUNCHING_PLAN_COLORS,
} from './punching-plan'
import type { PunchingHole, PunchingPlanDiagram } from '../modules/types'

type Rgb = [number, number, number]
type EnsureSpace = (required: number, currentY: number) => number

const rgb = (hex: string): Rgb => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
]

const setDrawColor = (pdf: JsPDF, color: string) => pdf.setDrawColor(...rgb(color))
const setFillColor = (pdf: JsPDF, color: string) => pdf.setFillColor(...rgb(color))
const setTextColor = (pdf: JsPDF, color: string) => pdf.setTextColor(...rgb(color))
const format = (value: number) => formatPlanDimension(value)

function holePosition(hole: PunchingHole) {
  const dimensions = hole.shape === 'circle'
    ? `Ø ${format(hole.diameter!)}`
    : `${format(hole.width!)} × ${format(hole.height!)}`
  return `${dimensions} мм; X=${format(hole.x)}; Y=${format(hole.y)} мм`
}

function drawPart(
  pdf: JsPDF,
  part: PunchingContourPart,
  toPdf: (x: number, y: number) => { x: number; y: number },
  scale: number,
) {
  if (part.kind === 'line') {
    const first = toPdf(part.x1, part.y1)
    const second = toPdf(part.x2, part.y2)
    pdf.line(first.x, first.y, second.x, second.y)
    return
  }

  const steps = Math.max(1, Math.ceil((part.endAngle - part.startAngle) / (Math.PI / 36)))
  let previous = toPdf(
    part.radius * Math.cos(part.startAngle),
    part.radius * Math.sin(part.startAngle),
  )
  for (let step = 1; step <= steps; step += 1) {
    const angle = part.startAngle +
      (part.endAngle - part.startAngle) * step / steps
    const current = toPdf(part.radius * Math.cos(angle), part.radius * Math.sin(angle))
    pdf.line(previous.x, previous.y, current.x, current.y)
    previous = current
  }
  void scale
}

export function drawPunchingHoleSectionPdf(
  pdf: JsPDF,
  diagram: PunchingPlanDiagram,
  x: number,
  startY: number,
  width: number,
  ensureSpace: EnsureSpace,
) {
  const holes = diagram.holes ?? []
  if (holes.length === 0) return startY
  const analysis = analyzePunchingDiagram(diagram)
  const plan = getPunchingPlanGeometry(diagram)
  let y = ensureSpace(135, startY)

  setTextColor(pdf, '#000000')
  pdf.setFont('DejaVuSans', 'bold')
  pdf.setFontSize(12)
  pdf.text('Расчётное сечение с отверстиями', x, y)
  y += 7
  pdf.setFont('DejaVuSans', 'normal')
  pdf.setFontSize(8)
  pdf.text(
    `Раздел A4, рис. 4.8 · h = ${format(diagram.slabThickness)} мм · 6h = ${format(6 * diagram.slabThickness)} мм`,
    x,
    y,
  )
  y += 7

  const sheetY = y
  const sheetHeight = 88
  setDrawColor(pdf, PUNCHING_PLAN_COLORS.frame)
  setFillColor(pdf, PUNCHING_PLAN_COLORS.background)
  pdf.setLineWidth(0.25)
  pdf.setLineDashPattern([], 0)
  pdf.rect(x, sheetY, width, sheetHeight, 'FD')
  setDrawColor(pdf, PUNCHING_PLAN_COLORS.grid)
  pdf.setLineWidth(0.1)
  for (let gridX = x + 10; gridX < x + width; gridX += 10) {
    pdf.line(gridX, sheetY, gridX, sheetY + sheetHeight)
  }
  for (let gridY = sheetY + 10; gridY < sheetY + sheetHeight; gridY += 10) {
    pdf.line(x, gridY, x + width, gridY)
  }
  setTextColor(pdf, PUNCHING_PLAN_COLORS.dimension)
  pdf.setFontSize(6.5)
  pdf.text('РАСЧЁТНОЕ СЕЧЕНИЕ · РАЗМЕРЫ В ММ', x + 3, sheetY + 5)

  const worldPoints = holes.flatMap((hole) => {
    const halfWidth = hole.shape === 'circle' ? hole.diameter! / 2 : hole.width! / 2
    const halfHeight = hole.shape === 'circle' ? hole.diameter! / 2 : hole.height! / 2
    return [
      { x: hole.x - halfWidth, y: hole.y - halfHeight },
      { x: hole.x + halfWidth, y: hole.y + halfHeight },
    ]
  })
  const minimumX = Math.min(-plan.maxWidth / 2, ...worldPoints.map((point) => point.x))
  const maximumX = Math.max(plan.maxWidth / 2, ...worldPoints.map((point) => point.x))
  const minimumY = Math.min(-plan.maxHeight / 2, ...worldPoints.map((point) => point.y))
  const maximumY = Math.max(plan.maxHeight / 2, ...worldPoints.map((point) => point.y))
  const worldWidth = Math.max(1, maximumX - minimumX)
  const worldHeight = Math.max(1, maximumY - minimumY)
  const scale = Math.min((width - 20) / worldWidth, 68 / worldHeight)
  const originX = x + 10 + (0 - minimumX) * scale + (width - 20 - worldWidth * scale) / 2
  const originY = sheetY + 12 + (0 - minimumY) * scale + (68 - worldHeight * scale) / 2
  const toPdf = (worldX: number, worldY: number) => ({
    x: originX + worldX * scale,
    y: originY + worldY * scale,
  })

  const axisLeft = toPdf(minimumX, 0).x - 3
  const axisRight = toPdf(maximumX, 0).x + 3
  const axisTop = toPdf(0, minimumY).y - 3
  const axisBottom = toPdf(0, maximumY).y + 3

  setDrawColor(pdf, PUNCHING_PLAN_COLORS.axis)
  pdf.setLineWidth(0.2)
  pdf.setLineDashPattern([1, 1.5], 0)
  pdf.line(axisLeft, originY, axisRight, originY)
  pdf.line(originX, axisTop, originX, axisBottom)
  setTextColor(pdf, PUNCHING_PLAN_COLORS.dimension)
  pdf.setFont('DejaVuSans', 'normal')
  pdf.setFontSize(7)
  pdf.text('X', axisRight + 2, originY + 1.5)
  pdf.text('Y', originX - 1, axisTop - 1.5)

  if (analysis.outer) {
    for (const part of analysis.outer.parts) {
      setDrawColor(
        pdf,
        part.active ? PUNCHING_PLAN_COLORS.outer : PUNCHING_PLAN_COLORS.zone,
      )
      pdf.setLineWidth(part.active ? 0.35 : 0.5)
      pdf.setLineDashPattern(part.active ? [3, 1.5] : [0.8, 1.5], 0)
      drawPart(pdf, part, toPdf, scale)
    }
  }

  analysis.holeGeometry.forEach((detail, index) => {
    if (!holes[index].accounted) return
    setDrawColor(pdf, PUNCHING_PLAN_COLORS.zone)
    pdf.setLineWidth(0.25)
    pdf.setLineDashPattern([2, 1.5], 0)
    for (const ray of detail.tangentRays) {
      const end = toPdf(ray.x, ray.y)
      pdf.line(originX, originY, end.x, end.y)
    }
  })

  setDrawColor(pdf, PUNCHING_PLAN_COLORS.column)
  setFillColor(pdf, PUNCHING_PLAN_COLORS.column)
  pdf.setLineDashPattern([], 0)
  if (diagram.shape === 'circle') {
    pdf.circle(originX, originY, plan.column.width * scale / 2, 'FD')
  } else {
    pdf.rect(
      originX - plan.column.width * scale / 2,
      originY - plan.column.height * scale / 2,
      plan.column.width * scale,
      plan.column.height * scale,
      'FD',
    )
  }

  for (const part of analysis.main.parts) {
    setDrawColor(
      pdf,
      part.active ? PUNCHING_PLAN_COLORS.main : PUNCHING_PLAN_COLORS.zone,
    )
    pdf.setLineWidth(part.active ? 0.65 : 0.75)
    pdf.setLineDashPattern(part.active ? [] : [3, 2], 0)
    drawPart(pdf, part, toPdf, scale)
  }

  holes.forEach((hole, index) => {
    const center = toPdf(hole.x, hole.y)
    setDrawColor(
      pdf,
      hole.accounted ? PUNCHING_PLAN_COLORS.zone : PUNCHING_PLAN_COLORS.dimension,
    )
    setFillColor(pdf, PUNCHING_PLAN_COLORS.zoneFill)
    pdf.setLineWidth(hole.accounted ? 0.45 : 0.3)
    pdf.setLineDashPattern([], 0)
    if (hole.shape === 'circle') {
      pdf.circle(center.x, center.y, hole.diameter! * scale / 2, 'FD')
    } else {
      pdf.rect(
        center.x - hole.width! * scale / 2,
        center.y - hole.height! * scale / 2,
        hole.width! * scale,
        hole.height! * scale,
        'FD',
      )
    }
    setTextColor(pdf, PUNCHING_PLAN_COLORS.column)
    pdf.setFont('DejaVuSans', 'bold')
    pdf.setFontSize(7)
    pdf.text(String(index + 1), center.x, center.y + 1.2, { align: 'center' })
  })

  if (analysis.hasAccountedHoles) {
    const centroid = toPdf(analysis.main.centroidX, analysis.main.centroidY)
    setDrawColor(pdf, PUNCHING_PLAN_COLORS.main)
    setFillColor(pdf, PUNCHING_PLAN_COLORS.background)
    pdf.setLineWidth(0.3)
    pdf.circle(centroid.x, centroid.y, 1, 'FD')
    setFillColor(pdf, PUNCHING_PLAN_COLORS.background)
    pdf.setLineDashPattern([], 0)
    pdf.rect(centroid.x + 1, centroid.y - 4, 23, 4, 'F')
    setTextColor(pdf, PUNCHING_PLAN_COLORS.dimension)
    pdf.setFont('DejaVuSans', 'normal')
    pdf.setFontSize(6.5)
    pdf.text('Ц.Т. контура', centroid.x + 2, centroid.y - 1.5)
  }

  y = sheetY + sheetHeight + 7
  setTextColor(pdf, '#000000')
  pdf.setFont('DejaVuSans', 'normal')
  pdf.setFontSize(8)
  pdf.text(
    `Синий — активные участки; пунктир — исключённые. u = ${format(analysis.main.perimeter)} мм; исключено ${format(analysis.main.excludedLength)} мм.`,
    x,
    y,
    { maxWidth: width },
  )
  y += 7
  if (analysis.outer) {
    pdf.text(
      `Внешний контур: uout = ${format(analysis.outer.perimeter)} мм; исключено ${format(analysis.outer.excludedLength)} мм.`,
      x,
      y,
      { maxWidth: width },
    )
    y += 6
  }

  const columnWidths = [9, 43, 17, 17, 18, 18, 18, 34]
  const headers = ['№', 'Положение и размеры', 'gap, мм', '6h, мм', 'Учёт', 'Δu, мм', 'Δuout, мм', 'Причина']
  const drawTableHeader = (headerY: number) => {
    setFillColor(pdf, PUNCHING_PLAN_COLORS.background)
    setDrawColor(pdf, PUNCHING_PLAN_COLORS.frame)
    pdf.rect(x, headerY - 4, width, 7, 'FD')
    setTextColor(pdf, PUNCHING_PLAN_COLORS.dimension)
    pdf.setFont('DejaVuSans', 'bold')
    pdf.setFontSize(6.7)
    let cellX = x
    headers.forEach((header, index) => {
      pdf.text(header, cellX + 1, headerY, { maxWidth: columnWidths[index] - 2 })
      cellX += columnWidths[index]
    })
    return headerY + 5
  }

  y = ensureSpace(24, y)
  setTextColor(pdf, '#000000')
  pdf.setFont('DejaVuSans', 'bold')
  pdf.setFontSize(10)
  pdf.text('Таблица учёта отверстий', x, y)
  y += 7
  y = drawTableHeader(y)

  holes.forEach((hole, index) => {
    const cells = [
      String(index + 1),
      holePosition(hole),
      format(hole.gap),
      format(hole.influenceLimit),
      hole.accounted ? 'Да' : 'Нет',
      format(hole.excludedLength),
      hole.outerExcludedLength === undefined ? '—' : format(hole.outerExcludedLength),
      hole.status.replace(/^(Да|Нет) — /, ''),
    ]
    pdf.setFont('DejaVuSans', 'normal')
    pdf.setFontSize(7.2)
    const lines = cells.map((cell, cellIndex) =>
      pdf.splitTextToSize(cell, columnWidths[cellIndex] - 2) as string[],
    )
    const rowHeight = Math.max(...lines.map((cell) => cell.length)) * 3.6 + 4
    const nextY = ensureSpace(rowHeight, y)
    if (nextY !== y) y = drawTableHeader(nextY)

    let cellX = x
    setDrawColor(pdf, PUNCHING_PLAN_COLORS.grid)
    pdf.setLineWidth(0.2)
    pdf.setLineDashPattern([], 0)
    pdf.line(x, y - 2, x + width, y - 2)
    lines.forEach((cellLines, cellIndex) => {
      setTextColor(
        pdf,
        cellIndex === 4 && hole.accounted
          ? PUNCHING_PLAN_COLORS.main
          : '#000000',
      )
      pdf.setFont('DejaVuSans', cellIndex === 0 || cellIndex === 4 ? 'bold' : 'normal')
      pdf.setFontSize(7.2)
      pdf.text(cellLines, cellX + 1, y + 1)
      cellX += columnWidths[cellIndex]
    })
    y += rowHeight
  })

  const note = 'Δu и Δuout — индивидуальные длины в секторах касательных. При пересечении секторов общие участки в расчёте исключаются один раз, поэтому сумма по строкам может превышать фактическое уменьшение периметра.'
  pdf.setFont('DejaVuSans', 'normal')
  pdf.setFontSize(7.5)
  const noteLines = pdf.splitTextToSize(note, width) as string[]
  y = ensureSpace(noteLines.length * 4 + 5, y)
  setTextColor(pdf, PUNCHING_PLAN_COLORS.dimension)
  pdf.text(noteLines, x, y + 2)
  y += noteLines.length * 4 + 5
  pdf.setLineDashPattern([], 0)
  setTextColor(pdf, '#000000')
  return y
}
