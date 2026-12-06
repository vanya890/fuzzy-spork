export function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function circlesOverlap(x1, y1, radius1, x2, y2, radius2) {
  const radius = radius1 + radius2;
  const dx = x1 - x2;
  const dy = y1 - y2;
  return dx * dx + dy * dy <= radius * radius;
}

export function waveForScore(score) {
  return Math.floor(Math.max(0, score) / 150) + 1;
}

export function enemySpeedForWave(wave) {
  return Math.min(230, 92 + (Math.max(1, wave) - 1) * 13);
}

export function spawnIntervalForWave(wave) {
  return Math.max(320, 1050 - (Math.max(1, wave) - 1) * 85);
}
