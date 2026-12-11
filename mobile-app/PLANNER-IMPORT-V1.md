# Contrat d’import INES-OS-PLANNER — version 1

## Enveloppe

Le fichier est un objet JSON RFC 8259 avec les propriétés de premier niveau suivantes :

- `schemaVersion` : nombre entier `1`.
- `format` : `"INES-OS-PLANNER"`.
- `operation` : `"append"`.
- `project` : objet contenant uniquement `title`.
- `goals`, `tasks`, `habits`, `healthGoals`, `healthTrackers` : tableaux, y compris lorsqu’ils sont vides.

L’enveloppe historique facultative `{"inesOsImport": {...}}` reste acceptée lorsqu’elle ne contient aucune autre propriété.

## Collections

| Collection | Propriétés autorisées |
|---|---|
| `goals` | `name`, `area`, `deadline`, `steps` |
| `steps` | `text`, `area`, `priority`, `deadline`, `time`, `difficulty`, `importance`, `minutes` |
| `tasks` | `text`, `area`, `priority`, `deadline`, `time`, `difficulty`, `importance`, `minutes` |
| `habits` | `name`, `area`, `time`, `days` |
| `healthGoals` | `name`, `category`, `unit`, `start`, `current`, `target`, `deadline`, `description` |
| `healthTrackers` | `name`, `type`, `unit` |

Les identifiants, dates de création, états de complétion, progressions et récompenses XP sont générés par INES-OS et ne doivent pas apparaître dans le JSON importé.

## Calibrages

- Domaines : `Personnel`, `Santé`, `Travail`, `Création`, `Relations`, `Finances`, `Apprentissage`.
- Priorités : `high`, `normal`, `low`.
- Difficulté et importance : entiers de 1 à 4.
- Durée : entier de 1 à 1440 minutes. Les choix rapides de l’interface sont 15, 30, 60, 90 et 120 minutes ; les autres durées valides sont conservées et signalées.
- Échéance : date calendaire réelle au format `YYYY-MM-DD` ou `null`.
- Heure : `HH:MM` au format 24 heures ou `null`.
- Jours : tableau non vide d’entiers uniques de 0 à 6 ; dimanche vaut 0.

Les valeurs numériques doivent être finies. Les champs mesurables acceptent un nombre ou `null`.

## Compatibilité version 1

Les anciennes représentations non ambiguës restent prises en charge : collections singleton transmises comme objets, jours isolés, nombres représentés par des chaînes numériques et valeurs facultatives omises. Elles sont normalisées de manière déterministe et annoncées dans l’aperçu.

Les valeurs par défaut de compatibilité sont : domaine `Personnel`, priorité `normal`, difficulté `2`, importance `2`, durée `30` minutes. Elles ne sont jamais appliquées silencieusement.

Les dates impossibles, les valeurs hors limites, les propriétés inconnues et les structures ambiguës bloquent l’import.

## Pipeline d’import

1. Parser le JSON sans réécrire les chaînes.
2. Normaliser uniquement les formes v1 historiques documentées.
3. Valider chaque niveau de l’objet et les règles métier.
4. Afficher l’aperçu, les normalisations et les doublons potentiels.
5. Créer un point de restauration.
6. Construire un état candidat sans muter les données actuelles.
7. Écrire, vérifier la persistance et restaurer l’état précédent en cas d’échec.

L’opération reste `append` : aucune donnée déjà présente n’est remplacée ou supprimée automatiquement.
