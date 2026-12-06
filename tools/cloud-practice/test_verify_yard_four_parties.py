import hashlib
import json
import shutil
import tempfile
import unittest
from pathlib import Path

from verify_yard_four_parties import compare,verify_run

BASE=Path(__file__).with_name('baselines')/'four-contexts-r51'


class FourPartyReceipts(unittest.TestCase):
    def test_duplicate_recordings_are_not_a_repeat_run(self):
        with self.assertRaisesRegex(ValueError,'same request'):
            compare([BASE/'run1',BASE/'run1'])

    def test_same_shape_delivery_with_another_request_or_a_private_spectator_payload_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            destination=Path(tmp)/'run'
            shutil.copytree(BASE/'run1',destination)
            for actor in ('bob','watch'):
                original=BASE/'run1'/(actor+'-socket.json')
                data=json.loads(original.read_text())
                if actor=='bob':
                    next(f for f in data['received'] if f['type']=='yard_greeting')['requestId']='different'
                else:
                    donor=json.loads((BASE/'run1/bob-socket.json').read_text())
                    data['received'].append(next(f for f in donor['received'] if f['type']=='yard_lotus'))
                payload=json.dumps(data).encode()
                (destination/original.name).write_bytes(payload)
                summary=json.loads((BASE/'run1/summary.json').read_text())
                summary[actor]['socket']['sha256']=hashlib.sha256(payload).hexdigest()
                (destination/'summary.json').write_text(json.dumps(summary))
                with self.assertRaisesRegex(ValueError,actor+': incorrect'):
                    verify_run(destination)
                shutil.copyfile(original,destination/original.name)


if __name__=='__main__':
    unittest.main()
