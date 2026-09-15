---
name: hk-journal
description: Consigner une observation dans le journal d'une portée. Rédige l'entrée, reprend une étiquette déjà employée plutôt que d'en inventer une, la fait valider, puis appelle append_journal. Prend la portée et l'observation en argument, ou les demande.
argument-hint: "[domain:slug ou project:slug] [ce qu'il faut consigner]"
---

# Consigner une observation

Demande : `$ARGUMENTS`

Tenez-vous à `${CLAUDE_PLUGIN_ROOT}/POSTURE.md`. Le point 6 s'applique ici sans
exception : rien ne part avant l'accord explicite de la personne.

## 1. La portée

`list_scopes`, puis la même résolution que pour toute portée : on prend un nom
rendu par le serveur, jamais un nom fabriqué. Argument vide ou ambigu, on
demande.

Relevez le rang atteint sur cette portée. Consigner exige `contributor` au
minimum. Si le rang est en dessous, dites-le avant d'écrire quoi que ce soit,
mais appelez quand même l'outil quand la personne veut la confirmation : le refus
laisse une trace au journal du serveur, ce qui est précisément ce qu'un audit
vient chercher.

## 2. Les étiquettes déjà employées

`read_journal` sur la portée, sans filtre, ou avec un `since` large. Relevez les
étiquettes des entrées existantes.

Reprenez-en une. Une étiquette neuve fragmente le journal en silence : personne
ne remarque qu'un fil s'est dédoublé, et le filtre par étiquette cesse de rendre
ce qu'on croit qu'il rend. N'en proposez une nouvelle que si aucune ne convient,
et dites alors qu'elle est nouvelle.

La forme d'une étiquette : minuscules et tirets.

## 3. Rédiger

Une observation, pas un compte rendu. Ce qui a été constaté, par qui, quand, et
ce que cela change. Au présent ou au passé composé, sans jargon de projet que le
lecteur suivant n'aurait pas.

La première ligne fait le titre de l'entrée, le reste fait le corps : c'est le
serveur qui coupe, et il coupe là. Écrivez donc une première ligne qui se tienne
seule, parce que c'est elle qu'on lira dans l'index du journal et dans le message
du commit. Une première ligne qui s'interrompt au milieu d'une idée donne un titre
qui ne veut rien dire, et il n'y a plus moyen d'y revenir.

Les conventions de rédaction de l'organisation, si elle en a déclaré, sont dans
`get_my_brief` : langue, anonymisation, façon de titrer. Appliquez-les telles
qu'elles sont données. Le brief ne dit rien sur un point, vous demandez.

Ce qui ne se consigne pas : ce que vous supposez, ce que vous avez lu ailleurs
que dans cette portée, un nom ou un montant que personne ne vous a donné.

## 4. Faire valider, puis appeler

Montrez à la personne, avant tout appel :

- la portée visée, sous son nom exact ;
- l'étiquette, en disant si elle est reprise ou nouvelle ;
- le texte de l'observation, en entier, tel qu'il sera consigné.

Attendez l'accord. Puis `append_journal` avec `scope`, `observation` et `tag`.

Chaque observation devient son propre fichier, daté par le serveur. Deux
personnes qui écrivent en même temps ne se gênent donc jamais. L'index du journal
est régénéré par la machine : ne cherchez pas à l'éditer.

## 5. Ce que le serveur rend

**L'observation n'est pas toujours consignée dans la foulée.** Le rang décide,
comme pour toute écriture : au rang `lead`, elle part directement ; en dessous,
elle se dépose en proposition à relire. Le serveur le dit dans sa réponse, avec le
nom de la branche ouverte et le numéro de la demande de fusion.

Rapportez ce qu'il a fait, avec ces deux repères. Ne dites jamais « consigné »
quand il a dit « proposition » : la personne croirait le journal à jour, et rien
d'autre ne viendrait la détromper.

## 6. Les refus, et ce qu'ils veulent dire

**Sur n'importe quel refus, rendez le texte de l'observation à la personne, en
entier**, en disant qu'il n'a pas été consigné. Un texte rédigé puis perdu dans
une réponse d'erreur est le seul dommage réel possible ici. Cette règle vaut pour
tous les motifs, y compris ceux qui ne sont pas listés plus bas.

**`SCOPE_ROLE_REQUIRED`.** La portée est accordée, le rang ne suffit pas.
Différent de « pas de portée » : la personne doit demander une montée de rang sur
cette portée, pas un nouvel accès.

**`SCOPE_PATH_DENIED` ou `SCOPE_NOT_GRANTED`.** La portée n'est pas accordée.
Vérifiez d'abord que le nom vient bien de `list_scopes`.

**`SCOPE_DEFINITION_MISSING`.** La portée existe et ne déclare pas de journal, ou
en déclare un sans dossier où déposer une observation. Rien à corriger de votre
côté ni du côté de la personne : c'est la configuration du dépôt, et un
administrateur la change.

**`MCP_TOOL_FAILED`.** L'index est régénéré depuis le dossier entier, et le
serveur refuse quand il ne peut pas relire ce dossier en entier. Réessayer ne
changera rien, et c'est voulu : écrire un index calculé sur une lecture partielle
effacerait des observations, proprement, sans que personne le remarque. À
signaler, avec le motif exact.

Dans tous les cas, relayez le motif exact du serveur. Il est écrit pour être lu.
