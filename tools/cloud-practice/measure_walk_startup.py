"""Measure cold local directory and first-person startup. Requires Playwright and Chromium."""
import argparse
import json
import os
import platform
import shutil
import statistics
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import Locator, expect, sync_playwright


def measure_sample(browser, base, profile, settings, iteration, detailed=False, phases=False):
    context = browser.new_context(**settings)
    try:
        if detailed:
            probe=Path(__file__).with_name('walk_startup_probe.js').read_text()
            if phases:
                probe=Path(__file__).with_name('walk_startup_phases.js').read_text()+'\n'+probe
            context.add_init_script(script=probe)
        page = context.new_page()
        cdp = context.new_cdp_session(page)
        cdp.send("Network.enable")
        cdp.send("Network.setCacheDisabled", {"cacheDisabled": True})
        cdp.send("Network.emulateNetworkConditions", {
            "offline": False, "latency": 80, "downloadThroughput": 200000,
            "uploadThroughput": 93750,
        })
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})

        page.goto(base + "/monastery/earth?lang=en", wait_until="commit")
        page.locator("#directory-results li a").first.click(trial=True)
        selectable = round(page.evaluate("performance.now()"))

        directory_timing=page.evaluate('''() => {
          const n=performance.getEntriesByType('navigation')[0],a=document.querySelector('#directory-results li a');
          return {responseStart:n.responseStart,responseEnd:n.responseEnd,domInteractive:n.domInteractive,
            domContentLoaded:n.domContentLoadedEventEnd,load:n.loadEventEnd,
            firstContentfulPaint:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
            resultTop:a.getBoundingClientRect().top,scrollY,documentHeight:document.documentElement.scrollHeight,
            longTasks:window.startupLongTasks,linkSeen:window.firstLinkSeen};
        }''') if phases else None
        directory_assets = page.evaluate("coldWalkResources()") if detailed else []
        activate = Locator.tap if settings.get("has_touch") else Locator.click
        activate(page.locator("#DG-23 a").first)
        activate(page.locator("#campus-start"))
        canvas = page.locator("#campus-canvas")
        expect(canvas).to_have_attribute("data-z", "12.00")
        renderer = canvas.evaluate("""canvas => {
            const gl = canvas.getContext('webgl');
            const info = gl.getExtension('WEBGL_debug_renderer_info');
            return gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
        }""")
        if settings.get("has_touch"):
            button = page.locator("[data-action=forward]")
            button.scroll_into_view_if_needed()
            box = button.bounding_box()
            cdp.send("Input.dispatchTouchEvent", {
                "type": "touchStart", "touchPoints": [{"x": box["x"] + 10, "y": box["y"] + 10}],
            })
        else:
            canvas.focus()
            page.keyboard.down("w")
        expect(canvas).not_to_have_attribute("data-z", "12.00")
        assert float(canvas.get_attribute("data-z")) < 12.0
        moving = round(page.evaluate("performance.now()"))
        extra = {}
        if detailed:
            stats = page.evaluate("coldWalkStats")
            assert stats['startPointer'] == ('touch' if settings.get("has_touch") else 'mouse'),stats
            assert 0 < stats['startInteractionMs'] <= stats['firstFrameMs'] <= stats['inputMs'] < stats['motionMs'],stats
            extra = {'startPointer':stats['startPointer'],
                     'firstFrameMs':round(stats['firstFrameMs'],2),
                     'startToFrameMs':round(stats['firstFrameMs']-stats['startInteractionMs'],2),
                     'inputToMotionMs':round(stats['motionMs']-stats['inputMs'],2),
                     'resources':{'directory':directory_assets,'walk':page.evaluate("coldWalkResources()")}}
            if phases:
                extra['directoryPhases']=directory_timing
                extra['eventsMs']=stats
                extra['firstFrameCalls']=page.evaluate('coldWalkPhases')
        return {**extra, "profile": profile, "iteration": iteration, "selectableMs": selectable,
                "movingMs": moving, "renderer": renderer}
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, help="Checkout to measure")
    parser.add_argument("output", type=Path, help="JSON result path")
    args = parser.parse_args()
    server = subprocess.Popen(
        ["node", "tools/cloud-practice/preview.mjs"], cwd=args.root,
        env={**os.environ, "HOST": "127.0.0.1", "PORT": "0"}, stdout=subprocess.PIPE, text=True,
    )
    try:
        address = urlsplit(json.loads(server.stdout.readline())["preview"])
        base = f"{address.scheme}://{address.netloc}"
        with sync_playwright() as driver:
            browser = driver.chromium.launch(
                executable_path=shutil.which("chromium"),
                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
            )
            profiles = {
                "desktop": {"viewport": {"width": 1280, "height": 800}, "device_scale_factor": 1},
                "Pixel 7": driver.devices["Pixel 7"],
            }
            samples = [measure_sample(browser, base, name, settings, iteration)
                       for name, settings in profiles.items() for iteration in range(1, 4)]
            cpu = next((line.split(":", 1)[1].strip() for line in Path("/proc/cpuinfo").read_text().splitlines()
                        if line.startswith("model name")), None)
            report = {
                "system": platform.system(), "architecture": platform.machine(),
                "cpu": cpu, "browser": browser.version, "profiles": profiles,
                "rate": {"latencyMs": 80, "downloadBytesS": 200000, "uploadBytesS": 93750,
                         "cpuSlowdown": 4, "httpCache": "disabled"},
                "definitions": {
                    "selectableMs": "Directory navigation start until its first result passes click actionability.",
                    "movingMs": "DG-23 navigation start until camera movement after start and input, including automation overhead.",
                },
                "samples": samples,
                "medianMs": {name: {key: statistics.median(s[key] for s in samples if s["profile"] == name)
                                    for key in ("selectableMs", "movingMs")} for name in profiles},
            }
            args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    finally:
        server.terminate()
        server.wait()


if __name__ == "__main__":
    main()
