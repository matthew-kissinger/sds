// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { SAVED_BOARD_TTL_SECONDS } from './leaderboardSnapshot';
import { errStr, log } from './log';

const FRESH_FOR_MS = 30_000;
const SNAPSHOT_WAIT_MS = 1_000;
const R2_WAIT_MS = 400;
const SNAPSHOT_TIME = 'x-sds-board-read-at';

function withDeadline<T>(pending: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<undefined>((resolve) => { timer = setTimeout(resolve, ms); });
  return Promise.race([pending, deadline]).finally(() => clearTimeout(timer));
}

interface PublishedSource {
  read: () => Promise<{ response: Response; publishedAt: number } | 'rollover' | undefined>;
  updating?: () => Response;
  atRollover: boolean;
}

/** Cache only the public top ten. The caller resolves the UTC week before lookup. */
export async function cachedPublicLeaderboard(
  ctx: ExecutionContext,
  origin: string,
  flockSize: number,
  week: string | undefined,
  readBoard: () => Promise<Response>,
  published?: PublishedSource,
): Promise<Response> {
  const cache = typeof caches === 'undefined' ? undefined : caches.default;
  const key = new URL('/api/leaderboard/cache-v2', origin);
  key.searchParams.set('sheepCount', String(flockSize));
  if (week) key.searchParams.set('week', week);

  const cached = await cache?.match(key.href).catch((error: unknown) => {
    log.warn('leaderboard_cache_error', { operation: 'match', error: errStr(error) });
    return undefined;
  });
  if (cached && Date.now() - Number(cached.headers.get(SNAPSHOT_TIME) ?? Date.now()) < FRESH_FOR_MS) {
    const response = new Response(cached.body, cached);
    response.headers.delete(SNAPSHOT_TIME);
    response.headers.set('cache-control', 'no-store');
    response.headers.set('server-timing', 'leaderboard-cache;desc="hit"');
    return response;
  }

  const save = (response: Response, ttl: number) => {
    if (!cache || ttl < 1) return;
    const entry = response.clone();
    entry.headers.set(SNAPSHOT_TIME, String(Date.now()));
    entry.headers.set('cache-control', `public, max-age=${ttl}`);
    ctx.waitUntil(cache.put(key.href, entry).catch((error: unknown) => {
      log.warn('leaderboard_cache_error', { operation: 'put', error: errStr(error) });
    }));
  };
  const cacheResult = cached ? 'refresh' : 'miss';
  const startedR2 = Date.now();
  const saved = published && await withDeadline(published.read().catch((error: unknown) => {
    log.warn('leaderboard_snapshot_read_error', { error: errStr(error) });
    return undefined;
  }), R2_WAIT_MS);
  if (saved && saved !== 'rollover') {
    const { response, publishedAt } = saved;
    response.headers.set('cache-control', 'no-store');
    response.headers.set('server-timing', `leaderboard-cache;desc="${cacheResult}", r2;dur=${Date.now() - startedR2}`);
    const remaining = SAVED_BOARD_TTL_SECONDS - Math.ceil((Date.now() - publishedAt) / 1000);
    save(response, remaining);
    if (cached?.body) ctx.waitUntil(cached.body.cancel());
    return response;
  }

  const refresh = async () => {
    const started = Date.now();
    const response = await readBoard();
    response.headers.set('cache-control', 'no-store');
    response.headers.set('server-timing', `leaderboard-cache;desc="${cacheResult}", d1;dur=${Date.now() - started}`);
    save(response, SAVED_BOARD_TTL_SECONDS);
    return response;
  };
  const updating = (saved === 'rollover' || published?.atRollover) ? published?.updating : undefined;
  if (!cached && !updating) return refresh();

  const pending = refresh().catch((error: unknown) => {
    log.warn('leaderboard_refresh_error', { error: errStr(error) });
    return undefined;
  });
  const fresh = await withDeadline(pending, SNAPSHOT_WAIT_MS);
  if (fresh) {
    if (cached?.body) ctx.waitUntil(cached.body.cancel());
    return fresh;
  }

  // A successful refresh will save the board for the next reader.
  ctx.waitUntil(pending.then((response) => response?.body?.cancel()));
  if (!cached && updating) {
    const response = updating();
    response.headers.set('cache-control', 'no-store');
    response.headers.set('server-timing', 'leaderboard-cache;desc="rollover"');
    return response;
  }
  const headers = new Headers(cached?.headers);
  headers.delete(SNAPSHOT_TIME);
  headers.delete('content-length');
  headers.delete('content-encoding');
  headers.set('cache-control', 'no-store');
  headers.set('server-timing', 'leaderboard-cache;desc="snapshot"');
  const body = await cached?.json<Record<string, unknown>>();
  return Response.json({ ...body, snapshot: true }, { headers });
}
