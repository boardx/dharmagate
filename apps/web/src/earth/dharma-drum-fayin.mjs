// Local centreline in metres, descending Z uphill. The 207 m target comes
// from the development brief. The institution documents direction, not these measurements.
export const fayinProfile=[[12,0],[7,0],[-56,5.4],[-72,5.4],[-142,10.65],[-158,10.65],[-186,13.05],[-194.5,13.05]];
export const fayinCue=['沿法印路顺溪上行，经过挡墙与两处台地，走到教育行政区的建筑前。模型中心线约 207 米，坡度与建筑位置为示意。','Follow Fayin Road upstream past retaining walls and two terraces to the education and administration buildings. The model centreline measures about 207 m. Grades and building positions are schematic.'];

export function fayinBlocks(){
  const grass=[.42,.53,.34],road=[.77,.71,.58],wall=[.53,.52,.46],wood=[.43,.31,.23];
  const finishes=new Map([[grass,'foliage'],[road,'gravel'],[wall,'rock'],[wood,'wood']]);
  const box=(x,z,width,depth,height,color,solid=true,base=0)=>({x,z,width,depth,height,color,solid,base,finish:finishes.get(color)});
  const list=[{...box(0,-96,24,226,.2,grass,false,-.23),limits:[-11.8,11.8,-206,13.34]}];
  const profile=[[17,0],...fayinProfile,[-205,13.05]];
  for(let i=1;i<profile.length;i++){
    const [near,base]=profile[i-1],[far,high]=profile[i];
    const z=(near+far)/2,depth=near-far,rise=high-base;
    const stretch=(x,width,color,height,offset=0,solid=false)=>
      ({...box(x,z,width,depth,height,color,solid,base+offset-height),rise});
    list.push(stretch(0,19,grass,.2,-.16),stretch(0,rise?3.8:5.8,road,.14));
    if(rise){
      list.push(stretch(-3.85,3.6,grass,1.3,.95,true),stretch(-2.12,.24,wall,1.05,.92,true));
    }
    list.push(stretch(6.35,1.45,[.40,.56,.54],.05,-.145));
    if(depth>15){
      // Clumps along the upstream sightline mark the valley edge without obstructing the road.
      list.push(box(7.8,z,.45,.45,2.4,wood,true,base+rise/2-.16),
        box(7.8,z,2.3,2.1,1.75,grass,true,base+rise/2+1.6));
    }
    // Low bank-side planting follows the modelled watercourse through each terrace.
    for(let edge=near-4;edge>far;edge-=13){
      const y=base+rise*(near-edge)/depth-.16;
      list.push({...box(8.45,edge,1.8,1.35,.58,[.30,.46,.34],true,y),shape:'drum',finish:'foliage'});
    }
    if(!rise && z<0){
      list.push(stretch(1.3,8.6,road,.12),box(5.5,z,.25,depth,.62,wall,true,base));
    }
  }
  const campus=13.05;
  list.push(box(-3.0,-195,5.3,13,.18,road,false,campus-.18),
    box(-5.5,-195,4.1,12.6,.3,wall,true,campus-.3),
    box(-5.5,-195,4.0,12.4,3.0,[.74,.70,.59],true,campus),
    box(-5.5,-195,4.5,13,.25,wood,true,campus+3));
  for(const z of [-200,-197,-194,-191])list.push(box(-3.47,z,.13,1.55,1.15,[.38,.47,.44],true,campus+1.05));
  for(const [z,y] of [[6,5.4/63],fayinProfile.at(-1)]){
    list.push(box(1.6,z,.16,.16,1.5,wood,true,y),box(1.6,z,.85,.12,.36,[.9,.72,.32],true,y+1.18));
  }
  return list;
}

export function fayinReading(en){
  const label=(zh,english)=>en?english:zh;
  return '<section id="dg23-reading" data-walk-reading tabindex="-1" aria-labelledby="dg23-reading-title"><h3 id="dg23-reading-title">'+
    label('法印路选读：《法句》第 277 偈','Fayin Road reading · Dhammapada 277')+'</h3><p>'+
    label('本段步道取法印路顺溪上行至教育行政区为范围。约 207 米是示意模型长度；坡度、挡墙、台地与建筑位置尚待实测。',
      'This walk follows the theme of Fayin Road beside the stream toward the education administration area. The 207 m length belongs to the model. Gradients, retaining walls, terraces and building positions await survey.')+'</p><p>'+
    label('本页选读以无常为题。','This reading accompanies the walk with a verse on impermanence.')+'</p>'+
    '<blockquote><p lang="pi">“Sabbe saṅkhārā aniccā”ti,<br>yadā paññāya passati;<br>Atha nibbindati dukkhe,<br>esa maggo visuddhiyā.</p><p>'+
    label('以智慧观见「一切有为法无常」时，便对苦生起厌离：这是清净之道。',
      'All conditions are impermanent—when this is seen with wisdom, one grows disillusioned with suffering: this is the path to purity.')+'</p></blockquote><p>'+
    label('巴利本文见 SuttaCentral；英译为比丘 Sujato 所译（CC0）。中文为本页据巴利文所译。','Pali text from SuttaCentral; English translation by Bhikkhu Sujato (CC0). The Chinese rendering was prepared for this page.')+
    ' <a href="https://suttacentral.net/dhp277/en/sujato" target="_blank" rel="noopener noreferrer">'+label('经文出处','Source text')+'</a></p><p>'+
    '<a href="https://www.dharmadrum.org/wcbe/portal_b8_cnt.php?btn=b8&amp;folder_id=6">'+label('园区导览图','Official campus map')+'</a> · '+
    '<a href="https://fagushan.ddm.org.tw/xmdoc/cont?sid=0L010694142094935479&amp;xsmsid=0K359565063711046420">'+label('园方法印路说明','Campus account of Fayin Road')+'</a></p>'+
    '<a href="#first-walk">'+label('回到步道入口','Return to the walking entrance')+'</a></section>';
}
