"""Use the mobile touch walk during an M9 detail failure and retry on the same live campus."""
import json
import math
import os
import shutil
import subprocess
from urllib.parse import parse_qs,urlsplit
from playwright.sync_api import expect,sync_playwright
from check_nalanda_chunks import PROBE
from check_walk_motion import CLOCK,ROOT,frames


def exercise(browser,origin):
    page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
    page.add_init_script(script='('+PROBE+')()')
    requests=[];attempts=0;held=[]
    def details(route):
        nonlocal attempts
        attempts+=1
        if attempts<=2:held.append(route)
        else:route.continue_()
    def received(response):
        path=urlsplit(response.url).path
        if '/campus/detail/' in path:requests.append([path.rsplit('/',1)[-1],response.status])
    page.on('response',received)
    page.route('**/campus/detail/m9.json',details)
    page.goto(origin+'/monastery/earth?lang=en&q=DG-28')
    page.locator('#DG-28 [data-site-primary]').tap();page.locator('#campus-start').tap()
    canvas=page.locator('#campus-canvas')
    panel=page.locator('#campus-stream-state');retry=panel.locator('button')
    expect(panel).to_be_hidden(timeout=20000)
    pair=page.locator('[data-campus-pair]')
    pair.get_by_role('button').tap()
    invite=pair.get_by_role('textbox').input_value()
    assert '#campusPair=' in invite and parse_qs(urlsplit(invite).query)=={'lang':['en']}
    peer=browser.new_page(viewport={'width':360,'height':400},reduced_motion='reduce')
    peer.goto(invite);peer.locator('#campus-start').press('Enter')
    peer.locator('#campus-quality').select_option('low')
    other=peer.locator('[data-campus-pair]')
    assert other.get_attribute('data-partner-stop') is None
    expect(other.get_by_role('button')).to_have_text('Share my campus position and join')
    other.get_by_role('button').press('Enter')
    def partner_stop():
        stop=canvas.get_attribute('data-stop')
        expect(canvas).to_be_visible()
        expect(pair.get_by_role('button')).to_have_text('Stop sharing my position')
        expect(other).to_have_attribute('data-partner-stop',stop,timeout=15000)
        return stop
    shared=[partner_stop()]
    page.wait_for_timeout(150);page.evaluate(CLOCK)
    cdp=page.context.new_cdp_session(page)
    def pose():
        return canvas.evaluate('c=>[+c.dataset.x,+c.dataset.z,+c.dataset.yaw,c.dataset.stop,c.dataset.walkMode,c.dataset.obstruction]')
    def touch(axis,target):
        pad=page.locator('#touch-walk');pad.scroll_into_view_if_needed();box=pad.bounding_box()
        start=pose();k=0 if axis=='x' else 1;direction=1 if target>start[k] else -1
        yaw=start[2];dx,dz=(direction,0) if k==0 else (0,direction)
        pt={'id':1,'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[pt]})
        cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{**pt,'x':pt['x']+36*(dx*math.cos(yaw)+dz*math.sin(yaw)),'y':pt['y']+36*(-dx*math.sin(yaw)+dz*math.cos(yaw))}]})
        frames(page,1,0)
        trace=[]
        try:
            for _ in range(90):
                frames(page,5,1000/60);trace.append(pose())
                if direction*(trace[-1][k]-target)>=0:break
            else:raise AssertionError((axis,target,trace[-1]))
        finally:cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        frames(page,12,1000/60)
        assert all(not p[-1] for p in trace)
        return {'from':start,'to':pose(),'samples':len(trace),'maximumFiveFrameDistance':max(math.dist(a[:2],b[:2]) for a,b in zip([start]+trace,trace))}
    # M9 ends at z=5.225. Touch inside its 5 m entry boundary, then step back into the 5–6 m hold band.
    continuous=[touch('z',10.0),touch('z',10.6)]
    assert attempts==1 and len(held)==1
    expect(panel).to_contain_text('Loading nearby')
    held.pop().fulfill(status=503,body='fixture unavailable')
    expect(retry).to_be_visible()
    continuous.extend([touch('z',10.0),touch('z',10.7)])
    expect(retry).to_be_visible()
    assert attempts==1
    retry.press('Enter')
    page.wait_for_function("()=>document.querySelector('#campus-stream-state [role=status]').textContent.includes('Loading nearby')")
    assert attempts==2 and len(held)==1
    held.pop().fulfill(status=503,body='fixture retry still unavailable')
    expect(retry).to_be_visible()
    retained={'attempts':attempts,'failedRetryStillAvailable':True,'retryAtBoundary':True,'boundaryPose':pose()}
    continuous.append(touch('z',2.1))
    expect(retry).to_be_visible()
    continuous.append(touch('x',6.2))
    expect(canvas).to_have_attribute('data-stop','m9-court')
    shared.append(partner_stop())
    before=pose();far=page.evaluate('glAudit().draws[2]')
    assert far['width']==1
    retry.press('Enter');expect(panel).to_be_hidden(timeout=20000)
    assert before==pose() and ['m9.json',503] in requests and ['m9.json',200] in requests
    near=page.evaluate('glAudit().draws[2]')
    assert near['width']==128 and near['vertices']>far['vertices']
    page.locator('#visit-next').press('Enter')
    expect(canvas).to_have_attribute('data-stop','gallery')
    after_guide=pose()
    shared.append(partner_stop())
    # The M9 near buffer/texture must be freed on the way back to the entrance.
    for _ in range(10):
        if near['buffer'] in page.evaluate('glAudit().deleted'):break
        previous=page.locator('#visit-prev')
        if previous.is_disabled():break
        previous.press('Enter')
        frames(page,2,1000/60)
    if near['buffer'] not in page.evaluate('glAudit().deleted'):
        touch('x',0);touch('z',12)
    deleted=page.evaluate('glAudit().deleted')
    assert near['buffer'] in deleted and near['texture'] in deleted, (near,deleted,pose())
    shared.append(partner_stop())
    page.locator('#campus-close').press('Enter');expect(canvas).to_be_hidden()
    expect(other).to_contain_text('Waiting for a partner.',timeout=15000)
    peer.close()
    final=page.evaluate('glAudit()')
    assert not any(final['live'].values()) and final['pending']==[0,0,0]
    page.close()
    return {'item':'EARTH-24.09','environment':'390 × 844 Chromium touch emulation, native CDP touch input, 60 Hz controlled animation timestamps',
        'requests':requests,'nearBoundary':retained,'continuous':continuous,'poseBeforeAndAfterRetry':before,'farDraw':far,'recoveredDraw':near,
        'continuedGuide':after_guide,'afterClose':{'live':final['live'],'timers':final['pending']},
        'campusCoVisit':{'transport':'opt-in loopback room','partnerObservedStops':shared,'nearGpuReleasedOnExit':True,'partnerSawLeave':True}}


if __name__=='__main__':
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                print(json.dumps(exercise(browser,origin),ensure_ascii=False,indent=2));browser.close()
        finally:server.terminate()
