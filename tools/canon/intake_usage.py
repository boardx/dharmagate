"""SQLite admission budgets and measured work for the local canon queue.

Each new descriptor revision reserves its declared source length once. An
operator replay continues the admitted task. One processing unit is one
finalized fetch attempt; body and hash-input bytes are measured separately.
"""
from contextlib import contextmanager
from uuid import uuid4


SCHEMA = (
    """CREATE TABLE IF NOT EXISTS canon_intake_budget(
        id INTEGER PRIMARY KEY CHECK(id=1), max_admitted_bytes INTEGER, max_processing_units INTEGER)""",
    """CREATE TABLE IF NOT EXISTS canon_intake_admissions(
        unit TEXT, revision INTEGER, bytes INTEGER NOT NULL, PRIMARY KEY(unit,revision))""",
    """CREATE TABLE IF NOT EXISTS canon_intake_meter(
        unit TEXT, revision INTEGER, attempt INTEGER, returned_bytes INTEGER, hashed_bytes INTEGER NOT NULL,
        PRIMARY KEY(unit,revision,attempt))""",
    """CREATE TABLE IF NOT EXISTS canon_intake_elapsed(
        unit TEXT, revision INTEGER, attempt INTEGER, elapsed_us INTEGER NOT NULL CHECK(elapsed_us>=0),
        PRIMARY KEY(unit,revision,attempt))""",
    """CREATE TABLE IF NOT EXISTS canon_intake_claims(
        unit TEXT PRIMARY KEY, revision INTEGER, attempt INTEGER, token TEXT, expires INTEGER)""",
)


@contextmanager
def transaction(db):
    # Also atomic for a connection opened in SQLite autocommit mode.
    db.execute('SAVEPOINT intake_write')
    try:
        yield
    except BaseException:
        db.execute('ROLLBACK TO intake_write')
        db.execute('RELEASE intake_write')
        raise
    else:
        db.execute('RELEASE intake_write')


def install(db):
    with transaction(db):
        for statement in SCHEMA:
            db.execute(statement)
        # Older queues lack a usage ledger. Reserve the current pins, without
        # inventing transfer or processing history from the stored object.
        if db.execute('INSERT OR IGNORE INTO canon_intake_budget VALUES(1,NULL,NULL)').rowcount:
            db.execute("""INSERT INTO canon_intake_admissions SELECT unit, revision,
                       json_extract(descriptor,'$.bytes') FROM canon_intake""")


def configure(db, max_bytes, max_units):
    for limit in (max_bytes, max_units):
        if limit is not None and (type(limit) is not int or not 0 <= limit <= 2**63-1):
            raise ValueError('Budget limits must be non-negative SQLite integers')
    install(db)
    with transaction(db):
        db.execute('UPDATE canon_intake_budget SET max_admitted_bytes=?,max_processing_units=? WHERE id=1',
                   (max_bytes, max_units))


PROCESSING_COUNTS = """(SELECT COUNT(*) FROM canon_intake_meter),
    (SELECT COUNT(*) FROM canon_intake WHERE attempts=0 AND state IN ('pending','backoff'))"""


def budget_status(db):
    max_bytes, max_units, reserved, units, pending = db.execute(f"""
        SELECT max_admitted_bytes,max_processing_units,
               (SELECT COALESCE(SUM(bytes),0) FROM canon_intake_admissions),
               {PROCESSING_COUNTS}
        FROM canon_intake_budget WHERE id=1""").fetchone()
    return dict(maxAdmittedBytes=max_bytes, maxProcessingUnits=max_units,
                admittedBytes=reserved, measuredProcessingUnits=units, pendingFirstAttempts=pending)


def reserve(db, unit, revision, size):
    # Enqueue holds the writer lock. A pending first attempt is admitted work
    # even before its worker has created a meter row. Retries remain runnable.
    max_bytes, max_units = db.execute(
        'SELECT max_admitted_bytes,max_processing_units FROM canon_intake_budget WHERE id=1').fetchone()
    if max_bytes is not None:
        reserved, = db.execute('SELECT COALESCE(SUM(bytes),0) FROM canon_intake_admissions').fetchone()
        if reserved + size > max_bytes:
            raise ValueError('NEW_TASK_ADMITTED_BYTE_BUDGET')
    if max_units is not None:
        measured, pending = db.execute('SELECT ' + PROCESSING_COUNTS).fetchone()
        if measured + pending >= max_units:
            raise ValueError('NEW_TASK_PROCESSING_BUDGET')
    db.execute('INSERT INTO canon_intake_admissions VALUES(?,?,?)', (unit, revision, size))


@contextmanager
def claim_attempt(db, unit, revision, attempt, now, max_concurrent=4):
    """Keep network I/O outside transactions. Reclaim abandoned work after five minutes."""
    token = uuid4().hex
    with transaction(db):
        updated = db.execute("""INSERT INTO canon_intake_claims SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM canon_intake_claims WHERE expires>?)<?
          ON CONFLICT(unit) DO UPDATE SET revision=excluded.revision, attempt=excluded.attempt,
            token=excluded.token, expires=excluded.expires
          WHERE canon_intake_claims.expires<=?""",
          (unit, revision, attempt, token, now + 300, now, max_concurrent, now)).rowcount
    try:
        yield token if updated else None
    finally:
        if updated:
            with transaction(db):
                db.execute('DELETE FROM canon_intake_claims WHERE unit=? AND token=?', (unit, token))


def task_usage(db, unit, revision):
    has_elapsed = db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='canon_intake_elapsed'").fetchone()
    source = 'canon_intake_meter'
    elapsed = 'NULL'
    if has_elapsed:
        source += ' LEFT JOIN canon_intake_elapsed USING(unit,revision,attempt)'
        elapsed = 'elapsed_us'
    def measured(where, args):
        count, known_bytes, missing, hash_bytes, elapsed_us, untimed = db.execute(
            'SELECT COUNT(*), COALESCE(SUM(returned_bytes),0), COUNT(*)-COUNT(returned_bytes), '
            f'COALESCE(SUM(hashed_bytes),0),SUM({elapsed}),COUNT(*)-COUNT({elapsed}) FROM {source} WHERE ' + where, args).fetchone()
        return dict(processingUnits=count, knownReturnedBodyBytes=known_bytes,
                    attemptsWithoutBodyMeasurement=missing, hashedBytes=hash_bytes,
                    knownProcessingMicros=elapsed_us, attemptsWithoutTiming=untimed)
    return dict(revision=measured('unit=? AND revision=?', (unit, revision)),
                allMeteredRevisions=measured('unit=?', (unit,)))
