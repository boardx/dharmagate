// Mounted only by the local moderated recorder, in the visitor's own browser.
function participantControls({lang, receipt, origin}) {
  if (window !== window.top || location.origin !== origin) return;
  document.addEventListener('DOMContentLoaded', () => {
    const en = lang === 'en';
    const panel = document.createElement('details');
    const label = document.createElement('summary');
    label.textContent = en ? 'First-visit recording' : '首访记录';
    panel.append(label);
    let previousSite = null;
    document.addEventListener('focusin', event => {
      if (!panel.contains(event.target)) previousSite = window.firstArrivalPosition().focusedSite;
    });
    const status = document.createElement('output');
    status.setAttribute('role', 'status');
    for (const [kind, zh, english] of [['help', '此处需要帮助', 'I need help here'],
      ['lost', '我在此处迷路', 'I am lost here'], ['withdraw', '撤回并删除本次记录', 'Withdraw and delete this recording']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = en ? english : zh;
      button.onclick = async () => {
        if (kind === 'withdraw' && !window.confirm(en ? 'Delete this entire visit record?' : '删除本次首访的全部记录？')) return;
        const position = window.firstArrivalPosition();
        position.focusedSite ??= previousSite;
        await window.participantAction(kind, {...position, epochMs: performance.timeOrigin + performance.now()});
        status.textContent = en ? 'Recorded.' : '已记录。';
      };
      panel.append(button);
    }
    const receiptText = document.createElement('p');
    receiptText.textContent = (en ? 'Save your code to request deletion after the visit: ' : '保存此码，会话结束后可凭码请求删除：') + receipt;
    panel.append(status, receiptText);
    document.body.prepend(panel);
  });
}

function consentPage(lang) {
  const en = lang === 'en';
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><meta charset="utf-8"><title>${en ? 'First visit' : '首访记录'}</title>
<main><h1>${en ? 'Record this first visit?' : '是否记录这次首访？'}</h1><p>${en ?
    'The local observer records your scene, steps, elapsed time, help requests and where you lose your way. Use First-visit recording on any step to withdraw and delete your record before the session ends, or save the code in that panel to request deletion later.' :
    '本地观察员记录你的场景、步骤、用时、求助与迷路位置。会话结束前可在任一步骤打开“首访记录”，撤回并删除本次记录，也可保存其中的撤回码以便会话后删除。'}</p>
<button id="agree">${en ? 'Agree and begin' : '同意并开始'}</button>
<button id="decline">${en ? 'Decline' : '不参加'}</button></main></html>`;
}
module.exports = {participantControls, consentPage};
