/** An unsuccessful current-source proof cannot keep presenting an old result as readable. */
export function invalidateEvidenceResult({code,links=[],controls=[],snippet,feedback}={}){
 if(!['CITATION_CHANGED','EVIDENCE_CHANGED','INDEX_SOURCE_CHANGED','ACCESS_DENIED','RESOURCE_ACCESS_DENIED','ACCESS_CHANGED','SOURCE_UNAVAILABLE','SEARCH_SOURCE_UNAVAILABLE'].includes(code))return false;
 for(const link of links){link.removeAttribute('href');link.setAttribute('aria-disabled','true');link.setAttribute('title','当前引用未通过核对，请重新检索。')}
 for(const control of controls)control.disabled=true;
 if(snippet)snippet.textContent='当前引用未通过核对，旧片段已收起。';
 if(feedback)feedback.textContent='版本、来源或访问状态已变化，旧阅读入口已停用。请重新检索后再阅读；未自动改用其他版本。';
 return true;
}
