"""Regenerate DG-046 from the original worklist, application and a local Chromium run."""
import argparse
import asyncio
import csv
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
REGISTRY = ROOT / "tools/cloud-practice/baselines"
SOURCE = "apps/web/src/earth/site-directory-data.mjs"
IDS = [f"DG-{number:02}" for number in range(1, 82)]


def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def local_url(url):
    u = urlsplit(url)
    return u.path + ("?" + u.query if u.query else "") + ("#" + u.fragment if u.fragment else "")


def previous_records(site):
    """Point to actual checked-in records, never label an arbitrary JSON file a passing test."""
    dirs = [p for p in REGISTRY.glob(f"development-r*/site-{site}") if re.fullmatch(r"development-r\d+",p.parent.name)]
    result = []
    for d in sorted(dirs, key=lambda p:int(p.parent.name.split("-r")[1]), reverse=True):
        files = [str(p.relative_to(ROOT)) for p in sorted(d.glob("*")) if p.is_file() and p.suffix in (".json", ".md", ".log")]
        if files:
            result.append({"round":d.parent.name, "records":files})
    return result


def site_rows(rows, key):
    selected={}
    for row in rows:
        value=row[key]
        if not value.startswith("site:") or "/" in value:
            continue
        site=value.removeprefix("site:")
        if site not in IDS or site in selected:
            raise ValueError(f"Unexpected or duplicate {key}: {value}")
        selected[site]=row
    missing=set(IDS)-selected.keys()
    if missing:
        raise ValueError(f"Missing {key}: {sorted(missing)}")
    return selected


def check_target(url, site, lang):
    target=urlsplit(url)
    site_path=f"/monastery/earth/sites/{site}"
    belongs=target.path==site_path or target.path.startswith(site_path+"/")
    if not belongs or parse_qs(target.query).get("lang")!=[lang]:
        raise ValueError(f"Directory target mismatch for {site}/{lang}: {url}")


async def observe_projected_models(page, origin):
    entries = await page.locator("[data-tower-quick]").evaluate_all(
        "links => links.map(a => ({siteModel:a.dataset.towerQuick, url:a.href}))")
    results = []
    for entry in entries:
        url = entry["url"]
        if not url.startswith(origin + "/"):
            continue
        response = await page.goto(url)
        view = page.locator("[data-tower][data-view]")
        record = {"model": entry["siteModel"], "path": local_url(url), "viewChanged": False}
        results.append(record)
        if not response or not response.ok or await view.count() != 1:
            continue
        if await view.get_attribute("data-tower") != entry["siteModel"] or not await view.is_visible():
            continue
        faces = view.locator("[data-part]")
        initial = await faces.evaluate_all("nodes => nodes.map(n => n.style.cssText)")
        next_view = page.locator("[data-tower-right]")
        if not initial or await next_view.count() != 1:
            continue
        target = await next_view.evaluate("a => a.href")
        if not target.startswith(origin + "/"):
            continue
        original_pose = await view.get_attribute("data-view")
        await next_view.click()
        if await view.count() != 1 or await view.get_attribute("data-tower") != entry["siteModel"]:
            continue
        updated = await faces.evaluate_all("nodes => nodes.map(n => n.style.cssText)")
        record.update(faces=len(updated), firstView=original_pose, secondView=await view.get_attribute("data-view"))
        record["viewChanged"] = bool(updated and updated != initial and record["secondView"] != original_pose)
    return results


async def visit_site(ctx, origin, site, lang, listing):
    path = f"/monastery/earth/sites/{site}?lang={lang}"
    http = await ctx.request.get(origin + path)
    html = await http.text()
    assert http.ok and f'data-site-id="{site}"' in html, (site, lang, http.status)
    await http.dispose()
    page = await ctx.new_page()
    script_responses = {}
    def observe(response):
        if response.request.resource_type == "script":
            script_responses[response.url] = response
    page.on("response", observe)
    try:
        response = await page.goto(origin + path, wait_until="domcontentloaded")
        archive = await page.evaluate("""() => {
          const scope=document.querySelector('[data-visit-type]'), title=document.querySelector('#site-title');
          return {id:title.dataset.siteId,title:title.textContent,kind:scope.dataset.visitType,
            scope:scope.querySelector('p').textContent.trim(),
            introduction:document.querySelector('[aria-labelledby="site-introduction"] p')?.textContent.trim()||null,
            guideHeadings:[...document.querySelectorAll('main h2,main h3')].map(h=>h.textContent.trim()).filter(Boolean),
            sources:[...document.querySelectorAll('[id^="source-"] a[href^="https://"]')].map(a=>a.href),
            readings:[...new Set([...document.querySelectorAll('main a[href]')].filter(a=>{
              const u=new URL(a.getAttribute('href'),location.href);return u.origin===location.origin && (u.searchParams.has('reading')||u.pathname.startsWith('/canon/'));
            }).map(a=>{const u=new URL(a.getAttribute('href'),location.href);return u.pathname+u.search+u.hash;}))]};
        }""")
        assert response.ok and archive["id"] == site and archive["title"], (site, lang, archive)
        entry = listing[site]
        check_target(entry["href"],site,lang)
        primary = await page.goto(origin + entry["href"],wait_until="domcontentloaded")
        check_target(page.url,site,lang)
        anchor = urlsplit(entry["href"]).fragment
        if anchor:
            assert await page.evaluate("id=>Boolean(document.getElementById(id))",anchor), (site, lang, anchor)
        if primary is None:
            assert (urlsplit(entry["href"]).path,urlsplit(entry["href"]).query)==(urlsplit(path).path,urlsplit(path).query)
            assert local_url(page.url)==entry["href"]
        else:
            assert primary.ok, (site,lang,primary.status)
        geometry = []
        scene_modules = []
        for element in await page.locator("#walk-geometry").all():
            url = await element.evaluate("e => e.src")
            asset = script_responses.get(url)
            same_origin = url.startswith(origin + "/")
            mime = asset.headers.get("content-type", "").split(";")[0].strip().lower() if asset else None
            item = {"path":local_url(url) if same_origin else None, "sameOrigin":same_origin,
                    "httpStatus":asset.status if asset else None, "mime":mime, "ready":False}
            if same_origin and asset and asset.ok and mime in ("application/javascript","text/javascript"):
                data = await asset.body()
                item.update(bytes=len(data), sha256=hashlib.sha256(data).hexdigest())
                if data:
                    geometry.append(item["path"])
                    item["ready"] = await element.get_attribute("data-ready") == "true"
            scene_modules.append(item)
        assert entry["href"].startswith(f"/monastery/earth/sites/{site}"), entry
        projected = await observe_projected_models(page, origin)
        return {"localHttp":{"archive":path,"status":http.status,"identityMatched":True},
                "browser":{"archive":path,"status":response.status,"title":archive["title"],"directoryTarget":entry["href"],
                    "primaryLabel":entry["label"],"scope":archive["scope"],"kind":archive["kind"],"primaryStatus":primary.status if primary else response.status,"sameDocumentAnchor":primary is None,
                    "anchorResolved":bool(anchor),"sceneScriptsRetrieved":geometry,"sceneModules":scene_modules,"projectedModels":projected,
                    "introduction":archive["introduction"],"archiveSourceLinks":archive["sources"],"headings":archive["guideHeadings"],
                    "readingLinksListed":archive["readings"]}}
    finally:
        await page.close()


async def browser_run(origin):
    result={id_:{} for id_ in IDS}
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=shutil.which("chromium"))
        try:
            ctx=await browser.new_context(viewport={"width":1080,"height":800})
            await ctx.route(re.compile("^https?://"), lambda r: r.continue_() if r.request.url.startswith(origin+"/") else r.abort())
            listing_page=await ctx.new_page()
            for lang in ("zh","en"):
                response=await listing_page.goto(origin+"/monastery/earth?lang="+lang,wait_until="domcontentloaded")
                rows=await listing_page.locator("li[id^=DG-]").evaluate_all("""els=>els.map(e=>{
                  const a=e.querySelector('[data-site-primary]'),u=new URL(a.getAttribute('href'),location.href);return [e.id,{href:u.pathname+u.search+u.hash,label:a.textContent.trim()}]})""")
                assert response.ok and sorted(id_ for id_,_ in rows)==IDS
                listings=dict(rows)
                for offset in range(0,len(IDS),4):
                    group=IDS[offset:offset+4]
                    records=await asyncio.gather(*(visit_site(ctx,origin,id_,lang,listings) for id_ in group))
                    for id_, record in zip(group,records):
                        result[id_][lang]=record
            return browser.version,result
        finally:
            await browser.close()


def main(worklist, receipt_file, out, baseline):
    worklist_bytes=worklist.read_bytes()
    receipt_bytes=receipt_file.read_bytes()
    checklist=json.loads(worklist_bytes)
    original=site_rows(checklist,"id")
    with io.StringIO(receipt_bytes.decode("utf-8-sig"),newline="") as f:
        receipts=site_rows(csv.DictReader(f),"清单编号")
    audit=json.loads(subprocess.check_output(["node","apps/web/tools/audit-earth-directory.mjs"],cwd=ROOT))
    assert not audit["structuralErrors"] and sorted(r["id"] for r in audit["rows"])==IDS
    calibration={r["id"]:r for r in audit["walkCalibration"]}
    server=subprocess.Popen(["node","tools/cloud-practice/preview.mjs"],cwd=ROOT,env={**os.environ,"HOST":"127.0.0.1","PORT":"0"},stdout=subprocess.PIPE,text=True)
    try:
        info=json.loads(server.stdout.readline())
        origin="http://"+urlsplit(info["preview"]).netloc
        browser_version, browsing=asyncio.run(browser_run(origin))
    finally:
        server.terminate()
        server.wait()
    out.mkdir(exist_ok=True,parents=True)
    (out/"sites").mkdir(exist_ok=True)
    scenes=[]; planned=[]; measured=[]; summary=[]
    projected_sites=[]
    mapped_points=[]
    ranked={entry["id"]:entry for entry in audit["ranked"]}
    reviewed_assets={str(f.relative_to(ROOT)):digest(f) for f in sorted((ROOT/"apps/web/src/earth").glob("*.mjs"))}
    for r in audit["rows"]:
        id_=r["id"]; design=original[id_]; receipt=receipts[id_]; runs=browsing[id_]
        current=runs["zh"]["browser"]
        assert current["kind"]==runs["en"]["browser"]["kind"]
        is_scene=all(any(module["ready"] for module in run["browser"]["sceneModules"]) for run in runs.values())
        observed_models = [{m["model"] for m in run["browser"]["projectedModels"] if m["viewChanged"]} for run in runs.values()]
        if set.intersection(*observed_models):
            projected_sites.append(id_)
        refs=r["institutionalSources"]
        if r["locationStatus"]=="source-referenced":
            mapped_points.append(id_)
        for lang,run in runs.items():
            missing={s["href"] for s in refs}-set(run["browser"]["archiveSourceLinks"])
            if missing:
                raise ValueError(f"Missing archive sources for {id_}/{lang}: {sorted(missing)}")
        legacy=design["title"].endswith("scene_code_present_acceptance_unknown")
        if legacy:planned.append(id_)
        if is_scene:scenes.append(id_)
        route=calibration.get(id_)
        if route and route["measuredRoute"]:measured.append({"id":id_,"reference":route["measuredRoute"]})
        records=previous_records(id_)
        extra=[]
        if id_ in ranked:
            for name in [f"ten-index-r59/prior-walks/{id_}.json", f"ten-index-r59/R57-plus-26.06/{id_}/record.json"]:
                if (REGISTRY/name).is_file():extra.append(str((REGISTRY/name).relative_to(ROOT)))
        if id_=="DG-28":
            extra += [str(f.relative_to(ROOT)) for f in sorted((REGISTRY/"nalanda-route-r61").glob("rechecked-*.json"))]
        extra_rounds={"DG-01":"baoguo","DG-28":"rajgir"}
        if id_ in extra_rounds:
            extra.extend(str(f.relative_to(ROOT)) for f in sorted((REGISTRY/"development-r91"/extra_rounds[id_]).glob("*.json")))
        if id_=="DG-03" and (REGISTRY/"development-r91/site-DG-03.json").exists():
            extra.append(str((REGISTRY/"development-r91/site-DG-03.json").relative_to(ROOT)))
        reference_sections=[]
        if id_=="DG-28" and (ROOT/"apps/web/src/earth/rajgir-landmarks.mjs").exists():
            reference_sections=[{"source":"apps/web/src/earth/rajgir-landmarks.mjs","officialSource":"nma-rajgir-monuments","start":"Shree Lakshmi Narayan Temple / Kund","waypoints":[{"id":"rajgir-baithka","cumulativeSteps":116},{"id":"rajgir-caves","cumulativeSteps":560}],"scope":"文物记录的累计台阶数；缺少实测折线与高差。"}]
        record={"id":id_,"names":r["names"],"region":r["region"],"design":{"checklistId":design["id"],"originalStatus":design["title"].split()[-1],
                "checklistScope": "逐站规划要求；界面观察标题来自当前实现。","implementedObservationOutline":{"zh":current["headings"],"en":runs["en"]["browser"]["headings"]},
                "rankedDesignInputs":ranked.get(id_,{}).get("wayfindingEvidence"),"nextStep":design["下一步"],"criterion":design["验收标准"]},"implementation":{"directory":SOURCE,"primary":current["directoryTarget"],
                "observedScope":current["kind"],"sourceReferencedPosition":r["position"],"locationStatus":r["locationStatus"],
                "sources":refs,"physicalScopeAndOutstandingInputs":receipt["待接条件"],"previousDevelopmentNote":receipt["云端开发进展"],
                "previousDevelopmentEvidence":receipt["整项完成证据"],"localWalkModel":route,"priorSiteRecords":records,"priorSceneOrSiteSupplement":extra},
                "browserVersion":browser_version,"checks":runs,
                "production":{"status":"unknown","reason":"未提供本站当前精确生产构建、资产及对应线上检查回执。"},
                "humanAcceptance":{"status":"unknown","reason":"未提供本站针对上述范围的真人正式验收记录。"},
                "cartography":{"siteSegmentInventory":r["cartography"]["inventoryDenominator"],"registeredRoutes":r["cartography"]["registeredRoutes"],"fieldSurvey":r["cartography"]["fieldSurvey"],"publishedRouteDescriptions":reference_sections,"measuredRouteReference":route["measuredRoute"] if route else None}}
        dump(out/"sites"/f"{id_}.json",record)
        summary.append({"id":id_,"name":r["names"]["zh"],"kind":current["kind"],"scene":is_scene,"legacyScene":legacy,"sources":len(refs),"record":f"sites/{id_}.json","previous":records[0]["records"] if records else []})
    route_references=[{"site":r["id"],**item} for r in audit["rows"] for item in r["cartography"]["registeredRoutes"]]
    reference_counts={kind:sum(item["kind"]==kind for item in route_references) for kind in sorted({item["kind"] for item in route_references})}
    totals={"directory":{"denominator":len(IDS),"sitesWithSourcedPoint":len(mapped_points),"sitesAwaitingPoint":sorted(set(IDS)-set(mapped_points)),"localArchiveIdVerified":len(browsing),"chromiumArchiveAndPrimaryVerified":len(browsing)},
            "scene":{"unit":"稳定站点 ID；同站多个片区合为一站","originalSceneCodeSites":planned,"originalDenominator":len(planned),
            "projectedModelSites":projected_sites,"currentPrimaryWithSceneAsset":scenes,"currentCount":len(scenes),"originalWithoutRecoveredPrimary":sorted(set(planned)-set(scenes)),
            "scope":"中英文主入口均由 Chromium 实际收到同源 JavaScript，模块置位 data-ready。响应、字节指纹与就绪状态逐语言记录。进入场景、控制与全程步行另列。"},
            "cartographicSegments":{"unit":"有独立起讫和制图依据的路段","inventoryDenominator":None,"registeredMeasuredRouteRefs":measured,"registeredRouteReferenceCounts":reference_counts,"registeredRouteReferences":route_references,
            "scope":"当前输入未提供完整路段清册。坐标点、峨眉文化地点和数字步道里程不计为已制图路段。"}}
    info={"checklist":"DG-046","baseline":baseline,"worklistSha256":hashlib.sha256(worklist_bytes).hexdigest(),"receiptSha256":hashlib.sha256(receipt_bytes).hexdigest(),"earthModuleSha256":reviewed_assets,
          "directorySourceSha256":digest(ROOT/SOURCE),"browserVersion":browser_version,"denominators":totals,"rows":summary}
    dump(out/"index.json",info)
    lines=["# DG-046 全球道场逐站开发证据","",f"{baseline}。本地 Chromium {browser_version} 对 81 个编号逐一打开中英文地点档案和两个语言目录给出的主入口，核对站点身份、锚点与来源链接。每条记录分别列出设计、实现、HTTP 自检、浏览器结果、精确生产版本和真人验收。","",
           f"目录分母为 81 站，其中 {len(mapped_points)} 站有来源坐标。原清单标注 {len(planned)} 站已有场景代码，当前主入口有 {len(scenes)} 站的中英文场景脚本均已在真实入口就绪。另有 {len(projected_sites)} 站从档案入口可打开双语构件模型并转动机位。原标记中缺少已就绪脚本的入口为 {', '.join(totals['scene']['originalWithoutRecoveredPrimary']) or '无'}。", "",
           f"制图路段分母未知。可查机构发布 GPX 的整条路线有 {reference_counts.get('publisher-gpx',0)} 条；另有累计步数或文字说明的路段 {sum(reference_counts.values())-reference_counts.get('publisher-gpx',0)} 条。共有路段未去重，机构发布的路线不能替代本站实测或完整路网分母。每站记录保留坐标出处、已有模型和现场测量缺口。生产及真人两层尚缺逐站可核验回执，统一保留未知。","","| 稳定编号 | 地点 | 当前主入口范围 | 来源条数 | 既有站级证据 | 本地 / Chromium | 生产 / 真人 |","|---|---|---|---:|---|---|---|"]
    kinds={"campus":"校园步行","walk":"步行","archive":"地点档案","text":"文字导览"}
    for row in summary:
        choices=sorted(row["previous"],key=lambda p:(not any(k in Path(p).name for k in ("browser","evidence","result","en.json","site-route")),not p.endswith(".json"),p))
        prior=("[站级专项]("+os.path.relpath(ROOT/choices[0],out)+")") if choices else "待补"
        lines.append(f"| [{row['id']}]({row['record']}) | {row['name']} | {kinds[row['kind']]} | {row['sources']} | {prior} | 中英通过 / 中英通过 | 未知 / 未知 |")
    lines += ["", "逐站 JSON 中，checks 列出本次本地 HTTP 及浏览器证据，implementation.sources 保留机构、来源类型与页面地址；priorSiteRecords 和 priorSceneOrSiteSupplement 路径均相对于仓库根目录。档案页列出的读经链接在本次 81 站遍历中只作发现，具体读经、步行、触屏返回以站级专项回放为据。", "", "[机器可读总表](index.json)"]
    (out/"README.md").write_text("\n".join(lines)+"\n")
    print(json.dumps(totals,ensure_ascii=False))


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--worklist",type=Path,required=True)
    parser.add_argument("--receipts",type=Path,required=True)
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--baseline",required=True)
    args=parser.parse_args()
    main(args.worklist,args.receipts,args.out,args.baseline)
