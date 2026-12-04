import { describe, expect, it } from 'vitest'
import { calculationModules, getModuleById } from '../registry'
import type { ModuleInput } from '../types'
import {
  calculatePunchingModule,
  punchingInputFromModule,
  punchingShearModule,
} from './index'
import {
  DEFAULT_CALCULATION_INPUT,
  calculatePunching,
  forceFromTf,
} from './engine/punching'

const defaultModuleInput = (): ModuleInput => Object.fromEntries(
  punchingShearModule.fields.map((field) => [field.id, field.defaultValue]),
)

describe('модуль продавливания', () => {
  it('зарегистрирован рядом с существующими модулями', () => {
    expect(getModuleById('punching-shear')).toBe(punchingShearModule)
    expect(calculationModules.map((module) => module.id)).toEqual([
      'rebar-anchorage',
      'section-geometry',
      'punching-shear',
    ])
    expect(punchingShearModule.Workspace).toBeDefined()
  })

  it('преобразует стандартные поля в исходные данные расчёта', () => {
    const moduleInput = {
      ...defaultModuleInput(),
      columnShape: 2,
      force: 125,
      momentX: 12.5,
      momentY: 7.5,
      hasTransverse: 1,
      steelClass: 400,
    }
    const input = punchingInputFromModule(moduleInput)

    expect(input.columnShape).toBe('pylonEnd')
    expect(input.force).toBeCloseTo(forceFromTf(125), 10)
    expect(input.momentX).toBeCloseTo(12.5 * 9.80665, 10)
    expect(input.momentY).toBeCloseTo(7.5 * 9.80665, 10)
    expect(input.hasTransverse).toBe(true)
    expect(input.steelClass).toBe('A400')
    expect(input.openings).toEqual([])
  })

  it('возвращает стандартный результат, согласованный с ядром', () => {
    const moduleInput = defaultModuleInput()
    const source = punchingInputFromModule(moduleInput)
    const coreResult = calculatePunching(source)
    const result = calculatePunchingModule(moduleInput)

    expect(source).toEqual({
      ...DEFAULT_CALCULATION_INPUT,
      force: forceFromTf(moduleInput.force),
      momentX: moduleInput.momentX * 9.80665,
      momentY: moduleInput.momentY * 9.80665,
      openings: [],
    })
    expect(result.title).toBe(
      coreResult.pass
        ? 'Прочность на продавливание обеспечена'
        : 'Прочность на продавливание не обеспечена',
    )
    expect(result.items.map((item) => item.symbol)).toContain('ηmax')
    expect(result.items.find((item) => item.symbol === 'u')?.value).toBe(
      new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(coreResult.u),
    )
  })
})
