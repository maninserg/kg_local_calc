// Стандартное ускорение свободного падения, м/с².
// 1 кгс = 9,80665 Н; 1 тс = 9,80665 кН; 1 кгс/см² = 0,0980665 МПа.
const KN_PER_TF = 9.80665
const MPA_PER_KGF_CM2 = 0.0980665

export const mpaToKgfCm2 = (value: number) => value / MPA_PER_KGF_CM2
export const knToTf = (value: number) => value / KN_PER_TF
export const tfToKn = (value: number) => value * KN_PER_TF
export const tfmToKnm = (value: number) => value * KN_PER_TF
export const knmToTfm = (value: number) => value / KN_PER_TF
export const nPerMmToKgfPerMm = (value: number) => value / KN_PER_TF
