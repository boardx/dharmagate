"""Write-only binding for the isolated yard host's private reports."""
import asyncio
from contextlib import closing
from hashlib import sha256
import json
import os
from pathlib import Path
import sqlite3
import stat


class PrivateYardReportStore:
    def __init__(self, directory):
        directory = Path(directory)
        info = directory.lstat()
        if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
            raise PermissionError("The local report store requires an owner-only directory")
        self.path = directory / 'yard-reports.sqlite3'
        descriptor = os.open(self.path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        try:
            info = os.fstat(descriptor)
            if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
                raise PermissionError("The local report store requires an owner-only database")
        finally:
            os.close(descriptor)
        with closing(sqlite3.connect(self.path)) as database:
            database.execute("""CREATE TABLE IF NOT EXISTS reports (
                receipt TEXT PRIMARY KEY, room TEXT NOT NULL, reporter TEXT NOT NULL,
                subject TEXT NOT NULL, reason TEXT NOT NULL)""")

    async def save_once(self, record, request_id):
        await asyncio.to_thread(self._commit, record, request_id)

    def _commit(self, record, request_id):
        key = json.dumps([record['room'], record['reporter'], request_id], separators=(',', ':'))
        receipt = sha256(key.encode()).hexdigest()
        values = tuple(record[field] for field in ('room','reporter','subject','reason'))
        with closing(sqlite3.connect(self.path)) as database, database:
            inserted = database.execute(
                'INSERT INTO reports VALUES (?, ?, ?, ?, ?) ON CONFLICT(receipt) DO NOTHING',
                (receipt, *values))
            if inserted.rowcount == 0:
                existing = database.execute('SELECT room, reporter, subject, reason FROM reports WHERE receipt=?',
                                            (receipt,)).fetchone()
                if existing != values:
                    raise ValueError("Request already used")
