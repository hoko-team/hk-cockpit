import type { Charge, ChargePersonne, Etape, Mission, Semaine } from '../types'

/*
 * Les garde-fous du mod : deux écritures du modèle que la personne doit voir
 * passer avant qu'elles partent.
 *
 * Ce sont des règles **souples**. Déclarer 11 h, ou confier une étape à
 * quelqu'un dont la semaine est pleine, peut être voulu : le serveur ne doit
 * pas le refuser. Mais l'agent écrit sans voir ce que la personne verrait. Le
 * mod retient donc l'appel, dit pourquoi, et la personne tranche dans la
 * demande de permission habituelle. Une règle dure (un rang, un prérequis
 * bloquant, une relecture avant envoi) appartient au serveur, pas ici.
 *
 * Tout est pur : le module `register` ne fait que lire l'état et brancher.
 */

/** Une entrée seule au-delà de 10 h ressemble à une erreur d'unité (« 2d » pour « 2h »). */
export const ENTREE_SUSPECTE_MINUTES = 10 * 60
/** Au-delà de 50 h déclarées dans la semaine, on vérifie avant d'en ajouter. */
export const SEMAINE_SUSPECTE_MINUTES = 50 * 60
/** Le jour type du serveur (`DEFAULT_WORKDAY_MINUTES`) : ce que vaut un « 1d ». */
const JOUR_TYPE_MINUTES = 8 * 60

/**
 * Une durée saisie, en minutes, lue comme `parseDuration` du serveur :
 * « 2h30 », « 2.5h », « 2,5 h », « 150m », « 150 min », « 0.5d », « 0,5 j »,
 * un nombre seul en heures. `null` si illisible : le serveur la refusera de
 * lui-même, le garde n'a rien à en dire.
 *
 * Pas d'arrondi au quart d'heure : le garde compare des ordres de grandeur.
 */
export function minutesSaisies(saisie: string): number | null {
  const texte = saisie.trim().toLowerCase().replace(/\s+/g, '').replace(',', '.')
  const hm = /^(\d{1,2})h(\d{1,2})(?:m|min)?$/.exec(texte)
  if (hm !== null) {
    const minutes = Number(hm[2])
    return minutes >= 60 ? null : Number(hm[1]) * 60 + minutes
  }
  const seul = /^(\d{1,4}(?:\.\d{1,2})?)(m|min|mn|h|d|j)?$/.exec(texte)
  if (seul === null) return null
  const valeur = Number(seul[1])
  switch (seul[2] ?? 'h') {
    case 'm':
    case 'min':
    case 'mn':
      return valeur
    case 'h':
      return valeur * 60
    default:
      return valeur * JOUR_TYPE_MINUTES
  }
}

/** « 150 » → « 2 h 30 », comme le serveur l'écrit. */
export function heures(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const reste = Math.round(minutes % 60)
  if (h === 0) return `${reste} min`
  return reste === 0 ? `${h} h` : `${h} h ${String(reste).padStart(2, '0')}`
}

/**
 * La personne a-t-elle parlé de temps dans son dernier message ? Une
 * déclaration se fait en son nom, et c'est elle qui la demande : un agent qui
 * déclare de lui-même se trompe de rôle, même quand la durée est juste.
 *
 * Volontairement large : on cherche une intention, pas une commande exacte.
 * « déclare 1 h 15 », « mets 2h sur le cadrage », « log time », « pointe ma
 * matinée » passent ; « corrige le test » ne passe pas.
 */
export function demandeUneDeclaration(message: string | null): boolean {
  if (message === null) return false
  return /d[ée]clar|saisi|point(?:e|er)\b|\btemps\b|log[ _-]?time|timesheet|\d\s*(?:h|min|j|jours?|heures?)\b|demi[- ]journ|matin[ée]e|apr[èe]s[- ]midi|journ[ée]e/i.test(
    message,
  )
}

/**
 * Ce qui, dans une déclaration que le modèle s'apprête à faire, mérite que la
 * personne la voie. `null` : rien à signaler, l'appel suit son cours.
 */
export function gardeTemps(args: {
  duree: string
  portee: string
  dernierMessage: string | null
  semaine: Semaine | null
  porteeActive: string | null
}): string | null {
  const { duree, portee, dernierMessage, semaine, porteeActive } = args
  const motifs: string[] = []
  const minutes = minutesSaisies(duree)

  if (!demandeUneDeclaration(dernierMessage)) {
    motifs.push('vous n’avez pas demandé de déclaration dans votre dernier message')
  }
  if (minutes !== null && minutes > ENTREE_SUSPECTE_MINUTES) {
    motifs.push(`${heures(minutes)} en une seule entrée, erreur d’unité ?`)
  }
  if (minutes !== null && semaine !== null) {
    const total = semaine.minutes + minutes
    if (total > SEMAINE_SUSPECTE_MINUTES) {
      motifs.push(`la semaine passerait à ${heures(total)}`)
    }
  }
  if (porteeActive !== null && porteeActive !== portee) {
    motifs.push(`la session a porté sur ${porteeActive}`)
  }

  if (motifs.length === 0) return null
  const texte = `Déclarer « ${duree} » sur ${portee} : ${motifs.join(' ; ')}`
  return texte.endsWith('?') ? texte : `${texte}.`
}

/**
 * La personne que désigne un `assignee`, telle que la charge la nomme :
 * le libellé exact (prénom et initiale), ou le prénom seul s'il est le seul à
 * le porter.
 * `null` pour « personne », un contact externe ou un nom ambigu : le serveur
 * tranchera, et la charge ne compte pas les contacts externes.
 */
export function trouverPersonne(
  assignee: string,
  personnes: readonly ChargePersonne[],
): ChargePersonne | null {
  const nom = assignee.trim()
  if (nom === '' || nom.toLowerCase() === 'personne') return null
  const exacte = personnes.find((p) => p.label === nom)
  if (exacte !== undefined) return exacte
  const prenom = personnes.filter((p) => p.label.split(' ')[0] === nom)
  return prenom.length === 1 ? (prenom[0] ?? null) : null
}

/**
 * L'étape qu'un `step` désigne, par sa clé ou son identifiant, comme le
 * serveur la résout. Plusieurs candidates (la même clé dans deux missions) :
 * `null`, le serveur demandera laquelle et le garde n'a rien à mesurer.
 */
export function etapeDesignee(missions: readonly Mission[], step: string): Etape | null {
  const candidates = missions
    .flatMap((m) => m.phases.flatMap((p) => p.etapes))
    .filter((e) => e.cle === step || e.id === step)
  return candidates.length === 1 ? (candidates[0] ?? null) : null
}

/** « 2026-10-12 » → « 12/10 » */
function jj(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

function jours(n: number): string {
  return (Math.round(n * 10) / 10).toLocaleString('fr-FR', { maximumFractionDigits: 1 })
}

/**
 * Confier une étape à quelqu'un dont la semaine de l'échéance est déjà
 * saturée. La charge ne connaît que les semaines saturées : une semaine sous
 * la capacité ne dit rien, et c'est la bonne réponse.
 *
 * `semaine` est le lundi de l'échéance prévue de l'étape : `list_steps` ne
 * rend que l'échéance, pas la fenêtre, et le message le dit.
 */
export function gardeAssignation(args: {
  assignee: string
  etape: string
  semaine: string | null
  charge: Charge | null
}): string | null {
  const { assignee, etape, semaine, charge } = args
  if (semaine === null || charge === null) return null
  const personne = trouverPersonne(assignee, charge.personnes)
  if (personne === null) return null
  const deja = personne.saturees[semaine]
  if (deja === undefined) return null
  return (
    `Confier « ${etape} » à ${personne.label} : déjà ${jours(deja)} j la semaine de ` +
    `l’échéance (${jj(semaine)}), pour une capacité de ${jours(charge.capacite)} j.`
  )
}

/**
 * Envoyer son mois ou trancher celui d'un autre : un geste qui engage.
 *
 * Contrairement aux deux gardes ci-dessus, celui-ci **demande toujours**. Un
 * mois envoyé se verrouille ; un mois approuvé engage la facturation ; un
 * refus part chez la personne avec son motif. Rien de cela ne se défait sans
 * un owner, et l'agent ne voit pas ce que la personne relirait avant. `null`
 * seulement pour la liste des mois en attente, qui n'écrit rien.
 */
export function gardeReleve(args: {
  outil: 'submit_timesheet' | 'review_timesheet'
  mois: string | null
  decision: string | null
  motif: string | null
}): string {
  const { outil, mois, decision, motif } = args
  if (outil === 'submit_timesheet') {
    return (
      `Envoyer ${mois === null ? 'le mois précédent' : `le mois « ${mois} »`} à la validation : ` +
      'ses temps se verrouilleront jusqu’à la décision d’un owner.'
    )
  }
  if (decision === 'reject') {
    return `Refuser ce relevé et le rendre à la personne, avec le motif « ${motif ?? ''} ».`
  }
  return 'Approuver ce relevé : ses temps seront figés, et le mois partira en facturation.'
}
