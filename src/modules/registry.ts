import { sectionGeometryModule } from './section-geometry'
import type { CalculationModule } from './types'

// Добавьте импорт нового модуля и включите его в этот массив.
// Карточка на главной странице и маршрут появятся автоматически.
export const calculationModules: CalculationModule[] = [sectionGeometryModule]

export const getModuleById = (id?: string) =>
  calculationModules.find((module) => module.id === id)
