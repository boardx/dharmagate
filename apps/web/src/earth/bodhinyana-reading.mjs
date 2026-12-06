const edition='https://github.com/suttacentral/bilara-data/blob/c336b29972190d39ebbf758c6044b260b6b7d2dc/root/pli/ms/sutta/mn/mn2_root-pli-ms.json';
export function bodhinyanaGuide(t,href){
  return `<section id="bodhinyana-guide" tabindex="-1"><h2>${t('菩提林寺 · 供斋与禅堂','Bodhinyana · The meal offering and the meditation hall')}</h2>
<nav><a href="#bodhinyana-meal">${t('供斋时的钵','The bowl at the meal offering')}</a> · <a href="#bodhinyana-hall">${t('饭后的公共区域','The public area after the meal')}</a></nav>
<section id="bodhinyana-meal" tabindex="-1"><h3>${t('从一勺米饭看供养','A serving of rice as an offering')}</h3>
<p>${t('寺方的日访说明记载，来访者可在供斋时把米饭放入僧人的钵中，随后与众人分享餐食。留意同一餐的两个角度：来访者如何布施，以及受供者如何看待食物。','The monastery’s day-visit guide describes placing rice in the monks’ bowls and sharing the meal with other visitors. Consider the same meal from two viewpoints: the person offering food and the person receiving it.')} <a href="#source-bswa-bodhinyana-day">${t('寺方日访说明','The monastery’s day-visit guide')}</a></p>
<p><a data-bodhinyana-read href="${href}">${t('对读《一切漏经》的受食段','Read the reflection on receiving food in MN 2')}</a></p>
<a href="#bodhinyana-hall">${t('继续到禅堂','Continue to the meditation hall')}</a></section>
<section id="bodhinyana-hall" tabindex="-1"><h3>${t('禅堂与林间僧舍','The hall and the forest lodgings')}</h3>
<p>${t('寺方欢迎访客饭后在主要公共区域散步并进入禅堂。林间住处留给僧众静修，文字导览在公共区域结束。计划留宿者可查寺方另设的住宿说明。','After the meal, the monastery welcomes visitors to walk in the main area and visit the meditation hall. The forest residences are set aside for the monks. The guide ends in the public area. Overnight guests can consult the separate staying instructions.')}
<a href="#source-bswa-bodhinyana-stay">${t('寺方住宿说明','Guest information')}</a></p><a href="#site-title">${t('返回菩提林寺档案','Return to the Bodhinyana archive')}</a></section></section>`;
}
export function bodhinyanaPassage(t,back){
  return `<article><h2 id="bodhinyana-reading" tabindex="-1">${t('如理思惟而受食 · 巴利《中部》第 2 经','Reflecting on the use of food · Majjhima Nikāya 2')}</h2>
<p>Sabbāsavasutta · MN 2.14.1–2</p>
<blockquote lang="pi"><p data-segment="mn2:14.1">Paṭisaṅkhā yoniso piṇḍapātaṁ paṭisevati:</p>
<p data-segment="mn2:14.2">‘neva davāya, na madāya, na maṇḍanāya, na vibhūsanāya, yāvadeva imassa kāyassa ṭhitiyā yāpanāya, vihiṁsūparatiyā, brahmacariyānuggahāya, iti purāṇañca vedanaṁ paṭihaṅkhāmi navañca vedanaṁ na uppādessāmi, yātrā ca me bhavissati anavajjatā ca phāsuvihāro ca’.</p></blockquote>
<p>${t('这段经文从受供者的角度说，应审慎思量食物如何维持身体、减轻不适、支持修行。上文寺方记录的是布施者参加供斋的过程；此处另选经文来对读。','The speaker reflects on accepting food to sustain the body, relieve discomfort and support practice. Read this reflection in the recipient’s voice alongside the monastery’s account of visitors offering food.')}</p>
<p><a href="${edition}" target="_blank" rel="noopener">${t('核对固定版本的巴利经文','Check the pinned Pāli edition')}</a> · <a href="https://suttacentral.net/mn2/en/sujato#14.1" target="_blank" rel="noopener">${t('阅读苏加托英译','Read Bhikkhu Sujato’s translation')}</a></p>
<a data-bodhinyana-return href="${back}#bodhinyana-meal">${t('返回供斋观察点','Return to the meal offering')}</a></article>`;
}
