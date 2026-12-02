import { describe, expect, it } from 'vitest'
import { sectionGeometryModule } from './index'

const normalizeSpace = (value: string) => value.replace(/\s/g, ' ')

describe('геометрия прямоугольного сечения', () => {
  it('рассчитывает характеристики сечения 300 × 500 мм', () => {
    const result = sectionGeometryModule.calculate({ b: 300, h: 500 })
    const values = result.items.map((item) => normalizeSpace(item.value))

    expect(values).toEqual(['1 500', '312 500', '12 500', '14,43'])
  })

  it('сохраняет размерность результатов при других пропорциях', () => {
    const result = sectionGeometryModule.calculate({ b: 200, h: 400 })
    const values = result.items.map((item) => normalizeSpace(item.value))

    expect(values).toEqual(['800', '106 666,67', '5 333,33', '11,55'])
  })
})
