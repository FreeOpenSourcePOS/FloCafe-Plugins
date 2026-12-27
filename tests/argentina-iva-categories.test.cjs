'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..', 'tax-packs', 'official-ar');
const read = (version) => JSON.parse(fs.readFileSync(path.join(root, `v${version}`, 'plugin.json'), 'utf8'));

test('Argentina 1.1.0 adds IVA categories without changing what 1.0.1 stores use', () => {
  const previous = read('1.0.1');
  const next = read('1.1.0');
  const { categories, rules } = next.taxPack;

  assert.deepEqual(categories.slice(0, previous.taxPack.categories.length), previous.taxPack.categories);
  assert.deepEqual(rules.slice(0, previous.taxPack.rules.length), previous.taxPack.rules);
  assert.deepEqual(next.taxPack.defaultCategories, previous.taxPack.defaultCategories);
  assert.equal(next.taxPack.unclassifiedCategoryId, previous.taxPack.unclassifiedCategoryId);
  assert.deepEqual(next.printTemplates, previous.printTemplates);

  const rateOf = (id) => categories.find((category) => category.id === id).ruleIds
    .map((ruleId) => rules.find((rule) => rule.id === ruleId && rule.categoryIds.includes(id)).rate);
  assert.deepEqual(rateOf('standard'), ['21']);
  assert.deepEqual(rateOf('reduced'), ['10.5']);
  assert.deepEqual(rateOf('elevated'), ['27']);
  // FloCafe up to 3.22.12 refuses orders for a category without rules, so exempt needs a 0% rule.
  assert.deepEqual(rateOf('exempt'), ['0']);
  assert.equal(categories.find((category) => category.id === 'exempt').defaultBehavior, 'exempt');
});
