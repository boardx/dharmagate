"""Compare actual directory, archive and map labels for distinct location/terrain scopes."""
import json
import os
from pathlib import Path
import subprocess
import unittest
from playwright.sync_api import expect
import test_directory_history as history

ROOT=Path(__file__).resolve().parents[2]


class SiteMarkerKind(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        history.DirectoryHistoryTest.setUpClass.__func__(cls)

    def test_scope_across_list_archive_and_map(self):
        catalog=json.loads(subprocess.check_output(['node','apps/web/tools/audit-earth-directory.mjs'],cwd=ROOT))
        sites=[{'id':s['id'],'name':s['names']['zh'],'position':s['position']} for s in catalog['rows']]
        shell=history.DirectoryHistoryTest.map_shell({'sites':sites,'samples':[]})
        page=self.browser.new_page();self.addCleanup(page.close)
        page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=shell))
        examples={'DG-19':'region','DG-04':'point','DG-30':'walk-point','DG-01':'walk-region'}
        rows=[]
        for lang in ['zh','en']:
            for site,kind in examples.items():
                page.goto(self.origin+'/monastery/earth?lang='+lang+'&q='+site)
                card=page.locator('#'+site+' [data-marker-kind]');expect(card).to_have_attribute('data-marker-kind',kind)
                label=card.inner_text()
                page.goto(self.origin+'/monastery/earth/sites/'+site+'?lang='+lang)
                detail=page.locator('[data-marker-kind]');expect(detail).to_have_text(label)
                page.goto(self.origin+'/preview/globe?site='+site+'&lang='+lang)
                button=page.locator('#sites button[data-site="'+site+'"]')
                map_row=button.locator('..').locator('[data-marker-kind]')
                expect(map_row).to_have_text(label)
                button.click()
                selection=page.locator('#selection [data-marker-kind]');expect(selection).to_have_attribute('data-marker-kind',kind)
                expect(selection).to_have_text(label)
                rows.append({'id':site,'lang':lang,'kind':kind,'label':label})
        dest=os.getenv('DG_MARKER_EVIDENCE')
        if dest:Path(dest).write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')

if __name__=='__main__':unittest.main()
