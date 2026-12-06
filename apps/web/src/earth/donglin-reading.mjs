export const donglinSources=[
  {id:'jiangxi-donglin',institution:'江西省佛教协会',title:'庐山东林寺 · 历史沿革及文物',kind:'heritage-record',href:'https://www.jxsfjxh.cn/a/1626118237297795074'},
  {id:'donglin-mapcarta',institution:'OpenStreetMap contributors · Mapcarta',title:'Donglin Temple · Jiujiang · OSM node 683785686',kind:'map-reference',href:'https://mapcarta.com/N683785686'}
];

export function donglinGuide(tr,readHref){
  return '<section><h2 id="donglin-guide" tabindex="-1">'+tr('庐山西麓的东林祖庭','Donglin Temple on the western foothills of Mount Lu')+'</h2><p>'+
    tr('江西省佛教协会将东林寺的历史与慧远在庐山弘法、汉传净土传统相连。可以从寺内唐代尊胜陀罗尼经幢读起，再查译经台的记载。协会把东林大佛列在另址的东林净土苑。',
       'The Jiangxi Buddhist Association links Donglin Temple to Huiyuan’s teaching on Mount Lu and to the Chinese Pure Land tradition. Its account describes a Tang-period dhāraṇī pillar and a translation platform at the temple. It places the monumental Amitābha statue at the separate Donglin Pure Land Garden.')+
    ' <a href="#source-jiangxi-donglin">'+tr('查阅省佛协的寺院记录','Read the association’s temple record')+'</a></p><p>'+
    tr('地图采用社区登记的祖庭片区参考点。山门和经幢的精确位置、两处院区间的现场路线和开放时段待核。',
       'The map marks a community reference point for the ancestral temple. The gate and pillar positions, access between the sites and current opening arrangements await verification.')+
    ' <a href="#source-donglin-mapcarta">'+tr('核对地图参考点','Check the map reference')+'</a></p>'+
    '<a data-donglin-read href="'+readHref+'">'+tr('读《佛说阿弥陀经》节选','Read a passage from the Amitābha Sutra')+'</a></section>';
}

export function donglinPassage(tr,back){
  return '<article><h2 id="donglin-reading" tabindex="-1">'+tr('《佛说阿弥陀经》 · 极乐之名','The name Sukhāvatī in the Amitābha Sutra')+'</h2>'+
    '<p>SAT · T0366 · 12.0346c10–11</p><blockquote lang="lzh">從是西方過十萬億佛土。有世界名曰極樂。</blockquote><p>'+
    tr('阅读提示：经文以“极乐”命名所说的佛土。这段文字用于认识净土传统；寺内经幢另有自己的题名与实物记录。',
       'The passage names the buddha-land Sukhāvatī. Read it as an introduction to the Pure Land tradition. The temple’s dhāraṇī pillar has its own inscription and historical record.')+
    '</p><a href="https://21dzk.l.u-tokyo.ac.jp/SAT/ddb-sat2.php?mode=detail&amp;useid=0366_%2C12%2C0346">'+tr('核对 SAT 大正藏原文','Check the SAT Taishō text')+'</a> · '+
    '<a data-donglin-return href="'+back+'#donglin-guide">'+tr('返回东林祖庭导览','Return to the Donglin Temple guide')+'</a></article>';
}
