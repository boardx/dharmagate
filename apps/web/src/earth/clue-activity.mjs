// An approved editorial question is optional. It cannot authorize its source, or change its pinned address.
const escape=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const bounded=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const layers={
  source:['来源原文','Source text'],translation:['译文','Translation'],machine:['机器译文','Machine translation'],
  commentary:['注释或讲解','Commentary'],research:['研究资料','Research material']
};
export function renderClueActivity({payload:p,stop,key,lang,fragment,path}){
  if(!p||p.publication!=='approved'||p.stop!==stop||p.key!==key||p.language!==lang||
    !bounded(p.revision,120)||!bounded(p.attribution,160)||!Object.hasOwn(layers,p.sourceLayer)||
    !bounded(p.question,250)||!Array.isArray(p.choices)||p.choices.length<2||p.choices.length>4||
    p.choices.some(c=>!bounded(c?.label,160)||!bounded(c.explanation,600))||
    new Set(p.choices.map(c=>c.label.trim())).size!==p.choices.length)return '';
  const en=lang==='en',tr=(zh,english)=>en?english:zh;
  const sourceLink='<a href="#source-'+fragment+'">'+tr('跳过选项，独自查看出处','Skip choices and view the source independently')+'</a>';
  const share=p.publicLink===true?'<p><a href="'+path+'?lang='+lang+'#'+fragment+'">'+tr('可复制给同伴的公开线索链接','Public clue link to copy for a partner')+'</a></p>':'';
  return '<section aria-label="'+tr('可选的线索练习','Optional clue activity')+'"><p>'+tr('出处层级','Source layer')+' · '+layers[p.sourceLayer][en?1:0]+'</p>'+
    '<p>'+tr('题目和选项说明','Question and explanations')+' · '+escape(p.attribution)+' · '+escape(p.revision)+'</p><p>'+sourceLink+'</p>'+
    '<details><summary>'+tr('通过选择题探索这条线索','Explore this clue through choices')+'</summary><h3>'+escape(p.question)+'</h3>'+
    p.choices.map(c=>'<details><summary>'+escape(c.label)+'</summary><p>'+tr('编者释义','Editorial interpretation')+' · '+escape(c.explanation)+'</p></details>').join('')+
    '</details>'+share+'</section>';
}

export function refreshClueOnReturn(){
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  window.addEventListener('hashchange',()=>{
    if(/^#clue-[a-z0-9-]+-[a-f0-9]{64}$/.test(location.hash))location.reload();
  });
}
