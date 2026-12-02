# ADR 0010 — AI assistant provider

- **Date:** December 2, 2026
- **Status:** proposed — provider selection remains open
- **Author:** Aya Ltifi

## Context

The AI assistant should answer questions in French with short, practical steps
for a senior expert using Windows. The question and conversation history leave
the computer, so the user must be warned and must explicitly consent before the
first request. Confidential information must not be pasted into the assistant.

The provider must be replaceable without changing the desktop app. Its API key
belongs only in the backend environment, never in the Electron application.
Local development must remain possible without a provider account or key.

## Comparison

Information below was checked against the providers' public documentation on
December 2, 2026. Terms, models, endpoint availability, and prices can change.
Processing and retention depend on the exact API product, account, endpoint,
settings, and contract; this comparison is not a legal review.

| Provider and calculation model | French quality | Where data is processed | API retention | Model training | Estimated cost for 100 questions/month |
|---|---|---|---|---|---|
| **Mistral — Mistral Small 4** | French is a core language for a French provider. That is not a comparative quality benchmark; test practical Windows tasks with users. | The global endpoint does not promise a processing region. The optional EU endpoint processes inference in EU/EFTA data centres; account, billing, and other control-plane data may remain outside that region. | The public DPA says personal data is deleted or returned within 30 days after the service ends; it does not state a per-request API retention period in the cited terms. Confirm the applicable API retention terms. | The commercial DPA permits use for training unless the customer has opted out. Confirm and configure the opt-out before sending questions. | **About $0.05 global / $0.06 EU**. Mistral Small 4: $0.15/M input and $0.60/M output; EU inference has a 10% uplift. |
| **Anthropic — Claude Sonnet 5** | Strong multilingual assistant candidate; assess its French clarity and step-by-step reliability on Xpert's own tasks. | Global inference is the default. The API offers US-only inference; workspace storage geography is a separate setting. The cited API documentation does not offer EU-only inference. | API inputs and outputs are deleted within 30 days by default, with documented legal, safety, and feedback exceptions. Zero data retention requires an applicable agreement. | Commercial API data is not used to train models by default. Explicit feedback or permission can be an exception. | **About $0.80** at $2/M input and $10/M output. |
| **OpenAI — GPT-5 mini** | Broad multilingual capability; assess its French clarity and step-by-step reliability on Xpert's own tasks. | Global by default. Eligible organizations can configure supported projects for EU and other regional processing; system metadata is not covered by that control. | Abuse-monitoring logs may contain content for up to 30 days by default. Approved organizations can request Zero Data Retention for eligible endpoints. | API data is not used to train models by default unless the customer opts in. | **About $0.14** at $0.25/M input and $2/M output. |

### Cost assumptions

The estimate uses **1,500 input tokens and 500 output tokens per question**:
100 × ((1,500 × input price) + (500 × output price)) / 1,000,000. Input includes
the system prompt and a small amount of conversation context. It excludes tax,
exchange-rate changes, long conversations, and any optional features. Actual
token counts and prices should be measured before a production choice.

These are not quality scores. No comparable independent benchmark for Xpert's
French, Windows-specific instructions was identified. A short evaluation with
senior users should compare factual accuracy, clarity, appropriate uncertainty,
and whether steps match the applications detected by Xpert.

## Options

1. **Mistral API** — European provider and optional EU inference; requires careful
   confirmation of training opt-out and retention terms.
2. **Anthropic API** — no training by default and a clearly stated 30-day
   retention period; global or US-only inference in the cited API documentation.
3. **OpenAI API** — no training by default, broad model choice, and regional
   processing for eligible accounts; default abuse-monitoring retention is up
   to 30 days.
4. **Defer an online provider** — keep the assistant unavailable beyond its
   clearly labelled local demonstration mode until privacy terms are accepted.

## Decision

**No provider is selected in this proposal.** The product owner will choose
after reviewing this comparison and, if useful, testing the same French
questions against each provider.

Whichever provider is selected:

- The backend uses a common provider interface and a fixed provider endpoint;
  provider-specific credentials and request formats stay in the backend.
- The app displays a clear warning before the first question and asks for
  explicit native confirmation before any question or conversation history is
  sent online.
- The user can clear the conversation. Xpert does not persist assistant
  conversations locally.
- No question is sent when consent is declined, the backend is offline, or
  development mode is active without a configured key.
- Development mode returns a labelled, fixed demonstration answer, not a
  fabricated answer to the user's question.

## Consequences

- Selecting a provider requires a deliberate review of its current terms,
  retention controls, training settings, processing region, and contract.
- Cost estimates are illustrative, not a spending cap. The backend must enforce
  a daily question limit and a finite request timeout.
- The daily counter is stored in a local SQLite database, separate from the
  conversation, and survives backend restarts. It is shared by the local
  backend instance and resets on the server's calendar day.
- Xpert must never describe an AI answer as verified. It should say when it
  does not know, and only offer **Fais-le pour moi** when it can route the user
  into a real, supported Xpert workflow.
- Local Windows speech synthesis does not send the answer to an online service.

## Sources

- Mistral [pricing](https://docs.mistral.ai/inference/pricing/), [regional inference](https://docs.mistral.ai/inference/regional-inference/), and [commercial Data Processing Addendum](https://legal.mistral.ai/terms/data-processing-addendum).
- Anthropic [API pricing](https://platform.claude.com/docs/en/about-claude/pricing), [API data retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), [model training](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training), and [data residency](https://platform.claude.com/docs/en/manage-claude/data-residency).
- OpenAI [API pricing](https://developers.openai.com/api/docs/pricing/), [API data controls](https://developers.openai.com/api/docs/guides/your-data), and [data residency](https://developers.openai.com/api/docs/guides/data-residency).
