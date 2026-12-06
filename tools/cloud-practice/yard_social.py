"""Recipient-scoped social dispatch for one isolated, authenticated yard room.

The host supplies a snapshot of active member IDs and names and a delivery callback
bound to those exact sockets. Create one instance per room, and call leave on disconnect.
"""
import asyncio
from collections import OrderedDict
from time import monotonic
import re
import uuid


class YardSocial:
    capability = 'yard-recipient-v1'
    greeting_capability = 'yard-directed-wave-v1'
    chat_capability = 'yard-chat-echo-v1'

    def __init__(self, room, clock=monotonic, *, save_report=None, save_report_once=None):
        self.room = room
        self.save_report_once = save_report_once
        self.save_report = save_report
        self.report_receipts = {}
        self.clock = clock
        self.blocks = {}
        self.last = {}
        self.seen = {}
        self.greetings = {}
        self.lotus_epoch = uuid.uuid4().hex
        self.lotus_receipts = OrderedDict()
        self.chat_lock = asyncio.Lock()
        self.chat_sent = {}
        self.chat_sessions = {}

    def leave(self, member):
        self.report_receipts.pop(member,None)
        self.blocks.pop(member, None)
        for blocked in self.blocks.values():
            blocked.discard(member)
        self.last.pop(member, None)
        self.seen.pop(member, None)
        self.greetings.pop(member, None)
        self.chat_sent.pop(member, None)
        self.chat_sessions.pop(member,None)

    async def dispatch(self, member, command, names, deliver):
        if member not in names or command.get('room', self.room) != self.room:
            return
        kind = command.get('type')
        if kind == 'yard_report':
            if self.save_report or self.save_report_once:
                await self.report(member,command,names,deliver)
            return
        if kind == 'yard_lotus' and 'epoch' in command:
            await self.private_lotus(member,command,names,deliver)
            return
        if kind == 'yard_greet':
            await self.greet(member, command, names, deliver)
            return
        if kind == 'chat':
            generation = self.chat_sessions.setdefault(member,object())
            async with self.chat_lock:
                if self.chat_sessions.get(member) is generation:
                    await self.chat(member, command, names, deliver)
            return
        if kind not in ('earth_action', 'yard_lotus', 'yard_block'):
            return
        target = command.get('to')
        async def send(recipient, **message):
            return await deliver(recipient, dict(message, room=self.room))
        async def receipt(code):
            return await send(member, type='earth_receipt', code=code)
        if kind in ('yard_lotus', 'yard_block') and (
            not isinstance(target, str) or target == member or target not in names
        ):
            await receipt('YARD_TARGET_UNAVAILABLE')
            return
        if kind == 'yard_block':
            blocked = command.get('blocked')
            if not isinstance(blocked, bool):
                return
            selection = self.blocks.setdefault(member, set())
            if blocked: selection.add(target)
            else: selection.discard(target)
            await send(member, type='yard_block', to=target, blocked=blocked)
            return
        if kind == 'earth_action' and command.get('action') != 'wave':
            return
        request = command.get('requestId')
        if not isinstance(request, str) or not 1 <= len(request) <= 64:
            return
        seen = self.seen.setdefault(member, OrderedDict())
        if request in seen:
            return
        seen[request] = True
        if len(seen) > 128:
            seen.popitem(last=False)
        now = self.clock()
        bucket = 'action'
        last = self.last.setdefault(member, {})
        if now - last.get(bucket, float('-inf')) < 1:
            await receipt('EARTH_ACTION_COOLDOWN')
            return
        last[bucket] = now
        if kind == 'yard_lotus':
            if member in self.blocks.get(target, ()) or target in self.blocks.get(member, ()):
                await receipt('YARD_TARGET_UNAVAILABLE')
                return
            queued = await send(target, type='yard_lotus', sender=member, to=target)
            if queued:
                await send(member, type='yard_lotus', sender=member, to=target)
            else:
                await receipt('YARD_TARGET_UNAVAILABLE')
            return
        for recipient in names:
            if member in self.blocks.get(recipient, ()):
                continue
            await send(recipient, type='earth_action', action='wave', name=names[member], **{'from':member})

    async def chat(self, member, command, names, deliver):
        text, request = command.get('text'), command.get('requestId')
        if not isinstance(request, str) or not 1 <= len(request) <= 64:
            return
        async def send_to(recipient, event):
            try:
                await asyncio.wait_for(deliver(recipient,event),timeout=2)
            except (asyncio.TimeoutError, OSError):
                # One unreachable socket must not hold the room's ordered dispatch.
                return

        async def error(code):
            await send_to(member, {'type':'earth_receipt','room':self.room,'code':code,'requestId':request})
        if not isinstance(text, str) or not 1 <= len(text.strip()) <= 240:
            await error('YARD_CHAT_INVALID')
            return
        sent = self.chat_sent.setdefault(member, OrderedDict())
        if request in sent:
            if sent[request]['text'] == text.strip():
                await send_to(member,sent[request])
            return
        now = self.clock()
        last = self.last.setdefault(member,{})
        if now-last.get('chat',float('-inf')) < 1:
            await error('EARTH_CHAT_COOLDOWN')
            return
        last['chat'] = now
        event = {'type':'chat','room':self.room,'sender':member,'name':names[member],
                 'text':text.strip(),'requestId':request}
        sent[request] = event
        if len(sent)>128:
            sent.popitem(last=False)
        await asyncio.gather(*(send_to(recipient,event) for recipient in names
                               if member not in self.blocks.get(recipient, ())))

    async def greet(self, member, command, names, deliver):
        request = command.get('requestId')
        target = command.get('to')
        if not isinstance(request, str) or not re.fullmatch(r'[0-9a-f]{32}', request) or not isinstance(target, str):
            return

        async def acknowledge(code):
            await deliver(member, {'type':'yard_greet_receipt', 'room':self.room,
                                   'to':target, 'requestId':request, 'code':code})

        history = self.greetings.setdefault(member, OrderedDict())
        if request in history:
            previous_target, sent = history[request]
            if previous_target == target and sent:
                await acknowledge('delivered')
            return
        if target == member or target not in names or member in self.blocks.get(target, ()) or target in self.blocks.get(member, ()):
            await acknowledge('unavailable')
            return
        now = self.clock()
        last = self.last.setdefault(member, {})
        if now - last.get('action', float('-inf')) < 1:
            await acknowledge('cooldown')
            return
        last['action'] = now
        # Reserve before awaiting the target socket. Replay only the sender's receipt.
        history[request] = (target, False)
        if len(history) > 256:
            history.popitem(last=False)
        sent = await deliver(target, {'type':'yard_greeting', 'room':self.room, 'from':member,
                                      'to':target, 'requestId':request})
        if sent:
            history[request] = (target, True)
        else:
            history.pop(request, None)
        await acknowledge('delivered' if sent else 'unavailable')

    async def private_lotus(self, member, command, names, deliver):
        target, request = command.get('to'), command.get('requestId')
        if command.get('epoch') != self.lotus_epoch or not isinstance(request,str) or not re.fullmatch(r'[0-9a-f]{32}',request):
            return
        if not isinstance(target,str) or not target or target==member:
            return
        base={'room':self.room,'to':target,'requestId':request,'epoch':self.lotus_epoch}
        event=dict(base,type='yard_lotus',sender=member)
        async def reject(code):
            await deliver(member,dict(base,type='yard_lotus_error',code=code))
        now=self.clock()
        cache=self.lotus_receipts
        for key,(at,_,complete) in list(cache.items()):
            if complete is not False and now-at>=120:
                del cache[key]
        key=(member,request)
        saved=cache.get(key)
        if saved:
            if saved[1]==target and saved[2]:
                await deliver(member,event)
            elif saved[1]==target and saved[2] is None:
                await reject('uncertain')
            return
        if target not in names or member in self.blocks.get(target,()) or target in self.blocks.get(member,()):
            await reject('unavailable')
            return
        last=self.last.setdefault(member,{})
        if len(cache)>=1024 or now-last.get('action',float('-inf'))<1:
            await reject('busy')
            return
        last['action']=now
        # Survives socket replacement for the same authenticated identity. Reserve slot
        # before I/O; never evict an unexpired receipt just to admit another gift.
        cache[key]=(now,target,False)
        try:
            delivered=await asyncio.wait_for(deliver(target,event),timeout=5)
        except asyncio.CancelledError:
            cache[key]=(self.clock(),target,None)
            raise
        except (asyncio.TimeoutError, OSError):
            # A transport failure can follow a successful socket write.
            cache[key]=(self.clock(),target,None)
            await reject('uncertain')
            return
        except Exception:
            cache[key]=(self.clock(),target,None)
            raise
        if delivered:
            cache[key]=(self.clock(),target,True)
            await deliver(member,event)
        else:
            del cache[key]
            await reject('unavailable')

    async def report(self, member, command, names, deliver):
        # Derive the reporter and room from the active socket. No room event, report list,
        # transcript, coordinates, invitation token or attachment enters this private sink.
        request=command.get('requestId')
        if not isinstance(request,str) or not re.fullmatch(r'[0-9a-f]{32}',request):
            return
        async def receipt(code):
            await deliver(member,{'type':'yard_report_receipt','room':self.room,'requestId':request,'code':code})
        target,reason=command.get('to'),command.get('reason')
        if (set(command)!={'type','to','reason','requestId'} or not isinstance(target,str) or
            target==member or target not in names or not isinstance(reason,str) or
            reason not in ('harassment','spam','inappropriate')):
            await receipt('invalid')
            return
        history=self.report_receipts.setdefault(member,OrderedDict())
        if request in history:
            prior=history[request]
            if prior==(target,reason,True):
                await receipt('stored')
            return
        last=self.last.setdefault(member,{})
        if self.clock()-last.get('report',float('-inf'))<10:
            await receipt('busy')
            return
        last['report']=self.clock()
        if len(history)>=64:history.popitem(last=False)
        history[request]=(target,reason,False)
        try:
            record={'room':self.room,'reporter':member,'subject':target,'reason':reason}
            if self.save_report_once:
                await self.save_report_once(record,request)
            else:
                await self.save_report(record)
        except Exception:
            history.pop(request,None)
            await receipt('failed')
            return
        history[request]=(target,reason,True)
        await receipt('stored')
