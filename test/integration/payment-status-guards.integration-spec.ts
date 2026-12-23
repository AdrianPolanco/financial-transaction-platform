import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { PAYMENT_TRANSITIONS } from '../../src/payments/domain/constants/transitions.constant.js';
import type { PaymentStatus } from '../../src/payments/domain/types/payment-status.type.js';
import {
  startMigratedPostgres,
  type MigratedPostgres,
} from './support/migrated-postgres.js';

// SQLSTATE propios de los triggers (ver db/migrations).
const ERR_INVALID_INITIAL_STATUS = 'DOM01';
const ERR_INVALID_TRANSITION = 'DOM02';
const ERR_APPEND_ONLY = 'DOM03';
const ERR_CHECK_VIOLATION = '23514';

const INITIAL_STATUS: PaymentStatus = 'CREATION_PENDING';

// La fuente de verdad es la máquina de estados del dominio: si el SQL y el
// código se desalinean, estos tests fallan.
const ALL_STATUSES = Object.keys(PAYMENT_TRANSITIONS).filter(
  (key): key is PaymentStatus => key in PAYMENT_TRANSITIONS,
);

const VALID_TRANSITIONS: ReadonlyArray<
  readonly [PaymentStatus, PaymentStatus]
> = ALL_STATUSES.flatMap((from) =>
  Object.values(PAYMENT_TRANSITIONS[from]).flatMap((result) =>
    result.kind === 'APPLIED' ? [[from, result.next] as const] : [],
  ),
);

// Camino válido más corto desde el estado inicial hasta cada estado: así los
// tests llegan a cada estado usando solo transiciones permitidas.
const PATH_TO: Record<PaymentStatus, readonly PaymentStatus[]> = {
  CREATION_PENDING: [],
  UNKNOWN: ['UNKNOWN'],
  AUTHORIZED: ['AUTHORIZED'],
  FAILED: ['FAILED'],
  CAPTURED: ['AUTHORIZED', 'CAPTURED'],
  CANCELLED: ['AUTHORIZED', 'CANCELLED'],
};

const isValid = (from: PaymentStatus, to: PaymentStatus) =>
  VALID_TRANSITIONS.some(([f, t]) => f === from && t === to);

const ALL_PAIRS = ALL_STATUSES.flatMap((from) =>
  ALL_STATUSES.map((to) => [from, to] as const),
);
const CHANGING_PAIRS = ALL_PAIRS.filter(([from, to]) => from !== to);

async function insertEvent(client: Client, paymentId: string) {
  const result = await client.query<{ id: string }>(
    `INSERT INTO payment_events
       (payment_id, from_status, to_status, reason, source_ref, occurred_at)
     VALUES ($1, NULL, 'CREATION_PENDING', 'api.create', 'test', NOW())
     RETURNING id`,
    [paymentId],
  );
  return result.rows[0]?.id ?? '';
}

describe('Payment status guards (Postgres + Flyway reales)', () => {
  let database: MigratedPostgres | undefined;
  let client: Client;

  beforeAll(async () => {
    database = await startMigratedPostgres();
    client = new Client({ connectionString: database.connectionUri });
    await client.connect();
  });

  afterAll(async () => {
    // `database` solo existe si las migraciones se aplicaron.
    if (database) {
      await client.end();
      await database.stop();
    }
  });

  async function insertPayment(
    status: string = INITIAL_STATUS,
  ): Promise<string> {
    const id = randomUUID();
    await client.query(
      `INSERT INTO payments (id, status, amount_minor, currency, exponent, provider)
       VALUES ($1, $2, 1000, 'USD', 2, 'fake')`,
      [id, status],
    );
    return id;
  }

  async function updateStatus(id: string, status: PaymentStatus) {
    await client.query('UPDATE payments SET status = $2 WHERE id = $1', [
      id,
      status,
    ]);
  }

  async function paymentIn(status: PaymentStatus): Promise<string> {
    const id = await insertPayment();
    for (const step of PATH_TO[status]) {
      await updateStatus(id, step);
    }
    return id;
  }

  async function currentStatus(id: string): Promise<string> {
    const result = await client.query<{ status: string }>(
      'SELECT status FROM payments WHERE id = $1',
      [id],
    );
    return result.rows[0]?.status ?? '';
  }

  describe('transiciones de payments.status', () => {
    it('validTransitions_AreExactlyTheSevenOfTheDomainMachine', () => {
      expect(VALID_TRANSITIONS).toHaveLength(7);
    });

    it.each(CHANGING_PAIRS)(
      'update_%s_to_%s_RespectsTheStateMachine',
      async (from, to) => {
        const id = await paymentIn(from);

        const attempt = updateStatus(id, to);

        if (isValid(from, to)) {
          await expect(attempt).resolves.toBeUndefined();
          expect(await currentStatus(id)).toBe(to);
        } else {
          await expect(attempt).rejects.toMatchObject({
            code: ERR_INVALID_TRANSITION,
          });
          expect(await currentStatus(id)).toBe(from);
        }
      },
    );

    it.each(ALL_STATUSES)(
      'update_%s_toTheSameStatus_IsAllowed',
      async (status) => {
        const id = await paymentIn(status);

        await expect(updateStatus(id, status)).resolves.toBeUndefined();
      },
    );

    it('update_OtherColumnsOfTerminalPayment_IsAllowed', async () => {
      const id = await paymentIn('CAPTURED');

      await expect(
        client.query(
          'UPDATE payments SET version = version + 1 WHERE id = $1',
          [id],
        ),
      ).resolves.toBeDefined();
    });
  });

  describe('estado inicial de payments', () => {
    it('insert_CreationPending_IsAllowed', async () => {
      await expect(insertPayment('CREATION_PENDING')).resolves.toBeDefined();
    });

    it.each(ALL_STATUSES.filter((status) => status !== INITIAL_STATUS))(
      'insert_%s_IsRejected',
      async (status) => {
        await expect(insertPayment(status)).rejects.toMatchObject({
          code: ERR_INVALID_INITIAL_STATUS,
        });
      },
    );

    it('insert_StatusOutsideTheDomain_IsRejectedByTheDomainCheck', async () => {
      await expect(insertPayment('NOT_A_STATUS')).rejects.toMatchObject({
        code: ERR_CHECK_VIOLATION,
      });
    });
  });

  describe('payment_events es solo-agregar', () => {
    it('insert_Event_IsAllowed', async () => {
      const paymentId = await insertPayment();

      await expect(insertEvent(client, paymentId)).resolves.not.toBe('');
    });

    it('update_Event_IsRejected', async () => {
      const eventId = await insertEvent(client, await insertPayment());

      await expect(
        client.query("UPDATE payment_events SET reason = 'x' WHERE id = $1", [
          eventId,
        ]),
      ).rejects.toMatchObject({ code: ERR_APPEND_ONLY });
    });

    it('delete_Event_IsRejected', async () => {
      const eventId = await insertEvent(client, await insertPayment());

      await expect(
        client.query('DELETE FROM payment_events WHERE id = $1', [eventId]),
      ).rejects.toMatchObject({ code: ERR_APPEND_ONLY });
    });

    it('truncate_Events_IsRejected', async () => {
      await insertEvent(client, await insertPayment());

      await expect(
        client.query('TRUNCATE payment_events'),
      ).rejects.toMatchObject({ code: ERR_APPEND_ONLY });
    });

    it('insert_EventWithoutFromStatusButNotCreation_IsRejected', async () => {
      const paymentId = await insertPayment();

      await expect(
        client.query(
          `INSERT INTO payment_events
             (payment_id, from_status, to_status, reason, source_ref, occurred_at)
           VALUES ($1, NULL, 'CAPTURED', 'api.capture', 'test', NOW())`,
          [paymentId],
        ),
      ).rejects.toMatchObject({ code: ERR_CHECK_VIOLATION });
    });
  });
});
