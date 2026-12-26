#!/usr/bin/env node
/**
 * Efa7saha feed builder.
 * Fetches the free, key-less public phishing feeds and writes the compact data
 * files the page reads. Run by .github/workflows/refresh-feeds.yml every hour,
 * or by hand:  node scripts/build-feeds.mjs
 *
 * Design rules:
 *  - A failed or empty download never replaces good data (we keep the old file).
 *  - Every source records what it returned, so the page can say which list fired.
 */
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DATA = path.join(ROOT, 'data');
const SHARDS = path.join(DATA, 'domains');
const SHARD_COUNT = 256;

const SOURCES = [
  {
    id: 'openphish',
    name: 'OpenPhish public feed',
    url: 'https://openphish.com/feed.txt',
    note: 'قائمة روابط نصب منشورة، بتتحدث كل ساعة. النسخة العامة فيها حوالي 300 لينك.',
  },
  {
    id: 'phishing_army',
    name: 'Phishing Army blocklist',
    url: 'https://phishing.army/download/phishing_army_blocklist_extended.txt',
    note: 'قائمة مجتمعية بدومينات نصب، مجمعة من مصادر مستقلة. كبيرة، فبنقسمها شظايا.',
  },
];

// Must match fnv1a() in assets/app.js exactly.
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
const shardId = (host) => (fnv1a(host) % SHARD_COUNT).toString(16).padStart(2, '0');

function normHost(h) {
  return String(h || '').trim().toLowerCase().replace(/^\.+|\.+$/g, '').replace(/^www\./, '');
}
function normUrl(u) {
  try {
    const x = new URL(u);
    const host = normHost(x.hostname);
    let p = x.pathname.replace(/\/+$/, '');
    return `${x.protocol}//${host}${p}${x.search}`.toLowerCase();
  } catch {
    return String(u || '').trim().toLowerCase();
  }
}

async function get(url, { tries = 3 } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, {
        redirect: 'follow',
        headers: { 'user-agent': 'efa7saha-feed-bot/1.0 (+static scam checker)' },
        signal: AbortSignal.timeout(45000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const text = await r.text();
      if (!text.trim()) throw new Error('empty body');
      return text;
    } catch (e) {
      lastErr = e;
      await new Promise((res) => setTimeout(res, 3000 * (i + 1)));
    }
  }
  throw lastErr;
}

// Rebuild the domain list from the shards we already shipped (used when a fetch fails).
async function readShards() {
  const out = [];
  for (let i = 0; i < SHARD_COUNT; i++) {
    const p = path.join(SHARDS, i.toString(16).padStart(2, '0') + '.txt');
    if (!existsSync(p)) continue;
    const t = await readFile(p, 'utf8');
    for (const line of t.split('\n')) if (line.trim()) out.push(line.trim());
  }
  return out;
}

async function main() {
  await mkdir(SHARDS, { recursive: true });
  const report = { generated_at: new Date().toISOString(), sources: [], shard_count: SHARD_COUNT };

  // ---- OpenPhish: full URLs + hosts ----
  let opState = 'ok';
  let opNote = '';
  let opUrls = [];
  let opHosts = [];
  try {
    const text = await get(SOURCES[0].url);
    const seen = new Set();
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      if (!/^https?:\/\//i.test(line)) continue;
      const u = normUrl(line);
      if (!u || seen.has(u)) continue;
      seen.add(u);
      opUrls.push(u);
      try { opHosts.push(normHost(new URL(line).hostname)); } catch {}
    }
    opHosts = [...new Set(opHosts)].sort();
    if (opUrls.length < 20) throw new Error(`only ${opUrls.length} entries, refusing to overwrite`);
  } catch (e) {
    opState = 'failed';
    opNote = String(e.message || e);
    // keep yesterday's file if we have one
    if (existsSync(path.join(DATA, 'openphish.json'))) {
      const old = JSON.parse(await readFile(path.join(DATA, 'openphish.json'), 'utf8'));
      opUrls = old.urls || [];
      opHosts = old.hosts || [];
      opNote += ' — kept previous file';
    }
  }
  if (opUrls.length) {
    await writeFile(
      path.join(DATA, 'openphish.json'),
      JSON.stringify({ generated_at: report.generated_at, source: SOURCES[0].url, urls: opUrls, hosts: opHosts }) + '\n'
    );
  }
  report.sources.push({
    id: 'openphish', name: SOURCES[0].name, url: SOURCES[0].url, note: SOURCES[0].note,
    status: opState, entries: opUrls.length, hosts: opHosts.length, error: opNote || undefined,
  });

  // ---- Phishing Army: domains, sharded ----
  let paState = 'ok';
  let paNote = '';
  let domains = [];
  try {
    const text = await get(SOURCES[1].url);
    const seen = new Set();
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim().toLowerCase();
      if (!line || line.startsWith('#')) continue;
      if (!/^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/.test(line)) continue;
      if (!line.includes('.')) continue;
      const h = normHost(line);
      if (!h || seen.has(h)) continue;
      seen.add(h);
      domains.push(h);
    }
    if (domains.length < 1000) throw new Error(`only ${domains.length} domains, refusing to overwrite`);
  } catch (e) {
    paState = 'failed';
    paNote = String(e.message || e);
    try {
      domains = await readShards();
      if (domains.length) paNote += ' — kept previous shards';
    } catch {}
  }
  if (domains.length) {
    const buckets = Array.from({ length: SHARD_COUNT }, () => []);
    for (const d of domains) buckets[parseInt(shardId(d), 16)].push(d);
    for (let i = 0; i < SHARD_COUNT; i++) {
      const id = i.toString(16).padStart(2, '0');
      buckets[i].sort();
      await writeFile(path.join(SHARDS, `${id}.txt`), buckets[i].join('\n') + (buckets[i].length ? '\n' : ''));
    }
    await writeFile(
      path.join(SHARDS, 'manifest.json'),
      JSON.stringify({ generated_at: report.generated_at, shard_count: SHARD_COUNT, entries: domains.length }) + '\n'
    );
  }
  report.sources.push({
    id: 'phishing_army', name: SOURCES[1].name, url: SOURCES[1].url, note: SOURCES[1].note,
    status: paState, entries: domains.length, error: paNote || undefined,
  });

  await writeFile(path.join(DATA, 'meta.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report.sources, null, 2));
}

main().catch((e) => {
  console.error('build failed:', e);
  process.exit(1);
});
