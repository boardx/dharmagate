export const practicePaths = [
  { id:'read-citation', preference:'我想核对一句经文的出处', title:'从经文读到出处', goal:'找出一句话的原文位置。', minutes:'约 5 分钟',
    source:'/canon/zh', action:'查看中文经律论', understand:'选一部经，查看卷次、译者和版本。',
    activity:'读一小段，点行首的引用标记，试着用同一位置再找到它。',
    reflection:'下次转述这段话时，你会保留哪一项出处？', scope:'用于练习查证原文。解释有疑问时，可先保留问题。' },
  { id:'quiet-pause', preference:'我想试一次短暂的停顿', title:'安排一次安静的停顿', goal:'为日常活动选一个可以暂停的时刻。', minutes:'约 3 分钟',
    source:'/practice/timer', action:'查看静坐计时', understand:'看一看准备时间和结束提示，选一个自己舒适的时长。',
    activity:'可以只了解计时工具，也可以自行开始、暂停或结束一次计时。',
    reflection:'今天哪件事开始前，你愿意给自己留一个停顿？', scope:'适用于自愿的短暂停顿。感到不适时可直接结束。若困扰持续影响睡眠或日常生活，可以向信任的人或专业人员求助。' },
  { id:'image-and-commentary', preference:'我想对照原件影像', title:'分辨影像和释文', goal:'分清原件影像、机构说明和自己的理解。', minutes:'约 5 分钟',
    source:'/canon/originals', action:'查看原本影像', understand:'选一项影像，找到收藏机构及其使用条件。',
    activity:'观察一处版面，分开说出自己看见的细节和需要借助说明才能推断的内容。',
    reflection:'下次分享一张资料图片前，你会先核对什么？', scope:'用于练习观察与归属判断。查看资料不等于获得转载许可。' },
];

export const pathFeedbackChoices=Object.freeze({helpful:'有所帮助',unsure:'还不确定',unsuitable:'不适合我'});

export const practiceSupport = Object.freeze({
  title:'练习时感到很难受怎么办？',
  guidance:'你可以现在结束练习，也可以跳过反馈。如果困扰持续影响睡眠、饮食或日常生活，可以向信任的人或医疗、心理专业人员求助。'
});
