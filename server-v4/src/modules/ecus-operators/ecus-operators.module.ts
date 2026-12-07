import { createDomainModule } from '../create-domain-module.js';

export const ecusOperatorsModule = createDomainModule({
  id: 'ecus-operators',
  basePath: '/api/v4/ecus-operators',
  description: 'ECUS operator facts, machine owners and who really transmitted each declaration.',
  schemaTargets: ['declaration_operators', 'ecus_machines', 'ecus_machine_owners', 'declaration_operator_decisions', 'mst_operator_modes'],
  routeGroups: [
    {
      name: 'machines',
      routes: [
        { method: 'GET', path: '/machines', purpose: 'List ECUS machines with owners, 90-day counts and owner suggestions.' },
        { method: 'PUT', path: '/machines/:pcName', purpose: 'Set the kind, note and owner periods of one machine.' },
        { method: 'POST', path: '/machines/mark-external', purpose: 'Mark several machines as outside the company.' },
      ],
    },
    {
      name: 'settlement',
      routes: [
        { method: 'POST', path: '/settle/preview', purpose: 'Preview settling mismatched declarations by actual operator, keep or clear.' },
        { method: 'POST', path: '/settle', purpose: 'Apply a settlement in one transaction with a stale-preview check.' },
      ],
    },
    {
      name: 'split',
      routes: [
        { method: 'GET', path: '/mst-modes', purpose: 'List the tax codes in split-by-transmitter mode.' },
        { method: 'PUT', path: '/mst-mode', purpose: 'Switch the split-by-transmitter mode of one tax code on or off.' },
        { method: 'POST', path: '/split/preview', purpose: 'Preview crediting declarations of split tax codes to their transmitter.' },
        { method: 'POST', path: '/split', purpose: 'Apply the split in one transaction with a stale-preview check.' },
      ],
    },
    {
      name: 'summary',
      routes: [
        { method: 'GET', path: '/mst-summary', purpose: 'Count the declarations of one tax code per transmitting machine over 90 days.' },
        { method: 'POST', path: '/refetch', purpose: 'Read operator facts from ECUS again for at most 7 days.' },
      ],
    },
  ],
});
