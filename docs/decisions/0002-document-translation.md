# ADR 0002 — Document translation

- **Date:** November 4, 2026
- **Status:** proposed (decision not taken)
- **Author:** Aya Ltifi

## Context

Translating a document is one of the first needs recorded in [the needs log](../needs.md): the first user works on international missions, with documents and clients in several languages.

Translation is **not** like converting, compressing or merging a document. Those three are mechanical: the same input always gives the same output, and the work can be done offline with a library. Translation needs a language model, and a good one is large.

Two distinct problems hide behind the word "translate":

1. **Translating the text** — the user wants to understand what a document says.
2. **Translating the document** — the user needs a usable file back, with its layout intact: tables, headers, page numbers, styles, the Word structure.

The second is considerably harder than the first and is a separate feature, not a variation of it.

ADR 0001 established the project's rule: documents are processed **locally by default**, and an online service is used only after an explicit consent screen. Translation is the feature that pushes hardest against that rule, because the best quality is online and the local alternative is weak.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Online API** (DeepL, Google Cloud Translation, Azure Translator) | Best quality by a wide margin, especially on technical text; DeepL's document endpoint keeps .docx/.pdf layout; little work | The document leaves the computer, which is exactly what ADR 0001 avoids by default; per-character cost; vendor dependency; the consent screen becomes the main safeguard |
| **Local model** (Argos Translate, OPUS-MT via CTranslate2, self-hosted LibreTranslate) | Documents never leave the computer; no per-use cost; consistent with ADR 0001 | Installer grows by a few hundred MB per language pair; quality visibly below DeepL on technical vocabulary; no layout preservation out of the box; slow on an older laptop |
| **Local by default, online with consent** (same shape as ADR 0001) | Architecturally consistent; the user chooses in full knowledge | Two code paths; if the local quality is too low to be useful, the "default" is misleading rather than reassuring |
| **Understanding mode only** (extract the text, translate it, show it side by side — never produce a translated file) | Answers the real need (understanding a document) at a fraction of the cost; no layout problem at all | Does not help when a translated file must be sent to a client |
| **Out of scope for now** | Keeps phase 1 focused on conversion, compression and merging | A real, observed need stays unanswered |

## Questions to answer before deciding

These cannot be answered from the desk — they go to the first user. The first two are already in [the needs log](../needs.md).

1. **Which language pairs**, concretely? Two pairs is a 500 MB installer; eight pairs is not shippable locally.
2. **Understand, or produce a file?** If it is "understand what this says", the understanding mode is enough and the confidentiality problem shrinks: a few paragraphs of text leave the computer, not the whole contract.
3. **Do the client contracts forbid sending documents to third parties?** On consulting missions, confidentiality clauses are common. A single clause can settle this ADR on its own, whatever the technical merits.
4. **Is an imperfect translation acceptable?** A local model that mistranslates a technical term in a contract is worse than no feature at all.

## Decision

**Not taken.** Translation stays out of the phase 1 build (local documents: convert, compress, merge).

Recommendation: answer the four questions above with the first user, then reopen this ADR and choose. The likely shape, if the answers confirm the need, is the **understanding mode first** — it is the cheapest path to a useful feature and the least dangerous for confidentiality.

## Interim decision

Until a backend is available, Xpert offers only guidance to DeepL's document translation page. Before opening DeepL, Xpert displays a native warning that the document would be sent to an online service operated by a company based in Germany, and that confidential documents should not be used. Xpert does not upload or send any document automatically; the user decides whether to upload it on DeepL.

## Consequences

- Phase 1 scope is unchanged. The README keeps translation under "Later".
- Whatever is decided, translation needs its own consent screen, distinct from the one in ADR 0001: the user must know whether the text, the whole file, or nothing at all leaves the computer.
- If the local model option is chosen, the Windows installer size becomes a real constraint and must be measured before committing to it.
- This ADR must be reopened and its status changed to "accepted" or "rejected" once the four questions are answered. An ADR left in "proposed" forever is a decision avoided, not a decision documented.
