import type { jsPDF as JsPDF } from 'jspdf'
import type { PunchingPlanDiagram } from '../modules/types'
import { getPunchingPlanGeometry } from './punching-plan'
import type { PlanShape } from './punching-plan'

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

export function drawPunchingPlanPdf(
  pdf: JsPDF,
  diagram: PunchingPlanDiagram,
  x: number,
  y: number,
  width: number,
) {
  const geometry = getPunchingPlanGeometry(diagram)
  const centerX = x + width / 2
  const centerY = y + 30
  const scale = Math.min(
    (width * 0.54) / geometry.maxWidth,
    54 / geometry.maxHeight,
  )

  pdf.setDrawColor(210, 210, 210)
  pdf.setLineWidth(0.2)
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

  if (diagram.shape === 'wall-end') {
    const columnLeft = centerX - (geometry.column.width * scale) / 2
    const columnTop = centerY - (geometry.column.height * scale) / 2
    const columnBottom = centerY + (geometry.column.height * scale) / 2

    pdf.setDrawColor(130, 130, 130)
    pdf.setLineWidth(0.25)
    pdf.setLineDashPattern([1.5, 1.5], 0)
    pdf.line(columnLeft - 8, columnTop, columnLeft, columnTop)
    pdf.line(columnLeft - 8, columnBottom, columnLeft, columnBottom)
  }

  if (geometry.outer) {
    pdf.setDrawColor(110, 110, 110)
    pdf.setLineWidth(0.35)
    pdf.setLineDashPattern([2, 2], 0)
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
    pdf.setDrawColor(150, 150, 150)
    pdf.setFillColor(242, 242, 242)
    pdf.setLineWidth(0.3)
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

  pdf.setDrawColor(0, 0, 0)
  pdf.setLineWidth(0.45)
  pdf.setLineDashPattern([4, 2], 0)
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

  pdf.setLineDashPattern([], 0)
  pdf.setDrawColor(38, 38, 38)
  pdf.setFillColor(38, 38, 38)
  drawShape(pdf, diagram, geometry.column, centerX, centerY, scale, 'FD')

  if (diagram.shape === 'wall-end') {
    const centroidPositionX = centerX + geometry.centroidX * scale

    pdf.setDrawColor(38, 38, 38)
    pdf.setFillColor(255, 255, 255)
    pdf.setLineWidth(0.3)
    pdf.circle(centroidPositionX, centerY, 1.1, 'FD')
    pdf.setTextColor(255, 255, 255)
    pdf.setFont('DejaVuSans', 'normal')
    pdf.setFontSize(7.5)
    pdf.text('Ц.Т.', centroidPositionX + 2, centerY - 2)
  }

  const legend = [
    `${diagram.shape === 'wall-end' ? 'Пилон-стена' : 'Колонна'}: ${geometry.column.label}`,
    `Основной контур (0,5h0): ${geometry.main.label}`,
    ...(geometry.zone
      ? [`Граница зоны армирования: ${geometry.zone.label}`]
      : []),
    ...(geometry.outer
      ? [`Внешний контур (0,5h0 за зоной): ${geometry.outer.label}`]
      : []),
  ]

  pdf.setTextColor(40, 40, 40)
  pdf.setFont('DejaVuSans', 'normal')
  pdf.setFontSize(8)
  legend.forEach((line, index) => {
    const column = index % 2
    const row = Math.floor(index / 2)
    pdf.text(
      line,
      x + column * (width / 2),
      y + 69 + row * 6,
      { maxWidth: width / 2 - 5 },
    )
  })

  pdf.setTextColor(90, 90, 90)
  pdf.setFontSize(7.5)
  const captionText = diagram.shape === 'wall-end'
    ? `Контуры незамкнуты со стороны продолжения стены. Центр тяжести основного контура смещён к свободному торцу: ${geometry.centroidLabel}. Пропорции сохранены; размеры указаны в мм.`
    : 'Все контуры соосны колонне. Пропорции на схеме сохранены; размеры указаны в мм.'
  const caption = pdf.splitTextToSize(captionText, width) as string[]
  pdf.text(caption, x, y + 86)
  pdf.setTextColor(0, 0, 0)

  return y + 96
}
