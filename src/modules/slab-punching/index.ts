import {
  analyzePunchingContours,
  parsePunchingHoles,
} from '../../lib/punching-holes'
import type { PunchingContourInput } from '../../lib/punching-holes'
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
  PunchingReinforcementDiagram,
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
const BAR_DIAMETERS = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25]

const roundDownTo5 = (value: number) =>
  value < 5 ? value : Math.floor((value + EPSILON) / 5) * 5
const roundUpTo5 = (value: number) =>
  value < 5 ? value : Math.ceil((value - EPSILON) / 5) * 5

const getRowOffsets = (firstOffset: number, spacing: number, limit: number) => {
  const offsets: number[] = []
  for (
    let offset = firstOffset;
    offset <= limit + EPSILON && offsets.length < 1000;
    offset += spacing
  ) {
    offsets.push(offset)
  }
  return offsets
}

type AutoSelection = PunchingReinforcementDiagram & {
  csw: number
  qsw: number
}

type AutoSelectionResult = {
  selection?: AutoSelection
  requiredQsw?: number
  reason?: string
}

type AutoSelectionParameters = {
  shape: 0 | 1 | 2
  columnX: number
  columnY: number
  h0: number
  force: number
  momentX: number
  momentY: number
  rbt: number
  rsw: number
  perimeter: number
  concreteForce: number
  concreteModulusX: number
  concreteModulusY: number
  concreteMomentX: number
  concreteMomentY: number
  hasAccountedHoles: boolean
  getOuterPerimeter: (csw: number) => number
}

function selectAutomaticReinforcement({
  shape,
  columnX,
  columnY,
  h0,
  force,
  momentX,
  momentY,
  rbt,
  rsw,
  perimeter,
  concreteForce,
  concreteModulusX,
  concreteModulusY,
  concreteMomentX,
  concreteMomentY,
  hasAccountedHoles,
  getOuterPerimeter,
}: AutoSelectionParameters): AutoSelectionResult {
  const checkIntensity = (qsw: number) => {
    const rawForce = (0.8 * qsw * perimeter) / 1000
    if (rawForce + EPSILON < 0.25 * concreteForce) return false
    const reinforcementForce = Math.min(rawForce, concreteForce)
    const reinforcementMomentX = Math.min(
      (0.8 * qsw * concreteModulusX) / 1e6,
      concreteMomentX,
    )
    const reinforcementMomentY = Math.min(
      (0.8 * qsw * concreteModulusY) / 1e6,
      concreteMomentY,
    )
    const forceRatio = force / (concreteForce + reinforcementForce)
    const momentRatio =
      momentX / (concreteMomentX + reinforcementMomentX) +
      momentY / (concreteMomentY + reinforcementMomentY)
    return (
      forceRatio + momentRatio <= 1 + EPSILON &&
      momentRatio <= 0.5 * forceRatio + EPSILON
    )
  }

  const maximumQsw = Math.min(
    (concreteForce * 1000) / (0.8 * perimeter),
    (concreteMomentX * 1e6) / (0.8 * concreteModulusX),
    (concreteMomentY * 1e6) / (0.8 * concreteModulusY),
  )
  if (!checkIntensity(maximumQsw)) {
    return {
      reason:
        'даже предельно допустимый вклад равномерной поперечной арматуры не обеспечивает условия прочности; необходимо изменить толщину плиты, класс бетона или расчётную схему',
    }
  }

  const minimumQsw =
    (0.25 * concreteForce * 1000) / (0.8 * perimeter)
  let low = minimumQsw
  let high = maximumQsw
  for (let iteration = 0; iteration < 70; iteration += 1) {
    const middle = (low + high) / 2
    if (checkIntensity(middle)) high = middle
    else low = middle
  }
  const requiredQsw = high

  const minimumZoneWidth = 1.5 * h0
  const requiredOuterPerimeter = (force * 1000) / (rbt * h0)
  const requiredZoneWidth = shape === 1
    ? (requiredOuterPerimeter / Math.PI - columnX - h0) / 2
    : shape === 2
      ? (requiredOuterPerimeter / 3 - columnX - h0) / 2
      : (requiredOuterPerimeter / 2 - columnX - columnY - 2 * h0) / 4
  let csw = roundUpTo5(Math.max(minimumZoneWidth, requiredZoneWidth))
  if (hasAccountedHoles) {
    csw = roundUpTo5(minimumZoneWidth)
    while (
      getOuterPerimeter(csw) + EPSILON < requiredOuterPerimeter &&
      csw < 5000
    ) {
      csw += 5
    }
  }
  if (
    csw > 5000 ||
    (hasAccountedHoles && getOuterPerimeter(csw) + EPSILON < requiredOuterPerimeter)
  ) {
    return {
      requiredQsw,
      reason:
        'для проверки внешнего контура требуется зона армирования шириной более 5000 мм; необходимо изменить конструктивное решение',
    }
  }

  const radialLimit = Math.min(h0 / 3, 300)
  const maximumRadialSpacing = roundDownTo5(radialLimit)
  const firstOffsetCandidates = Array.from(new Set([
    roundUpTo5(h0 / 3),
    roundDownTo5(h0 / 2),
  ])).filter((offset) =>
    offset + EPSILON >= h0 / 3 && offset <= h0 / 2 + EPSILON,
  )
  const tangentialLimit = shape === 0
    ? Math.min((columnX + h0) / 4, (columnY + h0) / 4)
    : (columnX + h0) / 4
  const maximumTangentialSpacing = roundDownTo5(tangentialLimit)

  let best:
    | (AutoSelection & { steelIntensity: number })
    | undefined

  for (
    let radialSpacing = maximumRadialSpacing;
    radialSpacing >= Math.min(20, maximumRadialSpacing) - EPSILON;
    radialSpacing = Math.max(0, radialSpacing - 5)
  ) {
    if (radialSpacing <= 0 || radialSpacing > radialLimit + EPSILON) continue
    for (const firstOffset of firstOffsetCandidates) {
      const accountedOffsets = getRowOffsets(firstOffset, radialSpacing, h0)
        .filter((offset) => offset + EPSILON >= h0 / 3)
      const accountedRows = accountedOffsets.length
      if (accountedRows === 0) continue

      for (
        let tangentialSpacing = maximumTangentialSpacing;
        tangentialSpacing >= Math.min(20, maximumTangentialSpacing) - EPSILON;
        tangentialSpacing = Math.max(0, tangentialSpacing - 5)
      ) {
        if (
          tangentialSpacing <= 0 ||
          tangentialSpacing > tangentialLimit + EPSILON
        ) continue

        for (const diameter of BAR_DIAMETERS) {
          const barArea = (Math.PI * diameter ** 2) / 4
          const asw = accountedRows * barArea
          const steelIntensity = asw / tangentialSpacing
          const qsw = (rsw * asw) / tangentialSpacing
          if (qsw + EPSILON < requiredQsw || !checkIntensity(qsw)) continue

          const candidateIsBetter = !best ||
            steelIntensity < best.steelIntensity - EPSILON ||
            (Math.abs(steelIntensity - best.steelIntensity) <= EPSILON &&
              (tangentialSpacing > best.tangentialSpacing + EPSILON ||
                (Math.abs(tangentialSpacing - best.tangentialSpacing) <= EPSILON &&
                  diameter < best.diameter)))
          if (candidateIsBetter) {
            best = {
              diameter,
              barArea,
              asw,
              accountedRows,
              firstOffset,
              radialSpacing,
              tangentialSpacing,
              rowOffsets: getRowOffsets(firstOffset, radialSpacing, csw),
              csw,
              qsw,
              steelIntensity,
            }
          }
          break
        }
      }
    }
    if (radialSpacing === 0) break
  }

  if (!best) {
    return {
      requiredQsw,
      reason:
        'не удалось разместить стержни стандартных диаметров с соблюдением конструктивных ограничений',
    }
  }

  const selection: AutoSelection = best
  return { selection, requiredQsw }
}

export function calculateSlabPunching(input: ModuleInput): CalculationResult {
  const h0x = input.h0x
  const h0y = input.h0y
  const h0 = 0.5 * (h0x + h0y)
  const isCircular = input.columnShape === 1
  const isWallEnd = input.columnShape === 2
  const columnX = isCircular
    ? input.columnDiameter
    : isWallEnd
      ? input.wallThickness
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
  const manualTransverse = input.transverseReinforcement === 1
  const automaticTransverse = input.transverseReinforcement === 2
  const holes = parsePunchingHoles(input)
  const contourInput: PunchingContourInput = {
    h0,
    slabThickness: input.slabThickness,
    csw: undefined,
    holes,
    ...(isCircular
      ? { shape: 'circle', diameter: input.columnDiameter }
      : isWallEnd
        ? { shape: 'wall-end', wallThickness: input.wallThickness }
        : {
            shape: 'rectangle',
            columnX: input.columnX,
            columnY: input.columnY,
          }),
  }
  const mainHoleAnalysis = analyzePunchingContours(contourInput)
  const hasAccountedHoles = mainHoleAnalysis.hasAccountedHoles

  const contourX = columnX + h0
  const contourY = columnY + h0
  const perimeter = hasAccountedHoles
    ? mainHoleAnalysis.main.perimeter
    : isCircular
      ? Math.PI * contourX
      : isWallEnd
        ? 2 * contourX + contourY
        : 2 * (contourX + contourY)
  const concreteArea = perimeter * h0
  const concreteForce = (rbt * concreteArea) / 1000

  // По рис. 4.9 (A5) для торца стены Lx = Ly = L = a + h0,
  // где a — толщина стены. Длина стены в геометрию контура не входит.
  // Для открытого П-образного контура xc = L / 6, а моменты
  // сопротивления получены интегрированием трёх его участков.
  const contourCentroidX = hasAccountedHoles
    ? mainHoleAnalysis.main.centroidX
    : isWallEnd
      ? contourX / 6
      : 0
  const contourCentroidY = hasAccountedHoles
    ? mainHoleAnalysis.main.centroidY
    : 0
  const additionalMomentX = (input.force * contourCentroidX) / 1000
  const additionalMomentY = (input.force * contourCentroidY) / 1000

  // Прямоугольник: Ibx = Lx³ / 6 + Ly · Lx² / 2, Wbx = Ibx / (Lx / 2).
  // Круглая колонна по СП 63.13330.2018: Wb = π(D + h0)² / 4.
  const concreteModulusX = hasAccountedHoles
    ? mainHoleAnalysis.main.modulusX
    : isCircular
      ? (Math.PI * contourX ** 2) / 4
      : isWallEnd
        ? contourX ** 2 / 2
        : contourY * contourX + contourX ** 2 / 3
  const concreteModulusY = hasAccountedHoles
    ? mainHoleAnalysis.main.modulusY
    : isCircular
      ? concreteModulusX
      : isWallEnd
        ? (7 * contourX ** 2) / 6
        : contourX * contourY + contourY ** 2 / 3
  const concreteMomentX = (rbt * concreteModulusX * h0) / 1e6
  const concreteMomentY = (rbt * concreteModulusY * h0) / 1e6
  const concreteForceRatio = force / concreteForce
  const concreteMomentRatio =
    momentX / concreteMomentX + momentY / concreteMomentY
  const concreteTotalRatio = concreteForceRatio + concreteMomentRatio
  const concretePasses =
    concreteTotalRatio <= 1 + EPSILON &&
    concreteMomentRatio <= 0.5 * concreteForceRatio + EPSILON
  const automaticSelectionResult = automaticTransverse && !concretePasses
    ? selectAutomaticReinforcement({
        shape: input.columnShape as 0 | 1 | 2,
        columnX,
        columnY,
        h0,
        force,
        momentX,
        momentY,
        rbt,
        rsw: input.rsw,
        perimeter,
        concreteForce,
        concreteModulusX,
        concreteModulusY,
        concreteMomentX,
        concreteMomentY,
        hasAccountedHoles,
        getOuterPerimeter: (csw) =>
          analyzePunchingContours({ ...contourInput, csw }).outer!.perimeter,
      })
    : undefined
  const automaticSelection = automaticSelectionResult?.selection
  const withTransverse = manualTransverse || Boolean(automaticSelection)
  const selectedCsw = manualTransverse ? input.csw : automaticSelection?.csw
  const holeAnalysis = selectedCsw === undefined
    ? mainHoleAnalysis
    : analyzePunchingContours({ ...contourInput, csw: selectedCsw })
  const holeResults = holeAnalysis.holes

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
  let tangentialSpacingLimit = 0
  let minimumZoneWidth = 0
  let constructionComplies = true
  let reinforcementIsEffective = false

  if (withTransverse) {
    qsw = manualTransverse
      ? (input.rsw * input.asw) / input.sw
      : automaticSelection!.qsw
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

    const outerContourX = columnX + 2 * selectedCsw! + h0
    const outerContourY = columnY + 2 * selectedCsw! + h0
    outerPerimeter = holeAnalysis.outer &&
      holeAnalysis.outer.excludedLength > EPSILON
      ? holeAnalysis.outer.perimeter
      : isCircular
        ? Math.PI * outerContourX
        : isWallEnd
          ? 2 * outerContourX + outerContourY
          : 2 * (outerContourX + outerContourY)
    outerConcreteForce = (rbt * outerPerimeter * h0) / 1000
    outerRatio = force / outerConcreteForce

    spacingLimit = Math.min(h0 / 3, 300)
    tangentialSpacingLimit = isCircular
      ? contourX / 4
      : Math.min(contourX / 4, contourY / 4)
    minimumZoneWidth = 1.5 * h0
    constructionComplies = manualTransverse
      ? input.sw <= spacingLimit + EPSILON &&
        selectedCsw! + EPSILON >= minimumZoneWidth
      : automaticSelection!.radialSpacing <= spacingLimit + EPSILON &&
        automaticSelection!.firstOffset + EPSILON >= h0 / 3 &&
        automaticSelection!.firstOffset <= h0 / 2 + EPSILON &&
        automaticSelection!.tangentialSpacing <= tangentialSpacingLimit + EPSILON &&
        selectedCsw! + EPSILON >= minimumZoneWidth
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

  const summary = automaticTransverse
    ? concretePasses
      ? `Прочность обеспечена бетоном без поперечной арматуры; подбор не требуется. ηΣ = ${formatRatio(totalRatio)} ≤ 1.`
      : automaticSelection && passed
        ? `Без поперечной арматуры прочность не обеспечена (ηΣ,0 = ${formatRatio(concreteTotalRatio)}). Подобрана арматура Ø${automaticSelection.diameter} мм; после подбора ηΣ = ${formatRatio(totalRatio)} ≤ 1.`
        : automaticSelectionResult?.reason
          ? `Автоматический подбор не выполнен: ${automaticSelectionResult.reason}.`
          : `Проверка после автоматического подбора не пройдена: ${failures.join('; ')}.`
    : passed
      ? `Прочность на продавливание обеспечена. ηΣ = ${formatRatio(totalRatio)} ≤ 1; ηM = ${formatRatio(momentRatio)} ≤ 0,5ηF = ${formatRatio(momentLimit)}.`
      : `Проверка не пройдена: ${failures.join('; ')}.`

  const items: CalculationResult['items'] = [
    ...(automaticTransverse
      ? [
          {
            label: 'Совместное действие силы и моментов без арматуры',
            symbol: 'ηΣ,0',
            value: formatRatio(concreteTotalRatio),
            formula: concretePasses
              ? 'Проверка бетона проходит; автоматический подбор не выполняется'
              : 'Проверка бетона не проходит; требуется подбор поперечной арматуры',
          },
        ]
      : []),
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
            formula: isWallEnd ? 'Ly = a + h0 — по рис. 4.9 (A5)' : 'Ly = b + h0',
          },
        ]),
    {
      label: 'Периметр расчётного контура бетона',
      symbol: 'u',
      value: format(perimeter),
      unit: 'мм',
      formula: hasAccountedHoles
        ? 'u = Σ активных участков после исключения частей между касательными к учитываемым отверстиям'
        : isCircular
          ? 'u = π · Dк = π(D + h0)'
          : isWallEnd
            ? 'u = 2Lx + Ly = 3(a + h0) — открытый П-образный контур по рис. 4.9 (A5)'
            : 'u = 2(Lx + Ly)',
    },
    ...(isWallEnd || hasAccountedHoles
      ? [
          {
            label: 'Эксцентриситет силы относительно центра тяжести контура по X',
            symbol: 'xc',
            value: format(contourCentroidX),
            unit: 'мм',
            formula: hasAccountedHoles
              ? 'xc = (∫x ds) / u по активным участкам расчётного контура'
              : 'xc = Lx · Ly / (2u) = (a + h0) / 6; центр тяжести смещён к свободному торцу',
          },
          {
            label: 'Дополнительный момент от эксцентриситета силы по X',
            symbol: 'ΔMx',
            value: format(additionalMomentX),
            unit: 'тс·м',
            formula: 'ΔMx = F · xc / 1000; отдельно от введённого Mx',
          },
          ...(hasAccountedHoles
            ? [
                {
                  label: 'Эксцентриситет силы относительно центра тяжести контура по Y',
                  symbol: 'yc',
                  value: format(contourCentroidY),
                  unit: 'мм',
                  formula: 'yc = (∫y ds) / u по активным участкам расчётного контура',
                },
                {
                  label: 'Дополнительный момент от эксцентриситета силы по Y',
                  symbol: 'ΔMy',
                  value: format(additionalMomentY),
                  unit: 'тс·м',
                  formula: 'ΔMy = F · yc / 1000; отдельно от введённого My',
                },
              ]
            : []),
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
      formula: hasAccountedHoles
        ? 'Wb,x = [∫x² ds − u · xc²] / max|x − xc| по активным участкам'
        : isCircular
          ? 'Wb,x = Wb = π(D + h0)² / 4'
          : isWallEnd
            ? 'Wb,x = [L³ / 6 + 2L · xc² + L(L / 2 − xc)²] / (L / 2 + xc) = L² / 2, L = a + h0'
            : 'Wb,x = Ly · Lx + Lx² / 3',
    },
    {
      label: 'Момент сопротивления контура в направлении Y',
      symbol: 'Wb,y',
      value: format(concreteModulusY),
      unit: 'мм²',
      formula: hasAccountedHoles
        ? 'Wb,y = [∫y² ds − u · yc²] / max|y − yc| по активным участкам'
        : isCircular
          ? 'Wb,y = Wb = π(D + h0)² / 4'
          : isWallEnd
            ? 'Wb,y = L² + L² / 6 = 7L² / 6, L = a + h0'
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

  if (automaticSelectionResult?.requiredQsw !== undefined) {
    items.push({
      label: 'Минимально необходимая интенсивность поперечного армирования',
      symbol: 'qsw,req',
      value: format(nPerMmToKgfPerMm(automaticSelectionResult.requiredQsw)),
      unit: 'кгс/мм',
      formula: 'Определена из условий ηΣ ≤ 1 и ηM ≤ 0,5ηF с учётом нормативных ограничений вклада арматуры',
    })
  }

  if (automaticSelection) {
    items.push(
      {
        label: 'Подобранный диаметр поперечной арматуры',
        symbol: '⌀sw',
        value: format(automaticSelection.diameter),
        unit: 'мм',
        formula: `Класс арматуры: Rsw = ${format(mpaToKgfCm2(input.rsw))} кгс/см²`,
      },
      {
        label: 'Число учитываемых рядов в сечении',
        symbol: 'nуч',
        value: format(automaticSelection.accountedRows),
        unit: 'шт.',
        formula: 'Ряды в пределах h0 от грани площадки, но не ближе h0/3 к ней',
      },
      {
        label: 'Площадь учитываемых стержней в сечении',
        symbol: 'Asw',
        value: format(automaticSelection.asw),
        unit: 'мм²',
        formula: 'Asw = nуч · π⌀sw² / 4',
      },
      {
        label: 'Расстояние от грани площадки до первого ряда',
        symbol: 's0',
        value: format(automaticSelection.firstOffset),
        unit: 'мм',
        formula: 'h0/3 ≤ s0 ≤ h0/2',
      },
      {
        label: 'Шаг рядов нормально к контуру',
        symbol: 'sd',
        value: format(automaticSelection.radialSpacing),
        unit: 'мм',
        formula: 'sd ≤ min(h0/3; 300)',
      },
      {
        label: 'Шаг стержней вдоль контура',
        symbol: 'sw',
        value: format(automaticSelection.tangentialSpacing),
        unit: 'мм',
        formula: 'sw ≤ Lx/4 и sw ≤ Ly/4; для круглого контура принято sw ≤ Dк/4',
      },
      {
        label: 'Общее число рядов в зоне армирования',
        symbol: 'nряд',
        value: format(automaticSelection.rowOffsets.length),
        unit: 'шт.',
        formula: 'Включая ряды за пределами пирамиды продавливания, показанные незакрашенными',
      },
      {
        label: 'Принятая ширина зоны поперечного армирования',
        symbol: 'csw',
        value: format(automaticSelection.csw),
        unit: 'мм',
        formula: 'Принята не менее 1,5h0 и увеличена при необходимости до прохождения внешнего контура',
      },
    )
  }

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
        formula: holeAnalysis.outer && holeAnalysis.outer.excludedLength > EPSILON
          ? 'uout = Σ активных участков внешнего контура с учётом секторов касательных к отверстиям'
          : isCircular
            ? 'uout = π · Dout = π(D + 2csw + h0)'
            : isWallEnd
              ? 'uout = 3(a + 2csw + h0)'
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
        label: 'Предельный шаг нормально к контуру',
        symbol: manualTransverse ? 'sw,lim' : 'sd,lim',
        value: format(spacingLimit),
        unit: 'мм',
        formula: 'Принятая схема: шаг нормально к контуру ≤ min(h0 / 3; 300)',
      },
      ...(!manualTransverse
        ? [
            {
              label: 'Предельный шаг вдоль контура',
              symbol: 'sw,lim',
              value: format(tangentialSpacingLimit),
              unit: 'мм',
              formula: isCircular
                ? 'Для равномерного кругового размещения принято sw ≤ Dк/4'
                : 'По рисунку 8.13: sw ≤ Lx/4 и sw ≤ Ly/4',
            },
          ]
        : []),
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
    ? 'Область применения: торец пилона-стены по схеме A5 пособия. Параметр a — толщина стены; длина стены в расчёт контура не входит. Основной и внешний контуры открытые П-образные, без искусственного замыкания через продолжающуюся стену. Прямоугольные и круглые отверстия учитываются по разделу A4. Схему торца стены у края плиты (A6) и крестообразное расположение поперечной арматуры модуль не рассчитывает.'
    : `Область применения: плоская плита с внутренней ${isCircular ? 'круглой грузовой площадкой диаметром D' : 'прямоугольной грузовой площадкой a × b'}. Расчётный контур замкнутый, расположен на расстоянии 0,5h0 от грани грузовой площадки. Прямоугольные и круглые отверстия учитываются по разделу A4. Краевые и угловые площадки и крестообразное расположение поперечной арматуры модуль не рассчитывает.`
  const forceAndMomentsNote = isWallEnd
    ? `F должна быть определена по п. 8.1.46 за вычетом встречных сил. Введённые Mx и My учитываются в проверке по абсолютной величине. Дополнительный момент ΔMx = ${format(additionalMomentX)} тс·м от смещения центра тяжести открытого контура показан отдельно и автоматически не прибавлен к Mx; его необходимо учесть при определении вводимого момента с учётом знака и половины Mloc, чтобы избежать двойного учёта.`
    : 'Вводимые F, Mx и My должны быть уже определены по п. 8.1.46: F — за вычетом встречных сил в пределах основания пирамиды продавливания; моменты — с учётом половины Mloc и дополнительного момента от внецентренного приложения силы. Моменты вводятся по абсолютной величине в плоскостях XZ и YZ.'

  const notes = [
    applicationNote,
    forceAndMomentsNote,
    `Rbt = ${format(mpaToKgfCm2(rbt))} кгс/см² получено умножением табличного сопротивления на γb = ${format(input.gammaB)} по п. 6.1.12.`,
  ]

  if (holes.length > 0) {
    notes.push(
      `Отверстия проверены по разделу A4 и рис. 4.8 пособия: при минимальном зазоре между гранями площадки и отверстия gap < 6h = ${format(6 * input.slabThickness)} мм часть контура между двумя касательными из центра тяжести площадки исключается. При gap = 6h отверстие не учитывается. Здесь h — полная толщина плиты, не h0.`,
      'Сектора нескольких отверстий объединяются: общие части контура исключаются только один раз. Поэтому сумма индивидуальных исключённых длин в таблице может превышать фактическое уменьшение периметра. Для внешнего контура применены те же сектора и условия.',
    )
    if (hasAccountedHoles) {
      notes.push(
        `Из-за несимметрии активного контура его центр тяжести смещён: xc = ${format(contourCentroidX)} мм, yc = ${format(contourCentroidY)} мм. Дополнительные моменты ΔMx = ${format(additionalMomentX)} тс·м и ΔMy = ${format(additionalMomentY)} тс·м показаны отдельно и автоматически не прибавлены к введённым моментам; учтите их при определении исходных Mx и My с учётом знака, чтобы избежать двойного учёта.`,
      )
    }
  }

  if (!withTransverse) {
    if (automaticTransverse) {
      notes.push(
        concretePasses
          ? 'Проверка бетона без поперечной арматуры проходит, поэтому автоматический подбор не выполнялся и армирование по расчёту не назначается.'
          : `Поперечная арматура не назначена: ${automaticSelectionResult?.reason ?? 'автоматический подбор не дал допустимого решения'}.`,
      )
    } else {
      notes.push(
        'Поперечная арматура в расчёте не учитывается. Проверка выполнена по бетону согласно п. 8.1.47 и 8.1.49.',
      )
    }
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
      `Внешний контур проверен только на силу F по п. 8.1.47, как требует п. 8.1.48. Принята равномерная зона армирования шириной csw = ${format(selectedCsw!)} мм от грани грузовой площадки; расчётный контур расположен ещё на 0,5h0 снаружи этой зоны.`,
      manualTransverse
        ? `Проверены шаг sw ≤ min(h0/3; 300) = ${format(spacingLimit)} мм и ширина зоны csw ≥ 1,5h0 = ${format(minimumZoneWidth)} мм. Дополнительно необходимо обеспечить: ближайшие стержни на расстоянии от h0/3 до h0/2 от грузовой площадки, шаг параллельно сторонам контура не более 1/4 их длины и надёжную анкеровку поперечной арматуры.`
        : `Автоматически подобраны Ø${format(automaticSelection!.diameter)} мм, ${format(automaticSelection!.accountedRows)} учитываемых ряда, s0 = ${format(automaticSelection!.firstOffset)} мм, sd = ${format(automaticSelection!.radialSpacing)} мм и sw = ${format(automaticSelection!.tangentialSpacing)} мм. Asw — площадь учитываемых стержней в нормальном к контуру сечении; фактический шаг стержней по сторонам и дуге не превышает sw. Закрашенные и незакрашенные стержни на схеме различают учитываемую и дальнюю части зоны.`,
      'Необходимо обеспечить надёжную анкеровку поперечной арматуры. Увеличение шага до h0/2 допускается п. 10.3.17 только при рассмотрении наиболее невыгодного положения пирамиды продавливания и учёте лишь пересекающих её стержней; такая схема в модуле не реализована.',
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
      slabThickness: input.slabThickness,
      csw: selectedCsw,
      holes: holeResults,
      reinforcement: automaticSelection
        ? {
            diameter: automaticSelection.diameter,
            barArea: automaticSelection.barArea,
            asw: automaticSelection.asw,
            accountedRows: automaticSelection.accountedRows,
            firstOffset: automaticSelection.firstOffset,
            radialSpacing: automaticSelection.radialSpacing,
            tangentialSpacing: automaticSelection.tangentialSpacing,
            rowOffsets: automaticSelection.rowOffsets,
          }
        : undefined,
      ...(isCircular
        ? { shape: 'circle', diameter: input.columnDiameter }
        : isWallEnd
          ? {
              shape: 'wall-end',
              wallThickness: input.wallThickness,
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

const transverseClassVisibility = {
  fieldId: 'transverseReinforcement',
  value: [1, 2],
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
      id: 'slabThickness',
      label: 'Полная толщина плиты',
      symbol: 'h',
      unit: 'мм',
      defaultValue: 200,
      min: 1,
      max: 2000,
      step: 10,
      hint: 'Используется в условии учёта отверстий gap < 6h по разделу A4 пособия. Не заменяется рабочей высотой h0.',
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
      id: 'wallThickness',
      label: 'Толщина стены',
      symbol: 'a',
      unit: 'мм',
      defaultValue: 250,
      min: 1,
      max: 5000,
      step: 10,
      visibleIf: wallEndVisibility,
      hint: 'По рис. 4.9 (A5) оба размера открытого основного контура равны a + h0. Длина стены на расчёт не влияет и не задаётся.',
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
      defaultValue: 2,
      options: [
        { label: 'Подобрать, если бетон не проходит', value: 2 },
        { label: 'Не учитывать', value: 0 },
        { label: 'Задать вручную · равномерно по контуру', value: 1 },
      ],
      hint: 'В автоматическом режиме сначала проверяется бетон. При недостаточной прочности подбираются диаметр, число рядов, шаги и ширина зоны равномерного армирования.',
    },
    {
      id: 'rsw',
      label: 'Класс поперечной арматуры',
      symbol: 'Rsw',
      unit: '—',
      type: 'select',
      defaultValue: 280,
      options: transverseReinforcementOptions,
      visibleIf: transverseClassVisibility,
      hint: `Расчётное сопротивление по таблице 6.15; для всех классов Rsw не более ${format(mpaToKgfCm2(300))} кгс/см². Используется в ручном и автоматическом режимах.`,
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
