"""Explicit-input canon intake. No discovery, credentials, queues or implicit network.
Caller supplies fetch(url)->(status,headers,bytes) and a local sqlite connection.
Only pinned original bytes are persisted; display/search rights remain independent.
"""
import hashlib,json,re,urllib.parse
from datetime import datetime,timezone
SCHEMA='''CREATE TABLE IF NOT EXISTS canon_intake(unit TEXT PRIMARY KEY, revision INTEGER NOT NULL, descriptor TEXT NOT NULL, state TEXT NOT NULL, retry_at INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, body BLOB)'''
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
class Intake:
 def __init__(self,db,*,hosts,fetch,clock,admit,max_attempts=5):
  if type(max_attempts) is not int or not 1<=max_attempts<=20:raise ValueError('attempt budget')
  self.max_attempts=max_attempts
  self.db=db;self.hosts=frozenset(hosts);self.fetch=fetch;self.clock=clock;self.admit=admit
  if not self.hosts:raise ValueError('explicit official hosts required')
  db.execute(SCHEMA)
 def enqueue(self,value,expected_revision=None):
  d=descriptor(value,self.hosts);encoded=json.dumps(d,sort_keys=True,separators=(',',':'));old=self.db.execute('SELECT revision,descriptor FROM canon_intake WHERE unit=?',(d['unit'],)).fetchone()
  if old and old[1]==encoded:return old[0]
  if (old[0] if old else None)!=expected_revision:raise ValueError('revision conflict')
  revision=(old[0]+1)if old else 1
  if old:
   cur=self.db.execute("UPDATE canon_intake SET revision=?,descriptor=?,state='pending',retry_at=0,attempts=0,body=NULL WHERE unit=? AND revision=?",(revision,encoded,d['unit'],expected_revision))
   if cur.rowcount!=1:raise ValueError('revision conflict')
  else:self.db.execute("INSERT INTO canon_intake(unit,revision,descriptor,state) VALUES(?,?,?,'pending')",(d['unit'],revision,encoded))
  self.db.commit();return revision
 def step(self,unit,revision):
  row=self.db.execute('SELECT descriptor,state,retry_at,attempts FROM canon_intake WHERE unit=? AND revision=?',(unit,revision)).fetchone()
  if not row:raise ValueError('revision conflict')
  d=json.loads(row[0]);now=int(self.clock())
  if self.admit(json.loads(row[0])) is not True:return self._save(unit,revision,'blocked',None,0,row[3])
  if row[1]=='verified':return 'verified'
  if row[1]=='blocked':return 'blocked'
  if row[3]>=self.max_attempts:return self._save(unit,revision,'blocked',None,0,row[3])
  if row[2]>now:return row[1]
  if self.admit(json.loads(row[0])) is not True:return self._save(unit,revision,'blocked',None,0,row[3])
  # Fetch must disable redirects and bound its stream to d['bytes']; returned bytes rechecked.
  try:
   status,headers,body=self.fetch(d['sourceURL'],max_bytes=d['bytes'],redirect='error')
  except (TimeoutError,ConnectionError):
   return self._retry(unit,revision,row,{},int(self.clock()))
  if status==429 or 500<=status<=599:
   return self._retry(unit,revision,row,headers,int(self.clock()))
  if status!=200 or not isinstance(body,bytes) or len(body)!=d['bytes'] or hashlib.sha256(body).hexdigest()!=d['sha256'] or self.admit(json.loads(row[0]))is not True:return self._save(unit,revision,'blocked',None,0,row[3]+1)
  return self._save(unit,revision,'verified',body,0,row[3]+1)
 def _retry(self,unit,revision,row,headers,now):
  attempts=row[3]+1
  if self.admit(json.loads(row[0])) is not True or attempts>=self.max_attempts:
   return self._save(unit,revision,'blocked',None,0,attempts)
  return self._save(unit,revision,'backoff',None,now+retry_delay(headers,now,row[3]),attempts)
 def _save(self,unit,revision,state,body,retry,attempts):
  cur=self.db.execute('UPDATE canon_intake SET state=?,body=?,retry_at=?,attempts=? WHERE unit=? AND revision=?',(state,body,retry,attempts,unit,revision))
  if cur.rowcount!=1:raise ValueError('revision conflict')
  self.db.commit();return state
 def cursor(self):
  return [{'unit':r[0],'revision':r[1],'state':r[2],'retryAt':r[3],'attempts':r[4]}for r in self.db.execute('SELECT unit,revision,state,retry_at,attempts FROM canon_intake ORDER BY unit')]

def coverage_status(*,intake_state,actions,reader_verified=False,human_accepted=False):
 """Never promote acquired bytes into readable/searchable or business-accepted units."""
 if intake_state not in STATES or any(type(v)is not bool for v in (reader_verified,human_accepted)):raise ValueError('coverage proof')
 if set(actions)!={'download','display','search','rag','embedding','training'}or any(type(v)is not bool for v in actions.values()):raise ValueError('actions')
 verified=intake_state=='verified';readable=verified and actions['display'] and reader_verified
 return {'acquisition':intake_state,'sourceVerified':verified,'readerVerified':verified and reader_verified,'readable':readable,'searchable':readable and actions['search'],'humanAccepted':readable and human_accepted,'rag':False,'embedding':False,'training':False}
