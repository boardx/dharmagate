"""Browser-only practice history across midnight and device time-zone changes."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import unittest

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]


class HistoryCalendarTest(unittest.TestCase):
    def test_today_while_history_remains_open(self):
        preview = subprocess.Popen(
            ["node", "tools/cloud-practice/preview.mjs"], cwd=ROOT,
            env={**os.environ, "HOST": "127.0.0.1", "PORT": "0"},
            stdout=subprocess.PIPE, text=True,
        )
        self.addCleanup(preview.stdout.close)
        self.addCleanup(preview.wait)
        self.addCleanup(preview.terminate)
        url = json.loads(preview.stdout.readline())["preview"]
        with sync_playwright() as driver:
            browser = driver.chromium.launch(executable_path=shutil.which("chromium"))
            context = browser.new_context(viewport={"width": 390, "height": 844})
            context.add_init_script("""let ticks=0;
                Date.now=()=>Date.parse('2026-11-01T03:55:00Z')+ticks;
                Object.defineProperty(performance,'now',{value:()=>ticks});
                window.advance=ms=>{ticks+=ms};""")
            page = context.new_page()
            device = context.new_cdp_session(page)
            def zone(value):
                device.send("Emulation.setTimezoneOverride", {"timezoneId": value})
            zone("America/New_York")
            page.goto(url)
            page.locator("#start").click()
            expect(page.locator("body")).to_have_attribute("data-session-state", "running")
            page.evaluate("advance(70000)")
            page.locator("#end").click()
            expect(page.locator("#summary-saved")).to_contain_text("已保存")
            page.locator("#session-summary a[data-view=history]").click()
            page.locator("#history-filters > summary").click()
            page.locator("#history-period").select_option("today")
            stats = page.locator("#history-range-stats")
            expect(stats).to_contain_text("筛选范围1条")
            expect(page.locator("#history-list")).to_contain_text("10月31日")
            page.evaluate("advance(300000)")
            expect(stats).to_contain_text("筛选范围0条")
            expect(page.locator("#history-list .history-row")).to_have_count(0)
            # UTC-10 is still on the original start date. The user stays on the same tab.
            zone("Pacific/Honolulu")
            page.evaluate("advance(60000)")
            expect(page.locator("#history-timezone")).to_contain_text("Pacific/Honolulu")
            expect(stats).to_contain_text("筛选范围1条")
            expect(page.locator("#history-list")).to_contain_text("10月31日")
            # Both 01:30 occurrences on the fall-back day belong to November 1 in New York.
            zone("America/New_York")
            page.evaluate("advance(Date.parse('2026-11-01T05:30Z')-Date.now())")
            expect(stats).to_contain_text("筛选范围0条")
            page.evaluate("advance(3600000)")
            expect(stats).to_contain_text("筛选范围0条")
            page.locator("#history-period").select_option("7d")
            expect(stats).to_contain_text("筛选范围1条")
            self.assertEqual(page.evaluate(
                "JSON.parse(localStorage.getItem('dharmagate.practice.v1')).history.length"), 1)
            print(json.dumps({"browser": browser.version, "todayCounts": [1, 0, 1],
                              "zones": ["America/New_York", "Pacific/Honolulu"],
                              "weeklyCountAfterFallBack": 1, "account": None}))


if __name__ == "__main__":
    unittest.main()
