import {checkTempleArchive} from './check-temple-archive.mjs';
const [xml,out]=process.argv.slice(2);
await checkTempleArchive(xml,out,{site:'DG-20',slug:'labrang',coordinate:'35.19391, 102.50704',mapURL:'https://mapcarta.com/W403020658',stops:[['colleges','0848c07','www.gsdfszw.org.cn'],['slope','0848c15','www.gsdfszw.org.cn']]});
