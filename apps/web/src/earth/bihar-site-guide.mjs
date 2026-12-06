import {rajgirLandmarks} from './rajgir-landmarks.mjs';
const places = [
  {
    id: 'rajgir', name: ['王舍城（Rajgir）','Rajgir (Rājagaha)'],
    guide: ['从竹林精舍读起。那烂陀县政府记述，当地传统将竹林的布施与摩揭陀王频婆娑罗联系起来。竹林与灵鹫山在县政府的王舍城参访目录中分列。可从七叶窟阶道索引进入两处遗构的形制观察。',
      'Start with Venuvan, the Bamboo Grove. The district guide records the tradition that King Bimbisara of Magadha gave the grove to the Buddha. The district lists Venuvan and Griddhakut Hill separately on its Rajgir circuit. The Saptaparni stairway index opens two geometric studies of the remains.'],
    guideSource: 'https://nalanda.nic.in/en/tourist-place/venuvan/',
    sourceName: ['比哈尔邦那烂陀县政府 · 竹林','District Nalanda, Government of Bihar · Venuvan'],
    sutta: 'dn2', title: 'Sāmaññaphalasutta', idLabel: 'DN 2 §1.2',
    passage: 'rājagahe viharati jīvakassa komārabhaccassa ambavane',
    note: ['《沙门果经》的开场将地点记为王舍城耆婆的芒果园。请留意，这里说的芒果园和竹林是两个地点。',
      'The discourse opens in Jīvaka’s Mango Grove near Rājagaha. The text names a different grove from Venuvan in the visitor guide.']
  },
  {
    id: 'nalanda', name: ['那烂陀遗址（Nālandā Mahāvihāra）','Nalanda Mahavihara archaeological site'],
    guide: ['从发掘区的三号大塔、九号僧院与十四号佛殿观察宗教建筑与居住空间。校园步行入口展示有考古出处的原创示意。遗产图只覆盖那烂陀。',
      'Follow the campus interpretation through Stupa 3, Monastery 9 and Temple 14 to compare worship and residential spaces. The walk uses original interpretive geometry informed by archaeological sources. The heritage map covers Nalanda alone.'],
    guideSource: 'https://whc.unesco.org/en/list/1502/',
    sourceName: ['联合国教科文组织世界遗产中心 · 那烂陀遗址','UNESCO World Heritage Centre · Nalanda Mahavihara'],
    sutta: 'dn11', title: 'Kevaṭṭasutta', idLabel: 'DN 11 §1.2',
    passage: 'ekaṁ samayaṁ bhagavā nāḷandāyaṁ viharati pāvārikambavane.',
    note: ['经文将对话置于那烂陀的波婆利迦芒果园。经文地名可供对读，园址与发掘校园内具体建筑的对应关系待核。',
      'The discourse sets the conversation in Pāvārika’s Mango Grove near Nāḷandā. Its setting can be compared with the archaeological account. Its precise relationship to any excavated campus building remains unverified.']
  }
];

export function biharReading(url) {
  const values = url.searchParams.getAll('reading');
  return values.length === 1 ? places.find(p => p.id === values[0]) : undefined;
}

export function biharGuides(en, archive, campus) {
  const i = Number(en), circuit = 'https://nalanda.nic.in/en/places-of-interest/';
  const entries = places.map(p => '<section><h3 tabindex="-1" id="bihar-'+p.id+'">'+p.name[i]+'</h3><p>'+p.guide[i]+'</p><p><a href="'+p.guideSource+'">'+p.sourceName[i]+'</a> · '+
    (p.id === 'rajgir' ? '<a href="'+circuit+'">'+(en?'Rajgir visitor circuit':'王舍城参访目录')+'</a>' :
      '<a href="'+campus+'&amp;fromArea=nalanda">'+(en?'Walk the Nalanda campus':'步行参观那烂陀校园')+'</a>')+
    '</p><a data-bihar-read="'+p.id+'" href="'+archive+'&amp;reading='+p.id+'#bihar-reading">'+(en?'Read the setting of ':'阅读经文地点 · ')+p.idLabel+'</a>'+(p.id==='rajgir'?rajgirLandmarks(en,archive):'')+'</section>');
  return '<section aria-labelledby="bihar-areas"><h2 id="bihar-areas">'+(en?'Explore the two places':'分两地导览')+'</h2>'+entries.join('')+'</section>';
}

export function biharPassage(p, en, archive, landmark, trail) {
  const i=Number(en), root='https://suttacentral.net/'+p.sutta;
  return '<article><h2 id="bihar-reading" tabindex="-1">'+p.idLabel+' · '+p.title+'</h2><p>'+
    (en?'Pāli excerpt · SuttaCentral, Mahāsaṅgīti edition':'巴利文节选 · SuttaCentral 大合诵版本')+'</p><blockquote lang="pi">'+p.passage+'</blockquote><p>'+
    p.note[i]+'</p><p><a href="'+root+'/pli/ms#1.2">'+(en?'Read the Pāli source':'读巴利文原典')+'</a> · <a href="'+root+'/en/sujato#1.2">'+
    (en?'English translation by Bhikkhu Sujato':'苏嘉托比丘英译')+'</a></p><a data-bihar-return href="'+archive+(trail?'&amp;trail='+trail+'#rajgir-scene':landmark?'#rajgir-'+landmark[0]:'#bihar-'+p.id)+'">'+
    (en?'Return to the guide · ':'返回地点导览 · ')+(landmark?landmark[i+1]:p.name[i])+'</a></article>';
}
