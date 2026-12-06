// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { activeLocale, translate } from '@app/i18n/store';
import { useGameStore, type FlockSize } from '@app/state/store';
import { createScoreApi, ScoreApiError, type ScoreApi } from './api';
import { scoreApiBase } from './config';
import { browserIdentityStorage, type IdentityStorage } from './storage';
import { useScoreStore } from './store';
import { cardShareTitle, completionShareText, formatCardClock } from './share';
import type { CompletedRun, ScoreIdentity } from './types';
import { isoWeekStart, localizedWeekLabel } from './week';

export interface ScoresController {
  start(): () => void;
  ensureIdentity(): Promise<ScoreIdentity | null>;
  roomToken(refresh?: boolean): Promise<string | null>;
  rename(displayName: string): Promise<boolean>;
  loadBoard(flockSize: FlockSize, week?: string, signal?: AbortSignal): Promise<void>;
  loadMyRuns(): Promise<void>;
  submit(run: CompletedRun): Promise<void>;
}

export function createScoresController(
  api: ScoreApi,
  storage: IdentityStorage,
): ScoresController {
  let token: string | null = null;
  let identityPromise: Promise<ScoreIdentity | null> | null = null;
  let lastRunKey = '';
  let boardRequest = 0;
  let runsRequest = 0;

  const register = async (fresh = false): Promise<ScoreIdentity> => {
    const stored = fresh ? null : storage.load();
    let receipt;
    try {
      receipt = await api.register(stored ? {
        persistentId: stored.persistentId,
        authSecret: stored.authSecret,
      } : undefined);
    } catch (error) {
      if (!fresh && stored !== null && error instanceof ScoreApiError && error.status === 401) {
        storage.clear();
        return register(true);
      }
      throw error;
    }
    const authSecret = receipt.authSecret ?? stored?.authSecret;
    if (!authSecret) throw new ScoreApiError(502, 'identity secret absent');
    const identity: ScoreIdentity = { ...receipt.playerProfile, authSecret };
    token = receipt.token;
    storage.save(identity);
    useScoreStore.getState().patch({
      identityStatus: 'ready', identity, identityMessage: '', renameMessage: '',
    });
    return identity;
  };

  const ensureIdentity = async (): Promise<ScoreIdentity | null> => {
    if (token !== null && useScoreStore.getState().identity !== null) {
      return useScoreStore.getState().identity;
    }
    if (identityPromise !== null) return identityPromise;
    const stored = storage.load();
    useScoreStore.getState().patch({
      identityStatus: 'connecting',
      identity: stored,
      identityMessage: '',
    });
    identityPromise = register().catch(() => {
      token = null;
      useScoreStore.getState().patch({
        identityStatus: 'offline',
        identity: storage.load(),
        identityMessage: translate('scores.unavailable'),
      });
      return null;
    }).finally(() => {
      identityPromise = null;
    });
    return identityPromise;
  };

  const withFreshToken = async <T>(operation: (activeToken: string) => Promise<T>): Promise<T> => {
    const identity = await ensureIdentity();
    if (identity === null || token === null) throw new ScoreApiError(0, 'offline');
    try {
      return await operation(token);
    } catch (error) {
      if (!(error instanceof ScoreApiError) || error.status !== 401) throw error;
      token = null;
      const refreshed = await ensureIdentity();
      if (refreshed === null || token === null) throw error;
      return operation(token);
    }
  };

  const submit = async (run: CompletedRun): Promise<void> => {
    const runKey = `${run.completionTick}:${run.flockSize}:${run.completionTimeMs}`;
    if (runKey === lastRunKey) return;
    // A completion is attempted once. A later run gets a new key, while an
    // offline completion remains local instead of retrying invisibly.
    lastRunKey = runKey;
    useScoreStore.getState().patch({
      submissionStatus: 'submitting',
      submittedFlockSize: run.flockSize,
      entries: [], rank: null, submissionMessage: translate('scores.checking'),
      sharePath: null, shareTitle: '', shareText: '',
      resultBoardRank: null, resultBoardPlayers: null,
      resultWeekRank: null, resultWeekPlayers: null,
    });
    try {
      const identity = await ensureIdentity();
      if (identity === null) throw new ScoreApiError(0, 'offline');
      const receipt = await withFreshToken((activeToken) => api.submit(
        activeToken,
        run.flockSize,
        run.completionTimeMs / 1000,
      ));
      if (receipt?.sharePath) {
        const clock = formatCardClock(run.completionTimeMs / 1000);
        useScoreStore.getState().patch({
          submissionStatus: 'ready',
          rank: receipt.boardRank ?? null,
          submissionMessage: '',
          sharePath: receipt.sharePath,
          shareTitle: cardShareTitle(clock, run.flockSize),
          shareText: completionShareText({
            clock,
            flockSize: run.flockSize,
            weekRank: receipt.weekRank,
            weekPlayers: receipt.weekPlayers,
            newBest: useGameStore.getState().lastRunWasBest,
          }),
          resultBoardRank: receipt.boardRank ?? null,
          resultBoardPlayers: receipt.boardPlayers ?? null,
          resultWeekRank: receipt.weekRank ?? null,
          resultWeekPlayers: receipt.weekPlayers ?? null,
        });
        return;
      }
      const page = await api.leaderboard(run.flockSize);
      const activeIdentity = useScoreStore.getState().identity ?? storage.load() ?? identity;
      const ownEntry = page.entries.find((entry) => entry.persistentId === activeIdentity.persistentId);
      useScoreStore.getState().patch({
        submissionStatus: 'ready', entries: page.entries, rank: ownEntry?.rank ?? null,
        submissionMessage: ownEntry === undefined
          ? translate('scores.outsideTop')
          : translate('scores.rank', { rank: ownEntry.rank }),
      });
    } catch {
      useScoreStore.getState().patch({
        submissionStatus: 'offline', entries: [], rank: null,
        submissionMessage: translate('scores.localSafe'),
      });
    }
  };

  return {
    start() {
      const stored = storage.load();
      if (stored !== null) useScoreStore.getState().patch({ identity: stored });
      void ensureIdentity();
      let previousPhase = useGameStore.getState().gamePhase;
      return useGameStore.subscribe((state) => {
        if (state.sim.authoritative && state.gamePhase === 'complete' && previousPhase !== 'complete') {
          void submit({
            flockSize: state.flockSize,
            completionTimeMs: state.completionTimeMs,
            completionTick: state.completionTick,
          });
        }
        previousPhase = state.gamePhase;
      });
    },

    ensureIdentity,
    async roomToken(refresh = false) {
      if (refresh) token = null;
      await ensureIdentity();
      return token;
    },

    async rename(displayName) {
      const requested = displayName.trim();
      if (requested.length === 0) {
        useScoreStore.getState().patch({ renameMessage: translate('scores.enterName') });
        return false;
      }
      useScoreStore.getState().patch({ renaming: true, renameMessage: '' });
      try {
        const profile = await withFreshToken((activeToken) => api.rename(activeToken, requested));
        // Storage can refuse to hold an identity, and the service has already taken the name.
        const current = storage.load() ?? useScoreStore.getState().identity;
        if (current === null) throw new ScoreApiError(0, 'identity absent');
        const identity: ScoreIdentity = { ...profile, authSecret: current.authSecret };
        storage.save(identity);
        useScoreStore.getState().patch({
          identityStatus: 'ready', identity, renaming: false, renameMessage: '',
        });
        return true;
      } catch (error) {
        const message = error instanceof ScoreApiError && error.status === 400
          ? translate('scores.nameRule')
          : translate('scores.renameUnavailable');
        useScoreStore.getState().patch({ renaming: false, renameMessage: message });
        return false;
      }
    },

    async loadBoard(flockSize, week, signal) {
      const request = ++boardRequest;
      useScoreStore.getState().patch({
        boardStatus: 'loading',
        boardFlockSize: flockSize,
        boardEntries: [],
        boardWeek: null,
        boardWeekLabel: '',
        boardMessage: translate(week ? 'scores.loadingWeek' : 'scores.loadingAll', { count: flockSize }),
      });
      try {
        const page = await api.leaderboard(flockSize, week, { limit: 10, signal });
        if (signal?.aborted || request !== boardRequest) return;
        const empty = page.entries.length === 0
          ? (week === undefined
            ? translate('scores.emptyAll')
            : week === 'current'
              ? translate('scores.emptyWeek')
              : translate('scores.emptyOtherWeek', {
                week: localizedWeekLabel(page.weekLabel ?? 'week', isoWeekStart(page.week ?? week)),
              }))
          : '';
        let message = empty;
        if (page.updating) {
          message = translate('times.weekUpdating');
        } else if (page.publishedAt !== undefined) {
          const time = new Intl.DateTimeFormat(activeLocale(), { dateStyle: 'short', timeStyle: 'short' }).format(page.publishedAt);
          const published = translate('times.published', { time });
          message = empty ? empty + ' ' + published : published;
        } else if (page.snapshot) {
          message = translate('times.snapshot');
        }
        useScoreStore.getState().patch({
          boardStatus: page.updating ? 'updating' : 'ready',
          boardFlockSize: flockSize,
          boardEntries: page.entries,
          boardWeek: page.week ?? null,
          boardWeekLabel: page.weekLabel ?? '',
          boardMessage: message,
        });
      } catch {
        if (signal?.aborted || request !== boardRequest) return;
        useScoreStore.getState().patch({
          boardStatus: 'offline',
          boardFlockSize: flockSize,
          boardEntries: [],
          boardWeek: null,
          boardWeekLabel: '',
          boardMessage: translate('scores.unavailable'),
        });
      }
    },

    async loadMyRuns() {
      const request = ++runsRequest;
      useScoreStore.getState().patch({
        runsStatus: 'loading', runs: [], runsMessage: translate('scores.loadingMine'),
      });
      try {
        // Needs an identity before it can ask for one player's own history,
        // and the identity call is the same one the rest of the panel uses,
        // so this costs nothing extra once a player has played at all.
        const identity = await ensureIdentity();
        if (identity === null || token === null) throw new ScoreApiError(503, 'identity unavailable');
        const runs = await api.myRuns(token);
        if (request !== runsRequest) return;
        useScoreStore.getState().patch({
          runsStatus: 'ready',
          runs,
          runsMessage: runs.length === 0 ? translate('scores.noRuns') : '',
        });
      } catch {
        if (request !== runsRequest) return;
        useScoreStore.getState().patch({
          runsStatus: 'offline',
          runs: [],
          runsMessage: translate('scores.mineUnavailable'),
        });
      }
    },

    submit,
  };
}

export const scoresController = createScoresController(
  createScoreApi(scoreApiBase()),
  browserIdentityStorage(),
);
