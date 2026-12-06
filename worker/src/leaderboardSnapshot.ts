// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { resolveWeek, type ResolvedWeek } from './cardWeek';
import { getSoloLeaderboardBatch, type LeaderboardEntry } from './d1';
import { log } from './log';
import { V3_RANKED_COUNTS, V3_SCORE_SCENE_ID } from './scorePartitions';

const OBJECT_KEY = 'public-solo-top-ten-v1.json';
const MAX_OBJECT_BYTES = 64 * 1024;
export const SAVED_BOARD_TTL_SECONDS = 86_400;

interface PublishedBoards {
  version: 1;
  publishedAt: number;
  week: string;
  allTime: Record<number, LeaderboardEntry[]>;
  weekly: Record<number, LeaderboardEntry[]>;
}

export type PublishedBoard =
  | { kind: 'board'; entries: LeaderboardEntry[]; publishedAt: number }
  | { kind: 'rollover' };

function isBoard(entries: unknown): entries is LeaderboardEntry[] {
  return Array.isArray(entries) && entries.length <= 10 && entries.every((entry, i) =>
    entry?.rank === i + 1 && Number.isFinite(entry.score) && typeof entry.formattedScore === 'string'
      && typeof entry.persistent_id === 'string' && typeof entry.displayName === 'string'
      && typeof entry.fullName === 'string' && Number.isFinite(entry.lastActive));
}

export async function readPublishedBoard(
  bucket: R2Bucket,
  count: number,
  week: ResolvedWeek | null,
  now: number,
): Promise<PublishedBoard | undefined> {
  const object = await bucket.get(OBJECT_KEY);
  if (!object) return;
  if (object.size > MAX_OBJECT_BYTES) {
    await object.body.cancel();
    return;
  }
  const data = await object.json<PublishedBoards | null>();
  if (data?.version !== 1 || !Number.isFinite(data.publishedAt) || data.publishedAt > now
      || now - data.publishedAt >= SAVED_BOARD_TTL_SECONDS * 1000
      || data.week !== resolveWeek('current', data.publishedAt)?.token) return;
  const entries = week ? data.weekly?.[count] : data.allTime?.[count];
  if (!isBoard(entries)) return;
  if (week && data.week !== week.token) return { kind: 'rollover' };
  return { kind: 'board', entries, publishedAt: data.publishedAt };
}

export async function publishLeaderboardSnapshot(bucket: R2Bucket, db: D1Database, scheduledAt: number): Promise<void> {
  const previous = await bucket.head(OBJECT_KEY);
  if (Number(previous?.customMetadata?.publishedAt ?? previous?.uploaded.getTime()) >= scheduledAt) return;
  const week = resolveWeek('current', scheduledAt);
  if (!week) throw new Error('Leaderboard publication week unavailable');
  const boards = await getSoloLeaderboardBatch(db, V3_RANKED_COUNTS.flatMap((sheepCount) => {
    const allTime = { sceneId: V3_SCORE_SCENE_ID, sheepCount };
    return [allTime, { ...allTime, submittedFrom: week.start, submittedBefore: week.end }];
  }));
  if (boards.some((board) => !isBoard(board))) throw new Error('Invalid leaderboard batch');
  const snapshot: PublishedBoards = {
    version: 1,
    publishedAt: scheduledAt,
    week: week.token,
    allTime: Object.fromEntries(V3_RANKED_COUNTS.map((count, i) => [count, boards[i * 2]!])),
    weekly: Object.fromEntries(V3_RANKED_COUNTS.map((count, i) => [count, boards[i * 2 + 1]!])),
  };
  // One atomic write publishes every board. A delayed run cannot overwrite a
  // newer publication from another invocation.
  const saved = await bucket.put(OBJECT_KEY, JSON.stringify(snapshot), {
    httpMetadata: { contentType: 'application/json' },
    customMetadata: { publishedAt: String(scheduledAt) },
    onlyIf: previous ? { etagMatches: previous.etag } : { etagDoesNotMatch: '*' },
  });
  if (saved) log.info('leaderboard_snapshot_published', { week: week.token, publishedAt: scheduledAt });
}
