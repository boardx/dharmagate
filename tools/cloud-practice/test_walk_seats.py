"""Two independent visitors walk to the cushions on each actual development route."""
import json
import os
import shutil
import subprocess
import unittest
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


class WalkSeats(unittest.TestCase):
    def test_shared_seats(self):
        root = Path(__file__).resolve().parents[2]
        server = subprocess.Popen(['node', 'tools/cloud-practice/preview.mjs'], cwd=root,
                                  env={**os.environ, 'PORT':'0'}, stdout=subprocess.PIPE, text=True)
        try:
            base = json.loads(server.stdout.readline())['preview'].split('/practice')[0]
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                for path in ['/sites/DG-28/campus?lang=en','/sites/DG-01?lang=en&point=baoguo#first-walk']:
                    pages = [browser.new_page(viewport={'width':640,'height':460}) for _ in range(2)]
                    try:
                        self.exercise(pages, base+'/monastery/earth'+path)
                    finally:
                        for page in pages:
                            page.context.close()
                browser.close()
        finally:
            server.terminate()
            server.wait()
            server.stdout.close()

    def exercise(self, pages, url):
        def walk(page, target):
            page.locator('#campus-canvas').focus()
            page.keyboard.down('w')
            try:
                page.wait_for_function("z=>Number(document.querySelector('canvas#campus-canvas').dataset.z)<z",arg=target,timeout=16000)
            finally:
                page.keyboard.up('w')

        a, b = pages
        for page in pages:
            page.goto(url)
            page.locator('#campus-start').click()
            expect(page.locator('#walk-seat-action')).to_be_disabled()
            walk(page, 9.4)
        a.locator('#walk-seat-action').click()
        expect(a.get_by_role('button',name='Stand up',exact=True)).to_be_enabled()
        expect(b.locator('fieldset').filter(has=b.locator('#walk-seat-action'))).to_contain_text('Occupied. Try')
        b.get_by_role('combobox',name='Sitting point').select_option(index=1)
        walk(b, 6.9)
        b.locator('#walk-seat-action').click()
        expect(b.get_by_role('button',name='Stand up',exact=True)).to_be_enabled()
        for page in pages:
            canvas=page.locator('#campus-canvas')
            page.wait_for_function("()=>{let d=document.querySelector('#campus-canvas').dataset;return d.eye-d.ground<1}")
            previous=float(canvas.get_attribute('data-z'))
            page.locator('#walk-seat-action').click()
            walk(page, previous-.45)
            self.assertGreater(float(canvas.get_attribute('data-eye'))-float(canvas.get_attribute('data-ground')),1.3)

if __name__=='__main__':
    unittest.main()
