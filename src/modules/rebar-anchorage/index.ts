import { mpaToKgfCm2 } from '../../lib/units'
import type { CalculationModule, ModuleInput } from '../types'

const numberFormat = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 2,
})

const format = (value: number) => numberFormat.format(value)

const reinforcementTypes = [
  { id: 400, label: 'А400', rs: 350, eta1: 2.5, surface: 'горячекатаная / термомеханическая' },
  { id: 500, label: 'А500', rs: 435, eta1: 2.5, surface: 'горячекатаная / термомеханическая' },
  { id: 600, label: 'А600', rs: 520, eta1: 2.5, surface: 'горячекатаная / термомеханическая' },
  { id: 1500, label: 'В500', rs: 435, eta1: 2, surface: 'холоднодеформированная' },
  { id: 1501, label: 'Вр500', rs: 415, eta1: 2, surface: 'холоднодеформированная' },
] as const

const diameters = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32, 36, 40]

const concreteOptions = [
  { grade: 'В15', value: 0.75 },
  { grade: 'В20', value: 0.9 },
  { grade: 'В25', value: 1.05 },
  { grade: 'В30', value: 1.15 },
  { grade: 'В35', value: 1.3 },
  { grade: 'В40', value: 1.4 },
].map((option) => ({
  ...option,
  label: `${option.grade} · Rbt = ${format(mpaToKgfCm2(option.value))} кгс/см²`,
}))

export function calculateRebarAnchorage(input: ModuleInput) {
  const reinforcement = reinforcementTypes.find(
    (type) => type.id === input.reinforcement,
  )
  if (!reinforcement) {
    throw new Error('Неизвестный класс арматуры.')
  }

  const diameter = input.diameter
  const areaRatio = input.areaRatio
  const alpha1 = input.stressState
  const gammaB = input.gammaB
  const eta2 = diameter <= 32 ? 1 : 0.9
  const area = (Math.PI * diameter ** 2) / 4
  const perimeter = Math.PI * diameter
  const rbt = input.concrete * gammaB
  const rbond = reinforcement.eta1 * eta2 * rbt
  const baseLength = (reinforcement.rs * area) / (rbond * perimeter)
  const calculatedLength = alpha1 * baseLength * areaRatio
  const minimumByDiameter = 15 * diameter
  const minimumAbsolute = 200
  const minimumByBaseLength = 0.3 * baseLength
  const minimumLength = Math.max(
    minimumByDiameter,
    minimumAbsolute,
    minimumByBaseLength,
  )
  const requiredLength = Math.max(calculatedLength, minimumLength)

  const controls = [
    { value: calculatedLength, label: 'расчёт по формуле (10.3)' },
    { value: minimumByDiameter, label: '15ds' },
    { value: minimumAbsolute, label: '200 мм' },
    { value: minimumByBaseLength, label: '0,3l₀,an' },
  ]
    .filter(({ value }) => Math.abs(value - requiredLength) < 1e-7)
    .map(({ label }) => label)
    .join(', ')

  return {
    title: 'Требуемая длина анкеровки',
    summary: `Принимайте фактическую длину прямой анкеровки не менее ${format(requiredLength)} мм (${format(requiredLength / 10)} см). Управляющее условие: ${controls}.`,
    items: [
      {
        label: 'Требуемая фактическая длина анкеровки',
        symbol: 'lan',
        value: format(requiredLength),
        unit: 'мм',
        formula: 'lan = max(lan,расч; 15ds; 200; 0,3l₀,an)',
      },
      {
        label: 'Площадь сечения одного стержня',
        symbol: 'As',
        value: format(area),
        unit: 'мм²',
        formula: 'As = π · ds² / 4',
      },
      {
        label: 'Периметр сечения стержня',
        symbol: 'us',
        value: format(perimeter),
        unit: 'мм',
        formula: 'us = π · ds',
      },
      {
        label: 'Сопротивление бетона с учётом условий работы',
        symbol: 'Rbt',
        value: format(mpaToKgfCm2(rbt)),
        unit: 'кгс/см²',
        formula: 'Rbt = Rbt,табл · γb',
      },
      {
        label: 'Коэффициент вида поверхности арматуры',
        symbol: 'η₁',
        value: format(reinforcement.eta1),
        formula: `${reinforcement.label}: ${reinforcement.surface}`,
      },
      {
        label: 'Коэффициент влияния диаметра арматуры',
        symbol: 'η₂',
        value: format(eta2),
        formula: diameter <= 32 ? 'ds ≤ 32 мм' : 'ds = 36 или 40 мм',
      },
      {
        label: 'Расчётное сопротивление сцепления с бетоном',
        symbol: 'Rbond',
        value: format(mpaToKgfCm2(rbond)),
        unit: 'кгс/см²',
        formula: 'Формула (10.2): Rbond = η₁ · η₂ · Rbt',
      },
      {
        label: 'Базовая длина анкеровки',
        symbol: 'l₀,an',
        value: format(baseLength),
        unit: 'мм',
        formula: 'Формула (10.1): l₀,an = Rs · As / (Rbond · us)',
      },
      {
        label: 'Расчётная длина до проверки минимумов',
        symbol: 'lan,расч',
        value: format(calculatedLength),
        unit: 'мм',
        formula: 'Формула (10.3): lan,расч = α₁ · l₀,an · As,cal / As,ef',
      },
      {
        label: 'Минимум по диаметру стержня',
        symbol: '15ds',
        value: format(minimumByDiameter),
        unit: 'мм',
        formula: `15 · ${format(diameter)}`,
      },
      {
        label: 'Абсолютный минимум',
        symbol: 'lmin,1',
        value: format(minimumAbsolute),
        unit: 'мм',
        formula: 'п. 10.3.25',
      },
      {
        label: 'Минимум от базовой длины',
        symbol: '0,3l₀,an',
        value: format(minimumByBaseLength),
        unit: 'мм',
        formula: 'п. 10.3.25',
      },
      {
        label: 'Наибольшее минимальное ограничение',
        symbol: 'lmin',
        value: format(minimumLength),
        unit: 'мм',
        formula: 'lmin = max(15ds; 200; 0,3l₀,an)',
      },
    ],
    notes: [
      'Область применения: прямая анкеровка ненапрягаемой арматуры периодического профиля в тяжёлом бетоне. Крюки, лапки, петли, приварные стержни, специальные анкеры и напрягаемая арматура не рассматриваются.',
      `Принято: арматура ${reinforcement.label}, Rs = ${format(mpaToKgfCm2(reinforcement.rs))} кгс/см²; α₁ = ${format(alpha1)} (${alpha1 === 1 ? 'растянутые' : 'сжатые'} стержни); As,cal / As,ef = ${format(areaRatio)}.`,
      `Табличное Rbt в кгс/см² умножено на γb = ${format(gammaB)}. Значение γb должно отражать применимые коэффициенты условий работы бетона по п. 6.1.12.`,
      'Не учитывались допустимое уменьшение длины за счёт поперечной арматуры, анкерующих устройств и поперечного обжатия бетона, а также дополнительные требования для мелкозернистого бетона группы А и крайних свободных опор. Их необходимо проверить отдельно по конструктивной схеме.',
    ],
  }
}

export const rebarAnchorageModule: CalculationModule = {
  id: 'rebar-anchorage',
  code: 'АН–001',
  title: 'Длина анкеровки арматуры',
  description:
    'Прямая анкеровка ненапрягаемых стержней периодического профиля в тяжёлом бетоне: базовая, расчётная и минимально допустимая длина.',
  category: 'Конструирование · Арматура',
  basis: 'СП 63.13330.2018, п. 10.3.22, 10.3.24–10.3.25; формулы (10.1)–(10.3)',
  fields: [
    {
      id: 'reinforcement',
      label: 'Класс и вид арматуры',
      symbol: 'Rs; η₁',
      unit: '—',
      type: 'select',
      defaultValue: 400,
      options: reinforcementTypes.map((type) => ({
        label: `${type.label} · Rs = ${format(mpaToKgfCm2(type.rs))} кгс/см² · η₁ = ${format(type.eta1)}`,
        value: type.id,
      })),
      hint: 'Классы А — горячекатаная или термомеханически обработанная арматура; В и Вр — холоднодеформированная арматура периодического профиля.',
    },
    {
      id: 'concrete',
      label: 'Класс тяжёлого бетона',
      symbol: 'Rbt,табл',
      unit: '—',
      type: 'select',
      defaultValue: 1.05,
      options: concreteOptions,
      hint: 'Расчётное сопротивление осевому растяжению по таблице 6.8, пересчитанное в кгс/см², до учёта γb.',
    },
    {
      id: 'diameter',
      label: 'Номинальный диаметр стержня',
      symbol: 'ds',
      unit: 'мм',
      type: 'select',
      defaultValue: 16,
      options: diameters.map((diameter) => ({
        label: `${diameter} мм`,
        value: diameter,
      })),
      hint: 'При ds ≤ 32 мм коэффициент η₂ = 1,0; при 36 и 40 мм — η₂ = 0,9.',
    },
    {
      id: 'stressState',
      label: 'Напряжённое состояние стержня',
      symbol: 'α₁',
      unit: '—',
      type: 'select',
      defaultValue: 1,
      options: [
        { label: 'Растянутый · α₁ = 1,00', value: 1 },
        { label: 'Сжатый · α₁ = 0,75', value: 0.75 },
      ],
      hint: 'Коэффициент для прямой анкеровки ненапрягаемой арматуры периодического профиля.',
    },
    {
      id: 'areaRatio',
      label: 'Отношение площадей арматуры',
      symbol: 'As,cal / As,ef',
      unit: '—',
      defaultValue: 1,
      min: 0.01,
      max: 1,
      step: 0.05,
      hint: 'Требуемая по расчёту площадь к фактически установленной; принимается не более 1,00.',
    },
    {
      id: 'gammaB',
      label: 'Коэффициенты условий работы бетона',
      symbol: 'γb',
      unit: '—',
      defaultValue: 1,
      min: 0.1,
      max: 1,
      step: 0.05,
      hint: 'Произведение применимых коэффициентов по п. 6.1.12. Без дополнительного учёта — 1,00; например, γb1 = 0,90 при действии только постоянных и длительных нагрузок.',
    },
  ],
  calculate: calculateRebarAnchorage,
}
