/** Owned workflow rules. No corpus, account, network or filesystem discovery. */
export class OperationsFault extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
export const fail = (status, code) => { throw new OperationsFault(status, code); };
export const safeId = value => typeof value === 'string' && /^[A-Za-z0-9._:-]{1,100}$/.test(value);
const plain = (value, max) => typeof value === 'string' && value.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);
export function fields(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !allowed.includes(key))) fail(400, 'INVALID_FIELDS');
}
export function evidenceReference(value) {
  fields(value, ['versionId', 'locator']);
  if (!safeId(value.versionId) || !plain(value.locator, 160) || !value.locator.trim()) fail(400, 'INVALID_EVIDENCE_REFERENCE');
  return {versionId:value.versionId, locator:value.locator};
}
export function verifiedEvidence(value, reference) {
  if (!value || value.current !== true || value.published !== true || value.actions?.read !== true || !safeId(value.workId) || value.versionId !== reference.versionId || value.locator !== reference.locator || !/^[a-f0-9]{64}$/.test(value.contentSha256 || '')) fail(409, 'EVIDENCE_NOT_CURRENT_OR_PERMITTED');
  // Historical metadata is not a source-body access grant. Never retain resolver extras.
  return {workId:value.workId, versionId:value.versionId, locator:value.locator, contentSha256:value.contentSha256};
}
export function validateSubmission(body) {
  fields(body, ['requestId','title','description','category','evidence']);
  if (!safeId(body.requestId) || !plain(body.title,160) || !body.title.trim() || !plain(body.description,4000) || !body.description.trim() || !['misquotation','typo','rights','media'].includes(body.category)) fail(400,'INVALID_SUBMISSION');
  return {requestId:body.requestId,title:body.title.trim(),description:body.description.trim(),category:body.category,evidence:evidenceReference(body.evidence)};
}
export function validateReview(body, task) {
  fields(body,['requestId','expectedRevision','status','reason','replacement']);
  if (!safeId(body.requestId) || !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 1 || !plain(body.reason,2000) || !body.reason.trim() || !['triaged','resolved','rejected'].includes(body.status)) fail(400,'INVALID_REVIEW');
  if (task && task.revision !== body.expectedRevision) fail(409,'STALE_REVISION');
  const transitions = {open:['triaged','rejected'],triaged:['resolved','rejected']};
  if (task && !transitions[task.status]?.includes(body.status)) fail(409,'INVALID_TRANSITION');
  if (task && body.status === 'resolved' && task.category === 'rights') fail(409,'RIGHTS_AUTHORITY_INTEGRATION_REQUIRED');
  if (task && body.status === 'resolved' && task.category === 'media') fail(409,'MEDIA_ACCEPTANCE_INTEGRATION_REQUIRED');
  if (body.status === 'resolved' && !body.replacement) fail(400,'REPLACEMENT_REQUIRED');
  if (body.status !== 'resolved' && body.replacement !== undefined) fail(400,'UNEXPECTED_REPLACEMENT');
  return {requestId:body.requestId,expectedRevision:body.expectedRevision,status:body.status,reason:body.reason.trim(),...(body.replacement?{replacement:evidenceReference(body.replacement)}:{})};
}
export function checkReplacement(task, replacement) {
  if (replacement.workId !== task.evidence.workId || replacement.versionId === task.evidence.versionId || replacement.contentSha256 === task.evidence.contentSha256) fail(409,'CORRECTED_SAME_WORK_VERSION_REQUIRED');
}
export function taskDto(task, events = []) {
  return {private:true,evidenceCurrent:false,sourceAccessGranted:false,task:{id:task.id,title:task.title,description:task.description,category:task.category,status:task.status,revision:task.revision,evidence:task.evidence,replacement:task.replacement || null,createdAt:task.createdAt,updatedAt:task.updatedAt},events:events.map(({fromStatus,toStatus,reason,at})=>({fromStatus,toStatus,reason,at}))};
}
