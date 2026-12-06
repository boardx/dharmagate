"""Run the repository's fixed development/test job offline on Linux."""
import ctypes
import errno
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[3]
LOCAL = Path(__file__).resolve().parent

def deny_sockets():
    """Install an inherited kernel filter before exec, including Unix sockets."""
    sec = ctypes.CDLL("libseccomp.so.2")
    sec.seccomp_init.argtypes = [ctypes.c_uint32]
    sec.seccomp_init.restype = ctypes.c_void_p
    sec.seccomp_syscall_resolve_name.argtypes = [ctypes.c_char_p]
    sec.seccomp_rule_add.argtypes = [ctypes.c_void_p, ctypes.c_uint32, ctypes.c_int, ctypes.c_uint]
    sec.seccomp_load.argtypes = [ctypes.c_void_p]
    sec.seccomp_release.argtypes = [ctypes.c_void_p]
    ctx = sec.seccomp_init(0x7fff0000)  # SCMP_ACT_ALLOW
    if not ctx:
        raise RuntimeError("seccomp initialization failed")
    try:
        for name in (b"socket", b"socketpair", b"socketcall", b"connect", b"io_uring_setup"):
            call = sec.seccomp_syscall_resolve_name(name)
            if call >= 0 and sec.seccomp_rule_add(ctx, 0x50000 | errno.EPERM, call, 0):
                raise RuntimeError("cannot install network restriction")
        if sec.seccomp_load(ctx):
            raise RuntimeError("cannot lock job network")
    finally:
        sec.seccomp_release(ctx)

def main(environment):
    if environment not in ("development", "test"):
        raise SystemExit("choose development or test")
    node = shutil.which("node")
    if not node:
        raise SystemExit("Node 22.23 or later required")
    allowed = [LOCAL / filename for filename in ("profile.mjs", "profiles.json", "task.mjs")]
    allowed += [ROOT / path for path in (
        "apps/web/src/operations-workbench/store.mjs", "apps/web/src/operations-workbench/model.mjs",
        "apps/web/ops/release-gate.mjs", "apps/web/ops/inspect-release-package.mjs",
    )]
    with tempfile.TemporaryDirectory(prefix="dg-isolated-task-") as directory:
        # Canary is a synthetic stand-in outside the job's permitted filesystem.
        canary = Path(directory) / "foreign-data"
        canary.write_text("unchanged")
        command = [node, "--permission", *["--allow-fs-read=" + str(p) for p in allowed],
                   str(LOCAL / "task.mjs"), environment, str(canary)]
        completed = subprocess.run(command, cwd=directory, env={"LANG": "C"}, stdin=subprocess.DEVNULL,
                                   close_fds=True, preexec_fn=deny_sockets, check=False)
        if canary.read_text() != "unchanged":
            raise RuntimeError("foreign data changed")
        return completed.returncode

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: run.py development|test")
    sys.exit(main(sys.argv[1]))
