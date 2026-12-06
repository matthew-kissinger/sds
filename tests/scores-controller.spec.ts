// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { beforeEach, describe, expect, it } from 'vitest';
import { ScoreApiError, type ScoreApi } from '@app/scores/api';
import { createScoresController } from '@app/scores/controller';
import type { IdentityStorage } from '@app/scores/storage';
import { resetScoreStore, useScoreStore } from '@app/scores/store';
import type { ScoreIdentity } from '@app/scores/types';

function memoryStorage(initial: ScoreIdentity | null = null): IdentityStorage & { value: ScoreIdentity | null } {
  return {
    value: initial,
    load() { return this.value; },
    save(identity) { this.value = identity; },
    clear() { this.value = null; },
  };
}

const freshReceipt = {
  token: 'token-new', authSecret: 'secret-new',
  playerProfile: { persistentId: 'pid-new', displayName: 'CalmKeeper', fullName: 'CalmKeeper#0001' },
};

beforeEach(() => resetScoreStore());

describe('scores controller', () => {
  it('replaces invalid stored credentials with a fresh server identity', async () => {
    const storage = memoryStorage({
      persistentId: 'pid-old', authSecret: 'secret-old',
      displayName: 'OldName', fullName: 'OldName#0001',
    });
    const registerCalls: unknown[] = [];
    const api: ScoreApi = {
      async register(stored) {
        registerCalls.push(stored);
        if (stored) throw new ScoreApiError(401, 'auth required');
        return freshReceipt;
      },
      async rename() { return freshReceipt.playerProfile; },
      async submit() {},
      async myRuns() { return []; },
      async leaderboard() { return { entries: [] }; },
    };

    const identity = await createScoresController(api, storage).ensureIdentity();

    expect(registerCalls).toEqual([
      { persistentId: 'pid-old', authSecret: 'secret-old' },
      undefined,
    ]);
    expect(identity?.displayName).toBe('CalmKeeper');
    expect(storage.value?.persistentId).toBe('pid-new');
    expect(useScoreStore.getState().identityStatus).toBe('ready');
  });

  it('refreshes an expired token, records seconds, and resolves the player rank', async () => {
    const storage = memoryStorage({
      persistentId: 'pid-1', authSecret: 'secret-1',
      displayName: 'GentleGuide', fullName: 'GentleGuide#0001',
    });
    let registration = 0;
    let submissions = 0;
    const api: ScoreApi = {
      async register() {
        registration += 1;
        return {
          token: `token-${registration}`,
          playerProfile: { persistentId: 'pid-1', displayName: 'GentleGuide', fullName: 'GentleGuide#0001' },
        };
      },
      async rename() { return { persistentId: 'pid-1', displayName: 'GentleGuide', fullName: 'GentleGuide#0001' }; },
      async submit(token, count, seconds) {
        submissions += 1;
        expect(count).toBe(200);
        expect(seconds).toBe(123.4);
        if (token === 'token-1') throw new ScoreApiError(401, 'expired');
      },
      async myRuns() { return []; },
      async leaderboard() {
        return { entries: [{
          rank: 7, persistentId: 'pid-1', displayName: 'GentleGuide',
          fullName: 'GentleGuide#0001', scoreSeconds: 123.4,
        }] };
      },
    };
    const controller = createScoresController(api, storage);

    await controller.submit({ flockSize: 200, completionTimeMs: 123400, completionTick: 7404 });

    expect(registration).toBe(2);
    expect(submissions).toBe(2);
    expect(useScoreStore.getState()).toMatchObject({
      submissionStatus: 'ready', rank: 7, submissionMessage: 'Online rank 7.',
    });
  });

  it('resolves rank against a fresh identity minted after invalid credentials', async () => {
    const storage = memoryStorage({
      persistentId: 'pid-old', authSecret: 'secret-old',
      displayName: 'OldName', fullName: 'OldName#0001',
    });
    let registration = 0;
    const api: ScoreApi = {
      async register(stored) {
        registration += 1;
        if (registration === 1 && stored) throw new ScoreApiError(401, 'invalid credentials');
        return freshReceipt;
      },
      async rename() { return freshReceipt.playerProfile; },
      async submit() {},
      async myRuns() { return []; },
      async leaderboard() {
        return { entries: [{
          rank: 4, persistentId: 'pid-new', displayName: 'CalmKeeper',
          fullName: 'CalmKeeper#0001', scoreSeconds: 80,
        }] };
      },
    };

    await createScoresController(api, storage).submit({
      flockSize: 75, completionTimeMs: 80000, completionTick: 4800,
    });

    expect(useScoreStore.getState()).toMatchObject({
      submissionStatus: 'ready', rank: 4, submissionMessage: 'Online rank 4.',
    });
  });

  it('keeps completion fail-soft when registration is offline', async () => {
    const api: ScoreApi = {
      async register() { throw new TypeError('offline'); },
      async rename() { throw new TypeError('offline'); },
      async submit() { throw new TypeError('offline'); },
      async myRuns() { return []; },
      async leaderboard() { throw new TypeError('offline'); },
    };
    const controller = createScoresController(api, memoryStorage());

    await controller.submit({ flockSize: 25, completionTimeMs: 50000, completionTick: 3000 });

    expect(useScoreStore.getState()).toMatchObject({
      identityStatus: 'offline', submissionStatus: 'offline',
      submissionMessage: 'Your local time is safe. The online board is unavailable.',
    });
  });

  it('loads every run a player has finished, not just their best', async () => {
    // The defect this covers is a reporting one: a player's slower second run
    // was recorded and then aggregated out of the board, which reads as the
    // run not having counted. Two runs at the same flock size, one slower,
    // must BOTH survive the round trip - a board query would return one.
    const storage = memoryStorage({
      persistentId: 'pid-1', authSecret: 'secret-1',
      displayName: 'GentleGuide', fullName: 'GentleGuide#0001',
    });
    let seenToken = '';
    const api: ScoreApi = {
      async register() { return freshReceipt; },
      async rename() { return freshReceipt.playerProfile; },
      async submit() {},
      async myRuns(token) {
        seenToken = token;
        return [
          { flockSize: 75, scoreSeconds: 91.5, submittedAt: 200 },
          { flockSize: 75, scoreSeconds: 64.25, submittedAt: 100 },
          { flockSize: 25, scoreSeconds: 30, submittedAt: 50 },
        ];
      },
      async leaderboard() { return { entries: [] }; },
    };

    await createScoresController(api, storage).loadMyRuns();

    expect(seenToken).toBe('token-new');
    expect(useScoreStore.getState().runsStatus).toBe('ready');
    expect(useScoreStore.getState().runs).toHaveLength(3);
    // The slower 75 run is present alongside the faster one, across sizes.
    expect(useScoreStore.getState().runs.map((run) => run.scoreSeconds))
      .toEqual([91.5, 64.25, 30]);
  });

  it('keeps a player history read fail-soft when the service is unavailable', async () => {
    const api: ScoreApi = {
      async register() { throw new TypeError('offline'); },
      async rename() { throw new TypeError('offline'); },
      async submit() {},
      async myRuns() { throw new TypeError('offline'); },
      async leaderboard() { return { entries: [] }; },
    };

    await createScoresController(api, memoryStorage()).loadMyRuns();

    expect(useScoreStore.getState()).toMatchObject({
      runsStatus: 'offline', runs: [],
      runsMessage: 'Your times are unavailable. Play still works.',
    });
  });

  it('loads a public board without requiring a player identity', async () => {
    let registered = false;
    const api: ScoreApi = {
      async register() { registered = true; return freshReceipt; },
      async rename() { return freshReceipt.playerProfile; },
      async submit() {},
      async myRuns() { return []; },
      async leaderboard(flockSize, week, options) {
        expect(flockSize).toBe(75);
        expect(week).toBeUndefined();
        expect(options?.limit).toBe(10);
        return { entries: [{
          rank: 1, persistentId: 'pid-fast', displayName: 'SwiftShepherd',
          fullName: 'SwiftShepherd#0001', scoreSeconds: 64.25,
        }] };
      },
    };

    await createScoresController(api, memoryStorage()).loadBoard(75);

    expect(registered).toBe(false);
    expect(useScoreStore.getState()).toMatchObject({
      boardStatus: 'ready', boardFlockSize: 75,
      boardEntries: [{ displayName: 'SwiftShepherd', scoreSeconds: 64.25 }],
    });
  });

  describe('rename', () => {
    const saved: ScoreIdentity = {
      persistentId: 'pid-1', authSecret: 'secret-1',
      displayName: 'OldName', fullName: 'OldName#0001',
    };
    const renamed = { ...saved, displayName: 'Bracken', fullName: 'Bracken#0001' };
    const api = (rename?: ScoreApi['rename']): ScoreApi => ({
      async register() {
        return { token: 'token-1', playerProfile: { persistentId: 'pid-1', displayName: 'OldName', fullName: 'OldName#0001' } };
      },
      rename: rename ?? (async () => ({ persistentId: 'pid-1', displayName: 'Bracken', fullName: 'Bracken#0001' })),
      async submit() {},
      async myRuns() { return []; },
      async leaderboard() { return { entries: [] }; },
    });

    it('saves the new name with the secret it already had', async () => {
      const storage = memoryStorage(saved);
      const controller = createScoresController(api(), storage);
      await controller.ensureIdentity();

      expect(await controller.rename('Bracken')).toBe(true);

      expect(storage.value).toEqual(renamed);
      expect(useScoreStore.getState().identity).toEqual(renamed);
    });

    it('takes the secret from storage while storage has one', async () => {
      const storage = memoryStorage(saved);
      const controller = createScoresController(api(), storage);
      await controller.ensureIdentity();
      storage.value = { ...saved, authSecret: 'secret-from-another-tab' };

      expect(await controller.rename('Bracken')).toBe(true);

      expect(storage.value).toEqual({ ...renamed, authSecret: 'secret-from-another-tab' });
    });

    it('puts the identity back when storage lost it while the page was open', async () => {
      const storage = memoryStorage(saved);
      const controller = createScoresController(api(), storage);
      await controller.ensureIdentity();
      storage.clear();

      expect(await controller.rename('Bracken')).toBe(true);

      expect(storage.value).toEqual(renamed);
    });

    it('leaves what is saved alone when the service refuses the name', async () => {
      const storage = memoryStorage(saved);
      const controller = createScoresController(api(async () => {
        throw new ScoreApiError(400, 'bad name');
      }), storage);
      await controller.ensureIdentity();

      expect(await controller.rename('Bracken')).toBe(false);

      expect(storage.value).toEqual(saved);
      expect(useScoreStore.getState().identity).toEqual(saved);
    });
  });
});
