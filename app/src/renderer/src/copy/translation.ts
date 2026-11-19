export const TRANSLATION_COPY = {
  title: 'Translate a document',
  explanation:
    'Xpert can guide you to translate a document with DeepL. The document may leave your computer, but Xpert will never upload it.',
  doItForMe: 'Do it for me',
  showMeHow: 'Show me how',
  hideSteps: 'Hide the steps',
  picking: 'Choose a document…',
  opening: 'Opening DeepL…',
  chooseFailed: 'The document could not be opened.',
  guidanceFailed: 'The DeepL page could not be opened.',
  guided:
    'The DeepL page is open in your browser. Xpert sent nothing; you decide there whether to upload the document.',
  cancelled: 'Cancelled. Nothing was opened, and no document was sent.',
  stepsTitle: 'To translate a document with DeepL:',
  steps: [
    'After the warning, the DeepL document translation page opens in your browser.',
    'Choose the document on the DeepL page and select the language you want.',
    'Start the translation, then download the translated document.',
    'The document is uploaded to DeepL, an online service operated by a company based in Germany. Never upload a confidential or client document.'
  ]
} as const
