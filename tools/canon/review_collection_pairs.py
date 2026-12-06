"""Compare records without merging them. Run with no arguments for the repository sample.

--reviews accepts a JSON array. Copy a pair's two record keys and evidenceSha256,
then supply level (work or edition), proposed and observed (same, different or
unknown), reviewer, and reason. To correct an observation, append a review
with supersedes equal to that observation's reviewSha256. Input order is history.
Unavailable pairs retain their supplied observations separately from current coverage and counts.
A result measures only the supplied observations; the CLI does not authenticate reviewers.
"""
import argparse
import hashlib
import itertools
import json
import subprocess
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

DATA = Path(__file__).resolve().parents[2] / "apps/web/data"


def load(path):
    return json.loads(path.read_text())


def evidence_digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def has_original(record):
    return record.get("originalText", {}).get("status") == "verified"


def coverage_rows(records):
    def fraction(n, total):
        return {"numerator": n, "denominator": total, "ratio": n / total if total else None}

    def row(group):
        known = {r["candidateWorkReference"] for r in group if r.get("candidateWorkReference")}
        pictured = [r for r in group if r["frameRecords"]]
        texts = [r for r in group if has_original(r)]
        text_works = {r["candidateWorkReference"] for r in texts if r.get("candidateWorkReference")}
        pictured_works = {r["candidateWorkReference"] for r in pictured if r.get("candidateWorkReference")}
        return {"editionMetadata": fraction(len(group), len(group)),
                "imageBearingEditionRecords": fraction(len(pictured), len(group)),
                "workReferencesWithImages": fraction(len(pictured_works), len(known)),
                "editionRecordsWithoutWorkReference": sum(not r.get("candidateWorkReference") for r in group),
                "fullTextEditionRecords": fraction(len(texts), len(group)),
                "workReferencesWithFullText": fraction(len(text_works), len(known)),
                "fullTextEditionsWithoutWorkReference": sum(not r.get("candidateWorkReference") for r in texts),
                "registeredImageFrames": sum(r["frameRecords"] for r in pictured)}

    institutions = sorted({r.get("institution", r["collection"]) for r in records})
    return {"scope": "Registered records in this inventory only; work references are candidates. "
                     "A bibliography link grants no image or full-text coverage. Image frames count registered records, not availability. Full text counts verified local intact originals; it confers no search or display grant.",
            "all": row(records),
            "byInstitution": {name: row([r for r in records if r.get("institution", r["collection"]) == name])
                              for name in institutions}}


def summarize(books, references, reviews, original_texts=()):
    records = []
    for book in books:
        record = dict(collection="originals", id=book["id"], institution=book["institution"],
                      sourceRecordId=urlsplit(book["sourceUrl"]).path.rstrip("/").rsplit("/", 1)[-1],
                      title=book["title"], editionLabel=book["versionLabel"], source=book["sourceUrl"],
                      candidateWorkReference=book.get("workReference"), frameRecords=len(book["frames"]))
        if book.get("versionNote"):
            record["versionNote"] = book["versionNote"]
        # Pin the ordered institutional image identities and the exact reuse statement.
        # A frame replacement at the same index need not change the catalogue's frame count.
        record["imageEvidenceSha256"] = evidence_digest({
            "manifest": book["manifestUrl"], "attribution": book["attribution"],
            "license": [book["licenseLabel"], book["licenseUrl"]], "processing": book["processing"],
            "frames": [[f["id"], f["sourceImageUrl"], f["sha256"]] for f in book["frames"]]})
        records.append(record)
    for ref in references:
        record = {**ref, "frameRecords": 0}
        record.pop("originalText", None)
        records.append(record)
    records.extend(original_texts)
    keyed = {r["collection"] + "/" + r["id"]: r for r in records}
    if len(keyed) != len(records):
        raise ValueError("Repeated collection record identifier")
    pairs = {}
    for a, b in itertools.combinations(sorted(keyed), 2):
        left, right = keyed[a], keyed[b]
        if left.get("institution", left["collection"]) == right.get("institution", right["collection"]):
            continue
        fingerprint = evidence_digest([left, right])
        refs = left.get("candidateWorkReference"), right.get("candidateWorkReference")
        hint = ("unresolved_work_reference" if not all(refs) else
                "shared_work_reference" if refs[0] == refs[1] else "distinct_work_references")
        pairs[a, b] = dict(records=[a, b], evidenceSha256=fingerprint, sourceUrls=[left["source"], right["source"]],
                           workHint=hint,
                           editionRelation="unresolved", audits=[])
    outcomes = {"work": Counter(), "edition": Counter()}
    unavailable = {}
    current = {}
    for review in reviews:
        ids = review["records"]
        if (not isinstance(ids, list) or len(ids) != 2 or
                not all(isinstance(i, str) and i.find("/") > 0 and not i.endswith("/") for i in ids)
                or ids[0] == ids[1]):
            raise ValueError("Review needs two distinct collection record identifiers")
        key = tuple(sorted(ids))
        level = review["level"]
        if level not in outcomes:
            raise ValueError("Unknown review level")
        pair = pairs.get(key)
        if pair is None:
            pair = unavailable.setdefault(key, {
                "records": list(key), "missingRecords": [i for i in key if i not in keyed],
                "audits": []})
        digest = review.get("evidenceSha256")
        if not isinstance(digest, str) or len(digest) != 64 or any(c not in "0123456789abcdef" for c in digest):
            raise ValueError("Review needs its original evidence SHA-256")
        prior = current.get((key, level))
        if review.get("supersedes") != (prior["reviewSha256"] if prior else None):
            raise ValueError("Duplicate review or stale correction; provide current reviewSha256")
        values = review["proposed"], review["observed"]
        if not set(values) <= {"same", "different", "unknown"} or not all(
                review.get(k, "").strip() for k in ("reviewer", "reason")):
            raise ValueError("Review needs explicit judgments, reviewer and reason")
        if key in unavailable:
            outcome = "pair_unavailable"
        elif pair["evidenceSha256"] != review["evidenceSha256"]:
            outcome = "source_changed"
        elif "unknown" in values:
            outcome = "unresolved"
        elif values == ("same", "different"):
            outcome = "false_merge"
        elif values == ("different", "same"):
            outcome = "missed_match"
        else:
            outcome = "agreement"
        entry = {**review, "outcome": outcome, "reviewSha256": evidence_digest(review)}
        current[key, level] = entry
        pair["audits"].append(entry)
    for (key, level), entry in current.items():
        if key in pairs:
            outcomes[level][entry["outcome"]] += 1
            pair = pairs[key]
        else:
            pair = unavailable[key]
        pair.setdefault("currentAudits", {})[level] = entry["reviewSha256"]
    work_refs = {r["candidateWorkReference"] for r in records if r.get("candidateWorkReference")}
    imaged = [r for r in records if r["frameRecords"]]
    full_text = sum(map(has_original, records))
    return {"scope": "registered collection records only; work references are candidates; audits do not merge editions",
            "registeredCoverage": coverage_rows(records),
            "unavailablePairs": list(unavailable.values()),
            "records": records, "pairs": list(pairs.values()), "auditCounts": outcomes,
            "coverage": {"workReferences": len(work_refs),
                         "workReferencesWithRegisteredImages": len({r["candidateWorkReference"] for r in imaged if r.get("candidateWorkReference")}),
                         "editionRecords": len(records), "editionRecordsWithRegisteredImages": len(imaged),
                         "bibliographyOnlyRecords": sum(not r["frameRecords"] and not has_original(r) for r in records),
                         "registeredImageFrames": sum(r["frameRecords"] for r in imaged),
                         "fullTextInThisInventory": full_text}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalogue", type=Path, default=DATA / "originals-catalogue.json")
    parser.add_argument("--references", type=Path, default=DATA / "cross-collection-references.json")
    parser.add_argument("--reviews", type=Path)
    parser.add_argument("--cbeta-originals", type=Path, help="inventory first-batch CBETA editions against a local directory of intact XML files")
    parser.add_argument("--review-sheet", type=Path, help="write a local interactive stratified review sheet")
    parser.add_argument("--per-group", type=int, default=3, help="pairs per work-reference stratum in the sheet")
    parser.add_argument("--sample-seed", default="DG-041", help="reproducible order of record IDs in each stratum")
    args = parser.parse_args()
    texts = []
    if args.cbeta_originals:
        helper = Path(__file__).with_name("first-batch-collection-inventory.mjs")
        texts = json.loads(subprocess.check_output(["node", str(helper), str(args.cbeta_originals)], text=True))
    reviews = load(args.reviews) if args.reviews else []
    report = summarize(load(args.catalogue), load(args.references), reviews, texts)
    if args.review_sheet:
        if args.review_sheet.resolve() in {p.resolve() for p in (args.catalogue, args.references, args.reviews) if p}:
            parser.error("The review sheet must use a separate output file")
        from collection_review_sheet import make_sheet
        args.review_sheet.write_text(make_sheet(report, reviews, args.per_group, args.sample_seed), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
