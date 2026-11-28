import type { Besoin, Charge, ChargePersonne, Etape, Mission, Semaine } from '../types'

/*
 * Lecture des réponses texte du cockpit.
 *
 * Provisoire : get_workload, get_timesheet et list_steps ne déclarent pas
 * encore d'`outputSchema`. Le jour où ils rendent un `structuredContent`, ce
 * fichier disparaît. D'ici là, chaque fonction rend `null` sur un texte qu'elle
 * ne reconnaît pas : le mod le signale, il n'affiche pas un zéro.
 */

const ISO = /\d{4}-\d{2}-\d{2}/

/** « 2,5 » → 2.5 */
function nombre(texte: string): number {
  return Number(texte.replace(',', '.'))
}

/** L'inverse de `formatMinutes` : « 3 h 30 », « 8 h », « 45 min », « −1 h ». */
export function minutesDe(texte: string): number {
  const signe = /^[−-]/.test(texte) ? -1 : 1
  const h = /(\d+) h(?: (\d+))?/.exec(texte)
  if (h !== null) return signe * (Number(h[1]) * 60 + Number(h[2] ?? 0))
  const m = /(\d+) min/.exec(texte)
  return m === null ? 0 : signe * Number(m[1])
}

/** Lundi ISO + n jours, sans fuseau. */
export function ajouterJours(iso: string, jours: number): string {
  const date = new Date(`${iso}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + jours)
  return date.toISOString().slice(0, 10)
}

export function lundiDe(iso: string): string {
  const jour = new Date(`${iso}T12:00:00Z`).getUTCDay()
  return ajouterJours(iso, -((jour + 6) % 7))
}

// ---------------------------------------------------------------------------
// get_timesheet (view mine)
// ---------------------------------------------------------------------------

export function lireSemaine(texte: string): Semaine | null {
  const lignes = texte.split('\n')
  const tete = /^Votre temps(?: sur \S+)?, (.+?) : (.+?) déclarées en (\d+) entrée/.exec(
    lignes[0] ?? '',
  )
  if (tete === null) return null
  const manquantsBruts = /^Jours ouvrés sans déclaration : (.+)\.$/.exec(lignes[1] ?? '')
  const jours = manquantsBruts === null ? [] : (manquantsBruts[1] ?? '').split(', ')
  const aujourdhui = /\s*\(aujourd[’']hui\)$/
  return {
    titre: tete[1] ?? '',
    total: tete[2] ?? '',
    minutes: minutesDe(tete[2] ?? ''),
    entrees: Number(tete[3]),
    manquants: jours.filter((jour) => !aujourdhui.test(jour)),
    aujourdhuiVide: jours.some((jour) => aujourdhui.test(jour)),
  }
}

// ---------------------------------------------------------------------------
// get_workload (format summary)
// ---------------------------------------------------------------------------

export function lireCharge(texte: string): Charge | null {
  const lignes = texte.split('\n')
  const fenetre = new RegExp(`Charge du (${ISO.source}) au ${ISO.source} \\((\\d+) semaine`).exec(
    texte,
  )
  if (fenetre === null) return null
  const debut = fenetre[1] ?? ''
  const semaines = Array.from({ length: Number(fenetre[2]) }, (_, i) => ajouterJours(debut, i * 7))
  const capacite = /capacité de ([\d,]+) jours/.exec(texte)
  const volume = /(\d+) mission\(s\) en cours sur (\d+) projet/.exec(texte)
  const avertissement = lignes.find((ligne) => /projets? omis sur/.test(ligne)) ?? null

  const personnes = new Map<string, ChargePersonne>()
  const besoins: Besoin[] = []
  let section: 'saturees' | 'personnes' | 'besoins' | null = null

  for (const ligne of lignes) {
    if (ligne.startsWith('Semaines saturées')) section = 'saturees'
    else if (ligne.startsWith('Collisions')) section = null
    else if (ligne.startsWith('Charge par personne')) section = 'personnes'
    else if (ligne.startsWith('À staffer')) section = 'besoins'
    else if (!ligne.startsWith('- ')) {
      if (ligne.trim() !== '') section = null
      continue
    }
    if (!ligne.startsWith('- ')) continue

    if (section === 'personnes') {
      const p = /^- (.+) : pic ([\d,]+) j, moyenne ([\d,]+) j, (\d+) étape/.exec(ligne)
      if (p === null) continue
      const label = p[1] ?? ''
      const existante = personnes.get(label)
      personnes.set(label, {
        label,
        pic: nombre(p[2] ?? '0'),
        moyenne: nombre(p[3] ?? '0'),
        etapes: Number(p[4]),
        saturees: existante?.saturees ?? {},
      })
    } else if (section === 'saturees') {
      const s = new RegExp(`^- semaine du (${ISO.source}) : (.+)$`).exec(ligne)
      if (s === null) continue
      // « Camille D. 12 j, Sacha L. 2,5 j » : la virgule décimale interdit un simple split.
      for (const m of (s[2] ?? '').matchAll(/(.+?) ([\d,]+) j(?:, |$)/g)) {
        const label = m[1] ?? ''
        const personne = personnes.get(label) ?? {
          label,
          pic: 0,
          moyenne: 0,
          etapes: 0,
          saturees: {},
        }
        personne.saturees[s[1] ?? ''] = nombre(m[2] ?? '0')
        personnes.set(label, personne)
      }
    } else if (section === 'besoins') {
      const morceaux = ligne.slice(2).split(' · ')
      const i = morceaux.findIndex((m) => new RegExp(`^${ISO.source}( → ${ISO.source})?$`).test(m))
      if (i < 1) continue
      const [d, f] = (morceaux[i] ?? '').split(' → ')
      besoins.push({
        titre: morceaux[0] ?? '',
        mission: morceaux.slice(1, i).join(' · '),
        debut: d ?? '',
        fin: f ?? d ?? '',
        jours: nombre((morceaux[i + 1] ?? '0').replace(' j', '')),
      })
    }
  }

  return {
    semaines,
    capacite: capacite === null ? 5 : nombre(capacite[1] ?? '5'),
    missions: volume === null ? 0 : Number(volume[1]),
    projets: volume === null ? 0 : Number(volume[2]),
    personnes: [...personnes.values()],
    besoins,
    avertissement,
  }
}

function ouvre(iso: string): boolean {
  const jour = new Date(`${iso}T12:00:00Z`).getUTCDay()
  return jour !== 0 && jour !== 6
}

/**
 * Les jours des besoins sans personne, semaine par semaine : chaque besoin
 * réparti au prorata de ses jours ouvrés. Un besoin « 82 j » ouvert depuis juin
 * ne pèse sur cette semaine que pour sa part, comme sur l'écran Charge.
 */
export function repartir(vue: Charge): Map<string, number> {
  const parSemaine = new Map<string, number>()
  const visibles = new Set(vue.semaines)
  for (const b of vue.besoins) {
    const ouvres: string[] = []
    for (let jour = b.debut; jour <= b.fin; jour = ajouterJours(jour, 1))
      if (ouvres.length < 1000 && ouvre(jour)) ouvres.push(jour)
    if (ouvres.length === 0) ouvres.push(b.debut)
    const part = b.jours / ouvres.length
    for (const jour of ouvres) {
      const semaine = lundiDe(jour)
      if (visibles.has(semaine)) parSemaine.set(semaine, (parSemaine.get(semaine) ?? 0) + part)
    }
  }
  return parSemaine
}

// ---------------------------------------------------------------------------
// list_steps
// ---------------------------------------------------------------------------

export function lireMissions(texte: string): Mission[] | null {
  const lignes = texte.split('\n')
  const missions: Mission[] = []
  let mission: Mission | null = null
  let etape: Etape | null = null
  let dansPrerequis = false

  for (const ligne of lignes) {
    const tete = /^Mission « (.+) » · .+ · mission [0-9a-f-]+$/.exec(ligne)
    if (tete !== null) {
      mission = {
        titre: tete[1] ?? '',
        terminees: 0,
        total: 0,
        enRetard: 0,
        sansPersonne: 0,
        prerequis: [],
        phases: [],
      }
      missions.push(mission)
      etape = null
      dansPrerequis = false
      continue
    }
    if (mission === null) continue

    const compte =
      /^(\d+)\/(\d+) étapes terminées · (\d+) en retard · \d+ verrouillées · (\d+) sans personne/.exec(
        ligne,
      )
    if (compte !== null) {
      mission.terminees = Number(compte[1])
      mission.total = Number(compte[2])
      mission.enRetard = Number(compte[3])
      mission.sansPersonne = Number(compte[4])
      continue
    }
    if (ligne.startsWith('Prérequis')) {
      dansPrerequis = true
      continue
    }
    const prerequis = /^- \[(x|~| )\] (.+)$/.exec(ligne)
    if (dansPrerequis && prerequis !== null) {
      mission.prerequis.push({
        coche: prerequis[1] === 'x',
        leve: prerequis[1] === '~',
        texte: (prerequis[2] ?? '').split(' (verrouille')[0]?.split(' · ')[0] ?? '',
      })
      continue
    }
    const phase = /^(.+) \((\d+)\/(\d+)\) :$/.exec(ligne)
    if (phase !== null || ligne === 'Hors playbook :') {
      dansPrerequis = false
      mission.phases.push({
        titre: phase?.[1] ?? 'Hors playbook',
        finies: Number(phase?.[2] ?? 0),
        total: Number(phase?.[3] ?? 0),
        etapes: [],
      })
      etape = null
      continue
    }
    const pas =
      /^( {2})?- \[([^\]]+)\] (.+?)(?: · clé (\S+))? · (?:étape|tâche) ([0-9a-f-]+)$/.exec(ligne)
    if (pas !== null) {
      etape = {
        statut: pas[2] ?? '',
        titre: pas[3] ?? '',
        cle: pas[4] ?? null,
        id: pas[5] ?? '',
        due: null,
        responsable: '',
        echeance: '',
        retard: null,
        motif: null,
        estTache: pas[1] !== undefined,
      }
      mission.phases.at(-1)?.etapes.push(etape)
      continue
    }
    if (etape === null) continue
    const detail = ligne.trim()
    const qui =
      /^responsable : (.+?) · échéance (.+?)(?: · réelle .+?)?(?: · retard (\d+) j)?$/.exec(detail)
    if (qui !== null) {
      etape.responsable = qui[1] ?? ''
      etape.echeance = (qui[2] ?? '').replace(/^prévue /, '')
      etape.due = new RegExp(`^prévue (${ISO.source})`).exec(qui[2] ?? '')?.[1] ?? null
      etape.retard = qui[3] === undefined ? null : Number(qui[3])
      continue
    }
    const motif = /^(bloquée|verrou) : (.+)$/.exec(detail)
    if (motif !== null) etape.motif = motif[2] ?? null
  }

  return missions.length === 0 && !/Aucune mission en cours/.test(texte) ? null : missions
}
