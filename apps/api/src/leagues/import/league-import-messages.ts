/**
 * Messages of the league import, in English and French. The ones every import
 * shares are in common/spreadsheet-import/messages.ts.
 */
import { COMMON_MESSAGES, ImportLang, MessageParams, createMessages } from '../../common/spreadsheet-import/messages';

export type { ImportLang };

const CATALOG = {
  ...COMMON_MESSAGES,
  notTemplate: {
    en: () => 'This does not look like the HockeySpare league template: none of its sheets (Arenas, Teams, Players, Games, Results, Player stats) were found. Download the template and fill that in.',
    fr: () => 'Ce fichier ne ressemble pas au modèle de ligue HockeySpare : aucune de ses feuilles (Arenas, Teams, Players, Games, Results, Player stats) n’a été trouvée. Téléchargez le modèle et remplissez-le.',
  },
  homeEmpty: {
    en: () => 'Home team is empty.',
    fr: () => 'L’équipe locale est vide.',
  },
  awayEmpty: {
    en: () => 'Away team is empty.',
    fr: () => 'L’équipe visiteuse est vide.',
  },
  arenaEmpty: {
    en: () => 'Arena name is empty.',
    fr: () => 'Le nom de l’aréna est vide.',
  },
  emailEmpty: {
    en: () => 'Email is empty. Every player needs an email address.',
    fr: () => 'Le courriel est vide. Chaque joueur doit avoir une adresse courriel.',
  },
  emailInvalid: {
    en: (p: MessageParams) => `"${p.value}" is not a valid email address.`,
    fr: (p: MessageParams) => `« ${p.value} » n’est pas une adresse courriel valide.`,
  },
  memberTypeUnknown: {
    en: (p: MessageParams) => `Type "${p.value}" is not recognised. Use Regular or Spare.`,
    fr: (p: MessageParams) => `Le type « ${p.value} » n’est pas reconnu. Utilisez Regular ou Spare (régulier ou substitut).`,
  },
  roleUnknown: {
    en: (p: MessageParams) => `Role "${p.value}" is not recognised. Use Player, Captain or General manager.`,
    fr: (p: MessageParams) => `Le rôle « ${p.value} » n’est pas reconnu. Utilisez Player, Captain ou General manager (joueur, capitaine ou directeur général).`,
  },
  numberRange: {
    en: (p: MessageParams) => `${p.label} "${p.value}" must be a whole number from ${p.min} to ${p.max}.`,
    fr: (p: MessageParams) => `${p.label} « ${p.value} » doit être un nombre entier de ${p.min} à ${p.max}.`,
  },
  periodsMismatch: {
    en: (p: MessageParams) => `The ${p.side} period and overtime scores add up to ${p.sum}, but the final score is ${p.final}.`,
    fr: (p: MessageParams) => `Les pointages par période et en prolongation (${p.side}) totalisent ${p.sum}, mais le pointage final est ${p.final}.`,
  },
  resultDuplicate: {
    en: () => 'This game is listed twice on the Results sheet.',
    fr: () => 'Ce match apparaît deux fois dans la feuille Results.',
  },
  statDuplicate: {
    en: (p: MessageParams) => `"${p.name}" is listed twice for this game.`,
    fr: (p: MessageParams) => `« ${p.name} » apparaît deux fois pour ce match.`,
  },
  teamNotInLeague: {
    en: (p: MessageParams) => `Team "${p.name}" is not on the Teams sheet or in this league. Check the spelling.`,
    fr: (p: MessageParams) => `L’équipe « ${p.name} » ne figure ni dans la feuille Teams ni dans cette ligue. Vérifiez l’orthographe.`,
  },
  gameNotFound: {
    en: (p: MessageParams) => `No game on ${p.when} between "${p.home}" and "${p.away}". Add it to the Games sheet, or check the date, time and team names.`,
    fr: (p: MessageParams) => `Aucun match le ${p.when} entre « ${p.home} » et « ${p.away} ». Ajoutez-le à la feuille Games, ou vérifiez la date, l’heure et les noms d’équipe.`,
  },
  statNeedsResult: {
    en: () => 'Player stats need a row on the Results sheet for the same game.',
    fr: () => 'Les statistiques de joueur exigent une ligne dans la feuille Results pour le même match.',
  },
  statTeamNotInGame: {
    en: (p: MessageParams) => `"${p.team}" is not one of the two teams in this game.`,
    fr: (p: MessageParams) => `« ${p.team} » n’est pas l’une des deux équipes de ce match.`,
  },
  playerNotOnTeam: {
    en: (p: MessageParams) => `"${p.player}" is not on ${p.team}. Add the player to the Players sheet, or check the spelling.`,
    fr: (p: MessageParams) => `« ${p.player} » ne fait pas partie de ${p.team}. Ajoutez le joueur à la feuille Players, ou vérifiez l’orthographe.`,
  },
  arenaUnknown: {
    en: (p: MessageParams) => `Arena "${p.name}" is not on the Arenas sheet or in this league, so the game was added without an arena.`,
    fr: (p: MessageParams) => `L’aréna « ${p.name} » ne figure ni dans la feuille Arenas ni dans cette ligue : le match a été ajouté sans aréna.`,
  },
  seasonRequired: {
    en: () => 'This league has no season set. Set the season on the league first: player stats are kept per season.',
    fr: () => 'Cette ligue n’a pas de saison définie. Définissez d’abord la saison de la ligue : les statistiques des joueurs sont conservées par saison.',
  },
  resultAlreadyThere: {
    en: () => 'This game already has a result. It was left as it is, and its player stats were not added.',
    fr: () => 'Ce match a déjà un résultat. Il a été laissé tel quel, et ses statistiques de joueurs n’ont pas été ajoutées.',
  },
} as const;

const messages = createMessages(CATALOG);

export type ImportMessageKey = keyof typeof CATALOG;

/** Builds one message in the chosen language. Anything but 'fr' gives English. */
export function importMessage(lang: ImportLang | undefined, key: ImportMessageKey, params: MessageParams = {}): string {
  return messages.message(lang, key, params);
}

export const IMPORT_MESSAGE_KEYS = messages.keys;
