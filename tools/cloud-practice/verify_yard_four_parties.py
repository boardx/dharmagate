"""Compare independently recorded four-browser development runs, including their raw socket frames."""
import argparse
import hashlib
import json
from pathlib import Path

ROLES = ('alice', 'bob', 'watch', 'next')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify_run(folder):
    summary = json.loads((folder / 'summary.json').read_text())
    require(set(summary) == set(ROLES), 'missing or unexpected browser context')
    traces = {}
    for actor in ROLES:
        view = summary[actor]
        for kind, suffix in [('scene', 'scene.png'), ('socket', 'socket.json')]:
            name = actor + '-' + suffix
            raw = (folder / name).read_bytes()
            require(view[kind] == {'file': name, 'sha256': hashlib.sha256(raw).hexdigest()}, 'artifact changed: ' + name)
            if kind == 'scene':
                require(raw.startswith(b'\x89PNG\r\n\x1a\n'), 'invalid screenshot')
            else:
                traces[actor] = json.loads(raw)

    def command(actor, kind):
        rows = [r for r in traces[actor]['sent'] if r['type'] == kind]
        require(len(rows) == 1, f'{actor}: expected one {kind} command')
        return rows[0]

    greet, lotus = (command('alice', k) for k in ('yard_greet', 'yard_lotus'))
    wave = command('alice', 'earth_action')
    require(wave['action'] == 'wave' and greet['to'] == lotus['to'] == 'bob', 'wrong action or target')
    messages = {actor: command(actor, 'chat') for actor in ('alice', 'next')}
    require(messages['alice']['text'] != messages['next']['text'], 'chat probes are indistinguishable')
    ids = [r['requestId'] for r in [wave, greet, lotus, *messages.values()]]
    require(all(isinstance(x, str) and x for x in ids) and len(set(ids)) == 5, 'ambiguous request IDs')
    matrix = {}
    for actor in ROLES:
        nearby = actor != 'next'
        room = 'first' if nearby else 'second'
        allowed = set(ROLES[:3]) if nearby else {'next'}
        view, frames = summary[actor], traces[actor]['received']
        require(view['room'] == room and set(view['roster']) == allowed, actor + ': wrong roster')
        require(all(f.get('room') == room for f in frames), actor + ': wrong room')
        for frame in frames:
            if frame['type'] == 'state':
                require(frame['person']['id'] in allowed,actor + ': cross-room pose')
            if frame['type'] == 'snapshot':
                require(all(p['id'] in allowed for p in frame['people']),actor + ': cross-room roster')
        for mover in ('alice', 'bob'):
            poses = [r['person']['pose'] for r in frames if r['type'] == 'state' and r['person']['id'] == mover]
            if nearby:
                motion = summary[mover]['movement'][mover]
                require(motion['end'] in poses and motion['start'] != motion['end'],actor + ': missing movement')
            else:
                require(not poses,actor + ': cross-room movement')
        sender = 'alice' if nearby else 'next'
        msg = messages[sender]
        expected = {
            'earth_action':[{'action':'wave','from':'alice'}] if nearby else [],
            'yard_greeting':[{'to':'bob','from':'alice','requestId':greet['requestId']}] if actor=='bob' else [],
            'yard_greet_receipt':[{'to':'bob','code':'delivered','requestId':greet['requestId']}] if actor=='alice' else [],
            'chat':[{'sender':sender,'text':msg['text'],'requestId':msg['requestId']}],
            'yard_lotus':[{'to':'bob','sender':'alice','requestId':lotus['requestId'],'epoch':lotus['epoch']}] if actor in ('alice','bob') else [],
        }
        for kind, wanted in expected.items():
            received = [f for f in frames if f['type']==kind]
            require(len(received)==len(wanted) and all(all(f.get(k)==v for k,v in item.items()) for f,item in zip(received,wanted)),
                    f'{actor}: incorrect {kind} delivery')
        if actor in ('watch','next'):
            wire=json.dumps(frames,ensure_ascii=False)
            require(greet['requestId'] not in wire and lotus['requestId'] not in wire,
                    actor+': private request embedded in another frame')
        require(all(msg['text'] not in line for line in view['log'] for who,msg in messages.items() if who!=sender),actor+': cross-room chat text')
        require(any(messages[sender]['text'] in line for line in view['log']),actor+': missing chat feedback')
        wave_lines = sum('访客甲 打了个招呼' in line for line in view['log'])
        greeting_lines = sum('访客甲 向你问候' in line for line in view['log'])
        require(wave_lines==int(nearby) and greeting_lines==int(actor=='bob'), actor+': wrong visible greeting')
        require(bool(view['privateGift'])==(actor in ('alice','bob')) and bool(view['senderGreeting'])==(actor=='alice'),actor+': incorrect private UI')
        matrix[actor]={kind:len(value) for kind,value in expected.items()}
    return set(ids),matrix


def compare(folders):
    require(len(folders)>=2, 'two independent runs are required')
    seen=set()
    for index,folder in enumerate(folders):
        requests,matrix=verify_run(folder)
        require(not (seen & requests), 'same request replayed across runs')
        if index:
            require(matrix==prior,'delivery matrix changed')
        prior=matrix
        seen.update(requests)
    return {'runs':len(folders),'browserContextsPerRun':4,'distinctRequests':len(seen),'deliveriesPerRun':prior}


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('runs',type=Path,nargs='+')
    print(json.dumps(compare(parser.parse_args().runs),indent=2))
