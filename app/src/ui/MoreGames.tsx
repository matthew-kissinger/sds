// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { useT } from '@app/i18n/store';

// The Instrukt Labs mark, 96 px. Its source is public/brand/mark.webp in the instruktlabs.com
// repository, which also holds the master copy of this button. It looks the same in every game.
const MARK = 'data:image/webp;base64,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';

/** The lab's games site, opened in a new tab. Title screen only. */
export function MoreGames() {
  const t = useT();
  return (
    <nav className="il-links" aria-label="Community and games">
      <a className="il-more il-discord" href="https://instruktlabs.com/discord/sheepdog-sim" target="_blank" rel="noopener" aria-label="Join Sheepdog Sim on Discord">Discord</a>
      <a
        className="il-more"
        href="https://games.instruktlabs.com/?from=sheepdog-sim"
        target="_blank"
        rel="noopener"
        aria-label={`${t('title.moreGames')} (Instrukt Labs)`}
      >
        <img src={MARK} alt="" width={22} height={22} />
        <span>{t('title.moreGames')}</span>
        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M3.5 2.5h6v6M9.5 2.5l-7 7" />
        </svg>
      </a>
    </nav>
  );
}
