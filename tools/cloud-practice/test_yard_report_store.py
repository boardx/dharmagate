import asyncio
from contextlib import closing
import os
from pathlib import Path
import sqlite3
import tempfile
import unittest

from yard_report_store import PrivateYardReportStore
from yard_social import YardSocial


class PrivateReportTest(unittest.IsolatedAsyncioTestCase):
    async def test_restart_and_concurrent_room_instances_preserve_one_private_record(self):
        with tempfile.TemporaryDirectory() as directory:
            replies=[]
            async def send(to,message):
                replies.append((to,message['code']))
            def room():
                return YardSocial('here',save_report_once=PrivateYardReportStore(directory).save_once)
            names={'reporter':'甲','subject':'乙','other':'丙'}
            command={'type':'yard_report','to':'subject','reason':'spam','requestId':'b'*32}
            await asyncio.gather(*(room().dispatch('reporter',command,names,send) for _ in range(3)))
            await room().dispatch('reporter',command,names,send)
            await room().dispatch('reporter',dict(command,to='other'),names,send)
            self.assertEqual(replies,[('reporter','stored')]*4+[('reporter','failed')])
            path=Path(directory)/'yard-reports.sqlite3'
            self.assertEqual(path.stat().st_mode & 0o077,0)
            with closing(sqlite3.connect(path)) as database:
                row,=database.execute('SELECT * FROM reports')
            self.assertEqual(row[1:],('here','reporter','subject','spam'))
            self.assertNotIn(command['requestId'],row)

    def test_shared_directories_or_existing_shared_files_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            os.chmod(directory,0o750)
            with self.assertRaises(PermissionError):
                PrivateYardReportStore(directory)
            os.chmod(directory,0o700)
            path=Path(directory)/'yard-reports.sqlite3'
            path.touch()
            path.chmod(0o640)
            with self.assertRaises(PermissionError):
                PrivateYardReportStore(directory)
