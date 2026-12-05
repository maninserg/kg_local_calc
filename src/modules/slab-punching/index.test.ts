import { describe, expect, it } from 'vitest'
import {
  getPunchingPlanGeometry,
  getPunchingReinforcementBars,
} from '../../lib/punching-plan'
import { calculateSlabPunching, slabPunchingModule } from './index'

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
      slabThickness: 200,
      holes: [],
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
      slabThickness: 200,
      holes: [],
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
    expect(geometry.accounted).toMatchObject({ width: 600, height: 600 })
    expect(geometry.zone).toMatchObject({ width: 850, height: 850 })
    expect(geometry.outer).toMatchObject({ width: 1025, height: 1025 })
    expect(geometry.maxWidth).toBe(1025)
    expect(geometry.maxHeight).toBe(1025)
  })
})


describe('автоматический подбор поперечной арматуры', () => {
  it('не назначает арматуру, если проверки бетона проходят', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      transverseReinforcement: 2,
    })

    expect(result.summary).toContain('подбор не требуется')
    expect(result.diagram?.reinforcement).toBeUndefined()
    expect(result.diagram?.csw).toBeUndefined()
    expect(numericValue(result, 'ηΣ,0')).toBeCloseTo(
      numericValue(result, 'ηΣ'),
      6,
    )
    expect(numericValue(result, 'Fult')).toBeCloseTo(
      numericValue(result, 'Fb,ult'),
      6,
    )
  })

  it('подбирает диаметр, ряды, шаги и зону для прямоугольной площадки', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      force: 70,
      transverseReinforcement: 2,
    })
    const reinforcement = result.diagram?.reinforcement

    expect(result.summary).toContain('Подобрана арматура')
    expect(reinforcement).toBeDefined()
    expect(reinforcement!.diameter).toBeGreaterThanOrEqual(6)
    expect(reinforcement!.accountedRows).toBeGreaterThanOrEqual(1)
    expect(reinforcement!.asw).toBeCloseTo(
      reinforcement!.accountedRows * reinforcement!.barArea,
      8,
    )
    expect(reinforcement!.firstOffset).toBeGreaterThanOrEqual(175 / 3)
    expect(reinforcement!.firstOffset).toBeLessThanOrEqual(175 / 2)
    expect(reinforcement!.radialSpacing).toBeLessThanOrEqual(175 / 3)
    expect(reinforcement!.tangentialSpacing).toBeLessThanOrEqual(575 / 4)
    expect(reinforcement!.rowOffsets.at(-1)!).toBeLessThanOrEqual(
      result.diagram!.csw!,
    )
    expect(result.diagram!.csw!).toBeGreaterThanOrEqual(1.5 * 175)
    expect(getPunchingPlanGeometry(result.diagram!).accounted).toMatchObject({
      width: 750,
      height: 750,
    })
    expect(numericValue(result, 'ηΣ')).toBeLessThanOrEqual(1)
    expect(numericValue(result, 'ηout')).toBeLessThanOrEqual(1)
    expect(numericValue(result, 'Fsw,ult,расч')).toBeGreaterThanOrEqual(
      0.25 * numericValue(result, 'Fb,ult'),
    )
  })

  it('учитывает совместное действие силы и двух моментов при подборе', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      force: 55,
      momentX: 3,
      momentY: 2,
      transverseReinforcement: 2,
    })

    expect(result.diagram?.reinforcement).toBeDefined()
    expect(numericValue(result, 'ηΣ')).toBeLessThanOrEqual(1)
    expect(numericValue(result, 'ηM')).toBeLessThanOrEqual(
      numericValue(result, '0,5ηF'),
    )
    expect(numericValue(result, 'qsw')).toBeGreaterThanOrEqual(
      numericValue(result, 'qsw,req'),
    )
  })

  it('подбирает арматуру и координаты стержней для круглой площадки', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      columnShape: 1,
      force: 60,
      transverseReinforcement: 2,
    })
    const reinforcement = result.diagram?.reinforcement

    expect(result.summary).toContain('Подобрана арматура')
    expect(reinforcement).toBeDefined()
    expect(numericValue(result, 'ηΣ')).toBeLessThanOrEqual(1)
    expect(numericValue(result, 'ηout')).toBeLessThanOrEqual(1)
    expect(getPunchingPlanGeometry(result.diagram!).accounted).toMatchObject({
      width: 750,
      height: 750,
    })

    const bars = getPunchingReinforcementBars(result.diagram!)
    expect(bars.length).toBeGreaterThan(0)
    for (const bar of bars) {
      const expectedRadius =
        400 / 2 + reinforcement!.rowOffsets[bar.row]
      expect(Math.hypot(bar.x, bar.y)).toBeCloseTo(expectedRadius, 8)
      expect(bar.accounted).toBe(
        reinforcement!.rowOffsets[bar.row] <= 175,
      )
    }
  })

  it('подбирает арматуру для открытого контура торца стены', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      columnShape: 2,
      transverseReinforcement: 2,
    })
    const reinforcement = result.diagram?.reinforcement

    expect(result.summary).toContain('Подобрана арматура')
    expect(reinforcement).toBeDefined()
    expect(numericValue(result, 'ηΣ')).toBeLessThanOrEqual(1)
    expect(numericValue(result, 'ηout')).toBeLessThanOrEqual(1)

    const bars = getPunchingReinforcementBars(result.diagram!)
    expect(getPunchingPlanGeometry(result.diagram!).accounted).toMatchObject({
      width: 600,
      height: 600,
    })
    expect(new Set(bars.map((bar) => bar.row))).toEqual(
      new Set(reinforcement!.rowOffsets.map((_, index) => index)),
    )
    expect(bars.some((bar) => !bar.accounted)).toBe(true)
  })

  it('сообщает, если предельный вклад арматуры не обеспечивает прочность', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      force: 90,
      transverseReinforcement: 2,
    })

    expect(result.diagram?.reinforcement).toBeUndefined()
    expect(result.summary).toContain('Автоматический подбор не выполнен')
    expect(result.summary).toContain('предельно допустимый вклад')
    expect(result.notes?.join(' ')).toContain('необходимо изменить')
  })

  it('размещает стержни на всех рядах прямоугольного контура с заданным шагом', () => {
    const result = calculateSlabPunching({
      ...baseInput,
      force: 70,
      transverseReinforcement: 2,
    })
    const reinforcement = result.diagram!.reinforcement!
    const bars = getPunchingReinforcementBars(result.diagram!)

    for (let row = 0; row < reinforcement.rowOffsets.length; row += 1) {
      const rowBars = bars.filter((bar) => bar.row === row)
      const offset = reinforcement.rowOffsets[row]
      expect(rowBars.length).toBeGreaterThanOrEqual(12)
      expect(
        rowBars.every(
          (bar) =>
            Math.abs(Math.abs(bar.x) - (200 + offset)) < 1e-8 ||
            Math.abs(Math.abs(bar.y) - (200 + offset)) < 1e-8,
        ),
      ).toBe(true)
      expect(rowBars.every((bar) => bar.accounted === (offset <= 175))).toBe(
        true,
      )
    }
  })

  it('показывает класс арматуры в автоматическом и ручном режимах', () => {
    const mode = slabPunchingModule.fields.find(
      (field) => field.id === 'transverseReinforcement',
    )
    const reinforcementClass = slabPunchingModule.fields.find(
      (field) => field.id === 'rsw',
    )

    expect(mode?.defaultValue).toBe(2)
    expect(mode?.options?.[0].value).toBe(2)
    expect(reinforcementClass?.visibleIf?.value).toEqual([1, 2])
  })
})
