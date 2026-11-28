/*
 * Le nom sous lequel la session connaît le serveur du cockpit.
 *
 * Claude Code préfixe chaque outil par le nom de son serveur, et ce nom dépend
 * de qui le déclare :
 *
 * - ce plugin (`.mcp.json` de `hk-socle`) : `mcp__plugin_hk-socle_cockpit__…` ;
 * - le miroir public, ou un ancien plugin `hk-cockpit` : `mcp__plugin_hk-cockpit_cockpit__…` ;
 * - une configuration manuelle (`claude mcp add cockpit …`) : `mcp__cockpit__…` ;
 * - un connecteur ajouté sur claude.ai, sous le nom que la personne lui a donné :
 *   `mcp__claude_ai_<Nom>_Cockpit__…`, ou `mcp__<Nom>_Cockpit__…` selon le client.
 *
 * Le mod reconnaissait seulement les deux premiers noms de l'ancien plugin : servi
 * par `hk-socle` ou par le connecteur, il affichait « serveur non connecté ». La
 * règle est donc large : tout serveur dont le nom finit par `cockpit`, sans
 * égard à la casse. Le nom de l'organisation n'y figure pas.
 */
export const OUTIL_COCKPIT = /^mcp__(?:[a-z0-9-]+_)*?cockpit__([a-z_]+)$/i

/** L'outil du cockpit désigné par ce nom complet (`log_time`), ou `null`. */
export function outilDuCockpit(nom: string): string | null {
  return OUTIL_COCKPIT.exec(nom)?.[1] ?? null
}
