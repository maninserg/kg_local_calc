import type { ComponentType } from 'react'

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
    value: number
  }
}

export type ResultItem = {
  label: string
  symbol?: string
  value: string
  unit?: string
  formula?: string
}

export type CalculationResult = {
  title: string
  summary: string
  items: ResultItem[]
  notes?: string[]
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
  /** Сложные модули могут предоставить собственную рабочую область. */
  Workspace?: ComponentType
}
