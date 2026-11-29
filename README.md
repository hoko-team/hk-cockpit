# hk-socle

Le plugin de base de Hoko. Il s'installe avant les plugins métier et porte ce
qu'ils ont en commun : la connexion au cockpit, les gestes du quotidien à travers
lui, et ceux qui ne dépendent d'aucun métier.

Il réunit depuis la version 0.2.0 l'ancien plugin de poste `hk-cockpit`, qui
vivait dans le dépôt du cockpit : ses quatre gestes, sa posture et son mod. Une
seule déclaration du serveur, une seule marketplace pour l'équipe.

| Ce qu'il porte | Rôle |
| --- | --- |
| `.mcp.json` | La déclaration du serveur MCP `cockpit`. C'est le seul endroit, dans toute la marketplace, où son adresse est écrite |
| `/hk-socle:hk-onboard` | Qui vous êtes, ce que vous pouvez voir, la méthode de l'organisation. À lancer en arrivant |
| `/hk-socle:hk-brief` | Se mettre au fait d'une portée avant d'y travailler : état, journal récent, livrables |
| `/hk-socle:hk-journal` | Consigner une observation dans le journal d'une portée |
| `/hk-socle:hk-livrable` | Produire un livrable et le déposer pour relecture |
| `/hk-socle:hk-relecture-livrable` | Retire d'un livrable les tournures qui sonnent générées par IA, sans toucher au fond. Avec l'argument `consignes`, charge les consignes de rédaction à lire avant d'écrire |
| `/hk-socle:hk-envoyer-slack` | Envoie un document ou un message à une personne ou un canal Slack, après contrôle d'anonymisation |
| `/hk-socle:hk-interroger-plan` | Interroge sans relâche sur un plan ou une conception, une question à la fois, jusqu'à une compréhension partagée |
| `hooks/` (le mod) | Temps de la semaine en ligne de statut, `/temps`, `/charge`, `/mission`, rappel de déclaration, propositions de temps du travail avec l'agent, garde-fous sur les écritures de l'agent (temps, assignation, relevé mensuel) |
| `POSTURE.md` | Comment se comporter avec l'outil, lu par les quatre gestes du cockpit. Rien sur l'organisation |

## Installer

Pour l'équipe, qui a accès au GitHub de Hoko :

```bash
claude plugin marketplace add hoko-team/hoko-plugins
claude plugin install hk-socle@hoko
```

Puis les plugins de votre métier : `hk-mission@hoko` pour les missions,
`hk-commercial@hoko` pour l'avant-vente, `hk-formation@hoko` pour les formations.
Ils passent tous par le serveur que ce plugin déclare, et aucun ne le redéclare :
un poste n'a qu'une connexion au cockpit, quel que soit le nombre de plugins.

Pour une personne invitée au cockpit sans accès au GitHub de Hoko (freelance,
alternant) : le même plugin est publié dans un miroir public, sans ses tests ni
ses évaluations.

```bash
claude plugin marketplace add hoko-team/hk-cockpit
claude plugin install hk-socle@hk-cockpit
```

N'installez pas les deux : vous auriez deux connexions au même serveur. Un poste
qui a encore l'ancien `hk-cockpit` le désinstalle d'abord (`claude plugin
uninstall hk-cockpit`).

Redémarrez Claude Code, puis vérifiez :

```bash
claude plugin details hk-socle
```

L'inventaire doit annoncer sept skills, un module de hooks et un serveur MCP
nommé `cockpit`.

## S'authentifier, une fois

Dans Claude Code, tapez `/mcp`, choisissez `cockpit`, puis l'authentification.
Un navigateur s'ouvre, vous vous connectez avec le compte de votre invitation, un
écran de consentement dit ce que l'agent pourra faire, vous acceptez.

Aucun jeton ne transite par un fichier de configuration. Hors session, et
`--no-browser` sur une machine sans navigateur :

```bash
claude mcp login cockpit
claude mcp login cockpit --no-browser
claude mcp logout cockpit
```

Puis `/hk-socle:hk-onboard` : votre nom, votre organisation, vos portées avec le
rang atteint sur chacune, et la méthode de l'organisation. Si la liste de vos
portées revient vide, l'installation est réussie et il vous manque une
autorisation : demandez-la à un administrateur du cockpit.

`hk-brief`, `hk-journal` et `hk-livrable` prennent le nom d'une portée en
argument, sous la forme `domain:slug` ou `project:slug`, ou la demandent à partir
de vos portées réelles.

## Ce que l'écriture fait vraiment

Les outils qui écrivent (`append_journal`, `write_document`, `edit_document` et
`propose_deliverable`) parlent à un dépôt versionné que vous n'avez pas sous les
yeux et sur lequel vous n'avez aucun droit direct. Trois choses à savoir avant
d'écrire quoi que ce soit.

**Vous ne choisissez pas entre écrire et proposer.** Le serveur tranche sur votre
rang dans la portée visée : au rang `lead`, l'écriture part directement ; en
dessous, elle se dépose en proposition à relire. Aucun argument ne permet de
contourner cela, et c'est le but.

**Un livrable passe toujours par une proposition.** `propose_deliverable` dépose,
quel que soit votre rang. Il ne publie pas, ne notifie personne, ne clôt rien : ce
qui est destiné à un client attend une validation nominative depuis le cockpit.

**Une retouche ne réécrit pas le document.** `edit_document` remplace des passages
exacts, chacun devant apparaître une seule fois, sans renvoyer le contenu complet.
Passez la `version` que `read_document` vous a rendue en `base_version`, ici comme
avec `write_document` : si quelqu'un a modifié le document entre-temps, l'écriture
est refusée en `GIT_BASE_VERSION_STALE` au lieu d'effacer sa modification.
Relisez, puis réappliquez.

**Une écriture déposée est nommée.** Une proposition ouvre une branche dont le nom
porte l'auteur, la portée et l'identifiant de la proposition. Le serveur vous rend
ce nom et le numéro de la demande de fusion : c'est ce que vous citez quand vous
demandez une relecture.

## Piloter une mission

Au-delà des quatre gestes, votre agent suit et fait avancer les missions de vos
projets, sans que vous ouvriez l'écran. Il appelle directement ces outils, sous
votre identité :

| Outil            | Ce qu'il fait                                                                            |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `list_steps`     | L'état d'une mission : chaque étape avec sa clé, chaque prérequis avec sa règle          |
| `advance_step`   | Changer le statut d'une étape, cocher son critère de sortie, déposer un artefact         |
| `update_step`    | Assigner une étape, la bloquer avec un motif ou lever son blocage, saisir ses dates      |
| `add_step`       | Signaler un imprévu que le playbook ne prévoit pas, ou ajouter une session de plus       |
| `update_mission` | Cocher un prérequis bloquant, clore une mission. Responsable seulement                   |
| `manage_contact` | Ajouter ou corriger un contact côté client, en prénom et initiale. Responsable seulement |
| `get_workload`   | La charge par personne, les collisions et les étapes à staffer, ou le brief de renfort   |

**Vous désignez par le nom.** Une étape par sa clé, telle que `list_steps` la
montre (« questionnaire », « sessions#2 »). Une personne par son libellé, prénom
et initiale du nom, ou par son seul prénom s'il n'y en a qu'un sur le projet. Un
contact externe par son nom, et « personne » pour ne confier l'étape à personne.
Un nom qui ne désigne personne, ou plusieurs, est refusé avec la liste des
candidats, et rien n'est écrit.

**Bloquer son étape ne demande pas d'être responsable.** Si vous butez sur un
obstacle, dites-le à votre agent : il bloque l'étape avec le motif et la
personne qui doit le lever. Un imprévu, comme un dépôt public avec des secrets
en clair, se signale de même, en étape hors playbook.

## Déclarer son temps

Votre agent déclare aussi le temps que vous passez, en votre nom et seulement le
vôtre, là où vous travaillez déjà :

| Outil           | Ce qu'il fait                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------- |
| `log_time`      | Déclarer une durée sur une portée, un jour, et facultativement une étape, avec une note       |
| `update_time`   | Corriger la durée, le jour ou la note d'une de vos entrées, ou la supprimer                   |
| `get_timesheet` | Votre semaine ou votre mois ; pour le responsable d'un projet, le réel de sa mission au prévu |
| `submit_timesheet` | Envoyer votre mois (le précédent par défaut) à la validation : ses temps se verrouillent    |
| `review_timesheet` | Pour un owner : les mois envoyés en attente, puis approuver, ou refuser avec un motif       |
| `propose_time`  | Déposer du temps détecté en propositions, que vous confirmez ou écartez dans Mon temps        |

**Dites-le comme vous le diriez.** « 2h30 sur le questionnaire hier » suffit : la
durée s'écrit « 2h30 », « 2.5h », « 150m » ou « 0.5d », arrondie au quart d'heure
supérieur, et le jour « hier », « lundi » ou une date. La réponse rend la date
absolue, la durée enregistrée, l'arrondi s'il y en a eu un, et le total du jour :
relisez-les avant de passer à autre chose.

**L'étape ne se devine pas.** Sans étape et avec une seule mission en cours sur le
projet, le temps se rattache à la mission ; sinon, à la seule portée. Une note
nomme une personne en prénom et initiale du nom : un nom complet connu y est
ramené à cette forme avant d'être enregistré.

**Du temps détecté, jamais déclaré seul.** Le mod propose au cockpit le temps
passé à travailler avec l'agent (voir plus bas), et `propose_time` peut aussi
déposer vos rendez-vous, lus dans l'agenda que votre agent connaît déjà. Une
proposition n'est pas du temps : elle attend dans Mon temps, rubrique « À
confirmer », que vous la confirmiez (avec la durée et la portée affichées, que
vous pouvez corriger) ou que vous l'écartiez. Sa portée vient de la session,
d'un lien que vos confirmations ont appris (ce dépôt va avec tel projet), ou du
nom du projet lu dans le dépôt ou le titre ; sinon, vous la choisissez. Une
proposition ne se lit que par vous.

**Personne ne voit votre temps, sauf vous, le responsable de la portée et les
fondateurs.** Un responsable qui consulte le temps de sa mission laisse une trace
au journal d'accès. Une entrée soumise ne se corrige plus, et la soumission d'un
mois reste un geste à l'écran : un agent ne la fait jamais.

## Voir son temps et sa charge pendant qu'on travaille

Le plugin porte un mod Claude Code (`hooks/`) qui affiche une version simplifiée
de vos écrans de pilotage. Rien à configurer : tout part du serveur, sous votre
identité. Il tourne partout où tourne Claude Code (terminal, onglet Code de
l'application de bureau, VS Code), chaque surface dessinant à sa manière ; il
ne tourne pas dans une conversation Claude ordinaire, qui ne voit que le
connecteur.

Le mod reconnaît le serveur sous chacun des noms où il peut être branché : par
ce plugin, par une configuration manuelle nommée `cockpit`, ou par un connecteur
ajouté sur claude.ai dont le nom finit par « Cockpit ».

| Où                        | Ce qui s'affiche                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| La ligne de statut        | Votre temps de la semaine et les jours ouvrés sans déclaration, relus toutes les 15 minutes          |
| Au-dessus du prompt       | Un bandeau, seulement sur une alerte : jours non déclarés, semaine saturée, besoins à pourvoir       |
| `/charge`                 | La charge par personne sur six semaines, semaines saturées en rouge                                  |
| `/mission project:<slug>` | L'avancement des missions en cours d'un projet : prérequis, étapes, retards, blocages                |
| `/temps`                  | Relit votre temps tout de suite                                                                      |
| Une notification          | Après une demi-heure de session, si rien n'est déclaré aujourd'hui : une fois, avec la phrase à dire |
| Mon temps (cockpit)       | Vos plages de travail avec l'agent, proposées en temps à confirmer                                   |

**Le rappel ne déclare rien à votre place.** Il propose une durée, arrondie au
quart d'heure le plus proche, et la portée où vous avez travaillé. C'est vous qui
demandez la déclaration, et vous corrigez la durée si elle ne colle pas.

**Le mod mesure vos plages de travail avec l'agent.** Une plage s'ouvre à votre
premier message ou au premier tour de l'agent, et s'allonge à chaque signe
d'activité ; une pause de plus de quinze minutes, ou minuit, la ferme. Le temps
actif ne compte que les écarts rapprochés : l'agent qui travaille, vous qui le
lisez. Dès dix minutes actives, la plage part au cockpit en proposition, nommée
par le dépôt (`repo:<owner>/<nom>`) ou le dossier, et mise à jour au plus toutes
les dix minutes tant qu'elle s'allonge ; ce qui reste part à la fin de la
session. Le rappel, si une proposition est déjà partie, vous envoie la confirmer
plutôt que la déclarer : sinon, le même temps compterait deux fois.

**Le mod n'appelle que quatre outils de lui-même** : `get_timesheet`,
`get_workload` et `list_steps` pour lire, `propose_time` pour déposer vos
propositions. Le plugin les autorise lui-même, et eux seuls, pour qu'une
commande tapée, la relecture du statut ou un dépôt ne soient pas bloqués en mode
auto. Il ne déclare jamais de temps.

**La charge se relit à la demande.** Chaque lecture de `get_workload` laisse une
ligne par projet au journal d'accès : elle est lue une fois au démarrage, puis par
`/charge` ou le bouton `Actualiser`, jamais sur un minuteur. Votre propre temps ne
laisse aucune ligne, il se relit donc plus souvent.

**Une lecture qui échoue se voit.** Serveur non connecté, réponse illisible : la
ligne de statut le dit, au lieu d'afficher zéro heure.

## Des garde-fous sur ce que l'agent écrit

Le plugin retient certaines écritures de votre agent, le temps que vous les voyiez.
La question s'affiche dans la demande de permission habituelle, avec le motif :
vous acceptez ou vous refusez, et l'agent reçoit votre réponse.

| Quand l'agent appelle…           | Le plugin vous demande de confirmer si…                                                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `log_time`                       | vous n'avez pas parlé de temps dans votre dernier message, l'entrée dépasse 10 h, la semaine dépasserait 50 h, ou la portée n'est pas celle de la session |
| `update_step` avec un `assignee` | la personne est déjà au-delà de sa capacité la semaine où l'étape est prévue                                                                              |
| `submit_timesheet`               | toujours : un mois envoyé se verrouille jusqu'à la décision d'un owner                                                                                    |
| `review_timesheet` avec une `decision` | toujours : approuver fige le mois et l'envoie en facturation, refuser le rend à la personne avec votre motif                                       |

**Les deux premières sont des règles souples.** Déclarer une longue journée ou confier une étape
à quelqu'un de très chargé peut être voulu : le serveur l'accepte, et le plugin
ne refuse rien. Il s'assure seulement que vous l'avez vu. Une règle dure, comme
votre rang sur une portée ou la relecture avant tout envoi au client, reste
appliquée par le serveur, pour tout le monde. Les deux dernières demandent à
chaque fois : ce sont des gestes qui ne se défont pas sans un owner.

**Une déclaration se fait à votre demande.** Le plugin regarde votre dernier
message, celui que vous avez tapé, et seulement lui : une notification ou le
message d'un autre agent ne demandent rien en votre nom. « Déclare 1 h 15 sur le
cadrage » suffit.

**La charge est relue au moment de l'assignation**, parce que c'est l'instant où
elle compte : comme `/charge`, cette lecture laisse une ligne par projet au
journal d'accès. La semaine regardée est celle de l'échéance prévue de l'étape.

**Une lecture qui échoue ne bloque rien, mais se voit.** Si la charge ou les
étapes sont illisibles, l'appel suit son cours sans question, et une notification
dit que l'assignation n'a pas été vérifiée : un garde-fou souple qui bloquerait
sur une panne serait pire que pas de garde-fou, et un garde muet passerait pour
satisfait.

## Pointer sur un autre déploiement

L'adresse par défaut est `https://cockpit.hoko.team/api/mcp`. Elle vit dans
`.mcp.json` et se remplace par une variable d'environnement :

```bash
export COCKPIT_MCP_URL=https://votre-deploiement.example/api/mcp
```

C'est la seule ligne à changer. Rien d'autre, dans ce plugin ni dans les
plugins métier, ne connaît le déploiement.

## Quand quelque chose ne marche pas

**L'authentification échoue sans dire pourquoi.** Le serveur d'autorisation
compare l'adresse de retour au caractère près, port compris. Le port de retour
change à chaque lancement de Claude Code, et la façade du cockpit rattrape ce cas
en réenregistrant le client. Si le tour échoue quand même, `claude mcp logout
cockpit` puis `claude mcp login cockpit` repartent d'un enregistrement propre.

**Le serveur répond, mais vous ne voyez rien.** Vérifiez la liste de vos portées
avec `/hk-socle:hk-onboard`. Une autorisation a une échéance : passée cette
date, la portée disparaît de la liste, sans autre signal.

**Un appel est refusé.** Le motif est rendu en clair. `SCOPE_PATH_DENIED` veut
dire hors périmètre, ou rien à ce chemin, sans dire lequel des deux : c'est
volontaire, sans quoi on pourrait deviner le contenu du dépôt en essayant des
chemins. `SCOPE_ROLE_REQUIRED` veut dire que la portée vous est bien accordée,
mais pas à ce rang.

**Une lecture semble incomplète.** Le serveur signale ce qu'il a tronqué et ce
qu'il n'a pas lu, avec l'appel qui le rendrait. Un silence sur ce point serait un
défaut : signalez-le.

## La relecture de style des livrables

Les modèles rédigent des livrables justes et bien construits, dont la syntaxe se
reconnaît : oppositions en série (« X, pas Y »), phrases qui annoncent ou
concluent à la place du lecteur, gras en tête de chaque paragraphe, phrases sans
verbe. `hk-relecture-livrable` corrige ces tournures en trois temps : un
détecteur les compte, une grille illustrée d'exemples guide la réécriture, le
détecteur mesure de nouveau.

- `references/ecrire-un-livrable.md` : les consignes à lire **avant** de
  rédiger. Les skills de rédaction de `hk-mission`, `hk-commercial` et
  `hk-formation` les chargent par `/hk-socle:hk-relecture-livrable consignes`.
- `references/grille-livrables.md` : la grille de relecture, sourcée.
- `scripts/detecter_signatures.py` : le détecteur, en Python sans dépendance.

Les consignes et la grille sont séparées à dessein : lister les tournures à
éviter pendant la rédaction tend à les suggérer au modèle.

## Ce que ce plugin ne contient pas

Aucune donnée de l'agence : ni nom de client, ni montant, ni chemin du dépôt de
contenu, ni posture commerciale. Tout cela vient du serveur, sous l'identité de
la personne et dans la limite de ses portées, et disparaît de l'agent le jour où
son autorisation est révoquée. Le test `tests/` de la racine du dépôt le vérifie
sur ce plugin et sur les plugins métier, et il conditionne la publication du
miroir public : il passe avant que quoi que ce soit ne soit préparé pour partir.

## Vérifier

```bash
python3 -m unittest discover -s tests          # le détecteur de tournures
claude plugin test .                           # le mod : gardes, rappel, plages, lectures, nom du serveur
claude plugin validate .
```

## Mettre à jour, désinstaller

```bash
claude plugin marketplace update hoko
claude plugin update hk-socle
claude plugin uninstall hk-socle
```

La première commande rafraîchit la source, la deuxième rapatrie la version
qu'elle annonce. La désinstallation retire le serveur MCP : les plugins métier
qui passent par lui cessent de fonctionner. Le jeton reste dans le trousseau tant
que `claude mcp logout cockpit` n'a pas été fait.
