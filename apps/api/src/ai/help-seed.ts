/**
 * Help articles, in English and French. One source for the visible Help page
 * (`GET /api/ai/help/articles`) and for the help assistant (`POST /api/ai/help/seed`).
 *
 * Write only what the app really does: the assistant is told to answer from
 * these and never to invent features. After changing text, run the seed
 * endpoint again so the assistant's search index is updated.
 */
export type HelpLang = 'en' | 'fr';

export interface HelpArticleText {
  title: string;
  content: string;
}

export interface HelpArticle {
  slug: string;
  /** Groups the article on the Help page. */
  category: HelpCategory;
  en: HelpArticleText;
  fr: HelpArticleText;
}

export type HelpCategory =
  | 'teams'
  | 'availability'
  | 'requests'
  | 'leagues'
  | 'score-sheets'
  | 'tournaments';

export interface HelpArticleView extends HelpArticleText {
  slug: string;
  category: HelpCategory;
}

export const HELP_ARTICLES: HelpArticle[] = [
  // ---------------------------------------------------------------- teams
  {
    slug: 'create-team',
    category: 'teams',
    en: {
      title: 'Create a team',
      content: `Open My Team. If you do not have a team yet, choose Create your team and enter its name. Set the team up before you add players, spares and league games. A team has regular players and spare players.`,
    },
    fr: {
      title: `Créer une équipe`,
      content: `Ouvrez Mon équipe. Si vous n'avez pas encore d'équipe, choisissez Créer votre équipe et entrez son nom. Configurez l'équipe avant d'ajouter des joueurs, des substituts et des matchs de ligue. Une équipe compte des joueurs réguliers et des substituts.`,
    },
  },
  {
    slug: 'add-team-members',
    category: 'teams',
    en: {
      title: 'Add team members',
      content: `Open My Team and choose Add player. Enter the player's name, email and phone, pick the position (Forward, Defense or Goalie), and choose Regular or Spare. Regular players and spares are listed separately. Emails and phone numbers are what let the team notify players about games.`,
    },
    fr: {
      title: `Ajouter des membres à l'équipe`,
      content: `Ouvrez Mon équipe et choisissez Ajouter un joueur. Entrez le nom, le courriel et le téléphone du joueur, choisissez la position (Attaquant, Défenseur ou Gardien) et indiquez Régulier ou Substitut. Les réguliers et les substituts sont listés séparément. Le courriel et le téléphone permettent à l'équipe d'avertir les joueurs des matchs.`,
    },
  },
  {
    slug: 'assign-captain',
    category: 'teams',
    en: {
      title: 'Assign a captain',
      content: `Team roles are Player, Captain and General Manager. To make someone captain, open My Team, find the player and change their role to Captain. Only captains and general managers can edit team details, so a general manager is the one to change roles.`,
    },
    fr: {
      title: `Nommer un capitaine`,
      content: `Les rôles d'équipe sont Joueur, Capitaine et Directeur général. Pour nommer un capitaine, ouvrez Mon équipe, trouvez le joueur et changez son rôle pour Capitaine. Seuls les capitaines et les directeurs généraux peuvent modifier les détails de l'équipe; c'est donc un directeur général qui change les rôles.`,
    },
  },
  {
    slug: 'team-fees',
    category: 'teams',
    en: {
      title: 'Track team fees',
      content: `In My Team, the Fees section lets captains and general managers record, for each player and season, the amount owed and the amount paid. The balance is worked out for you. If a fee record already exists for that season, saving updates it instead of creating a second one.`,
    },
    fr: {
      title: `Suivre les frais d'équipe`,
      content: `Dans Mon équipe, la section Frais permet aux capitaines et aux directeurs généraux d'inscrire, pour chaque joueur et chaque saison, le montant dû et le montant payé. Le solde est calculé pour vous. Si un dossier de frais existe déjà pour cette saison, l'enregistrement le met à jour au lieu d'en créer un deuxième.`,
    },
  },

  // ----------------------------------------------------------- availability
  {
    slug: 'respond-game-availability',
    category: 'availability',
    en: {
      title: 'Respond to game availability',
      content: `On My Team, each upcoming game has three answers: Available, Can't make it, and Need spare. Choose one and add an optional note for your captain or general manager, then choose Save response. You can change your answer later. Team managers see how many players are available, unavailable or need a spare for each game.`,
    },
    fr: {
      title: `Répondre à sa disponibilité pour un match`,
      content: `Dans Mon équipe, chaque match à venir offre trois réponses : Disponible, Je ne peux pas y aller et Besoin d'un substitut. Choisissez-en une, ajoutez au besoin une note pour votre capitaine ou directeur général, puis choisissez Enregistrer la réponse. Vous pouvez changer votre réponse plus tard. Les gestionnaires d'équipe voient combien de joueurs sont disponibles, indisponibles ou ont besoin d'un substitut pour chaque match.`,
    },
  },
  {
    slug: 'notify-team-game',
    category: 'availability',
    en: {
      title: 'Ask the team for their availability',
      content: `Captains and general managers can choose Notify Team on an upcoming game in My Team. After you confirm, an availability message is sent to each team member by email, and by text to members who have a phone number. The result shows how many were sent, and players who were already notified for that game are skipped.`,
    },
    fr: {
      title: `Demander la disponibilité de l'équipe`,
      content: `Les capitaines et les directeurs généraux peuvent choisir Avertir l'équipe sur un match à venir dans Mon équipe. Après confirmation, un message de disponibilité est envoyé à chaque membre par courriel, et par texto aux membres qui ont un numéro de téléphone. Le résultat indique combien de messages ont été envoyés; les joueurs déjà avertis pour ce match sont ignorés.`,
    },
  },

  // --------------------------------------------------------------- requests
  {
    slug: 'need-a-spare',
    category: 'requests',
    en: {
      title: 'Need a spare',
      content: `If you cannot make a game, open My Team and choose Need spare on that game. A note is filled in for you ("I can't make it and need a spare."); edit it if you like and choose Save response. Your captain or general manager sees it in the Need spare count for the game and can post a team request to find a replacement.`,
    },
    fr: {
      title: `Besoin d'un substitut`,
      content: `Si vous ne pouvez pas jouer un match, ouvrez Mon équipe et choisissez Besoin d'un substitut sur ce match. Une note est préremplie; modifiez-la si vous le souhaitez, puis choisissez Enregistrer la réponse. Votre capitaine ou directeur général la voit dans le compte « Besoin d'un substitut » du match et peut publier une demande d'équipe pour trouver un remplaçant.`,
    },
  },
  {
    slug: 'create-spare-request',
    category: 'requests',
    en: {
      title: 'Post a team request for a spare',
      content: `To look for players, open Requests and choose + Team Request. Select your team (create it first in My Team if the list is empty), then enter the position needed, how many players, the date, the arena and its address, the pay if any, and notes. Once created, the request appears in the Requests list for players to see.`,
    },
    fr: {
      title: `Publier une demande d'équipe pour un substitut`,
      content: `Pour chercher des joueurs, ouvrez Demandes et choisissez + Demande d'équipe. Sélectionnez votre équipe (créez-la d'abord dans Mon équipe si la liste est vide), puis entrez la position recherchée, le nombre de joueurs, la date, l'aréna et son adresse, la rémunération s'il y a lieu, et des notes. Une fois créée, la demande apparaît dans la liste des demandes pour que les joueurs la voient.`,
    },
  },
  {
    slug: 'post-player-offer',
    category: 'requests',
    en: {
      title: 'Offer yourself as a spare player',
      content: `If you are a player looking for a team, open Requests and choose + Player Offer ("Post your availability"). Fill in the form and create the offer. It then shows in the Player Offers list, where teams looking for players can find it.`,
    },
    fr: {
      title: `Offrir vos services comme joueur substitut`,
      content: `Si vous êtes un joueur à la recherche d'une équipe, ouvrez Demandes et choisissez + Offre de joueur (« Publiez votre disponibilité »). Remplissez le formulaire et créez l'offre. Elle apparaît ensuite dans la liste des offres de joueurs, où les équipes à la recherche de joueurs peuvent la trouver.`,
    },
  },
  {
    slug: 'browse-requests',
    category: 'requests',
    en: {
      title: 'Browse and filter requests',
      content: `The Requests page lists team requests (teams looking for players) and player offers (players looking for a team). Use the filters to narrow the list. Choose a request to open its details.`,
    },
    fr: {
      title: `Parcourir et filtrer les demandes`,
      content: `La page Demandes liste les demandes d'équipe (des équipes à la recherche de joueurs) et les offres de joueurs (des joueurs à la recherche d'une équipe). Utilisez les filtres pour réduire la liste. Choisissez une demande pour en ouvrir le détail.`,
    },
  },

  // ----------------------------------------------------------------- leagues
  {
    slug: 'manage-league-arenas',
    category: 'leagues',
    en: {
      title: 'Manage league arenas',
      content: `Only a league manager can add arenas. Open the league, go to League arenas, and choose Add arena with the arena name and address. Add arenas first: when games are added to the league schedule, the arena is chosen from this list.`,
    },
    fr: {
      title: `Gérer les arénas d'une ligue`,
      content: `Seul un gestionnaire de ligue peut ajouter des arénas. Ouvrez la ligue, allez à Arénas de la ligue et choisissez Ajouter une aréna avec le nom et l'adresse de l'aréna. Ajoutez d'abord les arénas : lorsque des matchs sont ajoutés au calendrier de la ligue, l'aréna est choisie dans cette liste.`,
    },
  },
  {
    slug: 'add-league-game',
    category: 'leagues',
    en: {
      title: 'Add a game to a league',
      content: `A league manager, captain or general manager can add games for the teams they manage. Open the league and choose Add game. If no arenas show in the list, a league manager must add an arena first.`,
    },
    fr: {
      title: `Ajouter un match à une ligue`,
      content: `Un gestionnaire de ligue, un capitaine ou un directeur général peut ajouter des matchs pour les équipes qu'il gère. Ouvrez la ligue et choisissez Ajouter un match. Si aucune aréna n'apparaît dans la liste, un gestionnaire de ligue doit d'abord en ajouter une.`,
    },
  },

  // ------------------------------------------------------------ score sheets
  {
    slug: 'finalize-score-sheet',
    category: 'score-sheets',
    en: {
      title: 'Finalize a score sheet',
      content: `Open the game's score sheet, enter the score (period scores add up automatically to the final score) and, if you want season stats updated, the player lines. Then choose Finalize Game Result. Finalizing locks the score, and any saved player stats are added to the season stats. The sheet shows who finalized it.`,
    },
    fr: {
      title: `Finaliser une feuille de pointage`,
      content: `Ouvrez la feuille de pointage du match, entrez le pointage (les périodes s'additionnent automatiquement au pointage final) et, si vous voulez mettre à jour les statistiques de la saison, les lignes des joueurs. Choisissez ensuite Finaliser le résultat du match. La finalisation verrouille le pointage, et les statistiques de joueurs enregistrées s'ajoutent aux statistiques de la saison. La feuille indique qui l'a finalisée.`,
    },
  },

  // ------------------------------------------------------------- tournaments
  {
    slug: 'create-tournament',
    category: 'tournaments',
    en: {
      title: 'Create a tournament',
      content: `Open Tournaments and choose New Tournament. The name is required; you can also add a description, start and end dates and the rules. After you create it, open Manage to set up everything else: details, venues, teams, schedule, registrations, referees and volunteers. View public page shows what visitors see.`,
    },
    fr: {
      title: `Créer un tournoi`,
      content: `Ouvrez Tournois et choisissez Nouveau tournoi. Le nom est obligatoire; vous pouvez aussi ajouter une description, les dates de début et de fin et les règlements. Une fois le tournoi créé, ouvrez Gérer pour configurer le reste : détails, lieux, équipes, calendrier, inscriptions, arbitres et bénévoles. Voir la page publique montre ce que les visiteurs voient.`,
    },
  },
  {
    slug: 'tournament-details-registration',
    category: 'tournaments',
    en: {
      title: 'Tournament details and registration settings',
      content: `On the Manage page, the details form holds the description, rules, dates, contact information, the registration fee and the registration deadline. Registration can be Open, Waitlist or Closed. Only the tournament creator, a co-organizer or an admin can change these.`,
    },
    fr: {
      title: `Détails du tournoi et paramètres d'inscription`,
      content: `Sur la page Gérer, le formulaire de détails contient la description, les règlements, les dates, les coordonnées, les frais d'inscription et la date limite d'inscription. L'inscription peut être Ouverte, Liste d'attente ou Fermée. Seuls le créateur du tournoi, un coorganisateur ou un administrateur peuvent modifier ces éléments.`,
    },
  },
  {
    slug: 'tournament-teams-rosters',
    category: 'tournaments',
    en: {
      title: 'Add teams and rosters',
      content: `On the Manage page, use the Teams section to add a team with its name and division, then open its Roster to add players with a name, position and jersey number. Games can be linked to these teams, which keeps standings and rosters accurate. You can also load many teams and players at once with the spreadsheet import.`,
    },
    fr: {
      title: `Ajouter des équipes et des alignements`,
      content: `Sur la page Gérer, utilisez la section Équipes pour ajouter une équipe avec son nom et sa division, puis ouvrez son Alignement pour ajouter des joueurs avec un nom, une position et un numéro de chandail. Les matchs peuvent être liés à ces équipes, ce qui garde le classement et les alignements exacts. Vous pouvez aussi charger plusieurs équipes et joueurs d'un coup avec l'importation par feuille de calcul.`,
    },
  },
  {
    slug: 'tournament-schedule-games',
    category: 'tournaments',
    en: {
      title: 'Schedule games',
      content: `On the Manage page, use the game form: choose each team from the list or type a name, then set the date and time, game number, division, arena, notes and an optional livestream link. The stage is Round robin (counts in standings), Playoff, Exhibition, or Event (a ceremony, with no teams, so only a title). Use Edit or Remove on a game in the Schedule list to change it.`,
    },
    fr: {
      title: `Planifier des matchs`,
      content: `Sur la page Gérer, utilisez le formulaire de match : choisissez chaque équipe dans la liste ou tapez un nom, puis indiquez la date et l'heure, le numéro du match, la division, l'aréna, des notes et un lien de diffusion en direct facultatif. L'étape est Ronde préliminaire (compte au classement), Éliminatoires, Hors-concours ou Événement (une cérémonie, sans équipes, donc seulement un titre). Utilisez Modifier ou Retirer sur un match dans la liste du calendrier pour le changer.`,
    },
  },
  {
    slug: 'tournament-scoring',
    category: 'tournaments',
    en: {
      title: 'Enter scores and player stats',
      content: `In the Schedule list, choose Score on a game to enter the home and away scores and set the status to Scheduled, Live or Final. Choose Stats to enter goals, assists, penalty minutes and plus/minus for each rostered player; each line is saved on its own. If scoresheet scanning is set up, Scan scoresheet reads a photo of the paper sheet and pre-fills the score and stats for you to review. Nothing is saved until you press Save.`,
    },
    fr: {
      title: `Saisir les pointages et les statistiques`,
      content: `Dans la liste du calendrier, choisissez Pointage sur un match pour entrer les pointages local et visiteur et régler l'état à Prévu, En direct ou Final. Choisissez Statistiques pour entrer les buts, les passes, les minutes de pénalité et le +/- de chaque joueur de l'alignement; chaque ligne est enregistrée séparément. Si la lecture des feuilles de pointage est configurée, Numériser la feuille lit la photo de la feuille papier et préremplit le pointage et les statistiques pour que vous les vérifiiez. Rien n'est enregistré avant que vous appuyiez sur Enregistrer.`,
    },
  },
  {
    slug: 'tournament-registrations-payments',
    category: 'tournaments',
    en: {
      title: 'Team registrations and payments',
      content: `When registration is Open or Waitlist, teams register from the Register tab on the tournament's public page. You see each registration in the Registrations section with its status, Confirmed or Waitlisted, and can create a team from a registration so it is ready to schedule. To collect registration fees online, connect a Stripe account in the Payments section: fees then go directly to your own bank account.`,
    },
    fr: {
      title: `Inscriptions des équipes et paiements`,
      content: `Lorsque l'inscription est Ouverte ou Liste d'attente, les équipes s'inscrivent depuis l'onglet Inscription de la page publique du tournoi. Vous voyez chaque inscription dans la section Inscriptions avec son statut, Confirmée ou En attente, et pouvez créer une équipe à partir d'une inscription pour qu'elle soit prête à être planifiée. Pour percevoir les frais d'inscription en ligne, connectez un compte Stripe dans la section Paiements : les frais vont alors directement dans votre propre compte bancaire.`,
    },
  },
  {
    slug: 'tournament-brackets',
    category: 'tournaments',
    en: {
      title: 'Playoff brackets',
      content: `In Playoff Brackets on the Manage page, add teams first, then choose New bracket. Enter a bracket name and division, and click the teams in seed order (the first one clicked is the number 1 seed). Create the bracket, then use Schedule game on a match to put it on the schedule.`,
    },
    fr: {
      title: `Tableaux des éliminatoires`,
      content: `Dans Tableaux des éliminatoires sur la page Gérer, ajoutez d'abord les équipes, puis choisissez Nouveau tableau. Entrez un nom de tableau et une division, et cliquez sur les équipes selon l'ordre de classement (la première cliquée est la tête de série numéro 1). Créez le tableau, puis utilisez Planifier le match sur une rencontre pour l'ajouter au calendrier.`,
    },
  },
  {
    slug: 'tournament-referees',
    category: 'tournaments',
    en: {
      title: 'Referees',
      content: `In the Referees section on the Manage page, add each referee with a name, email and phone. Then, on a game in the Schedule list, choose Refs to assign referees to that game. The Refs button is disabled until at least one referee has been added.`,
    },
    fr: {
      title: `Arbitres`,
      content: `Dans la section Arbitres de la page Gérer, ajoutez chaque arbitre avec un nom, un courriel et un téléphone. Ensuite, sur un match de la liste du calendrier, choisissez Arbitres pour assigner des arbitres à ce match. Le bouton est désactivé tant qu'aucun arbitre n'a été ajouté.`,
    },
  },
  {
    slug: 'tournament-volunteers',
    category: 'tournaments',
    en: {
      title: 'Volunteer shifts',
      content: `In the Volunteers section on the Manage page, add shifts with a role, location, start and end time, capacity and description. People sign up from the Volunteer tab of the public page, and you can also add a name yourself. Use Preview the page to see what they see, and the grid and printable sheet for the day. The Volunteer tab can be hidden from the public until you are ready.`,
    },
    fr: {
      title: `Quarts de bénévoles`,
      content: `Dans la section Bénévoles de la page Gérer, ajoutez des quarts avec un rôle, un lieu, une heure de début et de fin, une capacité et une description. Les gens s'inscrivent depuis l'onglet Bénévoles de la page publique, et vous pouvez aussi ajouter un nom vous-même. Utilisez Aperçu de la page pour voir ce qu'ils voient, ainsi que la grille et la feuille imprimable pour la journée. L'onglet Bénévoles peut être caché au public jusqu'à ce que vous soyez prêt.`,
    },
  },
  {
    slug: 'tournament-public-page',
    category: 'tournaments',
    en: {
      title: 'The public tournament page',
      content: `Visitors open the tournament page without an account. Its tabs include Schedule, Standings, Teams, Bracket, Leaders, Rules, Info, Volunteer, Sponsors and Register. Visitors can search games, filter by division and add their team's games to their calendar. On the Manage page, the QR button on a game shows a QR code that links straight to that game on this page.`,
    },
    fr: {
      title: `La page publique du tournoi`,
      content: `Les visiteurs ouvrent la page du tournoi sans compte. Ses onglets comprennent Calendrier, Classement, Équipes, Tableau, Meneurs, Règlements, Info, Bénévoles, Commanditaires et Inscription. Les visiteurs peuvent chercher des matchs, filtrer par division et ajouter les matchs de leur équipe à leur calendrier. Sur la page Gérer, le bouton QR d'un match affiche un code QR qui mène directement à ce match sur cette page.`,
    },
  },
  {
    slug: 'tournament-co-organizers',
    category: 'tournaments',
    en: {
      title: 'Co-organizers and the change log',
      content: `The tournament creator can add co-organizers in the Co-organizers section by entering the email of their HockeySpare account. Co-organizers can manage everything except inviting or removing other co-organizers. The owner-only Audit log lists the changes made to the tournament.`,
    },
    fr: {
      title: `Coorganisateurs et journal des modifications`,
      content: `Le créateur du tournoi peut ajouter des coorganisateurs dans la section Coorganisateurs en entrant le courriel de leur compte HockeySpare. Les coorganisateurs peuvent tout gérer, sauf inviter ou retirer d'autres coorganisateurs. Le journal d'audit, réservé au propriétaire, liste les modifications faites au tournoi.`,
    },
  },
  {
    slug: 'tournament-reports',
    category: 'tournaments',
    en: {
      title: 'Export tournament data',
      content: `In Reports & exports on the Manage page, download CSV files of registrations, teams and payments. The files open directly in Excel or Google Sheets.`,
    },
    fr: {
      title: `Exporter les données du tournoi`,
      content: `Dans Rapports et exportations sur la page Gérer, téléchargez des fichiers CSV des inscriptions, des équipes et des paiements. Les fichiers s'ouvrent directement dans Excel ou Google Sheets.`,
    },
  },
  {
    slug: 'import-tournament-spreadsheet',
    category: 'tournaments',
    en: {
      title: 'Import a tournament from a spreadsheet',
      content: `Organizers can load venues, teams, players and games from a spreadsheet instead of typing them in. On the Manage page, find Import from a spreadsheet and choose Download template. Fill in the Venues, Teams, Players and Games sheets (and the Tournament sheet for the description, dates, contact and fee) in Excel, Google Sheets or Numbers, keeping the sheet names and column headings. Team names on the Players and Games sheets must match the Teams sheet. Dates look like 2026-12-20 and times like 14:30, in the arena's local time. Save as .xlsx, choose the file on the Manage page and review the preview. If any row has a problem, nothing is imported and each problem is listed with its sheet and row number; fix them and choose the file again. When the preview is clean, choose Import. Importing again is safe: anything already in the tournament is skipped.`,
    },
    fr: {
      title: `Importer un tournoi depuis une feuille de calcul`,
      content: `Les organisateurs peuvent charger des lieux, des équipes, des joueurs et des matchs depuis une feuille de calcul au lieu de les saisir. Sur la page Gérer, trouvez Importer depuis une feuille de calcul et choisissez Télécharger le modèle. Remplissez les feuilles Venues, Teams, Players et Games (et la feuille Tournament pour la description, les dates, le contact et les frais) dans Excel, Google Sheets ou Numbers, en gardant les noms de feuille et les titres de colonne. Les noms d'équipe des feuilles Players et Games doivent correspondre à la feuille Teams. Les dates ressemblent à 2026-12-20 et les heures à 14:30, à l'heure locale de l'aréna. Enregistrez en .xlsx, choisissez le fichier sur la page Gérer et vérifiez l'aperçu. Si une ligne comporte un problème, rien n'est importé et chaque problème est indiqué avec sa feuille et son numéro de ligne; corrigez-les et choisissez à nouveau le fichier. Quand l'aperçu est propre, choisissez Importer. Réimporter est sans risque : ce qui est déjà dans le tournoi est ignoré.`,
    },
  },
  {
    slug: 'league-public-page',
    category: 'leagues',
    en: {
      title: 'Share your league on a public page',
      content: `League managers can give their league a public page that anyone with the link can open, without an account. On the league page, find Public page and tick Show this league on a public page. Copy the link and share it with players, parents and fans. The page shows the standings, upcoming games, recent results and scoring leaders, and updates as results are entered. Emails, phone numbers and rosters are never shown. Untick the box at any time and the link stops working.`,
    },
    fr: {
      title: `Partager votre ligue sur une page publique`,
      content: `Les gestionnaires de ligue peuvent donner à leur ligue une page publique que toute personne ayant le lien peut ouvrir, sans compte. Sur la page de la ligue, trouvez Page publique et cochez Afficher cette ligue sur une page publique. Copiez le lien et partagez-le avec les joueurs, les parents et les partisans. La page affiche le classement, les prochains matchs, les résultats récents et les meneurs au pointage, et se met à jour à mesure que les résultats sont saisis. Les courriels, numéros de téléphone et alignements ne sont jamais affichés. Décochez la case à tout moment et le lien cesse de fonctionner.`,
    },
  },
  {
    slug: 'league-announcements',
    category: 'leagues',
    en: {
      title: 'Post announcements to your league',
      content: `League managers can post announcements from the league page, in the Announcements box. Write a title and a message, then choose Post. Tick Pin to the top to keep a post above newer ones. By default everyone in the league (league members and team members) gets an in-app notification; tick Also send by email to email everyone who has an address on file, including players who were invited but have not signed up yet. You are never notified of your own post. Everyone in the league can read the announcements on the league page. If the league has a public page, the latest announcements appear there too, so only post what you are happy for anyone with the link to read. You can pin, unpin or delete a post at any time.`,
    },
    fr: {
      title: `Publier des annonces pour votre ligue`,
      content: `Les gestionnaires de ligue peuvent publier des annonces depuis la page de la ligue, dans la boîte Annonces. Écrivez un titre et un message, puis choisissez Publier. Cochez Épingler en haut pour garder une annonce au-dessus des plus récentes. Par défaut, toutes les personnes de la ligue (membres de la ligue et membres d'équipe) reçoivent une notification dans l'application; cochez Envoyer aussi par courriel pour écrire à toutes celles qui ont une adresse au dossier, y compris les joueurs invités qui ne se sont pas encore inscrits. Vous ne recevez jamais de notification pour votre propre annonce. Toutes les personnes de la ligue peuvent lire les annonces sur la page de la ligue. Si la ligue a une page publique, les dernières annonces y apparaissent aussi; ne publiez donc que ce que vous acceptez de laisser lire à quiconque a le lien. Vous pouvez épingler, désépingler ou supprimer une annonce à tout moment.`,
    },
  },
  {
    slug: 'league-suspensions',
    category: 'leagues',
    en: {
      title: 'Suspend a player in your league',
      content: `League managers can record suspensions from the league page, in the Suspensions box. Choose the player, write a reason, then choose how long: for a number of games, until a day, or until you lift it. A games suspension counts the games the player's team finishes in the league from the start date; only games with a finalized scoresheet count. A suspended player is not asked to fill in when a regular teammate cannot play, and the scoresheet shows a Suspended tag and a warning if they are on it, so check the lineup before you finalize. Lift a suspension to end it early; it stays in the list as a record. Delete it only to fix a mistake. Only league managers can see suspensions, and players are not told.`,
    },
    fr: {
      title: `Suspendre un joueur de votre ligue`,
      content: `Les gestionnaires de ligue peuvent inscrire des suspensions depuis la page de la ligue, dans la boîte Suspensions. Choisissez le joueur, écrivez un motif, puis choisissez la durée : un nombre de matchs, jusqu'à une date, ou jusqu'à ce que vous la leviez. Une suspension en matchs compte les matchs que l'équipe du joueur termine dans la ligue à partir de la date de début; seuls les matchs dont la feuille de pointage est finalisée comptent. Un joueur suspendu n'est pas sollicité quand un coéquipier régulier ne peut pas jouer, et la feuille de pointage affiche une étiquette Suspendu et un avertissement s'il y figure; vérifiez donc l'alignement avant de finaliser. Levez une suspension pour y mettre fin plus tôt; elle reste dans la liste comme trace. Ne la supprimez que pour corriger une erreur. Seuls les gestionnaires de ligue voient les suspensions, et les joueurs n'en sont pas avisés.`,
    },
  },
  {
    slug: 'game-lineup',
    category: 'teams',
    en: {
      title: 'Confirm your lineup for a game',
      content: `Captains and general managers choose who plays on the My Team page, in the Lineup box under each game. The box lists your players and spares with their reply (Available, Unavailable, Needs a spare, or No reply). Tick the players who will play, or choose Pick everyone available, then choose Confirm lineup. Confirming tells each player with the app on that they are in. Until you confirm, the lineup is a draft that only managers can see. After you confirm, players on your team can see who is in. If you change a confirmed lineup, only the players added or removed are told. Choose Reopen to turn it back into a draft without telling anyone. A suspended player cannot be picked, and a lineup closes when the game's scoresheet is finalized. League managers can also set a team's lineup. On the scoresheet, a player who is not in their team's confirmed lineup gets a Not in lineup tag and a warning, so the timekeeper can check before finalizing.`,
    },
    fr: {
      title: `Confirmer votre alignement pour un match`,
      content: `Les capitaines et les directeurs généraux choisissent qui joue sur la page Mon équipe, dans la boîte Alignement sous chaque match. La boîte liste vos joueurs et substituts avec leur réponse (Disponible, Indisponible, Cherche un substitut ou Aucune réponse). Cochez les joueurs qui joueront, ou choisissez Choisir tous les disponibles, puis Confirmer l'alignement. La confirmation avertit chaque joueur qui a l'application de son inclusion. Tant que vous ne confirmez pas, l'alignement est un brouillon que seuls les gestionnaires voient. Après la confirmation, les joueurs de votre équipe voient qui est inclus. Si vous modifiez un alignement confirmé, seuls les joueurs ajoutés ou retirés sont avertis. Choisissez Rouvrir pour le remettre en brouillon sans avertir personne. Un joueur suspendu ne peut pas être choisi, et l'alignement se ferme quand la feuille de pointage du match est finalisée. Les gestionnaires de ligue peuvent aussi définir l'alignement d'une équipe. Sur la feuille de pointage, un joueur absent de l'alignement confirmé de son équipe reçoit une étiquette Absent de l'alignement et un avertissement, pour que le marqueur vérifie avant de finaliser.`,
    },
  },
  {
    slug: 'league-registration-setup',
    category: 'leagues',
    en: {
      title: 'Set up team registration for your league',
      content: `League managers set up sign-up on the league page, in the Team registration box. First choose Connect Stripe and finish Stripe's steps; payments go straight to your league's own Stripe account, not to HockeySpare. When you come back the box says Connected. Then enter the season fee, the deposit and the due dates of the two instalments. The balance after the deposit is split in two equal halves; to change that, type the first instalment amount and the rest goes to the second. Add the waiver text that captains will accept. Optionally set a team limit. You can only turn on Sign-up is open once Stripe is connected and the fee, deposit, dates and waiver are filled in; the box lists what is still missing. The deposit is refundable. Discount codes lower the season fee: choose a percent or an amount, and optionally an end date and a limit on how many times it can be used. You can turn a code off or delete it at any time. Once sign-up is open, the box shows a link to share with captains, and below it the teams that have signed up and what each has paid. If a team pays you by cash or e-transfer, choose Mark paid next to that payment. To cancel a team, choose Cancel registration; you can refund the deposit to the card it was paid with. The team leaves the league and the spot is free again, but instalments already paid are not refunded here. Captains get a reminder a few days before each instalment is due.`,
    },
    fr: {
      title: `Configurer l'inscription des équipes pour votre ligue`,
      content: `Les gestionnaires de ligue configurent l'inscription sur la page de la ligue, dans la boîte Inscription des équipes. Choisissez d'abord Connecter Stripe et suivez les étapes de Stripe; les paiements vont directement au compte Stripe de votre ligue, pas à HockeySpare. À votre retour, la boîte indique Connecté. Entrez ensuite les frais de la saison, le dépôt et les échéances des deux versements. Le solde après le dépôt est divisé en deux moitiés égales; pour changer cela, entrez le montant du premier versement et le reste va au second. Ajoutez le texte de la décharge que les capitaines accepteront. Vous pouvez aussi fixer une limite d'équipes. Vous ne pouvez activer Les inscriptions sont ouvertes qu'une fois Stripe connecté et les frais, le dépôt, les dates et la décharge remplis; la boîte liste ce qui manque. Le dépôt est remboursable. Les codes de rabais réduisent les frais de la saison : choisissez un pourcentage ou un montant, et au besoin une date de fin et une limite d'utilisations. Vous pouvez désactiver ou supprimer un code en tout temps. Une fois les inscriptions ouvertes, la boîte affiche un lien à partager avec les capitaines, puis les équipes inscrites et ce que chacune a payé. Si une équipe vous paie en argent comptant ou par virement, choisissez Marquer payé à côté du paiement. Pour annuler une équipe, choisissez Annuler l'inscription; vous pouvez rembourser le dépôt sur la carte utilisée. L'équipe quitte la ligue et la place est libérée, mais les versements déjà payés ne sont pas remboursés ici. Les capitaines reçoivent un rappel quelques jours avant chaque échéance.`,
    },
  },
  {
    slug: 'sign-team-up-for-league',
    category: 'leagues',
    en: {
      title: 'Sign your team up for a league',
      content: `Open the sign-up link your league gave you. You need to be the captain or general manager of a team that is not in a league yet. Pick the team, enter your name, email and phone, and an emergency contact. Add a discount code if you have one and choose Apply to see the new total. Read the waiver, tick the box and choose Sign up. The page then shows your payments: a deposit that holds your spot, and two instalments with due dates. Choose Pay next to the deposit to pay by card on Stripe. When you come back the deposit shows Paid and your team joins the league. The instalments can be paid once the deposit is paid, in any order before their due dates. Payments go straight to the league's own Stripe account. The deposit is refundable by the league.`,
    },
    fr: {
      title: `Inscrire votre équipe à une ligue`,
      content: `Ouvrez le lien d'inscription que votre ligue vous a donné. Vous devez être capitaine ou directeur général d'une équipe qui n'est pas encore dans une ligue. Choisissez l'équipe, entrez votre nom, votre courriel et votre téléphone, ainsi qu'un contact d'urgence. Ajoutez un code de rabais si vous en avez un et choisissez Appliquer pour voir le nouveau total. Lisez la décharge, cochez la case et choisissez S'inscrire. La page affiche alors vos paiements : un dépôt qui réserve votre place et deux versements avec leurs échéances. Choisissez Payer à côté du dépôt pour payer par carte avec Stripe. À votre retour, le dépôt indique Payé et votre équipe se joint à la ligue. Les versements peuvent être payés une fois le dépôt payé, avant leurs échéances. Les paiements vont directement au compte Stripe de la ligue. Le dépôt est remboursable par la ligue.`,
    },
  },
  {
    slug: 'confirm-your-league-waiver',
    category: 'leagues',
    en: {
      title: 'Confirm your league waiver and emergency contact',
      content: `When your team is in a league, each player confirms the league waiver and gives an emergency contact. Open the link your league or captain sent you (it ends in /player-waiver) or the notice in your inbox in the app. You need to be on your team's roster with your own HockeySpare account. Read the waiver, enter an emergency contact's name and phone, tick the box and choose Accept and save. You can come back and choose Update to change your emergency contact. If the league changes its waiver, you will be asked to accept it again. League managers can see who has confirmed and send a reminder to the others.`,
    },
    fr: {
      title: `Confirmer la décharge de la ligue et votre contact d'urgence`,
      content: `Lorsque votre équipe est dans une ligue, chaque joueur confirme la décharge de la ligue et donne un contact d'urgence. Ouvrez le lien que votre ligue ou votre capitaine vous a envoyé (il se termine par /player-waiver) ou l'avis dans votre boîte de réception de l'application. Vous devez faire partie de la liste de votre équipe avec votre propre compte HockeySpare. Lisez la décharge, entrez le nom et le téléphone d'un contact d'urgence, cochez la case et choisissez Accepter et enregistrer. Vous pouvez revenir et choisir Mettre à jour pour changer votre contact d'urgence. Si la ligue modifie sa décharge, on vous demandera de l'accepter de nouveau. Les gestionnaires de ligue voient qui a confirmé et peuvent envoyer un rappel aux autres.`,
    },
  },
  {
    slug: 'league-qualifications',
    category: 'leagues',
    en: {
      title: 'Track qualifications for players and officials',
      content: `League managers can track certifications such as a concussion course or Referee Level 1. On the league page, find Qualifications. Add a qualification and choose whether it is for players or officials. For a player qualification you can tick Required: a player who does not hold a valid copy gets a warning in the lineup picker, but can still be picked. Officials (referees and others) are added in the same box with a name, a role and an optional email. To record one, choose Record in the person's row, enter the date it was granted, the date it expires (leave it empty if it never expires) and an optional note, and save. A qualification is shown as Valid, Expiring soon (30 days or less), Expired or Missing, and it stays valid through the end of its expiry day. People are reminded once, 30 days before it expires: players with an account get a notice in the app (and an email if they chose email notices), and officials get an email if you gave one. Players can see their own list at /leagues/(league id)/qualifications. Managers record the dates, so players should tell their league manager when they renew.`,
    },
    fr: {
      title: `Suivre les qualifications des joueurs et des officiels`,
      content: `Les gestionnaires de ligue peuvent suivre des certifications comme un cours sur les commotions cérébrales ou arbitre niveau 1. Sur la page de la ligue, trouvez Qualifications. Ajoutez une qualification et choisissez si elle s'applique aux joueurs ou aux officiels. Pour une qualification de joueur, vous pouvez cocher Obligatoire : un joueur qui n'en détient pas une valide reçoit un avertissement dans le choix de l'alignement, mais peut tout de même être choisi. Les officiels (arbitres et autres) sont ajoutés dans la même boîte avec un nom, un rôle et un courriel facultatif. Pour en inscrire une, choisissez Inscrire dans la ligne de la personne, entrez la date d'obtention, la date d'expiration (laissez vide si elle n'expire jamais) et une note facultative, puis enregistrez. Une qualification est Valide, Expire bientôt (30 jours ou moins), Expirée ou Manquante, et elle reste valide jusqu'à la fin de sa journée d'expiration. Les personnes sont avisées une seule fois, 30 jours avant l'expiration : les joueurs avec un compte reçoivent un avis dans l'application (et un courriel s'ils ont choisi les avis par courriel), et les officiels reçoivent un courriel si vous en avez donné un. Les joueurs peuvent voir leur propre liste à /leagues/(id de la ligue)/qualifications. Ce sont les gestionnaires qui inscrivent les dates; les joueurs doivent donc aviser leur gestionnaire de ligue quand ils renouvellent une qualification.`,
    },
  },
  {
    slug: 'install-app-and-push',
    category: 'requests',
    en: {
      title: 'Install the app and turn on push notifications',
      content: `Open the account menu and choose App and notifications. To install HockeySpare, press Install app if you see it (Chrome, Edge and Android). On an iPhone or iPad, tap the Share button in Safari and choose Add to Home Screen. To get notices as alerts on a device, turn on the push switch. Your browser asks for permission, and you can press Send a test to check it. Push is set up per device, so turn it on again on each phone or computer. You get the same notices you see in the app, such as spare requests, game reminders and lineups. On iPhone, push only works once the app has been added to the Home Screen. If notifications are blocked, allow them for the site in your browser settings and reload. While you are offline, a banner appears and recently opened pages still show what was saved.`,
    },
    fr: {
      title: `Installer l'application et activer les notifications push`,
      content: `Ouvrez le menu du compte et choisissez Application et notifications. Pour installer HockeySpare, appuyez sur Installer l'application si le bouton s'affiche (Chrome, Edge et Android). Sur un iPhone ou un iPad, touchez le bouton Partager dans Safari et choisissez Sur l'écran d'accueil. Pour recevoir les avis sous forme d'alertes sur un appareil, activez l'interrupteur des notifications push. Votre navigateur demande la permission, et vous pouvez appuyer sur Envoyer un test pour vérifier. Les notifications push se configurent par appareil : activez-les de nouveau sur chaque téléphone ou ordinateur. Vous recevez les mêmes avis que dans l'application : demandes de remplaçants, rappels de match, formations. Sur iPhone, les notifications push ne fonctionnent qu'une fois l'application ajoutée à l'écran d'accueil. Si les notifications sont bloquées, autorisez-les pour le site dans les paramètres du navigateur et rechargez. Hors ligne, une bannière s'affiche et les pages ouvertes récemment montrent ce qui a été enregistré.`,
    },
  },
  {
    slug: 'import-league-spreadsheet',
    category: 'leagues',
    en: {
      title: 'Import a league from a spreadsheet',
      content: `League managers can load arenas, teams, players, games, past results and player stats from a spreadsheet. On the league page, find Import from a spreadsheet and choose Download template. Fill in the Arenas, Teams, Players, Games, Results and Player stats sheets in Excel, Google Sheets or Numbers, keeping the sheet names and column headings. Teams already in the league are matched by name; new teams go on the Teams sheet. Every player needs an email, and a player whose email matches an existing account is linked to it. For a game that was already played, list it on Games, its final score on Results (period scores are optional but must add up), and one row per player per game on Player stats. Player stats need a Results row for the same game, and the league must have a season set. Dates look like 2026-12-20 and times like 19:30, in the arena's local time. Save as .xlsx, choose the file and review the preview. Invitation emails are only sent if you tick the box, and it starts unticked. If any row has a problem, nothing is imported and each problem is listed with its sheet and row number. Importing again is safe: anything already in the league is skipped, and a game that already has a result is never changed.`,
    },
    fr: {
      title: `Importer une ligue depuis une feuille de calcul`,
      content: `Les gestionnaires de ligue peuvent charger des arénas, des équipes, des joueurs, des matchs, des résultats passés et des statistiques de joueurs depuis une feuille de calcul. Sur la page de la ligue, trouvez Importer depuis une feuille de calcul et choisissez Télécharger le modèle. Remplissez les feuilles Arenas, Teams, Players, Games, Results et Player stats dans Excel, Google Sheets ou Numbers, en gardant les noms de feuille et les titres de colonne. Les équipes déjà dans la ligue sont reconnues par leur nom; les nouvelles équipes vont dans la feuille Teams. Chaque joueur doit avoir un courriel, et un joueur dont le courriel correspond à un compte existant y est relié. Pour un match déjà joué, inscrivez-le dans Games, son pointage final dans Results (les pointages par période sont facultatifs, mais doivent totaliser le pointage final) et une ligne par joueur et par match dans Player stats. Les statistiques exigent une ligne Results pour le même match, et la ligue doit avoir une saison définie. Les dates ressemblent à 2026-12-20 et les heures à 19:30, à l'heure locale de l'aréna. Enregistrez en .xlsx, choisissez le fichier et vérifiez l'aperçu. Les courriels d'invitation ne sont envoyés que si vous cochez la case, qui est décochée au départ. Si une ligne comporte un problème, rien n'est importé et chaque problème est indiqué avec sa feuille et son numéro de ligne. Réimporter est sans risque : ce qui est déjà dans la ligue est ignoré, et un match qui a déjà un résultat n'est jamais modifié.`,
    },
  },
];

/** Articles in one language, in display order. */
export function helpArticlesFor(lang: HelpLang): HelpArticleView[] {
  return HELP_ARTICLES.map((a) => ({ slug: a.slug, category: a.category, ...a[lang] }));
}

/** Row key in the database: English keeps the plain slug, French gets a suffix. */
export function helpRowSlug(slug: string, lang: HelpLang): string {
  return lang === 'fr' ? `${slug}:fr` : slug;
}

export function isFrenchRow(slug: string): boolean {
  return slug.endsWith(':fr');
}

/** Every article in both languages, as rows for the assistant's search index. */
export const HOCKEYSPARE_HELP_ARTICLES = (['en', 'fr'] as const).flatMap((lang) =>
  helpArticlesFor(lang).map((a) => ({ ...a, slug: helpRowSlug(a.slug, lang) })),
);
