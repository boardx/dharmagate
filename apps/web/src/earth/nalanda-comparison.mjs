import {phaseMark,phasePolygon,phaseEvidence} from './nalanda-phases.mjs';
import {campusBlocks,campusStops} from './nalanda-campus-model.mjs';
import {campusPixelFromPosition as project,campusPlanTies} from './nalanda-plan-registration.mjs';

const material={
  'temple-3':{
    phase:['台基选取三号遗构第五次扩建。','The terrace represents the fifth enlargement of Site 3.'],
    limit:['台基边长与高度依文献设定，角塔轮廓、阶数与进场支路是步行模型的推演。','The terrace follows documented width and height. Tower profiles, tread count and the approach path are model interpretations.'],
    sources:['india-gupta-site-3','asi-guide-nalanda'],
  },
  'm9-court':{
    phase:['提名档案将 M9 的总体发掘层归于公元九世纪。','The nomination dossier assigns the overall excavated M9 phase to the ninth century CE.'],
    limit:['档案记载西侧入口与方院。讲学、辩经活动在这处院落的安排为推演。','The west entrance and quadrangular court are documented. Teaching and debate in this particular courtyard are interpretive.'],
  },
  gallery:{
    limit:['档案记载庭院四周有连续回廊。模型所选北廊的柱距、梁高与屋顶形状为推演。','Continuous galleries around the court are documented. Post spacing, beam heights and the roof profile of the modelled north gallery are interpretive.'],
  },
  cell:{
    limit:['文献记载僧房与门洞。此示例僧房的位置、门槛高度和内部陈设是步道推演。','Cells and doorways are documented. The position, threshold height and furnishing of this sample room are model interpretations.'],
  },
  'temple-14':{
    phase:['标注总图可定位十四号佛殿。路线中所示构件的建造分期待核。','The labelled site plan locates Temple 14. The building phase of the forms shown on this walk remains unverified.'],
    limit:['可对照十四号佛殿与三号大塔、M9 的相对方位。模型中的台基尺寸和上部轮廓为方位示意。','Compare Temple 14’s position with Temple 3 and M9. Its platform dimensions and upper silhouette are schematic landmarks.'],
  },
};

export function renderCampusComparison(lang,source){
  const en=lang==='en'?1:0,t=(zh,english)=>en?english:zh;
  const o=project(0,0),px=project(1,0),pz=project(0,1);
  const affine=[...o,px[0]-o[0],px[1]-o[1],pz[0]-o[0],pz[1]-o[1]];
  function footprint(b){
    const w=b.width/2,d=b.depth/2;
    return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([dx,dz])=>project(b.x+dx,b.z+dz).map(v=>v.toFixed(2)).join(',')).join(' ');
  }
  const outlines=campusBlocks.filter(b=>b.part==='temple-3-plinth'||b.part==='temple-3-corner'||
    b.part==='temple-3-north-stair'||(b.chunk==='m9'&&b.solid&&b.height>=1.9)||
    (!b.chunk&&b.x===-4.5&&b.z===-8&&b.base===0))
    .map(b=>phasePolygon(b.chunk==='m9'?'ninth':b.chunk==='temple-3'?'fifth':'unknown',footprint(b))).join('');
  const labels=[['temple3','T3'],['monastery9','M9'],['temple14','T14']].map(([id,label])=>{
    const [u,v]=campusPlanTies[id].pixel;
    return '<circle cx="'+u+'" cy="'+v+'" r="4"/><text x="'+(u+7)+'" y="'+(v-6)+'">'+label+'</text>';
  }).join('');
  const link=(id,label)=>'<a href="'+source(id)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
  const notes=campusStops.map(stop=>{
    if(!material[stop.id]){
      const doorway=stop.id==='m5-east';
      return '<section hidden data-compare-stop="'+stop.id+'"><h3>'+stop.name[en]+'</h3><p>'+stop.note[en]+'</p>'+
        (doorway?link('asi-nalanda-east-approach',t('印度考古调查局 1929–30 年报，第 137 页','ASI Annual Report 1929–30, p. 137')):
          link('vmis-nalanda-labelled-plan',t('CA&A 标注总图','CA&A labelled site plan')))+'</section>';
    }
    const item=material[stop.id];
    return '<section hidden data-compare-stop="'+stop.id+'"><h3>'+stop.name[en]+'</h3><dl><dt>'+t('分期','Phase')+
      '</dt><dd>'+(item.phase||material['m9-court'].phase)[en]+'</dd><dt>'+t('依据与推演','Evidence and interpretation')+
      '</dt><dd>'+item.limit[en]+'</dd></dl>'+
      link('unesco-nalanda-nomination',t('印度提名档案 · 第 2 章','Indian nomination dossier · chapter 2'))+
      (item.sources?' · '+link(item.sources[0],t('第五期台基尺寸','Fifth-period terrace dimensions'))+' · '+
      link(item.sources[1],t('ASI 发掘区指南','ASI excavation guide')):'')+phaseEvidence(stop.id,lang,source)+'</section>';
  }).join('');
  return '<dialog id="campus-compare-panel" aria-labelledby="campus-compare-title"><h2 id="campus-compare-title">'+
    t('观察点平面对照','Compare this stop with the plan')+'</h2><button type="button" id="campus-compare-close" autofocus>'+
    t('返回现场模型','Return to the model')+'</button><figure><svg id="campus-compare-map" viewBox="80 10 585 445" role="img" aria-label="'+
    t('遗构中心、模型轮廓与当前镜头方向','Recorded centres, model outlines and current camera direction')+'" data-affine="'+affine.join(' ')+'">'+
    '<g fill="#dbcaac" stroke="#927b5e" stroke-width="1.4">'+outlines+'</g>'+
    '<g fill="#244a39" font-size="17" font-family="system-ui">'+labels+
    '<path d="M190 92h-48m0 0 10 -6m-10 6 10 6" fill="none" stroke="currentColor" stroke-width="2"/><text x="196" y="97">'+t('北','N')+'</text></g>'+
    '<g id="campus-compare-pose" fill="#a33821" stroke="white" stroke-width="1.5"><circle r="6"/><path d="M5 -4L22 0L5 4Z"/></g></svg><figcaption>'+
    t('绿点为 CA&A 标注总图上的遗构中心，着色轮廓为分期图例对应的原创模型，红箭头为镜头在平面上的位置与朝向。北向朝左，校园间距已压缩。',
      'Green dots mark centres on the CA&A labelled plan. Coloured outlines show authored geometry grouped by the phase key. The red arrow projects the camera position and direction. North is left and campus distances are compressed.')+
    '</figcaption></figure><p data-phase-legend>'+['fifth','ninth','unknown'].map(key=>phaseMark(key,lang)).join(' · ')+'</p>'+notes+'<p>'+link('vmis-nalanda-labelled-plan',t('查看标注总图原图','Open the original labelled plan'))+' · '+
    link('vmis-asher-nalanda',t('查看 Asher 图集与图版出处','Open the Asher exhibition and plate credits'))+'</p></dialog>';
}

export function mountComparison(dialog,button,read,freeze,resume){
  const svg=dialog.querySelector('svg'),arrow=dialog.querySelector('#campus-compare-pose');
  const [u0,v0,ux,vx,uz,vz]=svg.dataset.affine.split(' ').map(Number);
  button.addEventListener('click',()=>{
    const {x,z,yaw,stop}=read();
    const notes=Array.from(dialog.querySelectorAll('[data-compare-stop]'));
    if(!notes.some(n=>n.dataset.compareStop===stop))return;
    for(const note of notes)note.hidden=note.dataset.compareStop!==stop;
    const u=u0+ux*x+uz*z,v=v0+vx*x+vz*z;
    const dx=Math.sin(yaw),dz=-Math.cos(yaw);
    const heading=Math.atan2(vx*dx+vz*dz,ux*dx+uz*dz)*180/Math.PI;
    arrow.setAttribute('transform','translate('+u+' '+v+') rotate('+heading+')');
    dialog.showModal();
    freeze();
  });
  dialog.querySelector('#campus-compare-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',resume);
}
