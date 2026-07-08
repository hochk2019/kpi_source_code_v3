/**
 * Pure function: formats the MST filter badge text.
 * Returns "Tất cả MST" for empty arrays, "{count} MST" otherwise.
 *
 * Feature: ecus-sync-redesign
 * Validates: Requirements 2.2, 2.3
 */
export function formatMstBadge(includeTaxCodes: string[]): string {
  if (includeTaxCodes.length === 0) {
    return 'Tất cả MST';
  }
  return `${includeTaxCodes.length} MST`;
}
