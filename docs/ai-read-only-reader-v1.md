# Lecteur IA en lecture seule — contrat v1

## Objectif

Fournir à une intégration IA future un accès authentifié, limité et non modifiant aux données d'un compte INES-OS. Cette version expose uniquement une API de lecture ; elle ne contient ni modèle, ni prompt, ni interface de conversation.

## Endpoint

`GET /api/account/ai-context?sections=tasks,goals,habits`

Authentification obligatoire :

`Authorization: Bearer <session-token>`

Le jeton est celui de la session INES-OS. L'endpoint ne doit pas être appelé depuis un service tiers auquel le jeton de session aurait été communiqué. Une future intégration externe devra utiliser un relais côté serveur ou un jeton dédié, limité et révocable.

## Sections autorisées

La requête doit préciser au moins une section. Les noms sont séparés par des virgules.

- `tasks`
- `goals`
- `completedGoals`
- `habits`
- `notes`
- `health`
- `healthGoals`
- `healthTrackers`
- `attributeHistory`
- `finance`
- `progression`

Les sections santé et finance ne sont jamais ajoutées implicitement : elles doivent être demandées explicitement. Les propriétés inconnues de chaque objet sont conservées dans la réponse.

## Réponse

```json
{
  "ok": true,
  "readOnly": true,
  "schemaVersion": 1,
  "updatedAt": "2026-12-03T12:00:00.000Z",
  "sections": {
    "tasks": [],
    "goals": []
  }
}
```

- `updatedAt` indique l'horodatage du snapshot cloud.
- `sections` contient uniquement les sections demandées et présentes dans le snapshot.
- Les données sont renvoyées telles qu'enregistrées ; aucun calcul, résumé ou enrichissement IA n'est effectué.

## Erreurs

- `400` : paramètre `sections` absent, vide ou contenant une section inconnue.
- `401` : session absente, invalide ou expirée.
- `500` : snapshot cloud illisible ou invalide.

## Garanties et limites

1. Méthode HTTP exclusivement `GET`.
2. Authentification par session de compte existante.
3. Liste blanche stricte des sections.
4. Aucune écriture dans les données du compte ; seule l'expiration de la session est renouvelée.
5. En-têtes `Cache-Control: no-store` et `Pragma: no-cache` hérités du gestionnaire de compte.
6. Aucun accès inter-comptes : le snapshot provient de la session authentifiée.
7. Aucun filtrage par sous-champ, aucune agrégation et aucune interprétation sémantique dans cette version.

## Exemple

```bash
curl -H "Authorization: Bearer $INES_SESSION_TOKEN" \
  "https://ines-os-api.6hh7gb2bdv.workers.dev/api/account/ai-context?sections=tasks,goals,habits,progression"
```

Pour consulter la santé ou les finances, ajouter explicitement `health` ou `finance` à `sections`.

## Hors périmètre

- Fournisseur IA et génération de réponses.
- Jetons d'accès IA dédiés, scopes fins et révocation indépendante.
- Interface de chat dans INES-OS.
- Écriture, modification, suppression ou exécution d'actions par l'IA.
- Tests de sécurité et tests d'intégration en environnement déployé.
