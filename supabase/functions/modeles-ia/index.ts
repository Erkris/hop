// =============================================================================
// Hop · modeles-ia (admin seulement)
// Liste des modèles pour l'écran Réglages IA : API Models d'Anthropic
// (GET /v1/models, gratuit, non journalisé) complétée par la table des prix.
// Si l'API ne répond pas (ou clé absente), la table des prix sert de liste
// de secours : aucun identifiant de modèle n'est écrit dans le code.
// Corps : {} → { modeles: [{ modele, nom, prix, disponible }], secours: boolean }
// =============================================================================

import { pointDAcces } from '../_shared/hop.ts';
import { chargerReglages, clientAnthropic, resumerErreur } from '../_shared/ia.ts';
import { listeModeles } from '../_shared/ia-calculs.js';

export default {
  fetch: pointDAcces(['admin'], async (_corps, ctx) => {
    const { prix } = await chargerReglages(ctx.admin);
    let api: { id: string; display_name: string }[] | null = null;
    try {
      const client = clientAnthropic();
      api = [];
      for await (const m of client.models.list({ limit: 100 })) api.push({ id: m.id, display_name: m.display_name });
    } catch (e) {
      console.error('Liste des modèles :', resumerErreur(e));
      api = null;
    }
    return { modeles: listeModeles(api, prix), secours: api === null };
  }),
};
