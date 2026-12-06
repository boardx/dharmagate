/** Queue browsing uses the existing authorized task API, never a new data source. */
export function mountOperationsQueue({document,fetch}) {
  const list = document.querySelector('#task-list');
  const form = document.querySelector('#task-filter');
  const filter = document.querySelector('#task-status-filter');
  const more = document.querySelector('#more-tasks');
  const status = document.querySelector('#operation-status');
  if (!list || !form || !filter || !more || !status) return;

  const labels = {open:'待处理',triaged:'已受理',resolved:'已纠正',rejected:'已驳回'};
  let generation = 0;
  let activeStatus = '';
  let seen = new Set();

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = String(text);
    return node;
  }

  function appendTask(task) {
    if (seen.has(task.id)) return;
    seen.add(task.id);
    const article = element('article');
    article.dataset.task = task.id;
    const badge = element('span', task.institution && task.status==='resolved'?'机构接入已审核':labels[task.status] || task.status);
    badge.className = 'badge';
    const evidence = element('small', '修订 '+task.revision+' · '+task.evidence.versionId+' · '+task.evidence.locator);
    const metadata = element('p');
    metadata.append(evidence);
    const open = element('button', '查看与处理');
    open.type = 'button';
    open.dataset.open = task.id;
    article.append(badge, element('h3', task.title), element('p', task.description.slice(0,240)), metadata, open);
    if(task.institution){
      const states={due:'已到复审日',rights_changed:'权利变更，需复审',unavailable:'权利状态有待核对',current:'权利记录已核对'};
      article.append(element('p',task.institution.name+' · 复审日 '+task.institution.reviewOn+' '+(states[task.institutionReviewState]||'')));
    }
    list.append(article);
  }

  async function load(reset) {
    const ticket = ++generation;
    const selected = reset ? filter.value : activeStatus;
    const offset = reset ? 0 : Number(more.dataset.offset);
    if (!['','open','triaged','resolved','rejected'].includes(selected) || !Number.isSafeInteger(offset) || offset < 0 || offset > 10000) return;
    more.disabled = true;
    status.textContent = '正在读取任务列表…';
    try {
      const query = new URLSearchParams({offset:String(offset)});
      if (selected) query.set('status',selected);
      const response = await fetch('/api/operations/tasks?'+query, {credentials:'same-origin',cache:'no-store',redirect:'error'});
      if (ticket !== generation) return;
      if (!response.ok) {
        if ([401,403].includes(response.status)) {
          document.dispatchEvent(new Event('dg-operations-access-changed'));
          list.replaceChildren();
          seen = new Set();
          more.hidden = true;
        }
        status.textContent = response.status === 401 ? '会话已失效，请重新登录。' : response.status === 403 ? '当前账户没有读取任务的权限。' : '列表暂时不可用，请稍后刷新。';
        return;
      }
      const result = await response.json();
      if (ticket !== generation) return;
      if (!Array.isArray(result.items) || typeof result.hasMore !== 'boolean') throw Error('INVALID_LIST');
      if (reset) {
        activeStatus = selected;
        list.replaceChildren();
        seen = new Set();
      }
      for (const task of result.items) appendTask(task);
      if (!seen.size) list.append(element('p','当前筛选下没有可见任务。'));
      more.dataset.offset = String(offset + 25);
      more.hidden = !result.hasMore;
      status.textContent = (activeStatus ? labels[activeStatus] : '全部状态')+' · 已显示 '+seen.size+' 条任务。';
    } catch {
      if (ticket === generation) status.textContent = '读取未完成，未确认新的列表结果。请刷新核对。';
    } finally {
      if (ticket === generation) more.disabled = false;
    }
  }

  document.addEventListener('dg-operations-access-changed', () => {
    generation++;
    seen = new Set();
    more.disabled = false;
    more.hidden = true;
    list.replaceChildren();
  });
  for (const article of list.querySelectorAll('article[data-task]')) seen.add(article.dataset.task);
  form.addEventListener('submit', event => {
    event.preventDefault();
    load(true);
  });
  more.addEventListener('click', () => load(false));
}
