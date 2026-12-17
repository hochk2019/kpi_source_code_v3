import { createDomainModule } from '../create-domain-module.js';

export const declarationsModule = createDomainModule({
  id: 'declarations',
  basePath: '/api/v4/declarations',
  description: 'Declaration fact ingestion, patching, search, and event history.',
  schemaTargets: [
    'declarations',
    'declaration_license_codes',
    'declaration_events',
    'config_documents',
    'kpi_declaration_results',
  ],
  routeGroups: [
    {
      name: 'ingestion',
      routes: [
        { method: 'GET', path: '/imports/ecus-config', purpose: 'Read the effective ECUS bridge sync configuration.' },
        { method: 'GET', path: '/imports/ecus-profiles', purpose: 'List ECUS connection profiles.' },
        { method: 'POST', path: '/imports/ecus-profiles', purpose: 'Create an ECUS connection profile.' },
        { method: 'PUT', path: '/imports/ecus-profiles/:id', purpose: 'Update an ECUS connection profile.' },
        { method: 'DELETE', path: '/imports/ecus-profiles/:id', purpose: 'Delete an ECUS connection profile.' },
        { method: 'POST', path: '/imports/ecus-profiles/:id/activate', purpose: 'Activate an ECUS connection profile.' },
        { method: 'POST', path: '/imports/ecus-profiles/:id/test', purpose: 'Test one ECUS connection profile.' },
        { method: 'POST', path: '/imports/ecus-preview', purpose: 'Preview ECUS declarations before commit.' },
        { method: 'POST', path: '/imports/ecus-commit', purpose: 'Persist ECUS declarations into the fact store.' },
        { method: 'GET', path: '/imports/ecus-jobs/:jobId', purpose: 'Poll async ECUS import commit job status.' },
        { method: 'POST', path: '/imports/file-preview', purpose: 'Preview uploaded file declarations before commit.' },
        { method: 'POST', path: '/imports/file-commit', purpose: 'Persist previewed file declarations as an async import job.' },
        { method: 'GET', path: '/imports/jobs', purpose: 'List recent declaration import jobs for import history.' },
        { method: 'GET', path: '/imports/jobs/:jobId', purpose: 'Read one import job with per-declaration update details.' },
      ],
    },
    {
      name: 'lifecycle',
      routes: [
        { method: 'POST', path: '/imports/delete', purpose: 'Soft-delete declarations by selection or filter.' },
        { method: 'POST', path: '/imports/restore', purpose: 'Restore previously soft-deleted declarations.' },
        {
          method: 'POST',
          path: '/imports/duplicates/resolve',
          purpose: 'Resolve duplicate declaration groups by keeping one record.',
        },
        { method: 'GET', path: '/imports/duplicates/marks', purpose: 'Read duplicate declaration marks.' },
      ],
    },
    {
      name: 'co-monitoring',
      routes: [
        { method: 'GET', path: '/imports/co-codes/catalog', purpose: 'Read preferential C/O tax codes observed in ECUS.' },
        { method: 'GET', path: '/imports/co-codes', purpose: 'Read preferential C/O tax code configuration.' },
        { method: 'PUT', path: '/imports/co-codes', purpose: 'Update preferential C/O tax code configuration.' },
      ],
    },
    {
      name: 'alerts',
      routes: [
        { method: 'GET', path: '/imports/alerts', purpose: 'Evaluate and list outstanding declaration alerts.' },
        { method: 'GET', path: '/imports/alerts/config', purpose: 'Read the declaration alert configuration.' },
        { method: 'PUT', path: '/imports/alerts/config', purpose: 'Update the declaration alert configuration.' },
        { method: 'POST', path: '/imports/alerts/review', purpose: 'Mark declaration alerts as reviewed.' },
        { method: 'POST', path: '/imports/alerts/unreview', purpose: 'Clear reviewed flags from declaration alerts.' },
      ],
    },
    {
      name: 'rows',
      routes: [
        { method: 'GET', path: '/', purpose: 'Query declaration rows with filter criteria.' },
        { method: 'PATCH', path: '/:declarationId', purpose: 'Patch editable declaration fields.' },
        { method: 'GET', path: '/:declarationId/events', purpose: 'Read declaration history and delete events.' },
      ],
    },
  ],
});
