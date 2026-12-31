'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const {
  compareSemver,
  readPackForTag,
  validateWrappedArtifact,
} = require('../scripts/tax-packs/prepare-release.cjs');
const generator = require('../scripts/generate-official-wrappers.cjs');

const EXPECTED_MIN_WRAPPED_FLO_VERSION = '3.2.0';
const EXPECTED_UNPUBLISHED_COUNTRIES = ['NZ', 'DK', 'NL', 'CH', 'HK'];
const ISO4217_ZERO_DECIMAL_CURRENCIES = new Set([
  'BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW',
  'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF',
]);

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

    const wrapperMinCmp = compareSemver(artifact.minFloVersion, EXPECTED_MIN_WRAPPED_FLO_VERSION);
    assert.ok(
      wrapperMinCmp !== null && wrapperMinCmp >= 0,
      `${file}: minFloVersion ${artifact.minFloVersion} must be >= ${EXPECTED_MIN_WRAPPED_FLO_VERSION}`,
    );
    const packMinCmp = compareSemver(artifact.taxPack.minFloVersion, EXPECTED_MIN_WRAPPED_FLO_VERSION);
    assert.ok(
      packMinCmp !== null && packMinCmp >= 0,
      `${file}: taxPack.minFloVersion ${artifact.taxPack.minFloVersion} must be >= ${EXPECTED_MIN_WRAPPED_FLO_VERSION}`,
    );

    for (const tpl of artifact.printTemplates) {
      const profiles = tpl.templatePayload?.widthProfiles || [];
      assert.ok(profiles.length > 0, `${file}: ${tpl.id} must declare widthProfiles`);
      for (const profile of profiles) {
        assert.ok(Number.isInteger(profile.columns) && profile.columns > 0, `${file}: ${tpl.id} widthProfile columns must be positive integer`);
        const lineItems = profile.layout?.lineItems;
        assert.ok(lineItems && Array.isArray(lineItems.columns) && lineItems.columns.length > 0, `${file}: ${tpl.id}@${profile.columns} missing lineItems.columns`);
        for (const col of lineItems.columns) {
          assert.ok(Number.isInteger(col.width) && col.width > 0, `${file}: ${tpl.id}@${profile.columns} col ${col.key} width must be positive integer`);
        }
        const gap = lineItems.gap === undefined ? 0 : lineItems.gap;
        assert.ok(Number.isInteger(gap) && gap >= 0, `${file}: ${tpl.id}@${profile.columns} lineItems.gap must be non-negative integer`);
        const widthSum = lineItems.columns.reduce((sum, col) => sum + col.width, 0)
          + gap * Math.max(0, lineItems.columns.length - 1);
        assert.ok(
          widthSum <= profile.columns,
          `${file}: ${tpl.id}@${profile.columns} lineItems overflow (${widthSum} > ${profile.columns})`,
        );

        const taxSummary = profile.layout?.taxSummary;
        if (taxSummary !== undefined) {
          assert.ok(
            taxSummary
              && Number.isInteger(taxSummary.labelWidth) && taxSummary.labelWidth >= 0
              && Number.isInteger(taxSummary.amountWidth) && taxSummary.amountWidth >= 0,
            `${file}: ${tpl.id}@${profile.columns} taxSummary widths must be non-negative integers`,
          );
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

test('a newer pack version keeps every category and rule id, which FloCafe requires for updates', () => {
  for (const { packId, versions } of listPackVersions()) {
    for (let index = 1; index < versions.length; index += 1) {
      const [older, newer] = [versions[index - 1], versions[index]].map((version) => (
        JSON.parse(fs.readFileSync(path.join(taxPacksDir, packId, `v${version}`, 'plugin.json'), 'utf8')).taxPack
      ));
      for (const key of ['categories', 'rules']) {
        const kept = new Set(newer[key].map((entry) => entry.id));
        const dropped = older[key].map((entry) => entry.id).filter((id) => !kept.has(id));
        assert.deepEqual(dropped, [], `${packId} ${newer.version} drops ${key} of ${older.version}`);
      }
    }
  }
});

test('latest official packs for ISO 4217 zero-decimal currencies use whole-unit rounding', () => {
  for (const { packId, latestVersion } of listPackVersions()) {
    const file = path.join(taxPacksDir, packId, `v${latestVersion}`, 'plugin.json');
    const artifact = JSON.parse(fs.readFileSync(file, 'utf8'));
    const pack = artifact.taxPack;
    if (!ISO4217_ZERO_DECIMAL_CURRENCIES.has(pack.currency)) continue;
    assert.equal(
      pack.taxRounding?.decimalPlaces,
      0,
      `${file}: zero-decimal currency ${pack.currency} must use taxRounding.decimalPlaces=0`,
    );
    assert.equal(
      pack.payableRounding?.increment,
      '1',
      `${file}: zero-decimal currency ${pack.currency} must use payableRounding.increment="1"`,
    );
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
  assert.equal(samplePack.minFloVersion, EXPECTED_MIN_WRAPPED_FLO_VERSION);

  for (const invalidVersion of ['2.4.0', '3.2', 'invalid', '', undefined]) {
    const wrapped = generator.makeWrapper({ ...samplePack, minFloVersion: invalidVersion }, 'Testland');
    assert.equal(wrapped.minFloVersion, EXPECTED_MIN_WRAPPED_FLO_VERSION);
    assert.equal(wrapped.taxPack.minFloVersion, EXPECTED_MIN_WRAPPED_FLO_VERSION);
  }
  const higherWrapped = generator.makeWrapper({ ...samplePack, minFloVersion: '3.5.0' }, 'Testland');
  assert.equal(higherWrapped.minFloVersion, '3.5.0');
  assert.equal(higherWrapped.taxPack.minFloVersion, '3.5.0');

  for (const simple of [false, true]) {
    const tpl = generator.template('XX', 'Testland', simple);
    for (const profile of tpl.templatePayload.widthProfiles) {
      const { gap, columns } = profile.layout.lineItems;
      const sum = columns.reduce((acc, col) => acc + col.width, 0) + gap * (columns.length - 1);
      assert.ok(sum <= profile.columns, `default template simple=${simple} @${profile.columns} overflowed (${sum} > ${profile.columns})`);
    }
  }

  assert.deepEqual(generator.parseArgs([]), { includeUnpublished: false });
  assert.deepEqual(generator.parseArgs(['--include-unpublished']), { includeUnpublished: true });
  assert.throws(() => generator.parseArgs(['--overwrite']), /Unknown flag: --overwrite/);

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'flocafe-generator-test-'));
  try {
    const immutableWrapperPath = path.join(tmpRoot, 'tax-packs', 'official-au', 'v1.0.0', 'plugin.json');
    const newerSourcePath = path.join(tmpRoot, 'main', 'tax-packs', 'au.json');
    const sameVersionWrapperPath = path.join(tmpRoot, 'tax-packs', 'official-de', 'v1.0.0', 'plugin.json');
    const sameVersionSourcePath = path.join(tmpRoot, 'main', 'tax-packs', 'de.json');
    fs.mkdirSync(path.dirname(immutableWrapperPath), { recursive: true });
    fs.mkdirSync(path.dirname(newerSourcePath), { recursive: true });
    fs.mkdirSync(path.dirname(sameVersionWrapperPath), { recursive: true });
    fs.writeFileSync(immutableWrapperPath, '{"sentinel":true}\n');
    fs.writeFileSync(newerSourcePath, '{"version":"1.0.1","sentinel":true}\n');
    fs.writeFileSync(sameVersionWrapperPath, '{"version":"1.0.0","sentinel":true}\n');
    fs.writeFileSync(sameVersionSourcePath, '{"version":"1.0.0","sentinel":true}\n');

    generator.run({ root: tmpRoot, includeUnpublished: false });
    assert.equal(fs.readFileSync(immutableWrapperPath, 'utf8'), '{"sentinel":true}\n');
    assert.equal(fs.readFileSync(newerSourcePath, 'utf8'), '{"version":"1.0.1","sentinel":true}\n');
    assert.equal(fs.readFileSync(sameVersionWrapperPath, 'utf8'), '{"version":"1.0.0","sentinel":true}\n');
    assert.equal(fs.readFileSync(sameVersionSourcePath, 'utf8'), '{"version":"1.0.0","sentinel":true}\n');

    for (const code of ['cm', 'ug', 'vn']) {
      const generatedSource = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'main', 'tax-packs', `${code}.json`), 'utf8'));
      assert.equal(generatedSource.taxRounding.decimalPlaces, 0, `${code} must default to 0 decimal places`);
      assert.equal(generatedSource.payableRounding.increment, '1', `${code} must default to payable increment "1"`);
    }
    for (const code of EXPECTED_UNPUBLISHED_COUNTRIES) {
      assert.equal(
        fs.existsSync(path.join(tmpRoot, 'tax-packs', `official-${code.toLowerCase()}`, 'v1.0.0', 'plugin.json')),
        false,
        `Unpublished country ${code} must not be generated without --include-unpublished`,
      );
      assert.equal(
        fs.existsSync(path.join(tmpRoot, 'main', 'tax-packs', `${code.toLowerCase()}.json`)),
        false,
        `Unpublished country source ${code} must not be generated without --include-unpublished`,
      );
    }
    assert.equal(
      fs.existsSync(path.join(tmpRoot, 'tax-packs', 'official-sg', 'v1.0.0', 'plugin.json')),
      true,
      'Published country SG should be generated by default',
    );

    generator.run({ root: tmpRoot, includeUnpublished: true });
    for (const code of EXPECTED_UNPUBLISHED_COUNTRIES) {
      const wrapperPath = path.join(tmpRoot, 'tax-packs', `official-${code.toLowerCase()}`, 'v1.0.0', 'plugin.json');
      assert.equal(fs.existsSync(wrapperPath), true, `Unpublished country ${code} should be generated with --include-unpublished`);
      const wrapper = JSON.parse(fs.readFileSync(wrapperPath, 'utf8'));
      assert.doesNotThrow(() => validateWrappedArtifact(wrapper, wrapper.taxPack, wrapperPath));
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
