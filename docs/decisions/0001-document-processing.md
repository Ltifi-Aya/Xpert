# ADR 0001 — Document processing: local by default, with a controlled online option

- **Date:** November 4, 2026
- **Status:** accepted
- **Author:** Aya Ltifi

## Context

The Documents feature must convert, compress and merge documents. The users are international experts: their documents often belong to clients and are **confidential**.

Some operations are hard to perform locally (converting complex formats, very large files) or require heavy tools to install (LibreOffice, Ghostscript).

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Fully local** (pdf-lib, LibreOffice, Ghostscript/qpdf) | Documents never leave the computer; no external dependency; free | Heavy installer; some cases remain hard; licensing to check (Ghostscript) |
| **Fully through an online API** (iLoveAPI by iLovePDF) | Little work; very good quality; lightweight installer | Documents leave the computer; dependency on a single vendor; cost beyond the free credits |
| **Mixed: local by default, online API as a fallback** | Confidentiality by default; covers the hard cases; the user decides with full knowledge | Two code paths to maintain; requires a backend |

## Decision

**The mixed option.**

1. By default, anything that can be processed locally is processed locally.
2. When local processing is not enough, the app offers an **online option through iLoveAPI**, preceded by an explicit consent screen:
   > *This document will be sent to an online service located in Spain. Do not continue if it contains confidential information. Continue?*
3. Calls to iLoveAPI go **through the project's backend**. The API key is never shipped inside the app installed on the user's computer, because it could be extracted from it.

## Consequences

- The first version of the Documents feature is **100% local**. The online option arrives once the backend exists (phase 2).
- Clear **limits** must be defined for local processing (size, formats), along with the messages that point users to the online option.
- iLoveAPI **credit usage** must be monitored, with a defined behaviour when credits run out or the service is unavailable.
- The choice of the local compression tool (Ghostscript or qpdf) will be the subject of a separate ADR, in particular for the licensing question.
