import { describe, expect, it } from 'vitest'
import { mpaToKgfCm2 } from './units'

describe('пересчёт в техническую систему единиц', () => {
  it('использует стандартное соотношение 1 кгс = 9,80665 Н', () => {
    expect(mpaToKgfCm2(0.0980665)).toBe(1)
    expect(mpaToKgfCm2(0.980665)).toBe(10)
  })
})
