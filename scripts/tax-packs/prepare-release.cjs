#!/usr/bin/env node

'use strict';

const fs = require('fs');
const path = require('path');
const { createHash, createPrivateKey, sign } = require('crypto');

const REPOSITORY = 'FreeOpenSourcePOS/FloCafe-Plugins';
const TAG_PATTERN = /^tax-pack-([a-z0-9][a-z0-9-]*)-v(\d+\.\d+\.\d+)$/;
const SEMVER_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/;
const MIN_WRAPPED_FLO_VERSION = '3.2.0';

function parseSemver(version) {
  if (typeof version !== 'string') return null;
  const match = SEMVER_PATTERN.exec(version);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareSemver(left, right) {
  const a = parseSemver(left);
  const b = parseSemver(right);
  if (!a || !b) return null;
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function validateWrappedArtifact(artifact, pack, filePath) {
  const packCmp = compareSemver(pack.minFloVersion, MIN_WRAPPED_FLO_VERSION);
  if (packCmp === null || packCmp < 0) {
    throw new Error(
      `${filePath}: wrapped country-tax-pack-plugin requires minFloVersion >= ${MIN_WRAPPED_FLO_VERSION} (got ${pack.minFloVersion ?? 'missing'})`,
    );
  }
  if (artifact.minFloVersion !== undefined) {
    const wrapperCmp = compareSemver(artifact.minFloVersion, MIN_WRAPPED_FLO_VERSION);
    if (wrapperCmp === null || wrapperCmp < 0) {
      throw new Error(
        `${filePath}: wrapped country-tax-pack-plugin requires wrapper minFloVersion >= ${MIN_WRAPPED_FLO_VERSION} (got ${artifact.minFloVersion})`,
      );
    }
    if (artifact.minFloVersion !== pack.minFloVersion) {
      throw new Error(
        `${filePath}: wrapper minFloVersion (${artifact.minFloVersion}) does not match taxPack.minFloVersion (${pack.minFloVersion})`,
      );
    }
  }
  for (const template of artifact.printTemplates) {
    const profiles = template?.templatePayload?.widthProfiles;
    if (!Array.isArray(profiles)) continue;
    const templateId = template?.id || 'unknown';
    for (const profile of profiles) {
      if (!Number.isInteger(profile?.columns) || profile.columns <= 0) {
        throw new Error(
          `${filePath}: template ${templateId} widthProfile has invalid columns (${profile?.columns})`,
        );
      }
      const lineItems = profile.layout?.lineItems;
      if (lineItems && Array.isArray(lineItems.columns) && lineItems.columns.length > 0) {
        const gap = lineItems.gap === undefined ? 0 : lineItems.gap;
        if (!Number.isInteger(gap) || gap < 0) {
          throw new Error(
            `${filePath}: template ${templateId} widthProfile ${profile.columns} has invalid lineItems.gap (${lineItems.gap})`,
          );
        }
        let colWidthSum = 0;
        for (const col of lineItems.columns) {
          if (!Number.isInteger(col?.width) || col.width <= 0) {
            throw new Error(
              `${filePath}: template ${templateId} widthProfile ${profile.columns} column ${col?.key || 'unknown'} has invalid width (${col?.width})`,
            );
          }
          colWidthSum += col.width;
        }
        const widthSum = colWidthSum + gap * Math.max(0, lineItems.columns.length - 1);
        if (widthSum > profile.columns) {
          throw new Error(
            `${filePath}: template ${templateId} widthProfile ${profile.columns} overflows (${widthSum} > ${profile.columns})`,
          );
        }
      }
      const taxSummary = profile.layout?.taxSummary;
      if (taxSummary !== undefined) {
        if (
          !taxSummary
          || typeof taxSummary !== 'object'
          || !Number.isInteger(taxSummary.labelWidth)
          || taxSummary.labelWidth < 0
          || !Number.isInteger(taxSummary.amountWidth)
          || taxSummary.amountWidth < 0
        ) {
          throw new Error(
            `${filePath}: template ${templateId} taxSummary at ${profile.columns} cols has invalid widths`,
          );
        }
        const summarySum = taxSummary.labelWidth + taxSummary.amountWidth + 1;
        if (summarySum > profile.columns) {
          throw new Error(
            `${filePath}: template ${templateId} taxSummary at ${profile.columns} cols overflows (${summarySum} > ${profile.columns})`,
          );
        }
      }
    }
  }
}

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 2) {
    const name = argv[index];
    const value = argv[index + 1];
    if (!name?.startsWith('--') || !value) throw new Error(`Invalid argument: ${name || ''}`);
    args[name.slice(2)] = value;
  }
  return args;
}

function loadSigningKey(value) {
  if (!value) throw new Error('TAX_PACK_SIGNING_KEY is required');
  let key;
  if (value.includes('BEGIN PRIVATE KEY')) {
    key = createPrivateKey(value);
  } else {
    const decoded = Buffer.from(value, 'base64');
    const decodedText = decoded.toString('utf8');
    key = decodedText.includes('BEGIN PRIVATE KEY')
      ? createPrivateKey(decodedText)
      : createPrivateKey({ key: decoded, format: 'der', type: 'pkcs8' });
  }
  if (key.asymmetricKeyType !== 'ed25519') {
    throw new Error('TAX_PACK_SIGNING_KEY must be an Ed25519 private key');
  }
  return key;
}

function normalizeArtifact(artifactJson, filePath) {
  const artifact = JSON.parse(artifactJson);
  if (artifact?.artifactType === 'country-tax-pack-plugin') {
    if (!artifact.taxPack || typeof artifact.taxPack !== 'object') {
      throw new Error(`${filePath} is missing taxPack`);
    }
    if (!Array.isArray(artifact.printTemplates)) {
      throw new Error(`${filePath} is missing printTemplates`);
    }
    return { artifact, pack: artifact.taxPack, artifactJson };
  }
  return { artifact, pack: artifact, artifactJson };
}

function findJsonFiles(directory) {
  const results = [];
  if (!directory) return results;
  if (!fs.existsSync(directory)) return results;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((left, right) => left.name.localeCompare(right.name))) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      results.push(...findJsonFiles(entryPath));
    } else if (entry.name.endsWith('.json')) {
      results.push(entryPath);
    }
  }
  return results;
}

function readPackForTag(tag, packsDirectory, pluginArtifactsDirectory) {
  const match = TAG_PATTERN.exec(tag);
  if (!match) throw new Error('Tag must match tax-pack-<pack-id>-vX.Y.Z');
  const [, packId, version] = match;
  const files = [
    ...findJsonFiles(pluginArtifactsDirectory),
    ...findJsonFiles(packsDirectory),
  ];
  for (const file of files) {
    const artifactJson = fs.readFileSync(file, 'utf8');
    const { artifact, pack } = normalizeArtifact(artifactJson, file);
    if (pack.id !== packId) continue;
    if (artifact.version !== version && pack.version !== version) continue;
    if (artifact.version !== version || pack.version !== version) {
      throw new Error(`Tag version ${version} does not match ${file}'s artifact/tax pack version`);
    }
    if (pack.publisher === 'local') throw new Error('Local packs cannot be published');
    if (artifact?.artifactType === 'country-tax-pack-plugin') {
      validateWrappedArtifact(artifact, pack, file);
    }
    return { artifact, pack, artifactJson };
  }
  throw new Error(`No country pack artifact JSON has id ${packId}`);
}

// FloCafe applies a pack on activation and ignores effectiveFrom, so a pack must
// not be released before its start date. The date counts once it has begun in the
// earliest time zone (UTC+14); the release still waits as a draft after this.
function assertInEffect(pack, generatedAt) {
  const start = Date.parse(pack.effectiveFrom);
  if (!Number.isFinite(start)) throw new Error(`${pack.id}@${pack.version} has an invalid effectiveFrom (${pack.effectiveFrom})`);
  if (Date.parse(generatedAt) + 14 * 60 * 60 * 1000 < start) {
    throw new Error(`${pack.id}@${pack.version} takes effect on ${pack.effectiveFrom} and cannot be released before then`);
  }
}

function loadExistingCatalog(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return { schemaVersion: 1, generatedAt: new Date(0).toISOString(), packs: [] };
  }
  const catalog = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (catalog.schemaVersion !== 1 || !Array.isArray(catalog.packs)) {
    throw new Error('Existing catalog has an unsupported schema');
  }
  return catalog;
}

function prepareRelease({
  tag,
  packsDirectory,
  pluginArtifactsDirectory,
  outputDirectory,
  existingCatalogPath,
  signingKeyValue,
  generatedAt = new Date().toISOString(),
}) {
  const { pack, artifactJson } = readPackForTag(tag, packsDirectory, pluginArtifactsDirectory);
  assertInEffect(pack, generatedAt);
  const signingKey = loadSigningKey(signingKeyValue);
  const digest = createHash('sha256').update(artifactJson, 'utf8').digest('hex');
  const signature = sign(null, Buffer.from(artifactJson, 'utf8'), signingKey).toString('base64');
  const packAssetName = `${pack.id}-v${pack.version}.json`;
  const signatureAssetName = `${packAssetName}.sig`;
  const releaseBaseUrl = `https://github.com/${REPOSITORY}/releases/download/${tag}`;
  const entry = {
    id: pack.id,
    publisher: pack.publisher,
    country: pack.country,
    jurisdiction: pack.jurisdiction,
    version: pack.version,
    publishedAt: pack.publishedAt,
    minFloVersion: pack.minFloVersion,
    downloadUrl: `${releaseBaseUrl}/${packAssetName}`,
    signatureUrl: `${releaseBaseUrl}/${signatureAssetName}`,
    digest,
  };

  const existingCatalog = loadExistingCatalog(existingCatalogPath);
  // Official packs supersede community entries only within the same country.
  // Keep old releases immutable and unrelated community choices in the catalog.
  const previousEntries = existingCatalog.packs.filter((candidate) => (
    candidate.id !== pack.id
    && !(pack.publisher === 'FreeOpenSourcePOS'
      && !pack.id.startsWith('community-')
      && candidate.id.startsWith('community-')
      && candidate.country === pack.country)
  ));
  const catalog = {
    schemaVersion: 1,
    generatedAt,
    packs: [...previousEntries, entry].sort((left, right) => left.id.localeCompare(right.id)),
  };

  fs.mkdirSync(outputDirectory, { recursive: true });
  fs.writeFileSync(path.join(outputDirectory, packAssetName), artifactJson);
  fs.writeFileSync(path.join(outputDirectory, signatureAssetName), `${signature}\n`);
  fs.writeFileSync(path.join(outputDirectory, 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`);
  return { packAssetName, signatureAssetName, catalog, entry };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const repositoryRoot = path.resolve(__dirname, '..', '..');
  const result = prepareRelease({
    tag: args.tag,
    packsDirectory: path.join(repositoryRoot, 'main', 'tax-packs'),
    pluginArtifactsDirectory: path.join(repositoryRoot, 'tax-packs'),
    outputDirectory: path.resolve(args.output),
    existingCatalogPath: args.catalog ? path.resolve(args.catalog) : undefined,
    signingKeyValue: process.env.TAX_PACK_SIGNING_KEY,
  });
  console.log(`Prepared signed tax pack ${result.entry.id}@${result.entry.version}`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

module.exports = {
  MIN_WRAPPED_FLO_VERSION,
  TAG_PATTERN,
  compareSemver,
  loadSigningKey,
  prepareRelease,
  readPackForTag,
  validateWrappedArtifact,
};
