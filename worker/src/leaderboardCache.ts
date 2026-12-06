// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { errStr, log } from './log';

const EDGE_TTL_SECONDS = 30;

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
  if (cached) {
    const response = new Response(cached.body, cached);
    response.headers.set('cache-control', 'no-store');
    response.headers.set('server-timing', 'leaderboard-cache;desc="hit"');
    return response;
  }

  const started = Date.now();
  const response = await readBoard();
  response.headers.set('cache-control', 'no-store');
  response.headers.set('server-timing', `leaderboard-cache;desc="miss", d1;dur=${Date.now() - started}`);

  const entry = response.clone();
  entry.headers.set('cache-control', `public, max-age=${EDGE_TTL_SECONDS}`);
  ctx.waitUntil(cache.put(key.href, entry).catch((error: unknown) => {
    log.warn('leaderboard_cache_error', { operation: 'put', error: errStr(error) });
  }));
  return response;
}
