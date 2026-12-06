const needs = new Map([
  ['none', ['当前设置足够', 'The current setup was sufficient']],
  ['space', ['另一个活动空间', 'A second activity space']],
  ['separate', ['分成小房间', 'Separate breakout rooms']],
  ['voice', ['语音交流', 'Voice conversation']],
]);

export function validSessionNeed(value) {
  return value === '' || needs.has(value);
}

export function sessionNeedField(row, subject, lang) {
  const en = lang === 'en';
  const current = row.sessionNeeds?.find(entry => entry.subject === subject)?.need ?? '';
  const options = [['', ['跳过或撤回', 'Skip or withdraw']], ...needs];
  return '<p>' + (en
    ? 'If you attended, you may share one preference. The host sees counts for this small event. You can change or withdraw your answer.'
    : '如参加了本场活动，可自愿提供一项意见。主持可查看这场小型活动各项的人数，你可以修改或撤回。') +
    '</p><label>' + (en ? 'Which option would have helped you most?' : '哪一项最能满足你本场的需要？') +
    ' <select name="need">' + options.map(([key, labels]) =>
      '<option value="' + key + '"' + (key === current ? ' selected' : '') + '>' + labels[Number(en)] + '</option>'
    ).join('') + '</select></label>';
}

export function sessionNeedCounts(row) {
  const counts = Object.fromEntries([...needs.keys()].map(key => [key, 0]));
  for (const {need} of row.sessionNeeds ?? []) if (needs.has(need)) counts[need]++;
  return counts;
}

export function sessionNeedReport(row, lang) {
  const en = lang === 'en';
  const counts = sessionNeedCounts(row);
  return '<section><h3>' + (en ? 'Preferences shared for this session' : '本场自愿提供的需求意见') +
    '</h3><ul>' + [...needs].map(([key, labels]) =>
      '<li>' + labels[Number(en)] + ' · ' + counts[key] + '</li>'
    ).join('') + '</ul><p>' + (en
      ? 'Review these responses alongside interviews and this session’s figures before choosing one option to test.'
      : '请结合访谈和本场活动数据评估这些意见，每次只选择一项进行验证。') + '</p></section>';
}

export const validExperiment = value => needs.has(value) && value !== 'none';

export async function experimentControls(row, lang, form) {
  const en = lang === 'en';
  const t = (zh, english) => en ? english : zh;
  const current = row.experiment?.option;
  const options = [...needs].filter(([key]) => validExperiment(key));
  const field = '<label>' + t('下一项待验证的选择', 'Next option to test') +
    ' <select name="need" required><option value="">' + t('请选择', 'Choose one') + '</option>' +
    options.map(([key, labels]) => '<option value="' + key + '"' + (key === current ? ' selected' : '') +
      '>' + labels[Number(en)] + '</option>').join('') + '</select></label>' +
    '<label><input type="checkbox" name="basis" value="reviewed" required> ' +
    t('我已对照访谈与本场数据。', 'I reviewed the interviews and this session’s figures.') + '</label>';
  const recorded = validExperiment(current) ? '<p>' + t('当前待验证项：', 'Current option to test: ') +
    needs.get(current)[Number(en)] + '</p>' : '';
  let basis = '';
  if (recorded && Number.isSafeInteger(row.experiment.reviewedRevision) && row.experiment.reviewedRevision >= 0) {
    const {reviewedRevision, at} = row.experiment;
    const time = new Date(Number.isSafeInteger(at) ? at : NaN);
    basis = '<p>' + t('选择时核对的场次修订：', 'Event revision reviewed: ') + reviewedRevision +
      (Number.isFinite(time.getTime()) ? ' · ' + time.toISOString() : '') + '</p>';
    // The first revision after the reviewed one is the choice itself.
    if (row.revision > reviewedRevision + 1) {
      basis += '<p>' + t('本场记录已有更新。可重新核对意见与数据，再确认、改选或撤回验证项。',
        'The event record has changed since this choice. Review the current responses and figures before confirming, changing or withdrawing it.') + '</p>';
    }
  }
  return '<section><h3>' + t('主持选择的验证项', 'Host’s experiment choice') + '</h3>' + recorded + basis +
    await form('choose-experiment', field, t('记录单项选择', 'Record one choice')) +
    (recorded ? await form('clear-experiment', '', t('撤回选择', 'Withdraw choice')) : '') + '</section>';
}
