// SuttaCentral's Bilara segment identifiers identify the source independently
// of a particular walking stop. This is a curatorial reading, not a site liturgy.
const revision='c336b29972190d39ebbf758c6044b260b6b7d2dc';
const repo='https://github.com/suttacentral/bilara-data/blob/'+revision+'/';
export function deerParkReading(lang){
  const en=lang==='en',t=(zh,english)=>en?english:zh;
  return '<section data-deer-park-reading aria-labelledby="deer-reading-title"><h3 id="deer-reading-title">'+
    t('经行歇脚处的阅读','Reading at the walking meditation pause')+'</h3><p>'+
    t('鹿苑寺的一份活动行程记有步行至橡树林的环节。图中的谷道走向、坡度与歇脚处为原创示意；实地到访请核对寺院访客安排。',
      'A monastery event itinerary names a walk to the Oak Grove. The bends, grades and resting place in this model are interpreted. Check the visitor guidance before travelling.')+
    ' <a href="https://deerparkmonastery.org/visit/events/day-of-gratitude-thanksgiving-day-of-mindfulness/">'+t('寺院活动行程','Monastery event itinerary')+'</a> · <a href="https://deerparkmonastery.org/visit/">'+t('访客安排','Visitor guidance')+'</a></p>'+
    '<details data-canyon-scripture><summary>'+t('读《经行经》开篇','Read the opening of Walking Meditation')+' · AN 5.29:1.1–1.2</summary>'+
    '<p>'+t('本站为经行步道选读的巴利经典。','A passage from the Pali canon selected for this digital walk.')+'</p>'+
    '<blockquote lang="pi" data-pali-passage>“Pañcime, bhikkhave, caṅkame ānisaṁsā. Katame pañca?</blockquote>'+
    (en?'<p lang="en" data-scripture-translation>“Mendicants, there are five benefits of walking meditation. What five?</p><p>English translation by Bhikkhu Sujato, SuttaCentral.</p>':
    '<p lang="zh-CN" data-scripture-translation>比丘们，经行有五种益处。哪五种？</p><p>中文为本站据巴利文所作的节译。</p>')+
    '<p><a href="https://suttacentral.net/an5.29/en/sujato#1.1">'+t('阅读全经 · SuttaCentral','Read the full discourse · SuttaCentral')+'</a> · '+
    '<a href="'+repo+'root/pli/ms/sutta/an/an5/an5.29_root-pli-ms.json">'+t('固定巴利原文','Pinned Pali source')+'</a> · '+
    '<a href="'+repo+'translation/en/sujato/sutta/an/an5/an5.29_translation-en-sujato.json">'+t('Sujato 固定英译','Pinned Sujato translation')+'</a> · <a href="'+repo+'LICENSE.md">CC0</a></p></details></section>';
}
