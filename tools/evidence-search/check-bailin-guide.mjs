import {checkTempleArchive} from './check-temple-archive.mjs';
const [xml,out]=process.argv.slice(2);
await checkTempleArchive(xml,out,{site:'DG-13',slug:'bailin',coordinate:'37.74825, 114.77835',mapURL:'https://mapcarta.com/W564844526',stops:[['pagoda','0848c07','www.zhaoxian.gov.cn'],['hall','0848c15','www.bailinsi.net']]});
