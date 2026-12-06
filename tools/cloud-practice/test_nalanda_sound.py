"""Local Chromium development checks for the optional Nalanda walk audio graph."""
import base64
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
import unittest
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
CAMPUS = "/monastery/earth/sites/DG-28/campus"
# Observe the actual nodes at the destination and the PCM supplied to a played source.
PROBE = """() => {
 const evidence=window.soundProbe={contexts:[],steps:[],beds:[],footstepConnections:[]};
 const Base=window.AudioContext;
 window.AudioContext=class extends Base {
  constructor(...args){super(...args);evidence.contexts.push(this)}
  createGain(){
   const gain=super.createGain(),connect=gain.connect.bind(gain),ctx=this;
   gain.connect=function(to,...args){
    if(to===ctx.destination){
     const meter=ctx.createAnalyser();meter.fftSize=1024;connect(meter);evidence.meter=meter;
     const capture=ctx.createMediaStreamDestination();connect(capture);evidence.capture=capture;
    }
    return connect(to,...args);
   };
   return gain;
  }
  createBufferSource(){
   const node=super.createBufferSource(),start=node.start.bind(node);
   const connect=node.connect.bind(node);
   node.connect=function(target,...rest){
    // Only step sources connect to a stereo pan; ambience connects to a filter.
    if(target instanceof StereoPannerNode){
     const entry={source:true,pan:true};
     evidence.footstepConnections.push(entry);
     for(const [key,owner] of [['source',node],['pan',target]]){
      const disconnect=owner.disconnect.bind(owner);
      owner.disconnect=function(...args){const result=disconnect(...args);entry[key]=false;return result;};
     }
    }
    return connect(target,...rest);
   };
   const ctx=this;
   node.start=function(...args){
    const pcm=node.buffer.getChannelData(0);
    let power=0,delta=0,tail=0;
    for(let i=1;i<pcm.length;i++){
     power+=pcm[i]*pcm[i];delta+=(pcm[i]-pcm[i-1])**2;
     if(i>node.buffer.sampleRate*.12)tail+=pcm[i]**2;
    }
    const row={duration:node.buffer.duration,stop:document.querySelector('#campus-canvas').dataset.stop,
      rms:Math.sqrt(power/pcm.length),differenceRatio:delta/power,latePowerFraction:tail/power};
    (node.loop?evidence.beds:evidence.steps).push(row);
    const result=start(...args);
    if(!node.loop&&evidence.suspendOnStep){evidence.suspendOnStep=false;ctx.suspend();}
    return result;
   };
   return node;
  }
 };
 evidence.record=()=>{
  const recorder=new MediaRecorder(evidence.capture.stream,{mimeType:'audio/webm;codecs=opus'});
  const chunks=[];
  recorder.ondataavailable=e=>chunks.push(e.data);
  evidence.recording=new Promise(resolve=>{recorder.onstop=async()=>{
   const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());
   resolve(btoa(Array.from(bytes,b=>String.fromCharCode(b)).join('')));
  }});
  recorder.start();evidence.finish=()=>{recorder.stop();return evidence.recording;};
 };
 evidence.peak=()=>{
  const values=new Float32Array(evidence.meter.fftSize);
  evidence.meter.getFloatTimeDomainData(values);
  return values.reduce((a,b)=>Math.max(a,Math.abs(b)),0);
 };
}"""


class CampusSoundTest(unittest.TestCase):
    def test_opt_in_steps_surfaces_mute_and_silent_fallback(self):
        with subprocess.Popen(["node","tools/cloud-practice/preview.mjs"],cwd=ROOT,stdout=subprocess.PIPE,
                              text=True,env={**os.environ,"PORT":"0","HOST":"127.0.0.1"}) as server:
            try:
                address=urlsplit(json.loads(server.stdout.readline())["preview"])
                url=f"{address.scheme}://{address.netloc}{CAMPUS}?lang=en"
                with sync_playwright() as driver:
                    browser=driver.chromium.launch(executable_path=shutil.which("chromium"),
                        args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
                    try:
                        self.check_walk(browser,url)
                    finally:
                        browser.close()
            finally:
                server.terminate()

    def check_walk(self,browser,url):
        page=browser.new_page(viewport={"width":800,"height":620})
        page.add_init_script(f"({PROBE})();")
        page.goto(url)
        canvas=page.locator("#campus-canvas")
        button=page.locator("#campus-sound")
        page.locator("#campus-start").click()
        expect(canvas).to_be_visible()
        expect(button).to_have_attribute("aria-pressed","false")
        def until(expression):
            deadline=time.monotonic()+16
            while time.monotonic()<deadline:
                if page.evaluate(expression):
                    return
                page.wait_for_timeout(40)
            self.fail(f"Expected {expression}; canvas {canvas.evaluate('c=>({...c.dataset})')}")
        evidence=os.environ.get("NALANDA_SOUND_EVIDENCE_DIR")
        output=Path(evidence) if evidence else None
        if output:
            output.mkdir(parents=True,exist_ok=True)
        def start_clip():
            if output:
                page.evaluate("soundProbe.record()")
        def end_clip(label):
            if output:
                page.wait_for_timeout(320)
                content=base64.b64decode(page.evaluate("soundProbe.finish()"))
                self.assertGreater(len(content),256)
                (output/(label+".webm")).write_bytes(content)
        def walk_until(expression,key="w"):
            canvas.focus()
            page.keyboard.down(key)
            try:
                until(expression)
            finally:
                page.keyboard.up(key)

        walk_until("Number(document.querySelector('#campus-canvas').dataset.z)<11.7")
        self.assertEqual(page.evaluate("soundProbe.contexts.length"),0)
        # Programmatic clicks (including navigation restoration) cannot unlock the sound.
        button.evaluate("el=>el.click()")
        self.assertEqual(page.evaluate("soundProbe.contexts.length"),0)
        button.click()
        until("soundProbe.beds.length>0 && soundProbe.peak()>0")
        start_clip()
        walk_until("soundProbe.steps.length>0")
        end_clip("open-path")
        ground=page.evaluate("soundProbe.steps[0]")
        self.assertEqual(ground["stop"],"path")
        before=page.evaluate("soundProbe.steps.length")
        page.wait_for_timeout(180)
        self.assertEqual(page.evaluate("soundProbe.steps.length"),before)
        # Guided repositioning changes ambience, without synthesizing a burst of steps.
        for _ in range(3):
            page.locator("#visit-next").click()
        expect(canvas).to_have_attribute("data-stop","gallery")
        self.assertEqual(page.evaluate("soundProbe.steps.length"),before)
        start_clip()
        walk_until("soundProbe.steps.some(row=>row.stop==='gallery')")
        end_clip("covered-gallery")
        gallery=page.evaluate("soundProbe.steps.find(row=>row.stop==='gallery')")
        self.assertGreater(gallery["latePowerFraction"],ground["latePowerFraction"])
        self.assertGreater(ground["differenceRatio"],gallery["differenceRatio"])
        peak=page.evaluate("soundProbe.peak()")
        page.locator("#visit-pause").click()
        until("soundProbe.peak()===0")
        page.locator("#visit-pause").click()
        button.click()
        expect(button).to_have_attribute("aria-pressed","false")
        until("soundProbe.contexts.every(c=>c.state==='closed')")
        z=float(canvas.get_attribute("data-z"))
        walk_until(f"Number(document.querySelector('#campus-canvas').dataset.z)<{z-.15}")
        button.click()
        until("soundProbe.contexts.at(-1).state==='running'")
        page.locator("#campus-close").click()
        until("soundProbe.contexts.every(c=>c.state==='closed')")
        for _ in range(2):
            page.locator("#campus-start").click()
            page.locator("#campus-quality").select_option("low")
            expect(button).to_have_attribute("aria-pressed","false")
            button.click()
            until("soundProbe.contexts.at(-1).state==='running' && soundProbe.peak()>0")
            page.evaluate("soundProbe.suspendOnStep=true")
            # Reopening retains the gallery pose. Walk along the gallery, away from the closed north wall.
            walk_until("!soundProbe.suspendOnStep && soundProbe.contexts.at(-1).state==='closed'",key="d")
            page.locator("#campus-close").click()
            until("soundProbe.footstepConnections.every(step=>!step.source&&!step.pan)")
        print(json.dumps({"ground":ground,"gallery":gallery,"galleryOutputPeak":peak,
                          "contextsClosed":page.evaluate("soundProbe.contexts.length")}))
        page.close()

        page=browser.new_page()
        page.add_init_script("window.AudioContext=undefined;window.webkitAudioContext=undefined")
        page.goto(url)
        page.locator("#campus-start").click()
        page.locator("#campus-sound").click()
        expect(page.locator("#campus-sound-status")).to_contain_text("Sound is unavailable")
        page.locator("#visit-next").click()
        expect(page.locator("#campus-canvas")).to_have_attribute("data-stop","temple-3")
        page.close()


if __name__ == "__main__":
    unittest.main()
