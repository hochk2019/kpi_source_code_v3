// ─── Types ──────────────────────────────────────────────────────────────────

export interface BreadcrumbSegment {
  /** Display label for this segment */
  label: string;
  /** Route path for this segment */
  path: string;
}

// ─── Pure Logic ─────────────────────────────────────────────────────────────

/**
 * Convert a path segment to title case.
 * Handles kebab-case segments.
 *
 * @example
 * toTitleCase("data-import") → "Data Import"
 * toTitleCase("monthly") → "Monthly"
 */
export function toTitleCase(segment: string): string {
  return segment
    .split("-")
    .map((word) => (word.length === 0 ? "" : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

/**
 * Generate breadcrumb segments from a route path.
 *
 * Properties:
 * - Always includes "Home" as the first breadcrumb (path: "/")
 * - Each segment's path is a prefix of the next
 * - Final segment's path equals the input route path
 * - Converts path segments to title case for labels
 * - Supports a routeLabels map for custom labels
 *
 * @example
 * generateBreadcrumbs("/reports/monthly")
 * // → [
 * //   { label: "Home", path: "/" },
 * //   { label: "Reports", path: "/reports" },
 * //   { label: "Monthly", path: "/reports/monthly" },
 * // ]
 */
export function generateBreadcrumbs(
  routePath: string,
  routeLabels?: Record<string, string>,
): BreadcrumbSegment[] {
  // Normalize: remove trailing slash (unless it's the root)
  const normalizedPath = routePath === "/" ? "/" : routePath.replace(/\/+$/, "");

  // Always start with Home
  const crumbs: BreadcrumbSegment[] = [{ label: "Home", path: "/" }];

  // If we're at root, just return Home
  if (normalizedPath === "/") {
    return crumbs;
  }

  // Split path into segments (filter out empty strings from leading slash)
  const segments = normalizedPath.split("/").filter(Boolean);

  let currentPath = "";
  for (const segment of segments) {
    currentPath += `/${segment}`;
    const label = routeLabels?.[segment] ?? toTitleCase(segment);
    crumbs.push({ label, path: currentPath });
  }

  return crumbs;
}
