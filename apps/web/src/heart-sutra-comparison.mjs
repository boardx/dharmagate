// Row numbers refer only to these two complete CBETA files at this commit.
import {witnessCatalog} from './heart-sutra-witnesses.mjs';

const commit = '8ebac86d00719479db5777dc6cd77ba111c3067a';
const catalog = witnessCatalog(commit);
export const witnessComparisonRows = [
  {id:'opening', label:'正文起首与五蕴', points:[[88,89,'0847c10','0847c11'],[149,150,'0848c06','0848c07']]},
  {id:'form', label:'色与空的关系', points:[[91,93,'0847c13','0847c15'],[150,152,'0848c07','0848c09']]},
  {id:'three-times', label:'过去、未来、现在', points:[[94,94,'0847c16','0847c16'],null]},
  {id:'mantra', label:'咒语', points:[[105,106,'0847c27','0847c28'],[164,165,'0848c21','0848c22']]}
];

export function canReviewWitnessRows(editions) {
  return catalog.editions.every(edition => {
    const entry=editions.get(edition.id);
    return entry?.revision===edition.contentVersion && entry.workId===edition.workId && entry.readerId===edition.id;
  });
}

export function renderWitnessComparison(reverse, editable=false) {
  const order = reverse ? [1,0] : [0,1];
  const url = '/canon/originals/compare?witnesses=heart-sutra';
  const rows = witnessComparisonRows.map(row => {
    const readings = order.map(index => {
      const edition = catalog.editions[index];
      const point = row.points[index];
      if (!point) {
        return '<li><strong>'+edition.label+'</strong> · 此固定短本未定位到单列“三时”的对应句。<a href="'+catalog.sources[index].sourceUrl+'#L152-L154">核对前后文 0848c09–0848c11</a></li>';
      }
      const [first,last,start,end] = point;
      const anchor = '#L'+first+(first===last?'':'-L'+last);
      return '<li><strong>'+edition.label+'</strong> · '+edition.id+' · <a href="'+catalog.sources[index].sourceUrl+anchor+
        '">查看原件 '+start+(start===end?'':'–'+end)+'</a></li>';
    });
    const edit=new URLSearchParams();
    for(const [side,index] of order.entries()){
      const edition=catalog.editions[index],point=row.points[index];
      edit.set(side?'right':'left',edition.id);
      if(point)edit.set(side?'b':'a',edition.id+':'+point[2]);
    }
    const review=editable?'<p><a href="/canon/originals/compare/edit?'+edit.toString().replaceAll('&','&amp;')+'">在编校页核对这两处起始行</a></p>':'';
    return '<section id="'+row.id+'"><h2>'+row.label+'</h2><ul>'+readings.join('')+'</ul>'+review+'</section>';
  });
  return '<p>按主题比较两部汉文短本。以下行段是阅读线索，个别行还含有前后段文字。逐句对应待编校。</p>'+
    '<nav><a href="'+url+(reverse?'':'&amp;order=reverse')+'">交换两部译本的顺序</a> · <a href="/canon/originals/heart-sutra">查看两部短本的译署与版本</a> · <a href="/canon/originals/compare">返回对读目录</a></nav>'+
    rows.join('')+'<p>出处为 CBETA 大正藏数字版第八册。链接指向同一修订的完整原件，可查阅各自的出版声明和使用条件。</p>';
}
