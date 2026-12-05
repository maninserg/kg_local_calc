import type { jsPDF as JsPDF } from 'jspdf'
import dejavuSansUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url'
import dejavuSansBoldUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf?url'
import type {
  CalculationModule,
  CalculationResult,
  ModuleInput,
} from '../modules/types'
import { drawPunchingHoleSectionPdf } from './punching-holes-pdf'
import { drawPunchingPlanPdf } from './punching-plan-pdf'
import { drawLoadCollectionPdf } from './load-collection-pdf'

type FontFiles = { regular: string; bold: string }

let fontFilesPromise: Promise<FontFiles> | undefined

const toBase64 = (buffer: ArrayBuffer) => {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ''

  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize)
    binary += String.fromCharCode(...chunk)
  }

  return window.btoa(binary)
}

const loadFont = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error('Не удалось загрузить шрифт для PDF')
  }
  return toBase64(await response.arrayBuffer())
}

const getFontFiles = () => {
  fontFilesPromise ??= Promise.all([
    loadFont(dejavuSansUrl),
    loadFont(dejavuSansBoldUrl),
  ]).then(([regular, bold]) => ({ regular, bold }))
  return fontFilesPromise
}

const registerFonts = async (pdf: JsPDF) => {
  const fonts = await getFontFiles()
  pdf.addFileToVFS('DejaVuSans.ttf', fonts.regular)
  pdf.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal')
  pdf.addFileToVFS('DejaVuSans-Bold.ttf', fonts.bold)
  pdf.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold')
}

const fileDate = () => new Date().toISOString().slice(0, 10)

const inputNumberFormat = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 6,
})

const getInputDisplayValue = (
  module: CalculationModule,
  fieldId: string,
  value: number,
) => {
  const field = module.fields.find((candidate) => candidate.id === fieldId)
  const option = field?.options?.find((candidate) => candidate.value === value)
  if (option) return option.label

  const formatted = inputNumberFormat.format(value)
  return field?.unit && field.unit !== '—'
    ? `${formatted} ${field.unit}`
    : formatted
}

export async function downloadCalculationPdf(
  module: CalculationModule,
  input: ModuleInput,
  result: CalculationResult,
) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  await registerFonts(pdf)

  const margin = 18
  const width = 174
  let y = 20

  const ensureSpace = (required: number) => {
    if (y + required > 278) {
      pdf.addPage()
      y = 20
    }
  }

  const writeLine = (
    text: string,
    options: { size?: number; bold?: boolean; gap?: number } = {},
  ) => {
    const { size = 10, bold = false, gap = 6 } = options
    pdf.setFont('DejaVuSans', bold ? 'bold' : 'normal')
    pdf.setFontSize(size)
    const lines = pdf.splitTextToSize(text, width) as string[]
    ensureSpace(lines.length * gap)
    pdf.text(lines, margin, y)
    y += lines.length * gap
  }

  pdf.setTextColor(0, 0, 0)
  writeLine('ЖЕЛЕЗОБЕТОН / ЛОКАЛЬНЫЕ РАСЧЁТЫ', { size: 9, bold: true, gap: 5 })
  y += 5
  writeLine(module.title, { size: 20, bold: true, gap: 8 })
  writeLine(`${module.code} · ${module.category}`, { size: 10, gap: 6 })
  writeLine(module.basis, { size: 9, gap: 5 })
  y += 3
  pdf.setDrawColor(112, 112, 112)
  pdf.line(margin, y, margin + width, y)
  y += 9

  writeLine('Исходные данные', { size: 12, bold: true, gap: 7 })
  const visibleFields = module.fields.filter((field) => {
    if (!field.visibleIf) return true
    const expected = field.visibleIf.value
    const actual = input[field.visibleIf.fieldId]
    return Array.isArray(expected)
      ? expected.includes(actual)
      : actual === expected
  })
  for (const field of visibleFields) {
    pdf.setFont('DejaVuSans', 'normal')
    pdf.setFontSize(10)
    const labelLines = pdf.splitTextToSize(field.label, 72) as string[]
    pdf.setFont('DejaVuSans', 'bold')
    const valueLines = pdf.splitTextToSize(
      getInputDisplayValue(module, field.id, input[field.id]),
      88,
    ) as string[]
    const rowHeight = Math.max(labelLines.length, valueLines.length) * 5 + 3
    ensureSpace(rowHeight)
    pdf.setFont('DejaVuSans', 'normal')
    pdf.text(labelLines, margin, y)
    pdf.setFont('DejaVuSans', 'bold')
    pdf.text(valueLines, margin + width, y, { align: 'right' })
    y += rowHeight
  }

  y += 5
  pdf.line(margin, y, margin + width, y)
  y += 10
  writeLine('Результаты расчёта', { size: 12, bold: true, gap: 7 })
  writeLine(result.summary, { size: 10, gap: 6 })
  y += 3

  if (result.diagram?.kind === 'punching-plan') {
    ensureSpace(result.diagram.csw !== undefined ? 190 : 120)
    writeLine('Схема в плане', { size: 12, bold: true, gap: 7 })
    y = drawPunchingPlanPdf(pdf, result.diagram, margin, y, width)
    y += 6
    if (result.diagram.holes?.length) {
      y = drawPunchingHoleSectionPdf(
        pdf,
        result.diagram,
        margin,
        y,
        width,
        (required, currentY) => {
          if (currentY + required > 278) {
            pdf.addPage()
            return 20
          }
          return currentY
        },
      )
      y += 6
    }
  }

  if (result.loadReport) {
    ensureSpace(90)
    y = drawLoadCollectionPdf(
      pdf,
      result.loadReport,
      margin,
      y,
      width,
      (required, currentY) => {
        if (currentY + required > 278) {
          pdf.addPage()
          return 20
        }
        return currentY
      },
    )
    y += 6
  }

  for (const item of result.loadReport ? [] : result.items) {
    pdf.setFont('DejaVuSans', 'normal')
    pdf.setFontSize(10)
    const labelLines = pdf.splitTextToSize(item.label, width) as string[]
    pdf.setFontSize(9)
    const formulaLines = item.formula
      ? (pdf.splitTextToSize(item.formula, width) as string[])
      : []
    ensureSpace(labelLines.length * 6 + formulaLines.length * 5 + 15)

    pdf.setFontSize(10)
    pdf.text(labelLines, margin, y)
    y += labelLines.length * 6
    pdf.setFont('DejaVuSans', 'bold')
    pdf.setFontSize(12)
    pdf.text(
      `${item.symbol ? `${item.symbol} = ` : ''}${item.value} ${item.unit ?? ''}`,
      margin,
      y,
    )
    y += 7
    if (formulaLines.length) {
      pdf.setFont('DejaVuSans', 'normal')
      pdf.setFontSize(9)
      pdf.text(formulaLines, margin, y)
      y += formulaLines.length * 5
    }
    y += 5
  }

  if (result.notes?.length) {
    y += 1
    pdf.setDrawColor(112, 112, 112)
    pdf.line(margin, y, margin + width, y)
    y += 8
    writeLine('Примечания', { size: 12, bold: true, gap: 7 })
    for (const note of result.notes) {
      writeLine(`— ${note}`, { size: 9, gap: 4.2 })
      y += 1
    }
  }

  y += 1
  writeLine(
    `Сформировано: ${new Intl.DateTimeFormat('ru-RU', {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(new Date())}`,
    { size: 8, gap: 4 },
  )
  writeLine(
    'Отчёт сформирован локально в браузере. Перед использованием проверьте исходные данные и область применения расчётного модуля.',
    { size: 8, gap: 4 },
  )

  const pageCount = pdf.getNumberOfPages()
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page)
    pdf.setFont('DejaVuSans', 'normal')
    pdf.setFontSize(8)
    pdf.setTextColor(80, 80, 80)
    pdf.text('kg_local_calc · локальный расчёт', margin, 290)
    pdf.text(`Стр. ${page} / ${pageCount}`, margin + width, 290, {
      align: 'right',
    })
  }

  pdf.save(`${module.id}-${fileDate()}.pdf`)
}
