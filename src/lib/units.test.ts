import { describe, expect, it } from 'vitest'
import {
  knmToTfm,
  knToTf,
  mpaToKgfCm2,
  nPerMmToKgfPerMm,
  tfmToKnm,
  tfToKn,
} from './units'

describe('пересчёт в техническую систему единиц', () => {
  it('использует стандартное соотношение 1 кгс = 9,80665 Н', () => {
    expect(tfToKn(1)).toBe(9.80665)
    expect(knToTf(9.80665)).toBe(1)
    expect(knmToTfm(9.80665)).toBe(1)
    expect(tfmToKnm(1)).toBe(9.80665)
    expect(mpaToKgfCm2(0.0980665)).toBe(1)
    expect(mpaToKgfCm2(0.980665)).toBe(10)
    expect(nPerMmToKgfPerMm(9.80665)).toBe(1)
  })
})
