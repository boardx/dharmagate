export const guideEditor='/guides/editor';
export const guideReview='/admin/guides';
export const guidePublic='/community/guides/';
export const isGuideRoute=path=>[guideEditor,guideReview].includes(path)||/^\/community\/guides\/guide-[a-f0-9]{64}$/.test(path);
