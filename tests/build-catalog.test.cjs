'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { buildCatalog, selectCatalogReleaseTag } = require('../scripts/tax-packs/build-catalog.cjs');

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
