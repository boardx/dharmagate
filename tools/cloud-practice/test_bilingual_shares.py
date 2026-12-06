"""Reopen real archive links and a joinable public room in separate language contexts."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright
import test_directory_history as directory


class BilingualShares(unittest.TestCase):
    def test_three_destinations(self):
        ws=os.environ.get('DG_FIXED_ROOM_WS')
        if not ws:
            self.skipTest('set DG_FIXED_ROOM_WS to local ws/wrapper.mjs')
        # Use registered sites and official guide references. The text-only room
        # has no surveyed Huazang coordinates or licensed 3D model.
        build="""
        import {sites} from './apps/web/src/earth/site-directory-data.mjs';
        import {siteSources} from './apps/web/src/earth/site-evidence.mjs';
        import {emeiRegions} from './apps/web/src/earth/emei-region.mjs';
        const site=sites.find(s=>s.id==='DG-01'),point=emeiRegions.find(p=>p.point==='huazang');
        const anchor={longitude:null,latitude:null};
        const naming=siteSources[site.id].find(source=>source.id==='emeishan-naming');
        console.log(JSON.stringify({sites,samples:[{id:site.id,name:site.name,gate:{},label:'文字导览',
          sources:[naming.href],defaultPoint:point.point,anchor,
          childPoints:[{id:point.point,label:'金顶华藏寺',description:point.view[0],anchor}]}]}));
        """
        config=json.loads(subprocess.check_output(['node','--input-type=module','-e',build],cwd=directory.ROOT))
        self.assertEqual(len(config['sites']),81)
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/'map.html'
            path.write_text(directory.DirectoryHistoryTest.map_shell(config))
            proc=subprocess.Popen(['node','tools/cloud-practice/fixed-room-preview.mjs',ws,str(path)],
                cwd=directory.ROOT,env={**os.environ,'DG_FIXED_ROOM_ADMISSION':'sign-in'},stdout=subprocess.PIPE,text=True)
            self.addCleanup(proc.stdout.close)
            self.addCleanup(proc.wait)
            self.addCleanup(proc.terminate)
            origin=json.loads(proc.stdout.readline())['origin']
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
                for lang,opposite in [('en','zh'),('zh','en')]:
                    self.exercise(browser,origin,lang,opposite)
                browser.close()

    def exercise(self,browser,origin,lang,opposite):
        sender=browser.new_context(permissions=['clipboard-read','clipboard-write'])
        sender_page=sender.new_page()
        recipient=browser.new_context(locale='en-US' if opposite=='en' else 'zh-CN',has_touch=True,
                                      is_mobile=True,viewport={'width':390,'height':844})
        p=recipient.new_page()
        title={'DG-23':{'en':'Education campus','zh':'教育园区'},'DG-24':{'en':'Open outlook','zh':'开阔眺望处'}}
        copy='Copy observation link' if lang=='en' else '复制观察点链接'
        for site in title:
            archive=origin+'/monastery/earth/sites/'+site
            sender_page.goto(archive+'?lang='+lang+'&area=intro-walk&stop=2&view=text&q=ignored#sender')
            sender_page.get_by_role('button',name=copy).press('Enter')
            expect(sender_page.get_by_text('Link copied.' if lang=='en' else '链接已复制。',exact=True)).to_be_visible()
            link=sender_page.evaluate('navigator.clipboard.readText()')
            self.assertEqual(parse_qs(urlsplit(link).query),{'lang':[lang],'area':['intro-walk'],'stop':['2'],'view':['text']})
            self.assertFalse(urlsplit(link).fragment)
            fresh=browser.new_context()
            first=fresh.new_page()
            first.goto(link)
            expect(first.locator('#observation-title')).to_have_text(title[site][lang])
            fresh.close()
            p.goto(archive+'?lang='+lang)
            p.get_by_role('link',name='English' if opposite=='en' else '中文',exact=True).tap()
            expect(p.locator('html')).to_have_attribute('lang','en' if opposite=='en' else 'zh-CN')
            p.goto(link)
            expect(p.locator('#observation-title')).to_have_text(title[site][lang])
            expect(p.locator('html')).to_have_attribute('lang','en' if lang=='en' else 'zh-CN')
        # The registered naming guide exposes the actual two-dimensional room lobby.
        sender_page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang='+lang)
        invitation=sender_page.locator('[data-room-invite]').get_attribute('href')
        self.assertEqual(parse_qs(urlsplit(invitation).query)['room'],['huazang-preview'])
        fresh=browser.new_context()
        first=fresh.new_page()
        first.goto(invitation)
        expect(first.locator('#room-status')).to_contain_text('Huazang invitation' if lang=='en' else '华藏寺邀请')
        fresh.close()
        sockets=[]
        p.on('websocket',lambda socket:sockets.append(socket.url))
        p.goto(invitation);p.locator('[data-gate-guide]').tap()
        expect(p.locator('#current-observation')).to_contain_text('Inside the gate' if lang=='en' else '山门内')
        p.get_by_role('link',name='English' if opposite=='en' else '中文',exact=True).tap()
        p.get_by_role('link',name='English' if lang=='en' else '中文',exact=True).tap()
        p.get_by_role('link',name='← Return to Huazang preview' if lang=='en' else '← 返回华藏寺预览').tap()
        p.wait_for_url('**/preview/globe?**')
        self.assertEqual(parse_qs(urlsplit(p.url).query).get('room'),['huazang-preview'],p.url)
        expect(p.locator('#room-status')).to_contain_text('Huazang invitation' if lang=='en' else '华藏寺邀请')
        with recipient.expect_page() as popup:
            p.locator('[data-room-recovery] a').tap()
        login=popup.value
        login.get_by_role('button').tap()
        expect(login.locator('body')).to_contain_text('Local session ready')
        self.assertEqual(sockets,[])
        p.locator('#room-name').fill('Visitor')
        p.locator('#room-join').tap()
        expect(p.locator('#room-peers li')).to_have_count(1,timeout=15000)
        expect(p.locator('#room-status')).to_contain_text('presence is confirmed' if lang=='en' else '名册已确认')
        self.assertEqual([urlsplit(u).path for u in sockets],['/preview/globe/room'])
        p.locator('#room-leave').tap()
        print(json.dumps({'language':lang,'opposite':opposite,'registrySites':81,'sites':list(title),
             'lobby':'huazang-preview','explicitWebSockets':1,'languageToggleRoundTrip':True},ensure_ascii=False))
        sender.close();recipient.close()


if __name__=='__main__':
    unittest.main()
