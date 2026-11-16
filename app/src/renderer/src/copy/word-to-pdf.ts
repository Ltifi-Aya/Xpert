export const WORD_TO_PDF_COPY = {
  title: 'Convert Word to PDF',
  chooseDocument: 'Choose a Word document',
  picking: 'Opening…',
  selected: 'Selected document',
  doItForMe: 'Do it for me',
  showMeHow: 'Show me how',
  converting: 'Converting…',
  openingWebsite: 'Opening the website…',
  checkingWord: 'Checking for Microsoft Word…',
  wordReady: 'Microsoft Word is available on this computer.',
  wordMissingTitle: 'Microsoft Word is not installed',
  wordMissing:
    'Xpert cannot convert this document automatically without Microsoft Word. Choose “Show me how” to open iLovePDF after a warning. Xpert will not upload the document for you.',
  wordDetectionFailed:
    'Xpert could not check whether Microsoft Word is installed. Automatic conversion is unavailable until this can be checked.',
  chooseFailed: 'The Word document could not be opened.',
  readOnly:
    'Word opens the original read-only. Xpert saves a new PDF in your Documents\\Xpert folder and never replaces an existing file.',
  conversionComplete: 'The PDF is ready. Your original Word document was not changed.',
  conversionFailed:
    'Word could not convert this document. It may be password-protected or waiting for a prompt. The original was not changed.',
  guidanceComplete:
    'The iLovePDF page is open in your browser. Xpert sent nothing; you decide there whether to upload the document.',
  guidanceFailed: 'The iLovePDF page could not be opened.',
  cancelled: 'Nothing was opened, and no document was sent.',
  showPdf: 'Show PDF in folder',
  revealFailed: 'The new PDF could not be shown in its folder.',
  pdfLabel: 'New PDF',
  originalLabel: 'Original',
  stepsTitle: 'To convert the document on iLovePDF:',
  steps: [
    'On the iLovePDF page, choose the Word document you want to convert.',
    'Wait for the conversion to finish, then download the PDF.',
    'The downloaded PDF is usually in your Downloads folder.',
    'The document is uploaded to an online service. Never upload a confidential or client document.'
  ]
} as const
