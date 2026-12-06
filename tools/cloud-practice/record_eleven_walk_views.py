"""Compare first-person viewports on named local versions. The phone profile is Chromium emulation."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
import shutil
import subprocess
from playwright.sync_api import expect, sync_playwright

SITES=['DG-01','DG-23','DG-24','DG-25','DG-28','DG-30','DG-52','DG-57','DG-59','DG-61','DG-71']
LANDMARK_AT_END={'DG-23'}
PROFILES={'desktop':(960,740),'touch':(390,750)}


def pose(canvas):
    return canvas.evaluate('c=>Object.fromEntries(["x","z","ground","eye","yaw","pitch","stop"].map(k=>[k,c.dataset[k]]))')


def record(context,base,profile,site,folder):
    p=context.new_page()
    try:
        p.goto(base+'/monastery/earth?lang=en&q='+site)
        p.locator('#'+site+' [data-site-primary]').click()
        start=p.locator('#campus-start')
        start.tap() if profile=='touch' else start.click()
        c=p.locator('#campus-canvas');expect(c).to_be_visible()
        folder.mkdir(parents=True,exist_ok=True)
        views={}
        def snap(key):
            name=key+'.jpg'
            raw=c.screenshot(path=folder/name,type='jpeg',quality=86,animations='disabled')
            views[key]={'pose':pose(c),'file':name,'sha256':hashlib.sha256(raw).hexdigest()}
        snap('start')
        before=pose(c);c.focus()
        if profile=='touch':
            key=p.locator('[data-action=forward]').first
            key.scroll_into_view_if_needed();r=key.bounding_box()
            if not r:raise AssertionError('Missing forward touch control')
            cdp=context.new_cdp_session(p)
            cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':r['x']+r['width']/2,'y':r['y']+r['height']/2}]})
        else:p.keyboard.down('w')
        try:
            p.wait_for_function("v=>{const d=document.querySelector('#campus-canvas').dataset;return Math.hypot(d.x-v.x,d.z-v.z)>.18}",arg=before,timeout=15000)
        finally:
            if profile=='touch':
                cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});cdp.detach()
            else:p.keyboard.up('w')
        motion={'input':'touch-forward' if profile=='touch' else 'keyboard-w','from':before,'to':pose(c)}
        stops=['temple-3','m9-court','gallery','cell','temple-14'] if site=='DG-28' else ['visit-0','visit-1']
        for index,stop in enumerate(stops):
            btn=p.locator('#visit-next');btn.tap() if profile=='touch' else btn.click()
            expect(c).to_have_attribute('data-stop',stop)
            if site=='DG-28' and stop in ('temple-3','m9-court','cell','temple-14'):snap(stop)
            if site!='DG-28':
                if index==1:snap('observation')
                if (index==0 and site not in LANDMARK_AT_END) or (index==1 and site in LANDMARK_AT_END):
                    # Look along the building edge at Dharma Drum and up toward the tower at Bodh Gaya.
                    if site in ('DG-25','DG-23'):
                        c.scroll_into_view_if_needed();r=c.bounding_box()
                        x=r['x']+r['width']*.75;y=r['y']+r['height']*.52
                        dx=-240 if site=='DG-23' else 0;dy=-62 if site=='DG-25' else 0
                        p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+dx,y+dy,steps=3);p.mouse.up()
                    snap('landmark')
        return {'site':site,'walkUrl':p.url.split(base,1)[-1],'profile':profile,'viewport':PROFILES[profile],
                'inputSegment':motion,'frames':views}
    finally:p.close()


def run(args):
    root=args.root.resolve();out=args.output.resolve();out.mkdir(parents=True,exist_ok=True)
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=root,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'PORT':'0','HOST':'127.0.0.1'})
    try:
        address=urlsplit(json.loads(server.stdout.readline())['preview']);base=f'{address.scheme}://{address.netloc}'
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            for profile in args.profiles:
                width,height=PROFILES[profile]
                ctx=browser.new_context(viewport={'width':width,'height':height},has_touch=profile=='touch',device_scale_factor=1,reduced_motion='reduce')
                for site in args.sites:
                    folder=out/profile/site
                    if args.resume and (folder/'record.json').is_file():continue
                    row=record(ctx,base,profile,site,folder)
                    row['browser']=browser.version;(folder/'record.json').write_text(json.dumps(row,indent=2)+'\n')
                    print(profile,site,flush=True)
                ctx.close()
            browser.close()
    finally:server.terminate();server.wait()


GAPS={
 'DG-01':'本组采山麓入口；山道实测高程、三寺建筑立面与图像复用许可分别待补。',
 'DG-23':'约207米为开发路线目标，建筑界面与步道逐桩高程仍需测绘。',
 'DG-24':'馆方的走廊长度和建筑高度可查；样段内塔体间距与各塔立面仍为示意。',
 'DG-25':'WHC与ASI分别列主寺50米和55米；统一量测端点、树围及园内路线仍待核。',
 'DG-28':'古校园各期建筑的测绘完整度不同；M9室内用途、屋面及现代参观通道需分别核对。',
 'DG-30':'中心海拔和耶喜纪念塔高度各有来源；林径折线、坡度和学习区建筑外形为示意。',
 'DG-52':'根本大塔与广场关系有寺方资料；步行轴和塔前地面、塔宽及立面细节仍需实测。',
 'DG-57':'国师殿高度有测绘研究，雨花阁、天王门和大雄宝殿高度及桥面高程待核。',
 'DG-59':'戒坛和舍利塔已有文献尺寸；院门、殿堂屋顶以及院间高差仍需测绘。',
 'DG-61':'仅采下村田缘路线；三村官方地图和访问说明各有范围，田缘和林边的路径未作测绘。',
 'DG-71':'约421米指数字谷地步道；实地地形、林间观察位置与现场通行应以寺方资料核对。',
}


def compare(args):
    from PIL import Image
    import html
    out=args.output.resolve();root=args.root.resolve();tags=args.compare
    locations=subprocess.check_output(['node','--input-type=module','-e',"""
      import {sites} from './apps/web/src/earth/site-directory-data.mjs';
      import {siteSources} from './apps/web/src/earth/site-evidence.mjs';
      import {routeEvidence} from './apps/web/src/earth/route-evidence.mjs';
      console.log(JSON.stringify(Object.fromEntries(sites.map(s=>{
        const e=routeEvidence(s.id);return [s.id,{name:s.name,geometry:e?.localGeometry,
          orientation:e?.orientation,source:siteSources[s.id]?.find(a=>a.id===e?.sourceId)}];}))));
    """],cwd=root,text=True)
    info=json.loads(locations);index={};baseline=root/'tools/cloud-practice/baselines'
    walks=out/'walks';walks.mkdir(exist_ok=True,parents=True)
    for site in SITES:
        sources=[baseline/'ten-index-r59/prior-walks'/(site+'.json')] if site!='DG-28' else [
          baseline/'nalanda-route-r61'/('rechecked-'+p+'.json') for p in ['desktop','touch']]
        section={**info[site],'gap':GAPS[site],'completed':['正常入口进入地面相机','真实输入前进','固定观察点同机位对照','关联已有连续实走轨迹'],'continuousRouteEvidence':[],'profiles':{}}
        for path in sources:
            target=walks/(site+'-'+path.name) if site=='DG-28' else walks/path.name
            shutil.copyfile(path,target)
            section['continuousRouteEvidence'].append({'path':str(target.relative_to(out)),
                'sourceFile':str(path.relative_to(root)),'sha256':hashlib.sha256(target.read_bytes()).hexdigest()})
        for profile in PROFILES:
            rows=[json.loads((out/t/profile/site/'record.json').read_text()) for t in tags]
            assert rows[0]['frames'].keys()==rows[1]['frames'].keys(),site
            unique={tuple(v['pose'][k] for k in ('x','z','yaw','pitch')) for v in rows[0]['frames'].values()}
            assert len(unique)==len(rows[0]['frames']),(site,profile,'duplicate camera')
            assert all(tuple(row['viewport'])==PROFILES[profile] for row in rows),(site,profile,'viewport size')
            frames={}
            for key,before in rows[0]['frames'].items():
                after=rows[1]['frames'][key]
                assert before['pose']==after['pose'],(site,profile,key,before['pose'],after['pose'])
                pair=[]
                for tag,item in zip(tags,[before,after]):
                    frame=out/tag/profile/site/item['file']
                    assert hashlib.sha256(frame.read_bytes()).hexdigest()==item['sha256']
                    with Image.open(frame) as im:
                        assert len(im.resize((64,40)).getcolors(4096))>12,(site,key,'flat frame')
                        pair.append({'path':str(frame.relative_to(out)),'sha256':item['sha256'],'pixels':list(im.size)})
                frames[key]={'pose':before['pose'],'pair':pair}
            section['profiles'][profile]={'viewport':rows[0]['viewport'],'frames':frames,
                'inputSegments':{t:r['inputSegment'] for t,r in zip(tags,rows)}}
        index[site]=section
    fingerprints={}
    for tag,tree in zip(tags,args.source_roots or []):
        earth=tree/'apps/web/src/earth'
        names={'first-visit.mjs','nalanda-campus-model.mjs','nalanda-campus-page.mjs','nalanda-campus-client.mjs','walk-navigation.mjs'}
        names.update(row['geometry'] for row in index.values() if row.get('geometry'))
        fingerprints[tag]={name:hashlib.sha256((earth/name).read_bytes()).hexdigest() for name in sorted(names)}
    (out/'comparison.json').write_text(json.dumps({'versions':tags,'sourceFingerprints':fingerprints,'sites':index},ensure_ascii=False,indent=2)+'\n')
    body=['<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>十一站步行机位对照</title>',
      '<style>body{max-width:66rem;margin:auto;padding:1rem;font:1rem/1.6 system-ui;color:#263c34}img{max-width:100%;height:auto}td,th{padding:.35rem;text-align:left}table{width:100%;table-layout:fixed}td{vertical-align:top}a{color:#21563b}</style>',
      '<h1>十一站步行机位对照</h1><p>同一尺寸、同一模型位置和朝向分别记录 '+html.escape(tags[0])+' 与 '+html.escape(tags[1])+'。两个版本均已有可行走模型。桌面使用键盘，手机尺寸使用 Chromium 触屏模拟，未测物理手机。个别地标用指针拖动统一朝向。逐站关联既有连续实走轨迹，本轮另记短程输入与固定观察点跳转。峨眉采集山麓片区。定位、坡度和建筑测绘以各站出处为准。</p>',
      '<nav>'+' · '.join('<a href="#'+s+'">'+s+'</a>' for s in SITES)+'</nav>']
    for site,row in index.items():
        body.extend(['<h2 id="'+site+'">'+site+' · '+html.escape(row['name'])+'</h2>',
          '<p>'+html.escape(row['orientation'][0])+'</p><p>'+html.escape(row['gap'])+' <a href="'+html.escape(row['source']['href'],quote=True)+'">地点出处</a></p>',
          '<p>实际路线 '+ ' · '.join('<a href="'+r['path']+'">'+r['path'].split('/')[-1]+'</a>' for r in row['continuousRouteEvidence'])+'</p>'])
        for profile,coverage in row['profiles'].items():
            body.append('<details><summary>'+('桌面' if profile=='desktop' else '手机尺寸触屏模拟')+'</summary><table><tr><th>机位</th><th>'+tags[0]+'</th><th>'+tags[1]+'</th></tr>')
            for key,frame in coverage['frames'].items():
                body.append('<tr><th>'+key+'</th>'+''.join('<td><a href="'+p['path']+'"><img loading="lazy" src="'+p['path']+'" alt="'+site+' '+profile+' '+key+' '+version+'"></a></td>' for version,p in zip(tags,frame['pair']))+'</tr>')
            body.append('</table></details>')
    (out/'index.html').write_text(''.join(body)+'</html>')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('root',type=Path);parser.add_argument('output',type=Path)
    parser.add_argument('--profiles',nargs='+',choices=PROFILES,default=list(PROFILES));parser.add_argument('--sites',nargs='+',choices=SITES,default=SITES)
    parser.add_argument('--resume',action='store_true',help='Skip previously completed station records')
    parser.add_argument('--compare',nargs=2,metavar=('BEFORE','AFTER'),help='Compare version directories already present under output')
    parser.add_argument('--source-roots',type=Path,nargs=2,help='Frozen source trees corresponding to --compare versions')
    args=parser.parse_args()
    if args.compare:compare(args)
    else:run(args)
