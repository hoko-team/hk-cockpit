import type { Semaine } from '../types'

/*
 * Le rappel de déclaration : une session de travail un peu longue, un jour
 * ouvré encore vide, et le mod le dit une fois. Il ne déclare rien lui-même :
 * une déclaration se fait au nom de la personne, et c'est elle qui la demande.
 */

/** En deçà, une session ne vaut pas un rappel : un coup d'œil, une question. */
export const SEUIL_RAPPEL_MS = 30 * 60 * 1000

/**
 * La durée d'une session, au quart d'heure le plus proche. C'est une
 * suggestion : la personne la corrige avant de déclarer, et `log_time` arrondit
 * ensuite à sa manière, au quart d'heure supérieur.
 */
export function dureeLisible(ms: number): string {
  const quarts = Math.max(1, Math.round(ms / (15 * 60 * 1000)))
  const heures = Math.floor(quarts / 4)
  const minutes = (quarts % 4) * 15
  if (heures === 0) return `${minutes} min`
  return minutes === 0 ? `${heures} h` : `${heures} h ${minutes}`
}

/**
 * Le texte du rappel, ou `null` s'il n'y a rien à rappeler : semaine pas encore
 * lue, aujourd'hui déjà déclaré ou chômé, session trop courte.
 */
export function rappel(args: {
  semaine: Semaine | null
  dureeMs: number
  portee: string | null
  /**
   * Le mod a déjà proposé ce temps au cockpit (lot C) : le rappel envoie le
   * confirmer, pas le déclarer, sans quoi il compterait deux fois.
   */
  propose?: boolean
}): string | null {
  const { semaine, dureeMs, portee } = args
  if (semaine === null || !semaine.aujourdhuiVide || dureeMs < SEUIL_RAPPEL_MS) return null
  const duree = dureeLisible(dureeMs)
  const ou = portee === null ? '' : ` sur ${portee}`
  if (args.propose === true) {
    return (
      `⏱ ${duree} de session${ou} : ce temps est proposé au cockpit. ` +
      'Confirmez-le dans Mon temps plutôt que de le déclarer.'
    )
  }
  return (
    `⏱ ${duree} de session${ou}, rien de déclaré aujourd’hui. ` +
    `Dites par exemple : « déclare ${duree}${ou} »`
  )
}
