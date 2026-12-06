"""Compare desktop and touch ground tracks with the six authored area diagrams."""
import base64
import json
import math
import os
from pathlib import Path
import unittest
from playwright.sync_api import expect
from check_walk_motion import CLOCK
import test_first_visit

ROUTES=[('DG-52','intro-walk'),('DG-61','walk'),('DG-01','foothill'),('DG-01','summit'),
        ('DG-23','intro-walk'),('DG-71','intro-walk')]


# Snapshot the first submitted scene mesh; these five static sites retain the
# same full geometry on subsequent frames. Restore the WebGL methods immediately.
MESH_PROBE="""const wp=WebGLRenderingContext.prototype;
const originals=[wp.clear,wp.drawArrays,wp.bindBuffer,wp.bufferData];
""" + Path(__file__).with_name('walk_mesh_probe.js').read_text() + """
window.onWalkRenderFrame=(gl,program,mesh)=>{
  window.trackMesh=mesh;
  [wp.clear,wp.drawArrays,wp.bindBuffer,wp.bufferData]=originals;
};"""


def ground_error(page,trace):
    return page.evaluate("""samples=>{
        const mesh=window.trackMesh;
        if(!mesh?.length)throw Error('No submitted geometry');
        let worst=0;
        for(const {x,z,y,eye} of samples){
            let ground=-Infinity;
            for(let i=0;i<mesh.length;i+=18){
                const ax=mesh[i],az=mesh[i+2],dx=mesh[i+6]-ax,dz=mesh[i+8]-az;
                const ex=mesh[i+12]-ax,ez=mesh[i+14]-az,det=dx*ez-dz*ex;
                if(det>=-1e-6)continue;
                const v=((x-ax)*ez-(z-az)*ex)/det,w=(dx*(z-az)-dz*(x-ax))/det;
                if(v<-.00001||w<-.00001||v+w>1.00001)continue;
                const ay=mesh[i+1],height=ay+v*(mesh[i+7]-ay)+w*(mesh[i+13]-ay);
                if(height<eye)ground=Math.max(ground,height);
            }
            if(!Number.isFinite(ground))throw Error('No mesh under '+[x,z]);
            worst=Math.max(worst,Math.abs(ground-y));
        }
        return worst;
    }""",trace)


def terrain_crossings(site,trace):
    if site=='DG-23':levels=[7,-56,-72,-142,-158,-186]
    elif site=='DG-71':levels=[12-395.2*k/64 for k in (1,16,32,48,63)]
    elif site=='DG-01':levels=[6,-2]
    else:levels=[1]
    crossings=[]
    for level in levels:
        a,b=next((a,b) for a,b in zip(trace,trace[1:]) if a['z']>=level>=b['z'])
        crossings.append({'atZ':level,'before':a,'after':b})
    return crossings


def draw_track(data,path):
    """Overlay the displayed diagram line (green) and recorded positions (orange)."""
    from xml.etree.ElementTree import Element,SubElement,ElementTree
    svg=Element('svg',{'xmlns':'http://www.w3.org/2000/svg','viewBox':'0 0 300 146'})
    SubElement(svg,'title').text=data['site']+' '+data['area']+' '+data['device']
    SubElement(svg,'desc').text='Green: diagram centreline. Orange: recorded walking trajectory. Numbered circles: observations.'
    for points,color,width in [(data['plan'],'#3c6552','5'),(data['projectedTrack'],'#f7ac35','2')]:
        SubElement(svg,'polyline',{'points':' '.join(f'{x:.2f},{y:.2f}' for x,y in points),
                                  'fill':'none','stroke':color,'stroke-width':width})
    for i,(x,y) in enumerate(data['pins'],start=1):
        SubElement(svg,'circle',{'cx':str(x),'cy':str(y),'r':'5','fill':'none','stroke':'#6a4440'})
        SubElement(svg,'text',{'x':str(x+7),'y':str(y+3),'font-size':'10'}).text=str(i)
    ElementTree(svg).write(path,encoding='utf-8',xml_declaration=True)


class WalkTracks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_first_visit.FirstVisitTest.setUpClass.__func__(cls)

    def test_desktop(self):
        self.exercise(False)

    def test_touch(self):
        self.exercise(True)

    def exercise(self,touch):
        device='touch' if touch else 'desktop'
        output=os.environ.get('WALK_TRACK_EVIDENCE')
        if output:Path(output).mkdir(exist_ok=True,parents=True)
        for site,area in ROUTES:
            with self.subTest(site=site,area=area):
                page=self.browser.new_page(viewport={'width':390 if touch else 760,'height':800},
                                           has_touch=touch,is_mobile=touch,reduced_motion='reduce')
                try:
                    data=self.follow(page,site,area,touch,output)
                    if output:
                        path=Path(output)/f'{site}-{area}-{device}.json'
                        path.write_text(json.dumps(data)+'\n')
                        draw_track(data,path.with_suffix('.svg'))
                finally:page.close()

    def follow(self,page,site,area,touch,output):
        device='touch' if touch else 'desktop'
        page.add_init_script(script=MESH_PROBE)
        page.goto(self.base+'/monastery/earth?lang=en&q='+site)
        page.locator('#'+site+' [data-site-primary]').click()
        if site=='DG-01':page.locator('[data-area-entry='+('baoguo' if area=='foothill' else 'huazang')+']').click()
        plan=page.locator('[data-walk-plan]')
        expect(plan).to_have_attribute('data-walk-plan',area)
        points=plan.locator('polyline').evaluate('p=>Array.from(p.points,v=>[v.x,v.y])')
        pins=plan.locator('circle').evaluate_all('a=>a.map(c=>[c.cx.baseVal.value,c.cy.baseVal.value])')
        names=plan.locator('svg a').evaluate_all("a=>a.map(e=>e.getAttribute('aria-label'))")
        links=plan.locator('svg a').evaluate_all("a=>a.map(e=>e.getAttribute('href'))")
        self.assertEqual(names,page.locator('#campus-stops li>a').all_inner_texts())
        for i,link in enumerate(links):self.assertIn(f'stop={i+1}',link)
        page.locator('#campus-start').click()
        canvas=page.locator('#campus-canvas')
        expect(canvas).to_be_focused()
        page.wait_for_timeout(140);page.evaluate(CLOCK)
        cdp=page.context.new_cdp_session(page) if touch else None
        def send(kind,x=0,y=0):
            cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[] if kind=='touchEnd' else [{'x':x,'y':y}]})
        def centre(target):
            target.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
            r=target.bounding_box()
            return (r['x']+r['width']/2,r['y']+r['height']/2)
        def press(key):
            if not touch:
                canvas.focus();page.keyboard.down(key);return
            x,y=centre(page.locator('#touch-walk'))
            dx,dy={'w':(0,-32),'s':(0,32),'a':(-32,0),'d':(32,0)}[key]
            send('touchStart',x,y);send('touchMove',x+dx,y+dy)
        def release(key):
            if touch:send('touchEnd')
            else:page.keyboard.up(key)
        def pose():
            return canvas.evaluate("c=>{let d=c.dataset;return {x:+d.x,z:+d.z,y:+d.ground,eye:+d.eye,yaw:+d.yaw,stop:d.stop,hit:d.obstruction}}")
        def aim(angle):
            dx=round(math.remainder(angle-pose()['yaw'],2*math.pi)/.006)
            while dx:
                s=max(-62,min(62,dx));dx-=s
                x,y=centre(page.locator('#touch-look') if touch else canvas)
                if touch:
                    send('touchStart',x,y);send('touchMove',x+s,y);send('touchEnd')
                else:
                    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+s,y);page.mouse.up()
                frames(2)
        def frames(n):
            page.evaluate('n=>{for(let i=0;i<n;i++)stepWalkFrame(50)}',n)
        def capture(label):
            if output:
                # Capture the live framebuffer in the draw's own task, before a
                # non-preserved WebGL drawing buffer can be cleared for compositing.
                png=canvas.evaluate('''c=>{
                    window.dispatchEvent(new Event('resize'));stepWalkFrame(50);
                    return c.toDataURL('image/png').split(',')[1];
                }''')
                (Path(output)/f'{site}-{area}-{device}-{label}.png').write_bytes(base64.b64decode(png))
        aim(0)
        press('s');frames(65);wall=pose()
        self.assertEqual(wall['hit'],'boundary',wall)
        frames(12);self.assertEqual(wall['z'],pose()['z'])
        # A sub-pixel residual bearing may slide tangentially along the edge.
        self.assertLess(abs(wall['x']-pose()['x']),.03)
        release('s');frames(6);stationary=pose()
        frames(12);self.assertEqual(stationary,pose())
        capture('boundary')
        press('w');frames(14);release('w');frames(8)
        self.assertLess(pose()['z'],wall['z']-.7)
        page.locator('#visit-return').tap() if touch else page.locator('#visit-return').click()
        restored=pose()
        self.assertEqual(restored['stop'],'visit-0')
        expect(page.locator('#walk-recovery-status')).to_contain_text(names[0])
        # Reopen the public entrance to record one uninterrupted outward track.
        page.reload();page.locator('#campus-start').click();page.wait_for_timeout(140);page.evaluate(CLOCK)
        if site in ('DG-23','DG-71'):
            page.locator('#campus-quality').select_option('low')
        aim(0)
        trace=[];observed=set()
        def sample():
            p=pose()
            self.assertAlmostEqual(p['eye']-p['y'],1.5,places=3)
            if p['stop']!='path':observed.add(p['stop'])
            trace.append(p)
        sample()
        if site=='DG-71':
            # The same source SVG shown to readers supplies the plan bends.
            targets=[((v[0]-150)/3,12-(126-v[1])*395.2/108) for v in points[1:]]
        elif site=='DG-23':targets=[(0,z) for z in (7,6,-56,-72,-142,-158,-186,-194.5)]
        else:targets=[(0,6),(0,0),(0,-4)]
        for tx,tz in targets:
            start=pose();gap=math.hypot(tx-start['x'],tz-start['z'])
            if gap<.23:continue
            aim(math.atan2(tx-start['x'],start['z']-tz))
            press('w')
            try:
                # Sample the real rendered pose inside the frame scheduler. Keeping these
                # batches in the page avoids a cross-process call for every six frames.
                leg=canvas.evaluate("""(c,[tx,tz,gap])=>{
                    const samples=[];
                    const read=()=>{const d=c.dataset;return {x:+d.x,z:+d.z,y:+d.ground,eye:+d.eye,
                        yaw:+d.yaw,stop:d.stop,hit:d.obstruction}};
                    for(let budget=Math.ceil(gap/.115)+24;budget>0;){
                        const current=read(),left=Math.hypot(tx-current.x,tz-current.z);
                        if(left<.30)return samples;
                        const count=Math.min(6,Math.max(1,Math.floor((left-.16)/.1175)));
                        for(let step=0;step<count;step++)stepWalkFrame(50);
                        budget-=count;samples.push(read());
                    }
                    throw Error('Walk stalled near '+JSON.stringify(read()));
                }""",[tx,tz,gap])
                for item in leg:
                    self.assertAlmostEqual(item['eye']-item['y'],1.5,places=3)
                    if item['stop']!='path':observed.add(item['stop'])
                trace.extend(leg)
            finally:release('w');frames(8);sample()
        self.assertEqual(observed,{'visit-0','visit-1'})
        self.assertEqual(trace[-1]['stop'],'visit-1')
        def project(p):
            if site=='DG-23':return [22+(12-p['z'])/206.5*250,126-p['y']*6.4]
            if site=='DG-71':return [150+3*p['x'],126-(12-p['z'])/395.2*108]
            return [150+5*p['x'],126-(12-p['z'])*5]
        def plan_error(p):
            def segment(a,b):
                dx,dy=b[0]-a[0],b[1]-a[1]
                t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)))
                return math.dist(p,[a[0]+t*dx,a[1]+t*dy])
            return min(segment(a,b) for a,b in zip(points,points[1:]))
        projected=[project(p) for p in trace]
        deviation=max(map(plan_error,projected));self.assertLess(deviation,2)
        self.assertLess(math.dist(project(restored),pins[0]),.1)
        self.assertLess(math.dist(projected[-1],pins[1]),1.5)
        steps=[math.dist([a['x'],a['y'],a['z']],[b['x'],b['y'],b['z']]) for a,b in zip(trace,trace[1:])]
        self.assertLess(max(steps),.85)
        self.assertAlmostEqual(sum(steps),{'DG-23':207,'DG-71':421}.get(site,16),delta=1.5)
        meshError=ground_error(page,trace)
        self.assertLess(meshError,.003)  # Published x/z are rounded to two decimals.
        joins=terrain_crossings(site,trace)
        self.assertTrue(all(abs(j['after']['y']-j['before']['y'])<.12 for j in joins))
        capture('stop')
        # Check the visible threshold or final path edge past the last observation.
        approach={'DG-52':('w',30),'DG-61':('w',20),'DG-01':('w',48),
                  'DG-23':('a',40),'DG-71':('w',85)}
        aim(0);key,n=approach[site];press(key);frames(n);edge=pose();release(key);frames(8)
        if site in ('DG-52','DG-23'):self.assertEqual(edge['hit'],'wall',edge)
        if site=='DG-71':self.assertEqual(edge['hit'],'boundary',edge)
        if site=='DG-01':self.assertLess(edge['z'],-8.5,edge)
        if site=='DG-61':self.assertLess(edge['z'],-5.5,edge)
        page.locator('#visit-return').tap() if touch else page.locator('#visit-return').click()
        self.assertEqual(pose()['stop'],'visit-1')
        return {'site':site,'area':area,'device':('Chromium emulated touch' if touch else 'Chromium keyboard/mouse'),
                'frameClockHz':20,'graphics':page.locator('#campus-quality').input_value(),'entrance':page.url,'observations':names,'sourceLinks':links,'plan':points,
                'maximumDrawnGroundError':meshError,'crossings':joins,'walkedModelUnits':sum(steps),'largestSampleGap':max(steps),
                'lastTransition':{'DG-52':'pagoda plinth','DG-61':'woodland edge','DG-01':'gate sill',
                                  'DG-23':'educational frontage','DG-71':'edge beyond oak pause'}[site],
                'pins':pins,'projectedTrack':projected,'worldTrack':trace,'maximumPlanError':deviation,
                'boundary':wall,'released':stationary,'safeStop':restored,'beyondLastStop':edge,'recovered':pose()}


if __name__=='__main__':unittest.main()
