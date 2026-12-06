"""Record the integrated WebGL walk from the southern entrance through the M9 sill and back outside."""
import argparse
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from check_walk_motion import CLOCK, ROOT
from check_nalanda_four_destinations import CampusJourney

# Observe the arguments actually sent to the active program. Keep GPU readback out of the physics loop.
GPU_TAP = """(() => {
  const gl = WebGLRenderingContext.prototype, names = new WeakMap();
  const locate = gl.getUniformLocation;
  gl.getUniformLocation = function(program,name) {
    const location = locate.call(this,program,name);
    if (location) names.set(location,name);
    return location;
  };
  const pose = window.sceneUniforms = {};
  for(const method of ['uniform3f','uniform1f']) {
    const apply = gl[method];
    gl[method] = function(location,...values) {
      const name=names.get(location);
      if(this.canvas.id==='campus-canvas' && ['camera','eye','pitch'].includes(name)) pose[name]=values;
      return apply.call(this,location,...values);
    };
  }
})();"""

SAMPLE = """([count,delta])=>{
  const c=document.getElementById('campus-canvas'),out=[];
  for(let i=0;i<count;i++){
    stepWalkFrame(delta);
    const u=window.sceneUniforms;
    out.push([...u.camera,...u.eye,...u.pitch,Number(c.dataset.ground),c.dataset.stop,c.dataset.space]);
  }
  return out;
}"""

# The open-campus spine and M9 approach from the existing floor/roof threshold replay.
ROUTE = [
    ('temple-3', 'z', 6.9, 'open'), ('main junction', 'z', 2.05, 'open'),
    ('west entrance', 'x', 2.2, 'gateway'), ('court', 'x', 6.2, 'open'),
    ('north eave', 'z', .28, 'gallery'), ('gallery', 'z', -.95, 'gallery'),
    ('sill inward', 'x', 10, 'threshold'), ('cell', 'x', 11.55, 'cell'),
    ('sill outward', 'x', 10, 'threshold'), ('gallery return', 'x', 6.2, 'gallery'),
    ('down court steps', 'z', 2.05, 'open'), ('west gate outward', 'x', 2.2, 'gateway'),
    ('open main axis', 'x', .05, 'open'), ('temple-14', 'z', -8.25, 'open')
]


class RecordedWalk(CampusJourney):
    def __init__(self, context, origin, touch):
        self.touch = touch
        self.page = context.new_page()
        self.page.add_init_script(GPU_TAP)
        self.page.goto(origin + '/monastery/earth?lang=en&q=DG-28')
        self.activate(self.page.locator('#DG-28 [data-site-primary]'))
        self.activate(self.page.locator('#campus-start'))
        self.canvas = self.page.locator('#campus-canvas')
        expect(self.canvas).to_be_focused()
        self.page.locator('#campus-quality').select_option('low')
        self.canvas.focus()
        self.page.wait_for_timeout(200)
        self.session = context.new_cdp_session(self.page) if touch else None
        self.page.evaluate(CLOCK, 'fixedInput')

    def travel(self, axis, target):
        index = 0 if axis == 'x' else 1
        samples = self.page.evaluate(SAMPLE, [1, 0])
        for _ in range(5):
            delta = target - samples[-1][index]
            if abs(delta) < .09:
                return samples
            key = ('d' if delta > 0 else 'a') if axis == 'x' else ('s' if delta > 0 else 'w')
            self.press(key)
            samples.extend(self.page.evaluate(SAMPLE, [1, 0]))
            count = max(2, round((abs(delta) + .0585) * 60 / 2.34))
            samples.extend(self.page.evaluate(SAMPLE, [count, 1000/60]))
            self.release(key)
            samples.extend(self.page.evaluate(SAMPLE, [12, 1000/60]))
        raise AssertionError((axis, target, samples[-1]))


def exercise(browser, origin, width, output):
    touch = width == 390
    context = browser.new_context(viewport={'width': width, 'height': 844 if touch else 800},
                                  has_touch=touch, is_mobile=touch, reduced_motion='reduce')
    try:
        walk = RecordedWalk(context, origin, touch)
        legs = []
        previous = None
        for label, axis, target, space in ROUTE:
            frames = walk.travel(axis, target)
            assert frames[-1][-1] == space, (label, frames[-1])
            distances = []
            spatial_steps = []
            for frame in frames:
                assert all(math.isfinite(n) for n in frame[:6])
                if previous:
                    distances.append(math.dist(previous[:2], frame[:2]))
                    spatial_steps.append(math.hypot(distances[-1], frame[3] - previous[3]))
                previous = frame
            max_step = max(distances, default=0)
            assert max_step < .05, (label, max_step)
            legs.append({'leg': label, 'maxHorizontalStep': max_step,
                         'maxCameraStep3D': max(spatial_steps, default=0), 'end': frames[-1], 'frames': frames})
        assert [leg['end'][-2] for leg in legs if leg['leg'] in ['temple-3','cell','temple-14']] == [
            'temple-3','cell','temple-14']
        result = {'width':width,'input':'emulated touch' if touch else 'keyboard',
                  'scene':'current Nalanda campus incl. M9','clock':'controlled 60 Hz; Chromium SwiftShader',
                  'columns':['camera.x','camera.z','camera.yaw','eye','pitch','ground','stop','space'],
                  'units':'scene units; yaw and pitch in radians','legs':legs}
        (output/f'{width}.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
        print(width, len(legs), sum(len(leg['frames']) for leg in legs), flush=True)
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    server = subprocess.Popen(['node','tools/cloud-practice/preview.mjs'], cwd=ROOT,
                              stdout=subprocess.PIPE,text=True,env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
    try:
        origin = 'http://' + urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
                                       args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            for width in (1280,390):
                exercise(browser,origin,width,args.output)
            browser.close()
    finally:
        server.terminate()
        server.wait()


if __name__ == '__main__':
    main()
