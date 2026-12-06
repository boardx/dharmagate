"""Exact-list HTTPS adapter for the local private intake queue."""
import argparse
from contextlib import ExitStack, closing, contextmanager
from email.utils import parsedate_to_datetime
import hashlib
import http.client
import json
import re
import socket
import sqlite3
import threading
import time
from urllib.parse import unquote, urlsplit, urlunsplit

from bounded_intake import Intake, SourceDeferred, descriptor, retry_delay
from intake_usage import transaction


# Leave room inside the five-minute claim for connection setup, verification and commit.
RESPONSE_DEADLINE_SECONDS = 120


@contextmanager
def response_deadline(connection):
    # A socket idle timeout alone restarts on every byte. Interrupt the same
    # established socket even when HTTPConnection detaches it for a close-delimited body.
    sock = getattr(connection, 'sock', None)
    if sock is None:
        yield
        return
    expired = threading.Event()

    def interrupt():
        expired.set()
        try:
            sock.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass

    timer = threading.Timer(RESPONSE_DEADLINE_SECONDS, interrupt)
    timer.daemon = True
    timer.start()
    try:
        yield
    finally:
        timer.cancel()
        timer.join()
        if expired.is_set():
            raise TimeoutError('Source response exceeded the transfer deadline')


class ApprovedSource:
    def __init__(self, db, rules, *, clock=time.time, connect=http.client.HTTPSConnection):
        self.db, self.clock, self.connect = db, clock, connect
        self.rules = {}
        self.pins = {}
        for entry in rules:
            if set(entry) - {'host','minimumIntervalSeconds','resources','rulesReference','disallowedPathPrefixes'}:
                raise ValueError('Unsupported source rule')
            excluded = entry.get('disallowedPathPrefixes',[])
            if not isinstance(excluded,list) or any(not isinstance(path,str) or not path.startswith('/') for path in excluded):
                raise ValueError('Invalid excluded paths')
            host, delay = entry['host'], entry['minimumIntervalSeconds']
            if (not re.fullmatch(r'[a-z0-9][a-z0-9.-]*', host) or host in self.rules
                    or type(delay) is not int or not 1 <= delay <= 86400
                    or not isinstance(entry['rulesReference'], str) or not entry['rulesReference'].strip()
                    or not isinstance(entry['resources'], list)):
                raise ValueError('Invalid source rules')
            self.rules[host] = delay
            for value in entry['resources']:
                pin = descriptor(value, [host])
                url = urlsplit(pin['sourceURL'])
                path = unquote(url.path or '/', errors='strict')
                if (url.username is not None or url.password is not None or '%' in path or '\\' in path
                        or any(ord(char)<32 or ord(char)==127 for char in pin['sourceURL']+path)
                        or any(part in ('.','..') for part in path.split('/'))
                        or any(path.startswith(prefix) for prefix in excluded)):
                    raise ValueError('Resource disagrees with source rules')
                key = self.key(pin)
                self.pins[key] = pin
        with transaction(db):
            db.execute('CREATE TABLE IF NOT EXISTS canon_source_gate(host TEXT PRIMARY KEY, due INTEGER NOT NULL, holder TEXT)')
            db.execute('''CREATE TABLE IF NOT EXISTS canon_source_chunks(unit TEXT, revision INTEGER, offset INTEGER,
                etag TEXT NOT NULL, body BLOB NOT NULL, PRIMARY KEY(unit, revision, offset))''')
            db.execute("""CREATE TRIGGER IF NOT EXISTS canon_source_cleanup AFTER UPDATE ON canon_intake
                WHEN OLD.revision!=NEW.revision OR NEW.state IN ('verified','blocked')
                BEGIN DELETE FROM canon_source_chunks WHERE unit=OLD.unit AND revision=OLD.revision; END""")

    @staticmethod
    def key(pin):
        return hashlib.sha256(json.dumps(pin, sort_keys=True, separators=(',', ':')).encode()).digest()

    def allowed(self, pin):
        return self.key(pin) in self.pins

    def fetch(self, pin, revision, token, attempts):
        if not self.allowed(pin):
            return 403, {}, b''
        source = urlsplit(pin['sourceURL'])
        host, unit, now = source.hostname, pin['unit'], int(self.clock())
        with transaction(self.db):
            self.db.execute('INSERT OR IGNORE INTO canon_source_gate VALUES(?,0,NULL)', (host,))
            due, holder = self.db.execute('SELECT due,holder FROM canon_source_gate WHERE host=?', (host,)).fetchone()
            if due > now:
                raise SourceDeferred(due)
            busy = self.db.execute('SELECT 1 FROM canon_intake_claims WHERE token=? AND expires>?', (holder, now)).fetchone()
            if busy:
                raise SourceDeferred(now + self.rules[host])
            self.db.execute('UPDATE canon_source_gate SET due=?,holder=? WHERE host=?', (now+self.rules[host], token, host))
        def cooldown(headers):
            at = int(self.clock())
            until = at+retry_delay(headers, at, attempts)
            # A local retry cap never shortens a longer valid source embargo.
            raw = headers.get('Retry-After','').strip(' ')
            if re.fullmatch(r'[0-9]+',raw):
                digits = raw.lstrip('0') or '0'
                until = max(until,min(2**63-1,at+int(digits)) if len(digits)<19 else 2**63-1)
            elif re.fullmatch(r'[A-Z][a-z]{2}, [0-9]{2} [A-Z][a-z]{2} [0-9]{4} [0-9:]{8} GMT', raw):
                try:
                    until = max(until,int(parsedate_to_datetime(raw).timestamp()))
                except (ValueError,TypeError,OverflowError):
                    pass
            with transaction(self.db):
                self.db.execute('UPDATE canon_source_gate SET due=max(due,?) WHERE host=?',(until,host))
        try:
            status, headers, body = self.transfer(source, pin, revision, token)
            if status == 429 or 500 <= status <= 599:
                cooldown(headers)
            return status, headers, body
        except (TimeoutError, OSError, http.client.HTTPException) as error:
            cooldown({})
            if isinstance(error, TimeoutError):
                raise
            raise ConnectionError('Source connection interrupted') from error
        finally:
            with transaction(self.db):
                self.db.execute('UPDATE canon_source_gate SET holder=NULL WHERE host=? AND holder=?', (host, token))

    def transfer(self, source, pin, revision, token):
        unit, size = pin['unit'], pin['bytes']
        chunks = self.db.execute('SELECT offset,etag,body FROM canon_source_chunks WHERE unit=? AND revision=? ORDER BY offset',
                                 (unit, revision)).fetchall()
        data = bytearray()
        etag = chunks[0][1] if chunks else None
        for offset, tag, chunk in chunks:
            if offset != len(data) or tag != etag or offset+len(chunk)>size:
                raise ValueError('Invalid checkpoint')
            data.extend(chunk)
        start = len(data)
        headers = {'Accept-Encoding':'identity', 'User-Agent':'Dharmagate-Canon-Intake/1.0'}
        if start:
            headers.update({'Range':f'bytes={start}-', 'If-Range':etag})
        conn = self.connect(source.hostname, timeout=15)
        with closing(conn), ExitStack() as response_scope:
            conn.request('GET', urlunsplit(('', '', source.path or '/', source.query, '')), headers=headers)
            response_scope.enter_context(response_deadline(conn))
            response = conn.getresponse()
            def single(name):
                values = response.headers.get_all(name) or []
                return values[0] if len(values)==1 else None
            status = response.status
            if status not in (200, 206):
                retry = single('Retry-After')
                return status, {'Retry-After':retry} if retry else {}, b''
            if response.headers.get_all('Content-Encoding') not in (None, ['identity']):
                return 412, {}, b''
            tag = single('ETag')
            if status == 206:
                if not start or tag != etag or single('Content-Range')!=f'bytes {start}-{size-1}/{size}':
                    return 412, {}, b''
            else:
                # Server may ignore Range, or If-Range may select a new entity.
                # Start the full response from zero, then re-check the original pin.
                with transaction(self.db):
                    if not self.owns(unit, revision, token):
                        raise ValueError('Stale transfer')
                    self.db.execute('DELETE FROM canon_source_chunks WHERE unit=? AND revision=?', (unit,revision))
                data.clear()
            strong = isinstance(tag,str) and re.fullmatch(r'"[!#-~]{1,180}"', tag)
            while True:
                chunk = response.read1(min(262144, size-len(data)+1))
                if not chunk:
                    break
                offset = len(data)
                if offset+len(chunk)>size:
                    return 412, {}, b''
                if strong and offset+len(chunk)<size:
                    with transaction(self.db):
                        if not self.owns(unit,revision,token):
                            raise ValueError('Stale transfer')
                        self.db.execute('INSERT INTO canon_source_chunks VALUES(?,?,?,?,?)', (unit,revision,offset,tag,chunk))
                data.extend(chunk)
            if len(data)<size:
                raise ConnectionError('Truncated response')
            return 200, {}, bytes(data)

    def owns(self,unit,revision,token):
        return self.db.execute("""SELECT 1 FROM canon_intake q JOIN canon_intake_claims c USING(unit,revision)
            WHERE q.unit=? AND q.revision=? AND c.token=? AND q.state IN ('pending','backoff')""",
            (unit,revision,token)).fetchone() is not None


def open_queue(db, rules, *, admit, clock=time.time, connect=http.client.HTTPSConnection):
    """Only these reviewed descriptors and a current explicit grant can reach the source."""
    rules = list(rules)
    adapter = None
    queue = Intake(db, hosts=[entry['host'] for entry in rules], clock=clock, fetch=None,
                   admit=lambda pin: adapter.allowed(pin) and admit(pin) is True)
    adapter = ApprovedSource(db, rules, clock=clock, connect=connect)
    queue.source_adapter = adapter
    return queue


if __name__ == '__main__':
    p = argparse.ArgumentParser(description='Advance one private, permitted source unit and persist its checkpoint')
    p.add_argument('database')
    p.add_argument('rules', help='Reviewed local JSON array with host, rulesReference, minimumIntervalSeconds, resources')
    p.add_argument('unit')
    p.add_argument('--revision', type=int, help='Expected prior revision when changing the descriptor')
    args = p.parse_args()
    def load():
        with open(args.rules, encoding='utf-8') as f:
            return json.load(f)
    rules = load()
    matches = [pin for rule in rules for pin in rule['resources'] if pin['unit']==args.unit]
    if len(matches)>1:
        p.error('Select one permitted version per unit')
    with sqlite3.connect(args.database) as db:
        if matches:
            queue = open_queue(db,rules,admit=lambda pin:load()==rules)
            revision = queue.enqueue(matches[0],expected_revision=args.revision)
        else:
            # Permit local withdrawal after a source removes the last resource.
            stored = db.execute('SELECT revision,descriptor FROM canon_intake WHERE unit=?',(args.unit,)).fetchone()
            if not stored:
                p.error('Unknown unit')
            revision, raw = stored
            queue = Intake(db,hosts=[urlsplit(json.loads(raw)['sourceURL']).hostname],fetch=None,clock=time.time,admit=lambda _:False)
        print(json.dumps({'unit':args.unit,'revision':revision,'state':queue.step(args.unit,revision)}))
