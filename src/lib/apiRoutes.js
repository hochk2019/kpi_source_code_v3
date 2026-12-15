export const API_V4_ROUTES = Object.freeze({
  rules: Object.freeze({
    history: '/api/v4/rules/history',
    sets: '/api/v4/kpi-rules/sets',
    collectionRestore: '/api/v4/kpi-rules/collection/restore',
    unknownTypeCodes: '/api/v4/kpi-rules/unknown-type-codes',
    activate: (ruleId) => `/api/v4/kpi-rules/${encodeURIComponent(ruleId)}/activate`,
  }),
  filterPresets: Object.freeze({
    base: '/api/v4/filter-presets',
  }),
  reporting: Object.freeze({
    exports: '/api/v4/reporting/exports',
  }),
  alerts: Object.freeze({
    notifications: '/api/v4/alerts/notifications',
    notificationsStream: '/api/v4/alerts/notifications/stream',
  }),
  hqAgencies: Object.freeze({
    history: '/api/v4/hq-agencies/history',
  }),
  declarations: Object.freeze({
    reconcilePreview: '/api/v4/declarations/reconcile/preview',
    reconcile: '/api/v4/declarations/reconcile',
  }),
  mstAssignments: Object.freeze({
    batch: '/api/v4/mst-assignments/batch',
    companySync: '/api/v4/mst-assignments/company-sync',
    overview: '/api/v4/mst-assignments/overview',
    detail: '/api/v4/mst-assignments/detail',
    history: '/api/v4/mst-assignments/history',
    resolve: '/api/v4/mst-assignments/resolve',
    discover: '/api/v4/mst-assignments/discover',
    reapplyPreview: '/api/v4/mst-assignments/reapply/preview',
    reapply: '/api/v4/mst-assignments/reapply',
  }),
  teams: Object.freeze({
    overview: '/api/v4/teams/overview',
    history: '/api/v4/teams/history',
    movePreview: '/api/v4/teams/move-preview',
    commands: '/api/v4/teams/commands',
  }),
  kpiAdjustments: Object.freeze({
    base: '/api/v4/kpi-adjustments/',
    page: '/api/v4/kpi-adjustments/page',
    inbox: '/api/v4/kpi-adjustments/inbox',
    declarationLookup: '/api/v4/kpi-adjustments/declaration-lookup',
    grades: '/api/v4/kpi-adjustments/grades',
    importPreview: '/api/v4/kpi-adjustments/import/preview',
    importCommit: '/api/v4/kpi-adjustments/import/commit',
    settings: '/api/v4/kpi-adjustments/settings',
    one: (id) => `/api/v4/kpi-adjustments/${encodeURIComponent(id)}`,
    status: (id) => `/api/v4/kpi-adjustments/${encodeURIComponent(id)}/status`,
  }),
});
