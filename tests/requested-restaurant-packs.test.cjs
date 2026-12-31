'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { countries, versionsOf, buildWrapper, run } = require('../scripts/generate-requested-restaurant-packs.cjs');
// Hand-written expectations: [entered price, tax, total to pay] per category.
const vectors = require('./fixtures/requested-pack-vectors.json');

const root = path.resolve(__dirname, '..');
const wrapperPath = (code, version) => path.join(root, 'tax-packs', `official-${code.toLowerCase()}`, `v${version}`, 'plugin.json');
const readWrapper = (code, version) => JSON.parse(fs.readFileSync(wrapperPath(code, version), 'utf8'));
const releases = Object.keys(countries).flatMap((code) => versionsOf(code).map((version) => [code, version]));
const vectorsFor = (code, version) => vectors[version === '1.0.0' ? code.toLowerCase() : `${code.toLowerCase()}@${version}`];

test('requested packs match their generator byte for byte', () => {
  assert.equal(Object.keys(countries).length, 21);
  for (const [code, version] of releases) {
    assert.equal(fs.readFileSync(wrapperPath(code, version), 'utf8'), `${JSON.stringify(buildWrapper(code, version), null, 2)}\n`, `${code}@${version}`);
  }
});

test('every category of every requested pack produces the expected tax and total', () => {
  for (const [code, version] of releases) {
    const { taxPack } = readWrapper(code, version);
    const expected = vectorsFor(code, version);
    assert.deepEqual(taxPack.categories.map((c) => c.id).sort(), Object.keys(expected).sort(), code);
    const scale = 10 ** taxPack.taxRounding.decimalPlaces;
    for (const category of taxPack.categories) {
      const [price, tax, total] = expected[category.id];
      const rate = category.ruleIds.reduce((sum, id) => sum + Number(taxPack.rules.find((rule) => rule.id === id).rate), 0) / 100;
      const gross = Number(price);
      const rawTax = taxPack.inclusivePricingDefault ? gross - gross / (1 + rate) : gross * rate;
      const actualTax = Math.round(rawTax * scale + 1e-6) / scale;
      assert.equal(actualTax, tax, `${code}/${category.id} tax`);
      assert.equal(Math.round((taxPack.inclusivePricingDefault ? gross : gross + actualTax) * scale) / scale, total, `${code}/${category.id} total`);
    }
  }
});

test('requested pack receipts keep printable labels and one detailed and one simple layout each', () => {
  for (const [code, version] of releases) {
    const wrapper = readWrapper(code, version);
    for (const rule of wrapper.taxPack.rules) assert.ok(rule.label.length <= 22, `${code}/${rule.id} label is too long`);
    assert.ok(wrapper.taxPack.categories.some((c) => c.id === 'no_tax' && c.ruleIds.length === 0), code);
    const ids = wrapper.printTemplates.map((template) => template.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(ids.filter((id) => id.endsWith('-simple.v1')).length * 2, ids.length, code);
    for (const { id, templatePayload } of wrapper.printTemplates) {
      assert.deepEqual(templatePayload.widthProfiles.map((profile) => profile.columns), [32, 36, 40, 42, 44, 48], id);
      for (const title of [templatePayload.header.taxTitleWhenTaxPresent, templatePayload.header.titleWhenTaxAbsent]) assert.ok(title && title.length <= 32, id);
      for (const profile of templatePayload.widthProfiles) {
        for (const column of profile.layout.lineItems.columns) assert.ok(column.label.length <= column.width, `${id}@${profile.columns} ${column.key}`);
      }
    }
  }
});

test('the 2027 updates keep every category, change only the general rate and have no end date', () => {
  for (const [code, rate] of [['AL', '21'], ['VN', '10']]) {
    const before = readWrapper(code, '1.0.0');
    const after = readWrapper(code, '1.0.1');
    assert.deepEqual(after.taxPack.categories.map((c) => c.id), before.taxPack.categories.map((c) => c.id), code);
    assert.deepEqual(after.taxPack.defaultCategories, before.taxPack.defaultCategories, code);
    assert.deepEqual(after.printTemplates, before.printTemplates, code);
    assert.equal(after.taxPack.rules.find((rule) => rule.id === 'standard').rate, rate, code);
    assert.equal(after.taxPack.effectiveFrom, '2027-01-01', code);
    assert.equal('effectiveTo' in after.taxPack, false, code);
  }
});

test('the requested pack generator keeps existing artifacts and never moves a source pack backwards', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flocafe-requested-'));
  try {
    const artifact = path.join(tmp, 'tax-packs', 'official-vn', 'v1.0.1', 'plugin.json');
    const newer = path.join(tmp, 'main', 'tax-packs', 'al.json');
    for (const file of [artifact, newer]) fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(artifact, '{"sentinel":true}\n');
    fs.writeFileSync(newer, '{"version":"1.0.2"}\n');
    run(tmp);
    assert.equal(fs.readFileSync(artifact, 'utf8'), '{"sentinel":true}\n');
    assert.equal(fs.readFileSync(newer, 'utf8'), '{"version":"1.0.2"}\n');
    assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'main', 'tax-packs', 'vn.json'), 'utf8')).version, '1.0.1');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
