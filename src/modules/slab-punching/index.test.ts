import { describe, expect, it } from 'vitest'
import { calculateSlabPunching } from './index'

const baseInput = {
  concrete: 1.05,
  gammaB: 1,
  h0x: 180,
  h0y: 170,
  columnX: 400,
  columnY: 400,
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
