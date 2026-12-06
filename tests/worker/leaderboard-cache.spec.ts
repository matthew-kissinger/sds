// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../../worker/src/index';
import { publishLeaderboardSnapshot } from '../../worker/src/leaderboardSnapshot';
import { createTestD1, sqliteAvailable, type TestD1 } from './helpers/d1-sqlite';

describe.skipIf(!sqliteAvailable)('public leaderboard cache', () => {
  let database: TestD1;
  let cache: Map<string, { bytes: ArrayBuffer; headers: Headers }>;
  let match: ReturnType<typeof vi.fn<(key: string) => Promise<Response | undefined>>>;
  let put: ReturnType<typeof vi.fn<(key: string, response: Response) => Promise<void>>>;
  let bucket: R2Bucket | undefined;
  const query = 'mode=solo&scene=field-v3&sheepCount=25&limit=10';
  const sunday = Date.UTC(2026, 11, 6, 23, 59, 59);
  const monday = sunday + 1000;

  beforeEach(() => {
    database = createTestD1();
    bucket = undefined;
    cache = new Map();
    match = vi.fn(async (key: string) => {
      const entry = cache.get(key);
      return entry ? new Response(entry.bytes, { headers: entry.headers }) : undefined;
    });
    put = vi.fn(async (key: string, response: Response) => {
      cache.set(key, { bytes: await response.arrayBuffer(), headers: response.headers });
    });
    vi.stubGlobal('caches', { default: { match, put } });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    database.close();
  });

  function requestBoard(query: string, background: Promise<unknown>[]) {
    const ctx = {
      waitUntil(promise: Promise<unknown>) { background.push(promise); },
      passThroughOnException() {},
    } as ExecutionContext;
    return worker.fetch(
      new Request(`https://sds.test/api/leaderboard?${query}`),
      { DB: database.db, LEADERBOARD_SNAPSHOTS: bucket,
        JWT_SECRET: 'test-secret', ASSETS: { fetch: async () => new Response() } } as Parameters<typeof worker.fetch>[1],
      ctx,
    );
  }

  async function board(query: string) {
    const background: Promise<unknown>[] = [];
    const response = await requestBoard(query, background);
    for (const task of background) await task;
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
    expect(put.mock.calls[0]?.[1].headers.get('cache-control')).toBe('public, max-age=86400');
  });

  it('returns a marked snapshot after one second and replaces it when D1 finishes', async () => {
    vi.useFakeTimers();
    const query = 'mode=solo&scene=field-v3&sheepCount=25&limit=10';
    await board(query);
    await vi.advanceTimersByTimeAsync(30_001);
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => { release = resolve; });
    const prepare = database.db.prepare.bind(database.db);
    vi.spyOn(database.db, 'prepare').mockImplementationOnce((query: string) => ({
      bind: (...params: unknown[]) => ({
        async all() {
          await blocked;
          return prepare(query).bind(...params).all();
        },
      }),
    }));
    const background: Promise<unknown>[] = [];
    const pending = requestBoard(query, background);

    await vi.advanceTimersByTimeAsync(1000);
    const snapshot = await pending;
    expect(snapshot.headers.get('server-timing')).toBe('leaderboard-cache;desc="snapshot"');
    expect(snapshot.headers.get('cache-control')).toBe('no-store');
    expect(await snapshot.json()).toEqual({ entries: [], snapshot: true });
    expect(put).toHaveBeenCalledTimes(1);

    release();
    for (const task of background) await task;
    expect(put).toHaveBeenCalledTimes(2);
    const hit = await board(query);
    expect(hit.headers.get('server-timing')).toBe('leaderboard-cache;desc="hit"');
    expect(await hit.json()).toEqual({ entries: [] });
  });

  it('serves the live result when the refresh is fast and the fresh window has expired', async () => {
    vi.useFakeTimers();
    const query = 'mode=solo&scene=field-v3&sheepCount=25&limit=10';
    await board(query);
    await vi.advanceTimersByTimeAsync(30_001);

    const refreshed = await board(query);
    expect(refreshed.headers.get('server-timing')).toContain('leaderboard-cache;desc="refresh"');
    expect(await refreshed.json()).toEqual({ entries: [] });
    expect(put).toHaveBeenCalledTimes(2);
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

  function bucketWithSundayBoard() {
    const entry = { rank: 1, displayName: 'Saved', fullName: 'Saved#001', score: 12, formattedScore: '12s',
      persistent_id: 'saved', lastActive: sunday };
    const snapshot = { version: 1, publishedAt: sunday, week: '2026-W49', allTime: { 25: [entry] }, weekly: { 25: [entry] } };
    return { get: vi.fn(async () => ({ size: 650, json: async () => snapshot })) } as unknown as R2Bucket;
  }

  it('serves R2 on an empty edge cache when D1 cannot respond, then reuses the edge copy', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(sunday);
    bucket = bucketWithSundayBoard();
    const read = vi.spyOn(database.db, 'prepare').mockImplementation(() => { throw new Error('D1 unavailable'); });
    const first = await board(query + '&week=current');
    const hit = await board(query + '&week=current');
    expect(first.headers.get('server-timing')).toMatch(/desc="miss", r2/);
    expect(hit.headers.get('server-timing')).toBe('leaderboard-cache;desc="hit"');
    const saved = await first.json();
    expect(saved).toMatchObject({ week: '2026-W49', snapshot: true, publishedAt: sunday, entries: [{ displayName: 'Saved' }] });
    expect(await hit.json()).toEqual(saved);
    expect(bucket.get).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalled();
  });

  it('uses D1 when the edge and R2 have no saved copy', async () => {
    bucket = { get: vi.fn(async () => null) } as unknown as R2Bucket;
    const result = await board(query);
    expect(result.headers.get('server-timing')).toMatch(/desc="miss", d1/);
    expect(await result.json()).toEqual({ entries: [] });
  });

  it('shows updating at the week boundary and caches the eventual D1 board', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(monday);
    bucket = bucketWithSundayBoard();
    let release!: () => void;
    const stalled = new Promise<void>((resolve) => { release = resolve; });
    const prepare = database.db.prepare.bind(database.db);
    vi.spyOn(database.db, 'prepare').mockImplementationOnce((sql: string) => ({
      bind: (...params: unknown[]) => ({
        async all() {
          await stalled;
          return prepare(sql).bind(...params).all();
        },
      }),
    }));
    const background: Promise<unknown>[] = [];
    const pending = requestBoard(query + '&week=current', background);
    await vi.advanceTimersByTimeAsync(1000);
    const updating = await pending;
    expect(updating.headers.get('server-timing')).toBe('leaderboard-cache;desc="rollover"');
    expect(await updating.json()).toMatchObject({ entries: [], week: '2026-W50', updating: true });
    expect(put).not.toHaveBeenCalled();
    const allTime = await board(query);
    expect(await allTime.json()).toMatchObject({ snapshot: true, entries: [{ displayName: 'Saved' }] });
    release();
    for (const task of background) await task;
    const live = await board(query + '&week=current');
    expect(await live.json()).toEqual({ entries: [], week: '2026-W50', weekLabel: 'week of 7 Dec' });
  });

  it('publishes every board together and preserves the object if the next batch fails', async () => {
    const head = vi.fn().mockResolvedValueOnce(null).mockResolvedValue({
      etag: 'previous', customMetadata: { publishedAt: String(sunday) },
    });
    const upload = vi.fn(async (_key: string, _body: string, _options: unknown) => ({ etag: 'previous' }));
    const r2 = { head, put: upload } as unknown as R2Bucket;
    const batch = vi.spyOn(database.db, 'batch').mockImplementation(async (statements) =>
      Promise.all((statements as D1PreparedStatement[]).map(async (statement) => ({
        ...await statement.all(), success: true,
      }))));
    await publishLeaderboardSnapshot(r2, database.db, sunday);
    expect(upload).toHaveBeenCalledTimes(1);
    const [, body, options] = upload.mock.calls[0]!;
    expect(JSON.parse(body)).toEqual({
      version: 1, publishedAt: sunday, week: '2026-W49',
      allTime: { 25: [], 75: [], 200: [] }, weekly: { 25: [], 75: [], 200: [] },
    });
    expect(options).toMatchObject({ onlyIf: { etagDoesNotMatch: '*' } });
    batch.mockRejectedValueOnce(new Error('D1 stalled'));
    await expect(publishLeaderboardSnapshot(r2, database.db, monday)).rejects.toThrow('D1 stalled');
    expect(upload).toHaveBeenCalledTimes(1);
    await publishLeaderboardSnapshot(r2, database.db, monday);
    expect(upload.mock.calls[1]?.[2]).toMatchObject({ onlyIf: { etagMatches: 'previous' } });
  });
});
