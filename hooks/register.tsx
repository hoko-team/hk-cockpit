import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ToolCallArgs } from 'claude-code'

import type { Charge, Mission, Semaine, VueMission } from '../types'
import { etapeDesignee, gardeAssignation, gardeReleve, gardeTemps } from './garde'
import { lireCharge, lireMissions, lireSemaine, lundiDe, repartir } from './parse'
import {
  aDeposer,
  depotDe,
  dossierDe,
  marquerDeposees,
  noter,
  plagesVides,
  proposition,
} from './plages'
import { rappel } from './rappel'
import { OUTIL_COCKPIT } from './serveur'

/*
 * Les vues du cockpit dans le terminal : une ligne de statut (mon temps de la
 * semaine), un bandeau qui n'apparaît que sur une alerte, deux panneaux
 * (`/charge`, `/mission`), et un rappel quand une longue session laisse le jour
 * sans déclaration.
 *
 * Et des garde-fous sur les écritures du modèle (`garde.ts`) : une
 * déclaration de temps que la personne n'a pas demandée ou qui détonne, une
 * étape confiée à quelqu'un dont la semaine est pleine. Le mod retient l'appel
 * dans la demande de permission habituelle ; la personne tranche.
 *
 * **Rien n'est embarqué.** Tout vient de trois lectures du serveur, sous
 * l'identité de la personne et dans la limite de ses portées.
 *
 * **Le mod n'écrit qu'une chose : des propositions de temps** (`plages.ts`).
 * Il mesure les plages de travail avec l'agent et les dépose au cockpit par
 * `propose_time`. Une proposition n'est pas du temps : la personne la confirme
 * ou l'écarte dans Mon temps, et seule la confirmation déclare.
 */

const PANNEAU_CHARGE = 'cockpit-charge'
const PANNEAU_MISSION = 'cockpit-mission'
/** 5 jours de 8 h : `DEFAULT_WORKDAY_MINUTES` du serveur. */
const HEURES_SEMAINE = 40
/** Mon temps ne coûte aucune ligne au journal d'accès : il peut être relu souvent. */
const RELECTURE_SEMAINE_MS = 15 * 60 * 1000


/**
 * Les trois lectures que le mod fait seul, hors de toute demande du modèle.
 *
 * Le classifieur du mode auto juge un appel au regard de la demande qui l'a
 * produit ; une commande tapée ou un minuteur n'en ont pas, et l'appel est
 * refusé sans verdict. Ces trois-là sont autorisées ici, et rien d'autre : elles
 * ne lisent que ce que le serveur rend déjà à la personne, et n'écrivent rien
 * hors du journal d'accès.
 */
const LECTURES = new Set(['get_timesheet', 'get_workload', 'list_steps'])

/**
 * Et un dépôt, le seul appel d'écriture du mod : `propose_time` n'écrit que des
 * propositions de la personne, à elle seule lisibles, qu'elle tranche ensuite.
 */
const DEPOTS = new Set(['propose_time'])

/**
 * Les appels que le mod a lui-même en cours, par outil. Un appel du modèle ne
 * s'y trouve jamais : il suit le circuit normal des permissions, règles `ask`
 * comprises. Un appel du modèle simultané à une lecture du mod, sur le même
 * outil, passerait avec elle : fenêtre de quelques centaines de millisecondes.
 */
const appelsDuMod = new Map<string, number>()

const semaine = atom({ plugin: 'hk-socle', key: 'semaine' } as const, null)
const charge = atom({ plugin: 'hk-socle', key: 'charge' } as const, null)
const mission = atom({ plugin: 'hk-socle', key: 'mission' } as const, null)
const erreur = atom({ plugin: 'hk-socle', key: 'erreur' } as const, null)
const bandeauMasque = atom({ plugin: 'hk-socle', key: 'bandeauMasque' } as const, false)
const debutSession = atom({ plugin: 'hk-socle', key: 'debutSession' } as const, null)
const porteeActive = atom({ plugin: 'hk-socle', key: 'porteeActive' } as const, null)
const rappelFait = atom({ plugin: 'hk-socle', key: 'rappelFait' } as const, false)
const chargeTentee = atom({ plugin: 'hk-socle', key: 'chargeTentee' } as const, false)
const dernierMessage = atom({ plugin: 'hk-socle', key: 'dernierMessage' } as const, null)
const plages = atom({ plugin: 'hk-socle', key: 'plages' } as const, null)
const depotEchoue = atom({ plugin: 'hk-socle', key: 'depotEchoue' } as const, false)

// ---------------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------------

type NomMcp = `mcp__${string}__${string}`

function estDuCockpit(nom: string, outil: string): nom is NomMcp {
  return OUTIL_COCKPIT.exec(nom)?.[1] === outil
}

/** Le nom complet d'un outil du cockpit, tel que la session le connaît. */
async function nomOutil($: EngineInterface, outil: string): Promise<NomMcp> {
  const outils = await $.tool.list()
  const trouve = outils.map((t) => t.name).find((nom): nom is NomMcp => estDuCockpit(nom, outil))
  if (trouve === undefined) throw new Error('serveur non connecté (/mcp)')
  return trouve
}

async function appeler(
  $: EngineInterface,
  outil: string,
  args: Record<string, unknown>,
): Promise<string> {
  const nom = await nomOutil($, outil)
  appelsDuMod.set(nom, (appelsDuMod.get(nom) ?? 0) + 1)
  let fait
  try {
    // Le nom se forme à l'exécution (préfixe du plugin ou configuration
    // manuelle) : les types générés ne connaissent que des noms littéraux.
    fait = await $.tool.call({ tool: nom, ...args } as ToolCallArgs)
  } finally {
    // Le jeton ne survit pas à l'appel, même en échec : il autoriserait un
    // appel du modèle.
    const reste = (appelsDuMod.get(nom) ?? 0) - 1
    if (reste > 0) appelsDuMod.set(nom, reste)
    else appelsDuMod.delete(nom)
  }
  if (fait.deny !== undefined) throw new Error(fait.deny)
  const texte = fait.text ?? ''
  if (fait.isError === true) throw new Error(texte.split('\n')[0] || `${outil} a échoué`)
  return texte
}

function raison(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function court(message: string): string {
  return message.length > 60 ? `${message.slice(0, 57)}…` : message
}

/**
 * Une lecture qui échoue laisse une trace dans le statut, jamais un zéro.
 * `silencieuse` : une lecture que personne n'a demandée ne remplace ni le statut
 * ni l'erreur d'une lecture qui a réussi ; la commande ou le bouton la
 * rejouent, et disent alors pourquoi elle échoue.
 */
async function lire<T>(
  $: EngineInterface,
  quoi: string,
  faire: () => Promise<T | null>,
  silencieuse = false,
): Promise<T | null> {
  try {
    const valeur = await faire()
    if (valeur === null) throw new Error(`réponse de ${quoi} illisible`)
    await update($, erreur, () => null)
    return valeur
  } catch (cause) {
    if (silencieuse) return null
    await update($, erreur, () => `${quoi} : ${raison(cause)}`)
    afficherStatut($, null, `${quoi} : ${court(raison(cause))}`)
    return null
  }
}

async function relireSemaine($: EngineInterface): Promise<void> {
  const lue = await lire($, 'temps', async () =>
    lireSemaine(await appeler($, 'get_timesheet', { period: 'week' })),
  )
  if (lue === null) return
  await update($, semaine, () => lue)
  afficherStatut($, lue, null)
  // Le serveur répond : une charge jamais lue (serveur connecté après le
  // démarrage) l'est maintenant, une fois, qu'elle réussisse ou non : un accès
  // refusé ne se rejoue pas toutes les 15 minutes. Ensuite, à la demande.
  if ((await read($, charge)) === null && !(await read($, chargeTentee))) {
    await update($, chargeTentee, () => true)
    await relireCharge($, true)
  }
}

async function relireCharge($: EngineInterface, silencieuse = false): Promise<Charge | null> {
  const lue = await lire(
    $,
    'charge',
    async () => lireCharge(await appeler($, 'get_workload', { format: 'summary' })),
    silencieuse,
  )
  if (lue !== null) await update($, charge, () => lue)
  return lue
}

async function relireMission($: EngineInterface, portee: string): Promise<VueMission | null> {
  const lue = await lire($, 'mission', async () =>
    lireMissions(await appeler($, 'list_steps', { scope: portee })),
  )
  if (lue === null) return null
  const vue = { portee, missions: lue }
  await update($, mission, () => vue)
  return vue
}

// ---------------------------------------------------------------------------
// Les propositions de temps
// ---------------------------------------------------------------------------

/** Les dépôts se suivent : deux signes rapprochés ne déposent pas deux fois la même plage. */
let fileDepots: Promise<void> = Promise.resolve()

/** Une portée que `propose_time` accepte : un projet ou un pan de l'agence, jamais l'organisation. */
function porteeDeTravail(portee: string | null): string | null {
  return portee !== null && /^(project|domain):\S+$/.test(portee) ? portee : null
}

async function deposer($: EngineInterface, fin: boolean): Promise<void> {
  const lues = await read($, plages)
  if (lues === null) return
  const maintenant = await $.clock.now()
  const rangs = aDeposer(lues, maintenant, fin)
  if (rangs.length === 0) return
  const depot = await $.session.repo()
  const contexte = {
    session: lues.session,
    depot: depotDe(depot?.remote ?? null),
    dossier: dossierDe(depot?.root ?? (await $.session.cwd())),
    portee: porteeDeTravail(await read($, porteeActive)),
  }
  try {
    await appeler($, 'propose_time', {
      proposals: rangs.map((rang) => proposition(lues.liste[rang]!, rang, contexte)),
    })
    await update($, plages, (courantes) =>
      courantes === null || courantes.session !== lues.session
        ? courantes
        : marquerDeposees(courantes, rangs, maintenant),
    )
  } catch (cause) {
    // Une fois par session : la panne se dit, sans répéter à chaque tour.
    if (await read($, depotEchoue)) return
    await update($, depotEchoue, () => true)
    $.ui.toast(`Temps de travail non proposé au cockpit : ${court(raison(cause))}`)
  }
}

/** Un signe d'activité : la plage s'allonge ou s'ouvre, puis ce qui est mûr part. */
async function activite($: EngineInterface, tour: boolean, fin = false): Promise<void> {
  const travail = fileDepots.then(async () => {
    if (!fin) {
      const session = await $.session.id()
      const maintenant = await $.clock.now()
      await update($, plages, (courantes) =>
        noter(
          courantes === null || courantes.session !== session ? plagesVides(session) : courantes,
          maintenant,
          tour,
        ),
      )
    }
    await deposer($, fin)
  })
  fileDepots = travail.catch(() => undefined)
  return travail
}

// ---------------------------------------------------------------------------
// Les garde-fous
// ---------------------------------------------------------------------------

/** Un argument texte de l'appel, ou `null`. */
function champ(e: object, nom: string): string | null {
  const valeur = (e as Record<string, unknown>)[nom]
  return typeof valeur === 'string' ? valeur : null
}

/**
 * Le motif pour lequel un appel du modèle doit être vu avant de partir, ou
 * `null`. Une lecture qui échoue ne retient rien, car ces règles sont souples
 * et un garde qui bloquerait sur une panne serait pire qu'un garde absent ;
 * mais elle se dit, sans quoi l'appel passerait pour vérifié.
 */
async function motifDeGarde($: EngineInterface, outil: string, e: object): Promise<string | null> {
  if (outil === 'log_time') {
    const duree = champ(e, 'duration')
    const portee = champ(e, 'scope')
    if (duree === null || portee === null) return null
    return gardeTemps({
      duree,
      portee,
      dernierMessage: await read($, dernierMessage),
      semaine: await read($, semaine),
      porteeActive: await read($, porteeActive),
    })
  }

  if (outil === 'update_step') {
    const assignee = champ(e, 'assignee')
    const portee = champ(e, 'scope')
    const step = champ(e, 'step')
    if (assignee === null || portee === null || step === null) return null
    // La charge du démarrage peut dater : c'est à cet instant qu'elle compte.
    const vue = await relireCharge($, true)
    const missions =
      vue === null
        ? null
        : await lire(
            $,
            'mission',
            async () => lireMissions(await appeler($, 'list_steps', { scope: portee })),
            true,
          )
    if (vue === null || missions === null) {
      // L'appel passe, mais pas en silence : un garde muet passerait pour satisfait.
      $.ui.toast(
        `Assignation non vérifiée : ${vue === null ? 'charge illisible' : 'étapes illisibles'}.`,
      )
      return null
    }
    const etape = etapeDesignee(missions, step)
    if (etape === null) return null
    return gardeAssignation({
      assignee,
      etape: etape.titre,
      semaine: etape.due === null ? null : lundiDe(etape.due),
      charge: vue,
    })
  }

  if (outil === 'submit_timesheet') {
    return gardeReleve({ outil, mois: champ(e, 'month'), decision: null, motif: null })
  }
  if (outil === 'review_timesheet') {
    const decision = champ(e, 'decision')
    // Sans décision, l'outil liste les mois en attente : rien ne s'écrit.
    if (decision === null) return null
    return gardeReleve({ outil, mois: null, decision, motif: champ(e, 'reason') })
  }

  return null
}

// ---------------------------------------------------------------------------
// La ligne de statut
// ---------------------------------------------------------------------------

function afficherStatut($: EngineInterface, lue: Semaine | null, probleme: string | null): void {
  if (probleme !== null) {
    $.ui.status(`⏱ cockpit · ${probleme}`)
    return
  }
  if (lue === null) return
  const manque = lue.manquants.length
  $.ui.status(
    `⏱ ${lue.total} / ${HEURES_SEMAINE} h` +
      (manque === 0 ? ' · à jour' : ` · ${manque} j non déclaré${manque > 1 ? 's' : ''}`),
  )
}

// ---------------------------------------------------------------------------
// Mise en forme
// ---------------------------------------------------------------------------

function cadrer(texte: string, largeur: number): string {
  return texte.length >= largeur ? `${texte.slice(0, largeur - 1)}…` : texte.padEnd(largeur)
}

function droite(texte: string, largeur: number): string {
  return texte.padStart(largeur)
}

function jours(n: number): string {
  return (Math.round(n * 10) / 10).toLocaleString('fr-FR', { maximumFractionDigits: 1 })
}

/** « 2026-09-28 » → « 28/09 » */
function jj(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

function barre(fait: number, total: number, largeur: number): string {
  const plein = total === 0 ? 0 : Math.round((fait / total) * largeur)
  return '▓'.repeat(plein) + '░'.repeat(largeur - plein)
}

/** Les libellés de `STEP_DISPLAY_LABELS`, chacun avec son glyphe. */
const SYMBOLES: Record<string, { glyphe: string; couleur?: string; terne?: boolean }> = {
  Terminé: { glyphe: '✔', couleur: 'green' },
  Sauté: { glyphe: '–', terne: true },
  Verrouillée: { glyphe: '⊘', couleur: 'yellow' },
  Bloqué: { glyphe: '‖', couleur: 'red' },
  'En retard': { glyphe: '!', couleur: 'red' },
  'En relecture': { glyphe: '◎', couleur: 'magenta' },
  'À staffer': { glyphe: '◌', couleur: 'yellow' },
  'En cours': { glyphe: '●', couleur: 'cyan' },
  Bientôt: { glyphe: '◔', couleur: 'blue' },
  'À faire': { glyphe: '○', terne: true },
}

function alertes(lue: Semaine | null, vue: Charge | null, aujourdhui: string): string[] {
  const sortie: string[] = []
  if (lue !== null && lue.manquants.length > 0) {
    const n = lue.manquants.length
    const plage = n === 1 ? lue.manquants[0] : `${lue.manquants[0]} → ${lue.manquants[n - 1]}`
    sortie.push(
      `⚠ ${n} jour${n > 1 ? 's' : ''} ouvré${n > 1 ? 's' : ''} sans déclaration : ${plage}`,
    )
  }
  if (vue !== null) {
    const proches = vue.semaines.filter((s) => s >= lundiDe(aujourdhui)).slice(0, 2)
    for (const s of proches) {
      const qui = vue.personnes.filter((p) => p.saturees[s] !== undefined)
      if (qui.length === 0) continue
      sortie.push(
        `● Semaine du ${jj(s)} saturée : ` +
          qui
            .map((p) => `${p.label} ${jours(p.saturees[s] ?? 0)} j / ${jours(vue.capacite)}`)
            .join(', '),
      )
    }
    if (vue.besoins.length > 0) {
      sortie.push(
        `● ${vue.besoins.length} besoin${vue.besoins.length > 1 ? 's' : ''} sans personne sur ${vue.semaines.length} semaines`,
      )
    }
  }
  return sortie
}

/** Le jour ouvré du serveur : calendrier de Paris, pas UTC (`Europe/Paris`, comme `playbooks/dates`). */
async function dateDuJour($: EngineInterface): Promise<string> {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
    new Date(await $.clock.now()),
  )
}

// ---------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------

export const register: Register = (on) => {
  on('classic.PreToolUse', async ($, e, next) => {
    const nom = String(e.tool)
    const outil = OUTIL_COCKPIT.exec(nom)?.[1]
    if (outil === undefined) return next(e)
    // Une lecture du mod lui-même : autorisée, et seulement pendant son appel.
    if ((LECTURES.has(outil) || DEPOTS.has(outil)) && (appelsDuMod.get(nom) ?? 0) > 0) {
      return { allow: true }
    }

    // Un appel du modèle : il garde ses règles, et passe d'abord par les gardes.
    const motif = await motifDeGarde($, outil, e)
    if (motif === null) return next(e)
    const dessous = await next(e)
    // Un refus d'en dessous (règles de la personne, de l'organisation) l'emporte.
    if (dessous.deny !== undefined) return dessous
    return { ask: motif }
  })

  // Le dernier message de la personne, et d'elle seule : une notification, une
  // tâche planifiée ou un message d'un autre agent ne demandent rien en son nom.
  on('prompt.submit', async ($, e, next) => {
    const origine = (e as { origin?: { kind?: string } }).origin?.kind
    if (origine === 'composer' || origine === 'bridge' || origine === 'sdk') {
      await update($, dernierMessage, () => e.text)
      void activite($, false)
    }
    return next(e)
  })

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'temps',
      description: 'Relire mon temps de la semaine (cockpit)',
    })
    await $.command.register({
      name: 'charge',
      description: 'Charge de l’équipe sur les semaines à venir (cockpit)',
    })
    await $.command.register({
      name: 'mission',
      description: 'Avancement des missions d’un projet : /mission project:<slug>',
    })
    // Un rechargement du mod rejoue session.start : le début reste le premier.
    const maintenant = await $.clock.now()
    await update($, debutSession, (debut) => debut ?? maintenant)

    // Mon temps : souvent, il ne journalise rien. La charge : une fois par
    // session, car chaque lecture écrit une ligne par projet au journal d'accès.
    void relireSemaine($)
    $.clock.every(RELECTURE_SEMAINE_MS, () => void relireSemaine($))

    return next(e)
  })

  // Une déclaration de temps, par l'agent ou par la personne : le statut suit.
  on('tool.call', async ($, e, next) => {
    const fait = await next(e)
    const outil = OUTIL_COCKPIT.exec(String(e.tool))?.[1]
    if (outil === undefined) return fait
    const portee = (e as { scope?: unknown }).scope
    if (typeof portee === 'string') await update($, porteeActive, () => portee)
    // Attendue : le rappel de `turn.complete` doit voir la semaine à jour.
    if (outil === 'log_time' || outil === 'update_time') await relireSemaine($)
    return fait
  })

  // Le rappel de déclaration, une fois par session, à la fin d'un tour de la
  // conversation principale (un sous-agent porte un `agentId`).
  on('turn.complete', async ($, e, next) => {
    const fait = await next(e)
    if (e.agentId !== undefined) return fait
    // Attendu : le rappel dit si ce temps est déjà proposé.
    await activite($, true)
    if (await read($, rappelFait)) return fait
    const debut = await read($, debutSession)
    if (debut === null) return fait
    const texte = rappel({
      semaine: await read($, semaine),
      dureeMs: (await $.clock.now()) - debut,
      portee: await read($, porteeActive),
      propose: (await read($, plages))?.liste.some((plage) => plage.deposeMs !== null) ?? false,
    })
    if (texte === null) return fait
    await update($, rappelFait, () => true)
    $.ui.toast(texte, { timeoutMs: 15000 })
    return fait
  })

  // La fin de la session : ce qui reste à déposer part, plage en cours comprise.
  on('session.end', async ($, e, next) => {
    await activite($, false, true).catch(() => undefined)
    return next(e)
  })

  on('command.run', { command: 'temps' }, async ($) => {
    await relireSemaine($)
    const lue = await read($, semaine)
    const probleme = await read($, erreur)
    return {
      text:
        probleme !== null
          ? `Temps illisible. ${probleme}`
          : lue === null
            ? 'Temps illisible.'
            : `${lue.titre} : ${lue.total} déclarées.`,
    }
  })

  on('command.run', { command: 'charge' }, async ($) => {
    const vue = await relireCharge($)
    await $.ui.open({ id: PANNEAU_CHARGE, title: 'Charge · cockpit' })
    return {
      text:
        vue === null
          ? `Charge illisible. ${(await read($, erreur)) ?? ''}`
          : `Charge ouverte : ${vue.personnes.length} personne(s), ${vue.besoins.length} besoin(s) sans personne.`,
    }
  })

  on('command.run', { command: 'mission' }, async ($, e) => {
    const portee = e.args.trim()
    // Une portée ne se fabrique pas : elle s'écrit telle que list_scopes la rend.
    if (!/^project:\S+$/.test(portee)) {
      return {
        text: 'Précisez la portée du projet telle que list_scopes la rend : /mission project:<slug>',
      }
    }
    const vue = await relireMission($, portee)
    await $.ui.open({ id: PANNEAU_MISSION, title: `Mission · ${portee}` })
    return {
      text:
        vue === null
          ? `Mission illisible. ${(await read($, erreur)) ?? ''}`
          : `${vue.missions.length} mission(s) en cours sur ${portee}.`,
    }
  })

  // ---- Le bandeau, seulement quand il y a quelque chose à dire -----------------
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || (await read($, bandeauMasque))) return next(e)
    const lignes = alertes(await read($, semaine), await read($, charge), await dateDuJour($))
    if (lignes.length === 0) return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column" borderStyle="round" borderColor="yellow" paddingX={1}>
        {lignes.map((ligne) => (
          <Text color={ligne.startsWith('⚠') ? 'yellow' : 'red'} wrap="truncate-end">
            {ligne}
          </Text>
        ))}
        <Box flexDirection="row">
          <Button
            key="voir"
            label="Voir la charge"
            onPress={() => {
              void $.ui.open({ id: PANNEAU_CHARGE, title: 'Charge · cockpit' })
              void relireCharge($)
            }}
          />
          <Text> </Text>
          <Button
            key="masquer"
            label="Masquer"
            onPress={() => update($, bandeauMasque, () => true)}
          />
        </Box>
      </Box>
    )
  })

  // ---- La grille de charge ---------------------------------------------------
  on('ui.render', { component: 'Pane', requestId: PANNEAU_CHARGE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const vue = await read($, charge)
    const probleme = await read($, erreur)
    if (vue === null) return <Text dimColor>{probleme ?? 'Lecture de la charge…'}</Text>

    const colonnes = e.props.bodyColumns
    const NOM = 16
    const CASE = 7
    const RESUME = 20
    const place = Math.max(2, Math.floor((colonnes - NOM - RESUME) / CASE))
    const cetteSemaine = lundiDe(await dateDuJour($))
    const semaines = vue.semaines.slice(0, place)
    const besoinsParSemaine = repartir(vue)
    const filet = '─'.repeat(Math.min(colonnes, NOM + semaines.length * CASE + RESUME))

    return (
      <Box flexDirection="column">
        <Box flexDirection="row">
          <Text bold>{cadrer('CHARGE (jours)', NOM)}</Text>
          {semaines.map((s) => (
            <Text
              bold={s === cetteSemaine}
              inverse={s === cetteSemaine}
              dimColor={s !== cetteSemaine}
            >
              {droite(jj(s), CASE - 1) + ' '}
            </Text>
          ))}
        </Box>
        <Text dimColor>{filet}</Text>

        {vue.personnes.map((p) => (
          <Box flexDirection="row">
            <Text>{cadrer(p.label, NOM)}</Text>
            {semaines.map((s) => {
              const sature = p.saturees[s]
              return sature === undefined ? (
                <Text dimColor>{droite('·', CASE - 1) + ' '}</Text>
              ) : (
                <Text color="red" bold>
                  {droite(`${jours(sature)}!`, CASE - 1) + ' '}
                </Text>
              )
            })}
            <Text dimColor>{`  pic ${jours(p.pic)} · moy. ${jours(p.moyenne)}`}</Text>
          </Box>
        ))}

        <Box flexDirection="row">
          <Text color="yellow">{cadrer('Non assigné', NOM)}</Text>
          {semaines.map((s) => {
            const n = besoinsParSemaine.get(s)
            return n === undefined ? (
              <Text dimColor>{droite('·', CASE - 1) + ' '}</Text>
            ) : (
              <Text color="yellow">{droite(jours(n), CASE - 1) + ' '}</Text>
            )
          })}
          <Text color="yellow">{`  ${vue.besoins.length} besoin${vue.besoins.length > 1 ? 's' : ''}`}</Text>
        </Box>

        <Text dimColor>{filet}</Text>
        <Text dimColor wrap="wrap">
          {`[n!] saturé (> ${jours(vue.capacite)} j)  · sous la capacité  ` +
            `${vue.missions} mission(s) · ${vue.projets} projet(s)`}
        </Text>
        {vue.avertissement !== null && (
          <Text color="yellow" wrap="wrap">
            {vue.avertissement}
          </Text>
        )}
        <Box flexDirection="row">
          <Button key="actualiser" label="Actualiser" onPress={() => void relireCharge($)} />
        </Box>
      </Box>
    )
  })

  // ---- L'avancement d'une mission ------------------------------------------------
  on('ui.render', { component: 'Pane', requestId: PANNEAU_MISSION }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const vue = await read($, mission)
    const probleme = await read($, erreur)
    if (vue === null) return <Text dimColor>{probleme ?? 'Lecture de la mission…'}</Text>
    if (vue.missions.length === 0)
      return <Text dimColor>{`Aucune mission en cours sur ${vue.portee}.`}</Text>

    const TITRE = Math.max(16, Math.min(32, e.props.bodyColumns - 40))

    const blocMission = (m: Mission) => (
      <Box flexDirection="column" marginBottom={1}>
        <Text bold>{m.titre}</Text>
        <Box flexDirection="row">
          <Text color="cyan">{barre(m.terminees, m.total, 12)}</Text>
          <Text>{` ${m.terminees}/${m.total} étapes`}</Text>
          {m.enRetard > 0 && <Text color="red">{` · ${m.enRetard} en retard`}</Text>}
          {m.sansPersonne > 0 && <Text color="yellow">{` · ${m.sansPersonne} sans personne`}</Text>}
        </Box>
        {m.prerequis.map((p) => (
          <Text
            color={p.coche ? 'green' : p.leve ? undefined : 'red'}
            dimColor={p.leve}
            wrap="truncate-end"
          >
            {`${p.coche ? '✔' : p.leve ? '~' : '✗'} ${p.texte}`}
          </Text>
        ))}
        {m.phases.map((phase) => (
          <Box flexDirection="column">
            <Text
              dimColor
            >{`${phase.titre}${phase.total > 0 ? ` (${phase.finies}/${phase.total})` : ''}`}</Text>
            {phase.etapes
              .filter((etape) => !etape.estTache)
              .map((etape) => {
                const symbole = SYMBOLES[etape.statut] ?? { glyphe: '?', terne: true }
                const alerte = etape.motif !== null || etape.retard !== null
                const detail =
                  etape.motif ??
                  (etape.retard !== null
                    ? `retard ${etape.retard} j`
                    : etape.echeance.replace(/ \(.+\)$/, ''))
                return (
                  <Box flexDirection="row">
                    <Text
                      color={symbole.couleur}
                      dimColor={symbole.terne}
                    >{` ${symbole.glyphe} `}</Text>
                    <Text dimColor={symbole.terne}>{cadrer(etape.titre, TITRE)}</Text>
                    <Text dimColor>
                      {cadrer(etape.responsable === 'personne' ? '–' : etape.responsable, 16)}
                    </Text>
                    <Text color={alerte ? 'red' : undefined} dimColor={!alerte} wrap="truncate-end">
                      {detail}
                    </Text>
                  </Box>
                )
              })}
          </Box>
        ))}
      </Box>
    )

    return (
      <Box flexDirection="column">
        {vue.missions.map(blocMission)}
        <Text dimColor>
          ✔ terminé ● en cours ! en retard ‖ bloqué ◎ relecture ◌ à staffer ○ à faire
        </Text>
        <Box flexDirection="row">
          <Button
            key="actualiser"
            label="Actualiser"
            onPress={() => void relireMission($, vue.portee)}
          />
        </Box>
      </Box>
    )
  })
}
