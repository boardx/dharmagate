"""Review the institution and work references in the owned original-image catalogue.

Run with no arguments to read the repository catalogue. To detect a changed or
withdrawn source, save the JSON output and supply it on the next run with
--previous. Named claims retain each source's position and scope. For an editorial
decision, pass --decisions with a JSON array of recordId, relation, evidenceSha256,
reviewer, reason and outcome (reviewed_as_sourced or needs_followup). Inputs and
results stay local. A decision records review of a source, not historical certainty.
"""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import urlsplit

CATALOGUE = Path(__file__).resolve().parents[2] / "apps/web/data/originals-catalogue.json"


def attach_evidence(edge, evidence, previous):
    key = edge["recordId"], edge["relation"]
    prior = previous.pop(key, {})
    fingerprint = hashlib.sha256(json.dumps(evidence, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    edge.update(evidence=evidence, evidenceSha256=fingerprint, review="awaiting_editor")
    if not prior:
        return edge
    if prior["evidenceSha256"] != fingerprint or prior["review"] in {"evidence_changed", "evidence_removed"}:
        edge["review"] = "evidence_changed"
        prior_decision = prior.get("editorialDecision") or prior.get("staleEditorialDecision")
        if prior_decision:
            edge["staleEditorialDecision"] = prior_decision
    elif prior.get("editorialDecision"):
        edge.update(editorialDecision=prior["editorialDecision"], review=prior["review"])
    return edge


def review(books, previous=None, claims=(), decisions=()):
    previous_edges = {(edge["recordId"], edge["relation"]): edge
                      for edge in (previous or {}).get("edges", [])}
    edges = []
    ids, works = set(), set()
    images = 0
    for book in books:
        record_id = book["id"]
        if record_id in ids:
            raise ValueError(f"Duplicate catalogue ID: {record_id}")
        ids.add(record_id)
        works.add(book["workReference"])
        images += len(book["frames"])
        evidence = {key: book[key] for key in (
            "sourceUrl", "manifestUrl", "id", "title", "institution", "versionLabel", "workReference", "versionNote")}
        if any(not isinstance(v, str) or not v.strip() for v in evidence.values()):
            raise ValueError(f"Incomplete source metadata: {record_id}")
        for relation, target, status in (
            ("catalogued_by", book["institution"], "attributed_in_catalogue"),
            ("work_reference", book["workReference"], "candidate_same_work_unmatched_edition"),
        ):
            edges.append(attach_evidence({"recordId": record_id, "relation": relation, "target": target,
                                          "status": status}, evidence, previous_edges))

    record_works = {book["id"]: book["workReference"] for book in books}
    claim_ids = set()
    for claim in claims:
        claim_id = claim["id"]
        if not claim_id or claim_id in claim_ids or claim_id in {"work_reference", "catalogued_by"}:
            raise ValueError(f"Duplicate or empty claim ID: {claim_id}")
        claim_ids.add(claim_id)
        book_id = claim["recordId"]
        if book_id not in record_works or not claim["sources"]:
            continue
        if record_works[book_id] != claim["workReference"]:
            raise ValueError(f"Work reference changed for {claim_id}")
        for key in ("relation", "target", "targetType", "dispute", "scope"):
            if not isinstance(claim.get(key), str) or not claim[key].strip():
                raise ValueError(f"Incomplete relation {claim_id}: {key}")
        for source in claim["sources"]:
            if not all(isinstance(source.get(key), str) and source[key].strip()
                       for key in ("institution", "title", "position", "url")):
                raise ValueError(f"Incomplete evidence for {claim_id}")
            locator = urlsplit(source["url"])
            if locator.scheme != "https" or not locator.hostname:
                raise ValueError(f"Missing source URL for {claim_id}")
        edge = {"recordId": book_id, "relation": claim_id, "predicate": claim["relation"],
                "target": claim["target"], "targetType": claim["targetType"], "status": claim["dispute"]}
        edges.append(attach_evidence(edge, claim, previous_edges))

    for old in previous_edges.values():
        removed = {**old, "status": "withdrawn_from_current_catalogue", "review": "evidence_removed"}
        if "editorialDecision" in removed:
            removed["staleEditorialDecision"] = removed.pop("editorialDecision")
        edges.append(removed)
    indexed = {(e["recordId"], e["relation"]): e for e in edges}
    reviewed = set()
    for decision in decisions:
        key = decision["recordId"], decision["relation"]
        if key in reviewed or key not in indexed:
            raise ValueError(f"Ambiguous or unknown review target: {key}")
        reviewed.add(key)
        edge = indexed[key]
        if (not decision.get("reviewer", "").strip() or not decision.get("reason", "").strip() or
                decision.get("outcome") not in {"reviewed_as_sourced", "needs_followup"}):
            raise ValueError(f"Incomplete editorial decision: {key}")
        if (edge["review"] != "evidence_removed" and edge["evidenceSha256"] == decision["evidenceSha256"]
                and decision != edge.get("staleEditorialDecision")):
            edge.pop("staleEditorialDecision", None)
            edge["review"] = decision["outcome"]
            edge["editorialDecision"] = decision
        else:
            edge["staleEditorialDecision"] = decision
    return {"notice": "关系图用于查证。请回到所列出处与相应版本阅读原文。",
            "scope": "original-image catalogue metadata", "counts": {
        "workReferences": len(works), "institutionalEditions": len(ids), "imageRecords": images,
    }, "edges": edges}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalogue", type=Path, default=CATALOGUE)
    parser.add_argument("--previous", type=Path)
    parser.add_argument("--claims", type=Path, default=CATALOGUE.with_name("originals-relation-evidence.json"))
    parser.add_argument("--decisions", type=Path, help="current editorial decisions pinned to edge evidence fingerprints")
    args = parser.parse_args()
    previous = json.loads(args.previous.read_text()) if args.previous else None
    print(json.dumps(review(json.loads(args.catalogue.read_text()), previous,
                            json.loads(args.claims.read_text()),
                            json.loads(args.decisions.read_text()) if args.decisions else []),
                     ensure_ascii=False, indent=2))
