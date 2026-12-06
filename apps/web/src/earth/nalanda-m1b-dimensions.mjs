export const m1bDimensions=[
  {part:'building',name:['僧院整体','Whole monastery'],shortFeet:71,longFeet:100,
    source:'https://whc.unesco.org/uploads/nominations/1502.pdf',citation:['印度申遗档案，第 2 章，Site no. 1B','Indian nomination dossier, ch. 2, Site no. 1B']},
  {part:'court',name:['露天院心','Open court'],shortFeet:15,longFeet:26,
    source:'https://indike.org/pramana/inp.archaeology.asi-ar.1922-23.c4.s5.t1.17',citation:['印度考古调查局 1922–23 年报，第 17 段','ASI Annual Report 1922–23, paragraph 17']}
];

export function renderM1bDimensions(lang){
  const n=Number(lang==='en'),t=(zh,en)=>n?en:zh;
  const rows=m1bDimensions.map(({part,name,shortFeet,longFeet,source,citation})=>
    '<tr data-measured-part="'+part+'"><th scope="row">'+name[n]+'</th><td>'+shortFeet+' × '+longFeet+
    '</td><td>'+(longFeet/shortFeet).toFixed(3)+'</td><td><a href="'+source+'">'+citation[n]+'</a></td></tr>').join('');
  return '<section id="m1b-proportions"><h3>'+t('M1B 整院与院心尺寸','M1B building and courtyard dimensions')+'</h3>'+
    '<table><thead><tr><th scope="col">'+t('范围','Part')+'</th><th scope="col">'+t('短边 × 长边（英尺）','Short × long (feet)')+
    '</th><th scope="col">'+t('长短比','Long / short')+'</th><th scope="col">'+t('来源','Source')+'</th></tr></thead><tbody>'+rows+'</tbody></table>'+
    '<p>'+t('申遗档案记载僧院整体尺寸；发掘年报将院心的 26 英尺指为南北、15 英尺指为东西。资料未给出两者的相对偏移、逐角坐标或门址测点。','The dossier measures the whole monastery. The excavation report places the 26-foot court dimension north–south and the 15-foot one east–west. The offset between the two, geographic corner coordinates and measured gate positions remain unknown.')+'</p></section>';
}
