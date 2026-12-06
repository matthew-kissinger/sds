// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../../worker/src/index';
import { createTestD1, sqliteAvailable, type TestD1 } from './helpers/d1-sqlite';

describe.skipIf(!sqliteAvailable)('public leaderboard cache', () => {
  let database: TestD1;
  let cache: Map<string, Response>;
  let match: ReturnType<typeof vi.fn<(key: string) => Promise<Response | undefined>>>;
  let put: ReturnType<typeof vi.fn<(key: string, response: Response) => Promise<void>>>;

  beforeEach(() => {
    database = createTestD1();
    cache = new Map();
    match = vi.fn(async (key: string) => cache.get(key)?.clone());
    put = vi.fn(async (key: string, response: Response) => { cache.set(key, response); });
    vi.stubGlobal('caches', { default: { match, put } });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    database.close();
  });

  async function board(query: string) {
    const background: Promise<unknown>[] = [];
    const ctx = {
      waitUntil(promise: Promise<unknown>) { background.push(promise); },
      passThroughOnException() {},
    } as ExecutionContext;
    const response = await worker.fetch(
      new Request(`https://sds.test/api/leaderboard?${query}`),
      { DB: database.db, JWT_SECRET: 'test-secret', ASSETS: { fetch: async () => new Response() } } as Parameters<typeof worker.fetch>[1],
      ctx,
    );
    await Promise.all(background);
    return response;
  }

  it('reuses the public result across duplicate URLs while skipping the database', async () => {
    const query = 'mode=solo&scene=field-v3&sheepCount=25';
    const read = vi.spyOn(database.db, 'prepare');
    const miss = await board(`${query}&limit=10`);
    const hit = await board(`unused=1&${query}`);

    expect(miss.status).toBe(200);
    expect(hit.headers.get('server-timing')).toBe('leaderboard-cache;desc="hit"');
    expect(hit.headers.get('cache-control')).toBe('no-store');
    expect(await hit.json()).toEqual(await miss.json());
    expect(read).toHaveBeenCalledTimes(1);
    expect(put.mock.calls[0]?.[1].headers.get('cache-control')).toBe('public, max-age=30');
  });

  it('keeps flock sizes separate and resolves current week before caching', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 6, 23, 59, 59));
    const current = 'mode=solo&scene=field-v3&limit=10&week=current';
    const sunday = await board(`${current}&sheepCount=25`);
    await board(`${current}&sheepCount=75`);
    now.mockReturnValue(Date.UTC(2026, 11, 7));
    const monday = await board(`${current}&sheepCount=25`);

    expect(await sunday.json()).toMatchObject({ week: '2026-W49' });
    expect(await monday.json()).toMatchObject({ week: '2026-W50' });
    expect(put).toHaveBeenCalledTimes(3);
  });

  it('bypasses the cache for legacy, top-100 and explicitly dated boards', async () => {
    for (const query of [
      'mode=solo&scene=field&sheepCount=200&limit=10',
      'mode=solo&scene=field-v3&sheepCount=25&limit=100',
      'mode=solo&scene=field-v3&sheepCount=25&limit=10&week=2026-W49',
    ]) {
      expect((await board(query)).status).toBe(200);
    }
    expect(match).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });
});
