import { describe, expect, it } from 'vitest'
import { getPunchingPlanGeometry } from '../../lib/punching-plan'
import { calculateSlabPunching, slabPunchingModule } from './index'

const baseInput = {
  concrete: 1.05,
  gammaB: 1,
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

function numericValue(
  result: ReturnType<typeof calculateSlabPunching>,
  symbol: string,
) {
  const item = result.items.find((candidate) => candidate.symbol === symbol)
  if (!item) throw new Error(`Результат ${symbol} не найден`)
  return Number(item.value.replace(/\s/g, '').replace(',', '.'))
}

describe('расчёт внутренней прямоугольной площадки на продавливание', () => {
  it('рассчитывает базовый контур и несущую способность бетона', () => {
    const result = calculateSlabPunching(baseInput)

    expect(numericValue(result, 'h0')).toBe(175)
    expect(numericValue(result, 'u')).toBe(2300)
    expect(numericValue(result, 'Ab')).toBe(402500)
    expect(numericValue(result, 'Fb,ult')).toBeCloseTo(43.1, 2)
    expect(numericValue(result, 'Wb,x')).toBeCloseTo(440833.33, 2)
    expect(numericValue(result, 'Mb,x,ult')).toBeCloseTo(8.26, 2)
    expect(numericValue(result, 'Fult')).toBeCloseTo(43.1, 2)
    expect(numericValue(result, 'ηΣ')).toBeCloseTo(0.928, 3)
    expect(result.items.find((item) => item.symbol === 'Rbt')?.unit).toBe(
      'кгс/см²',
    )
    expect(result.items.find((item) => item.symbol === 'Fult')?.unit).toBe('тс')
    expect(result.items.find((item) => item.symbol === 'Mb,x,ult')?.unit).toBe(
      'тс·м',
    )
    expect(result.summary).toContain('обеспечена')
  })

  it('независимо проверяет моменты сопротивления прямоугольного контура', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      h0x: 200,
      h0y: 200,
      columnX: 300,
      columnY: 500,
      force: 10,
    })

    // Lx = 500, Ly = 700. Интегрирование x² по контуру даёт
    // Ibx = 2 · 700 · 250² + 2 · 500³ / 12 = 108 333 333,33 мм³;
    // Wbx = Ibx / 250 = 433 333,33 мм². Аналогично для Y.
    expect(numericValue(result, 'Wb,x')).toBeCloseTo(433333.33, 2)
    expect(numericValue(result, 'Wb,y')).toBeCloseTo(513333.33, 2)
    expect(numericValue(result, 'Mb,x,ult')).toBeCloseTo(9.28, 2)
    expect(numericValue(result, 'Mb,y,ult')).toBeCloseTo(10.99, 2)
  })

  it('учитывает два момента и выполняет оба нормативных условия', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      force: 30,
      momentX: 1,
      momentY: 0.5,
    })

    expect(numericValue(result, 'ηF')).toBeCloseTo(0.696, 3)
    expect(numericValue(result, 'ηM')).toBeCloseTo(0.182, 3)
    expect(numericValue(result, '0,5ηF')).toBeCloseTo(0.348, 3)
    expect(numericValue(result, 'ηΣ')).toBeCloseTo(0.878, 3)
    expect(result.summary).toContain('обеспечена')
  })

  it('выявляет нарушение ограничения по моментам даже при ηΣ ≤ 1', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      force: 10,
      momentX: 2,
    })

    expect(numericValue(result, 'ηΣ')).toBeLessThan(1)
    expect(numericValue(result, 'ηM')).toBeGreaterThan(
      numericValue(result, '0,5ηF'),
    )
    expect(result.summary).toContain('ηM > 0,5ηF')
    expect(result.summary).toContain('Проверка не пройдена')
  })

  it('не учитывает слабую поперечную арматуру при Fsw < 0,25Fb', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      transverseReinforcement: 1,
      asw: 5,
    })

    expect(numericValue(result, 'Fsw,ult,расч')).toBeCloseTo(5.25, 2)
    expect(numericValue(result, 'Fsw,ult')).toBe(0)
    expect(numericValue(result, 'Fult')).toBeCloseTo(43.1, 2)
    expect(numericValue(result, 'Fb,ult,out')).toBeCloseTo(88.07, 2)
    expect(result.notes?.join(' ')).toContain('не учитывается')
  })

  it('ограничивает вклад арматуры удвоенной несущей способностью бетона', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      transverseReinforcement: 1,
    })

    expect(numericValue(result, 'qsw')).toBeCloseTo(229.56, 2)
    expect(numericValue(result, 'Fsw,ult,расч')).toBeCloseTo(422.39, 2)
    expect(numericValue(result, 'Fsw,ult')).toBeCloseTo(43.1, 2)
    expect(numericValue(result, 'Fult')).toBeCloseTo(86.19, 2)
    expect(numericValue(result, 'Mx,ult')).toBeCloseTo(16.52, 2)
    expect(numericValue(result, 'ηout')).toBeCloseTo(0.454, 3)
    expect(result.items.find((item) => item.symbol === 'qsw')?.unit).toBe(
      'кгс/мм',
    )
    expect(result.summary).toContain('обеспечена')
  })

  it('выявляет продавливание за границей зоны армирования', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      force: 84,
      transverseReinforcement: 1,
      csw: 262.5,
    })

    expect(numericValue(result, 'ηΣ')).toBeCloseTo(0.975, 3)
    expect(numericValue(result, 'Fb,ult,out')).toBeCloseTo(82.44, 2)
    expect(numericValue(result, 'ηout')).toBeCloseTo(1.019, 3)
    expect(result.summary).toContain('за границей поперечного армирования')
  })

  it('проверяет шаг и ширину зоны поперечного армирования', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      transverseReinforcement: 1,
      sw: 60,
      csw: 250,
    })

    expect(numericValue(result, 'sw,lim')).toBeCloseTo(58.33, 2)
    expect(numericValue(result, 'csw,min')).toBeCloseTo(262.5, 2)
    expect(result.summary).toContain('п. 10.3.17')
  })
})


describe('расчёт внутренней круглой площадки на продавливание', () => {
  const circularInput = {
    ...baseInput,
    columnShape: 1,
    columnDiameter: 400,
  }

  it('рассчитывает круглый контур и одинаковые моменты сопротивления по осям', () => {
    const result = calculateSlabPunching(circularInput)

    expect(numericValue(result, 'Dк')).toBe(575)
    expect(numericValue(result, 'u')).toBeCloseTo(1806.42, 2)
    expect(numericValue(result, 'Ab')).toBeCloseTo(316122.76, 2)
    expect(numericValue(result, 'Fb,ult')).toBeCloseTo(33.85, 2)
    expect(numericValue(result, 'Wb,x')).toBeCloseTo(259672.27, 2)
    expect(numericValue(result, 'Wb,y')).toBeCloseTo(259672.27, 2)
    expect(numericValue(result, 'Mb,x,ult')).toBeCloseTo(4.87, 2)
    expect(numericValue(result, 'Mb,y,ult')).toBeCloseTo(4.87, 2)
    expect(result.items.find((item) => item.symbol === 'u')?.formula).toContain(
      'π(D + h0)',
    )
    expect(result.items.find((item) => item.symbol === 'Lx')).toBeUndefined()
    expect(result.diagram).toEqual({
      kind: 'punching-plan',
      shape: 'circle',
      diameter: 400,
      h0: 175,
      csw: undefined,
    })
  })

  it('рассчитывает круглый внешний контур с учётом поперечной арматуры', () => {
    const result = calculateSlabPunching({
      ...circularInput,
      transverseReinforcement: 1,
    })

    expect(numericValue(result, 'Fsw,ult,расч')).toBeCloseTo(331.74, 2)
    expect(numericValue(result, 'uout')).toBeCloseTo(3691.37, 2)
    expect(numericValue(result, 'Fb,ult,out')).toBeCloseTo(69.17, 2)
    expect(numericValue(result, 'Fult')).toBeCloseTo(67.69, 2)
    expect(numericValue(result, 'ηΣ')).toBeCloseTo(0.591, 3)
    expect(numericValue(result, 'ηout')).toBeCloseTo(0.578, 3)
    expect(result.items.find((item) => item.symbol === 'uout')?.formula).toContain(
      'π(D + 2csw + h0)',
    )
    expect(result.diagram).toMatchObject({
      kind: 'punching-plan',
      shape: 'circle',
      diameter: 400,
      h0: 175,
      csw: 300,
    })
  })

  it('переключает размеры площадки в зависимости от выбранной формы', () => {
    const fields = slabPunchingModule.fields

    expect(fields.find((field) => field.id === 'columnShape')?.options).toEqual([
      { label: 'Прямоугольная колонна', value: 0 },
      { label: 'Круглая колонна', value: 1 },
      { label: 'Торец пилона-стены', value: 2 },
    ])
    expect(fields.find((field) => field.id === 'columnX')?.visibleIf).toEqual({
      fieldId: 'columnShape',
      value: 0,
    })
    expect(fields.find((field) => field.id === 'columnY')?.visibleIf).toEqual({
      fieldId: 'columnShape',
      value: 0,
    })
    expect(fields.find((field) => field.id === 'columnDiameter')?.visibleIf).toEqual({
      fieldId: 'columnShape',
      value: 1,
    })
    expect(fields.find((field) => field.id === 'wallLength')).toBeUndefined()
    expect(fields.find((field) => field.id === 'wallThickness')?.visibleIf).toEqual({
      fieldId: 'columnShape',
      value: 2,
    })
  })
})


describe('расчёт торца пилона-стены на продавливание', () => {
  const wallEndInput = {
    ...baseInput,
    columnShape: 2,
    wallThickness: 250,
  }

  it('рассчитывает контур по толщине стены без учёта её длины', () => {
    const result = calculateSlabPunching(wallEndInput)

    // По рис. 4.9 (A5): Lx = Ly = L = a + h0 = 425 мм,
    // u = 3L, xc = L / 6, Wb,x = L² / 2, Wb,y = 7L² / 6.
    expect(numericValue(result, 'Lx')).toBe(425)
    expect(numericValue(result, 'Ly')).toBe(425)
    expect(numericValue(result, 'u')).toBe(1275)
    expect(numericValue(result, 'Ab')).toBe(223125)
    expect(numericValue(result, 'Fb,ult')).toBeCloseTo(23.89, 2)
    expect(numericValue(result, 'xc')).toBeCloseTo(70.83, 2)
    expect(numericValue(result, 'ΔMx')).toBeCloseTo(2.83, 2)
    expect(numericValue(result, 'Wb,x')).toBeCloseTo(90312.5, 2)
    expect(numericValue(result, 'Wb,y')).toBeCloseTo(210729.17, 2)
    expect(numericValue(result, 'Mb,x,ult')).toBeCloseTo(1.69, 2)
    expect(numericValue(result, 'Mb,y,ult')).toBeCloseTo(3.95, 2)
    expect(numericValue(result, 'ηM')).toBe(0)
    expect(result.items.find((item) => item.symbol === 'u')?.formula).toContain(
      '3(a + h0)',
    )
    expect(result.items.find((item) => item.symbol === 'Ly')?.formula).toContain(
      'a + h0',
    )
    expect(result.notes?.join(' ')).toContain('длина стены в расчёт контура не входит')
    expect(result.diagram).toEqual({
      kind: 'punching-plan',
      shape: 'wall-end',
      wallThickness: 250,
      h0: 175,
      csw: undefined,
    })

    const geometry = getPunchingPlanGeometry(result.diagram!)
    expect(geometry.column).toMatchObject({ width: 250, height: 250 })
    expect(geometry.main).toMatchObject({ width: 425, height: 425 })
    expect(geometry.centroidX).toBeCloseTo(70.8333333333, 8)
    expect(geometry.outer).toBeUndefined()
  })

  it('не использует прежний параметр длины стены', () => {
    const shortWall = calculateSlabPunching({
      ...wallEndInput,
      wallLength: 800,
    })
    const longWall = calculateSlabPunching({
      ...wallEndInput,
      wallLength: 5000,
    })

    expect(longWall).toEqual(shortWall)
  })

  it('сохраняет ограничения арматуры и рассчитывает внешний открытый контур', () => {
    const result = calculateSlabPunching({
      ...wallEndInput,
      transverseReinforcement: 1,
    })

    expect(numericValue(result, 'Fsw,ult')).toBeCloseTo(23.89, 2)
    expect(numericValue(result, 'Fult')).toBeCloseTo(47.78, 2)
    expect(numericValue(result, 'uout')).toBe(3075)
    expect(numericValue(result, 'Fb,ult,out')).toBeCloseTo(57.62, 2)
    expect(numericValue(result, 'ηΣ')).toBeCloseTo(0.837, 3)
    expect(numericValue(result, 'ηout')).toBeCloseTo(0.694, 3)
    expect(result.items.find((item) => item.symbol === 'uout')?.formula).toContain(
      '3(a + 2csw + h0)',
    )
    expect(result.diagram).toMatchObject({
      kind: 'punching-plan',
      shape: 'wall-end',
      wallThickness: 250,
      h0: 175,
      csw: 300,
    })

    const geometry = getPunchingPlanGeometry(result.diagram!)
    expect(geometry.zone).toMatchObject({ width: 850, height: 850 })
    expect(geometry.outer).toMatchObject({ width: 1025, height: 1025 })
    expect(geometry.maxWidth).toBe(1025)
    expect(geometry.maxHeight).toBe(1025)
  })
})
