"""Compare actual 81-site directory, map list, clustered pins and unlocated choices."""
import json
import os
from pathlib import Path
import subprocess
import unittest
from urllib.parse import urlencode
from playwright.sync_api import expect
import test_directory_history as history

ROOT=Path(__file__).resolve().parents[2]


class FilterCoverage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        history.DirectoryHistoryTest.setUpClass.__func__(cls)

    def test_directory_and_map_use_the_same_filtered_sites(self):
        catalog=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
          import {sites,rankedSiteIds} from './apps/web/src/earth/site-directory-data.mjs';
          import {featuredGuidesEn} from './apps/web/src/earth/featured-guides-en.mjs';
          import {guideLanguages} from './apps/web/src/earth/site-evidence.mjs';
          console.log(JSON.stringify(sites.map(s=>({...s,content:guideLanguages(s.id,featuredGuidesEn[s.id]).length?'guide':'directory',
            walk:s.walkUrl?'available':'unknown',rank:rankedSiteIds.has(s.id)?'top10':''}))));
        """],cwd=ROOT))
        self.assertEqual(len(catalog),81)
        shell=history.DirectoryHistoryTest.map_shell({'sites':catalog,'samples':[]})
        cases=[{},dict(region='asia',content='guide',walk='available',rank='top10'),
          dict(region='europe',content='guide',walk='available',rank='top10'),
          dict(region='north-america',content='guide',walk='available',rank='top10'),
          dict(region='asia',content='directory',walk='unknown'),dict(region='africa',walk='available',rank='top10'),
          dict(q='DG-25'),dict(q='DG-19'),dict(q='DG-02'),dict(q='DG-12')]
        result=[]
        for lang in ['zh','en']:
            page=self.browser.new_page(viewport={'width':390,'height':844});self.addCleanup(page.close)
            page.route('**/preview/globe?*',lambda r:r.fulfill(content_type='text/html',body=shell))
            for filters in cases:
                selected=[s for s in catalog if all((s['id']==value if key=='q' else s[key]==value) for key,value in filters.items())]
                ids=sorted(s['id'] for s in selected)
                pins=sorted(s['id'] for s in selected if s.get('position'))
                unlocated=sorted(set(ids)-set(pins))
                params=urlencode({'lang':lang,**filters})
                page.goto(self.origin+'/monastery/earth?'+params)
                self.assertEqual(page.locator('#directory-results li[id]').evaluate_all('els=>els.map(e=>e.id).sort()'),ids)
                summary=f'{len(pins)} mapped, {len(unlocated)} unlocated.' if lang=='en' else f'可定位 {len(pins)} 处，待定位 {len(unlocated)} 处。'
                expect(page.locator('#directory-status')).to_contain_text(summary)
                page.goto(self.origin+'/preview/globe?'+params)
                page.wait_for_selector('.earth-map-filters')
                expect(page.locator('#count')).to_contain_text(summary)
                buttons=page.locator('#sites button[data-site]')
                self.assertEqual(buttons.evaluate_all('els=>els.map(e=>e.dataset.site).sort()'),ids)
                real=page.evaluate("""()=>{
                  const ids=[];for(const marker of document.querySelectorAll('#flat-map-svg [data-origin-site]')){
                    if(marker.hasAttribute('aria-expanded')){
                      marker.dispatchEvent(new Event('click'));
                      ids.push(...Array.from(document.querySelectorAll('#earth-cluster-sites button[data-site]'),e=>e.dataset.site));
                      marker.dispatchEvent(new Event('click'));
                    } else ids.push(marker.dataset.originSite);
                  } return ids.sort();
                }""");self.assertEqual(real,pins)
                group=page.locator('#unlocated-sites');choice=page.locator('#unlocated-site-choice')
                if unlocated:
                    group.locator('summary').click();self.assertEqual(choice.locator('option').evaluate_all('els=>els.map(e=>e.value).sort()'),unlocated)
                    target=unlocated[-1];choice.select_option(target);group.locator('button').click()
                    expect(page.locator('#selection [data-site-primary]')).to_have_attribute('data-site-primary',target)
                    page.locator('#selection').get_by_role('button',name='Return to unlocated sites' if lang=='en' else '回到待定位地点').click()
                    expect(choice).to_be_focused()
                else:
                    expect(group).to_be_hidden();expect(choice.locator('option')).to_have_count(0)
                self.assertEqual(sorted(real+unlocated),ids)
                result.append({'lang':lang,'filters':filters,'matches':ids,'geographicPins':real,'unlocatedChoices':unlocated})
            page.close()
        out=os.getenv('FILTER_COVERAGE_EVIDENCE')
        if out:Path(out).write_text(json.dumps(result,indent=2)+'\n')

if __name__=='__main__':unittest.main()
