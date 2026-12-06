"""Record HTTP body sizes, cache headers and browser fallbacks for a local Earth checkout."""
import argparse
import json
import os
import shutil
import subprocess
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright

EARTH = "/monastery/earth"
CAMPUS = EARTH + "/sites/DG-28/campus"


def geometry_by_script(root):
    # Use the exact serialized scene data which the server embeds in each script.
    source = """
      import {firstVisitLayout} from './apps/web/src/earth/first-visit.mjs';
      import {campusBlocks, campusPath} from './apps/web/src/earth/nalanda-campus-model.mjs';
      const entries = [[campusPath+'/walk.js', campusBlocks]];
      for (const [id, area] of [['DG-23','intro-walk'], ['DG-01','foothill'],
           ['DG-01','mid-slope'], ['DG-01','summit'], ['DG-61','walk']]) {
        entries.push(['/monastery/earth/sites/'+id+'/first-walk.js?area='+area,
                      firstVisitLayout(id,area).blocks]);
      }
      console.log(JSON.stringify(Object.fromEntries(entries)));
    """
    return json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", source], cwd=root, text=True,
    ))


def read_response(url):
    try:
        response = urlopen(Request(url, headers={"Accept-Encoding": "identity"}), timeout=10)
    except HTTPError as error:
        response = error
    with response:
        return response.status, response.headers, response.read()


def browser_fallbacks(base):
    with sync_playwright() as driver:
        browser = driver.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page()
        failures = []
        page.on("requestfailed", lambda req: failures.append(urlsplit(req.url).path))
        page.route("**/*.js*", lambda route: route.abort())
        page.goto(base + EARTH + "?lang=en&q=DG-28")
        primary = page.locator("#DG-28 a[data-site-primary]")
        (primary if primary.count() else page.locator("#DG-28 a")).click()
        if urlsplit(page.url).path != CAMPUS:  # Baselines before the direct campus entry.
            page.get_by_role("link", name="Enter the ancient Nalanda campus").click()
        expect(page.locator("#campus-start")).to_be_hidden()
        page.locator("#route-text-link").click()
        expect(page.locator("#route-observation")).to_be_visible()
        expect(page.locator("#route-sources a").first).to_be_visible()
        page.locator("[data-return-stop]").click()
        assert page.url.split("#")[-1] == "stop-temple-3"
        assert {EARTH + "/directory-interaction.js", CAMPUS + "/walk.js"} <= set(failures)
        page.wait_for_load_state("load")
        page.unroute_all(behavior="wait")
        browser.close()
        return {"abortedScripts": sorted(set(failures)), "directoryLinkUsable": True,
                "textStopAndSourcesUsable": True, "returnAnchor": "stop-temple-3"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    geometry = geometry_by_script(args.root)
    globe_client = (args.root / "apps/web/src/earth/globe-preview-client.mjs").read_bytes()
    paths = {
        EARTH + "?lang=en": "directory", EARTH + "/directory-interaction.js": "directory script",
        EARTH + "/map-interaction.css": "map stylesheet",
        EARTH + "/sites/DG-23?lang=en": "site page", CAMPUS + "?lang=en": "campus page",
        EARTH + "/sites/DG-28/route-notes?lang=en": "text route",
        EARTH + "/missing-resource.js": "unrecognized path",
        **dict.fromkeys(geometry, "walk script with embedded geometry"),
    }
    server = subprocess.Popen(
        ["node", "tools/cloud-practice/preview.mjs"], cwd=args.root,
        env={**os.environ, "HOST": "127.0.0.1", "PORT": "0"}, stdout=subprocess.PIPE, text=True,
    )
    try:
        address = urlsplit(json.loads(server.stdout.readline())["preview"])
        base = f"{address.scheme}://{address.netloc}"
        rows = []
        for path, kind in paths.items():
            status, headers, body = read_response(base + path)
            assert status == (404 if kind == "unrecognized path" else 200), (path, status)
            row = {"path": path, "type": kind, "status": status, "bodyBytes": len(body),
                   "cacheControl": headers.get("Cache-Control"), "etag": headers.get("ETag"),
                   "contentEncoding": headers.get("Content-Encoding", "identity")}
            if path in geometry:
                encoded = json.dumps(geometry[path], separators=(",", ":")).encode()
                assert encoded in body, path
                row.update(embeddedGeometryBytes=len(encoded), primitiveCount=len(geometry[path]))
            rows.append(row)
        report = {
            "scope": "Loopback development preview. Sizes are HTTP body bytes with identity encoding. "
                     "Local geometry includes original ground, paths and landmarks inside the walk script. "
                     "There is no separate surveyed terrain payload in these routes.",
            "globeClientSource": {
                "fileBytes": len(globe_client),
                "usesEllipsoidTerrainProvider": b"new Cesium.EllipsoidTerrainProvider()" in globe_client,
                "scope": "Recovered map client source. The separate map host and its CDN headers are outside this preview.",
            },
            "resources": rows, "browserFailures": browser_fallbacks(base),
        }
        args.output.write_text(json.dumps(report, indent=2) + "\n")
    finally:
        server.terminate()
        server.wait()


if __name__ == "__main__":
    main()
