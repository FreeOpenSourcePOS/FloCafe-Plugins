#!/usr/bin/env node

'use strict';

// Rebuilds the cumulative catalog from every published release, so the result
// does not depend on GitHub's release list order or on which release was newest
// when a draft was signed. Each release contributes only the entry for its own tag.

const fs = require('fs');
const path = require('path');
const { TAG_PATTERN } = require('./prepare-release.cjs');

function compareVersions(left, right) {
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function ownEntry(tag, catalog) {
  const match = TAG_PATTERN.exec(tag);
  if (!match) throw new Error(`Not a tax-pack tag: ${tag}`);
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.packs)) {
    throw new Error(`${tag}: catalog has an unsupported schema`);
  }
  const [, id, version] = match;
  const entry = catalog.packs.find((candidate) => candidate.id === id && candidate.version === version);
  if (!entry || !entry.downloadUrl?.includes(`/releases/download/${tag}/`)) {
    throw new Error(`${tag}: catalog has no entry for its own release`);
  }
  return entry;
}

function buildCatalog(releases, generatedAt = new Date().toISOString()) {
  const byId = new Map();
  for (const { tag, catalog } of releases) {
    const entry = ownEntry(tag, catalog);
    const current = byId.get(entry.id);
    if (!current || compareVersions(entry.version, current.version) > 0) byId.set(entry.id, entry);
  }
  const entries = [...byId.values()];
  // Same rule as prepare-release: official packs supersede community ones per country.
  const officialCountries = new Set(entries
    .filter((entry) => entry.publisher === 'FreeOpenSourcePOS' && !entry.id.startsWith('community-'))
    .map((entry) => entry.country));
  const packs = entries
    .filter((entry) => !(entry.id.startsWith('community-') && officialCountries.has(entry.country)))
    .sort((left, right) => left.id.localeCompare(right.id));
  return { schemaVersion: 1, generatedAt, packs };
}

function selectCatalogReleaseTag(releases, catalog) {
  if (!Array.isArray(releases)) throw new Error('Releases metadata must be an array');
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.packs)) {
    throw new Error('Catalog has an unsupported schema');
  }
  const activeKeys = new Set(catalog.packs.map((entry) => `${entry.id}@${entry.version}`));
  const candidates = releases
    .filter((release) => {
      if (!release || release.draft || release.prerelease) return false;
      const match = TAG_PATTERN.exec(release.tag_name || '');
      if (!match) return false;
      const [, id, version] = match;
      return activeKeys.has(`${id}@${version}`);
    })
    .sort((left, right) => {
      const leftTime = Date.parse(left.published_at || left.created_at || '') || 0;
      const rightTime = Date.parse(right.published_at || right.created_at || '') || 0;
      return (leftTime - rightTime)
        || ((left.id || 0) - (right.id || 0))
        || String(left.tag_name).localeCompare(String(right.tag_name));
    });
  if (candidates.length === 0) {
    throw new Error('No published active tax-pack release found to host catalog.json');
  }
  return candidates[candidates.length - 1].tag_name;
}

// --releases is a directory holding one <tag>.json catalog per published release.
// --select-tag <releases.json> --catalog <catalog.json> prints the newest active release tag.
function main(argv) {
  if (argv[0] === '--select-tag') {
    const [, releasesPath, catalogFlag, catalogPath] = argv;
    if (!releasesPath || catalogFlag !== '--catalog' || !catalogPath) {
      throw new Error('Usage: build-catalog.cjs --select-tag <releases.json> --catalog <catalog.json>');
    }
    const releases = JSON.parse(fs.readFileSync(releasesPath, 'utf8'));
    const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
    console.log(selectCatalogReleaseTag(releases, catalog));
    return;
  }
  const [releasesFlag, directory, outputFlag, output] = argv;
  if (releasesFlag !== '--releases' || !directory || outputFlag !== '--output' || !output) {
    throw new Error('Usage: build-catalog.cjs --releases <directory> --output <catalog.json>');
  }
  const releases = fs.readdirSync(directory)
    .filter((file) => file.endsWith('.json'))
    .map((file) => ({
      tag: file.slice(0, -'.json'.length),
      catalog: JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8')),
    }));
  if (releases.length === 0) throw new Error('No published release catalogs found');
  const catalog = buildCatalog(releases);
  fs.writeFileSync(output, `${JSON.stringify(catalog, null, 2)}\n`);
  console.log(`Built catalog with ${catalog.packs.length} packs from ${releases.length} releases`);
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

module.exports = { buildCatalog, selectCatalogReleaseTag };
