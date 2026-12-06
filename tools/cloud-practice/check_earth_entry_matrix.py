"""Replay normal links from the branded room host through the Earth directory, walks and host application."""
import argparse
from contextlib import ExitStack
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright

ROOT=Path(__file__).resolve().parents[2]
CASES=[('zh',False,['DG-01','DG-25','DG-59']),('en',True,['DG-23','DG-30','DG-61']),
       ('en',False,['DG-24','DG-52','DG-28']),('zh',True,['DG-57','DG-71'])]
IDS=[f'DG-{x:02}' for x in range(1,82)]


def run(ws,output,prior=None,case_index=None):
    with ExitStack() as stack:
        server=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,'-'],cwd=prior or ROOT,
            env={**os.environ,'DG_HOME_BRAND_ENTRY':'1','DG_FIXED_ROOM_ADMISSION':'main-site'},stdout=subprocess.PIPE,text=True)
        stack.callback(server.stdout.close);stack.callback(server.wait);stack.callback(server.terminate)
        origin=json.loads(server.stdout.readline())['origin']
        pw=stack.enter_context(sync_playwright())
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        stack.callback(browser.close)
        results=[]
        selected=CASES if case_index is None else [CASES[case_index]]
        for lang,touch,sites in selected:
            ctx=browser.new_context(viewport={'width':390 if touch else 840,'height':720},
                is_mobile=touch,has_touch=touch,reduced_motion='reduce')
            page=ctx.new_page()
            def activate(selector):
                el=page.locator(selector).first
                if touch:el.tap()
                else:el.press('Enter')
            page.goto(origin+'/?lang='+lang)
            activate('.dg-brand-card[href^="/monastery/earth"]')
            expect(page.locator('li[id^=DG-]')).to_have_count(81)
            assert sorted(page.locator('li[id^=DG-]').evaluate_all('(rows)=>rows.map(r=>r.id)'))==IDS
            if prior:
                targets=['/monastery/earth/walk-loader.js','/monastery/earth/sites/DG-23/first-walk.js',
                    '/monastery/earth/sites/DG-23/route-notes?lang=en','/monastery/earth/sites/DG-23/steward?lang=en']
                failed={path:page.request.get(origin+path).status for path in targets}
                assert set(failed.values())=={404},failed
                output.write_text(json.dumps(failed,indent=2)+'\n')
                print(failed,flush=True);ctx.close();return
            case=dict(lang=lang,device='390px touch' if touch else '840px keyboard',directoryIds=81,walks=[])
            results.append(case)
            def checkpoint():
                output.write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
            for site in sites:
                activate('#'+site+' [data-site-primary]')
                if site=='DG-01':activate('[data-area-entry=baoguo]')
                activate('#campus-start')
                canvas=page.locator('#campus-canvas')
                expect(canvas).to_be_visible(timeout=30000)
                page.wait_for_function("()=>document.querySelector('#campus-canvas').dataset.z!==undefined")
                start=canvas.get_attribute('data-z')
                if touch:
                    button=page.locator('[data-action=forward]').first
                    button.scroll_into_view_if_needed();box=button.bounding_box()
                    cdp=ctx.new_cdp_session(page)
                    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}]})
                else:
                    canvas.focus();page.keyboard.down('w')
                try:page.wait_for_function("z=>document.querySelector('#campus-canvas').dataset.z!==z",arg=start,timeout=20000)
                finally:
                    if touch:cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});cdp.detach()
                    else:page.keyboard.up('w')
                end=canvas.get_attribute('data-z')
                assert end!=start
                activate('#route-text-link' if site=='DG-28' else '[data-walk-text-mode]')
                expect(page.locator('#route-observation')).to_be_visible()
                title=page.locator('#route-observation').inner_text()
                activate('[data-return-stop]')
                expect(canvas).to_be_visible(timeout=30000)
                expect(canvas).to_be_focused()
                activate('nav a[href^="/monastery/earth?"]')
                expect(page.locator('#'+site+' [data-site-primary]')).to_have_attribute('aria-current','location')
                case['walks'].append(dict(site=site,zBefore=start,zAfter=end,observation=title,restoredCanvas=True,returnedToSite=True))
                checkpoint()
                print(lang,case['device'],site,flush=True)
            site=sites[0]
            activate('#'+site+' [data-steward-site]')
            page.wait_for_url(lambda url:url.startswith('http://127.0.0.1:') and urlsplit(url).netloc!=urlsplit(origin).netloc and urlsplit(url).path.endswith('/'+site+'/steward'))
            expect(page.locator('#statement')).to_have_count(0)
            with ctx.expect_page() as popup:
                activate('a[href="/'+lang+'/login"]')
            sign=popup.value
            sign.locator('form button').first.click()
            expect(sign.locator('body')).to_contain_text('Signed in' if lang=='en' else '已登录')
            sign.close()
            # The credential host refreshes this tab on its same-origin session broadcast.
            # Browsers lacking that notification can follow the original application link.
            if not page.locator('#statement').count():
                continue_link=page.get_by_role('link',name='I have signed in. Continue this application' if lang=='en' else '我已登录，继续此地点的申请')
                if continue_link.count():continue_link.click()
            expect(page.locator('#statement')).to_be_visible()
            page.locator('#statement').fill('Development visit to check the local route and documentation for '+site+'.')
            activate('form button')
            expect(page.get_by_text('Your application has been submitted and is awaiting review.' if lang=='en' else '你的申请已提交，等待审核。',exact=True)).to_be_visible(timeout=15000)
            page.reload()
            expect(page.get_by_text('Your application has been submitted and is awaiting review.' if lang=='en' else '你的申请已提交，等待审核。',exact=True)).to_be_visible(timeout=15000)
            case.update(applicationSite=site,anonymousProtected=True,pendingAfterReload=True)
            page.goto(origin+'/?lang='+lang)
            for target in ['.dg-brand-card[href^="/world"]','[data-world-chapters]','#emei [data-gate]','[data-chapter-guide]','[data-room-entry]']:
                activate(target)
            page.locator('#room-name').fill('Visitor')
            activate('#room-join');expect(page.locator('#room-peers li')).to_have_count(1)
            activate('#room-leave');expect(page.locator('#room-peers li')).to_have_count(0)
            case['roomJoinedAndLeft']=True
            checkpoint();ctx.close()
        assert sorted(row['site'] for case in results for row in case['walks'])==sorted([site for _,_,sites in selected for site in sites])

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--ws',required=True)
    p.add_argument('--output',type=Path,required=True)
    p.add_argument('--prior',type=Path)
    p.add_argument('--case-index',type=int,choices=range(len(CASES)))
    run(**vars(p.parse_args()))
