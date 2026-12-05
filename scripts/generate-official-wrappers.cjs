#!/usr/bin/env node

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const defaultRoot = path.resolve(__dirname, '..');
const publishedAt = '2026-09-06';
const expansionPublishedAt = '2026-09-23';
const MIN_WRAPPED_FLO_VERSION = '3.2.0';
const UNPUBLISHED_COUNTRIES = new Set(['NZ', 'DK', 'NL', 'CH', 'HK']);

const countries = {
  AU: {
    name: 'Australia', currency: 'AUD', rate: '10', label: 'GST', registration: 'ABN',
    pattern: '^\\d{11}$', publishedAt: expansionPublishedAt, minFloVersion: '3.2.0', exactProfileWidths: true,
  },
  CM: { name: 'Cameroon', currency: 'XAF', rate: '19.25', label: 'VAT', registration: 'Taxpayer Identification Number' },
  DE: {
    name: 'Germany', currency: 'EUR', rate: '7', label: 'VAT', registration: 'VAT identification number',
    pattern: '^DE\\d{9}$', publishedAt: expansionPublishedAt, effectiveFrom: '2026-01-01', minFloVersion: '3.2.0', exactProfileWidths: true,
  },
  UG: { name: 'Uganda', currency: 'UGX', rate: '18', label: 'VAT', registration: 'TIN', pattern: '^\\d{10}$' },
  KE: {
    name: 'Kenya',
    currency: 'KES',
    rate: '16',
    label: 'VAT',
    registration: 'KRA PIN',
    pattern: '^[AP]\\d{9}[A-Z]$',
    tourismLevyRate: '2',
    publishedAt: '2026-09-09',
    templateRegistration: 'KRA PIN',
    exactProfileWidths: true,
  },
  MA: { name: 'Morocco', currency: 'MAD', rate: '10', label: 'TVA', registration: 'Identifiant fiscal', pattern: '^\\d{15}$', alcoholRate: '20' },
  GB: { name: 'United Kingdom', currency: 'GBP', rate: '20', label: 'VAT', registration: 'VAT registration number', pattern: '^GB\\d{9}(\\d{3})?$', coldRate: '0', alcoholRate: '20' },
  EG: { name: 'Egypt', currency: 'EGP', rate: '14', label: 'VAT', registration: 'Tax registration number', pattern: '^\\d{9}$' },
  DZ: { name: 'Algeria', currency: 'DZD', rate: '19', label: 'TVA', registration: 'NIF', pattern: '^\\d{15}$', reducedRate: '9' },
  IT: {
    name: 'Italy', currency: 'EUR', rate: '10', label: 'IVA', registration: 'Partita IVA',
    pattern: '^(IT)?\\d{11}$', publishedAt: expansionPublishedAt, minFloVersion: '3.2.0', exactProfileWidths: true,
  },
  VN: {
    name: 'Vietnam', currency: 'VND', rate: '8', label: 'VAT', registration: 'Tax identification number',
    pattern: '^\\d{10}(-\\d{3})?$', publishedAt: expansionPublishedAt, effectiveFrom: '2025-07-01',
    effectiveTo: '2026-12-31', minFloVersion: '3.2.0', exactProfileWidths: true,
  },
  NZ: {
    name: 'New Zealand', currency: 'NZD', rate: '15', label: 'GST', registration: 'GST number',
    pattern: '^\\d{9}$', publishedAt: expansionPublishedAt, minFloVersion: '3.2.0', exactProfileWidths: true,
  },
  SG: {
    name: 'Singapore', currency: 'SGD', rate: '9', label: 'GST', registration: 'GST registration number',
    publishedAt: expansionPublishedAt, minFloVersion: '3.2.0', exactProfileWidths: true,
  },
  DK: {
    name: 'Denmark', currency: 'DKK', rate: '25', label: 'VAT', registration: 'VAT number',
    pattern: '^DK\\d{8}$', publishedAt: expansionPublishedAt, minFloVersion: '3.2.0', exactProfileWidths: true,
  },
  NL: {
    name: 'Netherlands', currency: 'EUR', rate: '9', label: 'VAT', registration: 'VAT identification number',
    publishedAt: expansionPublishedAt, minFloVersion: '3.2.0', exactProfileWidths: true,
  },
  CH: {
    name: 'Switzerland', currency: 'CHF', rate: '8.1', label: 'VAT', registration: 'VAT number',
    publishedAt: expansionPublishedAt, minFloVersion: '3.2.0', exactProfileWidths: true,
  },
  HK: {
    name: 'Hong Kong', currency: 'HKD', rate: '0', label: 'Tax', registration: 'Business registration number',
    publishedAt: expansionPublishedAt, minFloVersion: '3.2.0', exactProfileWidths: true,
  },
};

function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function compareSemver(left, right) {
  const a = String(left || '0.0.0').split('.').map(Number);
  const b = String(right || '0.0.0').split('.').map(Number);
  return (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]);
}

function ensureMinWrappedVersion(version) {
  if (!version || compareSemver(version, MIN_WRAPPED_FLO_VERSION) < 0) {
    return MIN_WRAPPED_FLO_VERSION;
  }
  return version;
}

function writeSourceIfAllowed(file, value, overwrite) {
  if (!overwrite && fs.existsSync(file)) {
    const existing = readJson(file);
    if (existing.version && compareSemver(existing.version, value.version) > 0) return;
  }
  writeJson(file, value);
}

function writeWrapperIfAllowed(file, value, overwrite) {
  if (!overwrite && fs.existsSync(file)) return;
  writeJson(file, value);
}

function allCategoryIds(pack) { return pack.categories.map((category) => category.id); }
function rule(id, label, rate, categoryIds) {
  return { id, label, type: 'percent', categoryIds: [...categoryIds], rate };
}

function basePack(code, meta) {
  const artifactDate = meta.publishedAt || publishedAt;
  const effectiveDate = meta.effectiveFrom || artifactDate;
  const standardIds = ['standard', 'packaging', 'delivery', 'service_charge', 'addon', 'unclassified'];
  const pack = {
    schemaVersion: 1,
    id: `official-${code.toLowerCase()}`,
    publisher: 'FreeOpenSourcePOS',
    sourceType: 'official',
    version: '1.0.0',
    country: code,
    jurisdiction: '*',
    currency: meta.currency,
    effectiveFrom: effectiveDate,
    publishedAt: artifactDate,
    minFloVersion: meta.minFloVersion || MIN_WRAPPED_FLO_VERSION,
    taxPoint: 'finalized_at',
    inclusivePricingDefault: true,
    registrationNumberLabel: meta.registration,
    categories: standardIds.map((id) => ({ id, label: id === 'standard' ? 'Standard food and restaurant supply' : id[0].toUpperCase() + id.slice(1).replace('_', ' '), ruleIds: ['standard'] })),
    defaultCategories: { product: 'standard', packaging: 'packaging', delivery: 'delivery', service_charge: 'service_charge', addon: 'addon' },
    unclassifiedCategoryId: 'unclassified',
    rules: [rule('standard', `${meta.label} (standard food and restaurant supply)`, meta.rate, standardIds)],
    taxRounding: { scope: 'document', method: 'half_up', decimalPlaces: 2, remainderAllocation: 'largest_remainder' },
    payableRounding: { increment: '0.01', method: 'half_up' },
  };
  if (meta.effectiveTo) pack.effectiveTo = meta.effectiveTo;
  if (meta.pattern) pack.registrationNumberFormat = { pattern: meta.pattern, description: `${meta.registration} format` };
  return pack;
}

function addCategory(pack, id, label, ruleIds) {
  pack.categories.push({ id, label, ruleIds });
}

function customizePack(pack) {
  switch (pack.country) {
    case 'AU':
      pack.rules[0].label = 'GST (dine-in, hot takeaway, and other taxable food/beverages)';
      addCategory(pack, 'gst_free_food', 'Qualifying GST-free food sold for off-premises consumption', ['gst-free']);
      pack.rules.push(rule('gst-free', 'GST-free qualifying food', '0', ['gst_free_food']));
      break;
    case 'DE':
      pack.rules[0].label = 'VAT (restaurant and catering food, excluding beverages)';
      addCategory(pack, 'beverages', 'Beverages (including alcoholic beverages)', ['beverages-standard']);
      pack.rules.push(rule('beverages-standard', 'VAT (beverages)', '19', ['beverages']));
      break;
    case 'IT':
      pack.rules[0].label = 'IVA (restaurant supply of food and beverages)';
      break;
    case 'VN':
      pack.rules[0].label = 'VAT (temporarily reduced eligible food and restaurant supply through 2026-12-31)';
      addCategory(pack, 'excise_goods', 'Alcohol and other excise-taxed goods excluded from VAT reduction', ['vat-standard']);
      pack.rules.push(rule('vat-standard', 'VAT (goods excluded from temporary reduction)', '10', ['excise_goods']));
      pack.taxRounding.decimalPlaces = 0;
      pack.payableRounding.increment = '1';
      break;
    case 'SG':
      pack.rules[0].label = 'GST (food, beverages, and service charge)';
      break;
    case 'NL':
      pack.rules[0].label = 'VAT (food and non-alcoholic beverages, including restaurant and takeaway)';
      addCategory(pack, 'alcohol', 'Alcoholic beverages', ['alcohol-standard']);
      pack.rules.push(rule('alcohol-standard', 'VAT (alcoholic beverages)', '21', ['alcohol']));
      break;
    case 'CH':
      pack.rules[0].label = 'VAT (restaurant services and alcoholic beverages)';
      addCategory(pack, 'takeaway_food', 'Qualifying takeaway food and non-alcoholic beverages', ['takeaway-reduced']);
      pack.rules.push(rule('takeaway-reduced', 'VAT (qualifying takeaway food and non-alcoholic beverages)', '2.6', ['takeaway_food']));
      break;
    case 'HK':
      pack.rules[0].label = 'No VAT or sales tax';
      break;
    default:
      break;
  }
  return pack;
}

function addSpecialCategories(pack, meta) {
  const standard = pack.categories.find((c) => c.id === 'standard');
  const all = allCategoryIds(pack);
  if (meta.tourismLevyRate) {
    pack.rules[0].id = 'vat';
    pack.rules[0].label = `${meta.label} (standard food and restaurant supply)`;
    pack.categories.forEach((category) => { category.ruleIds = ['vat', 'tourism-levy']; });
    pack.rules.push(rule(
      'tourism-levy',
      'Tourism Levy (regulated restaurants and tourism activities)',
      meta.tourismLevyRate,
      all,
    ));
    standard.label = `Standard food and restaurant supply (${meta.label} ${meta.rate}% + Tourism Levy ${meta.tourismLevyRate}%)`;
  }
  if (meta.alcoholRate) {
    pack.categories.push({ id: 'alcohol', label: 'Alcoholic beverages', ruleIds: ['alcohol'] });
    pack.rules.push(rule('alcohol', `${meta.label} (alcoholic beverages)`, meta.alcoholRate, ['alcohol']));
    standard.ruleIds = ['standard'];
  }
  if (meta.coldRate) {
    pack.categories.push({ id: 'cold_takeaway', label: 'Cold takeaway food', ruleIds: ['cold-takeaway'] });
    pack.rules.push(rule('cold-takeaway', `${meta.label} (cold takeaway food)`, meta.coldRate, ['cold_takeaway']));
  }
  if (meta.reducedRate) {
    pack.categories.push({ id: 'reduced', label: 'Reduced-rate food items', ruleIds: ['reduced'] });
    pack.rules.push(rule('reduced', `${meta.label} (reduced rate)`, meta.reducedRate, ['reduced']));
  }
  return pack;
}

function template(code, name, simple = false, registrationLabel = 'TAX ID', exactProfileWidths = true) {
  const profiles = [32, 36, 40, 42, 44, 48].map((columns) => {
    const narrow = columns <= 36;
    // Default to exact profiles whose column widths plus gaps fit within the
    // printer width so thermal receipts never truncate line-item totals.
    const item = narrow
      ? columns - 14
      : columns - (exactProfileWidths ? (simple ? 16 : 24) : (simple ? 13 : 20));
    const lineColumns = [
      { key: 'item', label: 'ITEM', width: item, align: 'left', wrap: true, maxLines: 2 },
      { key: 'quantity', label: 'QTY', width: narrow ? 3 : 4, align: 'right' },
      ...(!simple && columns >= 40 ? [{ key: 'rate', label: 'RATE', width: 7, align: 'right' }] : []),
      { key: 'amount', label: narrow ? 'AMT' : 'TOTAL', width: narrow ? 9 : 10, align: 'right' },
    ];
    return { columns, layout: { lineItems: { gap: 1, columns: lineColumns, detailLines: ['addons', 'specialInstructions'] }, taxSummary: { labelWidth: columns - 10, amountWidth: 9 } } };
  });
  return {
    id: `${code.toLowerCase()}.vat.tax-invoice${simple ? '-simple' : ''}.v1`,
    displayName: `${name} Tax Invoice${simple ? ' Simple' : ''}`,
    country: code,
    jurisdiction: '*',
    paperColumns: [32, 36, 40, 42, 44, 48],
    renderer: { id: 'flocafe-thermal-receipt-template', version: 1 },
    templatePayload: {
      format: 'escpos-line-template-v1',
      widthProfiles: profiles,
      header: { businessNameTransform: 'uppercase', taxTitleWhenTaxPresent: 'TAX INVOICE', titleWhenTaxAbsent: 'INVOICE' },
      fields: { taxRegistrationNumberLabel: registrationLabel },
      lineItems: { includeAddons: true, includeSpecialInstructions: true },
      totals: { showSubtotal: true, showDiscount: true, showTaxRegistrationNumber: 'when_tax_present_or_enabled' },
      footer: { useConfiguredFooterNote: true, includePoweredByFloPOS: true },
    },
  };
}

function makeWrapper(pack, name, meta = {}) {
  const minFloVersion = ensureMinWrappedVersion(meta.minFloVersion || pack.minFloVersion);
  const normalizedPack = pack.minFloVersion === minFloVersion ? pack : { ...pack, minFloVersion };
  return {
    schemaVersion: 1,
    artifactType: 'country-tax-pack-plugin',
    id: `tax-pack-${normalizedPack.id}`,
    displayName: `${name} Official Tax Pack`,
    publisher: 'FreeOpenSourcePOS',
    version: normalizedPack.version,
    country: normalizedPack.country,
    jurisdiction: normalizedPack.jurisdiction,
    publishedAt: normalizedPack.publishedAt,
    minFloVersion,
    taxPack: normalizedPack,
    printTemplates: [
      template(normalizedPack.country, name, false, meta.templateRegistration, meta.exactProfileWidths),
      template(normalizedPack.country, name, true, meta.templateRegistration, meta.exactProfileWidths),
    ],
  };
}

function parseArgs(argv) {
  const flags = { includeUnpublished: false, overwrite: false };
  for (const arg of argv) {
    if (arg === '--include-unpublished') flags.includeUnpublished = true;
    else if (arg === '--overwrite') flags.overwrite = true;
    else throw new Error(`Unknown flag: ${arg}`);
  }
  return flags;
}

function run({ root = defaultRoot, includeUnpublished = false, overwrite = false } = {}) {
  const sourceDir = path.join(root, 'main', 'tax-packs');
  const wrapperDir = path.join(root, 'tax-packs');

  for (const [code, meta] of Object.entries(countries)) {
    if (UNPUBLISHED_COUNTRIES.has(code) && !includeUnpublished) continue;
    const pack = customizePack(addSpecialCategories(basePack(code, meta), meta));
    writeSourceIfAllowed(path.join(sourceDir, `${code.toLowerCase()}.json`), pack, overwrite);
    writeWrapperIfAllowed(path.join(wrapperDir, pack.id, `v${pack.version}`, 'plugin.json'), makeWrapper(pack, meta.name, meta), overwrite);
  }

  if (fs.existsSync(sourceDir)) {
    for (const source of fs.readdirSync(sourceDir).filter((file) => file.startsWith('community-') && file.endsWith('.json'))) {
      const pack = readJson(path.join(sourceDir, source));
      const code = pack.country;
      const name = ({ AR: 'Argentina', FR: 'France', GH: 'Ghana', ID: 'Indonesia', JP: 'Japan', MX: 'Mexico', NP: 'Nepal', PK: 'Pakistan', PH: 'Philippines', SA: 'Saudi Arabia', ZA: 'South Africa', US: 'United States', UZ: 'Uzbekistan' })[code];
      if (!name) continue;
      pack.id = `official-${code.toLowerCase()}`;
      pack.publisher = 'FreeOpenSourcePOS';
      pack.sourceType = 'official';
      pack.version = '1.0.0';
      pack.publishedAt = publishedAt;
      pack.effectiveFrom = publishedAt;
      pack.minFloVersion = ensureMinWrappedVersion(pack.minFloVersion);
      if (code === 'GH') {
        pack.categories.forEach((c) => { c.label = c.id === 'standard' ? 'Standard food and restaurant supply (VAT 15% + NHIL 2.5% + GETFund 2.5%)' : c.label; });
      }
      if (code === 'US') {
        pack.categories.forEach((c) => { c.label = c.id === 'standard' ? 'Merchant-configured state/local sales tax' : c.label; });
        pack.rules[0].id = 'sales-tax-local';
        pack.rules[0].label = 'Sales Tax (merchant-configured state/local rate)';
        pack.rules[0].rate = '0';
        pack.categories.forEach((c) => { c.ruleIds = ['sales-tax-local']; });
      }
      writeSourceIfAllowed(path.join(sourceDir, `${code.toLowerCase()}.json`), pack, overwrite);
      writeWrapperIfAllowed(path.join(wrapperDir, pack.id, `v${pack.version}`, 'plugin.json'), makeWrapper(pack, name), overwrite);
    }

    // Wrap Thailand's existing official source pack as well so every official
    // country source has the same receipt-template surface.
    for (const source of ['th.json', 'in.json']) {
      const sourcePath = path.join(sourceDir, source);
      if (!fs.existsSync(sourcePath)) continue;
      const pack = readJson(sourcePath);
      if (pack.country === 'IN') continue; // India wrapper is maintained directly.
      const name = pack.country === 'TH' ? 'Thailand' : 'India';
      pack.minFloVersion = ensureMinWrappedVersion(pack.minFloVersion);
      writeWrapperIfAllowed(path.join(wrapperDir, pack.id, `v${pack.version}`, 'plugin.json'), makeWrapper(pack, name), overwrite);
    }
  }

  // Preserve historical immutable ZA cleanup release without overwriting if already present.
  const zaBaseFile = path.join(wrapperDir, 'official-za', 'v1.0.0', 'plugin.json');
  const cleanupFile = path.join(wrapperDir, 'official-za', 'v1.0.1', 'plugin.json');
  if (fs.existsSync(zaBaseFile) && (overwrite || !fs.existsSync(cleanupFile))) {
    const cleanup = readJson(zaBaseFile);
    cleanup.version = '1.0.1';
    cleanup.taxPack.version = '1.0.1';
    cleanup.taxPack.publishedAt = publishedAt;
    cleanup.publishedAt = publishedAt;
    writeWrapperIfAllowed(cleanupFile, cleanup, overwrite);
  }
}

if (require.main === module) {
  try {
    const flags = parseArgs(process.argv.slice(2));
    run(flags);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

module.exports = {
  MIN_WRAPPED_FLO_VERSION,
  UNPUBLISHED_COUNTRIES,
  countries,
  basePack,
  template,
  makeWrapper,
  parseArgs,
  run,
};
