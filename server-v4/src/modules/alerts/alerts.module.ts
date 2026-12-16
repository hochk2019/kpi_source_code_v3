import { createDomainModule } from '../create-domain-module.js';

export const alertsModule = createDomainModule({
  id: 'alerts',
  basePath: '/api/v4/alerts',
  description: 'Declaration alert review workflows.',
  schemaTargets: ['decl_alert_config_v1', 'decl_review_state_v1'],
  routeGroups: [
    {
      name: 'overview',
      routes: [
        { method: 'GET', path: '/summary', purpose: 'Return the current alert payload, summary, and config.' },
        { method: 'GET', path: '/config', purpose: 'Return the current declaration alert configuration.' },
      ],
    },
    {
      name: 'operations',
      routes: [
        { method: 'PUT', path: '/config', purpose: 'Update alert configuration and re-evaluate declarations.' },
        { method: 'POST', path: '/review', purpose: 'Mark declaration alerts as reviewed.' },
        { method: 'POST', path: '/unreview', purpose: 'Clear reviewed flags from declaration alerts.' },
      ],
    },
  ],
});
