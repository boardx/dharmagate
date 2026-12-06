import {createRightsGuard} from '../rights-policy.mjs';
import {sites} from './site-directory-data.mjs';
import {locationStatus, siteSources} from './site-evidence.mjs';

import {regionalReviews} from './regional-position-review.mjs';
import {firstFiveEvidence} from './first-five-evidence.mjs';
import {secondFiveEvidence} from './second-five-evidence.mjs';

export const globeContractPath = '/monastery/earth/globe-contract.json';
export const globeAssetKinds = Object.freeze(['imagery', 'terrain', '3d-tiles', 'gltf']);

function reference(siteId, sourceId, sources) {
  const record = sources[siteId]?.find(item => item.id === sourceId);
  return record && {id: record.id, title: record.title, institution: record.institution, href: record.href,
    ...(record.checkedOn ? {checkedOn: record.checkedOn} : {})};
}

function coordinateListing(site, sources) {
  if (site.position.listing) return site.position.listing;
  const review = regionalReviews[site.id];
  const field = firstFiveEvidence[site.id] || secondFiveEvidence[site.id];
  const point = review?.position || field?.position;
  if (!point || ['sourceId','latitude','longitude'].some(key => point[key] !== site.position[key])) return null;
  if (review) {
    const part = review.components.find(item => item.component === review.chosen);
    return {component: part.component, latitudeText: part.ns, longitudeText: part.ew,
      description: {zh: part.zh, en: part.en}};
  }
  if (!field.map.sources.every(id => reference(site.id, id, sources))) return null;
  return {description: {zh: field.map.zh, en: field.map.en}, sourceIds: field.map.sources};
}

export function globeSiteRecord(site, sources = siteSources) {
  const input = site.position;
  const status = locationStatus(input);
  const source = input && reference(site.id, input.sourceId, sources);
  const located = status === 'source-referenced' && Boolean(source);
  // Horizontal reference points do not establish either survey accuracy or a vertical datum.
  const elevation = input?.elevation;
  const elevationSource = elevation && reference(site.id, elevation.sourceId, sources);
  const knownHeight = Number.isFinite(elevation?.metres) && Boolean(elevationSource);
  return {
    siteId: site.id,
    archive: '/monastery/earth/sites/' + site.id,
    horizontal: {
      status: located ? status : status === 'source-referenced' ? 'unresolved-source' : status,
      longitude: located ? input.longitude : null, latitude: located ? input.latitude : null,
      sourceDatum: located ? input.sourceDatum || 'unknown' : 'unknown', source: source || null,
      listing: located ? coordinateListing(site, sources) : null,
      surveyAccuracyMetres: null,
    },
    elevation: {metres: knownHeight ? elevation.metres : null,
      verticalDatum: knownHeight ? elevation.verticalDatum || 'unknown' : 'unknown',
      source: knownHeight ? elevationSource : null},
  };
}

export function globeDataContract() {
  return {
    schemaVersion: 1,
    coordinates: {renderEllipsoid: 'WGS84', horizontalUnit: 'degree', order: ['longitude', 'latitude'],
      verticalUnit: 'metre', missingValue: null},
    sources: {assetKinds: globeAssetKinds, requiredPurpose: 'public_display', assets: []},
    sites: sites.map(site => globeSiteRecord(site)),
  };
}

// Each registry belongs to its provider. The registry and rights reader are server dependencies.
export function createGlobeAssetReader({assets, ledger, clock}) {
  const rights = createRightsGuard({ledger, clock});
  const registry = new Map();
  for (const asset of assets) {
    if (!globeAssetKinds.includes(asset.kind) || !sites.some(site => site.id === asset.siteId) ||
        !asset.assetId || !asset.sourceId || registry.has(asset.assetId) ||
        !Array.isArray(asset.dependencyIds) || asset.dependencyIds.some(id => typeof id !== 'string' || !id) ||
        typeof asset.load !== 'function') throw new TypeError('Invalid globe asset registration');
    registry.set(asset.assetId, asset);
  }
  return async function read({siteId, kind, assetId}) {
    const asset = registry.get(assetId);
    if (!asset || siteId !== asset.siteId || kind !== asset.kind) throw Error('CONTENT_NOT_AVAILABLE');
    return rights.read({assetIds: [assetId, ...asset.dependencyIds], purpose: 'public_display'}, asset.load);
  };
}
