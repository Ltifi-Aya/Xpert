import type { CompressionMode, CompressionProgress } from '../../../shared/types'

export interface ModeCopy {
  title: string
  promise: string
  warning: string | null
  steps: string[]
  progress: (progress: CompressionProgress) => string
  complete: string | null
  ignoredImagesLabel: string | null
}

export const COMPRESSION_PANEL_COPY = {
  title: 'Alléger un PDF',
  choose: 'Choisir un PDF',
  opening: 'Ouverture…',
  chooseFailed: 'Ce document n’a pas pu être lu.',
  chooseDocument: 'Alléger ce document',
  doItForMe: 'Fais-le pour moi',
  compressionCancelled: 'La compression a été annulée. Aucun fichier n’a été modifié.',
  guidanceCancelled: 'Aucune page n’a été ouverte et aucun document n’a quitté cet ordinateur.',
  compressFailed: 'Ce document n’a pas pu être allégé.',
  sizeNow: 'Taille actuelle',
  modesIntroduction: 'Trois façons de réduire la taille, chacune avec ses conséquences.',
  working: 'Traitement en cours…',
  unavailable: 'Bientôt disponible',
  showMeHow: 'Montre-moi comment',
  hideSteps: 'Masquer les étapes',
  guided:
    'La page iLovePDF est ouverte dans votre navigateur. Xpert n’a rien envoyé : vous choisissez vous-même si vous souhaitez y déposer le document.',
  sizeToBeat: 'Taille de départ',
  compareSize: 'Après le téléchargement, comparez le fichier obtenu à cette taille.',
  before: 'Avant',
  after: 'Après',
  attemptedResult: 'Résultat estimé',
  saved: (size: string) =>
    `Taille réduite de ${size}. Le nouveau PDF se trouve dans votre dossier Xpert.`,
  showCompressed: 'Afficher le PDF allégé dans son dossier',
  showCompressedFailed: 'Le PDF allégé n’a pas pu être affiché dans son dossier.'
} as const

export const COMPRESSION_COPY: Record<CompressionMode, ModeCopy> = {
  guidance: {
    title: 'Utiliser le site iLovePDF',
    promise: 'Le document est envoyé à un service en ligne.',
    warning:
      'Le document quittera cet ordinateur. N’utilisez pas ce mode avec un document confidentiel ou client.',
    steps: [
      'Xpert affiche la taille de votre document puis ouvre ilovepdf.com dans votre navigateur.',
      'Sur le site, déposez le document ou sélectionnez « Choisir un fichier PDF ».',
      'Choisissez un niveau de compression puis lancez la compression.',
      'Téléchargez le fichier compressé proposé par le site.',
      'Le fichier téléchargé se trouve généralement dans le dossier Téléchargements. Comparez sa taille avec celle affichée par Xpert.',
      'Le document a été transmis à une entreprise en Espagne. N’utilisez ce service que si le document n’est pas confidentiel.'
    ],
    progress: () => '',
    complete: null,
    ignoredImagesLabel: null
  },
  maximum: {
    title: 'Compression maximale',
    promise: 'Transforme chaque page en image. Convient aux documents numérisés.',
    warning: 'Le texte devient une image : il ne pourra plus être sélectionné, copié ni recherché.',
    steps: [
      'Xpert transforme chaque page de votre document en image.',
      'Chaque image est compressée puis assemblée dans un nouveau PDF, dans le même ordre.',
      'Le document d’origine n’est pas modifié. Le nouveau fichier est enregistré dans votre dossier Xpert.',
      'Comme les pages sont des images, le texte ne peut plus être sélectionné. Ce mode convient notamment aux documents déjà numérisés.'
    ],
    progress: (progress) =>
      progress.kind === 'page'
        ? `Mise en image de la page ${progress.pageNumber} sur ${progress.pageCount}…`
        : `Compression de l’image ${progress.imageNumber} sur ${progress.imageCount}…`,
    complete: 'La compression maximale est terminée.',
    ignoredImagesLabel: null
  },
  standard: {
    title: 'Compression standard',
    promise: 'Réduit la taille des images du document. Le texte reste sélectionnable.',
    warning: null,
    steps: [
      'Xpert repère les images contenues dans le document.',
      'Les images JPEG prises en charge sont recompressées avec une qualité réduite.',
      'Le texte n’est pas modifié : il reste sélectionnable, consultable et copiable.',
      'Les images dans un format non pris en charge restent inchangées.',
      'Le document d’origine n’est pas modifié. Le nouveau fichier est enregistré dans votre dossier Xpert.'
    ],
    progress: (progress) =>
      progress.kind === 'image'
        ? `Compression de l’image ${progress.imageNumber} sur ${progress.imageCount}…`
        : `Mise en image de la page ${progress.pageNumber} sur ${progress.pageCount}…`,
    complete: 'La compression standard est terminée.',
    ignoredImagesLabel: 'Images laissées inchangées'
  }
}

export const COMPRESSION_NO_GAIN_COPY: Record<
  'maximum' | 'standard',
  (ignoredImageCount: number) => string
> = {
  maximum: () =>
    'Le document est déjà plus compact que ses pages converties en images. Le mode maximal convient surtout aux documents numérisés.',
  standard: (ignoredImageCount) =>
    ignoredImageCount === 0
      ? 'La compression standard n’a pas réduit la taille du PDF. Elle ne recomprime que les images JPEG prises en charge, qui peuvent être absentes ou déjà compactes.'
      : `La compression standard n’a pas réduit la taille du PDF. Elle ne recomprime que les images JPEG prises en charge ; ${ignoredImageCount} autre${ignoredImageCount === 1 ? '' : 's'} image${ignoredImageCount === 1 ? ' a été laissée' : 's ont été laissées'} inchangée${ignoredImageCount === 1 ? '' : 's'}.`
}
