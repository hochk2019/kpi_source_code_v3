// admin-area-upgrade B4 (design 5.2): engine todo.
// Chay moi rule mot file rieng, song song; rule nao throw bi bo qua va id cua no
// vao degraded. Ket qua giu nguyen thu tu co dinh cua bang 5.2 (incident truoc).

import { syncFailing } from './syncFailing.js';
import { backupStale } from './backupStale.js';
import { declNoStaff } from './declNoStaff.js';
import { mstServiceReview, mstUnassigned } from './mstUnassigned.js';
import { slipsPending } from './slipsPending.js';
import { declDuplicate } from './declDuplicate.js';
import { unknownTypeCodes } from './unknownTypeCodes.js';
import { staffNoAccount } from './staffNoAccount.js';
import { accountDeparted } from './accountDeparted.js';
import { accountStale } from './accountStale.js';
import { newMachineLogin } from './newMachineLogin.js';
import { checkFindings } from './checkFindings.js';
import type { Todo, TodoRuleDeps } from './types.js';

export type { Todo, TodoAction, TodoRuleDeps, StoredCheckFinding, NewMachineLoginPair } from './types.js';

type RuleEntry = {
  id: string;
  run: (deps: TodoRuleDeps) => Promise<Todo | null | Todo[]>;
};

// Thu tu co dinh theo bang design 5.2.
const RULES: readonly RuleEntry[] = [
  { id: 'sync-failing', run: syncFailing },
  { id: 'backup-stale', run: backupStale },
  { id: 'decl-no-staff', run: declNoStaff },
  { id: 'mst-unassigned', run: mstUnassigned },
  { id: 'mst-service-review', run: mstServiceReview },
  { id: 'slips-pending', run: slipsPending },
  { id: 'decl-duplicate', run: declDuplicate },
  { id: 'unknown-type-codes', run: unknownTypeCodes },
  { id: 'staff-no-account', run: staffNoAccount },
  { id: 'account-departed', run: accountDeparted },
  { id: 'account-stale', run: accountStale },
  { id: 'new-machine-login', run: newMachineLogin },
  { id: 'check-findings', run: checkFindings },
];

export type TodoRulesResult = {
  todos: Todo[];
  degraded: string[];
};

export async function runTodoRules(deps: TodoRuleDeps): Promise<TodoRulesResult> {
  const settled = await Promise.all(
    RULES.map(async (rule) => {
      try {
        const out = await rule.run(deps);
        return { id: rule.id, todos: Array.isArray(out) ? out.filter(Boolean) : out ? [out] : [], failed: false };
      } catch {
        return { id: rule.id, todos: [] as Todo[], failed: true };
      }
    }),
  );
  const todos: Todo[] = [];
  const degraded: string[] = [];
  for (const entry of settled) {
    if (entry.failed) {
      degraded.push(entry.id);
      continue;
    }
    todos.push(...entry.todos);
  }
  return { todos, degraded };
}
