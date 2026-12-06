import {campusPath} from './nalanda-campus-model.mjs';
import {renderMonasteryWalk} from './nalanda-local-walk.mjs';
import {walkClientSource} from './nalanda-campus-client.mjs';
import {visitNavigation} from './walk-navigation.mjs';

export const m1aPath=campusPath+'/m1a';
const sample={area:'m1a',script:m1aPath+'/walk.js',directNotes:true,shelter:true,stops:[
  {id:'antechamber',name:['M1A 北前室','M1A north antechamber'],bounds:[-1.28,1.28,5.9,12.5],note:['从北面接近两道翼墙，穿过有顶的示意前室和北廊，进入露天院心。南面是发掘报告所载的礼拜堂方向。','Approach the two wing walls from the north. Pass beneath the interpreted antechamber cover and through the north verandah into the open court. The excavation places the chapel to the south.']},
  {id:'north-gallery',name:['M1A 北廊','M1A north verandah'],bounds:[-5.75,-1.3,4.12,5.58],additionalBounds:[[-1.3,1.28,4,5.9]],note:['北排房间面向院廊。从这里进入东北侧示意房，再从同一门口回来。','The north-side rooms adjoin the verandah. Enter the representative room toward the northeast and return through the same opening.']},
  {id:'north-room',name:['M1A 北排房间（示意）','M1A north-row room (interpretation)'],bounds:[-5.55,-2.88,6.14,8.85],note:['发掘者记述北排房间及东北角房间；北排两房之间另有楼梯。此处仅示意一间房与院廊的关系，门位、大小、房号和用途待核。沿原门返回北廊。','The excavator describes rooms on the north side and in the northeast corner, with stairs between two north rooms. This example illustrates access from the verandah. Door position, size, room number and use remain unverified. Return through the entrance to the north verandah.']},
  {id:'court',name:['M1A 四方院心','M1A quadrangular court'],bounds:[-3.95,3.95,-3.95,3.95],note:['前室与南面的礼拜堂隔院相对。院边的廊道在西北和东南转角分别有隔墙。','The north antechamber faces the chapel across the court. Partitions interrupt the surrounding verandah at its northwest and southeast corners.']},
  {id:'west-gallery',name:['M1A 西廊','M1A west verandah'],bounds:[4,5.8,-4.1,4.1],note:['面南时右侧是西廊。向北即遇西北隔墙，须从院心绕行。','With south ahead, the west verandah is on the right. The northwest partition interrupts the northward route. Return through the court.']},
  {id:'east-gallery',name:['M1A 东廊','M1A east verandah'],bounds:[-5.8,-4,-4.1,4.1],note:['东廊向南通到东南隔墙。发掘时东南外墙有一部分仍埋在临时堆土下。','The east verandah leads south to the southeast partition. At excavation part of the southeast exterior wall still lay beneath spoil.']}
]};
const brick=[.56,.32,.24],paving=[.68,.51,.36],shelter=[.46,.34,.24];
const block=(x,z,width,depth,height,color,base=0,solid=true)=>({x,z,width,depth,height,color,base,solid});
const roof=(x,z,width,depth)=>({...block(x,z,width,depth,.13,shelter,2.5),space:'gallery'});
// Local orientation: positive z north and positive x west. Traversal clearances are schematic.
const courtLevel=.12,antechamberSoffit=2.5,wallTop=1.5;
export const m1aBlocks=[
  {...block(0,2,14,23,.025,[.58,.60,.47],-.03,false),visitorRadius:.28,limits:[-6.1,6.1,-6.2,12.5]},
  block(0,0,11.8,11.8,courtLevel,paving,0,false),
  block(0,7,3.04,2.2,courtLevel,paving,0,false),
  block(0,9.7,2.4,3.2,courtLevel,paving,0,false),
  // Schematic doorway to one north-row room, east of the antechamber.
  block(-5.45,5.9,.9,.25,1.6,brick),block(-2.45,5.9,2.1,.25,1.6,brick),
  block(-5.72,7.48,.2,3.16,1.6,brick),block(-2.77,7.48,.2,3.16,1.6,brick),
  block(-4.245,9.06,3.15,.2,1.6,brick),block(-4.245,7.48,2.95,3.16,.12,paving,0,false),
  {...block(-4.25,5.9,1.5,.48,.035,paving,.12,false),space:'threshold'},
  {...block(-4.245,7.56,2.95,2.94,.13,shelter,2.35),space:'cell'},
  block(3.65,5.9,4.5,.25,1.6,brick),
  // The north antechamber faces the chapel in the excavation account. The
  // cover, posts and clearance show the transition, without assigning a historic roof form.
  ...[-1.4,1.4].flatMap(x=>[
    block(x,7,.24,2.2,wallTop,brick),
    ...[6,8].map(z=>block(x,z,.20,.20,antechamberSoffit-wallTop,shelter,wallTop))
  ]),
  {...block(0,7,3.04,2.2,.13,shelter,antechamberSoffit),space:'gateway'},
  block(5.9,0,.24,11.8,1.6,brick),block(-5.9,1,.24,9.8,1.6,brick),
  block(.9,-5.9,10,.24,1.6,brick),
  roof(4.95,0,1.9,8),roof(-4.95,0,1.9,8),roof(0,4.95,11.8,1.9),roof(0,-4.95,11.8,1.9),
  // These barriers cross the verandah alone. A visitor can return to the open court.
  block(4.95,4.05,1.9,.22,1.8,brick),block(-4.95,-4.05,1.9,.22,1.8,brick)
];
export const m1aClient=()=>walkClientSource(m1aBlocks,sample.stops,visitNavigation);
export const renderM1A=url=>renderMonasteryWalk(url,{id:'M1A',path:m1aPath,sample,
  title:['M1A · 北前室与两处隔墙','M1A · north antechamber and two verandah partitions'],
  intro:['从北前室穿过四方院心，从北廊往返北排示意房；两侧的院廊分别通到隔墙前。','Cross the court from the north antechamber, visit the representative north room from the north verandah, and approach the two partitions along the side verandahs.'],
  facts:['1920–21 年印度考古调查局年报第 26 页将这座院落记为 Ia，位于一号主院西南角。南有礼拜堂，北有前室，环院廊道在西北与东南各被隔墙截断。报告另记三边各七间房、另一边六间，共二十七间。','The 1920–21 ASI Annual Report, p. 26, identifies Ia at the southwest corner of the main monastery. A north antechamber faced the southern chapel. Northwest and southeast partitions interrupted the verandah. The report counts seven cells on each of three sides and six on the fourth.'],
  scope:['步道呈现方位和通行关系。院边长、前室门宽、隔墙精确位置与朝向、廊高均无实测值，通行净空取示意尺寸。前室的屋盖、支柱及铺面标高为步行示意。北排与东北房间见发掘者《那烂陀及其铭文材料》第 23 页。示意房的精确位置、房号与尺寸待核。东南外墙未清部分、楼上及下层留空。','The walk represents relative positions and passages. Court lengths, doorway width, exact partition position and orientation, and gallery height have no recovered measurement here. Clearances are schematic. The antechamber cover, supports and floor level are interpretive. Sastri describes north-side and northeast rooms on p. 23 of Nalanda and Its Epigraphic Material. The example room’s exact location, number and dimensions are unknown. The unexcavated southeast exterior section, upper storey and lower level remain unmodelled.'],
  sources:[['https://tamildigitallibrary.in/assets/docs/uploads/primary_files/book/TVA_BOK_0023929_Nalanda_and_its_epigraphic_material.pdf','H. Sastri · MASI 66 印刷页 23，M1A 北排、东北角房间与北排楼梯','H. Sastri · MASI 66, printed p. 23, M1A north and northeast rooms and north stair'],['https://ignca.gov.in/Asi_data/21740.pdf','印度考古调查局 1920–21 年报 · 印刷页 26，Central Circle，Nalanda','ASI Annual Report 1920–21 · printed p. 26, Central Circle, Nalanda'],['https://ir.nbu.ac.in/server/api/core/bitstreams/595cfa76-dc5f-4870-a86a-8d4442ee5e95/content','北孟加拉大学馆藏 · 同卷影印','University of North Bengal · scan of the same volume'],['https://searcharchives.bl.uk/catalog/040-004067925','英国图书馆 EAP921/1/3/54 · 中部圈报告馆藏记录，平面图比例待核','British Library EAP921/1/3/54 · Central Circle report catalogue record, plan scale unverified']]
});
