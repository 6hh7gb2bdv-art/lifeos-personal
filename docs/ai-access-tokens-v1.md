# Jetons d’accès IA limités — contrat v1

## Objectif

Permettre à un service externe de lire les données INES-OS sans recevoir le jeton de session principal. Chaque jeton est limité à des sections explicites, possède une durée de vie courte et peut être révoqué indépendamment.

## Gestion des jetons

Toutes les routes de gestion exigent le jeton de session INES-OS dans l’en-tête `Authorization: Bearer <session-token>`.

### Créer un jeton

`POST /api/account/ai-tokens`

Corps JSON :

```json
{
  "scopes": ["tasks", "goals", "habits"],
  "expiresInDays": 30
}
```

- `scopes` est obligatoire, non vide, sans doublons, et limité aux 11 sections documentées dans le contrat du lecteur IA.
- `expiresInDays` est facultatif (30 par défaut), entre 1 et 90 jours.
- Le jeton est généré avec 256 bits aléatoires.
- Seul son empreinte SHA-256 est stockée en base.
- La valeur secrète est renvoyée une seule fois à la création. Elle ne peut pas être récupérée ensuite.

### Lister les jetons

`GET /api/account/ai-tokens`

Renvoie les identifiants, scopes, dates de création, expiration, dernière utilisation et révocation. Les secrets ne sont jamais renvoyés.

### Révoquer un jeton

`DELETE /api/account/ai-tokens/{id}`

La révocation est limitée au compte authentifié et immédiate. La réponse indique si un jeton actif a effectivement été révoqué.

## Utilisation

Le jeton dédié est utilisé uniquement pour :

`GET /api/account/ai-context?sections=tasks,goals`

L’endpoint vérifie que chaque section demandée appartient aux scopes du jeton. Une demande hors périmètre renvoie `403`. Un jeton inconnu, expiré ou révoqué renvoie `401`.

Le jeton de session INES-OS continue de fonctionner pour les appels internes existants. Il ne doit jamais être transmis à un fournisseur IA externe.

## Sécurité et limites

- Accès en lecture seule : aucun endpoint d’écriture n’accepte les jetons IA.
- Jetons opaques, 256 bits aléatoires ; empreinte SHA-256 uniquement en base.
- Expiration maximale : 90 jours.
- Révocation indépendante par identifiant, vérifiée à chaque lecture.
- Les scopes sont des sections entières, pas des permissions par champ.
- La création, la liste et la révocation exigent une session principale.
- Le secret n’est affiché qu’une fois : conserver dans un gestionnaire de secrets.
- Aucune interface de gestion, aucun fournisseur de modèle et aucun proxy IA ne sont inclus dans cette étape.

## Vérifications non effectuées

Les tests HTTP, D1, de révocation en conditions réelles et les tests de sécurité en environnement déployé restent à effectuer.
