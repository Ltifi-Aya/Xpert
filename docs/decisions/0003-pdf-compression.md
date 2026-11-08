# ADR 0003 — PDF compression: qpdf locally, strong compression online later

- **Date:** November 8, 2026
- **Status:** **superseded by [ADR 0004](0004-pdf-compression-modes.md)** on November 8, 2026
- **Author:** Aya Ltifi

> **Why this ADR was superseded.** It was accepted and then invalidated the same
> day by measurement. qpdf was tested on a real 2.95 MB course document and
> removed about 1% of its size, while an online service removed 63% of it. The
> reopening clause at the end of this ADR therefore applied immediately. The
> measurements are in [Measured results](#measured-results) below, and the
> decision that replaces this one is in [ADR 0004](0004-pdf-compression-modes.md).
>
> This document is kept as-is, because an ADR records what was decided and why,
> including when it turns out to be wrong. Deleting it would hide the most
> useful part of the story: the measurement that changed the decision.

## Context

Compressing a PDF is one of the needs recorded in [the needs log](../needs.md): documents sent to clients or uploaded to their portals are often too large, and the first user has no way to shrink one.

[ADR 0001](0001-document-processing.md) set the rule for the whole Documents feature: process locally by default, and use an online service only behind an explicit consent screen. Compression is where that rule costs the most, because the tool with the best results is also the one with the most demanding licence.

Xpert is distributed under the MIT licence, and the compression tool has to be shipped inside the Windows installer. The licence of that tool is therefore not a detail: it propagates to what Xpert may do.

## Options considered

| Option | Licence | Compression | Cons |
|---|---|---|---|
| **qpdf** | Apache-2.0 | Lossless only: recompressed streams, object streams, unused objects removed | Modest gains, close to zero on scanned documents and image-heavy files |
| **Ghostscript** | AGPL-3.0 (or a commercial licence from Artifex) | Much better: downsamples and recompresses images | Shipping it in the installer means complying with the AGPL for Ghostscript itself (licence notice, source availability) |
| **pdf-lib alone** (already a dependency) | MIT | Very limited: re-saving with object streams | Not a real compression feature; no control over image streams |
| **Online API only** (iLoveAPI) | — | Excellent, including on scans | The document leaves the computer, which ADR 0001 avoids by default; needs the backend |

## Decision

**qpdf locally, by default.** Later, when the backend exists, **a strong-compression option through iLoveAPI**, behind the consent screen defined in [ADR 0001](0001-document-processing.md).

Why qpdf:

- **Apache-2.0 is compatible with our MIT licence.** Shipping it imposes no obligation on Xpert's own code.
- Free, and no account or network call.
- Nothing leaves the computer, which is the promise the Documents feature is built on.

Why not Ghostscript, for now:

- Its compression is clearly better, because it can downsample images — exactly what helps on scanned documents.
- But it is AGPL-3.0. Distributing it inside the installer means complying with the AGPL for Ghostscript itself: shipping its licence and making its source available. That is a real obligation to take on, not a formality.
- The option is **set aside, not rejected forever**. It will be reconsidered if qpdf's gains turn out to be too small in practice.

## Accepted limitation

qpdf compression is **lossless**. It rewrites the file's structure without touching the content of the pages, so:

- On text documents and files exported from Word, the gain is real but moderate.
- On **scanned documents and image-heavy PDFs**, the gain is close to nothing, because the images themselves are untouched.

This limitation is accepted knowingly. It is not hidden from the user: see the consequences below.

## Consequences

- **The installer must ship the qpdf binary and its licence file.** This is a per-platform native binary, so the Windows and macOS builds each carry their own, and the main process runs it as a child process. The renderer never touches it.
- **The interface must show the size before and after**, in plain numbers. A compression feature that does not say what it achieved is a feature the user cannot trust.
- **When the gain is small, Xpert must explain why** — "this document is made of scanned images, which this kind of compression cannot shrink" — and offer the online option once it exists. This is the README rule applied: when Xpert cannot do something well, it names an alternative and explains the risk.
- The online option inherits everything from ADR 0001: explicit consent screen, calls routed through the backend, API key never shipped in the desktop app.
- A size threshold has to be defined, below which compressing is not even worth proposing.
- If the measured gains on the first user's real documents are too small, this ADR is reopened and Ghostscript reconsidered, with its AGPL obligations spelled out.

## Measured results

qpdf 12.4.2 (Windows, `msvc64` build, checksum verified against the published
`qpdf-12.4.2.sha256` and against GitHub's own asset digest) was run with:

```
qpdf --object-streams=generate --compress-streams=y --recompress-flate --compression-level=9
```

| Test file | Before | After | Change |
|---|---|---|---|
| Real course document (colour, image-heavy) | 2.95 MB | ~2.92 MB | **about −1%** |
| The same file through an online service (iLovePDF) | 2.95 MB | 1.09 MB | **−63%** |
| Synthetic 40-page text PDF, saved without object streams | 90 470 B | 44 858 B | −50% |
| Small 2-page PDF, already compact | 1 163 B | 1 238 B | **+6% (larger)** |

Three findings, in order of importance:

1. **On the document that actually matters, qpdf gains about 1%.** The need is to
   make a document small enough to send; 1% does not meet it. The −50% on the
   synthetic file came from a file built to be compressible, and says nothing
   about real documents.
2. **An online service reaches −63% on the same file**, because it recompresses
   and downsamples the images. The gap is not a tuning difference: it is the
   difference between rewriting a file's structure and rewriting its content.
3. **Compression can make a file bigger.** On an already compact file, the object
   stream overhead exceeded the gain. Any implementation must compare the result
   with the original and keep the original when it is smaller.

## Outcome

Superseded. The reopening clause applied, and the replacement decision is in
[ADR 0004](0004-pdf-compression-modes.md): three compression modes, none of them
based on qpdf, and none based on Ghostscript either.
