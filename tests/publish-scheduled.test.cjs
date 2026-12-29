const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { parseSchedule, run } = require('../scripts/tax-packs/publish-scheduled.cjs');

const VN = 'tax-pack-official-vn-v1.0.1';
const AL = 'tax-pack-official-al-v1.0.1';
const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/tax-pack-scheduled-publish.yml'), 'utf8');
const schedule = parseSchedule(workflow.match(/SCHEDULE: \|\n((?: {12}\S.*\n)+)/)[1]);

const release = (tag, overrides = {}) => {
  const file = `${tag.replace(/^tax-pack-/, '')}.json`;
  return {
    tag_name: tag, draft: true, prerelease: false,
    assets: ['catalog.json', file, `${file}.sig`].map((name) => ({ name })),
    ...overrides,
  };
};
const catalog = (vn = '1.0.0', al = '1.0.0') => ({
  packs: [{ id: 'official-vn', version: vn }, { id: 'official-al', version: al }],
});

function simulate({ at, releases = [release(VN), release(AL)], live = catalog(), dryRun = false, publishError }) {
  const calls = [];
  const lines = [];
  const result = run({
    schedule, now: Date.parse(at), dryRun, log: (line) => lines.push(line),
    github: {
      listReleases: () => releases,
      liveCatalog: () => live,
      publish: (tag) => {
        if (tag === publishError) throw new Error('boom');
        calls.push(tag);
      },
      refreshCatalog: () => calls.push('refresh'),
    },
  });
  return { ...result, calls, log: lines.join('\n') };
}

test('the workflow schedules each pack for local midnight on 1 January 2027', () => {
  assert.deepEqual(schedule.map(({ tag, publishAt }) => [tag, publishAt]), [
    [VN, '2026-12-31T17:00:00Z'],
    [AL, '2026-12-31T23:00:00Z'],
  ]);
  const local = (at, timeZone) => new Date(at).toLocaleString('sv-SE', { timeZone });
  assert.equal(local(schedule[0].publishAt, 'Asia/Ho_Chi_Minh'), '2027-01-01 00:00:00');
  assert.equal(local(schedule[1].publishAt, 'Europe/Tirane'), '2027-01-01 00:00:00');
});

test('each pack is published only once its own time has come', () => {
  assert.deepEqual(simulate({ at: '2026-12-31T16:59:59Z' }).calls, []);
  assert.deepEqual(simulate({ at: '2026-12-31T17:00:00Z' }).calls, [VN, 'refresh']);
  assert.deepEqual(simulate({ at: '2026-12-31T22:59:59Z' }).calls, [VN, 'refresh']);
  assert.deepEqual(simulate({ at: '2027-01-01T00:10:00Z' }).calls, [VN, AL, 'refresh']);
});

test('a missing draft is skipped without blocking the other pack', () => {
  const result = simulate({ at: '2027-01-01T00:10:00Z', releases: [release(AL)] });
  assert.deepEqual(result.calls, [AL, 'refresh']);
  assert.equal(result.failed, false);
});

test('repeated runs do nothing once the packs are published and in the catalog', () => {
  const releases = [release(VN, { draft: false }), release(AL, { draft: false })];
  const at = '2027-01-01T01:10:00Z';
  assert.deepEqual(simulate({ at, releases, live: catalog('1.0.1', '1.0.1') }).calls, []);
  assert.deepEqual(simulate({ at, releases, live: catalog('1.0.10', '1.1.0') }).calls, []);
});

test('a published pack missing from the live catalog triggers another refresh', () => {
  const releases = [release(VN, { draft: false }), release(AL, { draft: false })];
  assert.deepEqual(simulate({ at: '2027-01-01T01:10:00Z', releases, live: catalog('1.0.0', '1.0.1') }).calls, ['refresh']);
});

test('wrong assets or a failed publish fail the run without blocking the other pack', () => {
  const at = '2027-01-01T00:10:00Z';
  for (const assets of [[], release(VN).assets.slice(0, 2), [...release(VN).assets, { name: 'extra' }], release(AL).assets]) {
    const result = simulate({ at, releases: [release(VN, { assets }), release(AL)] });
    assert.deepEqual(result.calls, [AL, 'refresh']);
    assert.equal(result.failed, true);
  }
  const result = simulate({ at, publishError: VN });
  assert.deepEqual(result.calls, [AL, 'refresh']);
  assert.equal(result.failed, true);
});

test('a dry run reports the plan and changes nothing', () => {
  const result = simulate({ at: '2027-01-01T00:10:00Z', dryRun: true });
  assert.deepEqual(result.calls, []);
  assert.match(result.log, /vn-v1\.0\.1: publish/);
  assert.match(result.log, /would refresh the catalog/);
});

test('invalid schedules are rejected', () => {
  for (const text of ['', VN, `${VN} 2026-12-31`, `${VN} 2026-12-31T17:00:00+07:00`, `v1.0.1 2026-12-31T17:00:00Z`]) {
    assert.throws(() => parseSchedule(text));
  }
});
