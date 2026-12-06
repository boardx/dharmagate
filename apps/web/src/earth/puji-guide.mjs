export const pujiSources=[
  {id:'puji-zhejiang-association',institution:'浙江省佛教协会',title:'普陀山普济寺',kind:'institutional-inventory',
    href:'https://www.zjfjxh.com/Public/NewsInfo.aspx?id=383decae-97dd-4d48-a23f-97377890b28b&type=3'},
  {id:'puji-haiyin-report',institution:'人民日报海外版',title:'普陀山普济寺 · 海印池',kind:'published-report',
    href:'https://paper.people.com.cn/rmrbhwb/html/2015-07/23/content_1590535.htm'},
  {id:'puji-dila',institution:'法鼓文理學院 · Dharma Drum Institute of Liberal Arts',kind:'institutional-inventory',
    title:'普濟寺 · Puji Temple · PL14059 · 寺址参考点 / temple reference point',
    href:'https://authority.dila.edu.tw/place/search.php?code=PL000000014059'}
];

export function pujiReading(en,back){
  const t=(zh,english)=>en?english:zh;
  return '<section id="puji-reading" data-walk-reading tabindex="-1"><h3>'+t('池前选读：《慈经》','Pond-side reading · The Discourse on Love')+'</h3>'+
    '<p>'+t('本页选读《小诵》第九经第七偈，以慈心为题。','This editorial selection on loving-kindness is stanza seven of Khuddakapāṭha 9.')+'</p>'+
    '<blockquote><p lang="pi">Mātā yathā niyaṁ puttam<br>Āyusā ekaputtamanurakkhe;<br>Evampi sabbabhūtesu,<br>Mānasaṁ bhāvaye aparimāṇaṁ.</p><p>'+
    t('如同母亲以生命护持自己的独子，也应对一切众生培育无量之心。',"Even as a mother would protect with her life her child, her only child, so too for all creatures unfold a boundless heart.")+'</p></blockquote>'+
    '<p>'+t('巴利本文来自 SuttaCentral，英文为比丘 Sujato 所译（CC0），中文为本页据巴利文所译。','Pali text from SuttaCentral. English translation by Bhikkhu Sujato (CC0); Chinese rendering prepared for this page.')+
    ' <a href="https://suttacentral.net/kp9/en/sujato" target="_blank" rel="noopener noreferrer">'+t('核对经文出处','Read the source text')+'</a></p><a href="'+back+'">'+
    t('返回导览','Return to the guide')+'</a></section>';
}

export function pujiGuide(en){
  const t=(zh,english)=>en?english:zh;
  return '<section id="puji-guide" tabindex="-1"><h2>'+t('普济寺与海印池','Puji Temple and Haiyin Pond')+'</h2><ol><li><strong>'+
    t('普济寺（前寺）','Puji Temple (Front Temple)')+'</strong><p>'+t('浙江省佛教协会将普济寺列于舟山市，记载其别名为前寺，位置在普陀山白华顶以南。此站聚焦寺院一带。',
    'The Zhejiang Buddhist Association lists Puji Temple in Zhoushan and gives its other name, Front Temple. It places it south of Baihua Summit on Mount Putuo. This entry covers the temple vicinity.')+
    ' <a href="'+pujiSources[0].href.replaceAll('&','&amp;')+'">'+t('省佛协寺院资料','Provincial Buddhist association profile')+'</a></p></li><li><strong>'+
    t('海印池','Haiyin Pond')+'</strong><p>'+t('《人民日报海外版》的现场报道记述，寺前的莲池名海印池，也叫放生池。此处以池与寺前的相对位置帮助阅读。实际入口、可达路线和当日开放情况待现场核对。',
    'A People’s Daily Overseas Edition report identifies the lotus pond in front of the temple as Haiyin Pond, also called Fangsheng Pond. The pond is a reference for locating the temple frontage. Current entrances, accessible routes and opening arrangements need on-site confirmation.')+
    ' <a href="'+pujiSources[1].href+'">'+t('海印池报道','Report on Haiyin Pond')+'</a></p></li></ol>'+
    '<p><a data-puji-reading href="#puji-reading">'+t('停步读《慈经》','Pause to read the discourse')+'</a></p></section>'+pujiReading(en,'#puji-guide');
}
