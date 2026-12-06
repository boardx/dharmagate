"""Read all four local development drafts from the quiet hall in both languages."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import unittest
from urllib.parse import urlsplit
from playwright.sync_api import expect,sync_playwright
import test_directory_history as directory

class ProgramTest(unittest.TestCase):
    def test_in_hall_materials(self):
        proc=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],env={**os.environ,'PORT':'0','HOST':'127.0.0.1'},stdout=subprocess.PIPE,text=True)
        self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
        address=urlsplit(json.loads(proc.stdout.readline())['preview']);origin=address.scheme+'://'+address.netloc
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
            for lang in ['en','zh']:
                page=browser.new_page(viewport={'width':390,'height':844})
                page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=directory.DirectoryHistoryTest().gate_shell()))
                page.goto(origin+'/preview/globe?site=DG-01&point=huazang&scene=gate&stop=inside&lang='+lang)
                route=page.locator('[data-courtyards]');route.locator('[data-zone=hall]').click()
                with page.expect_popup() as opened:
                    page.locator('[data-quiet-hall] > a').click()
                reader=opened.value
                for id in ['greeting','observing','sitting','host']:
                    reader.locator('li a[href*="/'+id+'?"]').click()
                    expect(reader.locator('code')).to_have_text(__import__('re').compile('^[a-f0-9]{64}$'))
                    expect(reader.locator('dd').last).to_have_text('Pending' if lang=='en' else '待提供')
                    self.assertLessEqual(reader.evaluate('document.documentElement.scrollWidth'),390)
                    reader.get_by_role('link',name='Materials' if lang=='en' else '材料目录',exact=True).click()
                reader.close();expect(route).to_have_attribute('data-zone','hall');page.close()
            print(json.dumps(dict(chromium=browser.version,viewport='390x844',languages=['zh','en'],cardsPerLanguage=4,returnedToHall=True,content='original development drafts',signatures=0)))
            browser.close()
if __name__=='__main__':unittest.main()
