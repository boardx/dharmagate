// These low signs are visitor aids in the virtual scene. Their positions and
// forms are authored for navigation, independent of the excavation inventory.
export function publicRouteSigns(){
  const signs=[];
  for(const [x,z,branch] of [[1.48,9.8,false],[-1.5,2.7,false],[1.55,-8.65,false],[1.5,3.5,true],[3.4,3.55,true]]){
    const part=(width,depth,height,base,color)=>({x,z,width,depth,height,base,color,solid:true,part:'route-sign'});
    signs.push(part(.12,.12,.94,0,[.34,.27,.19]));
    const color=branch?[.19,.49,.53]:[.92,.66,.20];
    signs.push(part(.58,.18,.13,.83,color));
    if(branch)signs.push(part(.58,.18,.13,.58,color));
  }
  return signs;
}

export function publicRouteIntro(lang,eastHref){
  const en=lang==='en';
  return '<section id="campus-public-route"><h2>'+ (en?'Walking the public route':'沿地标步行')+'</h2><p>'+
    (en?'Main axis: from the south entrance, walk north on the pale path. Pass Temple 3 on the west, cross the M9 turning and continue straight to the Temple 14 plinth. Single ochre bars mark the axis. Beyond Temple 3, the low outlines of Temples 12 and 13 lead north to Temple 14 along the west side. Looking east from the south entrance, the low open rectangles mark Monasteries 1 and 4.':
      '主轴：从南入口沿浅色主路向北，经过西侧三号大塔，在 M9 岔口继续直行到十四号佛殿台基。单根赭黄色横标指示主轴。大塔以北，西侧十二、十三号佛殿的低矮轮廓依次通往十四号佛殿。从南入口向东看，低矮中空的轮廓标出一号与四号僧院。')+
    '</p><p>'+(en?'M9 branch: at the double blue bars, go east through the west gate. Cross the court, climb the two steps to the north gallery, then go east over the sill into the cell. Retrace the sill, steps and west gate to rejoin the axis. Coloured signs and distant outlines aid orientation. The outline centres use the registered plan; their heights and spacing are schematic.':
      'M9 支路：见双根蓝色横标后向东穿西门，进入庭院，沿两级踏步上北廊，再向东跨门槛进入示例僧房。沿原门槛、踏步和西门返回主轴。彩色横标和远景体块用于辨认方向；远景中心按配准总图定位，轮廓高度与间距经过简化。')+
    '</p><p data-east-route>'+(en?'Eastern branch: from the same south entrance take the pale cross-path east, then north through the M5 approach. Continue north to the cross-path; Temple 2 is to the west and the Sarai shrine mound to the east. The path and marker sizes are schematic.':'东段从同一南入口出发：沿浅色横道向东，转北经过 M5 东墙通路，在北端横路向西看二号寺殿，向东看萨赖祠丘。路径与标记大小为示意。')+
    ' <a data-east-walk href="'+eastHref+'">'+(en?'Walk the eastern branch from the south entrance':'从南入口走东段')+'</a></p></section>';
}

export function publicRouteCue(x,z,stop,visited,lang,east=false){
  const t=(zh,en)=>lang?en:zh;
  if(east&&x<9.1&&z>9.4)return t('南入口：朝北面的横道前行，然后右转向东，绕至 M5 东墙。','South entrance: approach the cross-path just north of you, then turn right and follow it east toward M5.');
  if(stop==='m5-east')return t('已到 M5 东墙通路。向北沿浅色道到横路，向西到二号寺殿。','M5 east-wall approach. Follow the pale path north, then turn west for Temple 2.');
  if(stop==='east-t2')return t('已到二号寺殿外部。沿横路往东到萨赖祠丘。','Temple 2 exterior. Follow the cross-path east to the Sarai shrine mound.');
  if(stop==='east-sarai')return t('已到萨赖祠丘外部。原路向西、再向南可回校园南入口。','Sarai shrine mound exterior. Retrace the cross-path west and turn south to return to the entrance.');
  if(x>9&&z>9.4)return t('东段：向东至浅色步道转角，再向北经过 M5 东墙通路。','Eastern branch: follow the corner of the pale path east, then north past the M5 approach.');
  if(x>16.1&&z>1&&z<9.5)return t('沿浅色步道向北，尽头横路向西通二号寺殿、向东通萨赖祠丘。','Continue north on the pale path; at its end turn west for Temple 2 or east for the Sarai mound.');
  if(stop==='m9-north-cell')return t('向南跨木门槛回北廊，沿廊向东可到另一间示例房。','Step south over the timber sill to the north gallery. The other sample room is at its east end.');
  if(stop==='cell')return t('从原门洞向西回北廊，再向南下两级踏步。','Return west through the original doorway to the north gallery, then south down the two steps.');
  if(stop==='gallery')return visited.has('cell')?
    t('向南下踏步回庭院，循双蓝标向西出院门。','Descend the steps south into the court, then follow the double blue bars west to the gate.'):
    t('北墙双横木标示关闭的邻室。沿廊向东穿过浅色门框、跨过门槛进入示例僧房。','The two rails mark closed bays on the north wall. Go east through the pale jambs and across the sill into the example cell.');
  if(stop==='m9-court')return visited.has('cell')?
    t('对准庭院西门与双蓝标，向西穿门回浅色主轴。','Face the west gate and double blue bars. Go west through the gate to the pale main axis.'):
    t('看北侧一列廊柱，向北上两级踏步。','Find the row of posts on the north side. Go north up the two steps.');
  if(stop==='temple-14')return t('已到十四号佛殿。西侧高台标记北端；回望南方，可沿十三、十二号低台轮廓找回通往三号大塔的方向。','Temple 14’s high mass on the west marks the north end. Look back south along the low outlines of Temples 13 and 12 toward Temple 3.');
  if(stop==='temple-3'&&x<-1.6)return t('沿北阶下台，向东经支路回浅色主轴。','Descend the north stair, then follow the cross-path east to the pale main axis.');
  if(x>1.8&&x<3.05&&z>=1.15&&z<=3.1)return visited.has('cell')?
    t('先向西通过门洞回到浅色主轴，再向北走。','Go west through the opening to regain the pale axis before turning north.'):
    t('循双蓝标向东穿过门洞，进院后找北侧廊柱。','Go east through the gate beside the double blue bars, then find the north gallery posts inside the court.');
  if(z>4.45&&Math.abs(x)<=1.7)return t('循单根赭黄标向北，三号大塔在西侧。继续到东侧双蓝标岔口。','Follow the single ochre bars north. Temple 3 is on the west; continue to the double blue bars on the east.');
  if(z>=.6&&x>=-1.7&&x<=3.2)return t('M9 岔口：东侧院门横楣和长廊顶标出 M9，向东过双蓝标入院。向北沿直道，西侧十二、十三号低台引向十四号佛殿。','M9 turning: the gate lintel and long roof mark M9 to the east. Enter past the double blue bars, or head north along the pale axis past the low outlines of Temples 12 and 13 toward Temple 14.');
  if(z<.6&&x>=-1.7&&x<=1.7)return t('沿浅色主轴向北，到单根赭黄标旁看西侧十四号佛殿台基。','Continue north on the pale axis to the single ochre bar beside the Temple 14 plinth on the west.');
  return t('寻找南北向浅色主轴，或沿原路回最近的观察站。','Look for the pale north–south axis, or retrace your route to the last observation stop.');
}
