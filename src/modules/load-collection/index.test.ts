import { describe, expect, it } from 'vitest'
import {
  calculateLoadCollection,
  KPA_TO_KGF_M2,
  loadCollectionModule,
} from './index'
import {
  createDefaultFloorDrafts,
  DEFAULT_ACTIVE_FLOOR_ID,
  DEFAULT_FLOOR_TYPES,
  floorDraftsToInput,
} from '../../lib/floor-drafts'
import type { ModuleInput } from '../types'

const baseInput: ModuleInput = Object.fromEntries(
  loadCollectionModule.fields.map((field) => [field.id, field.defaultValue]),
)

const calculate = (input: ModuleInput = baseInput) => calculateLoadCollection(input, {
  floors: DEFAULT_FLOOR_TYPES,
  activeFloorId: DEFAULT_ACTIVE_FLOOR_ID,
})

describe('сбор нагрузок на плиту перекрытия', () => {
  it('рассчитывает вес слоёв и постоянную группу по выбранному полу', () => {
    const result = calculate()
    const permanent = result.loadReport!.tables[0]

    expect(permanent.rows.map((row) => row.normative)).toEqual([500, 24, 90, 2])
    expect(permanent.totalNormative).toBeCloseTo(616, 8)
    expect(permanent.totalDesign).toBeCloseTo(700.6, 8)
    expect(permanent.averageGamma).toBeCloseTo(700.6 / 616, 8)
  })

  it('разделяет жилую полезную нагрузку без двойного счёта', () => {
    const report = calculate().loadReport!
    const full = 1.5 * KPA_TO_KGF_M2
    const long = full * 0.35
    const short = full - long

    expect(report.liveGamma).toBe(1.3)
    expect(report.fullLiveLoad).toBeCloseTo(full, 8)
    expect(report.longLiveLoad).toBeCloseTo(long, 8)
    expect(report.shortLiveLoad).toBeCloseTo(short, 8)
    expect(report.longLiveLoad + report.shortLiveLoad).toBeCloseTo(report.fullLiveLoad, 8)
    expect(report.tables[1].rows.at(-1)!.design).toBeCloseTo(long * 1.3, 8)
    expect(report.tables[2].rows[0].design).toBeCloseTo(short * 1.3, 8)
  })

  it('относит перегородки к длительным нагрузкам', () => {
    const long = calculate().loadReport!.tables[1]
    expect(long.rows[0].id).toBe('partitions')
    expect(long.rows[0].normative).toBe(51)
    expect(long.rows[0].design).toBeCloseTo(66.3, 8)
  })

  it('пересчитывает постоянные нагрузки при выборе другого типа пола', () => {
    const result = calculateLoadCollection(baseInput, {
      floors: DEFAULT_FLOOR_TYPES,
      activeFloorId: 'floor-laminate',
    })
    const report = result.loadReport!
    expect(report.activeFloorName).toBe('Ламинат и стяжка')
    expect(report.tables[0].totalNormative).toBeCloseTo(597.5, 8)
    expect(report.tables[0].totalDesign).toBeCloseTo(676, 8)
    expect(report.floorTypes).toHaveLength(2)
  })

  it('для архивов относит всю полезную нагрузку к длительной', () => {
    const report = calculate({ ...baseInput, occupancy: 5 }).loadReport!
    expect(report.liveGamma).toBe(1.2)
    expect(report.longLiveLoad).toBeCloseTo(report.fullLiveLoad, 8)
    expect(report.shortLiveLoad).toBe(0)
    expect(report.tables[2].rows).toHaveLength(0)
    expect(report.tables[2].averageGamma).toBeNull()
  })

  it('применяет γf = 1,3 при полной нагрузке менее 2 кПа', () => {
    const attic = calculate({ ...baseInput, occupancy: 8 }).loadReport!
    const office = calculate({ ...baseInput, occupancy: 2 }).loadReport!
    expect(attic.liveGamma).toBe(1.3)
    expect(attic.longLiveLoad).toBeCloseTo(attic.fullLiveLoad, 8)
    expect(office.liveGamma).toBe(1.2)
    expect(office.longLiveLoad).toBeCloseTo(2 * KPA_TO_KGF_M2 * 0.35, 8)
  })

  it('вычисляет общий средний коэффициент как взвешенный', () => {
    const report = calculate().loadReport!
    const sumRows = report.tables.flatMap((table) => table.rows)
    const normative = sumRows.reduce((sum, row) => sum + row.normative, 0)
    const design = sumRows.reduce((sum, row) => sum + row.design, 0)
    expect(report.totalNormative).toBeCloseTo(normative, 8)
    expect(report.totalDesign).toBeCloseTo(design, 8)
    expect(report.averageGamma).toBeCloseTo(design / normative, 8)
  })

  it('не принимает перегородки ниже 0,5 кПа', () => {
    expect(() => calculate({ ...baseInput, partitionsLoad: 50 })).toThrow('не менее 0,5 кПа')
  })
})

describe('редактор составов полов', () => {
  it('создаёт два независимых состава по умолчанию', () => {
    const first = createDefaultFloorDrafts()
    const second = createDefaultFloorDrafts()
    first[0].layers[0].thickness = '99'
    expect(first).toHaveLength(2)
    expect(second[0].layers[0].thickness).toBe('10')
  })

  it('проверяет числовые поля и названия слоёв', () => {
    const drafts = createDefaultFloorDrafts()
    drafts[0].name = ''
    drafts[0].layers[0].name = ''
    drafts[0].layers[0].thickness = '-5'
    drafts[0].layers[0].density = 'abc'
    const { errors } = floorDraftsToInput(drafts)
    expect(errors[`${drafts[0].id}:name`]).toBeDefined()
    expect(errors[`${drafts[0].layers[0].id}:name`]).toBeDefined()
    expect(errors[`${drafts[0].layers[0].id}:thickness`]).toBeDefined()
    expect(errors[`${drafts[0].layers[0].id}:density`]).toBeDefined()
  })
})
