"""Exercise authenticated 3D and lightweight views against a loopback host."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]

def check(config, browser):
    origin=config['origin']
    contexts={}
    for role, token in config['tokens'].items():
        context=browser.new_context(has_touch=role=='guest')
        context.add_cookies([{'url':origin,'name':'m9-session','value':token}])
        contexts[role]=context
    host,guest,outsider=(contexts[role].new_page() for role in ['host','guest','outsider'])
    errors=[]
    for page in [host,guest]:
        page.on('pageerror',lambda error:errors.append(str(error)))
    host.goto(origin+'/admin/events?lang=en')
    for field,value in [('zh','M9 开发自检'),('en','M9 development check'),('start','2027-01-01T10:00')]:
        host.locator('[name='+field+']').fill(value)
    host.locator('[name=program]').select_option('nalanda-m9-pilot-v1')
    host.get_by_role('button',name='Schedule event').click()
    host.locator('[name=guestSubject]').fill('guest')
    host.get_by_role('button',name='Add invited account').click()
    detail=host.locator('[data-event-permalink]').get_attribute('href')
    guest.goto(origin+detail)
    guest.get_by_role('button',name='Reserve a seat').click()
    host.reload()
    host.get_by_role('button',name='Start event').click()
    admin=host.url
    host.goto(origin+detail)
    host.get_by_role('link',name='Join in 3D').click()
    expect(host.locator('#walk-geometry')).to_have_attribute('data-ready','true',timeout=15000)
    if host.locator('#campus-start').is_visible():
        host.locator('#campus-start').click()
    expect(host.locator('#campus-canvas')).to_have_attribute('data-stop','m9-court')
    expect(host.locator('[data-campus-pair]')).to_have_count(0)
    guest.reload()
    guest.get_by_role('link',name='Join in lightweight view').tap()
    expect(guest.locator('canvas')).to_have_count(0)
    assert outsider.goto(guest.url).status==403
    for page,name in [(host,'Host'),(guest,'Visitor')]:
        page.locator('[data-room-join] input').fill(name)
        page.locator('[data-room-join] button').click()
        expect(page.locator('[data-room-status]')).to_have_text('Joined M9')
    expect(host.locator('[data-room-roster] li')).to_have_count(2)
    expect(guest.locator('[data-room-roster] li')).to_have_count(2)
    for sender,receiver,name in [(guest,host,'Visitor'),(host,guest,'Host')]:
        sender.get_by_role('button',name='Wave',exact=True).click()
        expect(receiver.locator('[data-room-gesture]')).to_have_text(name+' waved.')
        expect(sender.locator('[data-room-gesture]')).to_have_text('You waved.')
    expect(guest.locator('[data-room-messages]')).to_be_empty()
    expect(guest.locator('[data-room-cards]')).to_be_hidden()
    selector=host.get_by_label('Choose a card')
    apply=host.get_by_role('button',name='Update current card')
    for card in ['m9-preview-map','m9-preview-observation']:
        selector.select_option(card)
        apply.click()
        expect(guest.locator('[data-room-card]')).to_contain_text(card)
        expect(host.locator('[data-room-card]')).to_contain_text(card)
    guest.get_by_label('Attach current card source').check()
    guest.locator('[data-room-text] input').first.fill('Where are we in M9?')
    guest.get_by_role('button',name='Send',exact=True).click()
    expect(host.locator('[data-room-messages]')).to_contain_text('Where are we in M9?')
    expect(host.get_by_role('button',name='Open source')).to_be_visible()
    light_url=guest.url
    guest.get_by_role('button',name='Open source').click()
    guest.wait_for_url('**/world/events/*?lang=en&view=room&mode=3d#stop-m9-court')
    expect(guest.locator('#campus-canvas')).to_have_count(1)
    guest.goto(light_url)
    guest.locator('[data-room-join] input').fill('Visitor')
    guest.locator('[data-room-join] button').click()
    expect(guest.locator('[data-room-status]')).to_have_text('Joined M9')
    expect(guest.locator('[data-room-messages]')).to_contain_text('Where are we in M9?')
    selector.select_option('')
    apply.click()
    expect(guest.locator('[data-room-card]')).to_be_empty()
    for sender,receiver,message in [(guest,host,'Hello M9'),(host,guest,'Welcome to M9')]:
        sender.locator('[data-room-text] input').first.fill(message)
        sender.get_by_role('button',name='Send',exact=True).click()
        expect(receiver.locator('[data-room-messages]')).to_contain_text(message)
    guest.locator('[data-room-messages] li').filter(has_text='Welcome to M9').get_by_role('button',name='Report').click()
    expect(guest.locator('[data-room-report-status]')).to_contain_text('Report reference')
    expect(guest.locator('[data-room-reports]')).to_be_hidden()
    expect(host.locator('[data-room-reports] ul')).not_to_contain_text('Welcome to M9')
    host.locator('[data-room-messages] li').filter(has_text='Hello M9').get_by_role('button',name='Report').click()
    expect(host.locator('[data-room-reports] ul')).to_contain_text('Hello M9')
    host.get_by_role('button',name='Remove participant',exact=True).click()
    expect(host.locator('[data-room-roster] li')).to_have_count(1)
    expect(guest.locator('[data-room-status]')).to_have_text('The host removed you.')
    guest.locator('[data-room-join] button').click()
    expect(guest.locator('[data-room-status]')).to_have_text('The host removed you.')
    expect(host.locator('[data-room-roster] li')).to_have_count(1)
    host.get_by_role('button',name='Allow return',exact=True).click()
    guest.locator('[data-room-join] button').click()
    expect(guest.locator('[data-room-status]')).to_have_text('Joined M9')
    expect(host.locator('[data-room-roster] li')).to_have_count(2)

    guest.get_by_role('button',name='Block Host',exact=True).click()
    expect(guest.get_by_role('button',name='Unblock Host',exact=True)).to_be_visible()
    expect(guest.locator('[data-room-messages]')).not_to_contain_text('Welcome to M9')
    guest.get_by_role('button',name='Leave room').click()
    expect(guest.locator('[data-room-status]')).to_have_text('Room connection closed.')
    guest.get_by_role('link',name='3D view',exact=True).click()
    guest.locator('[data-room-join] input').fill('Visitor')
    guest.locator('[data-room-join] button').click()
    expect(guest.get_by_role('button',name='Unblock Host',exact=True)).to_be_visible()
    expect(guest.locator('[data-room-messages]')).not_to_contain_text('Welcome to M9')
    guest.get_by_role('button',name='Unblock Host',exact=True).click()
    expect(guest.get_by_role('button',name='Block Host',exact=True)).to_be_visible()
    moderation=contexts['host'].new_page()
    moderation.goto(admin)
    moderation.get_by_role('button',name='Revoke invitation').click()
    expect(guest.locator('[data-room-status]')).to_have_text('Room connection closed.')
    expect(host.locator('[data-room-roster] li')).to_have_count(1)
    assert guest.reload().status==403
    moderation.locator('[name=guestSubject]').fill('guest')
    moderation.get_by_role('button',name='Add invited account').click()
    guest.goto(origin+detail)
    guest.get_by_role('button',name='Reserve a seat').click()
    moderation.reload()
    moderation.get_by_role('button',name='Finish event').click()
    guest.goto(origin+detail)
    expect(guest.get_by_role('link',name='Open the follow-up page')).to_have_count(0)
    assert guest.goto(light_url).status==404
    moderation.get_by_label('Short reply').fill('Compare the courtyard label with the campus plan.')
    moderation.get_by_role('button',name='Publish reply',exact=True).click()
    guest.goto(origin+detail)
    guest.get_by_role('link',name='Open the follow-up page').tap()
    expect(guest.get_by_role('heading',name='Reply published by the host')).to_be_visible()
    archive=guest.url
    expect(guest.locator('main')).to_contain_text('Compare the courtyard label with the campus plan.')
    for private in ['Where are we in M9?', 'Hello M9', 'Welcome to M9', 'Report reference']:
        expect(guest.locator('main')).not_to_contain_text(private)
    denied=outsider.goto(archive)
    assert denied.status==404,(denied.status,denied.url)
    moderation.get_by_role('button',name='Withdraw reply').click()
    assert guest.reload().status==404
    assert not errors,errors
    return {'browser':browser.version,'identities':'isolated host, guest and uninvited account',
            'modes':['3d','light'],'stop':'m9-court','twoWayText':True,'twoWayGestures':True,'blockSurvivedModeSwitch':True,'scopedReportReceipt':True,'removedCannotRejoinUntilRestored':True,'hostCardsSharedAndCleared':True,'observationQuestionShared':True,'revocationDisconnected':True,
            'uninvitedHttpStatus':403,'revokedHttpStatus':403,'authorizedArchiveRead':True,
            'archivePrivateDataExcluded':True,'uninvitedArchiveStatus':404,'withdrawnArchiveStatus':404,
            'finishedRoomStatus':404,'pageErrors':errors}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ws')
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    with subprocess.Popen(['node','tools/cloud-practice/m9-event-preview.mjs',args.ws],cwd=ROOT,
                          stdout=subprocess.PIPE,text=True) as server:
        try:
            config=json.loads(server.stdout.readline())
            with sync_playwright() as driver:
                browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                    args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                args.output.write_text(json.dumps(check(config,browser),indent=2)+'\n')
                browser.close()
        finally:
            server.terminate()
