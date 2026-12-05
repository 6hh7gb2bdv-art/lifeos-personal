# Phase 2 — Fiabilisation des modules existants

## Avancement
- **Finances : intégré dans `main`** via PR #36, commit `447dc824eb04bccddc0759731d9196bc9b1f38f7`.
- **Santé : implémentation validée par l’utilisateur, CI verte** sur `feature/phase-2-health-integrity` (PR #37, brouillon, non fusionnée). La validation Safari iOS/PWA reste à confirmer dans le cycle de vérification avant intégration.
- **Journal : en cours** sur `feature/phase-2-journal-integrity`, branche empilée au-dessus de Santé. Migration des identifiants, horodatage `updatedAt` et actions par ID stable.
- Chaque lot reste isolé sur sa branche ; aucun merge sans revue, CI verte et validation explicite.


Base de travail Santé : `main` au commit `447dc824eb04bccddc0759731d9196bc9b1f38f7`.
Branche isolée Santé : `feature/phase-2-health-integrity`.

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
   - Définir explicitement la provenance du solde : le montant initial saisi à la création et les corrections manuelles ne génèrent pas d'XP ; seuls les ajouts explicites d'épargne suivent la règle de récompense existante.
   - Traiter `xpEntries` comme le registre des ajouts récompensés : attribuer un identifiant stable à chaque nouvelle opération et conserver, pour chaque opération, le montant en centimes, le XP attribué et la date.
   - Pour les anciennes entrées sans identifiant, générer un identifiant déterministe pendant la migration afin que la migration reste idempotente.
   - Une modification du montant cible ne doit jamais attribuer rétroactivement des XP. Une modification du solde doit être enregistrée comme ajustement non récompensé, sans réécrire silencieusement les opérations historiques.
   - À la suppression d'un objectif, annuler uniquement les XP encore attribuables aux opérations récompensées de cet objectif, avec événements de perte traçables ; ne jamais déduire deux fois une récompense déjà annulée.
   - Séparer l'archivage des objectifs accomplis de la fonction générique `save()` : l'archivage doit être déclenché par les opérations métier qui changent le solde ou la cible, et rester idempotent.
   - Conserver un format canonique entier en centimes pour les nouveaux champs (par exemple `targetCents`, `currentCents`, `amountCents`) ; les champs historiques en euros ne sont lus que par la couche de migration/compatibilité et ne doivent pas être additionnés avec les nouveaux champs.
   - Centraliser la conversion des montants saisis en euros vers les centimes, avec une règle d'arrondi explicite au centime ; rejeter les valeurs non finies, négatives ou hors limites avant toute mutation.
   - Ne pas ajouter de suivi bancaire, de revenus/dépenses ou de transactions manuelles : le périmètre reste l'épargne existante.

2. **Santé — intégrité des historiques**
   - Dédupliquer les imports par contenu canonique en ignorant uniquement `importedAt` : un même relevé réimporté ne crée pas de doublon, mais deux relevés différents du même jour restent distincts.
   - Appliquer la même normalisation au démarrage local, aux instantanés cloud et aux restaurations JSON ; migration idempotente.
   - Introduire une direction explicite `increase` / `decrease`, avec inférence compatible des anciens objectifs à partir des valeurs initiale et cible.
   - Calculer la progression depuis la valeur initiale lorsque celle-ci existe ; une progression décroissante utilise `(départ - actuel) / (départ - cible)`. Sans valeur initiale, ne pas inventer de pourcentage pour une cible décroissante.
   - Attribuer 60 XP à la première atteinte. Si une correction de mesure ou d'objectif invalide l'atteinte, annuler les XP encore appliqués et conserver la trace de l'attribution ; ne pas réattribuer indéfiniment des XP en franchissant plusieurs fois la cible.
   - À la suppression d'un objectif, annuler uniquement les XP encore appliqués, sans double retrait.
   - Préserver les historiques de mesures, les objectifs existants, les logs sommeil/alimentation, les dates Paris et leurs règles XP.
   - Tester les imports identiques/partiels, les mesures distinctes le même jour, les objectifs croissants/décroissants, les corrections rétroactives, les suppressions et l'idempotence.

3. **Journal — traçabilité**
   - Normaliser les identifiants historiques absents ou dupliqués de façon déterministe, en préservant les identifiants valides et en réservant ceux présents plus loin dans la liste.
   - Ajouter `updatedAt` aux entrées historiques (valeur initiale issue de `createdAt`, ou de la date disponible si nécessaire) et le rafraîchir à chaque édition.
   - Résoudre édition et suppression par identifiant stable, jamais par position dans le tableau ou dans une liste triée.
   - Appliquer la migration au démarrage local, aux instantanés cloud et aux restaurations JSON.
   - Préserver le texte, la date d’origine et `createdAt`.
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
