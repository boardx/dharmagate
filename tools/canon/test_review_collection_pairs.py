import copy
import unittest
from review_collection_pairs import DATA, load, summarize


class CollectionPairsTest(unittest.TestCase):
    def test_review_does_not_merge_cross_collection_identifiers(self):
        books = load(DATA / "originals-catalogue.json")
        refs = load(DATA / "cross-collection-references.json")
        report = summarize(books, refs, [])
        self.assertEqual(report["coverage"], dict(workReferences=2, workReferencesWithRegisteredImages=2,
            editionRecords=5, editionRecordsWithRegisteredImages=2, bibliographyOnlyRecords=3,
            registeredImageFrames=253, fullTextInThisInventory=0))
        self.assertEqual({r["sourceRecordId"] for r in report["records"] if r["collection"]=="originals"},
                         {"200019041", "rb00009556"})
        pair = next(p for p in report["pairs"] if p["records"] == ["NDL/000001240693", "originals/nijl-200019041"])
        self.assertEqual(pair["workHint"], "shared_work_reference")
        self.assertEqual(pair["editionRelation"], "unresolved")
        reviews = [dict(records=pair["records"], level=level, proposed=initial, observed=final,
                        evidenceSha256=pair["evidenceSha256"], reviewer="development-test", reason="test input")
                   for level, initial, final in [("edition","same","different"),("work","different","same")]]
        audited = summarize(books, refs, reviews)
        self.assertEqual(audited["auditCounts"], {"edition":{"false_merge":1},"work":{"missed_match":1}})
        self.assertEqual(audited["records"], report["records"])
        changed = copy.deepcopy(refs)
        changed[-1]["editionLabel"] += " (test)"
        self.assertEqual(summarize(books, changed, reviews)["auditCounts"],
                         {"edition":{"source_changed":1},"work":{"source_changed":1}})
        reviews[0]["observed"] = "unknown"
        self.assertEqual(summarize(books, refs, reviews)["auditCounts"]["edition"], {"unresolved":1})
        with self.assertRaises(ValueError):
            summarize(books, refs, reviews + reviews[:1])

    def test_changed_frames_rights_and_revision_history(self):
        books = load(DATA / "originals-catalogue.json")
        refs = load(DATA / "cross-collection-references.json")
        def selected(report):
            return next(p for p in report["pairs"] if p["records"] == ["NDL/000001240693", "originals/nijl-200019041"])
        original = selected(summarize(books, refs, []))
        first = dict(records=original["records"], evidenceSha256=original["evidenceSha256"],
                     level="edition", proposed="same", observed="different", reviewer="synthetic-test", reason="exercise")
        one = summarize(books, refs, [first])
        prior = selected(one)["audits"][0]["reviewSha256"]
        correction = {**first, "observed": "unknown", "supersedes": prior, "reason": "withdraw test judgment"}
        revised = summarize(books, refs, [first, correction])
        self.assertEqual(revised["auditCounts"]["edition"], {"unresolved": 1})
        self.assertEqual(len(selected(revised)["audits"]), 2)
        self.assertEqual(selected(revised)["editionRelation"], "unresolved")
        with self.assertRaises(ValueError):
            summarize(books, refs, [first, correction, correction])
        for edit in ("swap", "rights"):
            altered = copy.deepcopy(books)
            book = next(b for b in altered if b["id"] == "nijl-200019041")
            if edit == "swap":
                book["frames"][0], book["frames"][1] = book["frames"][1], book["frames"][0]
            else:
                book["licenseLabel"] += " (test changed)"
            result = summarize(altered, refs, [first, correction])
            self.assertEqual(result["auditCounts"]["edition"], {"source_changed": 1})
            self.assertEqual(result["coverage"]["registeredImageFrames"], 253)

    def test_changed_edition_note_invalidates_only_affected_audits(self):
        books = load(DATA / "originals-catalogue.json")
        refs = load(DATA / "cross-collection-references.json")
        before = summarize(books, refs, [])
        changed_id = "originals/" + books[0]["id"]
        included = next(p for p in before["pairs"] if changed_id in p["records"])
        separate = next(p for p in before["pairs"] if changed_id not in p["records"])
        reviews = [dict(records=p["records"], level=level, proposed=proposed, observed=observed,
                        evidenceSha256=p["evidenceSha256"], reviewer="development-test", reason="synthetic fixture")
                   for p in [included, separate]
                   for level, proposed, observed in [("edition","same","different"),("work","different","same")]]
        edited = copy.deepcopy(books)
        edited[0]["versionNote"] += " (synthetic evidence correction)"
        after = summarize(edited, refs, reviews)
        self.assertEqual(after["auditCounts"]["edition"], {"source_changed":1, "false_merge":1})
        self.assertEqual(after["auditCounts"]["work"], {"source_changed":1, "missed_match":1})
        self.assertEqual(after["registeredCoverage"], before["registeredCoverage"])
        self.assertTrue(all(p["editionRelation"] == "unresolved" for p in after["pairs"]))

    def test_removed_record_preserves_history_and_remaining_review_counts(self):
        books = load(DATA / "originals-catalogue.json")
        refs = load(DATA / "cross-collection-references.json")
        report = summarize(books, refs, [])
        removed = "NDL/000001240693"
        affected = next(p for p in report["pairs"] if removed in p["records"])
        unaffected = next(p for p in report["pairs"] if removed not in p["records"])

        def sample(pair):
            return dict(records=pair["records"], evidenceSha256=pair["evidenceSha256"],
                        level="edition", proposed="same", observed="different",
                        reviewer="development-test", reason="synthetic sample")

        first, second = sample(affected), sample(unaffected)
        prior = summarize(books, refs, [first])
        reviewed = next(p for p in prior["pairs"] if p["records"] == affected["records"])
        correction = {**first, "supersedes": reviewed["audits"][0]["reviewSha256"],
                      "observed": "unknown", "reason": "synthetic correction"}
        rows = [first, second, correction]
        remaining = [r for r in refs if r["collection"] + "/" + r["id"] != removed]
        result = summarize(books, remaining, rows)
        self.assertEqual(result["coverage"]["editionRecords"], 4)
        self.assertEqual(result["auditCounts"]["edition"], {"false_merge": 1})
        self.assertEqual(len(result["unavailablePairs"]), 1)
        orphan = result["unavailablePairs"][0]
        self.assertEqual(orphan["missingRecords"], [removed])
        self.assertEqual(orphan["records"], affected["records"])
        self.assertEqual([e["outcome"] for e in orphan["audits"]], ["pair_unavailable"] * 2)
        self.assertEqual(orphan["currentAudits"]["edition"], orphan["audits"][-1]["reviewSha256"])
        with self.assertRaises(ValueError):
            summarize(books, remaining, rows + [correction])
        self.assertEqual(summarize(books, refs, rows)["auditCounts"]["edition"],
                         {"false_merge": 1, "unresolved": 1})

    def test_verified_text_coverage_and_source_changes(self):
        books = load(DATA / "originals-catalogue.json")
        refs = load(DATA / "cross-collection-references.json")
        refs[0]["originalText"] = {"status": "verified"}  # a bibliography entry cannot claim raw bytes
        text = dict(collection="test-collection", id="source-record", sourceRecordId="published-id",
                    source="urn:fixture:edition", title="development", editionLabel="fixed-v1", frameRecords=0,
                    candidateWorkReference=None, originalText={"status": "verified", "sha256": "a"*64})
        report = summarize(books, refs, [], [text])
        coverage = report["registeredCoverage"]["all"]
        self.assertEqual(coverage["fullTextEditionRecords"]["ratio"], 1/6)
        self.assertEqual(coverage["fullTextEditionsWithoutWorkReference"], 1)
        self.assertEqual(coverage["workReferencesWithFullText"]["numerator"], 0)
        pair = next(p for p in report["pairs"] if "test-collection/source-record" in p["records"])
        self.assertEqual(pair["workHint"], "unresolved_work_reference")
        review = dict(records=pair["records"], level="edition", proposed="unknown", observed="unknown",
                      evidenceSha256=pair["evidenceSha256"], reviewer="development-test", reason="fixture")
        for state in ("missing", "mismatch"):
            unavailable = {**text, "originalText": {**text["originalText"], "status": state}}
            changed = summarize(books, refs, [review], [unavailable])
            self.assertEqual(changed["coverage"]["fullTextInThisInventory"], 0)
            self.assertEqual(changed["auditCounts"]["edition"], {"source_changed": 1})

    def test_registered_media_denominators_and_unresolved_work_ids(self):
        books = load(DATA / "originals-catalogue.json")
        refs = load(DATA / "cross-collection-references.json")
        report = summarize(books, refs, [])
        coverage = report["registeredCoverage"]
        self.assertEqual(coverage["all"]["imageBearingEditionRecords"]["ratio"], 2/5)
        self.assertEqual(coverage["byInstitution"]["SAT"]["fullTextEditionRecords"]["denominator"], 2)
        self.assertEqual(coverage["byInstitution"]["NDL"]["registeredImageFrames"], 0)
        self.assertEqual(coverage["byInstitution"]["京都大学附属图书馆"]["registeredImageFrames"], 173)
        self.assertEqual(next(r for r in report["records"] if r["collection"]=="NDL")["persistentId"], "info:ndljp/pid/12221356")
        empty_refs = [{**r, "candidateWorkReference": None} for r in refs]
        unknown = summarize(books, empty_refs, [])
        self.assertTrue(all(p["workHint"]=="unresolved_work_reference" for p in unknown["pairs"] if p["records"][0].startswith("NDL/")))
        self.assertEqual(unknown["registeredCoverage"]["all"]["editionRecordsWithoutWorkReference"], 3)
        self.assertIsNone(unknown["registeredCoverage"]["byInstitution"]["SAT"]["workReferencesWithImages"]["ratio"])


if __name__ == "__main__":
    unittest.main()
