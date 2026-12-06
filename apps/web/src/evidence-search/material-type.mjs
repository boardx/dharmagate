// Assigned by the admitted source catalogue. Missing metadata remains unclassified.
export const materialTypes=Object.freeze({canon:'经典原文',commentary:'讲解',research:'研究资料','human-translation':'人工译文','machine-translation':'机器译文','ai-guide':'AI 导读'});
export function materialTypeLabel(value){return Object.hasOwn(materialTypes,value)?materialTypes[value]:'资料类型待核';}
