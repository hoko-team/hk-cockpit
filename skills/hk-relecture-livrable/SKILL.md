---
name: hk-relecture-livrable
description: Relire un livrable Hoko (proposition commerciale, rapport d'audit, compte rendu, cas client, programme de formation) pour en retirer les tournures qui sonnent générées par IA, sans toucher au fond. Mesure d'abord avec un détecteur (oppositions « X, pas Y », clôtures « C'est ce qui », annonces méta, gras en tête, deux-points, phrases nominales, mots-valises), corrige section par section à partir d'une grille illustrée d'exemples Hoko, puis mesure de nouveau. Avec l'argument « consignes », charge seulement les consignes de rédaction à lire avant d'écrire. Appelée en fin de rédaction par les skills de livrables de hk-commercial, hk-formation et hk-mission. À utiliser quand quelqu'un demande « relis ce livrable », « ça sonne IA », « enlève les tournures générées », ou avant d'envoyer un document rédigé par un modèle.
argument-hint: "[consignes | chemin du fichier | project:slug et chemin du document]"
---

# Relire un livrable

Demande : `$ARGUMENTS`

Le fond d'un livrable généré est souvent juste et bien construit, mais sa syntaxe
le trahit : oppositions en série, phrases qui annoncent ce qu'elles vont dire,
gras partout. Cette skill corrige la phrase et rien d'autre.

Elle tient en trois fichiers, dans ce dossier :

| Fichier | Rôle | Quand le lire |
| --- | --- | --- |
| `references/ecrire-un-livrable.md` | Consignes positives et passages modèles | **Avant** de rédiger |
| `references/grille-livrables.md` | Les tournures à corriger, avec un avant/après tiré de nos livrables | Pendant la relecture |
| `scripts/detecter_signatures.py` | Compte les tournures, avec leur ligne et leur section | Avant et après la relecture |

Les deux références restent séparées pour une raison : montrer à un modèle une
liste de tournures à éviter pendant qu'il rédige tend à les lui suggérer. Pendant
la rédaction, on ne lit que les consignes ; la grille sert à la relecture.

## Mode « consignes »

Si l'argument est `consignes` : lire `references/ecrire-un-livrable.md`, l'appliquer
à la rédaction en cours, et s'arrêter là. Aucune relecture n'a lieu. C'est l'appel
que font les skills de rédaction avant d'écrire.

## Mode relecture

### 1. Obtenir le texte

- Un chemin de fichier : le lire.
- Un document du cockpit (`project:slug` et un chemin) : `read_document`. Rien
  n'est écrit sur le poste.
- Le texte de la conversation, quand une skill de rédaction appelle celle-ci en
  fin de rédaction : le texte complet produit, tel qu'il sera déposé.

### 2. Mesurer

Lancer le détecteur, sur le fichier ou sur l'entrée standard, sans écrire de
fichier temporaire si la skill appelante l'interdit :

```bash
python3 <dossier de cette skill>/scripts/detecter_signatures.py livrable.md
python3 <dossier de cette skill>/scripts/detecter_signatures.py - <<'EOF'
<texte complet>
EOF
```

Le détecteur ignore le frontmatter, les blocs de code et les blocs Typst, les
lignes de citation et tout texte entre guillemets français : la parole du client
ne se corrige pas. Il rend un score pour 1 000 mots (correct à 2 ou moins, à
corriger au-delà de 5), puis chaque occurrence avec sa ligne, et les densités de
gras et de deux-points.

Il compte et ne juge pas : il rate des tournures et il en signale qui sont
légitimes. Sur dix livrables relus en novembre 2026, la moitié des 242 corrections
retenues venaient de la relecture seule : métaphores, chiasmes sur deux phrases,
maximes de fin de paragraphe, jugements sans adjectif de la liste. La relecture
reste donc nécessaire, quel que soit le score.

Le tutoiement est signalé parce que la règle des livrables est le vouvoiement. Si
la relation avec un client est au tutoiement par choix, la personne le dit et la
relecture le garde.

### 3. Relire et corriger

Lire `references/grille-livrables.md` en entier, puis reprendre le document
**section par section**, pas d'un bloc :

- traiter chaque occurrence signalée par le détecteur : réécrire, ou garder en
  connaissance de cause (la grille dit ce qui se garde) ;
- chercher ce que le détecteur ne voit pas : familles 4 et 5 de la grille ;
- appliquer la passe du §8 de la grille.

Si l'outil Agent est disponible et que le document dépasse une dizaine de pages,
la relecture gagne à être confiée à un sous-agent qui ne reçoit que le texte, la
grille et la sortie du détecteur : un relecteur qui n'a pas écrit le texte voit
mieux ses tics. Lui demander le texte corrigé complet et la liste de ce qu'il a
gardé volontairement.

**Ce que la relecture ne touche pas** : les faits, les chiffres, les dates, les
noms, les citations entre guillemets, l'ordre des sections et le plan arbitré,
les tableaux de chiffrage, le frontmatter. Si une phrase ne peut être corrigée
qu'en ajoutant un fait absent du dossier (le fait qui remplacerait « robuste »,
par exemple), la laisser et poser la question à la personne. Ne jamais inventer
ce fait.

### 4. Mesurer de nouveau, et rendre

Repasser le détecteur sur la version corrigée. Rendre :

- le texte corrigé complet ;
- le score avant et après ;
- en quelques lignes, les occurrences gardées volontairement et pourquoi ;
- les questions ouvertes : les faits à fournir pour remplacer un adjectif ou une
  promesse.

**L'écriture du résultat revient à la skill appelante.** Appelée par une skill de
rédaction, cette skill lui rend le texte, et c'est la skill appelante qui le
dépose (proposition de livrable, nouvelle version de fichier). Appelée à la main
sur un fichier, elle propose d'écrire la version suivante (`-vN+1`), jamais
d'écraser la version relue.

## Maintenir la grille

Les tics changent d'une version de modèle à l'autre. Quand une relecture humaine
corrige encore une tournure que la grille ne nomme pas, l'ajouter à la grille avec
son avant/après, et au détecteur si elle se repère par une expression régulière.
Les tests du détecteur sont dans `tests/test_detecter_signatures.py`, à la racine
du plugin (`python3 -m unittest discover -s tests`).
