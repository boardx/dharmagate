import {evaluateRights} from '../rights-policy.mjs';
import {fail, verifiedEvidence} from './model.mjs';

const purposes = {metadata:['metadata_index'],link:['metadata_index'],fulltext:['metadata_index','preserve_original']};

export function rightsPin(row, assetId, mode, proof, now) {
  if (row?.assetId!==assetId || row.evidence?.snapshotSha256!==proof.contentSha256 ||
      !purposes[mode].every(purpose=>evaluateRights(row,purpose,now).allowed)) return null;
  return {assetId,rightsVersion:row.rightsVersion,snapshotSha256:row.evidence.snapshotSha256,mode,...(row.dependencyStamp?{dependencyStamp:row.dependencyStamp}:{})};
}

export async function reviewState(task, ledger, now) {
  if (task.category!=='institution' || task.status!=='resolved') return null;
  if (task.institution.reviewOn<=new Date(now).toISOString().slice(0,10)) return 'due';
  if (!ledger?.getCurrent) return 'unavailable';
  try {
    const {assetId,mode,approval} = task.institution;
    const pin=rightsPin(await ledger.getCurrent(assetId),assetId,mode,task.evidence,now);
    return pin && pin.rightsVersion===approval?.rightsVersion && pin.dependencyStamp===approval?.dependencyStamp ? 'current' : 'rights_changed';
  } catch { return 'unavailable'; }
}

export async function confirmInstitution(task, decision, {readEvidence,ledger,context,now}) {
  if (!ledger?.getCurrent) fail(503,'RIGHTS_SERVICE_UNAVAILABLE');
  if (decision.reviewOn<=new Date(now).toISOString().slice(0,10)) fail(400,'FUTURE_REVIEW_REQUIRED');
  const proof=verifiedEvidence(await readEvidence(decision.proof,context),decision.proof);
  const {assetId,mode}=task.institution;
  const pin=rightsPin(await ledger.getCurrent(assetId),assetId,mode,proof,now);
  if (!pin) fail(409,'INSTITUTION_RIGHTS_NOT_CONFIRMED');
  return {proof,pin,details:{...task.institution,approval:pin,reviewOn:decision.reviewOn,agreement:decision.agreement}};
}
