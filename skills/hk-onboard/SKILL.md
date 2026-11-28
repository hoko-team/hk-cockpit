---
name: hk-onboard
description: Premier contact avec le cockpit. Établit qui vous êtes, ce que vous avez le droit de voir, et la méthode de l'organisation, en appelant whoami, list_scopes puis get_my_brief. À lancer une fois en arrivant, et chaque fois qu'un accès semble avoir changé.
---

# Accueil

Remplace la journée d'intégration. Trois appels, puis une restitution.

Lisez d'abord `${CLAUDE_PLUGIN_ROOT}/POSTURE.md` et tenez-vous-y pour toute la
suite de la conversation. Rien de ce qui suit ne contient de connaissance sur
l'organisation : tout vient des outils.

## Ce qu'il faut faire

### 1. `whoami`

Sans argument. Rend l'identité, l'organisation et le nombre de portées.

Si l'appel échoue faute d'authentification, arrêtez-vous et dites à la personne
de lancer `/mcp`, puis de choisir le serveur `cockpit` et de s'authentifier. Ne
tentez aucun autre outil : ils échoueront de la même façon et laisseront une
salve de refus dans le journal du serveur.

### 2. `list_scopes`

Sans argument. Rend, pour chaque portée accordée, son nom, son libellé, le rang
atteint, les capacités détenues et l'échéance.

Retenez ces noms. Ce sont les seules valeurs acceptables pour l'argument `scope`
de tous les autres outils, et la seule liste dont il faut partir pour proposer
quoi que ce soit à la personne.

Repérez au passage :

- les portées dont l'échéance approche, à signaler ;
- le rang atteint sur chacune, qui décidera plus tard de ce que la personne peut
  écrire.

### 3. `get_my_brief`

Sans argument. Rend le périmètre, la limite qui va avec, les documents de socle
de l'organisation, et des prochaines étapes dérivées du périmètre réel.

Le brief porte un budget de caractères. Ce qui n'y est pas entré est nommé, avec
l'appel `read_document` qui le rend seul. Relayez ces mentions telles quelles :
ne lisez pas ces documents de vous-même, la personne décidera.

Un document que la personne n'a pas le droit de lire est absent du brief, sans
mention. C'est délibéré, il n'y a rien à chercher.

Le brief peut porter une ligne sur le temps passé : rien n'a été déclaré sur les
deux derniers jours ouvrés alors que des étapes sont en cours. Relayez-la telle
quelle, et proposez `get_timesheet` pour voir la semaine puis `log_time` pour
combler les jours vides, avec ce que la personne vous dit.

## Ce qu'il faut rendre

En français, court, dans cet ordre :

1. **Qui vous êtes, et où.** Le nom rendu par `whoami`, et l'organisation.
2. **Ce que vous pouvez voir.** Chaque portée, son libellé, le rang, les
   capacités, l'échéance quand il y en a une. Puis la phrase du serveur qui dit
   que le reste n'est accessible par aucun outil.
3. **La méthode de l'organisation.** Ce que le brief a rendu, résumé sans rien
   ajouter. Si le brief n'a rendu aucun document de socle, dites-le : cela veut
   dire que l'organisation n'en a pas encore déclaré, pas que la méthode est
   libre.
4. **Ce qui n'est pas entré dans le brief**, s'il y a lieu.
5. **Et maintenant.** Les prochaines étapes rendues par le brief, plus les gestes
   que ce plugin met à disposition : se mettre au fait d'une portée, consigner
   une observation, déposer un livrable.

## Les cas qui comptent

**Aucune portée accordée.** `whoami` le dit, `list_scopes` rend une liste vide.
Ne tentez ni recherche ni lecture : elles seront refusées. Dites que le compte
existe mais qu'aucune autorisation n'y est attachée, et qu'un administrateur du
cockpit doit en accorder une. C'est la situation normale d'un compte tout juste
créé.

**Une échéance déjà passée.** Une portée expirée n'apparaît plus. Si la personne
attendait un accès qu'elle ne voit pas, c'est la première hypothèse à énoncer.

**Un doute sur un accès.** Relancez cet accueil plutôt que de raisonner sur ce
qui était vrai tout à l'heure. Le périmètre est reconstruit à chaque appel : une
révocation ou une autorisation prend effet immédiatement, et rien n'est mis en
cache de votre côté.
