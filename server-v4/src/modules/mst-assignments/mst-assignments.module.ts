import { createDomainModule } from '../create-domain-module.js';

export const mstAssignmentsModule = createDomainModule({
  id: 'mst-assignments',
  basePath: '/api/v4/mst-assignments',
  description: 'Temporal MST assignment management with effective date ranges.',
  schemaTargets: ['mst_assignments', 'mst_assignment_events'],
  routeGroups: [
    {
      name: 'assignments',
      routes: [
        { method: 'GET', path: '/', purpose: 'Query assignments by tax code, team, or effective range.' },
        { method: 'GET', path: '/resolve', purpose: 'Resolve the effective MST assignment for a target date.' },
        { method: 'GET', path: '/overview', purpose: 'Read the per-tax-code assignment overview with declaration counts.' },
        { method: 'GET', path: '/detail', purpose: 'Read periods, gaps, agency suggestions, and history for one tax code.' },
        { method: 'POST', path: '/batch', purpose: 'Apply a batch of MST assignment changes (create, update, delete) in one transaction.' },
        { method: 'POST', path: '/company-sync', purpose: 'Rename the company of every assignment row of the given tax codes.' },
        { method: 'POST', path: '/discover', purpose: 'Discover declaration tax codes without assignment periods and optionally register them.' },
        { method: 'POST', path: '/reapply/preview', purpose: 'Preview how many declarations would be re-assigned from the assignment periods.' },
        { method: 'POST', path: '/reapply', purpose: 'Re-apply assignment periods to declarations in one transaction with a stale check.' },
      ],
    },
    {
      name: 'history',
      routes: [
        { method: 'GET', path: '/history', purpose: 'Read MST assignment change history.' },
      ],
    },
  ],
});
