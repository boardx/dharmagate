# Supplementary original-book images

Two institutional image editions supplement the reader. They are different witnesses, not the Taisho print edition, and do not remove the 554 SAT identifiers without CBETA number candidates. No SAT database text, directory dataset or images are republished.

- **勝鬘經義疏**, NIJL Ukai collection, 1649 Tahara Nizaemon edition, source 200019041: 80 institutional canvases, catalogue extent 77 leaves/one volume. The individual record marks Public Domain Mark and has no exception URL. The displayed full-region IIIF representation is 2880×1920, preserving text and original kana/reading marks and red annotations.
- **顯戒論**, Kyoto University Main Library, 1617 Sonzon edition, RB00009556: 173 institutional canvases in groups 01–03. The library catalogue says three volumes/three books, while the cover says six volumes; the site preserves this distinction and does not silently reinterpret it. The source's free-reuse rule requires attribution, backlink and a processing note. The displayed full-region source JPEGs are 2000×1333.

Source records and reuse rules:

- https://kokusho.nijl.ac.jp/biblio/200019041/
- https://kokusho.nijl.ac.jp/api/biblioDetail/200019041
- https://kokusho.nijl.ac.jp/page/usage-nijl.html
- https://rmda.kulib.kyoto-u.ac.jp/item/rb00009556
- https://rmda.kulib.kyoto-u.ac.jp/reuse

All 253 obtained representations total 126,821,010 bytes. Local hashes, dimensions, JPEG start/end markers, and the complete institutional sequence were verified. Every file was uploaded to a content-addressed key in the existing CANON_STORAGE bucket and fully read back with matching SHA256. Images are excluded from GitHub and the Worker bundle; the catalogue contains only provenance and fixed asset references.

The reader displays the original Han-character pages, including original reading marks, without OCR or AI translation. Page numbers are institutional image positions, not inferred Taisho page/line references. A complete digital sequence does not prove the physical book has no missing leaves; no full human textual collation is claimed.

Browser checks used isolated desktop Chrome and a 390px viewport, including actual HTTP/CSP and actual JPEG decoding. These are not physical iPhone tests. Preferences remain in this browser, without registration or automatic navigation to an old page.

## Offline OCR and proofreading

`tools/canon/scan_ocr.py` reads a local image and the catalogue. It writes OCR and editorial revisions to an operator-selected local SQLite file. It uses the institutional sequence position as the page number and retains the volume, frame ID, edition, source image URL, attribution, licence and original SHA-256. The reader keeps serving the scan.

Supply the current permission decision for the exact frame as a JSON file with `edition`, `frame`, `sourceUrl`, `licenseUrl`, `sha256`, `revision` and the boolean `allowOfflineOcr`. The first five values must match the current catalogue. Set the permission and its revision from the actual rights decision. The scan, inspection and proofreading commands read this file each time. Keep it and the editorial database in local private storage.

```sh
python tools/canon/scan_ocr.py --db work.sqlite scan \
  --edition "$edition" --frame "$frame" --image "$local_image" --grant "$current_grant" \
  --language "$installed_model" --term "$expected_term"
python tools/canon/scan_ocr.py --db work.sqlite queue
python tools/canon/scan_ocr.py --db work.sqlite show --run "$run" --grant "$current_grant"
python tools/canon/scan_ocr.py --db work.sqlite review --run "$run" --grant "$current_grant" \
  --from-revision 0 --text corrected-page.txt --reviewer "$reviewer"
python tools/canon/scan_ocr.py --db work.sqlite stats
```

Choose the correct installed Tesseract model and segmentation mode for the page. Use `tesseract --list-langs` to see available models. Empty pages, low-confidence words and pages selected with `--term` enter the proofreading queue. Word boxes refer to the unchanged source pixels. The original recognized text remains available alongside each full-page correction, its hash and the difference from the previous revision. Use the latest revision number for a subsequent correction.

Per-language statistics measure input bytes, engine wall time and character edits against the latest reviewed text, including whitespace. Error rates use reviewed reference characters only. The optional `--usd-per-hour` rate produces a compute estimate for priced runs. Runs without a price contribute to measured usage. An empty reference or an unreviewed language has no character error rate.

For an independent terminology check, inspect the unchanged image and select a rectangular region in its original pixel coordinates. Read the expected text from the image, including an expected term that OCR missed completely. Record the reading with the current permission file and reviewer identity.

```sh
python tools/canon/scan_ocr.py --db work.sqlite queue --terms
python tools/canon/scan_ocr.py --db work.sqlite sample --grant "$current_grant" --run "$run" \
  --image "$local_image" --box "$x" "$y" "$width" "$height" --reference "$term" \
  --reviewer "$reviewer" --from-revision 0
```

The tool verifies the source bytes, checks the rectangle against the original dimensions, and selects OCR words whose centres lie inside the rectangle. Comparison ignores token-separation whitespace while preserving characters, punctuation and case. Use the same rectangle and its latest revision to correct a sampling entry. The independent term queue counts outstanding expected terms after full-page proofreading. If the reviewer checks the full source page and finds no requested term, use `--absent-on-page` in place of `--box`. Whole-page absence checks and their OCR false positives have separate denominators from sampled regions. Statistics use the latest observation per region, reporting the number of discrepant terms and the sample denominator for each language. These targeted samples do not estimate corpus-wide accuracy. A zero denominator yields no rate.

The development replay in `tools/canon/check_scan_samples.py` uses a scanned English printed excerpt distributed with scikit-image v0.24.0 and an independently generated vertical Traditional Chinese sheet. Supply the pinned `skimage/data/page.png`, that release's `LICENSE.txt`, a directory with `chi_tra_vert.traineddata`, a CJK font and an empty output directory. The script records the source hashes, queue reasons, exact sample boxes, OCR readings and estimated compute cost at the stated illustrative rate. The reference texts are development inputs. Human editorial review of the institutional Han-character pages requires the matching original bytes, current derivative permission and a qualified reader. [Upstream scanned excerpt](https://github.com/scikit-image/scikit-image/blob/v0.24.0/skimage/data/page.png) · [Upstream licence](https://github.com/scikit-image/scikit-image/blob/v0.24.0/LICENSE.txt)

For side-by-side local proofreading, open the run with its current grant and pinned PNG or JPEG.

```sh
python tools/canon/scan_ocr.py --db work.sqlite desk --grant "$current_grant" \
  --run "$run" --image "$original_image" --reviewer "$operator"
```

Open the printed loopback address on the same computer. Compare the scan with the current page revision, select an OCR word box or enter a region in original pixels, then record an independent term reading. Use the absence checkbox after checking the full source page. The desk saves into the same SQLite revision history as the CLI. Stop it with Ctrl-C when finished.
