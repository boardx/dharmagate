import measurements from './capacity-evidence.json' with {type:'json'};

export const capacityPath='/monastery/earth/capacity';
export const capacityEvidencePath=capacityPath+'/evidence.json';
export function capacityPage(url){
  const en=url.searchParams.get('lang')==='en',lang=en?'en':'zh',other=en?'zh':'en',t=(zh,english)=>en?english:zh;
  const room=measurements.roomMeasurement,start=measurements.startupMeasurement,network=start.network;
  const roomRows=room.runs.map(s=>`<tr><th scope="row">${s.connections}</th><td>${s.rooms} × ${s.roomSize}</td><td>${s.received}</td><td>${s.missing}</td><td>${s.p95Ms}</td></tr>`).join('');
  const profileRows=start.profiles.map(s=>`<tr><th scope="row">${s.name==='desktop'?t('桌面','Desktop'):t('Pixel 7 模拟','Emulated Pixel 7')}</th><td>${s.repetitions}</td><td>${s.selectableMs}</td><td>${s.movingMs}</td></tr>`).join('');
  return `<!doctype html><html lang="${en?'en':'zh-CN'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t('地图性能与同游容量','Map performance and room capacity')}</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f5f2e9;color:#203a30;font:1rem/1.6 system-ui,sans-serif}main{max-width:48rem;margin:auto;padding:1.5rem 1rem}nav{display:flex;gap:1rem;flex-wrap:wrap}a{color:inherit}a:focus-visible{outline:3px solid #745810}table{width:100%;border-collapse:collapse;margin-block:1rem;table-layout:fixed}th,td{text-align:start;border-bottom:1px solid #908e84;padding:.35rem;overflow-wrap:anywhere}caption{text-align:start;font-weight:bold}h1,h2{line-height:1.25}</style>
<main><nav aria-label="${t('导航','Navigation')}"><a href="/monastery/earth?lang=${lang}&amp;view=text">${t('返回道场目录','Back to the site directory')}</a>
<a lang="${other}" hreflang="${other}" href="${capacityPath}?lang=${other}">${t('English','中文')}</a></nav>
<h1>${t('地图性能与同游容量','Map performance and room capacity')}</h1>
<h2>${t('本地实测','Local measurements')}</h2>
<p>${t('同游测试在一台机器上通过回环网络建立 WebSocket 连接，实际执行入房、满房转入另一房、换房和重连。','The room test opened WebSocket connections over loopback on one machine. Clients joined, moved to an alternative when full, switched rooms and reconnected.')}</p>
<table><caption>${t('同游消息投递','Room message delivery')} · ${room.measuredAt.slice(0,10)} UTC</caption><thead><tr>${[t('连接','Sockets'),t('房数 × 每房人数','Rooms × people'),t('收到','Received'),t('丢失','Missing'),'p95 (ms)'].map(v=>'<th scope="col">'+v+'</th>').join('')}</tr></thead><tbody>${roomRows}</tbody></table>
<p>${t('p95 从客户端发出消息计至收到可核对的回执，含发送者收到的回显。','Delivery p95 measures client send to verified receipt, including the sender’s echo.')}</p>
<table><caption>${t('R22 开发版冷启动中位数','R22 development build cold-start medians')}</caption><thead><tr>${[t('设备配置','Profile'),t('次数','Runs'),t('目录可选 (ms)','Directory ready (ms)'),t('步行首次移动 (ms)','First movement (ms)')].map(v=>'<th scope="col">'+v+'</th>').join('')}</tr></thead><tbody>${profileRows}</tbody></table>
<p>${t('目录指标记录首项可点击的时间。步行指标记录 DG-23 页面导航到操作后画面首次移动，含自动操作耗时。','Directory readiness ends when its first result becomes clickable. First movement runs from navigation to DG-23 until camera movement after input, including automation overhead.')}</p>
<h2>${t('这些结果的适用范围','Where these results apply')}</h2>
<p>${t('房间数据适用于所测开发房间服务及短时负载。启动数据来自同一台 Linux 主机的 Chromium 桌面与触屏模拟，禁用 HTTP 缓存。','Room results cover the measured development service and short workload. Startup was measured in desktop and touch-emulated Chromium on the same Linux host with the HTTP cache disabled.')}
${t('网络延迟','Network latency')} ${network.latencyMs} ms · ${t('下行','download')} ${network.downloadBytesS} B/s · ${t('上行','upload')} ${network.uploadBytesS} B/s · ${t('CPU 降速','CPU slowdown')} ${network.cpuSlowdown}×。</p>
<h2>${t('正式容量待验证','Production capacity remains unmeasured')}</h2>
<p>${t('正式网关、账户配额、持续负载、实机与公网延迟尚待测量。当前没有可承诺的全站并发人数或生产延迟。','Production gateway limits, account quotas, sustained load, physical phones and public-network latency still need measurement. Site-wide concurrent capacity and production latency remain unknown.')}</p>
<a href="${capacityEvidencePath}">${t('查看测量数据及来源文件指纹（JSON）','View measurement data and source file hashes (JSON)')}</a></main></html>`;
}
export const capacityEvidence=()=>JSON.stringify(measurements);
