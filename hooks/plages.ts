import type { Plage, Plages } from '../types'

/*
 * Les plages de travail avec l'agent : ce que le mod mesure pour proposer du
 * temps au cockpit (lot C du suivi du temps).
 *
 * Une plage s'ouvre au premier signe d'activité (un message de la personne, un
 * tour de l'agent qui se termine) et s'allonge à chaque signe suivant. Une
 * pause de plus de quinze minutes la ferme, minuit aussi : une proposition
 * tient dans un jour de Paris. Le temps actif est la somme des écarts entre
 * deux signes rapprochés : l'agent qui travaille, la personne qui le lit.
 *
 * **Rien de ceci ne déclare du temps.** Le cockpit reçoit des propositions,
 * que la personne confirme ou écarte dans Mon temps.
 */

/** Au-delà, la personne a fait autre chose : la plage se ferme. */
export const PAUSE_MS = 15 * 60 * 1000
/** En deçà, une plage ne vaut pas une proposition : un coup d'œil, une question. */
export const SEUIL_PROPOSITION_MS = 10 * 60 * 1000
/** Une plage qui s'allonge ne se redépose pas plus souvent. */
export const REDEPOT_MS = 10 * 60 * 1000

const JOUR_DE_PARIS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' })

export function jourDeParis(ms: number): string {
  return JOUR_DE_PARIS.format(new Date(ms))
}

export function plagesVides(session: string): Plages {
  return { session, liste: [] }
}

/**
 * Les plages, après un signe d'activité à l'instant `maintenant`. `tour` : le
 * signe est la fin d'un tour de l'agent, qui compte dans le libellé.
 */
export function noter(plages: Plages, maintenant: number, tour: boolean): Plages {
  const liste = [...plages.liste]
  const derniere = liste[liste.length - 1]
  const continue_ =
    derniere !== undefined &&
    maintenant >= derniere.fin &&
    maintenant - derniere.fin <= PAUSE_MS &&
    jourDeParis(maintenant) === jourDeParis(derniere.debut)
  if (continue_) {
    liste[liste.length - 1] = {
      ...derniere,
      fin: maintenant,
      actifMs: derniere.actifMs + (maintenant - derniere.fin),
      tours: derniere.tours + (tour ? 1 : 0),
    }
  } else {
    liste.push({
      debut: maintenant,
      fin: maintenant,
      actifMs: 0,
      tours: tour ? 1 : 0,
      deposeMs: null,
      deposeA: null,
    })
  }
  return { ...plages, liste }
}

/**
 * Les plages à déposer maintenant, par leur rang : assez longues, et dont le
 * temps a bougé depuis le dernier dépôt. La plage en cours ne se redépose
 * qu'après `REDEPOT_MS` ; une plage fermée, tout de suite. `fin` : la session
 * se termine, tout part.
 */
export function aDeposer(plages: Plages, maintenant: number, fin: boolean): number[] {
  const derniere = plages.liste.length - 1
  return plages.liste.flatMap((plage, rang) => {
    if (plage.actifMs < SEUIL_PROPOSITION_MS || plage.deposeMs === plage.actifMs) return []
    const enCours = rang === derniere && !fin && maintenant - plage.fin <= PAUSE_MS
    if (enCours && plage.deposeA !== null && maintenant - plage.deposeA < REDEPOT_MS) return []
    return [rang]
  })
}

export function marquerDeposees(plages: Plages, rangs: readonly number[], maintenant: number): Plages {
  return {
    ...plages,
    liste: plages.liste.map((plage, rang) =>
      rangs.includes(rang) ? { ...plage, deposeMs: plage.actifMs, deposeA: maintenant } : plage,
    ),
  }
}

/** `owner/nom` d'une adresse de dépôt git, ou `null`. */
export function depotDe(remote: string | null): string | null {
  if (remote === null) return null
  const trouve = /[:/]([^/:]+\/[^/]+?)(?:\.git)?\/?$/.exec(remote.trim())
  return trouve?.[1]?.toLowerCase() ?? null
}

/** Le dernier segment d'un chemin : le dossier de la session. */
export function dossierDe(chemin: string): string {
  return chemin.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || chemin
}

export type Contexte = {
  session: string
  /** `owner/nom` du dépôt, ou `null` hors dépôt ou sans remote. */
  depot: string | null
  dossier: string
  /** La portée qu'un outil du cockpit a reçue dans cette session (`project:demo`). */
  portee: string | null
}

/** Une plage dans la forme qu'attend `propose_time`. */
export function proposition(plage: Plage, rang: number, contexte: Contexte) {
  const ou = contexte.depot ?? contexte.dossier
  const tours = `${plage.tours} tour${plage.tours > 1 ? 's' : ''} avec l’agent`
  return {
    source: 'agent' as const,
    id: `${contexte.session}#${rang + 1}`,
    start: new Date(plage.debut).toISOString(),
    end: new Date(plage.fin).toISOString(),
    active_minutes: Math.max(1, Math.min(960, Math.round(plage.actifMs / 60_000))),
    label: `${ou}, ${tours}`.slice(0, 200),
    signals: contexte.depot === null ? [`dir:${contexte.dossier}`] : [`repo:${contexte.depot}`],
    ...(contexte.portee === null ? {} : { scope: contexte.portee }),
  }
}
