# Test plan — PDF compression

Acceptance criteria for the three compression modes of
[ADR 0004](decisions/0004-pdf-compression-modes.md). A mode is not finished
until every box in its section is ticked.

The modes are named, not numbered, on purpose: they are described in one order
in the ADR and built in another, and numbering them twice invites mistakes.

- **Guidance** — opens iLovePDF in the browser, sends nothing (built first)
- **Maximum** — every page becomes a JPEG image (built second)
- **Standard** — images recompressed, text stays text (built third)

## Reference measurement

| File | Original size | Online reference (iLovePDF) | Reference gain |
|---|---|---|---|
| `Upssitech GP_01 Fondamentaux ETU 1ppp COLOR (1).pdf` | 2.95 MB | 1.09 MB | **−63%** |

qpdf on the same file: about −1%, which is why ADR 0003 was superseded.

## Common to all three modes

- [ ] The size before and after is displayed.
- [ ] The original file is never modified.
- [ ] Compressing the same file twice does not overwrite the first result.
- [ ] The compressed file opens correctly.
- [ ] "Show me how" gives a clear explanation.

## Guidance mode (iLovePDF)

- [ ] The warning appears **before** the site opens.
- [ ] Clicking "Cancel" opens nothing.

## Maximum compression

- [ ] The warning about text no longer being selectable appears **before** the operation.
- [ ] All pages are present, in the right order, and remain readable.
- [ ] Measured gain on `GP_01`: ______ %

## Standard compression

- [ ] `npm run test:standard-inventory` lists image XObjects and classifies their
      PDF filters without decoding them. Pass a PDF path after `--` to print its
      inventory, for example `npm run test:standard-inventory -- "C:\path\file.pdf"`.
- [ ] `npm run test:standard-image` recompresses one JPEG image with Chromium and
      replaces its stream in the PDF without changing its dimensions.
- [ ] The text is still selectable.
- [ ] The images are still readable.
- [ ] Measured gain on `GP_01`: ______ %

## Difficult cases

- [ ] A small PDF (such as `test1`): the app explains why the gain is small.
- [ ] A password-protected PDF: a clear message, no crash.
- [ ] A fake PDF (another file renamed to `.pdf`): a clear message.
- [ ] A name with accents and spaces: it works.

## Results

Filled in as each mode is measured.

| Mode | File | Before | After | Gain | vs −63% reference |
|---|---|---|---|---|---|
| Guidance | GP_01 | 2.95 MB | — | — | by definition the reference |
| Maximum | GP_01 | 2.95 MB | | | |
| Standard | GP_01 | 2.95 MB | | | |

## Remote assistance (local test, November 25, 2026)

Setup: backend in Docker, two app windows on the same computer.

| Check | Result |
|---|---|
| Session code shown to the person who needs help | OK |
| Helper joins with first name and code | OK |
| Native consent before sharing | OK |
| Red sharing banner visible during the session | OK |
| Pointer appears where the helper clicks | OK |
| "Arrêter" stops the sharing | OK |
| Wrong code, refusal, backend stopped mid-session | Clear French messages, no crash |

Not tested yet: two different networks (needs the deployed backend and a TURN server).
