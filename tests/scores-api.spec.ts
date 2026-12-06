// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createScoreApi } from '@app/scores/api';

describe('score API boundary', () => {
  afterEach(() => vi.useRealTimers());

  it('registers with a server-random name and submits only the v3 solo partition', async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      requests.push({ url, init });
      if (url.endsWith('/api/register')) {
        return Response.json({
          token: 'jwt', authSecret: 'secret',
          playerProfile: {
            persistent_id: 'pid-1', displayName: 'GentleGuide', fullName: 'GentleGuide#0001',
          },
        });
      }
      if (url.endsWith('/api/score')) return Response.json({ success: true });
      return Response.json({ entries: [] });
    }) as typeof fetch;
    const api = createScoreApi('https://scores.test', fetcher);

    await api.register();
    await api.submit('jwt', 75, 92.5);

    expect(JSON.parse(String(requests[0]!.init?.body))).toEqual({
      displayName: 'Player', nameType: 'random',
    });
    expect(JSON.parse(String(requests[1]!.init?.body))).toEqual({
      gameMode: 'soloClassic',
      score: 92.5,
      additionalData: { sceneId: 'field-v3', sheepCount: 75 },
    });
    expect((requests[1]!.init?.headers as Record<string, string>).authorization).toBe('Bearer jwt');
  });

  it('reads the count-specific solo board and normalizes its public entries', async () => {
    let requested = '';
    const fetcher = (async (input: string | URL | Request) => {
      requested = String(input);
      return Response.json({
        entries: [{
          rank: 1, persistent_id: 'pid-1', displayName: 'SteadyCollie',
          fullName: 'SteadyCollie#0001', score: 64.25,
        }],
      });
    }) as typeof fetch;
    const page = await createScoreApi('https://scores.test', fetcher).leaderboard(25);
    const entries = page.entries;
    const url = new URL(requested);

    expect(url.pathname).toBe('/api/leaderboard');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      mode: 'solo', scene: 'field-v3', sheepCount: '25', limit: '100',
    });
    expect(entries).toEqual([{
      rank: 1, persistentId: 'pid-1', displayName: 'SteadyCollie',
      fullName: 'SteadyCollie#0001', scoreSeconds: 64.25,
    }]);
  });

  it('aborts a score request that exceeds the fail-soft timeout', async () => {
    const fetcher = ((_input: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    })) as typeof fetch;

    await expect(createScoreApi('https://scores.test', fetcher, 5).register()).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('only makes one interactive read when the board loads promptly', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ entries: [] }));
    const api = createScoreApi('https://scores.test', fetcher);

    await expect(api.leaderboard(25, undefined, { limit: 10 })).resolves.toEqual({ entries: [] });
    await vi.advanceTimersByTimeAsync(8000);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('starts one backup read after two seconds and cancels the slower original', async () => {
    vi.useFakeTimers();
    const urls: string[] = [];
    let original: AbortSignal | null | undefined;
    const fetcher: typeof fetch = async (input, init) => {
      urls.push(String(input));
      if (urls.length === 1) {
        original = init?.signal;
        await new Promise<void>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
        });
      }
      return Response.json({ entries: [], week: '2026-W49', weekLabel: '30 Nov' });
    };
    const api = createScoreApi('https://scores.test', fetcher);
    const pending = api.leaderboard(200, 'current', { limit: 10 });

    await vi.advanceTimersByTimeAsync(1999);
    expect(urls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toMatchObject({
      entries: [], week: '2026-W49',
    });
    const url = 'https://scores.test/api/leaderboard?mode=solo&scene=field-v3&sheepCount=200&limit=10&week=current';
    expect(urls).toEqual([url, url]);
    expect(original?.aborted).toBe(true);
  });

  it('still accepts the original result after starting the backup', async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    let finishOriginal!: (response: Response) => void;
    const fetcher: typeof fetch = async (_input, init) => {
      const signal = init?.signal;
      if (!signal) throw new Error('Request signal missing');
      signals.push(signal);
      return new Promise<Response>((resolve, reject) => {
        if (signals.length === 1) finishOriginal = resolve;
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    };
    const pending = createScoreApi('https://scores.test', fetcher).leaderboard(25, undefined, { limit: 10 });

    await vi.advanceTimersByTimeAsync(2000);
    expect(signals.map((signal) => signal.aborted)).toEqual([false, false]);
    finishOriginal(Response.json({ entries: [] }));
    await expect(pending).resolves.toEqual({ entries: [] });
    expect(signals[1]?.aborted).toBe(true);
  });

  it('limits an interactive read and its backup to five seconds total', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>(async (_input, init) => {
      const signal = init?.signal;
      return new Promise<Response>((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    });
    const result = createScoreApi('https://scores.test', fetcher).leaderboard(25, undefined, { limit: 10 });
    const rejected = expect(result).rejects.toMatchObject({ name: 'AbortError' });

    await vi.advanceTimersByTimeAsync(5000);
    await rejected;
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('does not retry when the caller cancels the read', async () => {
    let attempts = 0;
    const fetcher: typeof fetch = async (_input, init) => {
      attempts++;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
      });
    };
    const controller = new AbortController();
    const pending = createScoreApi('https://scores.test', fetcher).leaderboard(75, undefined, {
      limit: 10,
      signal: controller.signal,
    });

    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(attempts).toBe(1);
  });
});
