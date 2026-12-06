# Complex TEI model: preparation only

This build-time module preserves parsed XML structure. It is not connected to the website reader and does not change catalogue eligibility. `productionReady`, `humanProofread` and `flattenedBody` must remain false; the verifier rejects altered flags and schema.

`tools/canon/structured_reader.py` exposes `convert(raw_bytes, expected_sha256)` and `verify(raw_bytes, model)`. Inputs must be provided explicitly by a caller. There is no network access, automatic corpus discovery, database access or default private path. Tests use entirely synthetic XML.

Run `python3 -m unittest discover -s tools/canon -p test_structured_reader.py` from the repository root, or run the portable content test command.

Local evidence on 2026-11-08 (Asia/Shanghai): 99 existing licensed CBETA XML units passed independent parsed-node/text/tail/attribute/path verification; all 99 persisted models passed re-verification. The checks covered 751,293 nodes, 676,876 text/tail slots and 233,541 source line/volume events. Original input hashes were unchanged. This is structural preservation, not word alignment, source-byte offsets, human proofreading or publication approval.

Only pure code and synthetic fixtures are published. The real XML, derived model files, private audit scripts and SAT directory response data are excluded. Original raw XML remains the authority for comments, processing instructions, entity spelling and lexical formatting.

Before activating a new reader: validate an actual model renderer, paginate without losing provenance, visually check glyphs/variants/figures and language layers, and publish a separately versioned catalogue/model set with readback and rollback. No new production-readable units are claimed by this change.

## Source-linked normalized text

For an intake revision already pinned and verified, request
`Intake.structured_preview(unit, revision, allow_derivative=current_grant, normalized_text=True)`.
The caller supplies the existing current derivative authorization. The returned
`normalizedText` is a private per-slot view alongside the original structured
model. The source hash identifies the retained file, and each slot has its own
XML path, hash, containing block, inherited language and source line/volume
context. Poem lines, table cells, footnotes and editorial variants retain their
own boundaries. Child tails return to the enclosing language and block.

The rulebook records XML encoding and the Unicode database version. Only Latin
letter/combining-mark sequences within a slot are canonically composed. Each
change records its before/after characters and code-point ranges in the parsed
slot and in its derivative. Marked terms, Han character variants, glyph
references and editorial alternatives retain their original forms. XML line
endings and reference spellings can be recovered from the pinned original bytes.

Use `normalized_text.verify_view(raw, model, model['normalizedText'])` to check a
saved view under the recorded rulebook and Unicode version.
Run `python3 -m unittest discover -s tools/canon -p test_normalized_text.py -v`
for the authorized synthetic mixed-language intake regression.
