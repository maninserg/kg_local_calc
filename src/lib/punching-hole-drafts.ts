import { MAX_PUNCHING_HOLES } from './punching-holes'
import type { ModuleInput } from '../modules/types'

export type PunchingHoleDraft = {
  id: string
  shape: 'rectangle' | 'circle'
  x: string
  y: string
  width: string
  height: string
  diameter: string
}

let draftSequence = 0

export function createPunchingHoleDraft(): PunchingHoleDraft {
  draftSequence += 1
  return {
    id: `hole-draft-${draftSequence}`,
    shape: 'rectangle',
    x: '700',
    y: '0',
    width: '200',
    height: '200',
    diameter: '200',
  }
}

export function punchingHoleDraftsToInput(drafts: PunchingHoleDraft[]) {
  const input: ModuleInput = { holeCount: drafts.length }
  const errors: Record<string, string> = {}

  if (drafts.length > MAX_PUNCHING_HOLES) {
    errors.holeCount = `Можно задать не более ${MAX_PUNCHING_HOLES} отверстий.`
  }

  drafts.forEach((draft, index) => {
    const number = index + 1
    const prefix = `hole${number}`
    input[`${prefix}Shape`] = draft.shape === 'circle' ? 1 : 0

    const readNumber = (field: 'x' | 'y' | 'width' | 'height' | 'diameter') => {
      const raw = draft[field].trim()
      const value = Number(raw.replace(',', '.'))
      if (!raw || !Number.isFinite(value)) {
        errors[`${draft.id}:${field}`] = 'Введите числовое значение.'
        return undefined
      }
      if (field !== 'x' && field !== 'y' && value <= 0) {
        errors[`${draft.id}:${field}`] = 'Значение должно быть больше нуля.'
        return undefined
      }
      return value
    }

    const x = readNumber('x')
    const y = readNumber('y')
    if (x !== undefined) input[`${prefix}X`] = x
    if (y !== undefined) input[`${prefix}Y`] = y

    if (draft.shape === 'circle') {
      const diameter = readNumber('diameter')
      if (diameter !== undefined) input[`${prefix}Diameter`] = diameter
    } else {
      const width = readNumber('width')
      const height = readNumber('height')
      if (width !== undefined) input[`${prefix}Width`] = width
      if (height !== undefined) input[`${prefix}Height`] = height
    }
  })

  return { input, errors }
}
