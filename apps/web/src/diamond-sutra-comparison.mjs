// Coordinates refer only to these two complete CBETA XML-P5 files.
export const revision='8ebac86d00719479db5777dc6cd77ba111c3067a';
export const diamondEditions=[
  {id:'T08n0235',label:'金剛般若波羅蜜經 · 姚秦本',translator:'姚秦天竺三藏鳩摩羅什譯',sha256:'45c5103fa03a6f12338cb7c5680a7b9a82e034c661ea9687e4b9f99540adea55',noticeLine:37},
  {id:'T08n0237',label:'金剛般若波羅蜜經 · 陳本',translator:'陳天竺三藏真諦譯',sha256:'298e2539267c508b767b96234e0ad63239fd168005b2cae61b999c3b734b70bb',noticeLine:36}
].map(edition=>({...edition,workId:'vajracchedika',contentVersion:revision,
  licenseLabel:'CBETA 数字版 · 大正藏第八册（大藏出版） · CC BY-NC-SA 4.0 · 非商业数字节引，保留署名、原件声明及版本 · https://cbeta.org/copyright',
  source:'https://github.com/cbeta-org/xml-p5/blob/'+revision+'/T/T08/'+edition.id+'.xml'}));

const rows=[
  ['opening','经首与集会',[[107,108,'0748c20','0748c21'],[104,105,'0762a07','0762a08']]],
  ['seat','须菩提前的比丘礼佛段',[null,[109,111,'0762a12','0762a14']]],
  ['question','须菩提问发心',[[114,116,'0748c27','0748c29'],[117,119,'0762a20','0762a22']]],
  ['section-seven','第七节 · 如来所得与所说',[[159,165,'0749b12','0749b18'],[173,179,'0762c16','0762c22']]],
  ['verse','末偈观有为法',[[445,446,'0752b28','0752b29'],[511,512,'0766b23','0766b24']]]
];

export function renderDiamondComparison(reverse,editions,editor){
  const path='/canon/originals/compare',order=reverse?[1,0]:[0,1];
  const available=diamondEditions.every(e=>{
    const bound=editions.get(e.id);
    return bound?.revision===revision&&bound.workId===e.workId&&bound.readerId===e.id;
  });
  const editable=available&&editor;
  const pair=new URLSearchParams({left:diamondEditions[order[0]].id,right:diamondEditions[order[1]].id});
  return '<p>据《大正藏》第八册两份 CBETA 数字原件选取阅读位置，起止行保留各自译本的上下文。段落关系待编校。</p><nav><a href="'+path+'?witnesses=diamond-sutra'+(reverse?'':'&amp;order=reverse')+'">交换译本顺序</a> · <a href="'+path+'">返回对读目录</a></nav>'+
    rows.map(([id,label,points])=>{
      const edit=new URLSearchParams(pair);
      const cells=order.map((index,side)=>{
        const e=diamondEditions[index],p=points[index];
        if(!p)return '<li>'+e.translator+' · 此处未见单列的比丘礼佛段。<a href="'+e.source+'#L110-L113">核对前后文 0748c23–0748c26</a></li>';
        edit.set(side?'b':'a',e.id+':'+p[2]);
        return '<li>'+e.translator+' · '+e.id+' · <a href="'+e.source+'#L'+p[0]+'-L'+p[1]+'">查看原件 '+p[2]+'–'+p[3]+'</a></li>';
      });
      return '<section id="'+id+'"><h2>'+label+'</h2><ul>'+cells.join('')+'</ul>'+(id==='section-seven'?'<p><a href="https://journals.ub.uni-heidelberg.de/index.php/jiabs/article/download/9003/2896/8797">据 JIABS 论文表列第七节（第 223 页）核对两译本行号</a>。末行另起下一段，请按上下文阅读。</p>':'')+(editable?'<a href="'+path+'/edit?'+edit.toString().replaceAll('&','&amp;')+'">在编校页核对起始行</a>':'')+'</section>';
    }).join('')+'<p>'+diamondEditions.map(e=>'<a href="'+e.source+'#L'+e.noticeLine+'">'+e.id+' 原件使用声明</a>').join(' · ')+' · <a href="https://cbeta.org/copyright">CBETA 使用条件</a></p>'+
    (available?'<p><a href="'+path+'?'+pair.toString().replaceAll('&','&amp;')+'">查看当前人工对照</a></p>':'');
}
