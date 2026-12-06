export const waymarksAdmin='/admin/waymarks';
export const waymarksBase='/community/waymarks';
export const contributionPath=waymarksBase+'/submit';
export const reviewPath=waymarksAdmin+'/submissions';
export const isWaymarkRoute=path=>path===contributionPath || path===reviewPath || path===waymarksAdmin || path===waymarksBase || /^\/community\/waymarks\/DG-\d{2}$/.test(path);
