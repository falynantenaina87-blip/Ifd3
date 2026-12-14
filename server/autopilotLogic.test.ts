import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOUR_HOURS_SECONDS,
  getAutoUpdate4hPatch,
  isDirectSitemapXmlUrl,
  parseSitemapSourceList,
  shouldRefreshSitemapsOnCycle,
  shouldSkipHydrationByCounts,
} from './autopilotLogic.ts';
import { db, getSitemapMetaAll, initSchema, insertSitemapEntriesBatchDetailed, saveAutopilotConfig, setSitemapMeta } from './db.ts';

test('parseSitemapSourceList parses multiple sites and direct XML sitemaps and deduplicates', () => {
  const parsed = parseSitemapSourceList([
    'https://site-a.example/\nhttps://site-b.example/sitemap_index.xml, https://site-a.example',
    'https://site-c.example/anime-sitemap.xml.gz',
  ]);

  assert.deepEqual(parsed, [
    'https://site-a.example',
    'https://site-b.example/sitemap_index.xml',
    'https://site-c.example/anime-sitemap.xml.gz',
  ]);
});

test('parseSitemapSourceList filters or rejects invalid and SSRF URLs', () => {
  const nonStrict = parseSitemapSourceList([
    'http://127.0.0.1:3000/sitemap.xml https://valid.example/anime/',
    'not-a-url',
  ]);
  assert.deepEqual(nonStrict, ['https://valid.example/anime']);

  assert.throws(() => {
    parseSitemapSourceList(['http://localhost:8080/sitemap.xml'], { strict: true });
  });
});

test('isDirectSitemapXmlUrl recognizes XML and XML.GZ sitemap endpoints', () => {
  assert.equal(isDirectSitemapXmlUrl('https://site.example/sitemap_index.xml'), true);
  assert.equal(isDirectSitemapXmlUrl('https://site.example/post-sitemap.xml.gz'), true);
  assert.equal(isDirectSitemapXmlUrl('https://site.example'), false);
  assert.equal(isDirectSitemapXmlUrl('https://site.example/animes'), false);
});

test('shouldRefreshSitemapsOnCycle always visits sitemaps on 4h cycles even when queue has pending items', () => {
  const now = Date.parse('2026-12-12T12:00:00.000Z');
  const fourHoursAgo = new Date(now - FOUR_HOURS_SECONDS * 1000).toISOString();
  const almostFourHoursAgo = new Date(now - (FOUR_HOURS_SECONDS - 30) * 1000).toISOString();
  const tenMinutesAgo = new Date(now - 10 * 60_000).toISOString();

  // Exact 4h elapsed -> must refresh even if pendingCount > 0
  assert.equal(
    shouldRefreshSitemapsOnCycle({
      hasSources: true,
      sitemapEntriesCount: 50_000,
      incompleteSitemap: false,
      pendingCount: 273,
      lastDiscoveryAtIso: fourHoursAgo,
      nowMs: now,
      intervalSeconds: FOUR_HOURS_SECONDS,
      sitemapRefreshEnabled: true,
    }),
    true
  );

  // Timer fired 30s early before 4h -> still refreshes due to 60s drift tolerance
  assert.equal(
    shouldRefreshSitemapsOnCycle({
      hasSources: true,
      sitemapEntriesCount: 50_000,
      incompleteSitemap: false,
      pendingCount: 10,
      lastDiscoveryAtIso: almostFourHoursAgo,
      nowMs: now,
      intervalSeconds: FOUR_HOURS_SECONDS,
      sitemapRefreshEnabled: true,
    }),
    true
  );

  // Only 10 minutes elapsed on a 4h schedule -> skip re-crawling sitemaps
  assert.equal(
    shouldRefreshSitemapsOnCycle({
      hasSources: true,
      sitemapEntriesCount: 50_000,
      incompleteSitemap: false,
      pendingCount: 10,
      lastDiscoveryAtIso: tenMinutesAgo,
      nowMs: now,
      intervalSeconds: FOUR_HOURS_SECONDS,
      sitemapRefreshEnabled: true,
    }),
    false
  );

  // Explicit forceSitemapRefresh -> always true when sources exist
  assert.equal(
    shouldRefreshSitemapsOnCycle({
      hasSources: true,
      sitemapEntriesCount: 50_000,
      incompleteSitemap: false,
      pendingCount: 10,
      lastDiscoveryAtIso: tenMinutesAgo,
      nowMs: now,
      intervalSeconds: FOUR_HOURS_SECONDS,
      sitemapRefreshEnabled: true,
      forceSitemapRefresh: true,
    }),
    true
  );

  // Legacy mode (sitemapRefreshEnabled: false) waits 24h & empty queue
  assert.equal(
    shouldRefreshSitemapsOnCycle({
      hasSources: true,
      sitemapEntriesCount: 50_000,
      incompleteSitemap: false,
      pendingCount: 0,
      lastDiscoveryAtIso: fourHoursAgo,
      nowMs: now,
      intervalSeconds: FOUR_HOURS_SECONDS,
      sitemapRefreshEnabled: false,
    }),
    false
  );
});

test('getAutoUpdate4hPatch returns enabled 4-hour sitemap refresh preset', () => {
  const patch = getAutoUpdate4hPatch('https://site-a.example');
  assert.equal(patch.enabled, true);
  assert.equal(patch.interval_seconds, 14400);
  assert.equal(patch.sitemap_refresh_enabled, true);
  assert.equal(patch.sitemap_urls, 'https://site-a.example');
});

test('shouldSkipHydrationByCounts skips redundant Supabase download when local DB matches', () => {
  assert.equal(
    shouldSkipHydrationByCounts(
      { films: 106288, lecteurs: 376306, sitemap_entries: 106548 },
      { films: 106288, lecteurs: 376306, sitemap_entries: 106548 }
    ),
    true
  );

  assert.equal(
    shouldSkipHydrationByCounts(
      { films: 0, lecteurs: 0, sitemap_entries: 0 },
      { films: 106288, lecteurs: 376306, sitemap_entries: 106548 }
    ),
    false
  );

  assert.equal(
    shouldSkipHydrationByCounts(
      { films: 106288, lecteurs: 0, sitemap_entries: 106548 },
      { films: 106288, lecteurs: 376306, sitemap_entries: 106548 }
    ),
    false
  );
});

test('insertSitemapEntriesBatchDetailed returns only brand-new URLs in newEntries', () => {
  initSchema();
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const uniqueA = `https://delta-test-${stamp}.example/anime/ep-1`;
  const uniqueB = `https://delta-test-${stamp}.example/anime/ep-2`;
  const uniqueC = `https://delta-test-${stamp}.example/anime/ep-3`;

  try {
    const first = insertSitemapEntriesBatchDetailed([
      { url: uniqueA, lastmod: null },
      { url: uniqueB, lastmod: null },
    ]);
    assert.equal(first.processed, 2);
    assert.equal(first.newlyInserted, 2);
    assert.deepEqual(first.newEntries.map((e) => e.url), [uniqueA, uniqueB]);

    const second = insertSitemapEntriesBatchDetailed([
      { url: uniqueA, lastmod: '2026-12-12' },
      { url: uniqueB, lastmod: null },
      { url: uniqueC, lastmod: null },
    ]);
    assert.equal(second.processed, 3);
    assert.equal(second.newlyInserted, 1);
    assert.deepEqual(second.newEntries.map((e) => e.url), [uniqueC]);
  } finally {
    db.prepare('DELETE FROM sitemap_entries WHERE url IN (?, ?, ?)').run(uniqueA, uniqueB, uniqueC);
  }
});

test('shouldRefreshSitemapsOnCycle forces refresh when configured source changes', () => {
  const now = Date.parse('2026-12-14T10:00:00.000Z');
  const tenSecondsAgo = new Date(now - 10_000).toISOString();

  assert.equal(
    shouldRefreshSitemapsOnCycle({
      hasSources: true,
      sitemapEntriesCount: 5000,
      incompleteSitemap: false,
      sourceChanged: true,
      pendingCount: 12,
      lastDiscoveryAtIso: tenSecondsAgo,
      nowMs: now,
      intervalSeconds: FOUR_HOURS_SECONDS,
      sitemapRefreshEnabled: false,
    }),
    true
  );
});

test('saveAutopilotConfig invalidates sitemap_meta discovery state when sitemap_urls changes', () => {
  initSchema();
  const prevCfg = db.prepare('SELECT sitemap_urls FROM autopilot_config WHERE id = 1').get() as { sitemap_urls?: string };
  const prevMeta = getSitemapMetaAll();

  try {
    saveAutopilotConfig({ sitemap_urls: 'https://site-old.example/sitemap.xml' });
    setSitemapMeta('last_discovery_url', 'https://site-old.example/sitemap.xml');
    setSitemapMeta('last_discovery_at', '2026-12-14T09:00:00.000Z');
    setSitemapMeta('sitemap_discovery_complete', 'true');

    saveAutopilotConfig({ sitemap_urls: 'https://miaw.tv/sitemap.xml' });
    const metaAfter = getSitemapMetaAll();
    assert.equal(metaAfter.last_discovery_url, undefined);
    assert.equal(metaAfter.last_discovery_at, undefined);
    assert.equal(metaAfter.sitemap_discovery_complete, undefined);
  } finally {
    saveAutopilotConfig({ sitemap_urls: prevCfg?.sitemap_urls || 'https://miaw.tv/sitemap.xml' });
    db.prepare('DELETE FROM sitemap_meta').run();
    for (const [k, v] of Object.entries(prevMeta)) {
      setSitemapMeta(k, v);
    }
  }
});

test('initSchema purges legacy catalogue.exemple.org DB rows and honors SOURCE_BASE_URL + AUTO_PILOT_ENABLED on pre-existing row', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { execFileSync } = await import('node:child_process');
  const { DatabaseSync } = await import('node:sqlite');

  const tmpDbPath = path.join(os.tmpdir(), `mediaindex-legacy-test-${process.pid}-${Date.now()}.db`);
  try {
    const legacyDb = new DatabaseSync(tmpDbPath);
    legacyDb.exec(`
      CREATE TABLE films (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        media_type TEXT NOT NULL,
        titre TEXT NOT NULL,
        titre_serie TEXT NOT NULL DEFAULT '',
        saison INTEGER NOT NULL DEFAULT 0,
        episode INTEGER NOT NULL DEFAULT 0,
        code_episode TEXT NOT NULL DEFAULT '',
        annee INTEGER,
        slug TEXT NOT NULL DEFAULT '',
        cle_tri TEXT NOT NULL DEFAULT '',
        tmdb_id TEXT,
        url_source TEXT NOT NULL UNIQUE,
        lastmod TEXT,
        date_ajout TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE lecteurs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        film_id INTEGER NOT NULL,
        nom_serveur TEXT NOT NULL,
        fournisseur TEXT NOT NULL,
        langue TEXT NOT NULL DEFAULT 'Inconnue',
        qualite TEXT NOT NULL DEFAULT 'Inconnue',
        url_iframe TEXT NOT NULL,
        statut TEXT NOT NULL DEFAULT 'actif',
        date_verification TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE sitemap_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE sitemap_entries (url TEXT PRIMARY KEY, lastmod TEXT, discovered_at TEXT NOT NULL DEFAULT (datetime('now')), last_scanned_at TEXT, scan_status TEXT NOT NULL DEFAULT 'pending');
      CREATE TABLE autopilot_config (id INTEGER PRIMARY KEY CHECK (id = 1), enabled INTEGER NOT NULL DEFAULT 0, interval_minutes INTEGER NOT NULL DEFAULT 60, interval_seconds REAL NOT NULL DEFAULT 3600, concurrency INTEGER NOT NULL DEFAULT 3, delay_ms INTEGER NOT NULL DEFAULT 350, power_plan TEXT NOT NULL DEFAULT 'auto', sitemap_refresh_enabled INTEGER NOT NULL DEFAULT 1, sitemap_urls TEXT NOT NULL DEFAULT '', last_run_at TEXT, next_run_at TEXT, last_status TEXT);

      INSERT INTO films (media_type, titre, url_source) VALUES ('anime', 'Frieren Ep 1', 'https://catalogue.exemple.org/animes/frieren/saison-1-episode-1');
      INSERT INTO sitemap_entries (url, scan_status) VALUES ('https://catalogue.exemple.org/animes/frieren/saison-1-episode-2', 'pending');
      INSERT INTO sitemap_meta (key, value) VALUES ('last_discovery_url', 'https://catalogue.exemple.org/sitemap_index.xml'), ('sitemap_discovery_complete', 'true');
      INSERT INTO autopilot_config (id, enabled, sitemap_urls, last_run_at) VALUES (1, 0, '', NULL);
    `);
    legacyDb.close();

    const script = `
      import { initSchema, getLocalCounts, getAutopilotConfig, getSitemapMetaAll, db } from './server/db.ts';
      initSchema();
      console.log(JSON.stringify({
        counts: getLocalCounts(),
        ap: getAutopilotConfig(),
        meta: getSitemapMetaAll()
      }));
      db.close();
    `;
    const out = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        SQLITE_DB_PATH: tmpDbPath,
        SOURCE_BASE_URL: 'https://miaw.tv/sitemap.xml',
        AUTO_PILOT_ENABLED: 'true',
      },
      encoding: 'utf8',
    });
    const jsonLine = out.trim().split('\n').pop() || '{}';
    const parsed = JSON.parse(jsonLine);

    assert.deepEqual(parsed.counts, { films: 0, lecteurs: 0, sitemap_entries: 0 });
    assert.equal(parsed.ap.sitemap_urls, 'https://miaw.tv/sitemap.xml');
    assert.equal(parsed.ap.enabled, true);
    assert.equal(parsed.meta.last_discovery_url, undefined);
    assert.equal(parsed.meta.sitemap_discovery_complete, undefined);
  } finally {
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        fs.unlinkSync(`${tmpDbPath}${suffix}`);
      } catch {
        // Ignore cleanup errors
      }
    }
  }
});
