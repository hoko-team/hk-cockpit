#!/usr/bin/env python3
"""Repère les signatures d'écriture IA dans un livrable Markdown en français.

Usage :
    detecter_signatures.py livrable.md
    cat livrable.md | detecter_signatures.py -
    detecter_signatures.py livrable.md --json
    detecter_signatures.py livrable.md --strict     # code 1 si le verdict est « à corriger »

Ce script compte, il ne juge pas. Il signale les tournures comptables (opposition
corrective, clôture-aphorisme, annonce méta, gras en tête de puce, mots-valises) avec
leur ligne et leur section. La correction se fait ensuite à partir de la grille
(references/grille-livrables.md), phrase par phrase : un motif isolé n'est pas une
faute, c'est l'accumulation qui trahit le texte.

Ce qui est ignoré : le frontmatter YAML, les blocs de code (dont les blocs Typst),
les commentaires HTML, le code en ligne, les lignes de citation (« > ») et le texte
entre guillemets français, qui rapporte la parole d'un tiers.

Bibliothèque standard uniquement.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass, field

# ---------------------------------------------------------------------------
# Motifs
# ---------------------------------------------------------------------------

PRONOMS = r"(?:il|elle|ils|elles|on|nous|vous|cela|ça)"
ARTICLE = r"(?:un|une|des|le|la|les|l'|de|du|d'|à|au|aux|sur|en|par|pour|ce|cette|ces|son|sa|ses|leur|leurs|notre|nos|votre|vos)"


@dataclass(frozen=True)
class Motif:
    code: str
    famille: str
    gravite: str  # "fort", "moyen", "faible"
    libelle: str
    regex: re.Pattern
    conseil: str


def m(code, famille, gravite, libelle, pattern, conseil, flags=re.IGNORECASE):
    return Motif(code, famille, gravite, libelle, re.compile(pattern, flags), conseil)


MOTIFS: list[Motif] = [
    # --- Opposition corrective : le signal le plus fort --------------------
    m(
        "opposition-virgule-pas",
        "opposition",
        "fort",
        "« X, pas Y »",
        r",\s+(?:et\s+)?pas\s+(?!de\s|d'|encore\b|toujours\b|forcément\b|seulement\b|uniquement\b|que\b|tant\b|mal\b|plus\b|moins\b|assez\b|trop\b)"
        r"[^,.;:!?()«»]{2,70}(?=[.;:!?)]|$)",
        "Affirmer Y seul. Garder le contraste uniquement s'il corrige une croyance réelle du lecteur, et le dire alors une fois.",
    ),
    m(
        "opposition-ce-nest-pas",
        "opposition",
        "fort",
        "« Ce n'est pas X, c'est Y »",
        r"\b(?:ce|ça|cela|il|elle)\s+n'est\s+pas\b[^.;!?]{1,100}?[,.]\s*(?:c'est|ce sont|il s'agit|mais)\b"
        r"|\bn'(?:est|a)\s+(?:pas|plus)\b[^.;!?]{1,100}?,?\s+mais\b|\bil\s+ne\s+s'agit\s+(?:pas|plus)\b[^.;!?]{1,100}?,\s*il\s+s'agit\b",
        "Dire Y directement.",
    ),
    m(
        "opposition-ne-sont-pas",
        "opposition",
        "fort",
        "« X ne sont pas A, ils sont B »",
        r"\b(?:ne\s+sont|n'est)\s+pas\b[^.;!?]{1,80},\s*(?:ils?|elles?|c'|ce)\s*(?:sont|est)\b"
        r"|\bne\s+(?:se\s+)?\w+\s+pas\b[^.;,!?]{0,40},\s*(?:ils?|elles?)\s+(?:se\s+)?\w+",
        "Dire B directement.",
    ),
    m(
        "opposition-symetrique",
        "opposition",
        "fort",
        "« il fait A, il ne fait pas B »",
        rf"\b{PRONOMS}\s+(?!ne\b|n')[^.;,!?]{{2,60}},\s*{PRONOMS}\s+(?:ne\s+|n')[^.;!?]{{1,60}}\b(?:pas|jamais|plus)\b"
        rf"|\b{PRONOMS}\s+(?:ne\s+|n')[^.;,!?]{{1,50}}\b(?:pas|jamais)\b[^.;,!?]{{0,40}},\s*{PRONOMS}\s+(?!ne\b|n')\w",
        "Garder la moitié qui informe. La symétrie est un tic de rythme.",
    ),
    m(
        "opposition-plutot-que",
        "opposition",
        "moyen",
        "« plutôt que », « et non », « non seulement »",
        r"\bplutôt\s+qu(?:e\b|')(?!\s*(?:d'un\s+|un\s+)?vidéoprojecteur)|\bloin\s+d(?:e|u|es|')\s|\bet\s+non\s+(?:pas\s+)?" + ARTICLE + r"|\bnon\s+pas\b|\bnon\s+seulement\b|\bpas\s+seulement\b"
        r"|\bplus\s+qu'une?\s+(?:simple\s+)?\w+|\bmoins\s+une?\s+[^.,;]{1,30}\squ'une?\b",
        "Dire ce qu'on fait, sans le repoussoir.",
    ),
    m(
        "signal-importance",
        "cloture",
        "fort",
        "Signaler l'importance au lieu de la montrer (tic mesuré d'Opus 5.5)",
        r"\b(?:c'est\s+là\s+que\s+tout\s+se\s+joue|ce\s+qui\s+compte(?:\s+vraiment|\s+le\s+plus)?|pourquoi\s+(?:c'est|cela\s+est|ça\s+est)\s+important|tout\s+aussi\s+important|(?:c'est|ça|cela)\s+compte|(?:ça|cela)\s+change\s+tout|c'est\s+(?:capital|déterminant|décisif))\b",
        "Supprimer la phrase et laisser le fait (chiffre, conséquence, coût) porter l'importance.",
    ),
    m(
        "gain-sans-contrepartie",
        "phrase",
        "moyen",
        "Gain sans contrepartie (« sans sacrifier », « sans surcoût »)",
        r"\bsans\s+(?:sacrifier|compromettre|perdre|renoncer|alourdir|surcoût|friction|effort|contrainte)\b",
        "Nommer le coût réel, ou supprimer la promesse.",
    ),
    m(
        "superlatif-prudent",
        "phrase",
        "moyen",
        "Superlatif hésitant (« sans doute le plus »)",
        r"\b(?:sans\s+doute|probablement|peut-être|certainement|de\s+loin)\s+(?:le|la|les|l')\s*(?:plus|moins|meilleure?s?|seule?s?)\b",
        "Donner la comparaison chiffrée, ou retirer le superlatif.",
    ),
    m(
        "langage-serviable",
        "phrase",
        "moyen",
        "Langage serviable (« peut vous aider à »)",
        r"\bpeu(?:t|vent)\s+vous\s+aider\b|\bpermet(?:tent)?\s+de\s+faciliter\b|\bvous\s+facilite(?:ra)?\b|\bvous\s+simplifie(?:ra)?\s+la\s+vie\b",
        "Dire ce que l'outil fait, avec son sujet et son verbe.",
    ),
    m(
        "transition-feuilleton",
        "annonce",
        "moyen",
        "Transition de feuilleton (« Pour la suite », « Reste à savoir »)",
        r"\b(?:pour\s+la\s+suite|reste\s+à\s+savoir|une\s+couche\s+supplémentaire|à\s+plus\s+long\s+terme,|dans\s+un\s+second\s+temps,|à\s+terme,)",
        "Passer au point suivant sans transition, le titre de section suffit.",
    ),
    m(
        "opposition-jamais",
        "opposition",
        "moyen",
        "« X, jamais Y »",
        r",\s+jamais\s+" + ARTICLE + r"\b",
        "Une règle s'énonce une fois, au positif, ou comme interdit explicite dans une liste de règles.",
    ),
    m(
        "phrase-pas-de",
        "opposition",
        "fort",
        "Phrase courte qui commence par « Pas »",
        r"(?:^|(?<=[.!?:]\s))Pas\s+(?:de|d'|un|une|des|le|la|les|à|pour|sur|en|question|besoin)\b[^.!?]{0,60}[.!?]",
        "Annoncer ce qui est fait. La négation en ouverture de phrase est une pose.",
        flags=0,
    ),
    # --- Clôtures et annonces ----------------------------------------------
    m(
        "cloture-cest-ce-qui",
        "cloture",
        "fort",
        "Clôture « C'est ce qui… », « C'est là que… »",
        r"\b(?:et\s+)?c'est\s+(?:ce\s+qui|ce\s+que|là\s+que|là\s+où|la\s+réponse|exactement|précisément|tout\s+l'enjeu|toute\s+la\s+différence|la\s+clé|le\s+cœur|pourquoi)\b",
        "Couper la phrase : la conséquence a déjà été montrée, ou elle doit l'être par un fait.",
    ),
    m(
        "cloture-aphorisme",
        "cloture",
        "moyen",
        "Formule de morale",
        r"\b(?:tout\s+l'enjeu|la\s+clé\s+(?:est|réside)|le\s+vrai\s+sujet|la\s+vraie\s+question|le\s+sujet,?\s+c'est|l'enjeu,?\s+c'est|voilà\s+(?:pourquoi|ce\s+qui)|la\s+bonne\s+nouvelle)\b",
        "Supprimer la morale ou la remplacer par le fait qui la prouve.",
    ),
    m(
        "meta-annonce",
        "annonce",
        "fort",
        "Annonce méta (« Concrètement », « tient en N », « Deux lectures »)",
        r"\b(?:concrètement|(?<!mise )(?<!mettre )en\s+pratique|autrement\s+dit|en\s+d'autres\s+termes|dit\s+autrement|en\s+clair(?=\s*[,:])|en\s+somme|en\s+résumé|au\s+final|en\s+définitive|pour\s+résumer|pour\s+faire\s+simple|bref)\b"
        r"|\btient\s+en\s+(?:deux|trois|quatre|cinq|six|sept|huit|\d+)\b"
        r"|(?:^|(?<=[.!?]\s))(?:deux|trois|quatre|cinq)\s+(?:lectures|constats|enseignements|messages|raisons|points|leçons)\s*[.:]"
        r"|\bce\s+que\s+nous\s+retenons\b|\bvoici\s+(?:ce|pourquoi|comment|les|notre|nos)\b|\ble\s+constat\s+est\b",
        "Entrer dans le contenu sans l'annoncer.",
    ),
    m(
        "annonce-deux-points",
        "annonce",
        "moyen",
        "Étiquette suivie de deux-points (« Les faits : »)",
        r"(?:^|(?<=[.!?]\s))(?:le|la|les|l'|notre|nos|un|une)\s?[\wéèêàâîôûç'-]{2,20}(?:\s[\wéèêàâîôûç'-]{2,20})?\s?:(?:\s+\S|\s*$)",
        "Écrire la phrase entière. Deux-points d'annonce : un par section au plus.",
    ),
    m(
        "suspense",
        "annonce",
        "fort",
        "Question de suspense (« Le résultat ? »)",
        r"\b(?:le\s+résultat|la\s+raison|la\s+réponse|la\s+suite|le\s+problème|le\s+hic|la\s+solution|pourquoi)\s*\?",
        "Donner l'information dans la phrase.",
    ),
    # --- Tournures de phrase -----------------------------------------------
    m(
        "participe-commentaire",
        "phrase",
        "moyen",
        "Participe présent de commentaire en fin de phrase",
        r",\s+(?:soulignant|permettant|offrant|garantissant|renforçant|ouvrant|illustrant|traduisant|reflétant|témoignant|confirmant|démontrant|assurant|facilitant|favorisant)\b"
        r"|,\s+ce\s+qui\s+(?:permet|règle|garantit|évite|simplifie|facilite|renforce|ouvre|souligne|montre|confirme)\b",
        "Couper la fin de phrase, ou en faire une phrase avec un sujet.",
    ),
    m(
        "evitement-est",
        "phrase",
        "faible",
        "Évitement de « est » (« constitue », « s'impose comme »)",
        r"\b(?:se\s+positionne\s+comme|s'impose\s+comme|s'affirme\s+comme|constituent?|représentent?|fait\s+office\s+de|s'avèrent?|se\s+révèlent?|se\s+veut)\b",
        "Écrire « est ».",
    ),
    m(
        "prudence-empilee",
        "phrase",
        "moyen",
        "Prudence empilée (« peut permettre de »)",
        r"\b(?:peut|peuvent|pourrait|pourraient)\s+(?:permettre|contribuer|aider|favoriser|apporter|faciliter)\b|\bil\s+semble(?:rait)?\b|\bsemblent?\s+(?:indiquer|montrer|suggérer)\b",
        "Affirmer, ou écrire ce qu'on ne sait pas et comment on le saura.",
    ),
    m(
        "enumeration-negative",
        "phrase",
        "moyen",
        "Anaphore négative (« aucun X, aucun Y, aucune Z »)",
        r"\b(aucune?|sans|ni)\b[^.;!?]{1,40},\s*\1\b[^.;!?]{1,40},\s*(?:et\s+)?\1\b",
        "Une phrase avec un verbe : « Aucun des quinze n'a de propriétaire ni de test. »",
    ),
    m(
        "negation-isolee",
        "opposition",
        "moyen",
        "Négation courte isolée, suivie de l'affirmation",
        r"(?:^|(?<=[.!?]\s)|(?<=\*\*\s))(?i:ce|il|elle|le|la|les|l'|cela|ça)\b[^.!?*]{0,50}\b(?:n'est|ne\s+sont|n'a|ne\s+\w+)\s+pas\b[^.!?]{0,40}\.(?:\s+[A-ZÀ-Ý0-9]|\s*$)",
        "Commencer par ce qui est vrai. Le lecteur n'avait pas l'idée qu'on écarte.",
        flags=0,
    ),
    m(
        "gras-sentence",
        "forme",
        "moyen",
        "Phrase entière en gras qui sert de morale",
        r"(?<=[.!?»)]\s)\*\*[A-ZÀ-Ý][^*]{25,}[.!]\*\*",
        "Retirer le gras, et souvent la phrase : le paragraphe l'a déjà dit.",
        flags=0,
    ),
    m(
        "tutoiement",
        "forme",
        "fort",
        "Tutoiement dans un livrable client",
        r"\b(?:tu|toi|ton|ta|tes)\b(?!-)",
        "Vouvoyer : c'est un livrable client. La synthèse interne, elle, peut tutoyer.",
    ),
    m(
        "symbole-fleche",
        "forme",
        "moyen",
        "Flèche, emoji ou symbole à la place d'un verbe",
        r"→|⇒|✅|❌|⚠|≈|🟠|🔴|🟢|🟡|🚀|👉",
        "Écrire le verbe : « donc », « devient », « permet ».",
        flags=0,
    ),
    m(
        "tiret-cadratin",
        "forme",
        "fort",
        "Tiret cadratin ou demi-cadratin d'incise",
        r"—|\s–\s",
        "Virgule, parenthèse, deux-points, ou deux phrases.",
        flags=0,
    ),
]

# Lexique : comptés, signalés quand ils reviennent. Ce ne sont pas des interdits.
LEXIQUE: dict[str, str] = {
    r"tir(?:er|ons|ez|e) parti": "tirer parti",
    r"capitalis(?:er|ons|ez|e) sur": "capitaliser sur",
    r"leviers?": "levier",
    r"robustes?|robustesse": "robuste",
    r"fiables?|fiabilis\w+": "fiable, fiabiliser",
    r"cruciale?s?|cruciaux": "crucial",
    r"essentiel(?:le)?s?": "essentiel",
    r"incontournables?": "incontournable",
    r"véritables?|véritablement": "véritable",
    r"(?:points?|rôles?|enjeux|enjeu|facteurs?|éléments?|étapes?|chiffres?|moments?) clés?": "« … clé »",
    r"écosystèmes?": "écosystème",
    r"synergies?": "synergie",
    r"holistiques?": "holistique",
    r"pleinement": "pleinement",
    r"réellement": "réellement",
    r"concrète?s?": "concret",
    r"pragmatiques?|pragmatisme": "pragmatique",
    r"structurante?s?": "structurant",
    r"fluides?|fluidifi\w+": "fluide",
    r"en profondeur": "en profondeur",
    r"de bout en bout": "de bout en bout",
    r"à part entière": "à part entière",
    r"pierre angulaire": "pierre angulaire",
    r"gagne(?:nt)? à être": "gagne à être",
    r"s'inscri(?:t|vent|re) dans": "s'inscrire dans",
    r"mett(?:re|ons|ent|ez) en (?:lumière|avant|évidence)": "mettre en lumière / en avant",
    r"jou(?:er|e|ent) un rôle": "jouer un rôle",
    r"en outre": "en outre",
    r"par ailleurs": "par ailleurs",
    r"de plus,": "de plus,",
    r"il est (?:important|essentiel|crucial) de": "il est important de",
    r"force est de constater": "force est de constater",
    r"il convient de": "il convient de",
    r"permett?(?:re|ent|ant|ra|rait)? de": "permettre de",
    r"systématiques?|systématiquement": "systématique",
    r"sans surcoût|sans friction|sans couture": "sans surcoût / friction",
    r"plug and play|clé en main": "plug and play / clé en main",
    r"solides?|solidité": "solide",
    r"délibérée?s?|(?<!non )(?<!économie d'appels )réfléchie?s?": "réfléchi, délibéré",
    r"significati(?:f|ve|fs|ves)|significativement": "significatif",
    r"pièces? maîtresses?": "pièce maîtresse",
    r"briques?": "brique",
    r"éprouvée?s?|maîtrisée?s?": "éprouvé, maîtrisé",
    r"le bon (?:moment|outil|niveau|réflexe)": "le bon moment / outil",
    r"en toute franchise|honnêtement": "honnêtement",
    r"changer la donne|sans précédent|révolutionn\w+|game changer": "emphase",
}
LEXIQUE_RE = [(re.compile(r"\b(?:" + p + r")\b", re.IGNORECASE), lib) for p, lib in LEXIQUE.items()]

POIDS = {"fort": 1.0, "moyen": 0.5, "faible": 0.25}

# Seuils, en points pour 1 000 mots de texte rédigé (calibrés sur le corpus Hoko, novembre 2026).
SEUIL_OK = 2.0
SEUIL_A_CORRIGER = 5.0

# ---------------------------------------------------------------------------
# Lecture du document
# ---------------------------------------------------------------------------


DETERMINANTS = set("""le la les l un une des du de d au aux ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs
il elle ils elles on nous vous je j tu qui que qu chaque tout toute tous toutes aucun aucune plusieurs certains certaines
si quand lorsque comme pour par en dans sur avec sans selon depuis après avant puis et mais ou donc or ni car
deux trois quatre cinq six sept huit neuf dix douze quinze vingt cent""".split())
VERBES = re.compile(
    r"\b(?!(?:client|agent|patient|talent|parent|accent|argent|cent|dent|vent|présent|absent|urgent|différent|récent|fréquent|référent|continent|incident|excellent|intelligent|cohérent|transparent|pertinent|suffisant|souvent|comment|seulement|vraiment|notamment|actuellement|également|directement)\b)(?:est|sont|était|étaient|sera|seront|serait|a|ont|avait|avaient|aura|auront|fait|font|peut|peuvent|doit|doivent|"
    r"va|vont|reste|restent|passe|passent|vient|viennent|tient|tiennent|devient|deviennent|permet|permettent|"
    r"faut|suffit|semble|gagne|gagnent|envoie|envoient|exige|exigent|expose|exposent|existe|existent|dépend|dépendent|couvre|couvrent|porte|portent|part|partent|sert|servent|"
    r"suit|suivent|change|changent|livre|livrons|lit|lisent|voit|voient|sait|savent|dit|disent|met|mettent|prend|prennent|"
    r"s'\w+|n'\w+|\w+(?:ons|ez)|\w+(?:ait|aient|era|eront|erait)|\w{2,}(?:ient|oit|uit|isit)|\w{2,}(?<!m)ent)\b",
    re.IGNORECASE,
)


def phrase_nominale(phrase: str) -> bool:
    """Phrase d'au moins sept mots qui ne commence ni par un déterminant ni par un pronom, sans verbe conjugué courant."""
    mots = re.findall(r"[\wÀ-ÿ'-]+", phrase.replace("**", ""))
    if len(mots) < 7:
        return False
    premier = mots[0].split("'")[0].lower()
    if premier in DETERMINANTS or not mots[0][:1].isupper():
        return False
    return not VERBES.search(phrase)


@dataclass
class Ligne:
    numero: int
    texte: str  # texte nettoyé (citations retirées)
    brut: str
    section: str
    genre: str  # "titre", "tableau", "puce", "paragraphe"


@dataclass
class Occurrence:
    code: str
    ligne: int
    section: str
    extrait: str


@dataclass
class Rapport:
    mots: int
    occurrences: list[Occurrence] = field(default_factory=list)
    lexique: dict[str, list[int]] = field(default_factory=dict)
    puces: int = 0
    puces_grasses: int = 0
    paragraphes: int = 0
    paragraphes_gras: int = 0
    gras: int = 0
    deux_points: int = 0
    phrases: int = 0
    nominales: list = field(default_factory=list)


GUILLEMETS = re.compile(r"«[^»]{0,600}»")
CODE_EN_LIGNE = re.compile(r"`[^`]*`")
LIEN = re.compile(r"\[([^\]]*)\]\([^)]*\)")
GRAS = re.compile(r"\*\*[^*]+\*\*")
PUCE = re.compile(r"^\s*(?:[-*+]|\d+[.)])\s+")


def normaliser(texte: str) -> str:
    return texte.replace("’", "'").replace("\u00a0", " ").replace("\u202f", " ")


def lire(texte: str) -> list[Ligne]:
    lignes = normaliser(texte).split("\n")
    sortie: list[Ligne] = []
    i = 0
    if lignes and lignes[0].strip() == "---":
        for j in range(1, len(lignes)):
            if lignes[j].strip() == "---":
                i = j + 1
                break
    section = "(début)"
    dans_code = False
    dans_commentaire = False
    for n in range(i, len(lignes)):
        brut = lignes[n]
        s = brut.strip()
        if s.startswith("```") or s.startswith("~~~"):
            dans_code = not dans_code
            continue
        if dans_code:
            continue
        if dans_commentaire:
            if "-->" in s:
                dans_commentaire = False
            continue
        if s.startswith("<!--"):
            if "-->" not in s:
                dans_commentaire = True
            continue
        if not s or s.startswith(">") or re.fullmatch(r"[-*_ ]{3,}", s):
            continue
        texte = CODE_EN_LIGNE.sub(" ", s)
        texte = LIEN.sub(r"\1", texte)
        texte = GUILLEMETS.sub("« … »", texte)
        if s.startswith("#"):
            section = s.lstrip("#").strip()
            genre = "titre"
        elif s.startswith("|"):
            if re.fullmatch(r"\|[\s:|-]+\|?", s):
                continue
            genre = "tableau"
        elif PUCE.match(s):
            genre = "puce"
        else:
            genre = "paragraphe"
        sortie.append(Ligne(n + 1, texte, brut, section, genre))
    return sortie


def compter_mots(texte: str) -> int:
    return len(re.findall(r"[\wÀ-ÿ'-]+", texte))


def extrait(texte: str, debut: int, fin: int, marge: int = 40) -> str:
    a = max(0, debut - marge)
    b = min(len(texte), fin + marge)
    s = texte[a:b].replace("**", "").strip()
    return ("…" if a > 0 else "") + s + ("…" if b < len(texte) else "")


def analyser(texte: str) -> Rapport:
    lignes = lire(texte)
    redige = [l for l in lignes if l.genre != "titre"]
    rapport = Rapport(mots=sum(compter_mots(l.texte) for l in redige))
    premier_h2 = next((l.numero for l in lignes if l.genre == "titre" and l.brut.lstrip().startswith("## ")), 0)
    etiquette = re.compile(r"^\*\*[^*]{1,40}\*\*\s*:|^\*\*[^*]{1,40}:\*\*|^\*\*[^*]{1,30}\*\*\s*$")
    for l in redige:
        # Les cellules d'un tableau sont analysées une à une, sans le gras des en-têtes.
        segments = [c.strip() for c in l.texte.strip("|").split("|")] if l.genre == "tableau" else [PUCE.sub("", l.texte)]
        for seg in segments:
            if not seg:
                continue
            for motif in MOTIFS:
                for hit in motif.regex.finditer(seg):
                    rapport.occurrences.append(Occurrence(motif.code, l.numero, l.section, extrait(seg, hit.start(), hit.end())))
            for rx, lib in LEXIQUE_RE:
                for _ in rx.finditer(seg):
                    rapport.lexique.setdefault(lib, []).append(l.numero)
            if l.genre != "tableau":
                rapport.phrases += max(1, len(re.findall(r"[.!?](?:\s|$)", seg)))
                rapport.deux_points += len(re.findall(r"\s:\s", seg))
                rapport.gras += len(GRAS.findall(seg))
        if l.genre == "paragraphe" and l.numero >= premier_h2 and not re.match(r"^\*[^*]", l.texte):
            # Une étiquette en gras en tête (« **Notre angle.** ») n'est pas une phrase.
            texte = re.sub(r"^\*\*[^*]+\*\*\s*", "", l.texte)
            for ph in re.split(r"(?<=[.!?])\s+", texte.replace("**", "")):
                # Un champ « Étiquette : valeur » n'est pas une phrase non plus.
                if re.match(r"^[^:.]{1,40}\s:\s", ph):
                    continue
                if phrase_nominale(ph):
                    rapport.nominales.append((l.numero, ph[:90]))
        if l.numero < premier_h2:
            continue
        corps = PUCE.sub("", l.texte)
        if l.genre == "puce":
            rapport.puces += 1
            if corps.startswith("**") and not etiquette.match(corps):
                rapport.puces_grasses += 1
        elif l.genre == "paragraphe":
            rapport.paragraphes += 1
            if corps.startswith("**") and not etiquette.match(corps):
                rapport.paragraphes_gras += 1
    return rapport


# ---------------------------------------------------------------------------
# Verdict
# ---------------------------------------------------------------------------

MOTIFS_PAR_CODE = {mo.code: mo for mo in MOTIFS}


def score(r: Rapport) -> float:
    if r.mots == 0:
        return 0.0
    points = sum(POIDS[MOTIFS_PAR_CODE[o.code].gravite] for o in r.occurrences)
    # Le gras en tête de puce ou de paragraphe ne compte qu'au-delà d'un bloc sur quatre.
    blocs = r.puces + r.paragraphes
    gras_tete = r.puces_grasses + r.paragraphes_gras
    if blocs >= 8 and gras_tete > blocs / 4:
        points += (gras_tete - blocs / 4) * 0.25
    points += len(r.nominales) * POIDS["faible"]
    # Les deux-points ne comptent qu'au-delà d'un pour cinq phrases.
    if r.phrases >= 20 and r.deux_points > r.phrases / 5:
        points += (r.deux_points - r.phrases / 5) * 0.25
    return round(points * 1000 / r.mots, 1)


def verdict(s: float) -> str:
    if s <= SEUIL_OK:
        return "correct"
    if s <= SEUIL_A_CORRIGER:
        return "à reprendre"
    return "à corriger"


def en_dict(r: Rapport, chemin: str) -> dict:
    s = score(r)
    return {
        "fichier": chemin,
        "mots": r.mots,
        "score": s,
        "verdict": verdict(s),
        "motifs": {
            mo.code: [o.__dict__ for o in r.occurrences if o.code == mo.code]
            for mo in MOTIFS
            if any(o.code == mo.code for o in r.occurrences)
        },
        "lexique": {k: v for k, v in sorted(r.lexique.items(), key=lambda kv: -len(kv[1]))},
        "phrases_nominales": [{"ligne": n, "extrait": e} for n, e in r.nominales],
        "densites": {
            "puces_commencant_en_gras": f"{r.puces_grasses}/{r.puces}",
            "paragraphes_commencant_en_gras": f"{r.paragraphes_gras}/{r.paragraphes}",
            "gras_pour_1000_mots": round(r.gras * 1000 / r.mots, 1) if r.mots else 0,
            "deux_points_pour_10_phrases": round(r.deux_points * 10 / r.phrases, 1) if r.phrases else 0,
        },
    }


def afficher(r: Rapport, chemin: str, max_par_motif: int) -> str:
    d = en_dict(r, chemin)
    out = [
        f"Signatures IA : {chemin} ({r.mots} mots rédigés)",
        f"Score : {d['score']} pour 1 000 mots (correct ≤ {SEUIL_OK}, à corriger > {SEUIL_A_CORRIGER}). Verdict : {d['verdict']}.",
        "",
    ]
    ordre = {"fort": 0, "moyen": 1, "faible": 2}
    for mo in sorted(MOTIFS, key=lambda x: ordre[x.gravite]):
        occ = [o for o in r.occurrences if o.code == mo.code]
        if not occ:
            continue
        out.append(f"[{mo.gravite}] {mo.libelle} : {len(occ)}  ({mo.code})")
        out.append(f"    → {mo.conseil}")
        for o in occ[:max_par_motif]:
            out.append(f"    L{o.ligne} [{o.section[:40]}] {o.extrait}")
        if len(occ) > max_par_motif:
            out.append(f"    … et {len(occ) - max_par_motif} autres")
        out.append("")
    if r.nominales:
        out.append(f"[faible] Phrases nominales en paragraphe (sans verbe conjugué repéré) : {len(r.nominales)}")
        out.append("    → Donner un sujet et un verbe : qui fait quoi. Heuristique : vérifier chaque cas.")
        for n, e in r.nominales[:max_par_motif]:
            out.append(f"    L{n} {e}")
        out.append("")
    de = d["densites"]
    out.append("Mise en forme (étiquettes « **X** : » et en-tête avant le premier titre ## exclus) :")
    out.append(f"    puces commençant en gras : {de['puces_commencant_en_gras']} (au-delà d'une sur trois, c'est un tic)")
    out.append(f"    paragraphes commençant en gras : {de['paragraphes_commencant_en_gras']}")
    out.append(f"    passages en gras : {de['gras_pour_1000_mots']} pour 1 000 mots")
    out.append(f"    deux-points : {de['deux_points_pour_10_phrases']} pour 10 phrases")
    if r.lexique:
        out.append("")
        out.append("Lexique à surveiller (occurrences, lignes) :")
        for lib, ls in list(d["lexique"].items()):
            out.append(f"    {lib} : {len(ls)}  (L{', L'.join(str(x) for x in ls[:8])}{'…' if len(ls) > 8 else ''})")
    return "\n".join(out)


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("fichier", help="chemin du livrable Markdown, ou « - » pour l'entrée standard")
    p.add_argument("--json", action="store_true", help="sortie JSON")
    p.add_argument("--max", type=int, default=8, help="occurrences affichées par motif (défaut 8)")
    p.add_argument("--strict", action="store_true", help="code de sortie 1 si le verdict est « à corriger »")
    a = p.parse_args(argv)
    if a.fichier == "-":
        texte, chemin = sys.stdin.read(), "(entrée standard)"
    else:
        with open(a.fichier, encoding="utf-8") as f:
            texte, chemin = f.read(), a.fichier
    r = analyser(texte)
    if a.json:
        print(json.dumps(en_dict(r, chemin), ensure_ascii=False, indent=2))
    else:
        print(afficher(r, chemin, a.max))
    return 1 if a.strict and verdict(score(r)) == "à corriger" else 0


if __name__ == "__main__":
    sys.exit(main())
