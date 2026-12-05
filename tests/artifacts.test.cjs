'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const {
  MIN_WRAPPED_FLO_VERSION,
  compareSemver,
  readPackForTag,
  validateWrappedArtifact,
} = require('../scripts/tax-packs/prepare-release.cjs');
const generator = require('../scripts/generate-official-wrappers.cjs');

const repoRoot = path.resolve(__dirname, '..');
const taxPacksDir = path.join(repoRoot, 'tax-packs');
const sourcePacksDir = path.join(repoRoot, 'main', 'tax-packs');

function listPackVersions() {
  const results = [];
  for (const packId of fs.readdirSync(taxPacksDir).sort()) {
    const packDir = path.join(taxPacksDir, packId);
    if (!fs.statSync(packDir).isDirectory()) continue;
    const versions = fs.readdirSync(packDir)
      .filter((entry) => /^v\d+\.\d+\.\d+$/.test(entry))
      .map((entry) => entry.slice(1))
      .sort((left, right) => compareSemver(left, right));
    assert.ok(versions.length > 0, `${packId} must have at least one version directory`);
    results.push({
      packId,
      versions,
      latestVersion: versions[versions.length - 1],
    });
  }
  return results;
}

test('every JSON file in main/tax-packs and tax-packs parses cleanly', () => {
  const jsonFiles = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.name.endsWith('.json')) jsonFiles.push(fullPath);
    }
  };
  walk(sourcePacksDir);
  walk(taxPacksDir);
  assert.ok(jsonFiles.length > 0);
  for (const file of jsonFiles) {
    assert.doesNotThrow(() => JSON.parse(fs.readFileSync(file, 'utf8')), `Invalid JSON: ${file}`);
  }
});

test('all wrapped plugin.json artifacts have consistent wrapper metadata', () => {
  for (const { packId, versions } of listPackVersions()) {
    for (const version of versions) {
      const file = path.join(taxPacksDir, packId, `v${version}`, 'plugin.json');
      assert.ok(fs.existsSync(file), `Missing ${file}`);
      const artifact = JSON.parse(fs.readFileSync(file, 'utf8'));
      assert.equal(artifact.schemaVersion, 1, `${file}: schemaVersion`);
      assert.equal(artifact.artifactType, 'country-tax-pack-plugin', `${file}: artifactType`);
      assert.equal(artifact.id, `tax-pack-${packId}`, `${file}: id`);
      assert.equal(artifact.version, version, `${file}: version`);
      assert.equal(artifact.taxPack.id, packId, `${file}: taxPack.id`);
      assert.equal(artifact.taxPack.version, version, `${file}: taxPack.version`);
      assert.equal(artifact.country, artifact.taxPack.country, `${file}: country`);
      assert.equal(artifact.jurisdiction, artifact.taxPack.jurisdiction, `${file}: jurisdiction`);
      assert.equal(artifact.publishedAt, artifact.taxPack.publishedAt, `${file}: publishedAt`);
      assert.equal(artifact.minFloVersion, artifact.taxPack.minFloVersion, `${file}: minFloVersion`);
      assert.ok(Array.isArray(artifact.printTemplates) && artifact.printTemplates.length > 0, `${file}: printTemplates`);
      for (const tpl of artifact.printTemplates) {
        assert.equal(tpl.renderer?.id, 'flocafe-thermal-receipt-template', `${file}: ${tpl.id} renderer.id`);
        assert.equal(tpl.renderer?.version, 1, `${file}: ${tpl.id} renderer.version`);
        assert.equal(tpl.templatePayload?.format, 'escpos-line-template-v1', `${file}: ${tpl.id} payload format`);
      }
    }
  }
});

test('every latest wrapped plugin satisfies minFloVersion >= 3.2.0 and thermal column-width bounds', () => {
  for (const { packId, latestVersion } of listPackVersions()) {
    const file = path.join(taxPacksDir, packId, `v${latestVersion}`, 'plugin.json');
    const artifact = JSON.parse(fs.readFileSync(file, 'utf8'));

    assert.ok(
      compareSemver(artifact.minFloVersion, MIN_WRAPPED_FLO_VERSION) >= 0,
      `${file}: minFloVersion ${artifact.minFloVersion} must be >= ${MIN_WRAPPED_FLO_VERSION}`,
    );
    assert.ok(
      compareSemver(artifact.taxPack.minFloVersion, MIN_WRAPPED_FLO_VERSION) >= 0,
      `${file}: taxPack.minFloVersion ${artifact.taxPack.minFloVersion} must be >= ${MIN_WRAPPED_FLO_VERSION}`,
    );

    for (const tpl of artifact.printTemplates) {
      const profiles = tpl.templatePayload?.widthProfiles || [];
      assert.ok(profiles.length > 0, `${file}: ${tpl.id} must declare widthProfiles`);
      for (const profile of profiles) {
        const lineItems = profile.layout?.lineItems;
        assert.ok(lineItems && Array.isArray(lineItems.columns) && lineItems.columns.length > 0, `${file}: ${tpl.id}@${profile.columns} missing lineItems.columns`);
        for (const col of lineItems.columns) {
          assert.ok(Number.isInteger(col.width) && col.width > 0, `${file}: ${tpl.id}@${profile.columns} col ${col.key} width must be positive integer`);
        }
        const gap = lineItems.gap ?? 0;
        const widthSum = lineItems.columns.reduce((sum, col) => sum + col.width, 0)
          + gap * Math.max(0, lineItems.columns.length - 1);
        assert.ok(
          widthSum <= profile.columns,
          `${file}: ${tpl.id}@${profile.columns} lineItems overflow (${widthSum} > ${profile.columns})`,
        );

        const taxSummary = profile.layout?.taxSummary;
        if (taxSummary) {
          assert.ok(
            taxSummary.labelWidth + taxSummary.amountWidth + 1 <= profile.columns,
            `${file}: ${tpl.id}@${profile.columns} taxSummary overflow`,
          );
        }
      }
    }

    assert.doesNotThrow(() => validateWrappedArtifact(artifact, artifact.taxPack, file));

    const selected = readPackForTag(`tax-pack-${packId}-v${latestVersion}`, sourcePacksDir, taxPacksDir);
    assert.equal(selected.pack.id, packId);
    assert.equal(selected.pack.version, latestVersion);
  }
});

test('main/tax-packs source files stay in sync with every latest official wrapper taxPack', () => {
  for (const { packId, latestVersion } of listPackVersions()) {
    const file = path.join(taxPacksDir, packId, `v${latestVersion}`, 'plugin.json');
    const artifact = JSON.parse(fs.readFileSync(file, 'utf8'));
    const sourceFile = path.join(sourcePacksDir, `${artifact.country.toLowerCase()}.json`);
    assert.ok(fs.existsSync(sourceFile), `Missing source pack ${sourceFile} for ${packId}@${latestVersion}`);
    const sourcePack = JSON.parse(fs.readFileSync(sourceFile, 'utf8'));
    assert.deepEqual(sourcePack, artifact.taxPack, `${sourceFile} drifted from ${file}`);
  }
});

test('generate-official-wrappers defaults to exactProfileWidths=true, minFloVersion=3.2.0, and gates unpublished countries', () => {
  const samplePack = generator.basePack('XX', {
    name: 'Testland',
    currency: 'TST',
    rate: '10',
    label: 'VAT',
    registration: 'TAX ID',
  });
  assert.equal(samplePack.minFloVersion, '3.2.0');

  for (const simple of [false, true]) {
    const tpl = generator.template('XX', 'Testland', simple);
    for (const profile of tpl.templatePayload.widthProfiles) {
      const { gap, columns } = profile.layout.lineItems;
      const sum = columns.reduce((acc, col) => acc + col.width, 0) + gap * (columns.length - 1);
      assert.ok(sum <= profile.columns, `default template simple=${simple} @${profile.columns} overflowed (${sum} > ${profile.columns})`);
    }
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'flocafe-generator-test-'));
  try {
    generator.run({ root: tmpRoot, includeUnpublished: false });
    for (const code of generator.UNPUBLISHED_COUNTRIES) {
      assert.equal(
        fs.existsSync(path.join(tmpRoot, 'tax-packs', `official-${code.toLowerCase()}`, 'v1.0.0', 'plugin.json')),
        false,
        `Unpublished country ${code} must not be generated without --include-unpublished`,
      );
    }
    assert.equal(
      fs.existsSync(path.join(tmpRoot, 'tax-packs', 'official-sg', 'v1.0.0', 'plugin.json')),
      true,
      'Published country SG should be generated by default',
    );

    generator.run({ root: tmpRoot, includeUnpublished: true });
    for (const code of generator.UNPUBLISHED_COUNTRIES) {
      const wrapperPath = path.join(tmpRoot, 'tax-packs', `official-${code.toLowerCase()}`, 'v1.0.0', 'plugin.json');
      assert.equal(fs.existsSync(wrapperPath), true, `Unpublished country ${code} should be generated with --include-unpublished`);
      const wrapper = JSON.parse(fs.readFileSync(wrapperPath, 'utf8'));
      assert.doesNotThrow(() => validateWrappedArtifact(wrapper, wrapper.taxPack, wrapperPath));
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
