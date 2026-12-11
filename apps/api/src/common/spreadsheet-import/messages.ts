/**
 * Messages shared by every spreadsheet import (tournaments, leagues), in
 * English and French. Sheet names and column headings are never translated:
 * they are the names written in the template, so the person can find them in
 * their file.
 */
export type ImportLang = 'en' | 'fr';

export type MessageParams = Record<string, string | number>;

/** Builds one message from a key and its values. */
export type Msg<K extends string = string> = (key: K, params?: MessageParams) => string;

type Entry = { en: (p: MessageParams) => string; fr: (p: MessageParams) => string };

export const COMMON_MESSAGES = {
  dateFormat: {
    en: () => 'Use a date like 2026-12-20.',
    fr: () => 'Utilisez une date comme 2026-12-20.',
  },
  dateInvalid: {
    en: (p: MessageParams) => `"${p.value}" is not a real date. Use a date like 2026-12-20.`,
    fr: (p: MessageParams) => `« ${p.value} » n’est pas une date valide. Utilisez une date comme 2026-12-20.`,
  },
  timeFormat: {
    en: () => 'Use a time like 14:30 or 2:30 PM.',
    fr: () => 'Utilisez une heure comme 14:30 ou 2:30 PM.',
  },
  columnMissing: {
    en: (p: MessageParams) => `The "${p.header}" column is missing. Use the columns from the template, in row 1.`,
    fr: (p: MessageParams) => `La colonne « ${p.header} » est absente. Utilisez les colonnes du modèle, à la ligne 1.`,
  },
  tooManyRows: {
    en: (p: MessageParams) => `This sheet has ${p.count} rows. The limit is ${p.max} per sheet.`,
    fr: (p: MessageParams) => `Cette feuille compte ${p.count} lignes. La limite est de ${p.max} par feuille.`,
  },
  tooLong: {
    en: (p: MessageParams) => `${p.label} is ${p.length} characters long. The limit is ${p.max}.`,
    fr: (p: MessageParams) => `${p.label} compte ${p.length} caractères. La limite est de ${p.max}.`,
  },
  labelled: {
    en: (p: MessageParams) => `${p.label}: ${p.text}`,
    fr: (p: MessageParams) => `${p.label} : ${p.text}`,
  },
  teamEmpty: {
    en: () => 'Team name is empty.',
    fr: () => 'Le nom de l’équipe est vide.',
  },
  teamDuplicate: {
    en: (p: MessageParams) => `"${p.name}" is listed twice. Each team must be unique.`,
    fr: (p: MessageParams) => `« ${p.name} » apparaît deux fois. Chaque équipe doit être unique.`,
  },
  playerNameEmpty: {
    en: () => 'Player name is empty.',
    fr: () => 'Le nom du joueur est vide.',
  },
  positionUnknown: {
    en: (p: MessageParams) => `Position "${p.value}" is not recognised. Use Goalie, Defense or Forward.`,
    fr: (p: MessageParams) => `La position « ${p.value} » n’est pas reconnue. Utilisez Goalie, Defense ou Forward (gardien, défenseur ou attaquant).`,
  },
  sameTeams: {
    en: () => 'Home and away team are the same.',
    fr: () => 'Les équipes locale et visiteuse sont identiques.',
  },
  noRows: {
    en: () => 'The file has no data rows to import.',
    fr: () => 'Le fichier ne contient aucune ligne de données à importer.',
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

/**
 * Makes the message function of one import from its catalog. Anything but
 * 'fr' gives English.
 */
export function createMessages<C extends Record<string, Entry>>(catalog: C) {
  type Key = keyof C & string;

  return {
    keys: Object.keys(catalog) as Key[],
    message(lang: ImportLang | undefined, key: Key, params: MessageParams = {}): string {
      return catalog[key][lang === 'fr' ? 'fr' : 'en'](params);
    },
  };
}
