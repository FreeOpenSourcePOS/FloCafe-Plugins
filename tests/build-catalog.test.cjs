'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { buildCatalog, selectCatalogReleaseTag } = require('../scripts/tax-packs/build-catalog.cjs');

const repoRoot = path.resolve(__dirname, '..');

function entry(id, country, version = '1.0.0') {
  const tag = `tax-pack-${id}-v${version}`;
  return {
    id,
    publisher: 'FreeOpenSourcePOS',
    country,
    version,
    downloadUrl: `https://example.test/releases/download/${tag}/${id}.json`,
  };
}

function release(own, inherited = []) {
  return { tag: `tax-pack-${own.id}-v${own.version}`, catalog: { schemaVersion: 1, packs: [...inherited, own] } };
}

const ids = (catalog) => catalog.packs.map((pack) => `${pack.id}@${pack.version}`);

test('keeps every published pack even when no catalog lists them all', () => {
  const [br, be, co] = [entry('official-br', 'BR'), entry('official-be', 'BE'), entry('official-co', 'CO')];
  const releases = [release(co, [br]), release(be, [br]), release(br)];
  const expected = ['official-be@1.0.0', 'official-br@1.0.0', 'official-co@1.0.0'];
  assert.deepEqual(ids(buildCatalog(releases)), expected);
  assert.deepEqual(ids(buildCatalog([...releases].reverse())), expected);
});

test('picks the highest version regardless of order', () => {
  const releases = [release(entry('official-za', 'ZA', '1.0.10')), release(entry('official-za', 'ZA', '1.0.9'))];
  assert.deepEqual(ids(buildCatalog(releases)), ['official-za@1.0.10']);
});

test('ignores inherited entries that have no published release', () => {
  const draft = entry('official-ye', 'YE');
  assert.deepEqual(ids(buildCatalog([release(entry('official-br', 'BR'), [draft])])), ['official-br@1.0.0']);
});

test('drops a community pack only where an official one exists', () => {
  const releases = [
    release(entry('community-ghana', 'GH')),
    release(entry('community-japan', 'JP')),
    release(entry('official-gh', 'GH')),
  ];
  assert.deepEqual(ids(buildCatalog(releases)), ['community-japan@1.0.0', 'official-gh@1.0.0']);
});

test('fails when a release lacks its own entry', () => {
  const broken = { tag: 'tax-pack-official-be-v1.0.0', catalog: { schemaVersion: 1, packs: [] } };
  assert.throws(() => buildCatalog([broken]), /no entry for its own release/);
});

test('selectCatalogReleaseTag picks the newest published active release regardless of API order', () => {
  const catalog = {
    schemaVersion: 1,
    packs: [
      entry('official-ye', 'YE', '1.0.0'),
      entry('official-id', 'ID', '1.0.1'),
    ],
  };
  const releases = [
    { id: 10, tag_name: 'tax-pack-official-ye-v1.0.0', draft: false, prerelease: false, published_at: '2026-11-29T19:41:39Z' },
    { id: 11, tag_name: 'tax-pack-official-id-v1.0.1', draft: false, prerelease: false, published_at: '2026-11-29T19:54:35Z' },
    { id: 12, tag_name: 'tax-pack-official-id-v1.0.0', draft: false, prerelease: false, published_at: '2026-12-01T00:00:00Z' },
    { id: 13, tag_name: 'tax-pack-official-br-v1.0.0', draft: true, prerelease: false, published_at: '2026-12-02T00:00:00Z' },
    { id: 14, tag_name: 'v9.9.9', draft: false, prerelease: false, published_at: '2026-12-03T00:00:00Z' },
  ];
  assert.equal(selectCatalogReleaseTag(releases, catalog), 'tax-pack-official-id-v1.0.1');
});

test('selectCatalogReleaseTag fails when no active published release matches the catalog', () => {
  const catalog = { schemaVersion: 1, packs: [entry('official-id', 'ID', '1.0.1')] };
  assert.throws(
    () => selectCatalogReleaseTag([{ id: 1, tag_name: 'tax-pack-official-id-v1.0.0', draft: false, prerelease: false, published_at: '2026-11-29T00:00:00Z' }], catalog),
    /No published active tax-pack release/,
  );
});

test('fetch-published-catalog.sh ignores prereleases so they never leak into the live catalog', () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'flocafe-fetch-catalog-test-'));
  try {
    const binDir = path.join(scratch, 'bin');
    const workDir = path.join(scratch, 'work');
    const downloadedLog = path.join(scratch, 'downloaded.log');
    fs.mkdirSync(binDir, { recursive: true });

    const releases = [
      { id: 1, tag_name: 'tax-pack-official-br-v1.0.0', draft: false, prerelease: false, published_at: '2026-11-29T10:00:00Z' },
      { id: 2, tag_name: 'tax-pack-official-br-v1.0.1', draft: false, prerelease: true, published_at: '2026-12-06T10:00:00Z' },
      { id: 3, tag_name: 'tax-pack-official-id-v1.0.1', draft: false, prerelease: false, published_at: '2026-11-29T12:00:00Z' },
    ];
    const releasesFile = path.join(scratch, 'releases.json');
    fs.writeFileSync(releasesFile, `${JSON.stringify(releases, null, 2)}\n`);

    const catalogByTag = {
      'tax-pack-official-br-v1.0.0': { schemaVersion: 1, packs: [entry('official-br', 'BR', '1.0.0')] },
      'tax-pack-official-br-v1.0.1': { schemaVersion: 1, packs: [entry('official-br', 'BR', '1.0.1')] },
      'tax-pack-official-id-v1.0.1': { schemaVersion: 1, packs: [entry('official-id', 'ID', '1.0.1')] },
    };
    const catalogsFile = path.join(scratch, 'catalogs.json');
    fs.writeFileSync(catalogsFile, JSON.stringify(catalogByTag));

    const stubGh = path.join(binDir, 'gh');
    fs.writeFileSync(
      stubGh,
      `#!/usr/bin/env bash
set -euo pipefail
if [[ "$1" == "api" ]]; then
  jq -r "$5" ${JSON.stringify(releasesFile)}
elif [[ "$1" == "release" && "$2" == "download" ]]; then
  tag="$3"
  out="$9"
  printf '%s\\n' "$tag" >> ${JSON.stringify(downloadedLog)}
  jq -c --arg tag "$tag" '.[$tag]' ${JSON.stringify(catalogsFile)} > "$out"
else
  exit 1
fi
`,
      { mode: 0o755 },
    );

    execFileSync(
      'bash',
      [path.join(repoRoot, 'scripts/tax-packs/fetch-published-catalog.sh'), 'FreeOpenSourcePOS/FloCafe-Plugins', workDir],
      { env: { ...process.env, PATH: `${binDir}:${process.env.PATH}` } },
    );

    const downloadedTags = fs.readFileSync(downloadedLog, 'utf8').trim().split('\n').sort();
    assert.deepEqual(downloadedTags, [
      'tax-pack-official-br-v1.0.0',
      'tax-pack-official-id-v1.0.1',
    ]);

    const built = JSON.parse(fs.readFileSync(path.join(workDir, 'catalog.json'), 'utf8'));
    assert.deepEqual(ids(built), ['official-br@1.0.0', 'official-id@1.0.1']);
    assert.equal(selectCatalogReleaseTag(releases, built), 'tax-pack-official-id-v1.0.1');
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test('tax-pack-catalog workflow refreshes on publish, unpublish, and delete without looping on edit', () => {
  const workflowPath = path.join(repoRoot, '.github', 'workflows', 'tax-pack-catalog.yml');
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const typesMatch = workflow.match(/^\s*types:\s*\[([^\]]+)\]/m);
  assert.ok(typesMatch, 'tax-pack-catalog.yml must declare release event types');
  const types = typesMatch[1].split(',').map((item) => item.trim());
  assert.ok(types.includes('published'), 'must trigger on published');
  assert.ok(types.includes('unpublished'), 'must trigger on unpublished');
  assert.ok(types.includes('deleted'), 'must trigger on deleted');
  assert.equal(types.includes('edited'), false, 'must not trigger on edited (loops with gh release edit --latest)');
});
