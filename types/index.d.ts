/** Une plage de travail avec l'agent, en millisecondes depuis l'époque. */
export type Plage = {
  debut: number
  fin: number
  /** Le temps actif : la somme des écarts de moins de quinze minutes entre deux signes. */
  actifMs: number
  /** Les tours de l'agent terminés dans la plage. */
  tours: number
  /** Le temps actif au dernier dépôt, `null` tant qu'elle n'est pas déposée. */
  deposeMs: number | null
  deposeA: number | null
}

/** Les plages de la session, rangées par ordre ; leur rang fait leur identifiant au cockpit. */
export type Plages = { session: string; liste: Plage[] }

/** Ma semaine, lue par get_timesheet (mon propre temps : aucune ligne au journal d'accès). */
export type Semaine = {
  titre: string
  /** Le total tel que le serveur l'écrit : « 3 h 30 », « 0 min ». */
  total: string
  minutes: number
  entrees: number
  /** Jours ouvrés passés sans déclaration, aujourd'hui exclu : « lundi 28/09 ». */
  manquants: string[]
  aujourdhuiVide: boolean
}

export type ChargePersonne = {
  label: string
  pic: number
  moyenne: number
  etapes: number
  /** Semaine (lundi ISO) → jours, pour les seules semaines saturées. */
  saturees: Record<string, number>
}

export type Besoin = {
  titre: string
  mission: string
  debut: string
  fin: string
  jours: number
}

/** La charge, lue par get_workload (une ligne au journal par projet lu). */
export type Charge = {
  semaines: string[]
  capacite: number
  missions: number
  projets: number
  personnes: ChargePersonne[]
  besoins: Besoin[]
  avertissement: string | null
}

export type Etape = {
  statut: string
  titre: string
  /** La clé qu'un agent tape (`questionnaire`, `sessions#2`), absente hors playbook. */
  cle: string | null
  id: string
  /** L'échéance prévue, AAAA-MM-JJ, ou `null` si l'étape n'est pas planifiée. */
  due: string | null
  responsable: string
  echeance: string
  retard: number | null
  motif: string | null
  estTache: boolean
}

export type Phase = { titre: string; finies: number; total: number; etapes: Etape[] }

export type Mission = {
  titre: string
  terminees: number
  total: number
  enRetard: number
  sansPersonne: number
  prerequis: { coche: boolean; leve: boolean; texte: string }[]
  phases: Phase[]
}

/** Ce que le panneau mission montre : une portée et ses missions en cours. */
export type VueMission = { portee: string; missions: Mission[] }

declare module 'claude-code' {
  interface PluginState {
    'hk-socle': {
      semaine: Semaine | null
      charge: Charge | null
      mission: VueMission | null
      /** Pourquoi la dernière lecture a échoué : le statut le dit, plutôt qu'un zéro. */
      erreur: string | null
      bandeauMasque: boolean
      /** Le début de la session, en millisecondes : il survit aux rechargements du mod. */
      debutSession: number | null
      /** La dernière portée qu'un outil du cockpit a reçue, pour situer le rappel. */
      porteeActive: string | null
      /** Le rappel de déclaration ne se montre qu'une fois par session. */
      rappelFait: boolean
      /** La charge se lit d'elle-même une fois par session, réussie ou non. */
      chargeTentee: boolean
      /** Le dernier message tapé par la personne : une déclaration de temps se fait à sa demande. */
      dernierMessage: string | null
      /** Les plages de travail avec l'agent, déposées en propositions de temps (lot C). */
      plages: Plages | null
      /** Un dépôt a échoué dans la session : il ne se dit qu'une fois. */
      depotEchoue: boolean
    }
  }
}
