/**
 * Pure clamping function for ECUS timeout values.
 *
 * Rounds to nearest integer, clamps to [min, max], handles NaN/Infinity.
 *
 * Feature: ecus-sync-redesign
 * Validates: Requirements 2.6
 */
export function clampTimeout(
  input: number,
  min: number = 10,
  max: number = 600,
): number {
  if (!Number.isFinite(input)) {
    // NaN, Infinity, -Infinity all fall here
    return input !== input || input === -Infinity ? min : max;
  }

  const rounded = Math.round(input);
  return Math.min(Math.max(rounded, min), max);
}
