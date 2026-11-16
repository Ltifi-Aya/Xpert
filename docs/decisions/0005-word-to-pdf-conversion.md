# ADR 0005 — Word to PDF conversion: Microsoft Word first, iLovePDF guidance as fallback

- **Date:** November 16, 2026
- **Status:** accepted
- **Author:** Aya Ltifi

## Context

Xpert should convert a user-selected Word document to PDF locally, without changing the source. It should keep the existing two-button principle: do the task, or explain how. Microsoft Word can export DOCX faithfully, but it is a paid desktop application and automating it has lifecycle and document-security risks. Xpert has to make those limits clear and never imply that an online service is private.

## Options considered

| Option | Advantages | Drawbacks |
|---|---|---|
| **Microsoft Word automation** | High fidelity to Word layout and fonts; works locally; no extra document-conversion engine to ship | Windows and Word installation/license required; COM automation can hang; protected files, prompts, and macros need careful handling |
| **LibreOffice** | Free, open source, can convert locally and without Word | Additional application/runtime and packaging/licence work; output can differ from Word; not selected for this first Windows feature |
| **JavaScript conversion** | Can run in the app without Word or an external office suite | DOCX-to-PDF fidelity is limited and complex; a dependable renderer would add dependencies and still may not match Word |
| **iLovePDF guidance** | No conversion engine or API key in Xpert; user can use the service directly | The user uploads the document to a third party; requires an explicit native warning and must not be presented as private/local |

## Decision

On Windows, **Do it for me** uses an installed Microsoft Word through local automation. Xpert operates only on the file explicitly chosen in its document picker, opens it read-only, writes a new PDF under `Documents\Xpert`, and never overwrites an existing result.

If Word is not installed, Xpert explains that automatic conversion is unavailable and offers **Show me how** for iLovePDF, only after the native warning that the document will be uploaded to a third party and may contain confidential information. Xpert itself does not upload the file.

Automation has a fixed maximum duration of 60 seconds. On timeout, Xpert first requests a graceful close; it may forcibly stop only the dedicated Word process it started for this conversion, never a pre-existing Word process or the user's other documents. A timeout or protected document is reported as a failure, not as a successful conversion.

## Consequences

- The first implementation is **Windows-only**; other platforms need a separate decision and implementation.
- Word must be installed and appropriately licensed by the user. Xpert does not bundle, redistribute, or license Microsoft Word; users remain subject to Microsoft's terms.
- Word automation is isolated to the main process. The renderer cannot provide arbitrary file paths or perform file I/O; the main process validates the selected-file registry.
- The original document is never modified. The source is opened read-only, and output naming is collision-safe.
- Protected documents, interactive prompts, or a hung Word instance can prevent conversion; Xpert reports this and applies the bounded graceful-shutdown policy above.
- The iLovePDF path is guidance only: Xpert does not send documents or call an API. The user decides whether to upload after seeing the native warning and is subject to iLovePDF's terms and privacy practices.
