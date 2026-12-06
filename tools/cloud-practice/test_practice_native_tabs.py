"""Two native browser tabs and Web Locks on the local practice entry; only clock and storage errors are simulated."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import unittest
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]
KEY='dharmagate.practice.v1'


class PracticeTabsTest(unittest.TestCase):
    def test_pause_time_quota_retry_and_conflicting_session(self):
        proc=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,
            env={**os.environ,'HOST':'127.0.0.1','PORT':'0'},stdout=subprocess.PIPE,text=True)
        self.addCleanup(proc.stdout.close);self.addCleanup(proc.wait);self.addCleanup(proc.terminate)
        url=json.loads(proc.stdout.readline())['preview']
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'))
            context=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
            context.add_init_script("""const birth=Date.now();let ticks=0;
              Date.now=()=>birth+ticks;
              Object.defineProperty(performance,'now',{value:()=>ticks});
              window.advancePractice=ms=>{ticks+=ms};
              const write=Storage.prototype.setItem;
              Storage.prototype.setItem=function(key,value){
                if(window.fullPracticeStore&&key==='dharmagate.practice.v1'&&JSON.parse(value).history.length)
                  throw new DOMException('Local test quota','QuotaExceededError');
                return write.call(this,key,value);
              };""")
            first,second=context.new_page(),context.new_page()
            for page in (first,second):page.goto(url)
            def data(page=first):
                return page.evaluate('key=>JSON.parse(localStorage.getItem(key))',KEY)
            def click(page,id_):
                page.locator('#'+id_).click()
            click(first,'start');expect(first.locator('body')).to_have_attribute('data-session-state','running')
            locks=second.evaluate('async()=> (await navigator.locks.query()).held.map(lock=>lock.name)')
            self.assertIn('dharmagate.practice.active',locks)
            click(second,'restore-session');expect(second.locator('#practice-status')).to_contain_text('另一页面正在练习')
            expect(second.locator('body')).to_have_attribute('data-session-state','idle')
            first.evaluate('advancePractice(70000)');click(first,'pause')
            expect(first.locator('#focus-elapsed')).to_contain_text('1分')
            first.evaluate('advancePractice(30000)');click(first,'resume')
            first.evaluate('advancePractice(60000);window.fullPracticeStore=true');click(first,'end')
            expect(first.locator('#summary-detail')).to_contain_text('实际静坐2分')
            expect(first.locator('#summary-saved')).to_contain_text('尚未保存')
            self.assertEqual(data()['history'],[])
            first.evaluate('window.fullPracticeStore=false');click(first,'retry-save-session')
            expect(first.locator('#summary-saved')).to_contain_text('已保存')
            records=data()['history']
            self.assertEqual([row['elapsedSeconds'] for row in records],[120])
            first.reload();self.assertEqual(data()['history'],records)
            click(first,'start');expect(first.locator('body')).to_have_attribute('data-session-state','running')
            # Synthetic collision in the disposable origin: same session ID but divergent history.
            second.evaluate("""key=>{const state=JSON.parse(localStorage.getItem(key));
              const active=state.activeSession;
              state.history.push({...state.history[0],id:active.id,startedAt:active.startedAt,
                endedAt:active.startedAt,elapsedSeconds:0});localStorage.setItem(key,JSON.stringify(state));}""",KEY)
            first.evaluate('advancePractice(30000)');click(first,'end')
            expect(first.locator('#summary-saved')).to_contain_text('未能核实')
            self.assertEqual(sorted(row['elapsedSeconds'] for row in data()['history']),[0,120])
            first.locator('#session-summary a[data-view=history]').click()
            first.locator('#data-settings > summary').click();first.locator('#record-history').uncheck()
            first.wait_for_function('key=>!JSON.parse(localStorage.getItem(key)).recordHistory',arg=KEY)
            first.goto(url)
            click(first,'start');expect(first.locator('body')).to_have_attribute('data-session-state','running')
            before=data()['history']
            first.evaluate('advancePractice(30000)');click(first,'end')
            expect(first.locator('#summary-saved')).to_contain_text('已关闭记录')
            self.assertEqual(data()['history'],before)
            print(json.dumps({'browser':browser.version,'nativeActiveLock':True,'tabs':2,'secondTabStarted':False,
                'activeSeconds':[60,60],'pausedSeconds':30,'quotaRetrySaved':[r['elapsedSeconds'] for r in records],
                'conflictingRecordPreserved':True,'recordingOffAdded':0}),flush=True)
            browser.close()


if __name__=='__main__':
    unittest.main()
