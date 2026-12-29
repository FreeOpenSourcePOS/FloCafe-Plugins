#!/usr/bin/env node
// Publishes prepared tax-pack drafts once their publish time has come.
// A person creates each draft by pushing its tag; with no draft this does nothing.
// Safe to run repeatedly.
//
// Environment:
//   SCHEDULE  one "<tag> <UTC publish time>" per line
//   REPO      owner/name
//   DRY_RUN   "true" reports what would happen and changes nothing
const { execFileSync } = require('node:child_process');
const { compareSemver } = require('./prepare-release.cjs');

const TAG = /^tax-pack-([a-z0-9][a-z0-9-]*)-v(\d+\.\d+\.\d+)$/;
const UTC_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

function parseSchedule(text) {
  const entries = String(text || '').split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
    const [tag, publishAt, ...rest] = line.split(/\s+/);
    const match = TAG.exec(tag);
    if (!match || rest.length || !UTC_TIME.test(publishAt || '') || !Number.isFinite(Date.parse(publishAt))) {
      throw new Error(`Invalid schedule line: ${line}`);
    }
    return { tag, id: match[1], version: match[2], publishAt };
  });
  if (!entries.length) throw new Error('SCHEDULE is empty');
  return entries;
}

function assetProblem(entry, release) {
  const file = `${entry.id}-v${entry.version}.json`;
  const expected = ['catalog.json', file, `${file}.sig`].sort().join(', ');
  const actual = release.assets.map((asset) => asset.name).sort().join(', ');
  return actual === expected ? null : `expected assets ${expected}; found ${actual || 'none'}`;
}

function inCatalog(entry, catalog) {
  return catalog.packs.some((pack) => pack.id === entry.id && compareSemver(pack.version, entry.version) >= 0);
}

// action: skip | publish | refresh | error
function decide(entry, release, catalog, now) {
  const problem = release?.draft ? assetProblem(entry, release) : null;
  if (now < Date.parse(entry.publishAt)) {
    const state = !release ? 'no draft yet' : !release.draft ? 'ALREADY PUBLISHED' : problem || 'draft ready';
    return { action: 'skip', reason: `too early, publishes at ${entry.publishAt} (${state})` };
  }
  if (!release) return { action: 'skip', reason: 'no release or draft exists' };
  if (release.draft) {
    if (problem) return { action: 'error', reason: problem };
    return { action: 'publish', reason: 'draft is ready' };
  }
  // An earlier run may have published the release without refreshing the catalog.
  if (!release.prerelease && !inCatalog(entry, catalog)) {
    return { action: 'refresh', reason: 'published, but missing from the live catalog' };
  }
  return { action: 'skip', reason: 'already published' };
}

function run({ schedule, now, dryRun, github, log = console.log }) {
  const releases = github.listReleases();
  const catalog = github.liveCatalog();
  let refresh = false;
  let failed = false;
  for (const entry of schedule) {
    const { action, reason } = decide(entry, releases.find((release) => release.tag_name === entry.tag), catalog, now);
    log(`${entry.tag}: ${action} - ${reason}`);
    if (action === 'error') failed = true;
    if (action === 'refresh') refresh = true;
    if (action === 'publish') {
      try {
        if (!dryRun) github.publish(entry.tag);
        refresh = true;
      } catch (error) {
        failed = true;
        log(`${entry.tag}: publishing failed - ${error.message}`);
      }
    }
  }
  if (refresh) {
    log(dryRun ? 'Dry run: would refresh the catalog' : 'Refreshing the catalog');
    if (!dryRun) github.refreshCatalog();
  }
  if (dryRun) log('Dry run: nothing was changed');
  return { refresh, failed };
}

function githubClient(repo) {
  const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return {
    listReleases: () => JSON.parse(gh('api', '--paginate', '--slurp', `repos/${repo}/releases?per_page=100`)).flat(),
    liveCatalog: () => JSON.parse(gh('release', 'download', '--repo', repo, '--pattern', 'catalog.json', '--output', '-')),
    publish: (tag) => gh('release', 'edit', tag, '--repo', repo, '--draft=false'),
    // Releases published with GITHUB_TOKEN do not trigger the catalog workflow, so start it here.
    refreshCatalog: () => gh('workflow', 'run', 'tax-pack-catalog.yml', '--repo', repo, '--ref', 'main'),
  };
}

if (require.main === module) {
  try {
    const { REPO, SCHEDULE, DRY_RUN } = process.env;
    if (!REPO) throw new Error('REPO is required');
    const result = run({
      schedule: parseSchedule(SCHEDULE),
      now: Date.now(),
      dryRun: DRY_RUN === 'true',
      github: githubClient(REPO),
    });
    if (result.failed) process.exitCode = 1;
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { parseSchedule, decide, run };
