"""Exercise the real local canon CLI with an authorized XML/reading pair and separate current approval."""
import argparse
from contextlib import closing
import hashlib
import sqlite3
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT=Path(__file__).resolve().parents[2]


def check(raw,document,approval):
    def cli(*args,denial=None):
        cmd=['node','tools/evidence-search/canon-index-history.mjs',*map(str,args)]
        result=subprocess.run(cmd,cwd=ROOT,text=True,capture_output=True)
        if denial:
            assert result.returncode and not result.stdout and denial in result.stderr,(denial,result.stderr)
            return
        result.check_returncode()
        return json.loads(result.stdout)
    with tempfile.TemporaryDirectory() as tmp:
        work=Path(tmp)
        current=work/'approval.json';shutil.copyfile(approval,current)
        db=work/'index.sqlite';source=[db,raw,document,current]
        short=cli(*source,'build',12)['revision'];cli(*source,'select',short,'none')
        shortset=work/'short';shortpin=cli('snapshot-set',*source,shortset)
        full=cli(*source,'build')['revision'];cli(*source,'select',full,short)
        expected=cli(*source,'query','罣礙');assert expected['segments']
        located=cli(*source,'locate','罣礙')
        assert located['segments']==expected['segments']
        original=located['locations'][0]
        legacy_receipt=work/'legacy.json';legacy_receipt.write_text(json.dumps(shortpin))
        legacy=cli('citation-set',shortset,legacy_receipt,current,original)
        assert legacy['status']==404 and '<blockquote>' not in legacy['html']
        whole=work/'whole';pin=cli('snapshot-set',*source,whole)
        assert shortpin['generation']!=pin['generation']
        receipt=work/'trusted.json';receipt.write_text(json.dumps(pin))
        # A structurally healthy image may still have a broken stored citation address.
        broken=work/'broken-citation';shutil.copytree(whole,broken)
        broken_index=broken/'index/image.sqlite'
        with closing(sqlite3.connect(broken_index)) as fixture, fixture:
            fixture.execute('UPDATE dg_search_citation_locations SET key=? WHERE key=?',
                            ('0'*64,original.rsplit('/',1)[-1]))
        data=broken_index.read_bytes()
        broken_receipt=work/'broken-pin.json'
        broken_receipt.write_text(json.dumps({**pin,'index':{**pin['index'],'bytes':len(data),
                                               'sha256':hashlib.sha256(data).hexdigest()}}))
        for command in [('restore-set',broken,broken_receipt,current),
                        ('snapshot-set',broken_index,raw,document,current)]:
            rejected=work/('rejected-'+command[0])
            cli(*command,rejected,denial='CANON_RECOVERY_CITATION_PIN_MISMATCH')
            assert not rejected.exists()
        restore=work/'restored'
        cli('restore-set',whole,receipt,current,restore)
        assert cli('query-set',restore,receipt,current,'罣礙')==expected
        def citation(path=original):
            return cli('citation-set',restore,receipt,current,path)
        page=citation()
        assert page['status']==200 and '<blockquote>' in page['html'] and '罣礙' in page['html']
        unknown=citation('/resources/search/citation/'+'0'*64)
        assert unknown['status']==404 and '<blockquote>' not in unknown['html']
        mixed=work/'mixed';shutil.copytree(whole,mixed)
        index=mixed/'index/image.sqlite';shutil.copyfile(shortset/'index/image.sqlite',index)
        dest=work/'retry'
        cli('restore-set',mixed,receipt,current,dest,denial='BACKUP_PIN_MISMATCH');assert not dest.exists()
        # With even the alternate image's correct byte pin, the trusted full-generation ID still refuses it.
        mixed_receipt=work/'mixed-byte-pin.json'
        mixed_receipt.write_text(json.dumps({**pin,'index':shortpin['index']}))
        cli('restore-set',mixed,mixed_receipt,current,dest,denial='CANON_RECOVERY_GENERATION_MISMATCH');assert not dest.exists()
        shutil.copyfile(whole/'index/image.sqlite',index)
        for name in ['source.xml','reading.json']:
            path=mixed/name
            path.write_bytes(path.read_bytes()+b' ')
            cli('query-set',mixed,receipt,current,'罣礙',denial='CANON_RECOVERY_OBJECT_MISMATCH')
            cli('restore-set',mixed,receipt,current,dest,denial='CANON_RECOVERY_OBJECT_MISMATCH')
            assert not dest.exists()
            shutil.copyfile(whole/name,path)
        # A standalone index image must have no recovery journal, even when its main-file pin matches.
        sidecar=mixed/'index/image.sqlite-journal'
        sidecar.touch()
        cli('restore-set',mixed,receipt,current,dest,denial='RECOVERY_IMAGE_HAS_SIDECARS')
        assert not dest.exists()
        sidecar.unlink()
        cli('restore-set',mixed,receipt,current,dest)
        grant=json.loads(current.read_text());grant['status']='withdrawn';current.write_text(json.dumps(grant))
        cli('query-set',dest,receipt,current,'罣礙',denial='CURRENT_CANON_APPROVAL_DENIED')
        cli('citation-set',restore,receipt,current,original,denial='CURRENT_CANON_APPROVAL_DENIED')
        denied=work/'withdrawn'
        cli('restore-set',whole,receipt,current,denied,denial='CURRENT_CANON_APPROVAL_DENIED')
        assert not denied.exists()
        grant.update(status='active',revision=grant['revision']+'-local-regrant')
        current.write_text(json.dumps(grant))
        cli('restore-set',whole,receipt,current,denied)
        assert cli('query-set',denied,receipt,current,'罣礙')==expected
        stale=cli('citation-set',denied,receipt,current,original)
        assert stale['status']==404 and '<blockquote>' not in stale['html'] and '罣礙' not in stale['html']
        fresh=cli(*source,'locate','罣礙')['locations'][0]
        assert fresh!=original and citation(fresh)['status']==404
        renewed=work/'renewed'
        renewed_receipt=work/'renewed.json'
        renewed_receipt.write_text(json.dumps(cli('snapshot-set',*source,renewed)))
        fresh_page=cli('citation-set',renewed,renewed_receipt,current,fresh)
        assert fresh_page['status']==200 and '<blockquote>' in fresh_page['html'] and '罣礙' in fresh_page['html']
        print(json.dumps({'unit':expected['source'],'shortGeneration':short,'fullGeneration':full,
              'restoredSegmentIds':expected['segments'],'imageSwapDenied':True,'headSwapDenied':True,
              'citationPinMismatchDeniedAtBackupAndRestore':True,'sidecarDenied':True,'xmlChangeDenied':True,'readingChangeDenied':True,'failedDestinationsRemoved':True,
              'externalWithdrawalDenied':True,'restoredCitation':original,'withdrawnRestoreDenied':True,
              'regrantOldCitationStatus':stale['status'],'legacyMissingLocationStatus':legacy['status'],
              'regrantFreshCitationStatus':fresh_page['status'],'freshCitationDistinct':True},ensure_ascii=False))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    for key in ['raw','document','approval']:parser.add_argument(key,type=Path)
    args=parser.parse_args()
    check(args.raw.resolve(),args.document.resolve(),args.approval.resolve())
