import type { FloorLayerInput, FloorTypeInput } from '../modules/types'

export const MAX_FLOOR_TYPES = 6
export const MAX_FLOOR_LAYERS = 12
export const DEFAULT_ACTIVE_FLOOR_ID = 'floor-ceramic'

export const DEFAULT_FLOOR_TYPES: FloorTypeInput[] = [
  {
    id: 'floor-ceramic',
    name: 'Керамогранит и стяжка',
    layers: [
      { id: 'ceramic-tile', name: 'Керамогранитная плитка', thickness: 10, density: 2400, gamma: 1.3 },
      { id: 'ceramic-screed', name: 'Цементно-песчаная стяжка', thickness: 50, density: 1800, gamma: 1.3 },
      { id: 'ceramic-sound', name: 'Звукоизоляционный слой', thickness: 20, density: 100, gamma: 1.2 },
    ],
  },
  {
    id: 'floor-laminate',
    name: 'Ламинат и стяжка',
    layers: [
      { id: 'laminate-cover', name: 'Ламинат', thickness: 8, density: 900, gamma: 1.2 },
      { id: 'laminate-underlay', name: 'Подложка', thickness: 3, density: 100, gamma: 1.2 },
      { id: 'laminate-screed', name: 'Выравнивающая стяжка', thickness: 50, density: 1800, gamma: 1.3 },
    ],
  },
]

export type FloorLayerDraft = {
  [Key in keyof FloorLayerInput]: string
}

export type FloorTypeDraft = {
  id: string
  name: string
  layers: FloorLayerDraft[]
}

let generatedId = 0
const nextId = (prefix: string) => {
  generatedId += 1
  return `${prefix}-${Date.now()}-${generatedId}`
}

export function createFloorLayerDraft(): FloorLayerDraft {
  return {
    id: nextId('layer'),
    name: 'Новый слой',
    thickness: '10',
    density: '1000',
    gamma: '1.3',
  }
}

export function createFloorDraft(index: number): FloorTypeDraft {
  return {
    id: nextId('floor'),
    name: `Тип пола ${index}`,
    layers: [createFloorLayerDraft()],
  }
}

export function createDefaultFloorDrafts(): FloorTypeDraft[] {
  return DEFAULT_FLOOR_TYPES.map((floor) => ({
    ...floor,
    layers: floor.layers.map((layer) => ({
      ...layer,
      thickness: String(layer.thickness),
      density: String(layer.density),
      gamma: String(layer.gamma),
    })),
  }))
}

const parseNumber = (raw: string) => Number(raw.trim().replace(',', '.'))

export function floorDraftsToInput(drafts: FloorTypeDraft[]) {
  const errors: Record<string, string> = {}
  const floors: FloorTypeInput[] = []

  if (drafts.length === 0) errors['floors:active'] = 'Добавьте хотя бы один тип пола.'

  for (const floor of drafts) {
    const name = floor.name.trim()
    if (!name) errors[`${floor.id}:name`] = 'Введите название типа пола.'

    const layers: FloorLayerInput[] = floor.layers.map((layer) => {
      const thickness = parseNumber(layer.thickness)
      const density = parseNumber(layer.density)
      const gamma = parseNumber(layer.gamma)
      const layerName = layer.name.trim()

      if (!layerName) errors[`${layer.id}:name`] = 'Введите название слоя.'
      if (!Number.isFinite(thickness) || thickness <= 0 || thickness > 1000) {
        errors[`${layer.id}:thickness`] = 'Толщина: от 0 до 1000 мм.'
      }
      if (!Number.isFinite(density) || density <= 0 || density > 30_000) {
        errors[`${layer.id}:density`] = 'Плотность: от 0 до 30 000 кг/м³.'
      }
      if (![1.05, 1.1, 1.2, 1.3].includes(gamma)) {
        errors[`${layer.id}:gamma`] = 'Выберите коэффициент по таблице 7.1.'
      }

      return {
        id: layer.id,
        name: layerName || 'Слой без названия',
        thickness,
        density,
        gamma,
      }
    })

    floors.push({ id: floor.id, name: name || 'Тип пола без названия', layers })
  }

  return { floors, errors }
}
