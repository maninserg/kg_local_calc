import type { jsPDF as JsPDF } from 'jspdf'
import dejavuSansUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url'
import dejavuSansBoldUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf?url'
import type {
  CalculationModule,
  CalculationResult,
  ModuleInput,
} from '../modules/types'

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
  writeLine('KG / LOCAL CALC', { size: 9, bold: true, gap: 5 })
  y += 5
  writeLine(module.title, { size: 20, bold: true, gap: 8 })
  writeLine(`${module.code} · ${module.category}`, { size: 10, gap: 6 })
  y += 3
  pdf.setDrawColor(112, 112, 112)
  pdf.line(margin, y, margin + width, y)
  y += 9

  writeLine('Исходные данные', { size: 12, bold: true, gap: 7 })
  for (const field of module.fields) {
    ensureSpace(8)
    pdf.setFont('DejaVuSans', 'normal')
    pdf.setFontSize(10)
    pdf.text(field.label, margin, y)
    pdf.setFont('DejaVuSans', 'bold')
    pdf.text(
      `${input[field.id]} ${field.unit}`,
      margin + width,
      y,
      { align: 'right' },
    )
    y += 8
  }

  y += 5
  pdf.line(margin, y, margin + width, y)
  y += 10
  writeLine('Результаты расчёта', { size: 12, bold: true, gap: 7 })
  writeLine(result.summary, { size: 10, gap: 6 })
  y += 3

  for (const item of result.items) {
    ensureSpace(17)
    pdf.setFont('DejaVuSans', 'normal')
    pdf.setFontSize(10)
    pdf.text(item.label, margin, y)
    y += 6
    pdf.setFont('DejaVuSans', 'bold')
    pdf.setFontSize(12)
    pdf.text(
      `${item.symbol ? `${item.symbol} = ` : ''}${item.value} ${item.unit ?? ''}`,
      margin,
      y,
    )
    if (item.formula) {
      pdf.setFont('DejaVuSans', 'normal')
      pdf.setFontSize(9)
      pdf.text(item.formula, margin + width, y, { align: 'right' })
    }
    y += 9
  }

  if (result.notes?.length) {
    y += 3
    pdf.line(margin, y, margin + width, y)
    y += 10
    writeLine('Примечания', { size: 12, bold: true, gap: 7 })
    for (const note of result.notes) {
      writeLine(`— ${note}`, { size: 9, gap: 5 })
      y += 2
    }
  }

  y += 4
  writeLine(
    `Сформировано: ${new Intl.DateTimeFormat('ru-RU', {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(new Date())}`,
    { size: 8, gap: 5 },
  )
  writeLine(
    'Отчёт сформирован локально в браузере. Перед использованием проверьте исходные данные и область применения расчётного модуля.',
    { size: 8, gap: 5 },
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
