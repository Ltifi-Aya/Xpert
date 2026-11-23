# Changelog

Notable changes to Xpert are recorded here.

## [0.1.0] - 2026-11-23

### Added

- A local document workspace to merge PDFs and compress them in Standard or
  Maximum mode.
- Guided compression and Word-to-PDF conversion through iLovePDF, with a
  warning before the user chooses whether to upload a document.
- Local Word-to-PDF conversion on Windows when Microsoft Word is installed.
- French-language guidance for invalid or password-protected PDFs.
- GitHub Actions checks for typecheck and lint on pull requests and pushes to
  `main`.
- A Windows x64 NSIS installer at `app/dist/xpert-0.1.0-setup.exe`.

### Notes

- The installer is unsigned. Manual acceptance testing and publication of the
  release are still pending.
- Documents remain local unless the user chooses to upload one to the online
  service after the warning.
