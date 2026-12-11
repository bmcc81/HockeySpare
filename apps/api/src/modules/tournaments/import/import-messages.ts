/**
 * Messages of the tournament import, in English and French. The ones every
 * import shares (dates, times, columns, team and player basics) are in
 * common/spreadsheet-import/messages.ts.
 */
import { COMMON_MESSAGES, ImportLang, MessageParams, createMessages } from '../../../common/spreadsheet-import/messages';

export type { ImportLang };

const CATALOG = {
  ...COMMON_MESSAGES,
  notTemplate: {
    en: () => 'This does not look like the HockeySpare template: none of its sheets (Tournament, Venues, Teams, Players, Games) were found. Download the template and fill that in.',
    fr: () => 'Ce fichier ne ressemble pas au modèle HockeySpare : aucune de ses feuilles (Tournament, Venues, Teams, Players, Games) n’a été trouvée. Téléchargez le modèle et remplissez-le.',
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
  jerseyInvalid: {
    en: (p: MessageParams) => `Jersey number "${p.value}" must be a whole number from 0 to 999.`,
    fr: (p: MessageParams) => `Le numéro de chandail « ${p.value} » doit être un nombre entier de 0 à 999.`,
  },
  stageUnknown: {
    en: (p: MessageParams) => `Stage "${p.value}" is not recognised. Use Round robin, Playoff, Exhibition or Event.`,
    fr: (p: MessageParams) => `L’étape « ${p.value} » n’est pas reconnue. Utilisez Round robin, Playoff, Exhibition ou Event (ronde préliminaire, éliminatoires, hors-concours ou événement).`,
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
  livestreamInvalid: {
    en: () => 'Livestream link must start with http:// or https://',
    fr: () => 'Le lien de diffusion en direct doit commencer par http:// ou https://',
  },
  teamNotFound: {
    en: (p: MessageParams) => `Team "${p.name}" is not on the Teams sheet or in this tournament. Check the spelling.`,
    fr: (p: MessageParams) => `L’équipe « ${p.name} » ne figure ni dans la feuille Teams ni dans ce tournoi. Vérifiez l’orthographe.`,
  },
  gameTeamUnlinked: {
    en: (p: MessageParams) => `"${p.name}" is not on the Teams sheet or in this tournament. The game is added with that name only, not linked to a team.`,
    fr: (p: MessageParams) => `« ${p.name} » ne figure ni dans la feuille Teams ni dans ce tournoi. Le match est ajouté avec ce nom seulement, sans lien avec une équipe.`,
  },
} as const;

const messages = createMessages(CATALOG);

export type ImportMessageKey = keyof typeof CATALOG;

/** Builds one message in the chosen language. Anything but 'fr' gives English. */
export function importMessage(lang: ImportLang | undefined, key: ImportMessageKey, params: Record<string, string | number> = {}): string {
  return messages.message(lang, key, params);
}

export const IMPORT_MESSAGE_KEYS = messages.keys;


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
