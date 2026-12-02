import type { CalculationModule } from '../types'

const numberFormat = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 2,
})

const format = (value: number) => numberFormat.format(value)

export const sectionGeometryModule: CalculationModule = {
  id: 'section-geometry',
  code: 'ГС–001',
  title: 'Прямоугольное сечение',
  description:
    'Площадь, момент инерции, момент сопротивления и радиус инерции по размерам прямоугольника.',
  category: 'Геометрия сечения',
  basis: 'Базовые геометрические зависимости',
  fields: [
    {
      id: 'b',
      label: 'Ширина сечения',
      symbol: 'b',
      unit: 'мм',
      defaultValue: 300,
      min: 1,
      max: 10_000,
      step: 10,
      hint: 'Размер, параллельный оси x.',
    },
    {
      id: 'h',
      label: 'Высота сечения',
      symbol: 'h',
      unit: 'мм',
      defaultValue: 500,
      min: 1,
      max: 10_000,
      step: 10,
      hint: 'Размер в плоскости рассматриваемого изгиба.',
    },
  ],
  calculate: ({ b, h }) => {
    const area = b * h
    const inertiaX = (b * h ** 3) / 12
    const sectionModulusX = (b * h ** 2) / 6
    const radiusX = h / Math.sqrt(12)

    return {
      title: 'Геометрические характеристики',
      summary: `Сечение ${format(b)} × ${format(h)} мм рассчитано относительно центральной оси x.`,
      items: [
        {
          label: 'Площадь сечения',
          symbol: 'A',
          value: format(area / 100),
          unit: 'см²',
          formula: 'A = b · h',
        },
        {
          label: 'Момент инерции относительно оси x',
          symbol: 'Iₓ',
          value: format(inertiaX / 10_000),
          unit: 'см⁴',
          formula: 'Iₓ = b · h³ / 12',
        },
        {
          label: 'Момент сопротивления относительно оси x',
          symbol: 'Wₓ',
          value: format(sectionModulusX / 1_000),
          unit: 'см³',
          formula: 'Wₓ = b · h² / 6',
        },
        {
          label: 'Радиус инерции относительно оси x',
          symbol: 'iₓ',
          value: format(radiusX / 10),
          unit: 'см',
          formula: 'iₓ = h / √12',
        },
      ],
      notes: [
        'Модуль определяет только геометрические характеристики и не выполняет проверку несущей способности.',
        'Для расчётов по СП 63.13330.2018 необходимо отдельно учитывать материалы, армирование, усилия и фактическую расчётную схему.',
      ],
    }
  },
}
