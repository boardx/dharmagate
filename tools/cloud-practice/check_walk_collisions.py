"""Drive both authored collision courses through public pages, using keyboard input only."""
import json
import math
import os
import shutil
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from check_walk_motion import CLOCK, ROOT, frames

DT=1000/60


class Course:
    def __init__(self,browser,url,entry=None):
        self.page=browser.new_page(viewport={'width':390,'height':844})
        self.page.goto(url)
        if entry:self.page.locator(entry).click()
        self.page.locator('#campus-start').click()
        self.canvas=self.page.locator('#campus-canvas')
        expect(self.canvas).to_be_focused()
        self.page.wait_for_timeout(120)
        self.page.evaluate(CLOCK)
        self.log={}
        # A brief real turn key aligns the two different authored arrival headings to north.
        yaw=float(self.canvas.get_attribute('data-yaw'))
        key='q' if yaw>0 else 'e'
        self.page.keyboard.down(key);frames(self.page,1,0);frames(self.page,1,abs(yaw)/1.6*1000)
        self.page.keyboard.up(key);frames(self.page,2,DT)

    def pose(self):
        return self.canvas.evaluate('c=>[+c.dataset.x,+c.dataset.z,+c.dataset.ground,c.dataset.obstruction]')

    def drive(self,keys,count):
        for key in keys:self.page.keyboard.down(key)
        frames(self.page,1,0)
        samples=self.page.evaluate("""n=>{const c=document.getElementById('campus-canvas'),out=[];
          for(let i=0;i<n;i++){stepWalkFrame(1000/60);
          out.push([+c.dataset.x,+c.dataset.z,+c.dataset.ground,c.dataset.obstruction]);}return out;}""",count)
        for key in keys:self.page.keyboard.up(key)
        frames(self.page,12,DT)
        return samples

    def to(self,axis,target):
        start=self.pose()
        k=0 if axis=='x' else 1
        delta=target-start[k]
        if abs(delta)<.035:return
        key=('d' if delta>0 else 'a') if k==0 else ('s' if delta>0 else 'w')
        count=max(1,round((abs(delta)+.0585)*60/2.34))
        self.drive([key],count)
        actual=self.pose()
        assert abs(target-actual[k])<.08,('approach',axis,target,start,actual,self.log)

    def hit(self,name,keys,reason,seconds=1.2):
        before=self.pose()
        samples=self.drive(keys,round(seconds*60))
        hits=[pose for pose in samples if pose[3]==reason]
        assert hits,(name,before,samples[-1],self.log)
        after=self.pose()
        self.log[name]={'approach':before,'firstContact':hits[0],'end':after}
        return hits,after

    def slide(self,name,keys,reason,axis,seconds):
        before=self.pose()
        hits,after=self.hit(name,keys,reason,seconds)
        assert abs(before[axis]-after[axis])>.35,(name,before,after)
        return after

    def common(self):
        self.to('x',-3.4)
        _,stop=self.hit('steep earth bank',['w'],'slope')
        assert 11.16<stop[1]<11.26 and stop[2]<.04,stop
        self.slide('slide beside bank',['w','d'],'slope',0,1.15)
        self.to('z',12.2)
        self.hit('marked south boundary',['s'],'boundary')
        edge=self.slide('slide on boundary',['s','d'],'boundary',0,.7)
        assert 13.04<edge[1]<=13.11
        self.to('z',12)
        self.to('x',0)
        self.log['return from boundary']=self.pose()

    def emei(self):
        self.to('z',-6.4);self.to('x',1.7)
        _,stop=self.hit('right door post',['w'],'wall')
        assert -7.62<stop[1]<-7.49
        self.slide('slide off post into opening',['w','a'],'wall',0,.8)
        self.to('x',0);self.to('z',-9.30)
        self.log['through open gate']=self.pose()
        self.hit('inner face of return wall',['d'],'wall')
        self.slide('slide around wall corner',['d','w'],'wall',1,.9)
        self.to('x',0);self.to('z',-6)
        self.hit('high landing edge',['a'],'ledge')
        edge=self.slide('slide along landing edge',['a','w'],'ledge',1,1)
        assert edge[0]>=-1.965 and edge[2]>.95,edge
        # Step back from the post before moving inward from the narrow verge.
        self.to('z',-6);self.to('x',0)
        self.to('z',-5);self.to('x',1.94)
        angle=math.atan2(.003,.016)
        for key in ['e','q']:
            self.page.keyboard.down(key);frames(self.page,1,0);frames(self.page,3,angle/1.6*1000/3)
            self.page.keyboard.up(key);frames(self.page,2,DT)
            if key=='e':
                p=self.slide('shallow diagonal along eastern drop',['w'],'ledge',1,.62)
                assert p[0]<=1.965 and p[1]<-5.9,p
        self.to('x',0);self.to('z',8)
        self.log['walk out on accessible ramp']=self.pose()

    def nalanda(self):
        self.to('x',0);self.to('z',6.9)
        expect(self.canvas).to_have_attribute('data-stop','temple-3')
        self.to('z',-.45);self.to('x',-4.5)
        self.log['Temple 3 north stair approach']=self.pose()
        ascent=[]
        for i in range(10):
            self.to('z',.7+i*.4)
            pose=self.pose()
            assert abs(pose[2]-(i+1)*.2)<.001,pose
            ascent.append(pose)
        self.to('z',7)
        expect(self.canvas).to_have_attribute('data-stop','temple-3')
        expect(self.page.locator('#stop-temple-3')).to_have_attribute('aria-current','location')
        self.log['Temple 3 fifth-period stair and terrace']={'ascent':ascent,'terrace':self.pose()}
        self.to('z',-.45);self.to('x',0);self.to('z',12)
        self.log['Temple 3 descent and return']=self.pose()
        # Approach the raised back edge of the bank from the western side.
        self.to('x',-5.45);self.to('z',10.20)
        self.hit('raised bank side',['d'],'ledge')
        self.slide('slide clear of raised edge',['d','s'],'ledge',1,.65)
        self.to('z',12);self.to('x',0);self.to('z',.7)
        self.hit('west gate frame',['d'],'wall')
        self.slide('slide round west jamb',['d','s'],'wall',1,1)
        self.to('z',2);self.to('x',6.5)
        self.log['through west opening']=self.pose()
        self.to('z',-.9);self.to('x',8.65);self.to('z',.94)
        self.hit('cell wall corner',['d'],'wall')
        self.slide('slide along cell wall to gallery column',['d','w'],'wall',1,.95)
        # The final visible column narrows this corner. Step around it on the gallery.
        self.to('z',.93);self.to('x',8.65);self.to('z',-.95);self.to('x',11.4)
        self.log['through cell opening']=self.pose()
        self.to('x',4);self.to('z',2);self.to('x',0);self.to('z',-7.4)
        expect(self.canvas).to_have_attribute('data-stop','temple-14')
        self.log['return to northern temple']=self.pose()


def main():
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'PORT':'0','HOST':'127.0.0.1'})
    try:
        address=urlsplit(json.loads(server.stdout.readline())['preview'])
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            try:
                report={}
                for key,path in [('emei','DG-01?lang=en&point=baoguo#first-walk'),('nalanda','DG-28/campus?lang=en')]:
                    course=Course(browser,'http://'+address.netloc+'/monastery/earth/sites/'+path)
                    try:
                        course.common()
                        getattr(course,key)()
                        report[key]=course.log
                    finally:course.page.close()
                print(json.dumps(report,indent=2))
            finally:browser.close()
    finally:server.terminate();server.wait()


if __name__=='__main__':main()
