"""Open, copy and re-read a named observation across the directory, 3D walk and script-free notes."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import parse_qs,urlsplit
from playwright.sync_api import expect,sync_playwright
from check_walk_motion import ROOT


def check(browser,origin,lang,touch):
    width=390 if touch else 960
    options=dict(viewport={'width':width,'height':780},has_touch=touch,is_mobile=touch,reduced_motion='reduce')
    sender=browser.new_context(**options,permissions=['clipboard-read','clipboard-write'])
    recipient=browser.new_context(**options,locale='zh-CN' if lang=='en' else 'en-US')
    readonly=browser.new_context(**options,java_script_enabled=False)
    def activate(control):
        if touch:control.tap()
        else:control.press('Enter')
    try:
        page=sender.new_page()
        page.goto(origin+'/monastery/earth?lang='+lang+'&q=DG-23')
        activate(page.locator('#DG-23 [data-site-primary]'))
        activate(page.locator('#stop-visit-1 a'))
        title=page.locator('#observation-title').inner_text()
        activate(page.locator('[data-observation-share] button'))
        expect(page.locator('[data-observation-share] [role=status]')).to_contain_text('copied' if lang=='en' else '已复制')
        copied=page.evaluate('navigator.clipboard.readText()')
        assert parse_qs(urlsplit(copied).query)=={'area':['intro-walk'],'stop':['2'],'lang':[lang]}
        receiver=recipient.new_page()
        receiver.goto(copied)
        expect(receiver.locator('#observation-title')).to_have_text(title)
        canvas=receiver.locator('#campus-canvas')
        expect(canvas).to_be_hidden()
        opener=receiver.locator('[data-observation-walk]')
        activate(opener)
        expect(canvas).to_be_focused()
        expect(canvas).to_have_attribute('data-stop','visit-1')
        pose=canvas.evaluate("c=>[c.dataset.x,c.dataset.z,c.dataset.ground]")
        activate(receiver.locator('#campus-close'))
        expect(opener).to_be_focused()
        expect(canvas).to_be_hidden()
        activate(opener)
        text=receiver.locator('[data-walk-text-mode]')
        activate(text)
        expect(receiver.locator('#route-observation')).to_have_text(title)
        note_url=receiver.url
        paper=readonly.new_page()
        paper.goto(note_url)
        expect(paper.locator('#route-observation')).to_have_text(title)
        assert paper.locator('script,canvas').count()==0
        other_lang='zh' if lang=='en' else 'en'
        paper.locator("nav a[href*='lang="+other_lang+"']").first.click()
        assert parse_qs(urlsplit(paper.url).query)['stop']==['2']
        translated=paper.locator('#route-observation').inner_text()
        assert translated!=title
        back=paper.locator('[data-return-stop]')
        assert urlsplit(back.get_attribute('href')).fragment=='stop-visit-1'
        bare=readonly.new_page()
        bare.goto(copied)
        expect(bare.locator('[data-observation-walk]')).to_be_hidden()
        expect(bare.locator('#route-text-link')).to_be_visible()
        # The named mid-slope text observations have no matching published walking area.
        receiver.goto(origin+'/monastery/earth/sites/DG-01?lang='+lang+'&area=mid-slope&stop=2')
        expect(receiver.locator('[data-observation-walk]')).to_have_count(0)
        return {'width':width,'touch':touch,'lang':lang,'copy':urlsplit(copied).path+'?'+urlsplit(copied).query,
                'title':title,'translation':translated,'pose':pose,'walkStop':'visit-1','textStop':2,
                'scriptless':True,'closeFocus':'observation button'}
    finally:
        readonly.close();recipient.close();sender.close()


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('output',type=Path)
    args=cli.parse_args()
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,text=True,stdout=subprocess.PIPE,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                rows=[]
                for touch in [False,True]:
                    for lang in ['zh','en']:
                        rows.append(check(browser,origin,lang,touch))
                        print(lang,'touch' if touch else 'desktop','OK',flush=True)
                args.output.write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
                browser.close()
        finally:server.terminate()


if __name__=='__main__':main()
