import { NotFoundException } from '@nestjs/common';
import request from 'supertest';
import { GamesService } from './games.service';
import { createTestApp, TestContext } from '../test-utils/test-app';

describe('Games - Not Found Game', () => {
  let ctx: TestContext;
  const NON_EXISTENT_GAME_ID = 9999;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('should confirm the game does not exist in the database', async () => {
    const row = await ctx.db.get('SELECT id FROM games WHERE id = ?', [NON_EXISTENT_GAME_ID]);
    expect(row).toBeUndefined();
  });

  it('GET /games/:id should respond with status code 404', async () => {
    const response = await request(ctx.app.getHttpServer()).get(`/games/${NON_EXISTENT_GAME_ID}`);

    expect(response.status).toBe(404);
    expect(response.body.message).toBe(`Game with ID ${NON_EXISTENT_GAME_ID} not found`);
  });

  it('GamesService.findOne should throw NotFoundException', async () => {
    const gamesService = ctx.app.get(GamesService);

    await expect(gamesService.findOne(NON_EXISTENT_GAME_ID)).rejects.toThrow(NotFoundException);
  });
});