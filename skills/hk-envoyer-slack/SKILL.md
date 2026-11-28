---
name: hk-envoyer-slack
description: Envoie un document ou un message à une personne ou à un canal Slack, par le connecteur Slack. Vérifie avant l'envoi que le destinataire existe, que le contenu ne porte ni nom complet non anonymisé ni information réservée, puis rend compte de ce qui est parti. À utiliser pour « envoie ça sur Slack », « partage le rapport à … », « préviens le canal que … ». N'écrit rien dans un dépôt et ne produit aucun document : elle transmet ce qui existe déjà.
argument-hint: "[fichier ou texte] [destinataire : une personne ou un canal] [message d'accompagnement]"
---

# Envoyer sur Slack

Demande : `$ARGUMENTS`

Cette skill transmet, elle ne rédige pas. Le contenu existe avant elle : un
fichier sur le poste, un document rendu par le cockpit, ou un texte donné dans
la conversation.

## 1. Ce qu'il faut avoir avant d'agir

- **Le contenu** : un chemin de fichier, un document lu par le cockpit, ou un
  texte. Un fichier absent ou illisible arrête la skill avant tout envoi.
- **Le destinataire** : une personne (son nom ou son adresse dans l'espace
  Slack) ou un canal (`#nom`). Cherchez-le dans Slack avant d'envoyer ; un nom
  qui rend plusieurs personnes se tranche en chat, jamais au hasard.
- **Le message d'accompagnement**, une ou deux lignes, s'il y en a un.

Si l'un des trois manque, demandez-le. Ne devinez ni le destinataire ni le
canal : rien dans cette skill ne dit à qui l'agence envoie quoi, et c'est voulu.

## 2. Vérifier avant d'envoyer

- **Anonymisation.** Les personnes citées dans un document de travail s'écrivent
  prénom et initiale (« Claire M. »). Un nom complet dans le contenu se signale
  avant l'envoi, et la personne tranche : corriger, ou envoyer tel quel parce que
  le destinataire l'attend.
- **Confidentialité.** Un chiffre interne, une information RH, un jugement sur
  une personne ou du code d'un client ne part pas vers un canal ou vers quelqu'un
  d'extérieur sans accord explicite. En cas de doute, montrez le passage et
  demandez.
- **Format.** Un fichier Markdown part tel quel, en pièce jointe. Un rendu PDF se
  fait avant, par la personne, hors de cette skill.

## 3. Envoyer

Avant l'appel, montrez en une ligne : le destinataire tel que Slack l'a rendu,
le fichier ou les premières lignes du texte, et le message d'accompagnement.
Attendez l'accord. Puis envoyez : un texte part en message ; un fichier part en
pièce jointe, précédé du message d'accompagnement.

## 4. Rendre compte

Une ligne : ce qui est parti, à qui, et le message. En cas d'échec, le motif
rendu par Slack et ce qu'il faut faire : un destinataire introuvable se
vérifie dans l'espace Slack, un canal privé exige d'y être invité, une
authentification expirée se renouvelle dans `/mcp`.

## Ne pas faire

- Envoyer sans avoir montré le destinataire et le contenu.
- Choisir un canal ou une personne « par défaut » : il n'y en a pas.
- Reformuler ou résumer le document : il part tel qu'il a été validé.
