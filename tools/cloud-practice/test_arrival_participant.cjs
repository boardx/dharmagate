const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {PassThrough} = require('node:stream');
const {main,withdrawSavedVisit} = require('./observe_first_arrival.cjs');

for (const choice of ['decline', 'withdraw', 'stop']) {
  test('local first visit with participant choice ' + choice, async t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'first-arrival-'));
    t.after(() => fs.rmSync(directory, {recursive:true, force:true}));
    const output = path.join(directory,'visit.json');
    const inputStream = new PassThrough();
    let receipt;
    await main({args:['--lang','en','DG-01',output],inputStream,automatedParticipant:async page => {
      assert.equal(fs.existsSync(output),false);
      if (choice === 'decline') {
        await page.locator('#decline').click();
        return;
      }
      await page.locator('#agree').click();
      const panel = page.getByText('First-visit recording',{exact:true});
      await page.locator('#DG-01 [data-site-primary]').focus();
      await panel.click();
      receipt=(await page.getByText('Save your code',{exact:false}).innerText()).split(': ').pop();
      await page.getByRole('button',{name:'I need help here'}).click();
      await page.getByText('Recorded.',{exact:true}).waitFor();
      await page.locator('#DG-01 [data-site-primary]').click();
      await panel.click();
      await page.getByRole('button',{name:'I am lost here'}).click();
      await page.getByText('Recorded.',{exact:true}).waitFor();
      const saved = JSON.parse(fs.readFileSync(output));
      assert.equal(saved.mode,'automated-rehearsal');
      const reports = saved.events.filter(e => e.reportedBy === 'participant');
      assert.deepEqual(reports.map(e => [e.kind,e.path]),[['help','/monastery/earth'],['lost','/monastery/earth/sites/DG-01']]);
      assert.equal(reports[0].focusedSite,'DG-01');
      assert.ok(reports[1].elapsedMs >= reports[0].elapsedMs);
      if (choice === 'withdraw') {
        const withdraw = page.getByRole('button',{name:'Withdraw and delete this recording'});
        page.once('dialog', dialog => dialog.dismiss());
        await withdraw.click();
        assert.equal(fs.existsSync(output),true);
        page.once('dialog', dialog => dialog.accept());
        await withdraw.click();
      } else inputStream.write('stop\n');
    }});
    if (choice === 'stop') {
      const saved = JSON.parse(fs.readFileSync(output));
      assert.equal(saved.status,'unfinished');
      assert.ok(saved.events.some(e => e.kind === 'observer-stopped'));
      assert.equal(fs.readFileSync(output,'utf8').includes(receipt),false);
      assert.throws(()=>withdrawSavedVisit(output,'0'.repeat(32)),/Invalid/);
      assert.equal(fs.existsSync(output),true);
      withdrawSavedVisit(output,receipt);
      assert.equal(fs.existsSync(output),false);
    } else assert.equal(fs.existsSync(output),false);
  });
}

test('leaving the preview removes the recording controls and stops position collection', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'first-arrival-origin-'));
  t.after(() => fs.rmSync(directory, {recursive:true, force:true}));
  const output = path.join(directory, 'visit.json');
  const inputStream = new PassThrough();
  await main({args:['--lang','en','DG-01',output], inputStream, automatedParticipant:async page => {
    await page.locator('#agree').click();
    const panel = page.getByText('First-visit recording', {exact:true});
    await panel.click();
    await page.getByRole('button', {name:'I need help here'}).click();
    await page.getByText('Recorded.', {exact:true}).waitFor();
    await page.goto('about:blank');
    assert.equal(await panel.count(), 0);
    assert.equal(await page.evaluate(() => typeof window.firstArrivalPosition), 'undefined');
    inputStream.write('lost\nstop\n');
  }});
  const saved = JSON.parse(fs.readFileSync(output));
  assert.equal(saved.mode, 'automated-rehearsal');
  assert.equal(saved.status, 'unfinished');
  assert.equal(saved.events.filter(e => e.kind === 'help' && e.path === '/monastery/earth').length, 1);
  assert.equal(saved.events.some(e => e.kind === 'lost'), false);
});
