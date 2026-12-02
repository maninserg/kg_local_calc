import { describe, expect, it } from 'vitest'
import { calculateRebarAnchorage } from './index'

const baseInput = {
  reinforcement: 400,
  concrete: 1.05,
  diameter: 16,
  stressState: 1,
  areaRatio: 1,
  gammaB: 1,
}

function numericValue(
  result: ReturnType<typeof calculateRebarAnchorage>,
  symbol: string,
) {
  const item = result.items.find((candidate) => candidate.symbol === symbol)
  if (!item) throw new Error(`Результат ${symbol} не найден`)
  return Number(item.value.replace(/\s/g, '').replace(',', '.'))
}

describe('расчёт прямой анкеровки ненапрягаемой арматуры', () => {
  it('рассчитывает базовый пример А400, В25, d16, растяжение', () => {
    const result = calculateRebarAnchorage(baseInput)

    expect(numericValue(result, 'As')).toBeCloseTo(201.06, 2)
    expect(numericValue(result, 'us')).toBeCloseTo(50.27, 2)
    expect(numericValue(result, 'Rbond')).toBeCloseTo(26.77, 2)
    expect(result.items.find((item) => item.symbol === 'Rbt')?.unit).toBe(
      'кгс/см²',
    )
    expect(result.items.find((item) => item.symbol === 'Rbond')?.unit).toBe(
      'кгс/см²',
    )
    expect(numericValue(result, 'l₀,an')).toBeCloseTo(533.33, 2)
    expect(numericValue(result, 'lan,расч')).toBeCloseTo(533.33, 2)
    expect(numericValue(result, 'lan')).toBeCloseTo(533.33, 2)
    expect(result.summary).toContain('расчёт по формуле (10.3)')
  })

  it('учитывает сжатие и отношение площадей арматуры', () => {
    const result = calculateRebarAnchorage({
      ...baseInput,
      reinforcement: 500,
      concrete: 0.9,
      diameter: 20,
      stressState: 0.75,
      areaRatio: 0.8,
    })

    expect(numericValue(result, 'Rbond')).toBeCloseTo(22.94, 2)
    expect(numericValue(result, 'l₀,an')).toBeCloseTo(966.67, 2)
    expect(numericValue(result, 'lan,расч')).toBeCloseTo(580, 2)
    expect(numericValue(result, 'lan')).toBeCloseTo(580, 2)
  })

  it('принимает абсолютный минимум 200 мм при малой расчётной длине', () => {
    const result = calculateRebarAnchorage({
      ...baseInput,
      concrete: 1.15,
      diameter: 12,
      areaRatio: 0.1,
    })

    expect(numericValue(result, 'l₀,an')).toBeCloseTo(365.22, 2)
    expect(numericValue(result, 'lan,расч')).toBeCloseTo(36.52, 2)
    expect(numericValue(result, '15ds')).toBe(180)
    expect(numericValue(result, '0,3l₀,an')).toBeCloseTo(109.57, 2)
    expect(numericValue(result, 'lan')).toBe(200)
    expect(result.summary).toContain('Управляющее условие: 200 мм')
  })

  it('применяет η₂ = 0,9 для d40 и коэффициент условий работы бетона', () => {
    const result = calculateRebarAnchorage({
      ...baseInput,
      reinforcement: 600,
      concrete: 1.4,
      diameter: 40,
      gammaB: 0.9,
    })

    expect(numericValue(result, 'η₂')).toBe(0.9)
    expect(numericValue(result, 'Rbt')).toBeCloseTo(12.85, 2)
    expect(numericValue(result, 'Rbond')).toBeCloseTo(28.91, 2)
    expect(numericValue(result, 'l₀,an')).toBeCloseTo(1834.22, 2)
    expect(numericValue(result, 'lan')).toBeCloseTo(1834.22, 2)
  })

  it('использует η₁ = 2,0 для холоднодеформированной арматуры', () => {
    const result = calculateRebarAnchorage({
      ...baseInput,
      reinforcement: 1501,
      concrete: 0.75,
      diameter: 32,
    })

    expect(numericValue(result, 'η₁')).toBe(2)
    expect(numericValue(result, 'η₂')).toBe(1)
    expect(numericValue(result, 'Rbond')).toBeCloseTo(15.3, 2)
    expect(numericValue(result, 'l₀,an')).toBeCloseTo(2213.33, 2)
  })
})
