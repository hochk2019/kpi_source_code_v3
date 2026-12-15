/**
 * Vite chunk categorization strategy.
 *
 * Separates vendor dependencies into stable, cache-friendly chunks
 * grouped by update frequency, and extracts shared code used by ≥3
 * page modules into a dedicated common chunk.
 *
 * @module chunkStrategy
 */

/**
 * @typedef {Object} ChunkCategory
 * @property {string} name - Chunk name for the output bundle
 * @property {(moduleId: string) => boolean} test - Predicate to match module IDs
 * @property {number} priority - Higher priority wins on conflict (range 1–10)
 */

/**
 * Resolve the npm package name that owns a module ID.
 *
 * Uses the LAST `node_modules/` segment so pnpm store paths such as
 * `node_modules/.pnpm/recharts@2_react-dom@19_react@19/node_modules/recharts/...`
 * resolve to `recharts`. Matching on the full path is unsafe: the pnpm folder
 * name embeds peer deps (`react-dom@19`), which used to drag unrelated packages
 * into the React chunk and created circular vendor chunks (blank production page,
 * `Cannot read properties of undefined (reading 'useLayoutEffect')`).
 *
 * @param {string} moduleId
 * @returns {string | undefined} Package name (`pkg` or `@scope/pkg`), or undefined
 */
export function getPackageName(moduleId) {
  const normalized = moduleId.replace(/\\/g, '/');
  const marker = '/node_modules/';
  const idx = normalized.lastIndexOf(marker);
  if (idx === -1) {
    return undefined;
  }
  const parts = normalized.slice(idx + marker.length).split(/[/?]/);
  if (parts[0].startsWith('@') && parts.length > 1) {
    return `${parts[0]}/${parts[1]}`;
  }
  return parts[0];
}

/**
 * Build a category predicate that matches on the owning package name.
 * @param {RegExp} pattern - Anchored pattern tested against the package name
 * @returns {(moduleId: string) => boolean}
 */
const byPackage = pattern => id => pattern.test(getPackageName(id) ?? '');

/**
 * React runtime packages. They MUST share one chunk: every other vendor chunk
 * depends on React, so the React chunk has to be a leaf (imports nothing back).
 * `tslib` is a dependency-free helper shared by Radix's helpers and misc libs;
 * hosting it in the leaf chunk avoids a `vendor-radix` <-> `vendor-misc` cycle.
 */
const REACT_RUNTIME = /^(react|react-dom|scheduler|tslib)$/;

/**
 * Radix UI plus the helper packages only Radix pulls in. Keeping them together
 * means `vendor-radix` depends on the React chunk only, never on `vendor-misc`.
 */
const RADIX_FAMILY =
  /^(@radix-ui\/.+|@floating-ui\/.+|react-remove-scroll|react-remove-scroll-bar|react-style-singleton|use-callback-ref|use-sidecar|aria-hidden|detect-node-es|get-nonce)$/;

/** @type {ChunkCategory[]} */
export const CHUNK_CATEGORIES = [
  { name: 'vendor-react-dom', test: byPackage(REACT_RUNTIME), priority: 10 },
  { name: 'vendor-radix', test: byPackage(RADIX_FAMILY), priority: 9 },
  { name: 'vendor-lucide', test: byPackage(/^lucide-react$/), priority: 8 },
  {
    name: 'vendor-recharts',
    test: byPackage(/^(recharts|recharts-scale|victory-vendor|internmap|d3|d3-.+)$/),
    priority: 7,
  },
  { name: 'vendor-form', test: byPackage(/^(zod|react-hook-form|@hookform\/.+)$/), priority: 6 },
  { name: 'vendor-motion', test: byPackage(/^framer-motion$/), priority: 5 },
  // xlsx (~430 KB) is only reached through lazy imports (loadXlsx, the import
  // wizard, the declarations export), so it must NOT ride the preloaded
  // vendor-misc chunk. Its pattern is disjoint from every other category,
  // so any priority above vendor-misc resolves correctly.
  { name: 'vendor-xlsx', test: byPackage(/^xlsx$/), priority: 4 },
  { name: 'vendor-misc', test: id => /node_modules/.test(id), priority: 1 },
];

/**
 * Rollup's CommonJS interop helpers (virtual module `\0commonjsHelpers.js`).
 * React is CJS, so the React chunk needs these helpers; pinning them to the
 * React chunk keeps that chunk a leaf instead of importing from `vendor-misc`.
 * @param {string} id
 * @returns {boolean}
 */
export function isCommonjsHelper(id) {
  return id.startsWith('\0commonjsHelpers');
}

/**
 * Categories sorted by descending priority for fast iteration.
 * @type {ChunkCategory[]}
 */
const SORTED_CATEGORIES = [...CHUNK_CATEGORIES].sort((a, b) => b.priority - a.priority);

/**
 * Determine the vendor chunk name for a given module ID.
 *
 * Iterates categories in priority order (highest first). The first match wins,
 * which handles conflict resolution when a module matches multiple categories
 * (e.g. a module path containing both "radix-ui" and "node_modules").
 *
 * @param {string} moduleId - The resolved module path from Vite/Rollup
 * @returns {string | undefined} The chunk name, or undefined if not a vendor module
 */
export function categorizeVendorModule(moduleId) {
  if (!moduleId.includes('node_modules')) {
    return undefined;
  }
  for (const category of SORTED_CATEGORIES) {
    if (category.test(moduleId)) {
      return category.name;
    }
  }
  return undefined;
}

/**
 * Page module route keys (the 13 lazy-loaded Page_Modules).
 * Used to track which source modules are shared across pages.
 */
const PAGE_MODULE_MARKERS = [
  'DataImporter',
  'RulesEditor',
  'ReportViewer',
  'TeamManager',
  'MstHqContainer',
  'PointSlipsPage',
  'ReportCenterPanel',
];

/**
 * Track module usage across page chunks for common chunk extraction.
 * Records which page modules import each source module.
 *
 * @type {Map<string, Set<string>>}
 */
const modulePageUsage = new Map();

/**
 * Detect which page module (if any) a given importer belongs to.
 * @param {string} importerPath
 * @returns {string | undefined}
 */
function detectPageModule(importerPath) {
  for (const marker of PAGE_MODULE_MARKERS) {
    if (importerPath.includes(marker)) {
      return marker;
    }
  }
  return undefined;
}

/**
 * Record that a source module is imported by a given page module.
 * Called during module resolution to build the usage map.
 *
 * @param {string} moduleId - The source module path
 * @param {string} pageModule - The page module that imports it
 */
export function recordModuleUsage(moduleId, pageModule) {
  if (!modulePageUsage.has(moduleId)) {
    modulePageUsage.set(moduleId, new Set());
  }
  modulePageUsage.get(moduleId).add(pageModule);
}

/**
 * Check if a source module qualifies for the common chunk
 * (used by ≥3 page modules).
 *
 * @param {string} moduleId
 * @returns {boolean}
 */
export function isCommonModule(moduleId) {
  const pages = modulePageUsage.get(moduleId);
  return pages != null && pages.size >= 3;
}

/**
 * Reset the usage tracking map (useful for testing).
 */
export function resetModuleUsage() {
  modulePageUsage.clear();
}

/**
 * Get the current module usage map (for testing/debugging).
 * @returns {Map<string, Set<string>>}
 */
export function getModuleUsage() {
  return modulePageUsage;
}

/**
 * The complete manualChunks function for Vite's Rollup output configuration.
 *
 * Strategy:
 * 1. Vendor modules → categorized by CHUNK_CATEGORIES with priority-based conflict resolution
 * 2. Non-vendor source modules used by ≥3 pages → 'common' chunk
 * 3. Everything else → default Rollup behavior (per-page chunks)
 *
 * @param {string} id - Module ID
 * @param {{ getModuleInfo: (id: string) => { importers: string[] } }} meta - Rollup module metadata
 * @returns {string | undefined}
 */
export function manualChunks(id, meta) {
  // Step 0: CJS interop helpers live with React (see isCommonjsHelper)
  if (isCommonjsHelper(id)) {
    return 'vendor-react-dom';
  }

  // Step 1: Vendor categorization
  const vendorChunk = categorizeVendorModule(id);
  if (vendorChunk) {
    return vendorChunk;
  }

  // Step 2: Track page-module usage for non-vendor code
  if (meta && meta.getModuleInfo) {
    const info = meta.getModuleInfo(id);
    if (info && info.importers) {
      for (const importer of info.importers) {
        const page = detectPageModule(importer);
        if (page) {
          recordModuleUsage(id, page);
        }
      }
    }
  }

  // Step 3: Common chunk for shared code
  if (isCommonModule(id)) {
    return 'common';
  }

  return undefined;
}
