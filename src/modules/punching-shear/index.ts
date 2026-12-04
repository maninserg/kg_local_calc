import type { ComponentType } from 'react'
import type { CalculationModule, ModuleInput, ResultItem } from '../types'
import {
  CONCRETE_CLASSES,
  DEFAULT_CALCULATION_INPUT,
  calculatePunching,
  forceFromTf,
  forceToTf,
  momentFromTfm,
  momentToTfm,
  qswToKgfPerMm,
  stressToKgfCm2,
  type CalculationInput,
} from './engine/punching'
import PunchingWorkspace from './ui/PunchingWorkspace'

const format = (value: number, digits = 2) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(value)

export function punchingInputFromModule(input: ModuleInput): CalculationInput {
  const rbtMpa = input.rbt ?? DEFAULT_CALCULATION_INPUT.rbt
  return {
    ...DEFAULT_CALCULATION_INPUT,
    columnShape: input.columnShape === 1 ? 'circular' : input.columnShape === 2 ? 'pylonEnd' : 'rectangular',
    slabThickness: input.slabThickness,
    h0x: input.h0x,
    h0y: input.h0y,
    columnA: input.columnA,
    columnB: input.columnB,
    columnD: input.columnD,
    concreteClass: CONCRETE_CLASSES.find((item) => Math.abs(item.rbt - rbtMpa) < 1e-9)?.id ?? 'manual',
    rbt: rbtMpa,
    gammaB: input.gammaB,
    force: forceFromTf(input.force),
    momentX: momentFromTfm(input.momentX),
    momentY: momentFromTfm(input.momentY),
    hasTransverse: input.hasTransverse === 1,
    steelClass: input.steelClass === 240 ? 'A240' : input.steelClass === 400 ? 'A400' : input.steelClass === 1500 ? 'B500' : 'A500',
    barDiameter: input.barDiameter,
    legs: input.legs,
    spacing: input.spacing,
    radialSpacing: input.radialSpacing,
    firstRow: input.firstRow,
    zoneLength: input.zoneLength,
    openings: [],
  }
}

export function calculatePunchingModule(input: ModuleInput) {
  const source = punchingInputFromModule(input)
  const result = calculatePunching(source)
  const items: ResultItem[] = [
    { label: 'Расчётный периметр контура', symbol: 'u', value: format(result.u, 1), unit: 'мм', formula: 'u = u₀ − Δu; без учитываемых отверстий Δu = 0' },
    { label: 'Площадь расчётного контура', symbol: 'Ab', value: format(result.ab, 0), unit: 'мм²', formula: 'Ab = u · h₀' },
    { label: 'Несущая способность по бетону', symbol: 'Fb,ult', value: format(forceToTf(result.fbUlt)), unit: 'тс', formula: 'Fb,ult = Rbt · Ab / 10⁵' },
    { label: 'Суммарная несущая способность по силе', symbol: 'Fult', value: format(forceToTf(result.fUlt)), unit: 'тс' },
    { label: 'Предельный момент относительно оси X', symbol: 'Mx,ult', value: format(momentToTfm(result.mxUlt)), unit: 'тс·м' },
    { label: 'Предельный момент относительно оси Y', symbol: 'My,ult', value: format(momentToTfm(result.myUlt)), unit: 'тс·м' },
    { label: 'Условие совместного действия', symbol: 'η', value: format(result.interaction, 3), unit: '≤ 1', formula: 'F/Fult + Mx,расч/Mx,ult + My,расч/My,ult' },
    { label: 'Коэффициент использования', symbol: 'ηmax', value: format(result.utilization, 3), unit: '—' },
  ]
  if (source.hasTransverse) {
    items.splice(4, 0,
      { label: 'Интенсивность поперечной арматуры', symbol: 'qsw', value: format(qswToKgfPerMm(result.qsw)), unit: 'кгс/мм' },
      { label: 'Несущая способность поперечной арматуры', symbol: 'Fsw,ult', value: format(forceToTf(result.fswUlt)), unit: 'тс' },
    )
  }
  if (result.outer) {
    items.push({ label: 'Проверка внешнего контура', symbol: 'ηв', value: format(result.outer.ratio, 3), unit: '≤ 1', formula: `uв = ${format(result.outer.u, 1)} мм` })
  }

  return {
    title: !result.isValid ? 'Проверьте исходные данные' : result.pass ? 'Прочность на продавливание обеспечена' : 'Прочность на продавливание не обеспечена',
    summary: !result.isValid
      ? 'Расчёт содержит ошибки в исходных данных. Используйте полную рабочую область модуля для просмотра замечаний.'
      : `Коэффициент использования η = ${format(result.utilization, 3)}. h₀ = ${format(result.h0, 1)} мм; Rbt = ${format(stressToKgfCm2(result.rbtDesign), 3)} кгс/см².`,
    items,
    notes: [
      ...result.issues.map((issue) => `${issue.title}. ${issue.detail}`),
      'Полная рабочая область модуля дополнительно поддерживает до восьми круглых или прямоугольных отверстий, торец пилона, автоподбор поперечной арматуры, чертежи и печатную расчётную записку.',
      'Отверстия учитываются по приложению А4 пособия при s < 6h; части контура между касательными из центра грузовой площадки исключаются.',
      'Область применения: внутренняя прямоугольная или круглая площадка либо торец пилона. Результат подлежит проверке проектировщиком.',
    ],
  }
}

export const punchingShearModule: CalculationModule = {
  id: 'punching-shear',
  code: 'ПР–001',
  title: 'Продавливание плиты',
  description: 'Внутренняя колонна или торец пилона: сила и моменты, отверстия, поперечная арматура, основной и внешний контуры, чертежи и PDF.',
  category: 'Плиты · Местное действие',
  basis: 'СП 63.13330.2018, п. 8.1.46–8.1.52; Пособие, приложения А4 и А5',
  Workspace: PunchingWorkspace as ComponentType,
  fields: [
    { id: 'columnShape', label: 'Форма грузовой площадки', unit: '—', type: 'select', defaultValue: 0, options: [{ label: 'Прямоугольная', value: 0 }, { label: 'Круглая', value: 1 }, { label: 'Торец пилона', value: 2 }] },
    { id: 'slabThickness', label: 'Толщина плиты', symbol: 'h', unit: 'мм', defaultValue: 220, min: 1 },
    { id: 'h0x', label: 'Рабочая высота в направлении X', symbol: 'h0x', unit: 'мм', defaultValue: 185, min: 1 },
    { id: 'h0y', label: 'Рабочая высота в направлении Y', symbol: 'h0y', unit: 'мм', defaultValue: 195, min: 1 },
    { id: 'columnA', label: 'Сторона площадки / толщина пилона', symbol: 'a', unit: 'мм', defaultValue: 400, min: 1 },
    { id: 'columnB', label: 'Вторая сторона площадки', symbol: 'b', unit: 'мм', defaultValue: 400, min: 1 },
    { id: 'columnD', label: 'Диаметр круглой площадки', symbol: 'D', unit: 'мм', defaultValue: 400, min: 1 },
    { id: 'rbt', label: 'Расчётное сопротивление бетона', symbol: 'Rbt', unit: 'МПа', defaultValue: 1.05, min: 0.01 },
    { id: 'gammaB', label: 'Коэффициент условий работы бетона', symbol: 'γbi', unit: '—', defaultValue: 1, min: 0.01 },
    { id: 'force', label: 'Продавливающая сила', symbol: 'F', unit: 'тс', defaultValue: forceToTf(DEFAULT_CALCULATION_INPUT.force), min: 0 },
    { id: 'momentX', label: 'Момент относительно оси X', symbol: 'Mx', unit: 'тс·м', defaultValue: momentToTfm(DEFAULT_CALCULATION_INPUT.momentX), min: 0 },
    { id: 'momentY', label: 'Момент относительно оси Y', symbol: 'My', unit: 'тс·м', defaultValue: momentToTfm(DEFAULT_CALCULATION_INPUT.momentY), min: 0 },
    { id: 'hasTransverse', label: 'Учитывать поперечную арматуру', unit: '—', type: 'select', defaultValue: 0, options: [{ label: 'Нет', value: 0 }, { label: 'Да', value: 1 }] },
    { id: 'steelClass', label: 'Класс поперечной арматуры', unit: '—', type: 'select', defaultValue: 500, options: [{ label: 'A240', value: 240 }, { label: 'A400', value: 400 }, { label: 'A500', value: 500 }, { label: 'B500', value: 1500 }] },
    { id: 'barDiameter', label: 'Диаметр стержня', symbol: 'd', unit: 'мм', defaultValue: 8, min: 1 },
    { id: 'legs', label: 'Число ветвей', symbol: 'n', unit: 'шт.', defaultValue: 4, min: 1 },
    { id: 'spacing', label: 'Шаг вдоль контура', symbol: 'sw', unit: 'мм', defaultValue: 100, min: 1 },
    { id: 'radialSpacing', label: 'Шаг перпендикулярно контуру', symbol: 'sr', unit: 'мм', defaultValue: 60, min: 1 },
    { id: 'firstRow', label: 'Расстояние до первого ряда', symbol: 'Sone', unit: 'мм', defaultValue: 80, min: 0 },
    { id: 'zoneLength', label: 'Ширина зоны армирования', symbol: 'Lз', unit: 'мм', defaultValue: 300, min: 1 },
  ],
  calculate: calculatePunchingModule,
}
