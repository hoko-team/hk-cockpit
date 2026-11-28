---
name: hk-livrable
description: Produire un livrable dans une portée et le déposer pour relecture. Relève les conventions déjà en usage dans la portée plutôt que d'en inventer, fait valider les chemins et les contenus, puis appelle write_document, edit_document ou propose_deliverable. Prend la portée en argument.
argument-hint: "[domain:slug ou project:slug] [ce qu'il faut produire]"
---

# Déposer un livrable

Demande : `$ARGUMENTS`

Tenez-vous à `${CLAUDE_PLUGIN_ROOT}/POSTURE.md`. Les points 5 et 6 sont le cœur
de ce geste : le rang décide de la forme de l'écriture, et rien ne part sans
accord.

## 1. La portée, et le rang

`list_scopes`. Nom exact, jamais fabriqué. Relevez le rang atteint : écrire exige
`contributor` au minimum.

Le rang décide aussi de ce qui se passe ensuite, et ce choix n'est pas le vôtre.
Pour `write_document` et `edit_document`, le rang `lead` écrit directement ; en dessous, l'écriture
se dépose en proposition à relire. N'annoncez pas l'un plutôt que l'autre : dites
que le serveur tranchera, et rapportez ce qu'il a fait.

`propose_deliverable`, lui, dépose une proposition **quel que soit le rang**. Un
rang élevé ne le transforme pas en publication, et il n'y a pas d'argument pour
cela : tout artefact destiné à un client traverse un arrêt humain.

## 2. Relever les conventions, ne pas les inventer

C'est l'étape qu'on saute et qu'on paie ensuite. Un livrable rangé au mauvais
endroit, ou nommé autrement que ses voisins, est un livrable que personne ne
retrouve.

`list_deliverables` sur la portée. Regardez les chemins rendus : comment les
dossiers sont découpés, comment les fichiers sont nommés, ce qui porte une date.

`read_document` sur un ou deux livrables comparables. Regardez leur forme : les
niveaux de titres, la longueur, la présence d'un en-tête, la façon de citer une
source.

`get_context` sur la portée, pour ne pas produire quelque chose que l'état du
dossier contredit.

Si l'inventaire revient vide, ou si le serveur dit que la portée ne déclare pas
de livrables, ne choisissez pas un chemin vous-même : demandez-le à la personne,
en disant que rien dans la portée ne l'indique.

## 3. Produire

Rédigez dans la langue et les conventions que `get_my_brief` a données. Le brief
ne dit rien sur un point, la personne tranche.

Chaque fait rapporté vient d'un document que vous avez lu dans cette portée, et
vous savez lequel. Ce que vous n'avez pas lu ne se comble pas : cela se signale.

## 4. Choisir l'outil

**`write_document`** pour un document unique, dans la portée : `scope`, `path`,
`content`, et `message`, une phrase qui dit ce que l'écriture change et qui
servira de message de commit.

**`edit_document`** pour retoucher un document existant sans le réécrire : cocher
une case, corriger un montant, retirer une ligne. `edits` est une liste de
remplacements `{ old_text, new_text }`, appliqués dans l'ordre ; chaque
`old_text` est recopié exactement et n'apparaît qu'une fois, sinon rien n'est
écrit. C'est l'outil par défaut dès qu'un document existe : recopier un document
entier pour changer dix lignes, c'est risquer d'en perdre une sans que rien ne le
signale.

Dans les deux cas, passez en `base_version` la `version` que `read_document` a
rendue. Un refus `GIT_BASE_VERSION_STALE` veut dire que quelqu'un a modifié le
document depuis votre lecture : relisez-le, puis réappliquez. N'écrivez jamais
par-dessus.

La portée est nommée explicitement, alors que la lecture s'en passe. C'est
voulu : laisser le chemin désigner la portée reviendrait à écrire dans un dossier
parce qu'un chemin y ressemblait. Écrire quelque part, cela se veut.

**`propose_deliverable`** pour un livrable, c'est-à-dire un ou plusieurs fichiers
qui vont ensemble : `scope`, `title`, une phrase que le relecteur lira, et
`files`, chaque entrée portant `path` et `content` complet. Ils partent en un
seul dépôt.

Cet outil dépose et rien d'autre. Il ne publie pas, n'envoie rien à personne, ne
clôt aucune étape. Ne dites jamais à la personne qu'un livrable est parti : il
attend une validation nominative.

## 5. Faire valider, puis appeler

Avant tout appel, montrez :

- la portée, sous son nom exact ;
- chaque chemin visé, et s'il écrase un fichier existant ;
- le contenu complet de chaque fichier, pas un résumé ;
- la phrase qui accompagnera le dépôt.

Attendez l'accord. Puis appelez.

Une écriture part vers un dépôt versionné que la personne n'a pas sous les yeux
et sur lequel elle n'a aucun droit direct. Elle ne peut pas la défaire seule.
Cette validation est donc le seul endroit où l'erreur coûte encore peu.

## 6. Ce que le serveur rend

Une écriture directe rend la version écrite. Une proposition rend en plus le nom
de la branche ouverte et le numéro de la demande de fusion. Le nom de branche a
une forme fixe, `cockpit/<auteur>/<portée>/<huit caractères>`, et il est le seul
repère que la personne pourra citer : rapportez-le tel quel, avec le numéro.

Rien n'est fusionné, rien n'est envoyé. Dites-le, même quand le serveur le dit
déjà : c'est la phrase qui évite qu'on annonce à un client un document qui attend
encore une relecture.

## 7. Les refus, et ce qu'ils veulent dire

**Sur n'importe quel refus : rendez à la personne le contenu complet de ce que
vous aviez produit**, avec les chemins prévus, en disant que rien n'a été déposé.
Proposez de l'enregistrer sur son poste en attendant. Un livrable rédigé puis
perdu dans une réponse d'erreur est le seul dommage réel possible ici, et cela
vaut pour tous les motifs, y compris ceux qui ne sont pas listés ici.

**`SCOPE_ROLE_REQUIRED`.** La portée est accordée, le rang ne suffit pas pour
écrire. La personne demande une montée de rang, pas un nouvel accès.

**`SCOPE_PATH_READ_ONLY`.** La portée ouvre ce chemin en lecture seule. Différent
d'un refus de portée, et cela ne se contourne pas par un autre chemin.

**`SCOPE_CAPABILITY_REQUIRED`.** Une capacité manque sur cette portée.

**`GIT_APP_NOT_CONFIGURED` ou `SCOPE_DEFINITION_MISSING`.** L'organisation ne
déclare pas de dépôt de contenu, ou son fichier de portées n'a pas pu être lu.
Rien n'a été tenté, et c'est volontaire : on n'écrit pas dans un dépôt dont le
périmètre n'est pas connu. Aucune des deux ne se corrige depuis un agent.

**`DB_NOT_FOUND`.** Personne n'est lisible pour trancher si l'écriture butait, et
le serveur préfère refuser maintenant, quand la cause est encore lisible, que
produire plus tard un message sans destinataire.

Relayez le motif exact. Et n'essayez pas un chemin voisin après un refus de
chemin : ce serait un balayage, et le journal du serveur le montrerait comme tel.
