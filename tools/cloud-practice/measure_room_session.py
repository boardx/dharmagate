"""Measure aggregate local WebSocket and process activity during the two-room browser scenario."""
import argparse
from collections import Counter
import json
from pathlib import Path
import resource
import sys
from time import monotonic, thread_time
import unittest

from aiohttp import web
from test_yard_rooms import YardRoomTest


class MeasuredSession(YardRoomTest):
    def create_app(self):
        self.http_statuses = Counter()
        self.close_codes = Counter()
        self.socket_starts = {}
        self.socket_durations = []
        self.peak_sockets = 0
        self.server_errors = 0
        app = super().create_app()
        app.on_response_prepare.append(self.record_response)
        app.on_cleanup.append(self.record_end)
        self.server_start = monotonic()
        self.cpu_start = thread_time()
        return app

    async def record_response(self, request, response):
        self.http_statuses[response.status] += 1
        if response.status == 101 and isinstance(response, web.WebSocketResponse):
            self.socket_starts[id(request)] = monotonic()
            self.peak_sockets = max(self.peak_sockets, len(self.socket_starts))

    async def handle(self, request):
        response = None
        try:
            response = await super().handle(request)
            return response
        except web.HTTPException:
            raise
        except Exception:
            self.server_errors += 1
            raise
        finally:
            start = self.socket_starts.pop(id(request), None)
            if start is not None:
                self.socket_durations.append(round((monotonic() - start) * 1000))
                code = getattr(response, "close_code", None)
                self.close_codes[str(code) if code is not None else "unknown"] += 1

    async def record_end(self, app):
        self.server_cpu_ms = round((thread_time() - self.cpu_start) * 1000)
        self.server_wall_ms = round((monotonic() - self.server_start) * 1000)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    case = MeasuredSession("test_full_room_and_scoped_invitation_through_disconnect_and_leave")
    result = unittest.TextTestRunner().run(case)
    if not result.wasSuccessful():
        sys.exit(1)
    assert case.http_statuses[101] == len(case.socket_durations)
    assert case.peak_sockets == 3 and not case.socket_starts
    usage = resource.getrusage(resource.RUSAGE_SELF)
    report = {
        "scope": "Two loopback fixture rooms, three Chromium browser contexts, 22 simulated occupied slots. "
                 "One expected full-room rejection and two deliberately interrupted connections. "
                 "Status counts include all fixture HTTP routes. Close codes are those observed by aiohttp.",
        "successfulUpgrades": case.http_statuses[101], "peakOpenSockets": case.peak_sockets,
        "openAfterCleanup": len(case.socket_starts), "httpStatuses": dict(case.http_statuses),
        "unhandledRequestErrors": case.server_errors, "socketCloseCodes": dict(case.close_codes),
        "socketLifetimesMs": case.socket_durations, "serverWallMs": case.server_wall_ms,
        "serverEventLoopThreadCpuMs": case.server_cpu_ms,
        "pythonHarnessPeakRssKiB": usage.ru_maxrss,
        "memoryScope": "Linux peak RSS for this Python process including the browser automation driver client "
                       "and loopback server. Excludes Chromium and Node child process memory.",
    }
    args.output.write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    main()
