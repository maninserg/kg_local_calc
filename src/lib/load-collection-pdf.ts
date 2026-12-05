import type { jsPDF as JsPDF } from 'jspdf'
import type { LoadCollectionReport, LoadTable } from '../modules/types'
import { formatGamma, formatLoad } from '../modules/load-collection'

type EnsureSpace = (required: number, currentY: number) => number

export function drawLoadCollectionPdf(
  pdf: JsPDF,
  report: LoadCollectionReport,
  x: number,
  startY: number,
  width: number,
  ensureSpace: EnsureSpace,
) {
  let y = ensureSpace(28, startY)
  pdf.setTextColor(0, 0, 0)
  pdf.setDrawColor(150, 150, 150)
  pdf.setFont('DejaVuSans', 'bold')
  pdf.setFontSize(12)
  pdf.text('Составы полов', x, y)
  y += 7

  for (const floor of report.floorTypes) {
    const isActive = floor.id === report.activeFloorId
    y = ensureSpace(12, y)
    pdf.setFont('DejaVuSans', 'bold')
    pdf.setFontSize(9)
    const title = `${floor.name}${isActive ? ' — учитывается в расчёте' : ' — не учитывается'}`
    const titleLines = pdf.splitTextToSize(title, width) as string[]
    pdf.text(titleLines, x, y)
    y += titleLines.length * 4.5 + 1

    if (floor.layers.length === 0) {
      pdf.setFont('DejaVuSans', 'normal')
      pdf.setFontSize(8)
      pdf.text('— слои не заданы', x + 3, y)
      y += 5
    }
    for (const layer of floor.layers) {
      const line = `— ${layer.name}: ${formatLoad(layer.thickness)} мм; ${formatLoad(layer.density)} кг/м³; qн = ${formatLoad(layer.normative)} кгс/м²; γf = ${formatGamma(layer.gamma)}; qр = ${formatLoad(layer.design)} кгс/м²`
      const lines = pdf.splitTextToSize(line, width - 5) as string[]
      y = ensureSpace(lines.length * 3.8 + 2, y)
      pdf.setFont('DejaVuSans', 'normal')
      pdf.setFontSize(8)
      pdf.text(lines, x + 3, y)
      y += lines.length * 3.8 + 1
    }
    y += 3
  }

  y += 3
  y = ensureSpace(30, y)
  pdf.setFont('DejaVuSans', 'bold')
  pdf.setFontSize(12)
  pdf.text('Таблицы нагрузок на 1 м²', x, y)
  y += 7
  pdf.setFont('DejaVuSans', 'normal')
  pdf.setFontSize(8)
  const liveLines = pdf.splitTextToSize(
    `${report.occupancyLabel}. Полная: ${formatLoad(report.fullLiveLoad)} кгс/м²; длительная: ${formatLoad(report.longLiveLoad)}; кратковременная: ${formatLoad(report.shortLiveLoad)}; γf = ${formatGamma(report.liveGamma)}.`,
    width,
  ) as string[]
  pdf.text(liveLines, x, y)
  y += liveLines.length * 4 + 4

  const columns = [76, 34, 22, width - 132]

  const drawGroupTitle = (titleY: number, title: string) => {
    pdf.setTextColor(0, 0, 0)
    pdf.setFont('DejaVuSans', 'bold')
    pdf.setFontSize(11)
    pdf.text(title, x, titleY)
    return titleY + 7
  }

  const drawHeader = (headerY: number) => {
    const headers = ['Наименование', 'qн, кгс/м²', 'γf', 'qр, кгс/м²']
    pdf.setFillColor(242, 242, 242)
    pdf.setDrawColor(140, 140, 140)
    pdf.setLineWidth(0.2)
    pdf.rect(x, headerY - 4, width, 7, 'FD')
    pdf.setFont('DejaVuSans', 'bold')
    pdf.setFontSize(7)
    let cellX = x
    headers.forEach((header, index) => {
      if (index === 0) pdf.text(header, cellX + 1, headerY)
      else pdf.text(header, cellX + columns[index] - 1, headerY, { align: 'right' })
      cellX += columns[index]
    })
    return headerY + 5
  }

  const drawTableRows = (table: LoadTable, tableY: number) => {
    let currentY = tableY
    for (const row of table.rows) {
      pdf.setFont('DejaVuSans', 'normal')
      pdf.setFontSize(8)
      const nameLines = pdf.splitTextToSize(row.name, columns[0] - 3) as string[]
      const values = [formatLoad(row.normative), formatGamma(row.gamma), formatLoad(row.design)]
      const rowHeight = nameLines.length * 3.8 + 4
      const nextY = ensureSpace(rowHeight + 2, currentY)
      if (nextY !== currentY) {
        currentY = drawGroupTitle(nextY, `${table.title} · продолжение`)
        currentY = drawHeader(currentY)
        pdf.setFont('DejaVuSans', 'normal')
        pdf.setFontSize(8)
      }

      pdf.setDrawColor(190, 190, 190)
      pdf.line(x, currentY - 2, x + width, currentY - 2)
      pdf.text(nameLines, x + 1, currentY + 1)
      let cellX = x + columns[0]
      values.forEach((value, index) => {
        pdf.text(value, cellX + columns[index + 1] - 1, currentY + 1, { align: 'right' })
        cellX += columns[index + 1]
      })
      currentY += rowHeight
    }
    return currentY
  }

  for (const table of report.tables) {
    y = ensureSpace(36, y)
    y = drawGroupTitle(y, table.title)
    y = drawHeader(y)
    if (table.rows.length === 0) {
      pdf.setFont('DejaVuSans', 'normal')
      pdf.setFontSize(8)
      pdf.text('Нагрузки этой группы отсутствуют.', x + 1, y + 1)
      y += 8
    } else {
      y = drawTableRows(table, y)
    }

    const nextY = ensureSpace(20, y)
    if (nextY !== y) {
      y = drawGroupTitle(nextY, `${table.title} · итог`)
      y = drawHeader(y)
    }
    pdf.setDrawColor(110, 110, 110)
    pdf.line(x, y - 2, x + width, y - 2)
    pdf.setFont('DejaVuSans', 'bold')
    pdf.setFontSize(8)
    pdf.text('Сумма по группе', x + 1, y + 1)
    pdf.text(formatLoad(table.totalNormative), x + columns[0] + columns[1] - 1, y + 1, { align: 'right' })
    pdf.text('—', x + columns[0] + columns[1] + columns[2] - 1, y + 1, { align: 'right' })
    pdf.text(formatLoad(table.totalDesign), x + width - 1, y + 1, { align: 'right' })
    y += 7
    pdf.setFont('DejaVuSans', 'normal')
    pdf.setFontSize(7.5)
    pdf.text('Средний коэффициент надёжности γf,ср = Σqр / Σqн', x + 1, y + 1)
    pdf.setFont('DejaVuSans', 'bold')
    pdf.text(table.averageGamma === null ? '—' : formatGamma(table.averageGamma), x + width - 1, y + 1, { align: 'right' })
    y += 11
  }

  y = ensureSpace(32, y)
  pdf.setDrawColor(0, 0, 0)
  pdf.setLineWidth(0.45)
  pdf.line(x, y - 4, x + width, y - 4)
  pdf.setFont('DejaVuSans', 'bold')
  pdf.setFontSize(11)
  pdf.text('Итого по всем группам', x, y)
  y += 7
  const totals = [
    ['Σqн', `${formatLoad(report.totalNormative)} кгс/м²`],
    ['Σqр', `${formatLoad(report.totalDesign)} кгс/м²`],
    ['Средний γf,ср', report.averageGamma === null ? '—' : formatGamma(report.averageGamma)],
  ]
  for (const [label, value] of totals) {
    pdf.setFont('DejaVuSans', 'normal')
    pdf.setFontSize(9)
    pdf.text(label, x, y)
    pdf.setFont('DejaVuSans', 'bold')
    pdf.text(value, x + width, y, { align: 'right' })
    y += 6
  }
  pdf.setDrawColor(0, 0, 0)
  pdf.line(x, y - 3, x + width, y - 3)
  return y + 5
}
