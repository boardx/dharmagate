// These keys identify the selected evidence, never a common date for the entire campus.
const stages={
  fifth:{symbol:'●',fill:'#cf9c65',edge:'#804e29',name:['三号遗构 · 第五次扩建','Site 3 · fifth enlargement']},
  ninth:{symbol:'■',fill:'#a7bda7',edge:'#365d47',name:['M9 · 九世纪发掘层','M9 · ninth-century excavated phase']},
  unknown:{symbol:'◇',fill:'#f3eee1',edge:'#615d68',name:['十四号佛殿 · 分期待考','Temple 14 · phase unverified']},
};
export function phaseForStop(id){
  if(id==='temple-3')return 'fifth';
  if(['m9-court','gallery','cell'].includes(id))return 'ninth';
  if(id==='temple-14')return 'unknown';
}
export function phaseMark(key,lang){
  const row=stages[key],label=row.name[lang==='en'?1:0];
  return '<span data-phase-key="'+key+'"><b aria-hidden="true" style="color:'+row.edge+'">'+row.symbol+'</b> '+label+'</span>';
}
export function phasePolygon(key,points){
  const row=stages[key];
  return '<polygon data-phase-outline="'+key+'" fill="'+row.fill+'" stroke="'+row.edge+'"'+(key==='unknown'?' stroke-dasharray="3 2"':'')+' points="'+points+'"/>';
}
export function phaseEvidence(stop,lang,source){
  const key=phaseForStop(stop);
  if(!key)return '';
  const t=(zh,en)=>lang==='en'?en:zh;
  const link=(id,text)=>'<a data-phase-source="'+id+'" href="'+source(id)+'" target="_blank" rel="noopener noreferrer">'+text+'</a>';
  const local=key==='fifth'?t('第五期方台边长各 50 英尺，高 20 英尺，四角设塔。中央上部已佚；角塔外形、阶数与支路为步行推演。','The fifth terrace measures 50 feet on each side and 20 feet high, with corner towers. The central superstructure is lost. Tower profiles, stair count and path are interpreted.'):
    key==='ninth'?t('提名档案印刷页 48–49 将 M9 总体发掘层归入九世纪，记载西门、方院和连续回廊。廊顶、讲席与僧房陈设均为示意。','Dossier pages 48–49 date the overall excavated M9 phase to the ninth century and describe its west entrance, square court and galleries. The roof, teaching seat and cell furnishings are interpreted.'):
    t('标注总图可核对北端十四号佛殿的位置。步道台基尺寸和上部轮廓用于辨认方向，尚无本项目可据以复原该期上部的测绘。','The labelled plan locates Temple 14 at the north end. Its modelled base and upper silhouette aid orientation. The project lacks survey evidence for a phase-specific superstructure.');
  return '<div data-phase-evidence="'+key+'"><p>'+phaseMark(key,lang)+' · '+local+'</p>'+
    (key==='ninth'?link('unesco-nalanda-nomination',t('M9 · 提名档案印刷页 48–49','M9 · dossier pp. 48–49')):key==='unknown'?link('vmis-nalanda-labelled-plan',t('十四号佛殿 · CA&A 标注总图','Temple 14 · CA&A labelled plan')):'')+
    '<details><summary>'+t('核对三号遗构的地基、分期和上部复原','Check the foundations, building phases and upper reconstruction at Site 3')+'</summary><ol>'+
    '<li>'+t('土丘内早期塔层的图与英尺比例尺见提名档案印刷页 22。该比例尺限用于图中所示早期层。','Dossier page 22 shows earlier stupas buried in the mound. Its scale in feet applies to those early layers.')+' '+
    link('unesco-nalanda-nomination',t('早期层图 · 印刷页 22','Early stupa drawing · p. 22'))+'</li>'+
    '<li>'+phaseMark('fifth',lang)+' · '+t('模型的尺度依据为方台 50 × 50 × 20 英尺。图 07–10 对照历次叠建、铺地和阶梯。中央上部留空。','The model uses the documented 50 × 50 × 20 foot terrace. Figures 07–10 show successive construction, paving and stairs. The centre above the platform is left open.')+' '+
    link('india-gupta-site-3',t('第五期台基尺寸','Fifth-period terrace dimensions'))+'</li>'+
    '<li>'+t('ASI 指南将三道北阶分别归于第五、六、七期。步道选取第五期，其余两期仅作分期对照。','The ASI guide assigns the three northern stair flights to the fifth, sixth and seventh periods. The walk depicts the fifth. The later flights provide chronological context.')+' '+link('asi-guide-nalanda',t('ASI 指南 · 三号遗构','ASI guide · Site 3'))+'</li></ol></details></div>';
}
