"""Local browser regression for the devotional portrait, accessibility and count controls."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright

ROOT=Path(__file__).resolve().parents[2]

def main():
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            endpoint=urlsplit(json.loads(server.stdout.readline())['preview'])
            url=endpoint.scheme+'://'+endpoint.netloc+'/practice/chant'
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
                rows=[]
                for width,reduce in [(320,True),(1280,False)]:
                    context=browser.new_context(viewport={'width':width,'height':820},has_touch=reduce,
                                                reduced_motion='reduce' if reduce else 'no-preference')
                    try:
                        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(url)
                        summary=page.locator('.chant-more summary')
                        for view in ('records','community','insights','me','practice'):
                            summary.focus()
                            page.keyboard.press('Enter')
                            link=page.locator(f'[data-chant-view="{view}"]')
                            for _ in range(5):
                                page.keyboard.press('Tab')
                                if link.evaluate('e=>e===document.activeElement'):break
                            expect(link).to_be_focused()
                            page.keyboard.press('Enter')
                            heading=page.locator('#chant-'+view).get_attribute('aria-labelledby')
                            expect(page.locator('#'+heading)).to_be_focused()
                            expect(link).to_have_attribute('aria-current','page')
                        page.go_back()
                        expect(page.locator('#chant-me-title')).to_be_focused()
                        page.go_forward()
                        expect(page.locator('#chant-mantra')).to_be_focused()
                        img=page.locator('.chant-buddha img')
                        page.wait_for_function("document.querySelector('.chant-buddha img')?.naturalWidth===480")
                        assert img.evaluate("e=>e.getBoundingClientRect().width<=innerWidth")
                        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                        animation=lambda:page.locator('.chant-buddha').evaluate("e=>getComputedStyle(e,'::before').animationName")
                        page.screenshot(path=str(Path(sys.argv[1]).with_suffix('.'+str(width)+'.png')))
                        initial=animation();assert (initial=='none')==reduce
                        page.locator('#chant-open-settings').click()
                        page.locator('#chant-reduce-motion').check()
                        page.reload();expect(img).to_be_visible();assert animation()=='none'
                        page.locator('#chant-start').click()
                        page.locator('#chant-add').click();count=page.locator('#chant-voices').inner_text()
                        page.locator('#chant-pause').click();expect(page.locator('#chant-resume')).to_be_visible()
                        page.locator('#chant-resume').click();assert page.locator('#chant-voices').inner_text()==count
                        page.locator('#chant-finish').click()
                        def tab(name):
                            menu=page.locator('.chant-more')
                            if not menu.evaluate('e=>e.open'):menu.locator('summary').click()
                            menu.locator('[data-chant-view='+name+']').click()
                        tab('records');expect(page.locator('#chant-history')).to_contain_text('10')
                        tab('community');expect(page.locator('#chant-community')).to_contain_text('仅在本机保存练习')
                        tab('practice');assert not errors,errors
                        page.route('**/practice/chant/amitabha-069f49c58610.jpg',lambda route:route.abort())
                        page.reload();expect(page.locator('.chant-buddha')).to_be_hidden()
                        expect(page.locator('#chant-mantra')).to_be_visible();expect(page.locator('#chant-start')).to_be_visible()
                        rows.append({'width':width,'simulatedTouch':reduce,'imagePixels':[480,720],
                            'initialAnimation':initial,'manualMotionChoiceAfterReload':animation(),
                            'countAfterAdd':count,'savedHistoryVoices':10,'localCommunityScopeVisible':True,'failedImageFallback':'mantra and start visible'})
                    finally:context.close()
                browser.close()
                Path(sys.argv[1]).write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
        finally:server.terminate()

if __name__=='__main__':main()
