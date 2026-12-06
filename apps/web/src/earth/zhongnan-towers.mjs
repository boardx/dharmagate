// Original facet meshes. All proportions and camera distances are illustrative.
const tau=Math.PI*2;
const gazetteer='https://dfz.shaanxi.gov.cn/zslm/fzzlk/xbsxsz/szdylpdf/201404/P020240923623109161543.pdf';
const pagodaRecord='https://www.cchfound.com/product/4126.html';
const xianAccount='https://sn.cri.cn/n/20191217/ad0336dc-9356-c66b-d7a3-3c7b6a47889f.html';
const jingyeRecord='https://xadfz.xa.gov.cn/xadq/rwxa/1906886627418488834.html';
const fieldSketch='https://wapbaike.baidu.com/tashuo/browse/content?id=69510a16e0143d1b68c4ec3a';

export function towerView(url,visit){
  const values=url.searchParams.getAll('tower');
  return visit&&values.length===1&&/^[0-7][wn]$/.test(values[0])?values[0]:null;
}
export const towerQuery=v=>v?'&amp;tower='+v:'';

function tier({name,n,bottom,top,h,y,color,detail}){
  const faces=[];
  function ring(i,r,height){
    const angle=tau*(i-.5)/n;
    return [r*Math.sin(angle),height,r*Math.cos(angle)];
  }
  for(let k=0;k<n;k++){
    const a=tau*k/n,brightness=.80+.17*Math.cos(a-.45);
    const vertices=[ring(k,bottom,y),ring(k+1,bottom,y),ring(k+1,top,y+h),ring(k,top,y+h)];
    const tone='rgb('+color.map(v=>Math.round(v*brightness)).join(',')+')';
    faces.push({name,vertices,tone,angle:a});
    const arch=detail==='arches'&&(y>60||k===0);
    const window=detail==='wall'&&k%2===1;
    if(!arch&&!window&&!(detail==='wall'&&k===0))continue;
    const feature=(dx,dy)=>{
      const radius=bottom*Math.cos(Math.PI/n)+.06,side=bottom*Math.sin(Math.PI/n)*dx;
      return [radius*Math.sin(a)+side*Math.cos(a),y+dy*h,radius*Math.cos(a)-side*Math.sin(a)];
    };
    const outline=arch?[[-.28,.08],[.28,.08],[.28,.56],[.20,.69],[0,.75],[-.20,.69],[-.28,.56]]:
      [[-.34,.16],[.34,.16],[.34,.76],[-.34,.76]];
    faces.push({name,vertices:outline.map(([x,v])=>feature(x,v)),tone:'#625e52',angle:a,ornament:true});
    if(window){
      for(const x of [-.17,0,.17])faces.push({name,vertices:[[x-.02,.16],[x+.02,.16],[x+.02,.76],[x-.02,.76]].map(([u,v])=>feature(u,v)),tone:'#aca99c',angle:a,ornament:true});
    }
  }
  if(top)faces.push({name,vertices:Array.from({length:n},(_,k)=>ring(k,top,y+h)),tone:'rgb('+color+')'});
  return faces;
}

function renderModel(mesh,height,turn,scale){
  const yaw=(19+turn*45)*Math.PI/180,pitch=.22;
  const project=([x,y,z])=>{
    const cx=x*Math.cos(yaw)+z*Math.sin(yaw),cz=z*Math.cos(yaw)-x*Math.sin(yaw);
    const cy=y-height/2,depth=cz*Math.cos(pitch)+cy*Math.sin(pitch);
    const size=scale*640/(640-depth);
    return [cx*size,(-cy*Math.cos(pitch)+cz*Math.sin(pitch))*size,depth];
  };
  const visible=[];
  for(const face of mesh){
    if(face.angle!==undefined&&Math.cos(face.angle+yaw)<.02)continue;
    const points=face.vertices.map(project);
    const depth=points.reduce((sum,p)=>sum+p[2],0)/points.length;
    visible.push({...face,points,depth});
  }
  // Draw distant facets first. Draw openings immediately above their supporting facet.
  visible.sort((a,b)=>a.depth-b.depth);
  return visible.map(face=>{
    const xs=face.points.map(p=>p[0]),ys=face.points.map(p=>p[1]);
    const left=Math.min(...xs),top=Math.min(...ys),width=Math.max(...xs)-left,height=Math.max(...ys)-top;
    if(width<.02||height<.02)return '';
    const clip=face.points.map(([x,y])=>((x-left)/width*100).toFixed(2)+'% '+((y-top)/height*100).toFixed(2)+'%').join(',');
    return '<i data-part="'+face.name+'" style="left:calc(50% + '+left.toFixed(2)+'px);top:calc(50% + '+top.toFixed(2)+'px);width:'+width.toFixed(2)+'px;height:'+height.toFixed(2)+'px;background:'+face.tone+';clip-path:polygon('+clip+')"></i>';
  }).join('');
}

function model(id){
  const parts=[];let y=0;
  const add=(name,n,bottom,top,h,color,detail)=>{
    parts.push(tier({name,n,bottom,top,h,y,color,detail}));y+=h;
  };
  if(id==='caotang'){
    add('square-base',4,79,79,17,[150,167,168]);
    add('round-plinth',24,52,52,12,[213,197,152]);
    add('mountain-course',16,49,33,18,[121,130,124]);
    for(const [i,r] of [29,34,39].entries())add('cloud-platform-'+(i+1),24,r-4,r,10,[201,193,160]);
    add('octagonal-body',8,37,37,40,[104,102,98],'wall');
    add('square-eave',4,58,58,4,[107,107,108]);
    add('square-roof',4,58,12,20,[141,131,118]);
    add('finial-seat',12,13,7,8,[142,126,107]);
    add('lotus-support',12,7,15,10,[185,157,134]);
    add('jewel-lower',20,9,16,5,[201,182,150]);
    add('jewel-upper',20,16,3,7,[201,182,150]);
  }else{
    add('base',6,51,51,8,[154,148,136]);
    for(let level=1;level<=5;level++){
      const r=44-(level-1)*5;
      add('storey-'+level,6,r,r,level===1?62:21,[166,148,127],'arches');
      add('eave-'+level,6,r+7,r-1,8,[125,121,111]);
    }
    add('six-sided-roof',6,29,1,22,[112,110,103]);
  }
  return {mesh:parts.flat(),height:y};
}

export function zhongnanTower(t,en,base,view){
  const tr=(zh,eng)=>en?eng:zh,ct=t.id==='caotang';
  const heading=ct?tr('鸠摩罗什舍利塔','Kumārajīva reliquary pagoda'):tr('道宣律师塔','Daoxuan pagoda');
  const turn=Number(view[0]),near=view[1]==='n',stop=base+'&amp;visit='+t.id;
  const href=(angle,close)=>stop+towerQuery(String(angle)+(close?'n':'w'))+'#tower-scene';
  const {mesh,height}=model(t.id),scale=near?1.12:.84;
  const title=heading+' · '+tr('构件观察','Architectural study');
  const note=ct?tr('方座承托层叠台座，八角塔身上覆方形塔顶，顶部有宝珠。省志记通高 2.33 米，国际在线报道记 2.47 米。两处所用量测基准待核。',
    'A square base supports the stepped plinth, octagonal body, square roof and crowning jewel. The provincial gazetteer gives 2.33 m and the CRI report gives 2.47 m. Their measurement conventions remain unverified.'):
    tr('西安市地方志记载 1983 年重建道宣塔。高海平的古塔写生第 14 项将现塔描述为六边五层、约 6 米，首层前部有券门，上层各面有券门。',
       'Xi’an’s local history records the rebuilding of the Daoxuan pagoda in 1983. Item 14 in Gao Haiping’s architectural sketch notes describes the rebuilt tower as six-sided, five storeys and about 6 m high, with an arched opening on the first level and arches on the upper faces.');
  const sources=ct?[[gazetteer,tr('陕西省志·建设志，第126页','Shaanxi Construction Gazetteer, p. 126')],[pagodaRecord,tr('中国华夏文化遗产基金会 · 塔身与台座','China Huaxia Cultural Heritage Foundation · body and plinth')],[xianAccount,tr('国际在线 · 草堂寺塔形制','CRI · Caotang pagoda form')]]:
    [[jingyeRecord,tr('西安市地方志 · 净业寺重建记录','Xi’an local history · Jingye reconstruction')],[fieldSketch,tr('高海平《陕西古塔写生》 · 第14项','Gao Haiping, Shaanxi Pagoda Sketches · item 14')]];
  return '<article><h2 id="tower-scene" tabindex="-1">'+title+'</h2><style>'+
    '.zn-view{height:310px;position:relative;overflow:hidden;background:linear-gradient(#ece9e1 62%,#dedace);border:1px solid #beb9a8;border-radius:4px}.zn-view i{position:absolute;display:block}.zn-controls{gap:.8em}.zn-controls a{min-height:44px}</style>'+
    '<p>'+note+'</p><div class="zn-view" role="img" aria-label="'+title+'" data-tower="'+t.id+'" data-view="'+view+'">'+renderModel(mesh,height,turn,scale)+'</div>'+
    '<p>'+tr('绕塔视角','Orbit view')+' '+(turn+1)+'/8 · '+(near?tr('近观','Closer view'):tr('全形','Full form'))+'</p><nav class="zn-controls" aria-label="'+tr('观察机位','Viewpoint')+'"><a data-tower-left href="'+href((turn+7)%8,near)+'">'+tr('向左绕看','Orbit left')+'</a><a data-tower-right href="'+href((turn+1)%8,near)+'">'+tr('向右绕看','Orbit right')+'</a><a data-tower-distance href="'+href(turn,!near)+'">'+(near?tr('退看全形','Step back'):tr('靠近观察','Move closer'))+'</a></nav>'+
    '<p>'+tr('这是依据文字描述制作的原创构件模型。层间比例、色调与机位为示意，雕刻纹饰和周围寺院布局省略。','This original model follows published descriptions. Tier proportions, tones and viewpoints are illustrative. Carvings and the surrounding temple layout are omitted.')+'</p><ul>'+
    sources.map(([url,label])=>'<li><a href="'+url+'">'+label+'</a></li>').join('')+'</ul><nav><a data-zhongnan-read="'+t.id+'" href="'+stop+towerQuery(view)+'&amp;reading='+t.id+'#zhongnan-reading">'+tr('对读相关原文','Read the related passage')+'</a><a data-tower-exit href="'+stop+'#zhongnan-stop">'+tr('返回本站观察点','Return to this temple observation')+'</a></nav></article>';
}
