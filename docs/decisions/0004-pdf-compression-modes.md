# ADR 0004 — PDF compression: three modes, chosen by the user

- **Date:** November 8, 2026
- **Status:** accepted
- **Author:** Aya Ltifi
- **Supersedes:** [ADR 0003](0003-pdf-compression.md)

## Context

[ADR 0003](0003-pdf-compression.md) chose qpdf, and measurement invalidated it the same day. On a real 2.95 MB course document, qpdf removed about **1%**. An online service removed **63%** of the same file, bringing it to 1.09 MB.

The reason is structural, not a matter of settings. qpdf is a *lossless* tool: it rewrites how a PDF is organised — object streams, unused objects, stream compression — without touching the content of the pages. But the weight of a modern PDF is almost entirely **in its images**. A tool that does not touch images cannot shrink a document made of images.

So the real choice is not "which compression tool". It is **how much quality the user agrees to lose**, and that is not a decision the app can take for them. Hence three modes, with the trade-off stated in each one.

Ghostscript, which does downsample images, remains excluded for the licence reason given in ADR 0003: it is AGPL-3.0, and shipping it in an MIT-licensed installer brings obligations Xpert does not want to take on. The same applies to poppler's `pdftoppm` (GPL-2.0).

## Decision

Three compression modes, each with its own promise, limits and warning.

### Standard compression — lossy on images, local

Recompress and downsample the **images inside** the PDF, and leave everything else untouched.

- **Text stays text**: selectable, searchable, copyable.
- Images are extracted, re-encoded at a lower quality and/or smaller size, and put back.
- Images in a format the tool cannot decode (JPEG 2000, CCITT fax, JBIG2) are **left exactly as they are**. The document is still produced; it is simply less compressed. No crash, no refusal.
- Tools: `sharp` for the images, `pdf-lib` for the PDF structure.

**Expected gain:** strong on documents containing photos or colour screenshots; small to none on documents whose images are in an unsupported format, and none at all on pure text.

**Main limitation:** image quality drops, irreversibly, in the produced copy. The original is never modified.

### Maximum compression — each page becomes an image

Render every page to a bitmap, compress it as JPEG, and rebuild a PDF from those images.

- **Very strong gain**, including on scanned documents, which is exactly where the standard mode and qpdf fail.
- **The text is no longer text.** It becomes part of the picture: not selectable, not searchable, not readable by a screen reader, and no longer usable by a client who needs to copy a paragraph.
- **The user must be warned clearly before the operation**, not after. This is the mode where Xpert destroys something, and the user has to know which thing.
- Intended for **scanned documents**, where the text was never selectable in the first place and nothing is lost.
- Tools: a PDF renderer (`pdf.js`), an image encoder, and `pdf-lib` to assemble the result.

**Counter-intuitive limitation:** on a text-only document this mode can produce a **larger** file than the original, because a page of rendered pixels can weigh more than the characters it represents. The result must always be compared with the original.

### Guidance to iLovePDF — no automatic upload

Xpert sends nothing. It shows a warning screen, and if the user accepts, it opens the iLovePDF compression page in their own browser so they can do it themselves.

- **Best results of the three**, measured at −63%.
- **The document leaves the computer**, which is what [ADR 0001](0001-document-processing.md) avoids by default. Hence the warning screen, before anything opens: *this document will be sent to an online service located in Spain; do not do this if it contains confidential information*.
- Xpert never transfers the file and never holds an API key. The user uploads it themselves, consciously, on a site they can see.
- This mode is **not** the online fallback described in ADR 0001. That one is automatic, goes through the project's backend with an API key, and still belongs to phase 2. The guidance mode needs no backend and exists now.

**Why guidance rather than an automatic upload:** it keeps the confidentiality decision where it belongs — with the person who knows what is in the document — and it requires no server, no key, no account. It is the honest version of "Xpert cannot do this well locally".

## Libraries and licences

| Library | Role | Licence | Note |
|---|---|---|---|
| `pdf-lib` | Read and write the PDF structure | **MIT** | Already a dependency |
| `sharp` | Decode, resize and re-encode images | **Apache-2.0** | Native module. The bundled `libvips` is under the **LGPL**; its exact version and licence text must be read from the shipped files and included in the installer before any distribution |
| `pdf.js` (`pdfjs-dist`) | Render a PDF page to pixels | **Apache-2.0** | By Mozilla |
| Chromium (via Electron) | Can also render and encode JPEG, with no native module | **BSD-3-Clause** | Already shipped with the app |
| ~~Ghostscript~~ | Rejected | AGPL-3.0 | Obligations incompatible with the chosen distribution |
| ~~poppler / `pdftoppm`~~ | Rejected | GPL-2.0 | Same trap as Ghostscript |
| iLovePDF (website) | Guidance mode | — | No code shipped; the user accepts the site's own terms |

All retained licences are compatible with distributing Xpert under the MIT licence. Two of them carry an **obligation to include their licence text** in the installer: Apache-2.0 (`sharp`, `pdf.js`) and the LGPL (`libvips`, inside `sharp`). The LGPL also requires that the library remain replaceable, which dynamic linking satisfies.

## Rendering route — Chromium, not a native module

Decided on November 8, 2026, right after this ADR was accepted.

Turning a PDF page into pixels needs a renderer, which `pdf-lib` is not. Two routes were considered:

- **`pdf.js` plus a native canvas** (`@napi-rs/canvas`) inside the main process.
- **Chromium itself**: one dedicated invisible window renders the page with `pdf.js` on a real canvas, and encodes the image with `canvas.toBlob('image/jpeg', quality)`.

**Chosen: Chromium.** Reasons, in order of weight:

- **No native module at all.** Electron already ships Chromium and its JPEG encoder. The native route would have added a second compiled dependency next to `sharp`, each needing to be unpacked from the application archive, rebuilt for Electron's ABI, and shipped as a separate binary per platform.
- **Lighter installer** and one less thing that can break on a machine that is not the development machine.
- **The security rule is unchanged.** The main process reads the file; the invisible window receives bytes over IPC and never touches the file system. It is a renderer with no file access, exactly like the visible window.

Consequences:

- `sharp` may turn out to be unnecessary, including for the standard mode, since Chromium can also resize and re-encode an image. This is re-evaluated when the standard mode is built. If `sharp` is dropped, its Apache-2.0 and LGPL obligations disappear with it, and the installer carries no third-party native code.
- The cost is one more window to orchestrate and image data crossing IPC, which is paid in code complexity rather than in packaging risk.

## Consequences

- **Every mode shows the size before and after.** A compression feature that does not say what it achieved cannot be trusted.
- **Every mode compares the result with the original, and keeps the original when the result is bigger.** This is not hypothetical: it was measured on qpdf, and the maximum mode can do it on text documents.
- **The maximum mode requires an explicit warning before running**, stating that the text will no longer be selectable.
- **The guidance mode requires the ADR 0001 warning screen** before the browser opens, and sends nothing itself.
- The three modes share one entry point in the main process, one per-mode strategy, and one result shape. The renderer only ever names a mode and receives numbers; it never touches a file.
- `sharp` is a native module: it must be unpacked from the application archive to be loadable, which is a real packaging constraint to solve before the first installer.
- Results for each mode are measured on the same reference document and recorded in [docs/testing.md](../testing.md), against the −63% reference.
- Build order: guidance first (it needs no new dependency), then maximum, then standard.

## Open questions

- The default JPEG quality and resolution for the maximum mode (quality versus size), to be set from measurements rather than guessed.
- The size threshold below which compressing is not worth proposing at all.
- Whether the standard mode should also be offered on documents whose images are all in unsupported formats, where it can only produce a near-identical copy.
