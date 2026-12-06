// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { errStr, log } from './log';

const FRESH_FOR_MS = 30_000;
const SNAPSHOT_TTL_SECONDS = 86_400;
const SNAPSHOT_WAIT_MS = 1_000;
const SNAPSHOT_TIME = 'x-sds-board-read-at';

/** Cache only the public top ten. The caller resolves the UTC week before lookup. */
export async function cachedPublicLeaderboard(
  ctx: ExecutionContext,
  origin: string,
  flockSize: number,
  week: string | undefined,
  readBoard: () => Promise<Response>,
): Promise<Response> {
  const cache = typeof caches === 'undefined' ? undefined : caches.default;
  if (!cache) return readBoard();

  const key = new URL('/api/leaderboard/cache-v1', origin);
  key.searchParams.set('sheepCount', String(flockSize));
  if (week) key.searchParams.set('week', week);

  const cached = await cache.match(key.href).catch((error: unknown) => {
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

  const refresh = async () => {
    const started = Date.now();
    const response = await readBoard();
    response.headers.set('cache-control', 'no-store');
    const cacheResult = cached ? 'refresh' : 'miss';
    response.headers.set('server-timing', `leaderboard-cache;desc="${cacheResult}", d1;dur=${Date.now() - started}`);

    const entry = response.clone();
    entry.headers.set(SNAPSHOT_TIME, String(Date.now()));
    entry.headers.set('cache-control', `public, max-age=${SNAPSHOT_TTL_SECONDS}`);
    ctx.waitUntil(cache.put(key.href, entry).catch((error: unknown) => {
      log.warn('leaderboard_cache_error', { operation: 'put', error: errStr(error) });
    }));
    return response;
  };
  if (!cached) return refresh();

  const pending = refresh().catch((error: unknown) => {
    log.warn('leaderboard_refresh_error', { error: errStr(error) });
    return null;
  });
  let timer: ReturnType<typeof setTimeout> | null = null;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), SNAPSHOT_WAIT_MS);
  });
  try {
    const fresh = await Promise.race([pending, deadline]);
    if (fresh) {
      ctx.waitUntil(cached.body?.cancel() ?? Promise.resolve());
      return fresh;
    }

    // The successful refresh will replace the saved board for the next reader.
    ctx.waitUntil(pending.then((response) => response?.body?.cancel()));
    const headers = new Headers(cached.headers);
    headers.delete(SNAPSHOT_TIME);
    headers.delete('content-length');
    headers.delete('content-encoding');
    headers.set('cache-control', 'no-store');
    headers.set('server-timing', 'leaderboard-cache;desc="snapshot"');
    const body = await cached.json<Record<string, unknown>>();
    return Response.json({ ...body, snapshot: true }, { headers });
  } finally {
    clearTimeout(timer);
  }
}
