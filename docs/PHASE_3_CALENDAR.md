# Phase 3 — Calendrier

## Architecture

Le calendrier est une projection des objets sources. Il ne copie pas les tâches, objectifs, étapes ou habitudes dans un stockage parallèle.

- Actions : projection de `data.tasks[].deadline` et de `time`.
- Objectifs : projection de `data.goals[].deadline` et des objectifs accomplis conservés.
- Étapes : projection de `steps[].deadline` au sein de leur objectif.
- Habitudes : occurrences calculées à partir de `days`, `time` et `logs`.
- Événements autonomes : `data.calendarEvents[]`, avec date de début et de fin pour les événements multi-jours.

Une modification d'échéance depuis le calendrier modifie directement l'objet d'origine. Les occurrences d'habitudes restent définies dans Routine. Les événements autonomes sont modifiables sans créer une seconde entrée.

## Vues

- Calendrier mensuel et hebdomadaire.
- Organisation : Aujourd'hui, Cette semaine, En retard, À venir et Sans date.
- Détail du jour sélectionné.
- Création et modification d'événements ponctuels ou multi-jours.

## Limites intentionnelles

- Pas de synchronisation avec des calendriers externes.
- Pas de récurrence autonome des événements : la récurrence est portée par les habitudes existantes.
- Pas de duplication des tâches ou des objectifs.
- Les objets sans date restent visibles dans la vue Sans date lorsqu'il s'agit d'actions ouvertes.

## Validation

Le test `scripts/test-calendar-weekly-reset.mjs` vérifie les projections, les occurrences récurrentes, les bornes hebdomadaires, les événements multi-jours et l'absence de mutation lors de la lecture.
