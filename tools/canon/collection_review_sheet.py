"""Prepare an offline human review sheet; the JSON audit log remains authoritative."""
import json
from collections import defaultdict
from hashlib import sha256
from pathlib import Path


def make_sheet(summary, reviews, per_group, seed):
    if per_group < 1 or not seed.strip():
        raise ValueError("Provide a positive sample size and a nonempty seed")
    groups = defaultdict(list)
    for pair in summary["pairs"]:
        groups[pair["workHint"]].append(pair)

    def rank(pair):
        value = json.dumps([seed, *pair["records"]], ensure_ascii=False)
        return sha256(value.encode()).digest()

    sample = [pair for group in sorted(groups) for pair in sorted(groups[group], key=rank)[:per_group]]
    keys = {key for pair in sample for key in pair["records"]}
    rows = {r["collection"] + "/" + r["id"]: r for r in summary["records"]}
    data = {"seed": seed, "population": {k: len(g) for k, g in groups.items()}, "pairs": sample,
            "records": {key: rows[key] for key in sorted(keys)}, "history": reviews}
    # JSON is inside a non-executable script. Escape all '<' so reviewer-supplied
    # reasons cannot terminate the element, even when an earlier review is imported.
    payload = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
    template = Path(__file__).with_name("collection-review-sheet.html").read_text(encoding="utf-8")
    return template.replace("<!-- REVIEW DATA -->", payload)
