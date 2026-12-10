import { createDomainModule } from '../create-domain-module.js';

export const kpiRulesModule = createDomainModule({
  id: 'kpi-rules',
  basePath: '/api/v4/kpi-rules',
  description: 'Rule-set versioning and active KPI rule selection.',
  schemaTargets: ['kpi_rule_sets', 'kpi_declaration_results'],
  routeGroups: [
    {
      name: 'rule-sets',
      routes: [
        { method: 'GET', path: '/', purpose: 'List KPI rule sets and active version.' },
        { method: 'GET', path: '/history', purpose: 'Return recent KPI rule-set history entries.' },
        { method: 'POST', path: '/', purpose: 'Create a new KPI rule-set draft.' },
        { method: 'POST', path: '/:ruleSetId/activate', purpose: 'Activate a rule set for downstream KPI recomputation.' },
        { method: 'POST', path: '/sets', purpose: 'Add a new KPI rule set.' },
        { method: 'PUT', path: '/sets/:ruleId', purpose: 'Save a KPI rule set (save, JSON import, version restore) and record its history.' },
        { method: 'DELETE', path: '/sets/:ruleId', purpose: 'Delete a KPI rule set (never the last one).' },
        { method: 'POST', path: '/collection/restore', purpose: 'Replace all KPI rule sets from a backup file.' },
        { method: 'GET', path: '/unknown-type-codes', purpose: 'List declaration type codes that no KPI rule group contains.' },
      ],
    },
  ],
});
