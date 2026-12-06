export const regions = new Map([
  ['asia', ['亚洲', 'Asia']], ['europe', ['欧洲', 'Europe']],
  ['north-america', ['北美洲', 'North America']], ['south-america', ['南美洲', 'South America']],
  ['oceania', ['大洋洲', 'Oceania']], ['africa', ['非洲', 'Africa']],
]);
export const contentTypes = new Map([
  ['guide', ['有文字导览', 'Text guides']], ['directory', ['地点档案', 'Directory entries only']],
]);
export const walkStatuses = new Map([
  ['available', ['有可用漫游入口', 'Available walk']], ['unknown', ['漫游入口待核', 'Walk unconfirmed']],
]);
export const ranks = new Map([['top10', ['前十道场', 'Top ten sites']]]);
export function directoryFilters(url) {
  function one(key) {
    const values = url.searchParams.getAll(key);
    return values.length === 1 ? values[0].trim() : '';
  }
  return {
    q: one('q').slice(0, 120),
    region: regions.has(one('region')) ? one('region') : '',
    content: contentTypes.has(one('content')) ? one('content') : '',
    walk: walkStatuses.has(one('walk')) ? one('walk') : '',
    rank: ranks.has(one('rank')) ? one('rank') : '',
  };
}
