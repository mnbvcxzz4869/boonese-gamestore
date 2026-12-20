import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { AppModule } from '../app.module';
import { SqliteService } from '../database/sqlite.service';

export interface TestContext {
  app: INestApplication;
  db: SqliteService;
  close: () => Promise<void>;
}

export async function createTestApp(): Promise<TestContext> {
  const originalCwd = process.cwd();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'boonese-test-'));
  process.chdir(tmpDir);

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication();
  await app.init();

  const db = app.get(SqliteService);

  const close = async () => {
    await app.close();
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  };

  return { app, db, close };
}
