/** Offline acceptance only. This module has no upload or authentication capability. */
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {inspectReleasePackage} from './inspect-release-package.mjs';

export const landingPaths = Object.freeze(['/', '/bodi', '/bodi/']);

// This classifies a reported field, not effective request routing at the edge.
export function inspectReportedRouting(assets) {
  const field = ['raw_run_worker_first', 'run_worker_first'].find(key =>
    Object.hasOwn(assets ?? {}, key));
  if (!field) return { status: 'unknown', field: null };
  return {
    status: JSON.stringify(assets[field]) === JSON.stringify(landingPaths) ? 'reported_match' : 'reported_conflict',
    field,
  };
}

function bindingMap(bindings) {
  if (!Array.isArray(bindings)) return null;
  const byName = new Map();
  for (const binding of bindings) {
    if (typeof binding?.name !== 'string' || !binding.name.trim() || byName.has(binding.name)) return null;
    byName.set(binding.name, binding);
  }
  return byName;
}

function assessEvidence(input) {
  const {baseline,candidate,evidence} = input ?? {};
  const failures = [];
  if (!baseline?.version || !candidate?.version || baseline.version === candidate.version)
    failures.push('A distinct candidate version and explicit baseline are required');
  if (evidence?.source !== 'official-version-get' || evidence?.candidateVersion !== candidate?.version)
    failures.push('Candidate-specific official GET evidence is required');
  if (evidence?.activeBaselineVersion !== baseline?.version)
    failures.push('Active production baseline must be rechecked after any rollback');
  if (evidence?.retainedAssetCollectionVerified !== true)
    failures.push('Full remote asset collection identity preservation is unverified');
  const reportedRouting = inspectReportedRouting(candidate?.assets);
  const verifiedReadback = reportedRouting.status === 'reported_match' && evidence?.routingSemanticsVerified === true;
  if (!verifiedReadback && evidence?.isolatedCandidateBehaviorVerified !== true)
    failures.push(`Asset routing readback is ${reportedRouting.status}; verified field semantics or independent isolated candidate behavior is required`);
  const originalBindings = bindingMap(baseline?.bindings), updatedBindings = bindingMap(candidate?.bindings);
  if (!originalBindings || !updatedBindings || !isDeepStrictEqual(originalBindings, updatedBindings))
    failures.push('Binding descriptors or resource identities changed');
  if (!baseline?.runtime || Array.isArray(baseline.runtime) || typeof baseline.runtime !== 'object' ||
      !Object.keys(baseline.runtime).length || !isDeepStrictEqual(candidate?.runtime, baseline.runtime))
    failures.push('Non-asset runtime settings changed');
  if (!baseline?.migrationTag || candidate?.migrationTag !== baseline?.migrationTag)
    failures.push('Existing Durable Object lifecycle must remain intact');
  if (!Object.hasOwn(baseline?.assets ?? {}, 'raw_headers') || !Object.hasOwn(candidate?.assets ?? {}, 'raw_headers') ||
      !isDeepStrictEqual(candidate.assets.raw_headers, baseline.assets.raw_headers))
    failures.push('Existing asset headers changed');
  if (evidence?.containsLocalDatabase || evidence?.containsMigrations || evidence?.containsSecrets)
    failures.push('Local database, migrations or secrets must not enter the release package');
  if (evidence?.supportedAssetRoutingMethod !== true)
    failures.push('Supported retain-assets routing update method remains unresolved');
  return { evidenceReady: failures.length === 0, reportedRouting, failures };
}

// Retain synchronous metadata diagnostics. Package readiness requires inspecting the actual directory.
export function assessRelease(input){
  const checked=assessEvidence(input);
  return {...checked,readyForDeployment:false,failures:[...checked.failures,'Candidate directory has not been inspected']};
}

export async function inspectCandidate(input,directory,inventory){
  const evidenceCheck=assessEvidence(input);
  const packageCheck=await inspectReleasePackage(directory,inventory,input?.candidate?.version);
  const failures=[...evidenceCheck.failures,...packageCheck.failures];
  return {...evidenceCheck,packageCheck,failures,readyForDeployment:failures.length===0};
}

// node ops/release-gate.mjs EVIDENCE.json CANDIDATE_DIRECTORY REVIEWED_INVENTORY.json
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [evidencePath,directory,inventoryPath]=process.argv.slice(2);
  if(!evidencePath||!directory||!inventoryPath)throw Error('Expected evidence file, candidate directory and reviewed inventory file');
  const json=async (path,label)=>{
    try { return JSON.parse(await readFile(path,'utf8')); }
    catch { throw Error(label+' must be a readable JSON file'); }
  };
  const result=await inspectCandidate(await json(evidencePath,'Evidence'),directory,await json(inventoryPath,'Reviewed inventory'));
  console.log(JSON.stringify(result,null,2));
  if(!result.readyForDeployment)process.exitCode=1;
}
