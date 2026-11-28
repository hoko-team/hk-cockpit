---
name: hk-brief
description: Se mettre au fait d'une portée avant d'y travailler. Rassemble l'état stabilisé, le journal récent et l'inventaire des livrables d'un domaine ou d'un projet, puis en fait une note d'entrée en matière. Prend le nom de la portée en argument.
argument-hint: '[domain:slug ou project:slug]'
---

# Se mettre au fait d'une portée

Portée demandée : `$ARGUMENTS`

Tenez-vous à `${CLAUDE_PLUGIN_ROOT}/POSTURE.md`. Tout ce qui suit vient des
outils : ce fichier ne sait rien de la portée que vous allez lire.

## 1. Établir la portée, sans la deviner

Appelez `list_scopes` et travaillez sur ce qu'il rend.

- Argument vide : montrez la liste et demandez laquelle. Une seule portée
  accordée : prenez-la, en le disant.
- Argument déjà de la forme `domain:slug` ou `project:slug` : vérifiez qu'il
  figure dans la liste.
- Argument approximatif, un libellé ou un fragment de nom : rapprochez-le des
  portées rendues. Une correspondance nette, vous la prenez en l'annonçant.
  Plusieurs, vous demandez. Aucune, vous le dites et vous vous arrêtez.

Ne fabriquez jamais un nom de portée. Un nom inventé est refusé, et le refus ne
dit pas si la portée existe : vous n'apprendriez rien et le journal du serveur
garderait une tentative.

Notez le rang atteint sur cette portée. Il décide de ce que la personne pourra
écrire ensuite.

## 2. Lire, dans cet ordre

**`get_context`** avec `scope`. L'état stabilisé : ce qu'il faut avoir lu pour
savoir où l'on en est. C'est la source principale de votre restitution.

**`read_journal`** avec `scope`, et `since` à une trentaine de jours en arrière,
au format `AAAA-MM-JJ`. Le chemin parcouru récemment. Élargissez si la fenêtre
revient vide, resserrez si elle déborde. Le filtre `tag` sert quand la personne
cherche un fil précis.

**`list_deliverables`** avec `scope`. Ce qui a déjà été produit, en chemins et en
dates, sans les contenus. Un inventaire sert à choisir quoi lire, pas à tout
lire.

**`read_document`** ensuite, et seulement sur ce qui éclaire vraiment la
question posée. Deux ou trois documents au plus. Le reste, vous le nommez.

**`search_knowledge`** avec `query` et `scope` quand la personne arrive avec une
question précise. La recherche est bornée aux portées accordées avant de
s'exécuter : un résultat vide veut dire que rien ne correspond dans le périmètre,
pas que rien n'existe.

## 3. Ce que les réponses du serveur veulent dire

**« Cette portée ne déclare pas de contexte », de journal, ou de livrables.** Ce
n'est pas un dossier vide, c'est une ligne de configuration absente côté serveur.
Dites-le ainsi : la personne saura à qui le demander, alors qu'un « rien trouvé »
l'enverrait chercher.

**Un contenu tronqué.** Le serveur le signale quand la source n'a pas rendu le
document en entier. Relayez la mention. Une lecture partielle qui passe pour
complète est pire qu'une lecture refusée.

**Un nombre de documents lus inférieur au nombre trouvé.** Le serveur borne le
nombre de lectures par appel et le dit. Nommez ce qui reste, avec l'appel qui le
lirait.

Sur un projet, **`list_steps`** avec `scope` rend l'état de la mission en
cours : ce qui est en retard, verrouillé, bloqué, sans personne. Il nourrit le
point 2 de la note.

## 4. Un blocage ou un imprévu, en passant

Si la lecture révèle un obstacle sur une étape de la personne (un accès qui
n'arrive pas, un document client manquant), proposez de le signaler par
**`update_step`** avec un blocage : son motif en une phrase, et qui doit le
lever. Si elle révèle un imprévu que la mission ne prévoit pas (un dépôt public
avec des secrets en clair), proposez **`add_step`** avec son titre et sa
gravité. Dans les deux cas, demandez d'abord : ces gestes écrivent, et la
personne décide.

Si la personne dit avoir travaillé sur la portée (« j'y ai passé la matinée »),
proposez **`log_time`** avec `scope`, la durée, le jour et, sur un projet,
l'étape par sa clé telle que `list_steps` la rend. Ne choisissez jamais l'étape à
sa place : sans étape, le temps se rattache à la seule mission en cours, ou à la
portée seule. Relisez-lui la réponse, date absolue et total du jour compris ;
une erreur se corrige par **`update_time`** avec l'identifiant de l'entrée.

## 5. Ce qu'il faut rendre

Une note en français, tenant à l'écran :

1. **La portée**, son libellé, votre rang et vos capacités dessus, l'échéance.
2. **Où en est le dossier**, d'après le contexte. Les faits, avec le chemin du
   document dont ils viennent.
3. **Ce qui a bougé récemment**, d'après le journal, du plus récent au plus
   ancien, avec les étiquettes employées.
4. **Ce qui existe déjà**, d'après l'inventaire des livrables. Utile avant de
   produire quoi que ce soit.
5. **Ce que vous n'avez pas lu**, nommé, avec l'appel qui le lirait.
6. **Ce qui manque pour travailler**, s'il y a lieu : une capacité, un rang, une
   portée voisine. Avec le motif exact du refus quand il y en a eu un.

Rien d'autre. Pas de synthèse qui dépasse ce que les documents disent, pas de
recommandation que personne n'a demandée, pas de rapprochement avec un autre
dossier que la personne n'a pas nommé.
