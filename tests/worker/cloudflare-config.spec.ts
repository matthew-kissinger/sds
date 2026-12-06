// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger
/**
 * app/cloudflare.config.ts against wrangler.toml, 
 *
 * Both files describe the same Worker: `cf` reads one, wrangler the other, and
 * neither reads both. This holds every hosting fact the wrangler spec pins equal in the cf
 * declaration, so the two cannot drift while both exist. The shapes come from
 * `cf/config`'s builders (`bindings.d1` -> `{ type: 'd1', name, id }`,
 * `triggers.fetch` -> `{ type: 'fetch', pattern, zone }`), which is what the
 * Vite plugin and `cf deploy` consume.
 */
import { fileURLToPath } from 'node:url';
import { unstable_readConfig as readConfig } from 'wrangler';
import { describe, expect, it } from 'vitest';
import define from '../../app/cloudflare.config.ts';

const wranglerPath = fileURLToPath(new URL('../../wrangler.toml', import.meta.url));
const wrangler = () => readConfig({ config: wranglerPath }, { hideWarnings: true }) as any;

// `defineConfig` returns the function it was given; the plugin and `cf` call
// it with the mode. `undefined` is what a plain `vite build` passes through as
// 'production', and what `cf deploy` without --mode means.
const cf = (mode?: string) => (define as unknown as (ctx: { mode?: string; isPreview: boolean }) => any)({ mode, isPreview: false }).worker;

const PAIRS: readonly [label: string, cfWorker: any, wranglerConfig: any][] = [['production', cf('production'), wrangler()]];

describe('cloudflare.config.ts says what wrangler.toml says', () => {
  it('names the same Worker, and gives it to the default mode too', () => {
    expect(cf('production').name).toBe('sds-worker');
    expect(cf(undefined).name).toBe('sds-worker');
    for (const [, worker, config] of PAIRS) expect(worker.name).toBe(config.name);
  });

  it('runs the same entry on the same runtime', () => {
    for (const [, worker, config] of PAIRS) {
      expect(worker.entrypoint).toBe('../worker/src/game.ts');
      expect(String(config.main).replaceAll('\\', '/').endsWith('/worker/src/game.ts')).toBe(true);
      expect(worker.compatibilityDate).toBe(config.compatibility_date);
      expect(worker.compatibilityFlags).toEqual(config.compatibility_flags);
    }
  });

  it('serves the game the same way: API first, single-page fallback, observability on', () => {
    for (const [, worker, config] of PAIRS) {
      expect(worker.assets).toEqual({
        notFoundHandling: config.assets.not_found_handling,
        runWorkerFirst: config.assets.run_worker_first,
      });
      expect(worker.observability).toEqual({ enabled: config.observability.enabled });
    }
  });

  it('keeps workers.dev on and version preview URLs off', () => {
    for (const [, worker, config] of PAIRS) {
      expect(worker.workersDev).toBe(config.workers_dev);
      expect(worker.previewUrls).toBe(config.preview_urls);
    }
    expect(cf('production').previewUrls).toBe(false);
  });

  it('serves sheepdogsim.com by its Custom Domain and declares no route', () => {
    // 3.3.1 made the apex a Custom Domain owned by the deploy; 3.3.2 deleted
    // the Release 1 route (docs/operations/declarative-hosting.md). A route
    // declared in either file would be published again by a deploy of it,
    // so neither declares one. wrangler.toml is read by the D1 scripts and
    // by the wrangler-built tags, never by this deploy.
    expect(cf('production').domains).toEqual(['sheepdogsim.com']);
    expect(cf('production').triggers.filter((trigger: { type: string }) => trigger.type === 'fetch')).toEqual([]);
    expect(wrangler().routes ?? []).toEqual([]);
  });

  it('binds the D1, assets, R2 bucket and JWT secret, and schedules the publisher', () => {
    for (const [, worker, config] of PAIRS) {
      const [d1] = config.d1_databases;
      const [r2] = config.r2_buckets;
      expect(worker.env).toEqual({
        ASSETS: { type: 'assets' },
        DB: { type: 'd1', name: d1.database_name, id: d1.database_id },
        LEADERBOARD_SNAPSHOTS: { type: 'r2', name: r2.bucket_name },
        JWT_SECRET: { type: 'secret' },
      });
      expect(config.assets.binding).toBe('ASSETS');
      expect(r2.binding).toBe('LEADERBOARD_SNAPSHOTS');
      expect(worker.triggers).toEqual(config.triggers.crons.map((schedule: string) => ({ type: 'scheduled', schedule })));
    }
  });

  it('declares no Durable Object class, because the applied history deleted them', () => {
    // wrangler.toml keeps the v1/v2 migrations as the append-only record; the
    // exports map carries live classes only, and there are none.
    for (const [, worker, config] of PAIRS) {
      expect(worker.exports).toEqual({ RoomAdmission: { type: 'worker' }, InviteShell: { type: 'worker' } });
      expect(config.migrations.at(-1)).toEqual({ tag: 'v2', deleted_classes: ['RoomDO', 'LobbyDO'] });
      expect(config.durable_objects.bindings).toEqual([]);
    }
  });
});
