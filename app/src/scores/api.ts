// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { FLOCK_SIZES, type FlockSize } from '@app/state/store';
import { SCORE_SCENE_ID } from './config';
import type {
  LeaderboardEntry, LeaderboardPage, PlayerProfile, PlayerRun, RegisterReceipt, SubmitReceipt,
} from './types';

type Fetcher = typeof fetch;

export class ScoreApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ScoreApiError';
    this.status = status;
  }
}

interface RawProfile {
  readonly persistent_id?: unknown;
  readonly persistentId?: unknown;
  readonly displayName?: unknown;
  readonly fullName?: unknown;
}

function profileFrom(value: unknown): PlayerProfile {
  const raw = (value ?? {}) as RawProfile;
  const persistentId = raw.persistentId ?? raw.persistent_id;
  if (
    typeof persistentId !== 'string'
    || typeof raw.displayName !== 'string'
    || typeof raw.fullName !== 'string'
  ) throw new ScoreApiError(502, 'invalid player profile');
  return { persistentId, displayName: raw.displayName, fullName: raw.fullName };
}

async function responseJson(response: Response): Promise<Record<string, unknown>> {
  let body: Record<string, unknown> = {};
  try {
    body = await response.json() as Record<string, unknown>;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    // A proxy error page is still represented by its HTTP status below.
  }
  if (!response.ok) {
    throw new ScoreApiError(
      response.status,
      typeof body.error === 'string' ? body.error : `score service returned ${response.status}`,
    );
  }
  return body;
}

export interface ScoreApi {
  register(stored?: { readonly persistentId: string; readonly authSecret: string }): Promise<RegisterReceipt>;
  rename(token: string, displayName: string): Promise<PlayerProfile>;
  submit(token: string, flockSize: FlockSize, seconds: number): Promise<SubmitReceipt | void>;
  leaderboard(flockSize: FlockSize, week?: string, options?: {
    readonly limit?: number;
    readonly signal?: AbortSignal;
  }): Promise<LeaderboardPage>;
  myRuns(token: string): Promise<PlayerRun[]>;
}

const BOARD_RETRY_TIMEOUT_MS = 5_000;
const INTERACTIVE_BOARD_TIMEOUT_MS = 5_000;
const BOARD_BACKUP_DELAY_MS = 2_000;

export function createScoreApi(base: string, fetcher: Fetcher = fetch, requestTimeoutMs = 8_000): ScoreApi {
  const request = async (url: string, init?: RequestInit, timeoutMs = requestTimeoutMs) => {
    const controller = new AbortController();
    const signal = init?.signal;
    const abort = () => controller.abort();
    if (signal?.aborted) abort();
    signal?.addEventListener('abort', abort, { once: true });
    const timeout = globalThis.setTimeout(abort, timeoutMs);
    try {
      return await responseJson(await fetcher(url, { ...init, signal: controller.signal }));
    } finally {
      globalThis.clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
    }
  };

  const post = async (path: string, body: unknown, token?: string) => request(`${base}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

  async function readInteractiveBoard(url: string, signal?: AbortSignal) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) abort();
    signal?.addEventListener('abort', abort, { once: true });

    const timeoutMs = Math.min(INTERACTIVE_BOARD_TIMEOUT_MS, requestTimeoutMs);
    const delayMs = Math.min(BOARD_BACKUP_DELAY_MS, timeoutMs / 2);
    const stillWaiting = Symbol();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const headStart = new Promise<typeof stillWaiting>((resolve) => {
      timer = globalThis.setTimeout(() => resolve(stillWaiting), delayMs);
    });
    try {
      const first = request(url, { signal: controller.signal }, timeoutMs);
      const result = await Promise.race([first, headStart]);
      if (result !== stillWaiting) return result;

      // Keep the original read alive. On a stall, either read may return first.
      const second = request(url, { signal: controller.signal }, timeoutMs - delayMs);
      try {
        return await Promise.any([first, second]);
      } catch (error) {
        if (error instanceof AggregateError) throw error.errors[0];
        throw error;
      }
    } finally {
      globalThis.clearTimeout(timer);
      abort();
      signal?.removeEventListener('abort', abort);
    }
  }

  return {
    async register(stored) {
      const body = stored
        ? { persistentId: stored.persistentId, authSecret: stored.authSecret, nameType: 'random' }
        : { displayName: 'Player', nameType: 'random' };
      const receipt = await post('/api/register', body);
      if (typeof receipt.token !== 'string') throw new ScoreApiError(502, 'registration token absent');
      return {
        token: receipt.token,
        ...(typeof receipt.authSecret === 'string' ? { authSecret: receipt.authSecret } : {}),
        playerProfile: profileFrom(receipt.playerProfile),
      };
    },

    async rename(token, displayName) {
      const receipt = await post('/api/rename', { displayName }, token);
      return profileFrom(receipt.playerProfile);
    },

    async submit(token, flockSize, seconds) {
      const receipt = await post('/api/score', {
        gameMode: 'soloClassic',
        score: seconds,
        additionalData: { sceneId: SCORE_SCENE_ID, sheepCount: flockSize },
      }, token);
      const share: SubmitReceipt = {};
      if (typeof receipt.sharePath === 'string' && receipt.sharePath.startsWith('/c/')) {
        return {
          sharePath: receipt.sharePath,
          ...(typeof receipt.boardRank === 'number' ? { boardRank: receipt.boardRank } : {}),
          ...(typeof receipt.boardPlayers === 'number' ? { boardPlayers: receipt.boardPlayers } : {}),
          ...(typeof receipt.weekRank === 'number' ? { weekRank: receipt.weekRank } : {}),
          ...(typeof receipt.weekPlayers === 'number' ? { weekPlayers: receipt.weekPlayers } : {}),
          ...(typeof receipt.weekLabel === 'string' ? { weekLabel: receipt.weekLabel } : {}),
        };
      }
      return share;
    },

    async myRuns(token) {
      // Authenticated on the server against the token's own persistent id, so
      // there is no player identifier in this URL to tamper with.
      const query = new URLSearchParams({ scene: SCORE_SCENE_ID });
      const receipt = await request(`${base}/api/my-scores?${query}`, {
        headers: { authorization: `Bearer ${token}` },
      });
      if (!Array.isArray(receipt.entries)) throw new ScoreApiError(502, 'run entries absent');
      return receipt.entries.flatMap((value): PlayerRun[] => {
        const raw = (value ?? {}) as Record<string, unknown>;
        // A count the client does not offer is dropped rather than shown: the
        // ranked set is the contract, and a stale row under some other count
        // is not a time the player can compare against anything.
        if (
          typeof raw.score !== 'number'
          || typeof raw.submittedAt !== 'number'
          || !FLOCK_SIZES.includes(raw.sheepCount as FlockSize)
        ) return [];
        // Standing is optional on the wire. A worker that predates it sends
        // neither field, and a run without a rank is shown without one rather
        // than with a wrong one. The week and the share path are the same.
        const standing = typeof raw.boardRank === 'number' && raw.boardRank > 0
          && typeof raw.boardPlayers === 'number' && raw.boardPlayers > 0
          ? { boardRank: raw.boardRank, boardPlayers: raw.boardPlayers }
          : {};
        const week = typeof raw.weekRank === 'number' && raw.weekRank > 0
          && typeof raw.weekPlayers === 'number' && raw.weekPlayers > 0
          && typeof raw.weekLabel === 'string'
          ? { weekRank: raw.weekRank, weekPlayers: raw.weekPlayers, weekLabel: raw.weekLabel }
          : {};
        return [{
          flockSize: raw.sheepCount as FlockSize,
          scoreSeconds: raw.score,
          submittedAt: raw.submittedAt,
          ...standing,
          ...week,
          ...(typeof raw.sharePath === 'string' && raw.sharePath.startsWith('/c/')
            ? { sharePath: raw.sharePath }
            : {}),
        }];
      });
    },

    async leaderboard(flockSize, week, { limit = 100, signal } = {}) {
      const query = new URLSearchParams({
        mode: 'solo',
        scene: SCORE_SCENE_ID,
        sheepCount: String(flockSize),
        limit: String(limit),
      });
      if (week) query.set('week', week);
      const url = `${base}/api/leaderboard?${query}`;
      const receipt = limit === 10
        ? await readInteractiveBoard(url, signal)
        : await request(url, { signal }).catch((error: unknown) => {
          if (signal?.aborted || !(error instanceof DOMException && error.name === 'AbortError')) throw error;
          return request(url, { signal }, Math.min(requestTimeoutMs, BOARD_RETRY_TIMEOUT_MS));
        });
      if (!Array.isArray(receipt.entries)) throw new ScoreApiError(502, 'leaderboard entries absent');
      const entries = receipt.entries.flatMap((value): LeaderboardEntry[] => {
        const raw = (value ?? {}) as Record<string, unknown>;
        const persistentId = raw.persistent_id ?? raw.persistentId;
        if (
          typeof raw.rank !== 'number'
          || typeof persistentId !== 'string'
          || typeof raw.displayName !== 'string'
          || typeof raw.fullName !== 'string'
          || typeof raw.score !== 'number'
        ) return [];
        return [{
          rank: raw.rank,
          persistentId,
          displayName: raw.displayName,
          fullName: raw.fullName,
          scoreSeconds: raw.score,
        }];
      });
      return {
        entries,
        ...(receipt.snapshot === true ? { snapshot: true } : {}),
        ...(typeof receipt.publishedAt === 'number' && Number.isFinite(receipt.publishedAt)
          ? { publishedAt: receipt.publishedAt } : {}),
        ...(receipt.updating === true ? { updating: true } : {}),
        ...(typeof receipt.week === 'string' ? { week: receipt.week } : {}),
        ...(typeof receipt.weekLabel === 'string' ? { weekLabel: receipt.weekLabel } : {}),
      };
    },
  };
}
