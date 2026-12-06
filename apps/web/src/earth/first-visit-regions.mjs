import {gardenPath,tower,bodhi} from './bodh-gaya-garden.mjs';
import {forestTrail} from './tushita-forest.mjs';
import {museumDiagram} from './buddha-museum-axis.mjs';
import {canyonPath} from './deer-park-canyon.mjs';
import {fayinProfile} from './dharma-drum-fayin.mjs';

const walkAreas=[
  ['DG-25','摩诃菩提寺','Mahabodhi Temple','#walk-area-map'],
  ['DG-30','Tushita 禅修中心','Tushita Meditation Centre','#walk-area-map'],
  ['DG-24','佛陀纪念馆','Buddha Museum','#walk-area-map'],
  ['DG-59','通度寺','Tongdosa','#walk-area-map'],
  ['DG-01','峨眉山','Mount Emei','#emei-region'],['DG-23','法鼓山','Dharma Drum Mountain','#walk-area-map'],
  ['DG-52','高野山','Mount Kōya','#walk-area-map'],['DG-61','法国梅村','Plum Village France','#hamlet-map'],
  ['DG-57','松广寺','Songgwangsa','#walk-area-map'],
  ['DG-71','鹿苑寺','Deer Park Monastery','#walk-area-map'],
];
export function regionAnchor(id){return walkAreas.find(row=>row[0]===id)[3];}

export function routeSwitcher(id,en,switchLink){
  const links=walkAreas.filter(row=>row[0]!==id).map(([site,zh,english,anchor])=>
    '<a data-switch-walk="'+site+'" href="'+switchLink(site,anchor)+'">'+(en?english:zh)+'</a>').join(' ');
  return '<details data-walk-switcher><summary>'+(en?'Switch walking routes':'切换步行路线')+'</summary><nav>'+links+'</nav></details>';
}

export function walkAreaMap(id,lang,stops,stopLink,area){
  const n=lang==='en'?1:0,t=(a,b)=>n?b:a;
  let points,pins,backdrop='';
  if(id==='DG-23'){
    const project=([z,h])=>[22+(12-z)/206.5*250,126-h*6.4];
    points=fayinProfile.map(project);
    pins=[project([6,5.4/63]),points.at(-1)];
    backdrop='<polygon fill="#b9c5a6" points="'+points.join(' ')+' 272,138 22,138"/>';
  }else if(id==='DG-25'){
    const project=([x,z])=>[150+x*2.7,126-(12-z)*1.42];
    points=gardenPath.map(project);pins=[points[1],points.at(-1)];
    const [tx,ty]=project([tower.x,tower.z]),[bx,by]=project([bodhi.x,bodhi.z]);
    backdrop='<rect x="'+(tx-13)+'" y="'+(ty-9)+'" width="26" height="18" fill="#987452"/><circle cx="'+bx+'" cy="'+by+'" r="7" fill="#5c8057"/>';
  }else if(id==='DG-30'){
    const project=([x,z])=>[150+x*2.25,126-(12-z)/(12-forestTrail.at(-1)[1])*108];
    points=forestTrail.map(project);pins=[points[1],points.at(-1)];
    backdrop='<path fill="#c9d2bc" d="M54 17h36v110H54zm159 6h34v100h-34z"/>';
  }else if(id==='DG-71'){
    const project=([x,z])=>[150+x*3,126-(12-z)/395.2*108];
    points=canyonPath.map(project);pins=[points[4],points.at(-1)];
  }else{
    const project=z=>[150,126-(12-z)*(id==='DG-24'?1.66:id==='DG-59'?4:5)];
    pins=stops.map(stop=>project(stop.z));
    points=[project(12),...pins];
    if(id==='DG-24'){
      backdrop=museumDiagram();
    }else if(id==='DG-59'){
      backdrop='<path fill="#e4d9bd" d="M126 44h48v34h-48z"/><path stroke="#6d5145" stroke-width="3" d="M131 108h13m12 0h13m-43-27h18m12 0h18"/><path fill="#9a9484" d="M131 5h38v38h-38z"/><circle cx="150" cy="24" r="4" fill="#635e53"/>';
    }else if(id==='DG-57'){
      backdrop='<rect x="72" y="73.5" width="156" height="15" fill="#759ca4"/><rect x="143" y="72" width="14" height="18" fill="#a6815e"/><rect x="115" y="30" width="70" height="30" fill="#d2c3a7"/><path d="M137 60h26" stroke="#745e49" stroke-width="5"/>';
    }else if(id==='DG-61'){
      backdrop='<path fill="#abb77a" d="M111 68h28v56h-28zm50 0h28v56h-28z"/><path fill="#879776" d="M83 32h52v37H83zm83-7h45v44h-45z"/>';
    }else if(id==='DG-01'){
      const slopes=area==='summit'?'<path fill="#a4a79a" d="m171 54 18-17 11 1-19 20zm13-2 20-25 10 1-22 26z"/>':
        '<path fill="#a5b294" d="M80 34h52v69H80zm88 0h52v69h-52z"/>';
      backdrop=slopes+'<path stroke="#8d7459" stroke-width="5" d="M137 26h26"/>';
    }else backdrop='<rect x="122.5" y="26" width="55" height="60" fill="#d5cbb4"/><path d="M129 37h42l-9-5v-8h7l-19-11-19 11h7v8z" fill="#a65239"/>';
  }
  const title=t('片区图','Area map'),location=walkAreas.find(row=>row[0]===id)[n+1];
  const local=regionAnchor(id)!=='#walk-area-map';
  return '<section id="'+(local?'local-walk-map':'walk-area-map')+'" data-walk-plan="'+area+'" tabindex="-1"><h3>'+location+' · '+(local?t('片区步道','Local walking path'):title)+'</h3>'+
    '<svg viewBox="0 0 300 146" role="group" aria-label="'+t('示意步道与两个观察点','Interpreted walking route and two stops')+'" style="display:block;width:100%;max-width:32rem;background:#e9ecdf">'+backdrop+
    '<polyline points="'+points.join(' ')+'" fill="none" stroke="#566c54" stroke-width="3"/>'+
    pins.map(([x,y],i)=>'<a href="'+stopLink(area,i)+'#observation-title" aria-label="'+stops[i].name[n]+'"><circle cx="'+x+'" cy="'+y+'" r="9" fill="#825632"/><text x="'+x+'" y="'+(y+4)+'" text-anchor="middle" font-size="12" fill="white">'+(i+1)+'</text></a>').join('')+'</svg>'+
    '<p>'+(id==='DG-23'?t('横向表示沿路距离，纵向表示模型高程。','Horizontal placement shows distance along the road. Vertical placement shows model elevation.')+' ':'')+t('图示为步行样段。选择观察点可阅读资料。','This diagram shows the modelled route. Select a stop to read its notes.')+'</p><ol>'+
    stops.map((s,i)=>'<li><a data-region-observation href="'+stopLink(area,i)+'#observation-title">'+s.name[n]+'</a></li>').join('')+'</ol></section>';
}
