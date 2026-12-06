// Original visitor-route geometry. The public guide supports the stream, bridge
// and forecourt sequence; the channel width, gate design and levels are authored.
export const songgwangCue=[
  '沿溪谷浅色小径靠近水岸，在两侧低栏之间穿过雨花阁桥亭。对岸的双柱屋檐标出天王门；过门后看侧面的钟阁示意，前庭向两侧展开，正面是大雄宝殿轮廓。岸边只能从桥面通过。',
  'Follow the pale valley path to the water. Cross beneath the Uhwagak bridge pavilion between its low rails. Pass the two-post Cheonwangmun gate on the far bank. Beside the bell pavilion the paved forecourt opens toward the outline of Daeungbojeon. Cross the stream on the bridge.',
];
export function songgwangBlocks(){
  const ground=[.43,.51,.36],stone=[.56,.53,.46],wood=[.52,.35,.23],tile=[.28,.34,.34],paving=[.77,.68,.52],leaves=[.31,.46,.33];
  const box=(x,z,width,depth,height,color,solid,base=0,finish=null)=>({x,z,width,depth,height,color,solid,base,finish});
  const north=1.5,south=4.5,limits=[-7,7,-9,13.5];
  const bank=(a,b)=>box(0,(a+b)/2,14,b-a,.65,ground,false,-.65,'foliage');
  const parts=[
    {...bank(south,limits[3]),limits},bank(limits[2],north),
    {...box(0,3,14,south-north,.06,[.30,.55,.61],false,-.66),part:'stream'},
    {...box(0,3,3.25,3.65,.20,tile,true,2.42,'rock'),part:'bridge-pavilion'},
    box(0,3,2.65,3.42,.20,tile,true,2.62,'rock'),
    box(0,9,2.4,9,.025,paving,false,0,'gravel'),
    {...box(0,3,2.4,3.25,.13,wood,false,-.08,'wood'),part:'bridge'},
    box(0,.15,2.6,2.8,.025,paving,false,0,'gravel'),
    {...box(0,-4.1,8.7,6,.035,paving,false,0,'gravel'),part:'forecourt'},
    box(0,-1.14,3.8,.42,.10,stone,false,0,'rock'),
    {...box(0,-1.14,4.2,.8,.27,wood,true,2.5,'wood'),part:'gate-beam'},
    box(3.1,-3.2,1.65,1.55,.16,stone,false,.02,'rock'),
    box(3.1,-3.2,1.9,1.8,.21,tile,true,2.08,'rock'),
    {...box(3.1,-3.2,.55,.55,.70,[.39,.38,.26],true,.79),shape:'drum'},
    box(0,-7.85,6.65,.7,2.18,wood,true,0,'wood'),
    box(0,-7.85,7.15,1.6,.29,tile,true,2.18,'rock'),box(0,-7.85,6.4,1.2,.34,tile,true,2.47,'rock'),
    box(0,-1.14,4.9,1.5,.19,tile,true,2.77,'rock'),box(0,-1.14,4.25,1.12,.23,tile,true,2.96,'rock'),
  ];
  for(const side of [-1,1]){
    for(const end of [-1,1]){
      parts.push(box(side*1.19,3+end*1.39,.16,.19,2.43,wood,true,0,'wood'),
        box(3.1+side*.68,-3.2+end*.59,.14,.14,2.07,wood,true,.08,'wood'));
    }
    parts.push(box(side*1.78,-1.14,.32,.36,2.52,wood,true,0,'wood'),
      box(side*1.15,3,.1,3.24,.14,wood,true,.75,'wood'),
      box(side*4.42,-4.15,.21,5.9,1.02,stone,true,0,'rock'));
    for(const z of [1.5,3,4.5])parts.push(box(side*1.15,z,.14,.14,.88,wood,true,.025,'wood'));
    for(const [z,h] of [[6.0,2.2],[9.2,3.0],[12.2,2.4]]){
      const x=side*(4.35+Math.abs(z-9)*.16);
      parts.push(box(x,z,.30,.30,1.32,wood,true,0,'wood'),
        {...box(x,z,1.9,1.65,h,leaves,true,1.12,'foliage'),shape:'drum'});
    }
  }
  return parts;
}
