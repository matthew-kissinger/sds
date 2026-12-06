// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { create } from 'zustand';
import type { FlockSize } from '@app/state/store';
import type { LeaderboardEntry, PlayerRun, ScoreIdentity } from './types';

export type IdentityStatus = 'idle' | 'connecting' | 'ready' | 'offline';
export type SubmissionStatus = 'idle' | 'submitting' | 'ready' | 'offline';
export type BoardStatus = 'idle' | 'loading' | 'ready' | 'offline' | 'updating';

export interface ScoreStore {
  readonly identityStatus: IdentityStatus;
  readonly identity: ScoreIdentity | null;
  readonly identityMessage: string;
  readonly renaming: boolean;
  readonly renameMessage: string;
  readonly submissionStatus: SubmissionStatus;
  readonly submittedFlockSize: FlockSize | null;
  readonly entries: readonly LeaderboardEntry[];
  readonly rank: number | null;
  readonly submissionMessage: string;
  readonly sharePath: string | null;
  readonly shareTitle: string;
  readonly shareText: string;
  readonly resultBoardRank: number | null;
  readonly resultBoardPlayers: number | null;
  readonly resultWeekRank: number | null;
  readonly resultWeekPlayers: number | null;
  readonly boardStatus: BoardStatus;
  readonly boardFlockSize: FlockSize;
  readonly boardEntries: readonly LeaderboardEntry[];
  readonly boardMessage: string;
  readonly boardWeek: string | null;
  readonly boardWeekLabel: string;
  readonly runsStatus: BoardStatus;
  readonly runs: readonly PlayerRun[];
  readonly runsMessage: string;
  patch(patch: Partial<Omit<ScoreStore, 'patch'>>): void;
}
const INITIAL = {
  identityStatus: 'idle' as const,
  identity: null,
  identityMessage: '',
  renaming: false,
  renameMessage: '',
  submissionStatus: 'idle' as const,
  submittedFlockSize: null,
  entries: [] as readonly LeaderboardEntry[],
  rank: null,
  submissionMessage: '',
  sharePath: null,
  shareTitle: '',
  shareText: '',
  resultBoardRank: null,
  resultBoardPlayers: null,
  resultWeekRank: null,
  resultWeekPlayers: null,
  boardStatus: 'idle' as const,
  boardFlockSize: 25 as FlockSize,
  boardEntries: [] as readonly LeaderboardEntry[],
  boardMessage: '',
  boardWeek: null,
  boardWeekLabel: '',
  runsStatus: 'idle' as const,
  runs: [] as readonly PlayerRun[],
  runsMessage: '',
};

export const useScoreStore = create<ScoreStore>()((set) => ({
  ...INITIAL,
  patch(patch) { set(patch); },
}));

export function resetScoreStore(): void {
  useScoreStore.setState(INITIAL);
}
