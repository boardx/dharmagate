import copy
import json
import unittest

from review_originals_relations import CATALOGUE, review


class RelationsTest(unittest.TestCase):
    def setUp(self):
        self.books = json.loads(CATALOGUE.read_text())
        self.claims = json.loads(CATALOGUE.with_name("originals-relation-evidence.json").read_text())
        self.relation = "shomangyo-traditional-attribution"

    def attribution(self, report):
        return next(edge for edge in report["edges"] if edge["relation"] == self.relation)

    def test_editorial_review_is_bound_to_specific_perspectives(self):
        first = review(self.books, claims=self.claims)
        edge = self.attribution(first)
        self.assertEqual(edge["status"], "contested")
        decision = dict(recordId=edge["recordId"], relation=self.relation, evidenceSha256=edge["evidenceSha256"],
                        reviewer="development-test", reason="test of retaining attributed perspectives",
                        outcome="reviewed_as_sourced")
        second = review(self.books, first, self.claims, [decision])
        self.assertEqual(self.attribution(second)["status"], "contested")
        self.assertEqual(self.attribution(review(self.books, second, self.claims))["editorialDecision"], decision)
        changed = copy.deepcopy(self.claims)
        changed[0]["sources"].pop()
        reduced = review(self.books, second, changed, [decision])
        reduced_edge = self.attribution(reduced)
        self.assertEqual(reduced_edge["review"], "evidence_changed")
        self.assertNotIn("editorialDecision", reduced_edge)
        self.assertEqual(reduced_edge["staleEditorialDecision"], decision)
        removed = review(self.books, reduced, self.claims[1:])
        self.assertEqual(self.attribution(removed)["review"], "evidence_removed")
        recovered = review(self.books, removed, self.claims, [decision])
        self.assertEqual(self.attribution(recovered)["review"], "evidence_changed")
        self.assertEqual(len(recovered["edges"]), 7)

    def test_unrelated_catalogues_do_not_inherit_claims(self):
        report = review(self.books[1:], claims=self.claims)
        self.assertEqual({e["recordId"] for e in report["edges"]}, {self.books[1]["id"]})
        self.assertEqual(len(report["edges"]), 2)
        with self.assertRaises(ValueError):
            review(self.books, claims=[*self.claims, self.claims[0]])
