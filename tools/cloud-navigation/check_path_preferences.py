"""Exercise the real public portal response in Chromium, with no external network."""
import json
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

base = "https://local.invalid"
worker = """
import {createPublicPortalApplication} from './apps/web/src/portal-routes.mjs';
import {SITE_NAV_CSS, SITE_NAV_STYLE_PATH} from './apps/web/src/site-navigation.mjs';
const paths=['/zh/practice','/_dharmagate/portal/style.css'];
const app=createPublicPortalApplication();
const files={};
for(const path of paths){
 const r=await app.fetch(new Request('https://local.invalid'+path));
 files[path]={headers:Object.fromEntries(r.headers),body:await r.text()};
}
files[SITE_NAV_STYLE_PATH]={headers:{'content-type':'text/css'},body:SITE_NAV_CSS};
console.log(JSON.stringify(files));
"""

def main():
    files = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", worker]))
    evidence = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
        for touch in (False, True):
            context = browser.new_context(viewport={"width":320 if touch else 1000, "height":800}, has_touch=touch)
            context.add_init_script("""
                localStorage.setItem('synthetic-notebook-canary','fixture');
                window.storageReads=[];
                const get=Storage.prototype.getItem;
                Storage.prototype.getItem=function(key){window.storageReads.push(key);return get.call(this,key)};
            """)
            page = context.new_page()
            requests = []

            def fulfill(route):
                url = urlsplit(route.request.url)
                requests.append((url.hostname, url.path, url.query, route.request.method))
                if url.hostname == "local.invalid" and url.path in files:
                    route.fulfill(**files[url.path])
                else:
                    route.abort()

            context.route("**/*", fulfill)
            page.goto(base + "/zh/practice", wait_until="networkidle")
            baseline = requests.copy()
            assert page.locator("#suggestion-off").is_checked()
            suggestions = page.locator(".suggestion:visible")
            assert suggestions.count() == 0
            for index, path in enumerate(("read-citation", "quiet-pause", "image-and-commentary")):
                choice = page.locator(f"#suggestion-{index}")
                if touch:
                    choice.tap()
                else:
                    choice.focus()
                    choice.press("Space")
                assert choice.is_checked()
                assert suggestions.count() == 1
                assert "根据你选择的目标" in suggestions.inner_text()
                link = suggestions.get_by_role("link")
                if touch:
                    link.tap()
                else:
                    link.focus()
                    link.press("Enter")
                target = page.locator("#goal-" + path)
                target.wait_for(state="visible")
                assert target.evaluate("node=>node.closest('details').open && document.activeElement===node")
                assert page.url.endswith("#goal-" + path)
            assert baseline == requests
            second = context.new_page()
            second.goto(base + "/zh/practice", wait_until="networkidle")
            assert second.locator("#suggestion-off").is_checked()
            second.close()
            baseline = requests.copy()
            page.locator("#suggestion-off").check()
            assert suggestions.count() == 0
            page.locator("#suggestion-1").check()
            page.get_by_role("button", name="重置选择").click()
            assert page.locator("#suggestion-off").is_checked() and suggestions.count() == 0
            assert baseline == requests
            assert not any(host != "local.invalid" or method != "GET" or query for host, _, query, method in requests)
            assert page.evaluate("storageReads.length===0 && localStorage.length===1 && localStorage.key(0)==='synthetic-notebook-canary' && sessionStorage.length===0 && document.cookie===''")
            evidence.append({"touch":touch, "goalsOpened":3, "focusInsidePath":True,
                             "offAndReset":True, "requestsOnPreferenceChange":0, "newStorageKeys":0, "notebookReads":0, "newTabDefaultsOff":True})
            context.close()
        browser.close()
    print(json.dumps(evidence))

if __name__ == "__main__":
    main()
