import { describe, expect, it } from 'vitest'
import { calculateSlabPunching } from '../modules/slab-punching'
import { analyzePunchingContours } from './punching-holes'
import type { PunchingContourInput } from './punching-holes'

const baseInput = {
  concrete: 1.05,
  gammaB: 1,
  slabThickness: 200,
  h0x: 180,
  h0y: 170,
  columnShape: 0,
  columnX: 400,
  columnY: 400,
  columnDiameter: 400,
  wallThickness: 250,
  force: 40,
  momentX: 0,
  momentY: 0,
  transverseReinforcement: 0,
  rsw: 280,
  asw: 402,
  sw: 50,
  csw: 300,
}

const rectangleContour: PunchingContourInput = {
  shape: 'rectangle',
  columnX: 400,
  columnY: 400,
  h0: 175,
  slabThickness: 200,
  csw: undefined,
  holes: [],
}

const circleHole = (x = 600, y = 0) => ({
  id: 'hole-1',
  shape: 'circle' as const,
  x,
  y,
  diameter: 100,
})

const withHole = (input = {}) => ({
  ...baseInput,
  ...input,
  holeCount: 1,
  hole1Shape: 1,
  hole1X: 600,
  hole1Y: 0,
  hole1Diameter: 100,
})

function numericValue(
  result: ReturnType<typeof calculateSlabPunching>,
  symbol: string,
) {
  const item = result.items.find((candidate) => candidate.symbol === symbol)
  if (!item) throw new Error(`Результат ${symbol} не найден`)
  return Number(item.value.replace(/\s/g, '').replace(',', '.'))
}

describe('геометрия учёта отверстий при продавливании', () => {
  it('совпадает с аналитическими характеристиками контуров без отверстий', () => {
    const rectangle = analyzePunchingContours(rectangleContour)
    expect(rectangle.main.perimeter).toBeCloseTo(2300, 8)
    expect(rectangle.main.modulusX).toBeCloseTo(440833.333333, 6)
    expect(rectangle.main.modulusY).toBeCloseTo(440833.333333, 6)

    const circle = analyzePunchingContours({
      ...rectangleContour,
      shape: 'circle',
      diameter: 400,
    })
    expect(circle.main.perimeter).toBeCloseTo(Math.PI * 575, 8)
    expect(circle.main.modulusX).toBeCloseTo(Math.PI * 575 ** 2 / 4, 6)

    const wall = analyzePunchingContours({
      ...rectangleContour,
      shape: 'wall-end',
      wallThickness: 250,
    })
    expect(wall.main.perimeter).toBe(1275)
    expect(wall.main.centroidX).toBeCloseTo(425 / 6, 8)
    expect(wall.main.modulusX).toBeCloseTo(425 ** 2 / 2, 8)
    expect(wall.main.modulusY).toBeCloseTo(7 * 425 ** 2 / 6, 8)
  })

  it('применяет строгое условие gap < 6h и сохраняет случай равенства без изменений', () => {
    const common = {
      ...baseInput,
      holeCount: 1,
      hole1Shape: 0,
      hole1X: 1450,
      hole1Y: 0,
      hole1Width: 100,
      hole1Height: 100,
    }
    const withoutHoles = calculateSlabPunching(baseInput)
    const atLimit = calculateSlabPunching(common)
    expect(atLimit.diagram?.holes?.[0]).toMatchObject({
      gap: 1200,
      influenceLimit: 1200,
      withinInfluence: false,
      accounted: false,
      status: 'Нет — расстояние ≥ 6h',
    })
    expect(atLimit.items).toEqual(withoutHoles.items)

    const belowLimit = calculateSlabPunching({
      ...common,
      hole1X: 1449.9,
    })
    expect(belowLimit.diagram?.holes?.[0].gap).toBeCloseTo(1199.9, 8)
    expect(belowLimit.diagram?.holes?.[0].accounted).toBe(true)
    expect(numericValue(belowLimit, 'u')).toBeLessThan(numericValue(withoutHoles, 'u'))
  })

  it('точно исключает дугу круглого контура между касательными к круглому отверстию', () => {
    const analysis = analyzePunchingContours({
      ...rectangleContour,
      shape: 'circle',
      diameter: 400,
      holes: [circleHole()],
    })
    const halfAngle = Math.asin(50 / 600)
    const expectedLength = 2 * (575 / 2) * halfAngle

    expect(analysis.holes[0].gap).toBe(350)
    expect(analysis.holes[0].accounted).toBe(true)
    expect(analysis.holes[0].excludedLength).toBeCloseTo(expectedLength, 8)
    expect(analysis.main.perimeter).toBeCloseTo(Math.PI * 575 - expectedLength, 8)
    expect(analysis.main.excludedLength).toBeCloseTo(expectedLength, 8)
  })

  it('строит сектор прямоугольного отверстия по крайним углам', () => {
    const analysis = analyzePunchingContours({
      ...rectangleContour,
      holes: [{
        id: 'hole-1',
        shape: 'rectangle',
        x: 600,
        y: 0,
        width: 100,
        height: 200,
      }],
    })
    const expectedLength = 2 * (575 / 2) * (100 / 550)

    expect(analysis.holes[0].gap).toBe(350)
    expect(analysis.holes[0].accounted).toBe(true)
    expect(analysis.holes[0].excludedLength).toBeCloseTo(expectedLength, 8)
    expect(analysis.main.perimeter).toBeCloseTo(2300 - expectedLength, 8)
  })

  it('не вычитает дважды общую часть пересекающихся секторов', () => {
    const analysis = analyzePunchingContours({
      ...rectangleContour,
      shape: 'circle',
      diameter: 400,
      holes: [
        circleHole(600, 0),
        { ...circleHole(800, 0), id: 'hole-2' },
      ],
    })
    const individualSum = analysis.holes.reduce(
      (sum, hole) => sum + hole.excludedLength,
      0,
    )

    expect(analysis.holes.every((hole) => hole.accounted)).toBe(true)
    expect(analysis.main.excludedLength).toBeGreaterThan(0)
    expect(analysis.main.excludedLength).toBeLessThan(individualSum)
    expect(analysis.main.perimeter).toBeCloseTo(
      analysis.main.totalPerimeter - analysis.main.excludedLength,
      8,
    )
  })

  it('не назначает учёт, если сектор не пересекает открытый контур стены', () => {
    const analysis = analyzePunchingContours({
      ...rectangleContour,
      shape: 'wall-end',
      wallThickness: 250,
      holes: [circleHole(-500, 0)],
    })

    expect(analysis.holes[0].withinInfluence).toBe(true)
    expect(analysis.holes[0].accounted).toBe(false)
    expect(analysis.holes[0].excludedLength).toBe(0)
    expect(analysis.holes[0].status).toBe('Нет — сектор вне основного контура')
    expect(analysis.main.perimeter).toBe(1275)
  })

  it('учитывает отверстие у открытого контура стены и смещает центр тяжести', () => {
    const analysis = analyzePunchingContours({
      ...rectangleContour,
      shape: 'wall-end',
      wallThickness: 250,
      holes: [circleHole(500, 0)],
    })

    expect(analysis.holes[0].accounted).toBe(true)
    expect(analysis.main.perimeter).toBeLessThan(1275)
    expect(analysis.main.centroidY).toBeCloseTo(0, 8)
    expect(analysis.main.modulusX).toBeGreaterThan(0)
    expect(analysis.main.modulusY).toBeGreaterThan(0)
  })

  it('отклоняет пересечение отверстия с площадкой и с другим отверстием', () => {
    expect(() => analyzePunchingContours({
      ...rectangleContour,
      holes: [circleHole(0, 0)],
    })).toThrow('пересекает грузовую площадку')

    expect(() => analyzePunchingContours({
      ...rectangleContour,
      holes: [circleHole(), { ...circleHole(620, 0), id: 'hole-2' }],
    })).toThrow('пересекает отверстие 1')
  })
})

describe('учёт отверстий в расчёте и армировании', () => {
  it('уменьшает периметр, площадь сечения и несущую способность бетона', () => {
    const plain = calculateSlabPunching(baseInput)
    const withAccountedHole = calculateSlabPunching(withHole())

    expect(withAccountedHole.diagram?.holes?.[0].accounted).toBe(true)
    expect(numericValue(withAccountedHole, 'u')).toBeLessThan(numericValue(plain, 'u'))
    expect(numericValue(withAccountedHole, 'Ab')).toBeLessThan(numericValue(plain, 'Ab'))
    expect(numericValue(withAccountedHole, 'Fb,ult')).toBeLessThan(numericValue(plain, 'Fb,ult'))
    expect(withAccountedHole.items.find((item) => item.symbol === 'u')?.formula).toContain('касательными')
  })

  it('пересчитывает внешний контур при ручном армировании', () => {
    const result = calculateSlabPunching(withHole({ transverseReinforcement: 1 }))
    const plain = calculateSlabPunching({
      ...baseInput,
      transverseReinforcement: 1,
    })

    expect(result.diagram?.holes?.[0].outerExcludedLength).toBeGreaterThan(0)
    expect(numericValue(result, 'uout')).toBeLessThan(numericValue(plain, 'uout'))
    expect(numericValue(result, 'Fb,ult,out')).toBeLessThan(numericValue(plain, 'Fb,ult,out'))
    expect(result.diagram?.slabThickness).toBe(200)
  })

  it('сохраняет работоспособность автоподбора с учитываемым отверстием', () => {
    const result = calculateSlabPunching(withHole({
      force: 70,
      transverseReinforcement: 2,
    }))

    expect(result.diagram?.reinforcement).toBeDefined()
    expect(result.diagram?.csw).toBeGreaterThanOrEqual(1.5 * 175)
    expect(result.diagram?.holes?.[0].accounted).toBe(true)
    expect(result.diagram?.holes?.[0].outerExcludedLength).toBeGreaterThanOrEqual(0)
    expect(numericValue(result, 'ηΣ')).toBeLessThanOrEqual(1)
    expect(numericValue(result, 'ηout')).toBeLessThanOrEqual(1)
  })

  it('возвращает таблицу с учитываемым и неучитываемым отверстиями', () => {
    const result = calculateSlabPunching({
      ...withHole(),
      holeCount: 2,
      hole2Shape: 0,
      hole2X: 1450,
      hole2Y: 0,
      hole2Width: 100,
      hole2Height: 100,
    })

    expect(result.diagram?.holes).toHaveLength(2)
    expect(result.diagram?.holes?.map((hole) => hole.accounted)).toEqual([true, false])
    expect(result.diagram?.holes?.map((hole) => hole.status)).toEqual([
      'Да — часть контура исключена',
      'Нет — расстояние ≥ 6h',
    ])
  })
})
