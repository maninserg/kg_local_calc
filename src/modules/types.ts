export type ModuleFieldOption = {
  label: string
  value: number
}

export type ModuleField = {
  id: string
  label: string
  symbol?: string
  unit: string
  defaultValue: number
  type?: 'number' | 'select'
  options?: ModuleFieldOption[]
  min?: number
  max?: number
  step?: number
  hint?: string
  visibleIf?: {
    fieldId: string
    value: number | number[]
  }
}

export type ResultItem = {
  label: string
  symbol?: string
  value: string
  unit?: string
  formula?: string
}

export type PunchingReinforcementDiagram = {
  diameter: number
  barArea: number
  asw: number
  accountedRows: number
  firstOffset: number
  radialSpacing: number
  tangentialSpacing: number
  rowOffsets: number[]
}

export type PunchingHole = {
  id: string
  shape: 'rectangle' | 'circle'
  x: number
  y: number
  width?: number
  height?: number
  diameter?: number
}

export type PunchingHoleResult = PunchingHole & {
  gap: number
  influenceLimit: number
  withinInfluence: boolean
  accounted: boolean
  excludedLength: number
  outerExcludedLength?: number
  status: string
}

export type PunchingPlanDiagram = {
  kind: 'punching-plan'
  h0: number
  slabThickness: number
  csw?: number
  reinforcement?: PunchingReinforcementDiagram
  holes?: PunchingHoleResult[]
} & (
  | {
      shape: 'rectangle'
      columnX: number
      columnY: number
    }
  | {
      shape: 'circle'
      diameter: number
    }
  | {
      shape: 'wall-end'
      wallThickness: number
    }
)

export type ResultDiagram = PunchingPlanDiagram

export type CalculationResult = {
  title: string
  summary: string
  items: ResultItem[]
  notes?: string[]
  diagram?: ResultDiagram
}

export type ModuleInput = Record<string, number>

export type CalculationModule = {
  id: string
  code: string
  title: string
  description: string
  category: string
  basis: string
  fields: ModuleField[]
  calculate: (input: ModuleInput) => CalculationResult
}
