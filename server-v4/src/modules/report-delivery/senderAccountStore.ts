import { withPgTransaction, type PgTransactionPool } from '../../persistence/postgresTransaction.js';
import {
  SENDER_ACCOUNTS_CONFIG_KEY,
  emptySenderAccountsDocument,
  parseSenderAccountsDocument,
  type SenderAccountsDocument,
} from './senderAccountModel.js';

export type SenderAccountStore = {
  read(): Promise<SenderAccountsDocument>;
  update(mutator: (current: SenderAccountsDocument) => SenderAccountsDocument | Promise<SenderAccountsDocument>): Promise<SenderAccountsDocument>;
};

const INSERT_EMPTY_SQL =
  'INSERT INTO config_documents (config_key, document) ' +
  'VALUES ($1, $2::jsonb) ' +
  'ON CONFLICT (config_key) DO NOTHING';

const LOCK_SQL = 'SELECT document FROM config_documents WHERE config_key = $1 FOR UPDATE';

const UPDATE_SQL =
  'UPDATE config_documents SET document = $2::jsonb WHERE config_key = $1';

const READ_SQL = 'SELECT document FROM config_documents WHERE config_key = $1';

export function createMemorySenderAccountStore(
  seed: SenderAccountsDocument = emptySenderAccountsDocument(),
): SenderAccountStore {
  let document = parseSenderAccountsDocument(seed);
  let queue: Promise<unknown> = Promise.resolve();

  const enqueue = <T>(fn: () => Promise<T> | T): Promise<T> => {
    const run = queue.then(fn, fn);
    queue = run.then(() => undefined, () => undefined);
    return run;
  };

  return {
    async read() {
      return parseSenderAccountsDocument(document);
    },
    update(mutator) {
      return enqueue(async () => {
        const next = parseSenderAccountsDocument(await mutator(parseSenderAccountsDocument(document)));
        document = next;
        return parseSenderAccountsDocument(document);
      });
    },
  };
}

export function createPostgresSenderAccountStore(pool: PgTransactionPool): SenderAccountStore {
  return {
    async read() {
      const result = await pool.query(READ_SQL, [SENDER_ACCOUNTS_CONFIG_KEY]);
      if (!result.rows[0]) {
        return emptySenderAccountsDocument();
      }
      return parseSenderAccountsDocument(result.rows[0].document);
    },
    async update(mutator) {
      return withPgTransaction(pool, async (client) => {
        await client.query(INSERT_EMPTY_SQL, [
          SENDER_ACCOUNTS_CONFIG_KEY,
          JSON.stringify(emptySenderAccountsDocument()),
        ]);
        const locked = await client.query(LOCK_SQL, [SENDER_ACCOUNTS_CONFIG_KEY]);
        const current = parseSenderAccountsDocument(locked.rows[0]?.document);
        const next = parseSenderAccountsDocument(await mutator(current));
        await client.query(UPDATE_SQL, [SENDER_ACCOUNTS_CONFIG_KEY, JSON.stringify(next)]);
        return next;
      });
    },
  };
}
