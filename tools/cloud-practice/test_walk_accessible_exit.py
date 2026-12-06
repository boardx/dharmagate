"""Exercise a full entry to notes and back through the public foothill walk at three viewport sizes."""
import json
import os
from pathlib import Path
import unittest
from playwright.sync_api import expect
import test_first_visit as first_visit


class WalkAccessibleExit(unittest.TestCase):
    setUpClass = classmethod(first_visit.FirstVisitTest.setUpClass.__func__)

    def test_enter_move_read_exit_and_resume(self):
        for width in [320,390,1024]:
            with self.subTest(width=width):
                touch=width<500
                context=self.browser.new_context(viewport={'width':width,'height':820},
                    is_mobile=touch,has_touch=touch,reduced_motion='reduce')
                try:
                    page=context.new_page()
                    page.goto(self.base+'/monastery/earth/sites/DG-01?point=baoguo&lang=en#first-walk')
                    start=page.locator('#campus-start')
                    canvas=page.locator('#campus-canvas')
                    close=page.locator('#campus-close')
                    status=page.locator('#campus-status')
                    expect(start).to_be_visible()
                    if touch:start.tap()
                    else:start.press('Enter')
                    expect(canvas).to_be_focused()
                    expect(page.locator('#walk-camera-motion')).to_be_disabled()
                    expect(page.locator('#walk-camera-motion')).not_to_be_checked()
                    expect(status).to_have_attribute('role','status')
                    page.keyboard.press('Tab')
                    expect(close).to_be_focused()
                    forward=page.locator('[data-action=forward]')
                    targets={name:locator.bounding_box() for name,locator in [('close',close),('forward',forward)]}
                    if touch:
                        targets.update({id_:page.locator('#'+id_).bounding_box() for id_ in ['touch-walk','touch-look']})
                        for box in targets.values():
                            self.assertGreaterEqual(box['width'],44)
                            self.assertGreaterEqual(box['height'],44)
                        forward.scroll_into_view_if_needed()
                        box=forward.bounding_box()
                        session=context.new_cdp_session(page)
                        session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[
                            {'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}]})
                    else:
                        canvas.focus()
                        page.keyboard.down('w')
                    try:expect(canvas).to_have_attribute('data-stop','visit-0',timeout=30000)
                    finally:
                        if touch:session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
                        else:page.keyboard.up('w')
                    note=page.locator('#route-text-link')
                    note.tap() if touch else note.press('Enter')
                    expect(page.locator('#route-observation')).to_be_visible()
                    back=page.locator('[data-return-stop]')
                    back.tap() if touch else back.press('Enter')
                    expect(canvas).to_be_focused()
                    expect(canvas).to_have_attribute('data-stop','visit-0')
                    if touch:close.tap()
                    else:
                        page.keyboard.press('Tab')
                        expect(close).to_be_focused()
                        page.keyboard.press('Enter')
                    expect(canvas).to_be_hidden()
                    expect(start).to_be_focused()
                    expect(start).to_be_in_viewport()
                    expect(status).to_contain_text('3D walk closed')
                    expect(page.locator('#walk-touch')).to_be_hidden()
                    capture=os.environ.get('WALK_EXIT_CAPTURE')
                    if capture:
                        folder=Path(capture);folder.mkdir(parents=True,exist_ok=True)
                        page.screenshot(path=folder/f'focus-{width}.png')
                    start.press('Enter')
                    expect(canvas).to_be_focused()
                    expect(status).not_to_contain_text('3D walk closed')
                    print(json.dumps({'viewport':width,'touch':touch,'stop':canvas.get_attribute('data-stop'),
                          'returnFocus':'campus-start','targetSizes':{k:[v['width'],v['height']] for k,v in targets.items()}}),flush=True)
                finally:context.close()


if __name__=='__main__':unittest.main()
