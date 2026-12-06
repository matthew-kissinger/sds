// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { useEffect, useRef, useState } from 'react';
import { FLOCK_SIZES, type FlockSize } from '@app/state/store';
import { formatRunTime } from '@app/ui/time';
import { useT } from '@app/i18n/store';
import { MyTimes } from './MyTimes';
import { scoresController } from './controller';
import { useScoreStore } from './store';
import { isoWeekStart, localizedWeekLabel, previousIsoWeek } from './week';

/**
 * The board tab: a flock size, or the player's own history across all three.
 *
 * "mine" sits in the same control group as the sizes because it answers the
 * same question from the other side - the sizes ask who is fastest, this asks
 * what the player has actually run. A player reported a second run as missing;
 * it was recorded, but the board aggregates to one row per player, so only
 * their best was ever visible.
 */
type BoardTab = FlockSize | 'mine';

export function LeaderboardPanel({
  initialFlockSize,
  onClose,
}: {
  readonly initialFlockSize: FlockSize;
  readonly onClose: () => void;
}) {
  const t = useT();
  const [tab, setTab] = useState<BoardTab>(initialFlockSize);
  // null is all-time. 'current' is this week. Any other value is an ISO week.
  const [weekToken, setWeekToken] = useState<string | null>(null);
  const flockSize = tab === 'mine' ? initialFlockSize : tab;
  const panel = useRef<HTMLElement | null>(null);
  const status = useScoreStore((state) => state.boardStatus);
  const entries = useScoreStore((state) => state.boardEntries);
  const message = useScoreStore((state) => state.boardMessage);
  const runsStatus = useScoreStore((state) => state.runsStatus);
  const runs = useScoreStore((state) => state.runs);
  const runsMessage = useScoreStore((state) => state.runsMessage);
  const boardWeek = useScoreStore((state) => state.boardWeek);
  const boardWeekLabel = useScoreStore((state) => state.boardWeekLabel);

  useEffect(() => {
    if (tab === 'mine') {
      void scoresController.loadMyRuns();
      return;
    }
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      await scoresController.loadBoard(tab, weekToken ?? undefined, controller.signal);
      if (!controller.signal.aborted && useScoreStore.getState().boardStatus === 'updating') {
        retry = setTimeout(() => { void load(); }, 15_000);
      }
    };
    void load();
    return () => {
      controller.abort();
      clearTimeout(retry);
    };
  }, [tab, weekToken]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const controls = panel.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
      if (!controls || controls.length === 0) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [onClose]);

  return (
    <div className="herd-modal" role="dialog" aria-modal="true" aria-labelledby="times-title">
      <section ref={panel} className="herd-panel herd-board-panel">
        <header className="herd-panel__header">
          <div>
            <p className="herd-panel__kicker">{t('times.kicker')}</p>
            <h2 id="times-title" className="herd-panel__title">{t('times.title')}</h2>
          </div>
          <button
            type="button"
            className="herd-icon-button"
            aria-label={t('times.close')}
            autoFocus
            onClick={onClose}
          >
            {t('common.close')}
          </button>
        </header>
        <div className="herd-board-tabs" aria-label={t('common.flockSize')}>
          {FLOCK_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              className="herd-size"
              aria-pressed={size === tab}
              onClick={() => setTab(size)}
            >
              {size}
            </button>
          ))}
          <button
            type="button"
            className="herd-size"
            aria-pressed={tab === 'mine'}
            onClick={() => setTab('mine')}
          >
            {t('times.mine')}
          </button>
        </div>
        {tab === 'mine' ? (
          <>
            <p className="herd-board-caption">{t('times.mineCaption')}</p>
            {runsStatus !== 'ready' || runs.length === 0 ? (
              <p className="herd-board-message" role="status">{runsMessage}</p>
            ) : (
              <MyTimes runs={runs} />
            )}
          </>
        ) : (
          <>
            <div className="herd-board-tabs" aria-label={t('times.board')}>
              <button
                type="button"
                className="herd-size"
                aria-pressed={weekToken === null}
                onClick={() => setWeekToken(null)}
              >
                {t('times.allTime')}
              </button>
              <button
                type="button"
                className="herd-size"
                aria-pressed={weekToken !== null}
                onClick={() => setWeekToken('current')}
              >
                {t('times.thisWeek')}
              </button>
            </div>
            <p className="herd-board-caption">
              {weekToken === null
                ? t('times.captionAll', { count: flockSize })
                : weekToken === 'current'
                  ? t('times.captionWeek', { count: flockSize })
                  : t('times.captionOtherWeek', {
                    week: boardWeekLabel
                      ? localizedWeekLabel(boardWeekLabel, boardWeek === null ? null : isoWeekStart(boardWeek))
                      : t('times.thatWeek'),
                    count: flockSize,
                  })}
            </p>
            {message && (
              <p
                className={status === 'ready' && entries.length > 0 ? 'herd-board-caption' : 'herd-board-message'}
                role="status"
              >
                {message}
              </p>
            )}
            {status === 'ready' && entries.length > 0 && (
              <ol className="herd-board-list" aria-label={t('times.listLabel', { count: flockSize })}>
                {entries.map((entry) => (
                  <li key={entry.persistentId}>
                    <span><span className="herd-board-rank">{entry.rank}.</span> {entry.displayName}</span>
                    <span>{formatRunTime(entry.scoreSeconds * 1000)}</span>
                  </li>
                ))}
              </ol>
            )}
            {weekToken !== null && boardWeek ? (
              <button
                type="button"
                className="herd-mine-more"
                onClick={() => {
                  const previous = previousIsoWeek(boardWeek);
                  if (previous) setWeekToken(previous);
                }}
              >
                {t('times.previousWeek')}
              </button>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
