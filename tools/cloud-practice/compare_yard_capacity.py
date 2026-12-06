"""Re-run the archived 48/72 socket workload against explicitly pinned local fixture sources."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import platform
import statistics
import subprocess
import sys
import tempfile
from time import monotonic

FILES=('measure_yard_capacity.py','yard_room_fixture.py','yard_social.py')
PHASES=('all_joined','after_room_swap','after_reconnect')
HERE=Path(__file__).resolve().parent

def pins(files):
    return {k:hashlib.sha256(v).hexdigest() for k,v in files.items()}

def probe(rooms, shared_admission):
    # This process runs in a clean copy of the three source files. Both branches
    # share the exact same timer around the original client scenario.
    import aiohttp
    import measure_yard_capacity as workload
    times={}
    class TimedStage(workload.Stage):
        require_preview_membership = not shared_admission
        async def execute(self,base):
            start=monotonic()
            try:
                return await super().execute(base)
            finally:
                times['clientScenarioMs']=round((monotonic()-start)*1000,3)
        async def wave(self,label,peers):
            start=monotonic()
            try:
                return await super().wave(label,peers)
            finally:
                times[label]=round((monotonic()-start)*1000,3)
    workload.Stage=TimedStage
    stage=workload.measure(rooms)
    print(json.dumps(dict(python=platform.python_version(),aiohttp=aiohttp.__version__,times=times,stage=stage)))

def workload_shape(stage):
    return {k:stage[k] for k in ('actualParticipants','roomCount','perRoomCapacity','simulatedOccupiedSlots')} | {
        'membership':[m['actualMembers'] for m in stage['membership']],
        'phases':[(p['phase'],p['actualSenders'],p['sentMessages'],p['expectedDeliveries']) for p in stage['phases']],
        'concurrentAdmissions':stage['hotRoom']['concurrentJoinRequests'],'plannedReconnects':stage['reconnect']['attempted']}

def rates(row):
    stage=row['stage'];server=stage['server'];statuses={int(k):v for k,v in server['httpStatuses'].items()}
    total=sum(statuses.values())
    # The three conflict responses are expected capacity refusals. Extra 409s count as errors.
    unexpected=sum(v for k,v in statuses.items() if k>=400 and k!=409)+max(0,statuses.get(409,0)-3)
    expected=sum(p['expectedDeliveries'] for p in stage['phases'])
    return dict(durationMs=row['times']['clientScenarioMs'],actualConnections=server['peakUpgradedSockets'],
                expectedDeliveries=expected,uniqueReceipts=stage['totalUniqueReceipts'],lost=stage['totalMissing'],
                lossFraction=stage['totalMissing']/expected,unexpectedHttpResponses=unexpected,httpResponses=total,
                unexpectedHttpFraction=unexpected/total,serverExceptions=server['unhandledErrors'],
                expectedFullResponses=min(statuses.get(409,0),3),crossRoom=stage['crossRoomReceipts'],
                duplicateReceipts=stage['duplicateReceipts'],p95DeliveryMs=stage['sendToReceiptAllPhases']['p95Ms'])

def run(reference_dir,out,shared_admission=False,room_counts=(2,3)):
    archive=json.loads((HERE/'baselines/earth-room-capacity-local.json').read_text())
    code={tag:{name:(directory/name).read_bytes() for name in FILES}
          for tag,directory in [('baseline',reference_dir),('candidate',HERE)]}
    extra=HERE/'yard_report_store.py'
    if extra.is_file():
        code['candidate'][extra.name]=extra.read_bytes()
    source={tag:pins(files) for tag,files in code.items()}
    if source['baseline']!=archive['sourceSha256']:
        raise ValueError('Historical fixture hashes do not match the archived local measurement')
    if not shared_admission and source['candidate'][FILES[0]]!=source['baseline'][FILES[0]]:
        raise ValueError('The client workload differs between revisions')
    shape={s['roomCount']:workload_shape(s) for s in archive['stages']}
    report={'scope':'local isolated WebSockets','startedAt':datetime.now(timezone.utc).isoformat(),
            'workloadMode':'shared-explicit-admission' if shared_admission else 'byte-identical-archive',
            'executedDriverSha256':source['candidate'][FILES[0]],
            'previewPolicyCompared':not shared_admission,
            'historicalLocalReference':archive['measuredAt'],'sourceSha256':source,
            'timerSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            'order':['baseline','candidate','candidate','baseline'],'durationDefinition':'client admission through socket cleanup, includes inter-wave pacing',
            'runs':[],'comparisons':[],'productionCapacity':None}
    with tempfile.TemporaryDirectory(prefix='dg-room-compare-') as temp:
        for tag,files in code.items():
            folder=Path(temp)/tag;folder.mkdir()
            for name,raw in files.items():(folder/name).write_bytes(raw)
            if shared_admission:
                # Both revisions get the exact same client. Historical redemption detached
                # the prior socket earlier, so assert room membership after explicit join.
                (folder/FILES[0]).write_bytes(code['candidate'][FILES[0]])
            (folder/'probe.py').write_bytes(Path(__file__).read_bytes())
        for tag in report['order']:
            for rooms in room_counts:
                folder=Path(temp)/tag
                try:
                    result=subprocess.run([sys.executable,str(folder/'probe.py'),'--probe',str(rooms),*(['--shared-admission'] if shared_admission else [])],cwd=folder,
                                          check=True,capture_output=True,text=True,timeout=75)
                    probe_result=json.loads(result.stdout)
                    stage=probe_result['stage']
                    same_load=workload_shape(stage)==shape[rooms] and tuple(row['phase'] for row in stage['phases'])==PHASES
                    report['runs'].append({'revision':tag,'rooms':rooms,'completed':True,'sameLoad':same_load,
                                           'rates':rates(probe_result),**probe_result})
                except (subprocess.SubprocessError,KeyError,ValueError) as error:
                    detail=(error.stderr or '')[-3000:] if isinstance(error,subprocess.CalledProcessError) else str(error)
                    report['runs'].append({'revision':tag,'rooms':rooms,'completed':False,'reason':type(error).__name__,
                                           'detail':detail})
                out.write_text(json.dumps(report,indent=2)+'\n')
    for rooms in room_counts:
        rows=[r for r in report['runs'] if r['rooms']==rooms]
        comparable=all(r['completed'] and r['sameLoad'] for r in rows) and len({(r['python'],r['aiohttp']) for r in rows if r['completed']})==1
        summary={'rooms':rooms,'comparable':comparable}
        if comparable:
            for tag in code:
                group=[r for r in rows if r['revision']==tag];data=[r['rates'] for r in group]
                summary[tag]={'repetitions':len(data),'allChecksPassed':all(r['stage']['passed'] for r in group),
                      'medianOfRunP95Ms':statistics.median(d['p95DeliveryMs'] for d in data),
                      'medianDurationMs':statistics.median(d['durationMs'] for d in data),
                      'expectedDeliveries':sum(d['expectedDeliveries'] for d in data),'lost':sum(d['lost'] for d in data),
                      'unexpectedHttpResponses':sum(d['unexpectedHttpResponses'] for d in data),
                      'httpResponses':sum(d['httpResponses'] for d in data),'serverExceptions':sum(d['serverExceptions'] for d in data)}
            summary['deliveryP95ChangeMs']=round(summary['candidate']['medianOfRunP95Ms']-summary['baseline']['medianOfRunP95Ms'],3)
        report['comparisons'].append(summary)
    out.write_text(json.dumps(report,indent=2)+'\n')
    if not all(r['completed'] and r['sameLoad'] and r['stage']['passed'] for r in report['runs']) or not all(r['comparable'] for r in report['comparisons']):
        raise SystemExit('Incomplete, failed or incomparable local runs; inspect the retained measurements')

if __name__=='__main__':
    if len(sys.argv)>=3 and sys.argv[1]=='--probe':
        probe(int(sys.argv[2]),'--shared-admission' in sys.argv[3:])
    else:
        parser=argparse.ArgumentParser(description=__doc__)
        parser.add_argument('historical_fixture_dir',type=Path);parser.add_argument('output',type=Path)
        parser.add_argument('--shared-admission',action='store_true',
                            help='Use the same current workload on both hosts and compare membership after explicit admission.')
        parser.add_argument('--rooms',nargs='+',choices=(2,3),type=int,default=(2,3),
                            help='Room counts to measure (2 for the 48-connection workload).')
        args=parser.parse_args();run(args.historical_fixture_dir,args.output,args.shared_admission,tuple(dict.fromkeys(args.rooms)))
