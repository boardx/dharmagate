"""Explicit-input canon intake. No discovery, credentials, queues or implicit network.
Caller supplies fetch(url)->(status,headers,bytes) and a local sqlite connection.
Only pinned original bytes are persisted; display/search rights remain independent.
"""
import hashlib,json,re,urllib.parse
import http.client
from time import monotonic_ns
import intake_usage
from datetime import datetime,timezone
SCHEMA='''CREATE TABLE IF NOT EXISTS canon_intake(unit TEXT PRIMARY KEY, revision INTEGER NOT NULL, descriptor TEXT NOT NULL, state TEXT NOT NULL, retry_at INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, body BLOB)'''
EVENT_SCHEMA = """CREATE TABLE IF NOT EXISTS canon_intake_events(
 id INTEGER PRIMARY KEY, unit TEXT NOT NULL, revision INTEGER NOT NULL,
 attempt INTEGER NOT NULL, code TEXT NOT NULL, at INTEGER NOT NULL)"""
VERSION_SCHEMA = """CREATE TABLE IF NOT EXISTS canon_intake_versions(
 unit TEXT NOT NULL, revision INTEGER NOT NULL, work TEXT NOT NULL,
 version TEXT NOT NULL, sha256 TEXT NOT NULL, rights_revision TEXT NOT NULL,
 PRIMARY KEY(unit,revision))"""
EVENT_INDEX = "CREATE INDEX IF NOT EXISTS canon_intake_history ON canon_intake_events(unit,revision,id)"
def record_event(db, unit, revision, attempt, code, now):
 db.execute('INSERT INTO canon_intake_events(unit,revision,attempt,code,at) VALUES(?,?,?,?,?)',
            (unit, revision, attempt, code, now))

STATES=('pending','backoff','verified','blocked')
def retry_delay(headers,now,attempts):
 """Bounded Retry-After delta/date handling; malformed values use bounded backoff."""
 fallback=min(3600,2**min(attempts+1,12))
 if not isinstance(headers,dict):return fallback
 values=[v for k,v in headers.items() if isinstance(k,str) and k.lower()=='retry-after']
 if len(values)!=1 or not isinstance(values[0],str):return fallback
 # Reject controls before trimming so even trailing CR/LF cannot disappear.
 if any(ord(ch)<32 or ord(ch)==127 for ch in values[0]):return fallback
 value=values[0].strip(' ')
 if not value or len(value)>128:return fallback
 if re.fullmatch(r'[0-9]+',value):
  # Limit parsing work before converting an adversarially huge decimal string.
  digits=value.lstrip('0') or '0'
  return max(1,min(86400,int(digits))) if len(digits)<=6 else 86400
 # Supported HTTP-date is the canonical IMF-fixdate form only, complete GMT.
 # Obsolete RFC850/asctime, numeric offsets and leap-second forms fall back.
 match=re.fullmatch(r'(Mon|Tue|Wed|Thu|Fri|Sat|Sun), ([0-9]{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) ([0-9]{4}) ([0-9]{2}):([0-9]{2}):([0-9]{2}) GMT',value)
 if not match:return fallback
 weekday,day,month,year,hour,minute,second=match.groups()
 months=('Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec')
 weekdays=('Mon','Tue','Wed','Thu','Fri','Sat','Sun')
 try:
  when=datetime(int(year),months.index(month)+1,int(day),int(hour),int(minute),int(second),tzinfo=timezone.utc)
  if weekdays[when.weekday()]!=weekday:return fallback
  return max(1,min(86400,int(when.timestamp())-now))
 except (TypeError,ValueError,OverflowError):return fallback
def descriptor(value,hosts):
 d=json.loads(json.dumps(value));u=urllib.parse.urlsplit(d['sourceURL'])
 if u.scheme!='https' or u.hostname not in hosts or u.username or u.password or u.fragment or u.port not in (None,443):raise ValueError('official source URL required')
 if not re.fullmatch(r'[A-Z]{1,3}\d{2,3}n[A-Za-z0-9_.-]{1,40}',d['unit']):raise ValueError('unit')
 if not re.fullmatch(r'[0-9a-f]{64}',d['sha256']) or type(d['bytes']) is not int or not 0<d['bytes']<=32_000_000:raise ValueError('pin')
 if not all(isinstance(d.get(k),str) and 0<len(d[k])<=512 for k in ('work','version','rightsRevision','license','provenance')):raise ValueError('provenance')
 if set(d.get('actions',{}))!={'download','display','search','rag','embedding','training'} or any(type(v)is not bool for v in d['actions'].values()):raise ValueError('actions')
 if d['actions']['download'] is not True or any(d['actions'][a] for a in ('rag','embedding','training')):raise ValueError('rights')
 return d
def create_https_fetch(hosts, *, timeout=15, connect=http.client.HTTPSConnection):
 """Explicit HTTPS input adapter for Intake. No redirects or credential forwarding."""
 allowed = frozenset(hosts)
 if not allowed or not isinstance(timeout, (int, float)) or not 0 < timeout <= 60:
  raise ValueError('explicit hosts and bounded timeout required')

 def fetch(url, *, max_bytes, redirect):
  source = urllib.parse.urlsplit(url)
  if (redirect != 'error' or type(max_bytes) is not int or not 0 < max_bytes <= 32_000_000
      or source.scheme != 'https' or source.hostname not in allowed
      or source.username is not None or source.password is not None or source.fragment
      or source.port not in (None, 443) or any(ord(char) < 32 for char in url)):
   raise ValueError('official source required')
  connection = connect(source.hostname, timeout=timeout)
  try:
   target = urllib.parse.urlunsplit(('', '', source.path or '/', source.query, ''))
   connection.request('GET', target, headers={'Accept-Encoding': 'identity'})
   response = connection.getresponse()
   retry_headers = response.headers.get_all('Retry-After') or []
   headers = {'Retry-After': retry_headers[0]} if len(retry_headers) == 1 else {}
   # Do not consume redirect, denial or error bodies. Intake validates the
   # exact length and SHA-256 before storage even if Content-Length is absent.
   body = response.read(max_bytes + 1) if response.status == 200 else b''
   return response.status, headers, body
  except TimeoutError:
   raise
  except (OSError, http.client.HTTPException) as error:
   raise ConnectionError('SOURCE_CONNECTION') from error
  finally:
   connection.close()
 return fetch


class SourceDeferred(Exception):
 def __init__(self, until):
  self.until = until


class Intake:
 def __init__(self,db,*,hosts,fetch,clock,admit,max_attempts=5,max_concurrent=4):
  if type(max_attempts) is not int or not 1<=max_attempts<=20:raise ValueError('attempt budget')
  if type(max_concurrent) is not int or not 1<=max_concurrent<=32:raise ValueError('concurrency bound')
  self.max_concurrent=max_concurrent
  self.source_adapter=None
  self.max_attempts=max_attempts
  self.db=db;self.hosts=frozenset(hosts);self.fetch=fetch;self.clock=clock;self.admit=admit
  if not self.hosts:raise ValueError('explicit official hosts required')
  db.execute(SCHEMA)
  db.execute(EVENT_SCHEMA)
  db.execute(EVENT_INDEX)
  db.execute(VERSION_SCHEMA)
  intake_usage.install(db)
 def enqueue(self,value,expected_revision=None):
  d=descriptor(value,self.hosts)
  encoded=json.dumps(d,sort_keys=True,separators=(',',':'))
  with intake_usage.transaction(self.db):
   # Serialize admission with budget configuration and other enqueues before reading.
   self.db.execute('UPDATE canon_intake_budget SET id=id WHERE id=1')
   old=self.db.execute('SELECT revision,descriptor FROM canon_intake WHERE unit=?',(d['unit'],)).fetchone()
   if old and (old[1]==encoded or json.loads(old[1])==d):return old[0]
   if (old[0] if old else None)!=expected_revision:raise ValueError('revision conflict')
   revision=(old[0]+1)if old else 1
   intake_usage.reserve(self.db,d['unit'],revision,d['bytes'])
   if old:
    cur=self.db.execute("UPDATE canon_intake SET revision=?,descriptor=?,state='pending',retry_at=0,attempts=0,body=NULL WHERE unit=? AND revision=?",(revision,encoded,d['unit'],expected_revision))
    if cur.rowcount!=1:raise ValueError('revision conflict')
    previous=json.loads(old[1])
    # Preserve the prior revision from an existing pre-history database too.
    self.db.execute('INSERT OR IGNORE INTO canon_intake_versions VALUES(?,?,?,?,?,?)',
                    (d['unit'],old[0],previous['work'],previous['version'],previous['sha256'],previous['rightsRevision']))
   else:
    self.db.execute("INSERT INTO canon_intake(unit,revision,descriptor,state) VALUES(?,?,?,'pending')",(d['unit'],revision,encoded))
   self.db.execute('INSERT INTO canon_intake_versions VALUES(?,?,?,?,?,?)',
                   (d['unit'],revision,d['work'],d['version'],d['sha256'],d['rightsRevision']))
  return revision
 def step(self,unit,revision):
  row=self.db.execute('SELECT descriptor,state,retry_at,attempts FROM canon_intake WHERE unit=? AND revision=?',(unit,revision)).fetchone()
  if not row:raise ValueError('revision conflict')
  source, state, retry_at, attempts = row
  d = json.loads(source)
  now = int(self.clock())
  token = None
  started_ns = None
  returned_bytes = None
  hashed_bytes = 0
  def save(state, code, *, body=None, retry=0, count=attempts, prior=None):
   elapsed_us = (monotonic_ns() - started_ns) // 1000 if count > attempts else None
   # A stale fetch may finish after another worker or an operator. Update the
   # exact observed state and its audit record in a single transaction.
   with intake_usage.transaction(self.db):
    # A withdrawal may win during network I/O. Keep metering the completed
    # old attempt without writing any response body into the new revision.
    owned = token is None or self.db.execute(
     'DELETE FROM canon_intake_claims WHERE unit=? AND token=?', (unit, token)).rowcount == 1
    changed = owned and self.db.execute(
     'UPDATE canon_intake SET state=?,body=?,retry_at=?,attempts=? '
     'WHERE unit=? AND revision=? AND state=? AND retry_at=? AND attempts=?',
     (state,body,retry,count,unit,revision,row[1],retry_at,attempts)).rowcount == 1
    if changed:
     at = int(self.clock())
     if prior:
      record_event(self.db, unit, revision, count, prior, at)
     record_event(self.db, unit, revision, count, code, at)
    superseded = not changed and self.db.execute(
     'SELECT 1 FROM canon_intake WHERE unit=? AND revision>?', (unit, revision)).fetchone()
    if count > attempts and (owned or superseded):
     inserted = self.db.execute('INSERT OR IGNORE INTO canon_intake_meter VALUES(?,?,?,?,?)',
                                (unit, revision, count, returned_bytes, hashed_bytes)).rowcount
     if inserted:
      self.db.execute('INSERT INTO canon_intake_elapsed VALUES(?,?,?,?)',(unit,revision,count,elapsed_us))
   if not changed:
    raise ValueError('revision conflict')
   return state

  if state == 'blocked':
   return state
  if self.admit(json.loads(source)) is not True:
   return save('blocked', 'RIGHTS_WITHDRAWN')
  if state == 'verified' or retry_at > now:
   return state
  if attempts >= self.max_attempts:
   return save('blocked', 'RETRY_BUDGET_EXHAUSTED')
  if self.admit(json.loads(source)) is not True:
   return save('blocked', 'RIGHTS_WITHDRAWN')

  with intake_usage.claim_attempt(self.db, unit, revision, attempts+1, now, self.max_concurrent) as token:
   if not token:
    return state
   # A peer may have committed after the initial read but before this claim.
   current = self.db.execute('SELECT state,retry_at,attempts FROM canon_intake WHERE unit=? AND revision=?',
                             (unit, revision)).fetchone()
   if current is None or tuple(current) != (state, retry_at, attempts):
    raise ValueError('revision conflict')
   headers = {}
   retry_code = None
   started_ns = monotonic_ns()
   try:
    if self.source_adapter is not None:
     try:
      status, headers, body = self.source_adapter.fetch(d,revision,token,attempts)
     except SourceDeferred as wait:
      return save('backoff','SOURCE_PACING',retry=wait.until)
    else:
     status, headers, body = self.fetch(d['sourceURL'], max_bytes=d['bytes'], redirect='error')
   except TimeoutError:
    retry_code = 'SOURCE_TIMEOUT'
   except ConnectionError:
    retry_code = 'SOURCE_CONNECTION'
   except Exception:
    # Adapter exceptions can contain source URLs or other private details.
    retry_code = 'SOURCE_ADAPTER_ERROR'
   else:
    if isinstance(body, bytes):
     returned_bytes = len(body)
    if type(status) is not int or not 100 <= status <= 599:
     return save('blocked', 'RESPONSE_INVALID', count=attempts+1)
    if status == 429:
     retry_code = 'HTTP_RATE_LIMIT'
    elif 500 <= status <= 599:
     retry_code = 'HTTP_SERVER_ERROR'

   count = attempts + 1
   if self.admit(json.loads(source)) is not True:
    return save('blocked', 'RIGHTS_WITHDRAWN', count=count)
   if retry_code:
    if count >= self.max_attempts:
     return save('blocked', 'RETRY_BUDGET_EXHAUSTED', count=count, prior=retry_code)
    failed_at = int(self.clock())
    after = failed_at + retry_delay(headers, failed_at, attempts)
    return save('backoff', retry_code, retry=after, count=count)
   if status != 200:
    return save('blocked', 'HTTP_STATUS_REJECTED', count=count)
   if not isinstance(body, bytes):
    return save('blocked', 'RESPONSE_TYPE_REJECTED', count=count)
   if len(body) != d['bytes']:
    return save('blocked', 'BYTE_LENGTH_MISMATCH', count=count)
   hashed_bytes = len(body)
   if hashlib.sha256(body).hexdigest() != d['sha256']:
    return save('blocked', 'CONTENT_HASH_MISMATCH', count=count)
   if self.admit(json.loads(source)) is not True:
    return save('blocked', 'RIGHTS_WITHDRAWN', count=count)
   return save('verified', 'VERIFIED', body=body, count=count)

 def structured_preview(self, unit, revision, *, allow_derivative, normalized_text=False):
  """Convert a private verified XML pin only with explicit current derivative permission."""
  from structured_reader import convert, verify
  if not callable(allow_derivative):
   raise ValueError('DERIVATIVE_PERMISSION_REQUIRED')
  def current():
   row = self.db.execute(
    'SELECT descriptor,state FROM canon_intake WHERE unit=? AND revision=?', (unit, revision)).fetchone()
   if not row or row[1] != 'verified':
    raise ValueError('VERIFIED_REVISION_REQUIRED')
   if self.admit(json.loads(row[0])) is not True or allow_derivative(json.loads(row[0])) is not True:
    raise ValueError('DERIVATIVE_PERMISSION_REQUIRED')
   return json.loads(row[0])

  pinned = current()
  row = self.db.execute("SELECT body FROM canon_intake WHERE unit=? AND revision=? AND state='verified'",
                        (unit, revision)).fetchone()
  if not row or row[0] is None:
   raise ValueError('VERIFIED_REVISION_REQUIRED')
  raw = row[0]
  if normalized_text:
   from normalized_text import xml_profile, build_view
   profile = xml_profile(raw)
  model = convert(raw, expected_sha256=pinned['sha256'])
  if model['unit'] != unit:
   raise ValueError('VERIFIED_UNIT_MISMATCH')
  verify(raw, model)
  if normalized_text:
   model['normalizedText'] = build_view(model, profile)
  current()
  return model

 def cursor(self):
  return [{'unit':r[0],'revision':r[1],'state':r[2],'retryAt':r[3],'attempts':r[4]}for r in self.db.execute('SELECT unit,revision,state,retry_at,attempts FROM canon_intake ORDER BY unit')]

def coverage_status(*,intake_state,actions,reader_verified=False,human_accepted=False):
 """Never promote acquired bytes into readable/searchable or business-accepted units."""
 if intake_state not in STATES or any(type(v)is not bool for v in (reader_verified,human_accepted)):raise ValueError('coverage proof')
 if set(actions)!={'download','display','search','rag','embedding','training'}or any(type(v)is not bool for v in actions.values()):raise ValueError('actions')
 verified=intake_state=='verified';readable=verified and actions['display'] and reader_verified
 return {'acquisition':intake_state,'sourceVerified':verified,'readerVerified':verified and reader_verified,'readable':readable,'searchable':readable and actions['search'],'humanAccepted':readable and human_accepted,'rag':False,'embedding':False,'training':False}
