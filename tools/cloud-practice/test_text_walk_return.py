"""Real walking preview -> script-free notes -> own standing position, never autojoin."""
import json
import os
from pathlib import Path
import unittest
from playwright.sync_api import expect
import test_walk_text_routes as walks


class TextWalkReturn(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        walks.TextRouteTest.setUpClass.__func__(cls)

    def test_walk_and_text_round_trips_are_local_to_this_tab(self):
        evidence=[]
        for site,lang,translate in [('DG-30','en',False),('DG-28','zh',True)]:
            page=self.browser.new_page(viewport={'width':720,'height':700});self.addCleanup(page.close)
            sockets=[];page.on('websocket',lambda ws:sockets.append(ws.url))
            page.goto(self.base+'/monastery/earth?q='+site+'&lang='+lang)
            page.locator('#'+site+' [data-site-primary]').click()
            page.locator('#campus-start').click();canvas=page.locator('#campus-canvas');canvas.focus()
            start=canvas.get_attribute('data-z');page.keyboard.down('w')
            try:expect(canvas).not_to_have_attribute('data-z',start)
            finally:page.keyboard.up('w')
            page.locator('#campus-quality').select_option('low')
            if not translate:page.locator('#walk-guide').click()
            canvas.focus();page.wait_for_timeout(200)
            read='c=>Object.fromEntries(["x","z","yaw","pitch","stop","walkMode"].map(k=>[k,c.dataset[k]]))'
            before=canvas.evaluate(read)
            page.locator('#route-text-link').press('Enter')
            self.assertIn('/route-notes?',page.url);expect(page.locator('script')).to_have_count(0)
            if translate:page.locator('main>nav>a').last.click()
            text_url=page.url;back=page.locator('[data-return-stop]')
            recipient=self.browser.new_page();recipient.goto(text_url)
            recipient.locator('[data-return-stop]').click()
            expect(recipient.locator('#campus-start')).to_be_visible();expect(recipient.locator('#campus-canvas')).to_be_hidden()
            recipient.close()
            back.click()
            expect(canvas).to_be_visible();expect(canvas).to_be_focused();expect(page.locator('#campus-quality')).to_have_value('low')
            self.assertEqual(canvas.evaluate(read),before)
            self.assertEqual(sockets,[])
            evidence.append({'site':site,'firstLanguage':lang,'translated':translate,'pose':before,'quality':'low',
                'notesScripts':0,'separateTabStartedWalking':False,'openedSockets':sockets})
            page.close()
        if os.getenv('WALK_RETURN_RECORD'):Path(os.environ['WALK_RETURN_RECORD']).write_text(json.dumps(evidence,indent=2)+'\n')

if __name__=='__main__':unittest.main()
