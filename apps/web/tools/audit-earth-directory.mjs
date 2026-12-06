import {siteCartography} from '../src/earth/cartographic-routes.mjs';
import {firstFiveEvidence,firstFiveCheckedOn} from '../src/earth/first-five-evidence.mjs';
import {secondFiveEvidence} from '../src/earth/second-five-evidence.mjs';
import {routeEvidence} from '../src/earth/route-evidence.mjs';
/** Run from the project root: node apps/web/tools/audit-earth-directory.mjs > directory-audit.json */
import {pathToFileURL} from 'node:url';
import {sites, rankedSiteIds} from '../src/earth/site-directory-data.mjs';
import {regions} from '../src/earth/directory-filters.mjs';
import {featuredGuidesEn} from '../src/earth/featured-guides-en.mjs';
import {siteSources, sourceKinds, locationStatus, guideLanguages, siteIntroductions} from '../src/earth/site-evidence.mjs';

const directoryPath = 'apps/web/src/earth/site-directory-data.mjs';
const guidePath = 'apps/web/src/earth/featured-guides-en.mjs';
const evidencePath = 'apps/web/src/earth/site-evidence.mjs';

function sourceIsValid(source) {
  if (!source || ![source.id, source.institution, source.title].every(value => typeof value === 'string' && value.trim()) ||
      !Object.hasOwn(sourceKinds, source.kind)) return false;
  try {
    const url = new URL(source.href);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function auditDirectory(records = sites, sourceIndex = siteSources, guides = featuredGuidesEn) {
  const expected = Array.from({length:81}, (_, i) => 'DG-' + String(i + 1).padStart(2, '0'));
  const counts = new Map();
  for (const row of records) counts.set(row?.id, (counts.get(row?.id) || 0) + 1);
  const rows = records.map((record, index) => {
    const site = record || {};
    const id = site.id ?? null;
    const issues = [];
    const source = directoryPath + '#' + id;
    const note = (field, status, input = source) => issues.push({field,status,input});
    if (!expected.includes(id)) note('id','unrecognized');
    if (counts.get(id) > 1) note('id','duplicate');
    for (const field of ['name','english']) {
      if (typeof site[field] !== 'string' || !site[field].trim()) note(field,'missing');
    }
    if (!regions.has(site.region)) note('region','unrecognized');
    const coordinates = locationStatus(site.position);
    note('position',coordinates);
    for (const [field, limit] of [['latitude',90], ['longitude',180]]) {
      const value = site.position?.[field];
      if (value == null) note('position.' + field,'missing');
      else if (!Number.isFinite(value) || Math.abs(value) > limit) note('position.' + field,'invalid');
    }
    const inputRefs = Object.hasOwn(sourceIndex, id) ? sourceIndex[id] : [];
    const references = Array.isArray(inputRefs) ? inputRefs : [];
    if (!Array.isArray(inputRefs)) note('institutionalSources','invalid',evidencePath + '#' + id);
    if (!references.length) note('institutionalSources','missing',evidencePath + '#' + id);
    const seen = new Set();
    for (const reference of references) {
      if (!sourceIsValid(reference)) note('institutionalSources','invalid',evidencePath + '#' + id);
      else if (seen.has(reference.id)) note('institutionalSources','duplicate',evidencePath + '#' + id);
      else seen.add(reference.id);
    }
    if (coordinates==='source-referenced' && !seen.has(site.position.sourceId)) note('position.sourceId','invalid',evidencePath+'#'+id);
    const fields=firstFiveEvidence[id] || secondFiveEvidence[id];
    if(fields)for(const [field,record] of Object.entries(fields)){
      for(const ref of record.sources||[])if(!seen.has(ref))note('wayfinding.'+field,'invalid',evidencePath+'#'+id);
    }
    for(const measurement of fields?.measurements||[]){
      if(!seen.has(measurement.sourceId))note('wayfinding.measurements','invalid',evidencePath+'#'+id);
    }
    const languages = guideLanguages(id, Object.hasOwn(guides, id) && guides[id]);
    if (languages.length !== 2) note('guideLanguages',languages.length ? 'english-only' : 'missing',guidePath + '#' + id);
    const intro = siteIntroductions[id];
    if (intro && !seen.has(intro.sourceId)) note('introduction.sourceId','invalid',evidencePath + '#' + id);
    return {introductionSourceId:intro?.sourceId ?? null,index:index+1,id,source,names:{zh:site.name ?? null,en:site.english ?? null},region:site.region ?? null,
      position:site.position ?? null,locationStatus:coordinates,guideLanguages:languages,
      cartography:siteCartography(id),institutionalSources:references,issues};
  });
  const ranked = [...rankedSiteIds].map((id, index) => {
    const guide = guides[id];
    const refs = Array.isArray(sourceIndex[id]) ? sourceIndex[id].filter(sourceIsValid) : [];
    return {id,checklist:'EARTH-' + (index < 5 ? '25.' : '26.') + '0' + (index % 5 + 2),
      directoryRecord:counts.get(id) === 1 ? directoryPath + '#' + id : null,
      guideRecord:guide ? guidePath + '#' + id : null,
      sourceIds:refs.map(source => source.id),
      mapReferenceIds:refs.filter(source => source.kind === 'map-reference').map(source => source.id),
      ...(firstFiveEvidence[id]?{wayfindingEvidence:firstFiveEvidence[id],referenceCheckedOn:firstFiveCheckedOn}:secondFiveEvidence[id]?{wayfindingEvidence:secondFiveEvidence[id]}:{}),
      digitalMapAssetSource:null,terrainDataset:null,measuredBuildingSource:null,
      routeNotes:Object.entries(guide?.areas || {}).map(([area, details]) => ({area,note:details.note,stops:details.stops})),
      boundaries:{route:'interpreted-guide-only',building:'no-measured-geometry-attached',
        reuse:'reference-links-only',realWorldAccess:(secondFiveEvidence[id] || firstFiveEvidence[id] && id!=='DG-01')?'published-visitor-guidance':'unverified'}};
  });
  const missingIds = expected.filter(id => !counts.has(id));
  const unknownSourceIds = Object.keys(sourceIndex).filter(id => !counts.has(id));
  const invalid = rows.some(row => row.issues.some(issue =>
    ['invalid','duplicate','unrecognized'].includes(issue.status) ||
    (['name','english'].includes(issue.field) && issue.status === 'missing')));
  return {schemaVersion:1, recordCount:rows.length,expectedIdCount:expected.length,
    structuralErrors:invalid || missingIds.length > 0 || unknownSourceIds.length > 0,
    missingIds,unknownSourceIds,rows,ranked,walkCalibration:[...rankedSiteIds,'DG-28'].map(id=>({id,...routeEvidence(id)}))};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const audit = auditDirectory();
  process.stdout.write(JSON.stringify(audit,null,2) + '\n');
  if (audit.structuralErrors) process.exitCode = 1;
}
