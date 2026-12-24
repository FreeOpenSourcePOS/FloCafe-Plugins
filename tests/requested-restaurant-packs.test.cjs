'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { countries, buildWrapper } = require('../scripts/generate-requested-restaurant-packs.cjs');
// Hand-written expectations: [entered price, tax, total to pay] per category.
const vectors = require('./fixtures/requested-pack-vectors.json');

const root = path.resolve(__dirname, '..');
const wrapperPath = (code) => path.join(root, 'tax-packs', `official-${code.toLowerCase()}`, 'v1.0.0', 'plugin.json');

test('requested packs match their generator byte for byte', () => {
  assert.equal(Object.keys(countries).length, 21);
  for (const code of Object.keys(countries)) {
    assert.equal(fs.readFileSync(wrapperPath(code), 'utf8'), `${JSON.stringify(buildWrapper(code), null, 2)}\n`, code);
  }
});

test('every category of every requested pack produces the expected tax and total', () => {
  for (const code of Object.keys(countries)) {
    const { taxPack } = JSON.parse(fs.readFileSync(wrapperPath(code), 'utf8'));
    const expected = vectors[code.toLowerCase()];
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
  for (const code of Object.keys(countries)) {
    const wrapper = JSON.parse(fs.readFileSync(wrapperPath(code), 'utf8'));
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
