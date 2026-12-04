// Стандартное ускорение свободного падения, м/с².
// 1 кгс = 9,80665 Н; 1 кгс/см² = 0,0980665 МПа.
const MPA_PER_KGF_CM2 = 0.0980665

export const mpaToKgfCm2 = (value: number) => value / MPA_PER_KGF_CM2
