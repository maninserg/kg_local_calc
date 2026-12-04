import {
  knmToTfm,
  knToTf,
  mpaToKgfCm2,
  nPerMmToKgfPerMm,
  tfmToKnm,
  tfToKn,
} from '../../lib/units'
import type {
  CalculationModule,
  CalculationResult,
  ModuleInput,
} from '../types'

const numberFormat = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 2,
})
const ratioFormat = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
})

const format = (value: number) => numberFormat.format(value)
const formatRatio = (value: number) => ratioFormat.format(value)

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

const transverseReinforcementOptions = [
  { grade: 'А240', value: 170 },
  { grade: 'А400', value: 280 },
  { grade: 'А500', value: 300 },
  { grade: 'В500', value: 300 },
].map((option) => ({
  ...option,
  label: `${option.grade} · Rsw = ${format(mpaToKgfCm2(option.value))} кгс/см²`,
}))

const EPSILON = 1e-9

export function calculateSlabPunching(input: ModuleInput): CalculationResult {
  const h0x = input.h0x
  const h0y = input.h0y
  const h0 = 0.5 * (h0x + h0y)
  const isCircular = input.columnShape === 1
  const isWallEnd = input.columnShape === 2
  const columnX = isCircular
    ? input.columnDiameter
    : isWallEnd
      ? input.wallLength
      : input.columnX
  const columnY = isCircular
    ? input.columnDiameter
    : isWallEnd
      ? input.wallThickness
      : input.columnY
  const force = tfToKn(input.force)
  const momentX = tfmToKnm(input.momentX)
  const momentY = tfmToKnm(input.momentY)
  const rbt = input.concrete * input.gammaB
  const withTransverse = input.transverseReinforcement === 1

  const contourX = columnX + h0
  const contourY = columnY + h0
  const perimeter = isCircular
    ? Math.PI * contourX
    : isWallEnd
      ? 2 * contourX + contourY
      : 2 * (contourX + contourY)
  const concreteArea = perimeter * h0
  const concreteForce = (rbt * concreteArea) / 1000

  // Для открытого П-образного контура центр тяжести смещён к свободному торцу.
  // Моменты инерции трёх участков определяются с теоремой Штейнера.
  const contourCentroidX = isWallEnd
    ? (contourX * contourY) / (2 * perimeter)
    : 0
  const contourInertiaX = isWallEnd
    ? contourX ** 3 / 6 +
      2 * contourX * contourCentroidX ** 2 +
      contourY * (contourX / 2 - contourCentroidX) ** 2
    : 0
  const additionalMomentX = (input.force * contourCentroidX) / 1000

  // Прямоугольник: Ibx = Lx³ / 6 + Ly · Lx² / 2, Wbx = Ibx / (Lx / 2).
  // Круглая колонна по СП 63.13330.2018: Wb = π(D + h0)² / 4.
  const concreteModulusX = isCircular
    ? (Math.PI * contourX ** 2) / 4
    : isWallEnd
      ? contourInertiaX / (contourX / 2 + contourCentroidX)
      : contourY * contourX + contourX ** 2 / 3
  const concreteModulusY = isCircular
    ? concreteModulusX
    : isWallEnd
      ? contourX * contourY + contourY ** 2 / 6
      : contourX * contourY + contourY ** 2 / 3
  const concreteMomentX = (rbt * concreteModulusX * h0) / 1e6
  const concreteMomentY = (rbt * concreteModulusY * h0) / 1e6

  let qsw = 0
  let rawReinforcementForce = 0
  let reinforcementForce = 0
  let reinforcementMomentX = 0
  let reinforcementMomentY = 0
  let rawReinforcementMomentX = 0
  let rawReinforcementMomentY = 0
  let outerPerimeter = 0
  let outerConcreteForce = 0
  let outerRatio = 0
  let spacingLimit = 0
  let minimumZoneWidth = 0
  let constructionComplies = true
  let reinforcementIsEffective = false

  if (withTransverse) {
    qsw = (input.rsw * input.asw) / input.sw
    rawReinforcementForce = (0.8 * qsw * perimeter) / 1000
    rawReinforcementMomentX = (0.8 * qsw * concreteModulusX) / 1e6
    rawReinforcementMomentY = (0.8 * qsw * concreteModulusY) / 1e6
    reinforcementIsEffective =
      rawReinforcementForce + EPSILON >= 0.25 * concreteForce

    if (reinforcementIsEffective) {
      reinforcementForce = Math.min(rawReinforcementForce, concreteForce)
      reinforcementMomentX = Math.min(
        rawReinforcementMomentX,
        concreteMomentX,
      )
      reinforcementMomentY = Math.min(
        rawReinforcementMomentY,
        concreteMomentY,
      )
    }

    const outerContourX = columnX + 2 * input.csw + h0
    const outerContourY = columnY + 2 * input.csw + h0
    outerPerimeter = isCircular
      ? Math.PI * outerContourX
      : isWallEnd
        ? 2 * outerContourX + outerContourY
        : 2 * (outerContourX + outerContourY)
    outerConcreteForce = (rbt * outerPerimeter * h0) / 1000
    outerRatio = force / outerConcreteForce

    spacingLimit = Math.min(h0 / 3, 300)
    minimumZoneWidth = 1.5 * h0
    constructionComplies =
      input.sw <= spacingLimit + EPSILON &&
      input.csw + EPSILON >= minimumZoneWidth
  }

  const ultimateForce = concreteForce + reinforcementForce
  const ultimateMomentX = concreteMomentX + reinforcementMomentX
  const ultimateMomentY = concreteMomentY + reinforcementMomentY
  const forceRatio = force / ultimateForce
  const momentRatioX = momentX / ultimateMomentX
  const momentRatioY = momentY / ultimateMomentY
  const momentRatio = momentRatioX + momentRatioY
  const totalRatio = forceRatio + momentRatio
  const momentLimit = 0.5 * forceRatio

  const mainConditionComplies = totalRatio <= 1 + EPSILON
  const momentConditionComplies = momentRatio <= momentLimit + EPSILON
  const outerConditionComplies =
    !withTransverse || outerRatio <= 1 + EPSILON
  const passed =
    mainConditionComplies &&
    momentConditionComplies &&
    outerConditionComplies &&
    constructionComplies

  const failures: string[] = []
  if (!mainConditionComplies) {
    failures.push(`условие (${withTransverse ? '8.96' : '8.95'}): ηΣ > 1`)
  }
  if (!momentConditionComplies) {
    failures.push('ограничение по моментам: ηM > 0,5ηF')
  }
  if (!outerConditionComplies) {
    failures.push('продавливание за границей поперечного армирования')
  }
  if (!constructionComplies) {
    failures.push('конструктивные требования п. 10.3.17')
  }

  const summary = passed
    ? `Прочность на продавливание обеспечена. ηΣ = ${formatRatio(totalRatio)} ≤ 1; ηM = ${formatRatio(momentRatio)} ≤ 0,5ηF = ${formatRatio(momentLimit)}.`
    : `Проверка не пройдена: ${failures.join('; ')}.`

  const items: CalculationResult['items'] = [
    {
      label: 'Совместное действие силы и моментов',
      symbol: 'ηΣ',
      value: formatRatio(totalRatio),
      formula: `Формула (${withTransverse ? '8.96' : '8.95'}): ηΣ = F / Fult + Mx / Mx,ult + My / My,ult ≤ 1`,
    },
    {
      label: 'Суммарное отношение моментов',
      symbol: 'ηM',
      value: formatRatio(momentRatio),
      formula: 'ηM = Mx / Mx,ult + My / My,ult',
    },
    {
      label: 'Допустимое значение отношения моментов',
      symbol: '0,5ηF',
      value: formatRatio(momentLimit),
      formula: 'ηM ≤ 0,5 · F / Fult',
    },
    {
      label: 'Отношение действующей силы к предельной',
      symbol: 'ηF',
      value: formatRatio(forceRatio),
      formula: 'ηF = F / Fult',
    },
    {
      label: 'Приведённая рабочая высота сечения',
      symbol: 'h0',
      value: format(h0),
      unit: 'мм',
      formula: 'h0 = 0,5(h0x + h0y)',
    },
    ...(isCircular
      ? [
          {
            label: 'Диаметр основного расчётного контура',
            symbol: 'Dк',
            value: format(contourX),
            unit: 'мм',
            formula: 'Dк = D + h0',
          },
        ]
      : [
          {
            label: 'Размер расчётного контура в направлении X',
            symbol: 'Lx',
            value: format(contourX),
            unit: 'мм',
            formula: 'Lx = a + h0',
          },
          {
            label: 'Размер расчётного контура в направлении Y',
            symbol: 'Ly',
            value: format(contourY),
            unit: 'мм',
            formula: 'Ly = b + h0',
          },
        ]),
    {
      label: 'Периметр расчётного контура бетона',
      symbol: 'u',
      value: format(perimeter),
      unit: 'мм',
      formula: isCircular
        ? 'u = π · Dк = π(D + h0)'
        : isWallEnd
          ? 'u = 2Lx + Ly — открытый П-образный контур'
          : 'u = 2(Lx + Ly)',
    },
    ...(isWallEnd
      ? [
          {
            label: 'Эксцентриситет силы относительно центра тяжести контура',
            symbol: 'xc',
            value: format(contourCentroidX),
            unit: 'мм',
            formula: 'xc = Lx · Ly / (2u); центр тяжести смещён к свободному торцу',
          },
          {
            label: 'Дополнительный момент от эксцентриситета силы',
            symbol: 'ΔMx',
            value: format(additionalMomentX),
            unit: 'тс·м',
            formula: 'ΔMx = F · xc / 1000; отдельно от введённого Mx',
          },
        ]
      : []),
    {
      label: 'Площадь расчётного поперечного сечения',
      symbol: 'Ab',
      value: format(concreteArea),
      unit: 'мм²',
      formula: 'Формула (8.89): Ab = u · h0',
    },
    {
      label: 'Сопротивление бетона с учётом условий работы',
      symbol: 'Rbt',
      value: format(mpaToKgfCm2(rbt)),
      unit: 'кгс/см²',
      formula: 'Rbt = Rbt,табл · γb',
    },
    {
      label: 'Предельная сила, воспринимаемая бетоном',
      symbol: 'Fb,ult',
      value: format(knToTf(concreteForce)),
      unit: 'тс',
      formula: 'Формула (8.88): Fb,ult = Rbt · Ab',
    },
    {
      label: 'Момент сопротивления контура в направлении X',
      symbol: 'Wb,x',
      value: format(concreteModulusX),
      unit: 'мм²',
      formula: isCircular
        ? 'Wb,x = Wb = π(D + h0)² / 4'
        : isWallEnd
          ? 'Wb,x = [Lx³ / 6 + 2Lx · xc² + Ly(Lx / 2 − xc)²] / (Lx / 2 + xc)'
          : 'Wb,x = Ly · Lx + Lx² / 3',
    },
    {
      label: 'Момент сопротивления контура в направлении Y',
      symbol: 'Wb,y',
      value: format(concreteModulusY),
      unit: 'мм²',
      formula: isCircular
        ? 'Wb,y = Wb = π(D + h0)² / 4'
        : isWallEnd
          ? 'Wb,y = Lx · Ly + Ly² / 6'
          : 'Wb,y = Lx · Ly + Ly² / 3',
    },
    {
      label: 'Предельный момент, воспринимаемый бетоном, X',
      symbol: 'Mb,x,ult',
      value: format(knmToTfm(concreteMomentX)),
      unit: 'тс·м',
      formula: 'Формула (8.94): Mb,x,ult = Rbt · Wb,x · h0',
    },
    {
      label: 'Предельный момент, воспринимаемый бетоном, Y',
      symbol: 'Mb,y,ult',
      value: format(knmToTfm(concreteMomentY)),
      unit: 'тс·м',
      formula: 'Формула (8.94): Mb,y,ult = Rbt · Wb,y · h0',
    },
  ]

  if (withTransverse) {
    items.push(
      {
        label: 'Усилие в поперечной арматуре на единицу контура',
        symbol: 'qsw',
        value: format(nPerMmToKgfPerMm(qsw)),
        unit: 'кгс/мм',
        formula: 'Формула (8.92): qsw = Rsw · Asw / sw',
      },
      {
        label: 'Предельная сила поперечной арматуры до ограничений',
        symbol: 'Fsw,ult,расч',
        value: format(knToTf(rawReinforcementForce)),
        unit: 'тс',
        formula: 'Формула (8.91): Fsw,ult = 0,8 · qsw · u',
      },
      {
        label: 'Учитываемая предельная сила поперечной арматуры',
        symbol: 'Fsw,ult',
        value: format(knToTf(reinforcementForce)),
        unit: 'тс',
        formula: 'Учитывается при Fsw,ult ≥ 0,25Fb,ult; Fb,ult + Fsw,ult ≤ 2Fb,ult',
      },
      {
        label: 'Предельный момент поперечной арматуры, X',
        symbol: 'Msw,x,ult',
        value: format(knmToTfm(reinforcementMomentX)),
        unit: 'тс·м',
        formula: 'Формула (8.97): Msw,x,ult = 0,8 · qsw · Wb,x; сумма ≤ 2Mb,x,ult',
      },
      {
        label: 'Предельный момент поперечной арматуры, Y',
        symbol: 'Msw,y,ult',
        value: format(knmToTfm(reinforcementMomentY)),
        unit: 'тс·м',
        formula: 'Формула (8.97): Msw,y,ult = 0,8 · qsw · Wb,y; сумма ≤ 2Mb,y,ult',
      },
      {
        label: 'Периметр контура за границей армирования',
        symbol: 'uout',
        value: format(outerPerimeter),
        unit: 'мм',
        formula: isCircular
          ? 'uout = π · Dout = π(D + 2csw + h0)'
          : isWallEnd
            ? 'uout = 2(a + 2csw + h0) + (b + 2csw + h0)'
            : 'uout = 2[(a + 2csw + h0) + (b + 2csw + h0)]',
      },
      {
        label: 'Несущая способность внешнего контура по бетону',
        symbol: 'Fb,ult,out',
        value: format(knToTf(outerConcreteForce)),
        unit: 'тс',
        formula: 'Fb,ult,out = Rbt · uout · h0; контур на 0,5h0 за границей армирования',
      },
      {
        label: 'Проверка контура за границей армирования',
        symbol: 'ηout',
        value: formatRatio(outerRatio),
        formula: 'По п. 8.1.47: ηout = F / Fb,ult,out ≤ 1',
      },
      {
        label: 'Предельный шаг поперечной арматуры',
        symbol: 'sw,lim',
        value: format(spacingLimit),
        unit: 'мм',
        formula: 'Принятая схема: sw ≤ min(h0 / 3; 300)',
      },
      {
        label: 'Минимальная ширина зоны поперечного армирования',
        symbol: 'csw,min',
        value: format(minimumZoneWidth),
        unit: 'мм',
        formula: 'п. 10.3.17: csw ≥ 1,5h0',
      },
    )
  }

  items.push(
    {
      label: 'Предельная сила с учётом поперечной арматуры',
      symbol: 'Fult',
      value: format(knToTf(ultimateForce)),
      unit: 'тс',
      formula: 'Fult = Fb,ult + Fsw,ult',
    },
    {
      label: 'Предельный момент с учётом поперечной арматуры, X',
      symbol: 'Mx,ult',
      value: format(knmToTfm(ultimateMomentX)),
      unit: 'тс·м',
      formula: 'Mx,ult = Mb,x,ult + Msw,x,ult',
    },
    {
      label: 'Предельный момент с учётом поперечной арматуры, Y',
      symbol: 'My,ult',
      value: format(knmToTfm(ultimateMomentY)),
      unit: 'тс·м',
      formula: 'My,ult = Mb,y,ult + Msw,y,ult',
    },
  )

  const applicationNote = isWallEnd
    ? 'Область применения: торец пилона-стены по схеме A5 пособия. Основной и внешний контуры открытые П-образные, без искусственного замыкания через продолжающуюся стену. Схема торца стены у края плиты (A6), отверстия ближе 6h и крестообразное расположение поперечной арматуры модуль не рассчитывает.'
    : `Область применения: плоская плита с внутренней ${isCircular ? 'круглой грузовой площадкой диаметром D' : 'прямоугольной грузовой площадкой a × b'}. Расчётный контур замкнутый, расположен на расстоянии 0,5h0 от грани грузовой площадки. Краевые и угловые площадки, отверстия ближе 6h и крестообразное расположение поперечной арматуры модуль не рассчитывает.`
  const forceAndMomentsNote = isWallEnd
    ? `F должна быть определена по п. 8.1.46 за вычетом встречных сил. Введённые Mx и My учитываются в проверке по абсолютной величине. Дополнительный момент ΔMx = ${format(additionalMomentX)} тс·м от смещения центра тяжести открытого контура показан отдельно и автоматически не прибавлен к Mx; его необходимо учесть при определении вводимого момента с учётом знака и половины Mloc, чтобы избежать двойного учёта.`
    : 'Вводимые F, Mx и My должны быть уже определены по п. 8.1.46: F — за вычетом встречных сил в пределах основания пирамиды продавливания; моменты — с учётом половины Mloc и дополнительного момента от внецентренного приложения силы. Моменты вводятся по абсолютной величине в плоскостях XZ и YZ.'

  const notes = [
    applicationNote,
    forceAndMomentsNote,
    `Rbt = ${format(mpaToKgfCm2(rbt))} кгс/см² получено умножением табличного сопротивления на γb = ${format(input.gammaB)} по п. 6.1.12.`,
  ]

  if (!withTransverse) {
    notes.push(
      'Поперечная арматура в расчёте не учитывается. Проверка выполнена по бетону согласно п. 8.1.47 и 8.1.49.',
    )
  } else {
    if (!reinforcementIsEffective) {
      notes.push(
        `Fsw,ult,расч = ${format(knToTf(rawReinforcementForce))} тс < 0,25Fb,ult = ${format(knToTf(0.25 * concreteForce))} тс, поэтому поперечная арматура в основном расчётном контуре не учитывается. Проверка внешнего контура сохранена.`,
      )
    }
    if (
      rawReinforcementForce > concreteForce + EPSILON ||
      rawReinforcementMomentX > concreteMomentX + EPSILON ||
      rawReinforcementMomentY > concreteMomentY + EPSILON
    ) {
      notes.push(
        'Применены ограничения п. 8.1.48 и 8.1.50: суммарные предельные сила и моменты приняты не более удвоенных значений, воспринимаемых бетоном.',
      )
    }
    notes.push(
      `Внешний контур проверен только на силу F по п. 8.1.47, как требует п. 8.1.48. Принята равномерная зона армирования шириной csw = ${format(input.csw)} мм от грани грузовой площадки; расчётный контур расположен ещё на 0,5h0 снаружи этой зоны.`,
      `Проверены шаг sw ≤ min(h0/3; 300) = ${format(spacingLimit)} мм и ширина зоны csw ≥ 1,5h0 = ${format(minimumZoneWidth)} мм. Дополнительно необходимо обеспечить: ближайшие стержни на расстоянии от h0/3 до h0/2 от грузовой площадки, шаг параллельно сторонам контура не более 1/4 их длины и надёжную анкеровку поперечной арматуры.`,
      'Увеличение шага до h0/2 допускается п. 10.3.17 только при рассмотрении наиболее невыгодного положения пирамиды продавливания и учёте лишь пересекающих её стержней; такая схема в модуле не реализована.',
    )
  }

  return {
    title: 'Проверка прочности на продавливание',
    summary,
    items,
    notes,
    diagram: {
      kind: 'punching-plan',
      h0,
      csw: withTransverse ? input.csw : undefined,
      ...(isCircular
        ? { shape: 'circle', diameter: input.columnDiameter }
        : isWallEnd
          ? {
              shape: 'wall-end',
              columnX: input.wallLength,
              columnY: input.wallThickness,
            }
          : {
              shape: 'rectangle',
              columnX: input.columnX,
              columnY: input.columnY,
            }),
    },
  }
}

const transverseVisibility = {
  fieldId: 'transverseReinforcement',
  value: 1,
}

const rectangularVisibility = {
  fieldId: 'columnShape',
  value: 0,
}

const circularVisibility = {
  fieldId: 'columnShape',
  value: 1,
}

const wallEndVisibility = {
  fieldId: 'columnShape',
  value: 2,
}

export const slabPunchingModule: CalculationModule = {
  id: 'slab-punching',
  code: 'ПР–001',
  title: 'Плита на продавливание',
  description:
    'Прямоугольная или круглая грузовая площадка и торец пилона-стены: совместное действие силы и двух моментов, бетон и равномерно расположенная поперечная арматура.',
  category: 'Прочность · Плиты',
  basis:
    'СП 63.13330.2018, п. 8.1.46–8.1.52, 10.3.17; формулы (8.87)–(8.99); пособие по расчёту и конструированию зон продавливания, 2025, схема A5',
  fields: [
    {
      id: 'concrete',
      label: 'Класс тяжёлого бетона',
      symbol: 'Rbt,табл',
      unit: '—',
      type: 'select',
      defaultValue: 1.05,
      options: concreteOptions,
      hint: 'Расчётное сопротивление осевому растяжению по таблице 6.8, пересчитанное в кгс/см², до учёта коэффициентов условий работы.',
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
      hint: 'Произведение применимых коэффициентов по п. 6.1.12. Без дополнительного учёта — 1,00.',
    },
    {
      id: 'columnShape',
      label: 'Расчётная схема грузовой площадки',
      symbol: '—',
      unit: '—',
      type: 'select',
      defaultValue: 0,
      options: [
        { label: 'Прямоугольная колонна', value: 0 },
        { label: 'Круглая колонна', value: 1 },
        { label: 'Торец пилона-стены', value: 2 },
      ],
      hint: 'Внутренняя колонна рассчитывается по замкнутому контуру, торец стены — по открытому П-образному контуру.',
    },
    {
      id: 'h0x',
      label: 'Рабочая высота для арматуры направления X',
      symbol: 'h0x',
      unit: 'мм',
      defaultValue: 180,
      min: 1,
      max: 2000,
      step: 5,
      hint: 'Расстояние от сжатой грани плиты до центра тяжести растянутой арматуры направления X.',
    },
    {
      id: 'h0y',
      label: 'Рабочая высота для арматуры направления Y',
      symbol: 'h0y',
      unit: 'мм',
      defaultValue: 170,
      min: 1,
      max: 2000,
      step: 5,
      hint: 'Для расчётного контура используется приведённая высота h0 = 0,5(h0x + h0y).',
    },
    {
      id: 'columnX',
      label: 'Размер грузовой площадки в направлении X',
      symbol: 'a',
      unit: 'мм',
      defaultValue: 400,
      min: 1,
      max: 5000,
      step: 10,
      visibleIf: rectangularVisibility,
      hint: 'Размер внутренней прямоугольной колонны или другой площадки передачи нагрузки.',
    },
    {
      id: 'columnY',
      label: 'Размер грузовой площадки в направлении Y',
      symbol: 'b',
      unit: 'мм',
      defaultValue: 400,
      min: 1,
      max: 5000,
      step: 10,
      visibleIf: rectangularVisibility,
      hint: 'Расчётный контур имеет размеры (a + h0) × (b + h0).',
    },
    {
      id: 'columnDiameter',
      label: 'Диаметр круглой грузовой площадки',
      symbol: 'D',
      unit: 'мм',
      defaultValue: 400,
      min: 1,
      max: 5000,
      step: 10,
      visibleIf: circularVisibility,
      hint: 'Диаметр внутренней круглой колонны или другой площадки передачи нагрузки. Основной контур имеет диаметр D + h0.',
    },
    {
      id: 'wallLength',
      label: 'Длина стены от свободного торца',
      symbol: 'a',
      unit: 'мм',
      defaultValue: 800,
      min: 1,
      max: 10000,
      step: 10,
      visibleIf: wallEndVisibility,
      hint: 'Размер стены в направлении X, перпендикулярном свободному торцу. Открытые участки основного контура имеют длину a + h0.',
    },
    {
      id: 'wallThickness',
      label: 'Толщина стены',
      symbol: 'b',
      unit: 'мм',
      defaultValue: 250,
      min: 1,
      max: 5000,
      step: 10,
      visibleIf: wallEndVisibility,
      hint: 'Размер торца стены в направлении Y. Поперечный участок основного контура имеет длину b + h0.',
    },
    {
      id: 'force',
      label: 'Расчётная сосредоточенная сила',
      symbol: 'F',
      unit: 'тс',
      defaultValue: 40,
      min: 0.001,
      max: 10000,
      step: 1,
      hint: 'Положительная величина в тс с учётом вычета встречных сил в пределах основания пирамиды продавливания.',
    },
    {
      id: 'momentX',
      label: 'Момент в плоскости XZ',
      symbol: 'Mx',
      unit: 'тс·м',
      defaultValue: 0,
      min: 0,
      max: 10000,
      step: 0.1,
      hint: 'Абсолютное значение момента в тс·м, учитываемого при продавливании по п. 8.1.46.',
    },
    {
      id: 'momentY',
      label: 'Момент в плоскости YZ',
      symbol: 'My',
      unit: 'тс·м',
      defaultValue: 0,
      min: 0,
      max: 10000,
      step: 0.1,
      hint: 'Абсолютное значение момента в тс·м, учитываемого при продавливании по п. 8.1.46.',
    },
    {
      id: 'transverseReinforcement',
      label: 'Поперечная арматура в зоне продавливания',
      symbol: '—',
      unit: '—',
      type: 'select',
      defaultValue: 0,
      options: [
        { label: 'Не учитывать', value: 0 },
        { label: 'Учитывать · равномерно по контуру', value: 1 },
      ],
      hint: 'Учитывается только арматура, нормальная к плоскости плиты и равномерно расположенная вдоль расчётного контура.',
    },
    {
      id: 'rsw',
      label: 'Класс поперечной арматуры',
      symbol: 'Rsw',
      unit: '—',
      type: 'select',
      defaultValue: 280,
      options: transverseReinforcementOptions,
      visibleIf: transverseVisibility,
      hint: `Расчётное сопротивление по таблице 6.15; для всех классов Rsw не более ${format(mpaToKgfCm2(300))} кгс/см².`,
    },
    {
      id: 'asw',
      label: 'Площадь поперечной арматуры на одном шаге',
      symbol: 'Asw',
      unit: 'мм²',
      defaultValue: 402,
      min: 0.001,
      max: 100000,
      step: 1,
      visibleIf: transverseVisibility,
      hint: 'Суммарная площадь стержней по периметру контура на одном шаге sw в пределах 0,5h0 по обе стороны от него. Например, 8 стержней Ø8: Asw = 402 мм².',
    },
    {
      id: 'sw',
      label: 'Шаг поперечной арматуры нормально к контуру',
      symbol: 'sw',
      unit: 'мм',
      defaultValue: 50,
      min: 1,
      max: 1000,
      step: 5,
      visibleIf: transverseVisibility,
      hint: 'Для принятой расчётной схемы sw ≤ h0/3 и не более 300 мм. Проверка выполняется автоматически.',
    },
    {
      id: 'csw',
      label: 'Ширина зоны поперечного армирования',
      symbol: 'csw',
      unit: 'мм',
      defaultValue: 300,
      min: 0,
      max: 5000,
      step: 10,
      visibleIf: transverseVisibility,
      hint: 'Расстояние от грани грузовой площадки до внешней границы равномерной зоны армирования; должно быть не менее 1,5h0.',
    },
  ],
  calculate: calculateSlabPunching,
}
