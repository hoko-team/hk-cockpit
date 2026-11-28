# Écrire un livrable Hoko

À lire avant de rédiger une proposition commerciale, un rapport d'audit, un compte
rendu, un cas client ou un programme de formation. Ces consignes disent comment
écrire. La liste de ce qu'il faut éviter est dans `grille-livrables.md`, qui sert
à la relecture, pas à la rédaction : un modèle à qui l'on montre les tournures à
éviter pendant qu'il écrit a tendance à les reproduire.

## Sommaire

1. Pour qui on écrit
2. Sept consignes
3. Le registre
4. À quoi ressemble un bon passage
5. Avant de rendre le texte

## Pour qui on écrit

Le lecteur est un décideur qui lit vite et qui connaît son métier mieux que nous.
Il cherche trois choses : ce que nous avons constaté, ce que nous proposons, ce
que cela lui coûte. Il utilise souvent l'IA lui-même et reconnaît un texte généré
dès la première page. Un livrable qui sonne généré lui dit que nous n'avons pas
relu, alors que nous vendons justement la maîtrise de l'IA.

## Sept consignes

1. **Dire ce qui est.** Chaque phrase affirme quelque chose de vrai sur le client,
   sur la mission ou sur ce que nous ferons. Quand une idée reçue du client mérite
   d'être corrigée, on écrit ce que nous avons observé et la source, une fois, à
   l'endroit où cela compte pour la décision.

2. **Montrer l'importance par le fait.** Un chiffre, un coût, un délai, une
   conséquence nommée. Le lecteur conclut seul qu'un point est important ; la
   phrase qui le lui dit est en trop.

3. **Décrire plutôt que noter.** Un adjectif qui juge (fiable, solide, robuste,
   pragmatique) se remplace par le fait qui le justifierait : le test passé, la
   règle appliquée, le chiffre mesuré. Si ce fait manque, on le demande à la
   personne plutôt que de l'inventer.

4. **Des phrases avec un sujet et un verbe.** « Un chargé de contenu valide chaque
   fiche avant publication » se lit mieux que « Validation humaine systématique
   avant publication ». Les phrases nominales sont réservées aux cellules de
   tableau et aux listes d'éléments.

5. **De la prose pour raisonner, des listes pour énumérer.** Un constat, un
   arbitrage ou une recommandation argumentée s'écrit en paragraphe. Une liste
   sert aux éléments de même nature qu'on pourrait compter : des livrables, des
   prérequis, des dates. Le gras signale ce que le décideur doit retrouver en
   feuilletant, quelques fois par section, pas une fois par paragraphe.

6. **Finir sur l'information.** Un paragraphe s'arrête quand il a tout dit. Pas de
   phrase de morale, pas de reformulation, pas de transition vers la section
   suivante : le titre suivant fait la transition.

7. **Parler comme on parle au client.** Le test : la personne qui signe le
   livrable dirait-elle cette phrase telle quelle, en réunion, face au décideur ? Une
   métaphore qu'on n'oserait pas dire à voix haute (« le gisement », « la
   mortalité des outils ») se remplace par le mot du métier.

## Le registre

Vouvoiement, phrases de longueur variée, vocabulaire du client et du métier
plutôt que vocabulaire du conseil. Les titres de section décrivent leur contenu
(« Le reporting repose sur une seule personne ») ou le nomment (« Chiffrage »), sans
formule. La longueur suit la matière : un livrable trop long est souvent un
livrable qui annonce, résume et répète.

## À quoi ressemble un bon passage

Ces extraits sont des réécritures de livrables réels. Ils montrent le ton visé,
pas un gabarit à recopier.

<example>
Vos équipes utilisent déjà l'IA tous les jours : 11 répondants sur 12 ont créé
un assistant, 8 sur 12 s'en servent quotidiennement. Le travail à faire porte
donc sur les outils, pour que ces usages soient partagés et vérifiés, et non sur
la sensibilisation prévue au départ.
</example>

Le contraste est gardé une fois, parce qu'il corrige l'hypothèse écrite dans la
proposition. Le chiffre arrive dans la première phrase.

<example>
Trois personnes travaillent sur l'application. Chaque évolution est relue par une
autre que son auteur, si bien qu'une absence ne bloque ni le développement ni la
maintenance.
</example>

Le texte d'origine commençait par « Le projet n'est pas porté par une seule
personne ». La version réécrite donne le fait, puis sa conséquence pour le client.

<example>
Les quinze assistants que nous avons relus ont de bonnes instructions. Ce sont
leurs documents qui posent problème : chargés à la main, sans date, souvent
périmés. L'assistant de conseil s'appuie sur cinq PDF quand le dossier documentation
du client en contient davantage, et il reprend un vocabulaire que la marque a banni,
parce que ce vocabulaire ne figure dans aucun de ces cinq PDF.
</example>

Le constat général est suivi immédiatement de la preuve, dans le même paragraphe,
sans annonce (« Le constat est constant : ») ni phrase en gras.

<example>
Vous fixez un plafond de consommation mensuel. Une alerte part avant qu'il soit
atteint, et un tableau de suivi montre la dépense par tâche. Une fiche n'est
générée qu'une fois par texte : le coût dépend du nombre de textes traités, quel
que soit le nombre de lecteurs.
</example>

Une énumération nominale (« Plafond paramétrable, alerte avant dépassement,
tableau de suivi ») est devenue trois phrases avec un sujet. Le lecteur sait qui
fait quoi.

## Avant de rendre le texte

Passer la skill `hk-relecture-livrable` sur le document complet. Elle mesure, puis
corrige à partir de la grille.
