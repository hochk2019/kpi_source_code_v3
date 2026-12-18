import { createDomainModule } from '../create-domain-module.js';

export const kpiAdjustmentsModule = createDomainModule({
  id: 'kpi-adjustments',
  basePath: '/api/v4/kpi-adjustments',
  description: 'Adjustment submission, approval lifecycle, and policy configuration.',
  schemaTargets: ['kpi_adjustments', 'config_documents'],
  routeGroups: [
    {
      name: 'adjustments',
      routes: [
        { method: 'GET', path: '/', purpose: 'List KPI adjustments by month, staff, team, or status.' },
        { method: 'GET', path: '/catalog', purpose: 'Read the slip type catalog with usage counts.' },
        { method: 'PUT', path: '/catalog', purpose: 'Save a new slip catalog version.' },
        { method: 'GET', path: '/catalog/versions', purpose: 'List slip catalog version history.' },
        { method: 'GET', path: '/catalog/versions/:version', purpose: 'Read one slip catalog version change list.' },
        { method: 'POST', path: '/catalog/versions/:version/restore', purpose: 'Restore a slip catalog version as a new version.' },
        { method: 'GET', path: '/page', purpose: 'Read the full adjustments page payload for one month (viewer, items, people, types).' },
        { method: 'GET', path: '/inbox', purpose: 'Read the signed-in user notification inbox (pending approvals, rejected own slips).' },
        { method: 'GET', path: '/declaration-lookup', purpose: 'Look up customs declarations by number, tax code, or company name for the slip form.' },
        { method: 'POST', path: '/grades', purpose: 'Grade the whole team for one month in one batch (approver only).' },
        { method: 'POST', path: '/import/preview', purpose: 'Validate Excel import rows without writing anything.' },
        { method: 'POST', path: '/import/commit', purpose: 'Create the valid rows of an Excel import.' },
        { method: 'POST', path: '/', purpose: 'Submit a KPI adjustment request.' },
        { method: 'PATCH', path: '/:adjustmentId', purpose: 'Update or approve an existing adjustment.' },
        { method: 'POST', path: '/:adjustmentId/status', purpose: 'Approve or reject an adjustment with a reason kept in its history.' },
        { method: 'DELETE', path: '/:adjustmentId', purpose: 'Soft-delete an adjustment (kept with who deleted it and when).' },
      ],
    },
    {
      name: 'policies',
      routes: [
        { method: 'GET', path: '/settings', purpose: 'Read adjustment policy and auto-approval settings.' },
        { method: 'PUT', path: '/settings', purpose: 'Update adjustment policy settings.' },
      ],
    },
  ],
});
