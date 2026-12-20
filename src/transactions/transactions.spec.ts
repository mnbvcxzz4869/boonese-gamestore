import request from 'supertest';
import { createTestApp, TestContext } from '../test-utils/test-app';

describe('POST /transactions/purchase', () => {
  let ctx: TestContext;

  // Seed data: user 2 = regular USER, game 1 & game 2 each have 3 AVAILABLE keys
  const REGULAR_USER_ID = 2;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  describe('Successful Purchase Workflow', () => {
    const GAME_ID = 1;
    let response: request.Response;

    beforeAll(async () => {
      response = await request(ctx.app.getHttpServer())
        .post('/transactions/purchase')
        .send({ userId: REGULAR_USER_ID, gameId: GAME_ID });
    });

    it('should return status code 201', () => {
      expect(response.status).toBe(201);
    });

    it('should return the assigned activation key in the response body', () => {
      expect(response.body.key).toBeDefined();
      expect(typeof response.body.key).toBe('string');
      expect(response.body.key).toMatch(/^GTA06-/);
      expect(response.body.transactionId).toEqual(expect.any(Number));
    });

    it("should update the purchased key's status to 'SOLD' in the database", async () => {
      const key = await ctx.db.get<{ status: string }>(
        'SELECT status FROM game_keys WHERE key_code = ?',
        [response.body.key],
      );
      expect(key).toBeDefined();
      expect(key!.status).toBe('SOLD');
    });

    it('should create exactly one transaction row linked to the user, game and key', async () => {
      const tx = await ctx.db.get<any>(
        `SELECT t.user_id, t.game_id, k.key_code
           FROM transactions t JOIN game_keys k ON t.game_key_id = k.id
          WHERE t.id = ?`,
        [response.body.transactionId],
      );
      expect(tx).toMatchObject({
        user_id: REGULAR_USER_ID,
        game_id: GAME_ID,
        key_code: response.body.key,
      });
    });
  });

  describe('Out of Stock Validation', () => {
    const GAME_ID = 2;
    let transactionsBefore: number;
    let response: request.Response;

    const countTransactions = async () =>
      (await ctx.db.get<{ count: number }>('SELECT COUNT(*) AS count FROM transactions'))!.count;

    beforeAll(async () => {
      // Exhaust the inventory: no key of this game is 'AVAILABLE' anymore
      await ctx.db.run("UPDATE game_keys SET status = 'SOLD' WHERE game_id = ?", [GAME_ID]);
      transactionsBefore = await countTransactions();

      response = await request(ctx.app.getHttpServer())
        .post('/transactions/purchase')
        .send({ userId: REGULAR_USER_ID, gameId: GAME_ID });
    });

    it('should confirm the game really has no AVAILABLE keys left', async () => {
      const row = await ctx.db.get<{ count: number }>(
        "SELECT COUNT(*) AS count FROM game_keys WHERE game_id = ? AND status = 'AVAILABLE'",
        [GAME_ID],
      );
      expect(row!.count).toBe(0);
    });

    it('should reject the request with status code 400', () => {
      expect(response.status).toBe(400);
      expect(response.body.message).toContain('No available game keys');
    });

    it('should not create a new record in the transactions table', async () => {
      expect(await countTransactions()).toBe(transactionsBefore);
    });
  });

  describe('Not Found Game (purchase)', () => {
    it('should respond with 404 and create no transaction when the game does not exist', async () => {
      const before = (await ctx.db.get<{ count: number }>('SELECT COUNT(*) AS count FROM transactions'))!.count;

      const response = await request(ctx.app.getHttpServer())
        .post('/transactions/purchase')
        .send({ userId: REGULAR_USER_ID, gameId: 9999 });

      const after = (await ctx.db.get<{ count: number }>('SELECT COUNT(*) AS count FROM transactions'))!.count;

      expect(response.status).toBe(404);
      expect(after).toBe(before);
    });
  });
});
