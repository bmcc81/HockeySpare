/**
 * Every message the spreadsheet import can show, in English and French.
 * Sheet names and column headings are never translated: they are the names
 * written in the template, so the person can find them in their file.
 */
export type ImportLang = 'en' | 'fr';

type P = Record<string, string | number>;

const CATALOG = {
  notTemplate: {
    en: () => 'This does not look like the HockeySpare template: none of its sheets (Tournament, Venues, Teams, Players, Games) were found. Download the template and fill that in.',
    fr: () => 'Ce fichier ne ressemble pas au modèle HockeySpare : aucune de ses feuilles (Tournament, Venues, Teams, Players, Games) n’a été trouvée. Téléchargez le modèle et remplissez-le.',
  },
  dateFormat: {
    en: () => 'Use a date like 2026-12-20.',
    fr: () => 'Utilisez une date comme 2026-12-20.',
  },
  dateInvalid: {
    en: (p: P) => `"${p.value}" is not a real date. Use a date like 2026-12-20.`,
    fr: (p: P) => `« ${p.value} » n’est pas une date valide. Utilisez une date comme 2026-12-20.`,
  },
  timeFormat: {
    en: () => 'Use a time like 14:30 or 2:30 PM.',
    fr: () => 'Utilisez une heure comme 14:30 ou 2:30 PM.',
  },
  columnMissing: {
    en: (p: P) => `The "${p.header}" column is missing. Use the columns from the template, in row 1.`,
    fr: (p: P) => `La colonne « ${p.header} » est absente. Utilisez les colonnes du modèle, à la ligne 1.`,
  },
  tooManyRows: {
    en: (p: P) => `This sheet has ${p.count} rows. The limit is ${p.max} per sheet.`,
    fr: (p: P) => `Cette feuille compte ${p.count} lignes. La limite est de ${p.max} par feuille.`,
  },
  tooLong: {
    en: (p: P) => `${p.label} is ${p.length} characters long. The limit is ${p.max}.`,
    fr: (p: P) => `${p.label} compte ${p.length} caractères. La limite est de ${p.max}.`,
  },
  labelled: {
    en: (p: P) => `${p.label}: ${p.text}`,
    fr: (p: P) => `${p.label} : ${p.text}`,
  },
  moneyFormat: {
    en: () => 'use a number like 450 or 450.50.',
    fr: () => 'utilisez un nombre comme 450 ou 450.50.',
  },
  endBeforeStart: {
    en: () => 'End date is before the start date.',
    fr: () => 'La date de fin précède la date de début.',
  },
  venueEmpty: {
    en: () => 'Venue name is empty.',
    fr: () => 'Le nom du lieu est vide.',
  },
  teamEmpty: {
    en: () => 'Team name is empty.',
    fr: () => 'Le nom de l’équipe est vide.',
  },
  teamDuplicate: {
    en: (p: P) => `"${p.name}" is listed twice. Each team must be unique.`,
    fr: (p: P) => `« ${p.name} » apparaît deux fois. Chaque équipe doit être unique.`,
  },
  playerNameEmpty: {
    en: () => 'Player name is empty.',
    fr: () => 'Le nom du joueur est vide.',
  },
  positionUnknown: {
    en: (p: P) => `Position "${p.value}" is not recognised. Use Goalie, Defense or Forward.`,
    fr: (p: P) => `La position « ${p.value} » n’est pas reconnue. Utilisez Goalie, Defense ou Forward (gardien, défenseur ou attaquant).`,
  },
  jerseyInvalid: {
    en: (p: P) => `Jersey number "${p.value}" must be a whole number from 0 to 999.`,
    fr: (p: P) => `Le numéro de chandail « ${p.value} » doit être un nombre entier de 0 à 999.`,
  },
  stageUnknown: {
    en: (p: P) => `Stage "${p.value}" is not recognised. Use Round robin, Playoff, Exhibition or Event.`,
    fr: (p: P) => `L’étape « ${p.value} » n’est pas reconnue. Utilisez Round robin, Playoff, Exhibition ou Event (ronde préliminaire, éliminatoires, hors-concours ou événement).`,
  },
  homeEmptyEvent: {
    en: () => 'Home team (the event title) is empty.',
    fr: () => 'L’équipe locale (le titre de l’événement) est vide.',
  },
  homeEmpty: {
    en: () => 'Home team is empty.',
    fr: () => 'L’équipe locale est vide.',
  },
  awayEmpty: {
    en: () => 'Away team is empty. (Only an Event stage can have just one name.)',
    fr: () => 'L’équipe visiteuse est vide. (Seule l’étape Événement peut n’avoir qu’un seul nom.)',
  },
  sameTeams: {
    en: () => 'Home and away team are the same.',
    fr: () => 'Les équipes locale et visiteuse sont identiques.',
  },
  livestreamInvalid: {
    en: () => 'Livestream link must start with http:// or https://',
    fr: () => 'Le lien de diffusion en direct doit commencer par http:// ou https://',
  },
  noRows: {
    en: () => 'The file has no data rows to import.',
    fr: () => 'Le fichier ne contient aucune ligne de données à importer.',
  },
  teamNotFound: {
    en: (p: P) => `Team "${p.name}" is not on the Teams sheet or in this tournament. Check the spelling.`,
    fr: (p: P) => `L’équipe « ${p.name} » ne figure ni dans la feuille Teams ni dans ce tournoi. Vérifiez l’orthographe.`,
  },
  gameTeamUnlinked: {
    en: (p: P) => `"${p.name}" is not on the Teams sheet or in this tournament. The game is added with that name only, not linked to a team.`,
    fr: (p: P) => `« ${p.name} » ne figure ni dans la feuille Teams ni dans ce tournoi. Le match est ajouté avec ce nom seulement, sans lien avec une équipe.`,
  },
  fileTooBig: {
    en: () => 'The file is larger than 2 MB.',
    fr: () => 'Le fichier dépasse 2 Mo.',
  },
  unknownTimeZone: {
    en: () => 'Unknown time zone.',
    fr: () => 'Fuseau horaire inconnu.',
  },
  unreadable: {
    en: () => 'That file could not be read. Upload an .xlsx file made from the template.',
    fr: () => 'Impossible de lire ce fichier. Téléversez un fichier .xlsx créé à partir du modèle.',
  },
  noFile: {
    en: () => 'No file uploaded.',
    fr: () => 'Aucun fichier téléversé.',
  },
} as const;

export type ImportMessageKey = keyof typeof CATALOG;

/** Builds one message in the chosen language. Anything but 'fr' gives English. */
export function importMessage(lang: ImportLang | undefined, key: ImportMessageKey, params: P = {}): string {
  const entry = CATALOG[key] as Record<ImportLang, (p: P) => string>;
  return entry[lang === 'fr' ? 'fr' : 'en'](params);
}

export const IMPORT_MESSAGE_KEYS = Object.keys(CATALOG) as ImportMessageKey[];

/** French names of the tournament fields the import fills in (English ones live in the service). */
export const DETAIL_LABELS_FR: Record<string, string> = {
  description: 'Description',
  rules: 'Règlements',
  startDate: 'Date de début',
  endDate: 'Date de fin',
  contactName: 'Nom du contact',
  contactEmail: 'Courriel du contact',
  contactPhone: 'Téléphone du contact',
  registrationFeeCents: 'Frais d’inscription',
};
