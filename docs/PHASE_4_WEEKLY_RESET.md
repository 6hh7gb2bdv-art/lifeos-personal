# Phase 4 — Weekly Reset

## Principe

Le Weekly Reset est une lecture calculée des historiques existants. Il n'enregistre pas de copie des tâches et ne modifie aucune donnée à l'ouverture.

## Bilan

- Actions terminées : `completedAt` dans la semaine affichée.
- Habitudes réalisées : jours présents dans `habit.logs` pendant la semaine.
- À reporter / arbitrer : actions ouvertes qui ne sont pas explicitement abandonnées.
- Objectifs actifs : objectifs encore présents dans `data.goals`.

Les actions déjà terminées ne sont pas comptées une deuxième fois. Les tâches anciennes dont `completedAt` est identique à `createdAt` ne sont pas attribuées à une semaine : cette valeur peut provenir de la migration historique et ne prouve pas la date réelle d’accomplissement. Les étapes déjà terminées sans horodatage historique ne reçoivent pas de date reconstituée.

## Décisions explicites

- Reporter : attribue la date du lundi suivant à l'action source.
- Nouvelle date : modifie l'échéance de l'action source.
- Sans échéance : retire sa date.
- Abandonner : renseigne `abandonedAt`, conserve l'action dans les données et la retire des listes actives.

Ces opérations n'attribuent aucun XP. Une habitude manquée n'est pas convertie en action. Aucun élément n'est supprimé automatiquement.

## Préparation

Affiche les objectifs actifs, les étapes inachevées et les échéances des quatorze prochains jours, en priorisant les actions hautes avant les dates.

## Validation

Le test `scripts/test-calendar-weekly-reset.mjs` vérifie que le bilan ne modifie pas les données et que les décisions de report ou d'abandon ne touchent ni aux XP ni au statut d'accomplissement.
