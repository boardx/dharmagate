// The wire format deliberately excludes local notes, settings and unfinished sessions.
const fields = ['id','rawGroups','groupSize','ruleVersion','startedAt','endedAt','timerEnabled','elapsedSeconds','minutes','outcome'];
export const recordPayload = row => Object.fromEntries(fields.map(key => [key, row[key]]));
export async function recordDigest(row) {
  const bytes = new TextEncoder().encode(JSON.stringify(recordPayload(row)));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2,'0')).join('');
}
export async function resolveRecord({row, account, group, api, assertScope, submit}) {
  const path = '/groups/'+encodeURIComponent(group)+'/records';
  const digest = await recordDigest(row);
  assertScope();
  const receipt = await api(path+'/'+encodeURIComponent(row.id)+'/receipt','GET',undefined,account);
  assertScope();
  function matches(value) {
    return value?.account===account && value?.group===group && value?.id===row.id;
  }
  if (!matches(receipt)) throw Error('回执身份与所选记录不符，请重新核对。');
  if (receipt.digest!==null && receipt.digest!==digest) return 'conflict';
  if (receipt.status==='allocated' && receipt.digest===digest) return 'allocated';
  if (receipt.status!=='absent') throw Error('无法确认当前小组回执。');
  if (!submit) return 'absent';
  try {
    const result = await api(path,'POST',recordPayload(row),account);
    assertScope();
    if (!matches(result)||result.digest!==digest||result.status!=='allocated') throw Error();
    return result.allocated?'created':'allocated';
  } catch {
    throw Error('提交回执未确认，已停止。请先点“只读核对回执”。');
  }
}
