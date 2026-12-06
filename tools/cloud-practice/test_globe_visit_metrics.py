"""Development-only map shell, owned client, synthetic browser days; never uploads counts."""
import json
import os
import shutil
import subprocess
import unittest
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
import test_directory_history as directory

class VisitMetricsTest(unittest.TestCase):
    def test_consent_counters_and_withdrawal(self):
        proc=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],env={**os.environ,'PORT':'0','HOST':'127.0.0.1'},stdout=subprocess.PIPE,text=True)
        self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
        origin=json.loads(proc.stdout.readline())['preview'].rstrip('/')
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
            context=browser.new_context(viewport={'width':390,'height':844})
            fixture=directory.DirectoryHistoryTest().gate_shell().replace('<div id="single-player"></div>','<button id="single-player">单人体验</button>')
            context.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=fixture))
            network=[];context.on('request',lambda req: network.append((req.method,req.url)))
            page=context.new_page();base=1700000000
            page.clock.set_fixed_time(base)
            url=origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=outside&lang=zh'
            page.goto(url);root=page.locator('[data-visit-metrics]');root.locator('summary').click()
            expect(root).to_contain_text('统计已关闭')
            key='dg-earth-optional-visit-v1'
            read=lambda p:p.evaluate('(k)=>JSON.parse(localStorage.getItem(k))',key)
            page.locator('#sample-enter').click();self.assertIsNone(read(page))
            root.get_by_role('button').click();expect(root).to_contain_text('本机穿门 0/1')
            page.locator('#sample-exit').click();page.locator('#sample-enter').click()
            page.locator('#sample-exit').click();page.locator('#sample-enter').click();expect(root).to_contain_text('本机穿门 1/1')
            page.locator('#single-player').click();expect(root).to_contain_text('穿门后参与 0/1')
            page.get_by_role('button',name='开始个人静坐').click();expect(root).to_contain_text('穿门后参与 1/1')
            original=read(page)['id']
            second=context.new_page();second.clock.set_fixed_time(base+7*86400);second.goto(url)
            second.wait_for_function("JSON.parse(localStorage.getItem('dg-earth-optional-visit-v1')).daySeven")
            second.clock.set_fixed_time(base+8*86400);second.reload()
            second.locator('[data-visit-metrics] summary').click()
            expect(second.locator('[data-visit-metrics]')).to_contain_text('第 7 日回访 1/1')
            self.assertEqual(read(second)['id'],original)
            second.get_by_role('button',name='撤回并清除').click();expect(root).to_contain_text('统计已关闭')
            page.locator('#sample-exit').click();page.locator('#sample-enter').click();self.assertIsNone(read(page))
            self.assertFalse(any(method!='GET' or urlsplit(u).netloc!=urlsplit(origin).netloc for method,u in network))
            print(json.dumps(dict(chromium=browser.version,viewport='390x844',fixture='owned globe client and synthetic gate shell',beforeConsent='no metric storage',crossing='1/1',participation='1/1',day7='1/1',withdrawal='cleared across two tabs',nonGetOrExternalRequests=0)))
            browser.close()
if __name__=='__main__':unittest.main()
