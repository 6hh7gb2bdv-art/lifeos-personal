# Schéma des données INES-OS — version 1

> Document de référence descriptif. Il formalise la structure réellement utilisée par `mobile-app/index.html` à la date de cette révision. Il ne constitue pas encore un validateur strict et n'autorise aucune suppression ou conversion destructive de champs.

## Principes de compatibilité

- La source de vérité locale est l'objet JSON stocké sous la clé `lifeos-mobile-v1`.
- Les mêmes données sont transmises à la synchronisation cloud et incluses dans les sauvegardes.
- Les identifiants existants doivent être conservés tels quels. Le code actuel crée principalement des identifiants numériques issus de `Date.now() + Math.random()`, mais les données historiques peuvent contenir d'autres formats.
- Les propriétés non documentées doivent être conservées : certaines sont historiques, ajoutées par des versions antérieures ou consommées par des fonctions secondaires.
- Les champs indiqués comme « observés » sont confirmés par le code actuel. Leur absence dans ce document ne signifie pas qu'ils sont interdits.
- Les dates ne suivent pas un format unique : certains champs sont des timestamps numériques, d'autres des dates ISO `YYYY-MM-DD`, et quelques champs d'affichage sont des chaînes localisées.
- Les tableaux de premier niveau sont normalisés en tableaux. `finance` et `progression` sont normalisés en objets.

## Racine `DataState`

| Champ | Type attendu | Rôle |
|---|---|---|
| `tasks` | `Task[]` | Actions |
| `goals` | `Goal[]` | Objectifs actifs |
| `completedGoals` | `Goal[]` | Objectifs accomplis |
| `habits` | `Habit[]` | Habitudes |
| `notes` | `Note[]` | Journal |
| `health` | `HealthRecord[]` | Mesures importées |
| `healthGoals` | `HealthGoal[]` | Objectifs de santé |
| `healthTrackers` | `HealthTracker[]` | Indicateurs personnalisés |
| `attributeHistory` | `AttributeEvent[]` | Historique des domaines/attributs |
| `attributeHistoryInitialized` | booléen | Marqueur de migration historique |
| `finance` | `FinanceState` | Données financières |
| `progression` | `ProgressionState` | XP et événements |

Les champs racine supplémentaires sont autorisés et doivent être préservés.

## Entités

### Task — action

| Champ | Type | Présence / remarque |
|---|---|---|
| `id` | identifiant | Créé à l'ajout ; format historique à préserver |
| `text` | chaîne | Intitulé |
| `done` | booléen | État |
| `createdAt` | timestamp numérique | Création |
| `completedAt` | timestamp numérique ou `null` | Achèvement |
| `deadline` | chaîne `YYYY-MM-DD` ou `null` | Échéance |
| `time` | chaîne horaire ou `null` | Heure prévue |
| `priority` | chaîne | Valeurs d'interface observées : `high`, `normal`, `low` |
| `area` | chaîne | Domaine |
| `difficulty` | nombre | Niveau de difficulté |
| `importance` | nombre | Niveau d'importance |
| `minutes` | nombre | Durée estimée |
| `xpAwarded` | booléen | Récompense déjà attribuée |
| `xpAwardedAmount` | nombre | XP attribués |
| `xpPenaltyApplied` | booléen | Pénalité d'échéance déjà appliquée |
| `xpPenaltyAmount` | nombre | XP retirés |

### Goal — objectif

Champs observés : `id`, `name`, `area`, `deadline`, `steps`, `progress`, `createdAt`, `completedAt`, `xpAwarded`, `xpAwardedAmount`, `savingId`.

- `steps` est un tableau de `GoalStep`.
- `completedGoals` contient des objets Goal déplacés depuis `goals`, avec `completedAt` ajouté.
- `progress` est un pourcentage numérique calculé à partir des étapes lorsqu'elles existent.

### GoalStep — étape d'objectif

Champs observés : `id`, `text`, `done`, `area`, `priority`, `deadline`, `time`, `difficulty`, `importance`, `minutes`, `createdAt`, `completedAt`, `xpAwarded`, `xpAwardedAmount`.

Les étapes anciennes peuvent ne contenir qu'une partie de ces champs.

### Habit — habitude

Champs observés : `id`, `name`, `area`, `domain` (compatibilité historique), `time`, `days`, `createdAt`, `logs`, `xpAwardedDays`.

- `days` : tableau de numéros de jours de semaine.
- `logs` : tableau de dates journalières.
- `xpAwardedDays` : tableau de dates pour lesquelles l'XP a déjà été attribué.

### Note — entrée de journal

Champs observés : `id`, `body`, `date`, `createdAt`.

- `date` est une chaîne d'affichage localisée.
- `createdAt` est un timestamp numérique utilisé pour le tri.

### HealthRecord — mesure importée

Objet volontairement extensible, car les imports acceptent des champs issus de sources externes. Clés consommées par l'interface : `date`, `importedAt`, `steps`, `walkingDistanceKm`, `activeCalories`, `exerciseMinutes`, `sleepHours`, `restingHeartRate`, `workouts`.

Les champs supplémentaires de la source doivent être conservés.

### HealthGoal — objectif de santé

Champs observés : `id`, `name`, `category`, `unit`, `start`, `current`, `target`, `deadline`, `description`, `createdAt`, `history`, `xpAwarded`, `xpAwardedAmount`.

- `start`, `current`, `target` sont des nombres ou `null`.
- `history` contient des objets `{ value, date }`.

### HealthTracker — indicateur personnalisé

Champs observés : `id`, `name`, `type`, `unit`, `createdAt`, `history`.

- `type` observé : `number`, `duration`, `scale`, `text`.
- `history` contient des objets `{ value, date }`. La valeur peut être une chaîne ou un nombre selon le type.

### AttributeEvent — événement d'attribut

Champs observés : `id`, `domain`, `points`, `source`, `date`.

- `points` est un nombre non négatif.
- `source` observé : `task`, `habit`, `step`.

## Sous-objets

### FinanceState

| Champ | Type |
|---|---|
| `transactions` | tableau |
| `savings` | `Saving[]` — objectifs d'épargne actifs |
| `completedSavings` | `Saving[]` — objectifs d'épargne accomplis |

Le code actuel initialise `transactions`, mais les champs internes de ses éléments ne sont pas suffisamment établis dans le périmètre inspecté. Ils restent donc non spécifiés et doivent être préservés.

### Saving — objectif d'épargne

Champs observés : `id`, `name`, `target`, `current`, `deadline`, `goalId`, `xpEntries`, `completedAt`.

- `target` et `current` sont des nombres.
- `goalId` relie éventuellement l'épargne à un objectif.
- `xpEntries` contient des objets `{ amount, xp, date }`.
- `completedAt` est ajouté lorsque la cible est atteinte.

### ProgressionState

| Champ | Type | Rôle |
|---|---|---|
| `xp` | nombre fini | Solde d'expérience |
| `cycleStart` | chaîne de date | Début du cycle |
| `events` | `ProgressionEvent[]` | Journal récent des gains/pertes |

### ProgressionEvent

Champs observés : `id`, `type`, `amount`, `label`, `date`.

- `type` observé : `gain`, `loss`.
- `amount` et `date` sont numériques.

## Enveloppe de sauvegarde

La sauvegarde exportée utilise cette enveloppe :

```json
{
  "app": "INES-OS",
  "schemaVersion": 1,
  "exportedAt": "ISO-8601",
  "data": {}
}
```

L'import accepte également l'objet de données brut et l'ancien identifiant d'application `LifeOS`. La version de schéma de l'enveloppe n'est pas encore utilisée pour appliquer des migrations.

## Règles de validation à appliquer progressivement

1. Vérifier la forme de la racine, des objets `finance` / `progression` et des collections.
2. Vérifier la forme des éléments et des sous-collections connues sans rejeter les propriétés inconnues.
3. Ne pas imposer un format unique aux identifiants historiques.
4. Ne pas convertir silencieusement les dates localisées ou les timestamps.
5. Garder `HealthRecord` et les transactions extensibles tant que leurs contrats de source ne sont pas stabilisés.
6. Ajouter des migrations explicites et versionnées avant toute modification structurelle.
7. Ne jamais supprimer un champ inconnu lors d'une normalisation, d'une sauvegarde, d'un import ou d'une synchronisation.

## Hors périmètre de cette version

- Aucun changement de comportement, d'interface, de stockage, de synchronisation ou de backend.
- Aucune validation stricte supplémentaire dans le runtime.
- Aucune migration ni conversion des données existantes.
- Aucun contrat définitif pour les transactions financières ou les formats de santé externes.

## Base d'inspection

Schéma établi à partir de `mobile-app/index.html`, branche `fix/data-persistence-step-1`, en particulier la normalisation, les créations et modifications d'entités, les imports de santé, la sauvegarde et les fonctions de progression/finance.
