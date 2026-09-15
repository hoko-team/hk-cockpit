# hk-cockpit

Ce qu'une personne installe sur son poste pour travailler à travers le cockpit,
et rien d'autre.

Le plugin apporte deux choses : la configuration du serveur MCP distant avec son
authentification, et quatre gestes du quotidien. Il n'apporte aucune connaissance.
Tout ce que votre agent saura de l'organisation, il l'aura demandé au serveur,
sous votre identité, dans la limite de ce qui vous est accordé.

## Avant de commencer

Il vous faut trois choses, et vous n'avez rien à installer d'autre.

| Ce qu'il faut                   | Comment le vérifier                           |
| ------------------------------- | --------------------------------------------- |
| Claude Code                     | `claude --version` répond                     |
| Un compte sur le cockpit        | Vous avez accepté une invitation par courriel |
| Un navigateur sur cette machine | L'authentification s'y ouvrira une fois       |

Vous n'avez besoin d'aucun accès au dépôt de contenu, d'aucun compte GitHub,
d'aucune clé. C'est le principe du produit : le serveur est le seul chemin, et il
applique votre périmètre à chaque appel.

## Installer, en trois commandes

Les trois commandes ci-dessous prennent moins de quinze secondes, chronomètre en
main. Le reste du temps passe dans le navigateur, une fois, à la connexion.

### 1. Déclarer la source du plugin

```bash
claude plugin marketplace add hoko-team/hk-cockpit
```

Ce dépôt est public et ne contient que le plugin. Vous n'avez besoin d'aucun
droit sur le dépôt du cockpit, ni sur le dépôt de contenu : c'est la même règle
que pour le reste du produit, et elle vaut dès l'installation.

Si le dépôt public n'est pas encore en place, ou si on vous a remis le dossier
`hk-cockpit` à la main, pointez la même commande sur ce dossier :

```bash
claude plugin marketplace add ~/chemin/vers/hk-cockpit
```

Le dossier se sert lui-même : il porte sa propre déclaration de source, et les
deux chemins d'installation aboutissent au même plugin, au même contenu.

### 2. Installer

```bash
claude plugin install hk-cockpit@hk-cockpit
```

La partie qui suit l'arobase est le nom de la source déclarée à l'étape 1, qui se
trouve être celui du plugin. `claude plugin install hk-cockpit` fonctionne aussi
tant qu'une seule source le propose ; la forme complète, elle, reste juste le jour
où vous en aurez ajouté d'autres.

### 3. Redémarrer Claude Code

Le plugin est chargé au démarrage suivant. Vérifiez qu'il est là :

```bash
claude plugin details hk-cockpit
```

L'inventaire doit annoncer quatre skills et un serveur MCP nommé `cockpit`.

## S'authentifier, une fois

Dans Claude Code, tapez `/mcp`, choisissez `cockpit`, puis l'authentification.

Un navigateur s'ouvre. Vous vous connectez avec le compte de votre invitation,
un écran de consentement vous dit ce que l'agent va pouvoir faire, vous acceptez,
et l'onglet se referme.

Aucun jeton ne transite par un fichier de configuration et rien ne vous est
demandé au clavier dans le terminal. Le jeton est rangé par Claude Code dans le
trousseau du système.

Hors session, le même tour se joue en ligne de commande. Sur une machine sans
navigateur, `--no-browser` affiche l'adresse à ouvrir ailleurs :

```bash
claude mcp login cockpit
claude mcp login cockpit --no-browser
claude mcp logout cockpit
```

Le nom à donner est celui que `/mcp` affiche. Un plugin peut le préfixer du sien.

## Vérifier, en une commande

```
/hk-cockpit:hk-onboard
```

Vous devez obtenir votre nom, votre organisation, la liste de vos portées avec le
rang atteint sur chacune, et la méthode de l'organisation telle qu'elle l'a
écrite.

Si la liste des portées est vide, l'installation est réussie et il vous manque
une autorisation : demandez-la à un administrateur du cockpit. Les deux
situations ne se ressemblent pas, et le message le dit.

## Les quatre gestes

Claude Code préfixe les skills d'un plugin par le nom du plugin. La forme
complète est donc `/hk-cockpit:hk-onboard` ; taper `hk-onboard` dans le sélecteur
suffit à la retrouver.

| Geste                     | Ce qu'il fait                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| `/hk-cockpit:hk-onboard`  | Qui vous êtes, ce que vous pouvez voir, la méthode de l'organisation. À lancer en arrivant |
| `/hk-cockpit:hk-brief`    | Se mettre au fait d'une portée avant d'y travailler : état, journal récent, livrables      |
| `/hk-cockpit:hk-journal`  | Consigner une observation dans le journal d'une portée                                     |
| `/hk-cockpit:hk-livrable` | Produire un livrable et le déposer pour relecture                                          |

`hk-brief`, `hk-journal` et `hk-livrable` prennent le nom d'une portée en
argument, sous la forme `domain:slug` ou `project:slug`. Vous pouvez aussi les
lancer sans rien : ils vous demanderont laquelle, à partir de vos portées réelles.

Les quatre s'appuient sur `POSTURE.md`, à côté de ce fichier. Il dit comment se
comporter avec l'outil, et rien sur l'organisation.

## Ce que l'écriture fait vraiment

Les trois outils qui écrivent — `append_journal`, `write_document` et
`propose_deliverable` — parlent à un dépôt versionné que vous n'avez pas sous les
yeux et sur lequel vous n'avez aucun droit direct. Trois choses à savoir avant
d'écrire quoi que ce soit.

**Vous ne choisissez pas entre écrire et proposer.** Le serveur tranche sur votre
rang dans la portée visée : au rang `lead`, l'écriture part directement ; en
dessous, elle se dépose en proposition à relire. Aucun argument ne permet de
contourner cela, et c'est le but.

**Un livrable passe toujours par une proposition.** `propose_deliverable` dépose,
quel que soit votre rang. Il ne publie pas, ne notifie personne, ne clôt rien : ce
qui est destiné à un client attend une validation nominative depuis le cockpit.

**Une écriture déposée est nommée.** Une proposition ouvre une branche dont le nom
porte l'auteur, la portée et l'identifiant de la proposition. Le serveur vous rend
ce nom et le numéro de la demande de fusion : c'est ce que vous citez quand vous
demandez une relecture.

## Pointer sur un autre déploiement

L'adresse par défaut est `https://cockpit.hoko.team/api/mcp`. Elle vit à un seul
endroit, dans `.mcp.json`, et se remplace par une variable d'environnement :

```bash
export COCKPIT_MCP_URL=https://votre-deploiement.example/api/mcp
```

C'est la seule ligne à changer pour brancher ce plugin ailleurs. Rien d'autre
dans le plugin ne connaît le déploiement.

## Quand quelque chose ne marche pas

**L'authentification échoue sans dire pourquoi.** Le serveur d'autorisation
compare l'adresse de retour au caractère près, port compris. Le port de retour
change à chaque lancement de Claude Code, et la façade du cockpit rattrape ce cas
en réenregistrant le client. Si le tour échoue quand même, `claude mcp logout
cockpit` puis `claude mcp login cockpit` repartent d'un enregistrement propre.

**Le serveur répond, mais vous ne voyez rien.** Vérifiez la liste de vos portées
avec `/hk-cockpit:hk-onboard`. Une autorisation a une échéance : passée cette
date, la portée disparaît de la liste, sans autre signal.

**Un appel est refusé.** Le motif est rendu en clair. `SCOPE_PATH_DENIED` veut
dire hors périmètre, ou rien à ce chemin, sans dire lequel des deux : c'est
volontaire, sans quoi on pourrait deviner le contenu du dépôt en essayant des
chemins. `SCOPE_ROLE_REQUIRED` veut dire que la portée vous est bien accordée,
mais pas à ce rang.

**Une lecture semble incomplète.** Le serveur signale ce qu'il a tronqué et ce
qu'il n'a pas lu, avec l'appel qui le rendrait. Un silence sur ce point serait un
défaut : signalez-le.

## Mettre à jour, désinstaller

```bash
claude plugin marketplace update hk-cockpit
claude plugin update hk-cockpit
claude plugin uninstall hk-cockpit
```

La première commande rafraîchit la source, la deuxième rapatrie la version qu'elle
annonce. Prises dans l'autre ordre, elles ne font rien : une mise à jour se cherche
là où la source dit ce qu'elle a.

La désinstallation retire le serveur MCP avec le plugin. Le jeton, lui, reste
dans le trousseau tant que vous n'avez pas fait `claude mcp logout cockpit`.

## Ce que ce plugin ne contient pas

Aucune donnée de l'organisation. Pas un montant, pas un nom de personne ou de
dossier, pas un chemin du dépôt de contenu, pas une phrase de méthode. Tout cela
vient des outils du serveur, sous votre identité, et disparaît de votre agent le
jour où votre autorisation est révoquée.

Ce n'est pas une intention : un contrôle du dépôt d'origine le vérifie à chaque
intégration, sur tous les fichiers du plugin, en cherchant des formes plutôt que
des noms. Un mot capitalisé au milieu d'une phrase, un montant, une adresse, un
chemin de document : chacun fait échouer la construction. Et ce contrôle est la
condition de la publication, pas une relecture d'après coup : il passe avant que
quoi que ce soit ne soit mis en scène pour partir.

## D'où vient ce dépôt

Le contenu que vous lisez est produit à l'identique depuis le dépôt du cockpit,
par un script. Une correction faite ici serait écrasée à la publication suivante :
elle se fait à la source, et repart par le même chemin.

Ce dépôt ne contient que le plugin. Pas le serveur, pas le dépôt de contenu, pas
les contrôles qui gardent ce dossier honnête — ceux-là restent où ils peuvent
échouer avant une publication, et c'est bien leur place.
