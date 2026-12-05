# Phase 2 — Fiabilisation des modules existants

Base de travail : `main` au commit `7ad0ad97bffb338f54efd1699f4bcb7deaca9cf4`.
Branche isolée : `feature/phase-2-module-integrity`.

## Constat d'audit

### Finances
- Le modèle conserve les montants en nombres décimaux (euros), sans représentation canonique en centimes.
- Les ajouts d'épargne calculent les XP sur les paliers de progression ; l'édition directe de la cible et du montant courant ne réconcilie pas les XP déjà attribués.
- L'historique `xpEntries` est utilisé pour annuler le dernier ajout, mais les opérations d'édition et de réactivation ne sont pas couvertes par une règle unique de cohérence.
- `archiveCompletedSavings()` est appelée depuis le chemin générique `save()`, ce qui mélange normalisation métier et persistance.

### Santé
- L'import JSON ajoute chaque ligne à `data.health` sans déduplication ; réimporter le même fichier peut créer des mesures dupliquées pour une même date.
- Les objectifs mesurables conservent un historique de valeurs, mais la progression suppose implicitement une cible croissante. Les objectifs où une baisse est recherchée ne sont pas représentés explicitement.
- La récompense XP d'un objectif santé est attribuée une seule fois à l'atteinte ; une correction rétroactive de mesure, de cible ou la suppression de l'objectif ne réconcilie pas cette récompense.
- Les routines sommeil/alimentation ont déjà des historiques journaliers et une logique de réconciliation XP ; cette logique doit être préservée et testée, pas remplacée.

### Journal
- Les entrées ont un identifiant et un horodatage de création dans le flux normal, mais pas de champ `updatedAt`.
- La modification conserve la date de création, mais ne trace pas la dernière modification.
- L'édition et la suppression sont indexées sur la position dans le tableau plutôt que sur l'identifiant ; cela fragilise les interactions si la liste évolue pendant une action.
- Pas de brouillon persistant ni de recherche ; ces fonctions restent hors du premier lot si elles impliquent une refonte de l'interface.

## Plan d'exécution proposé

1. **Finances — exactitude des montants**
   - Ajouter une migration idempotente des montants historiques vers des centimes entiers.
   - Garder une compatibilité de lecture avec les anciennes sauvegardes et exports.
   - Centraliser conversion, validation et formatage ; ne jamais additionner des flottants pour les calculs financiers.
   - Réconcilier les XP liés aux ajouts quand une opération est modifiée, annulée, réactivée ou supprimée.
   - Ne pas ajouter de suivi bancaire, de revenus/dépenses ou de transactions manuelles : le périmètre reste l'épargne existante.

2. **Santé — intégrité des historiques**
   - Dédupliquer les importations de mesures de façon déterministe, sans supprimer les mesures distinctes.
   - Introduire une direction d'objectif explicite (hausse/baisse) avec migration compatible.
   - Réconcilier les récompenses XP quand une mesure ou un objectif est corrigé, et conserver les historiques.
   - Préserver les logs sommeil/alimentation, les dates Paris et les XP existants.

3. **Journal — traçabilité**
   - Normaliser les identifiants historiques sans changer les textes.
   - Ajouter `updatedAt` et le mettre à jour à chaque édition.
   - Résoudre les actions par identifiant stable.
   - Ne pas introduire de recherche ou de système de brouillons dans ce lot sans nécessité démontrée.

## Garde-fous et tests requis

- Migration idempotente : exécuter deux fois ne change pas le résultat de la seconde exécution.
- Anciennes sauvegardes v0/v1/v2 toujours importables ; export/restauration conserve les nouveaux champs.
- Finances : conversion centimes/euros, arrondis, montants invalides, ajouts, annulations, modifications de cible, franchissement et retour sous la cible, XP sans double attribution.
- Santé : réimport identique, import partiel, mêmes dates avec mesures différentes, objectif croissant/décroissant, correction rétroactive, suppression et réconciliation XP.
- Journal : migration des IDs, conservation exacte des textes, édition, horodatage, suppression après tri.
- Vérification syntaxe, tests de données, scans de sécurité et build Worker.
- Aucune modification directe de `main`. Fusion uniquement après relecture, validation et CI verte.

## Hors périmètre

- Refonte visuelle globale.
- Application native ou migration de plateforme.
- Connexion bancaire ou gestion complète des revenus/dépenses.
- Calendrier, Weekly Reset et nouvelles fonctionnalités non nécessaires à l'intégrité des modules.
