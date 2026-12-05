# Feuille de route — Calendrier et Weekly Reset

## État de référence

Le socle de synchronisation bidirectionnelle PWA ↔ D1 est déjà livré. Il constitue une capacité technique existante et ne remplace pas les prochaines phases fonctionnelles décrites ci-dessous.

Le travail de notifications Telegram de la PR #41 reste en brouillon et hors de cette séquence tant qu’il n’a pas été réévalué séparément.

## D. Calendrier — représentation temporelle commune

Le calendrier n’existe pas encore comme module autonome. La première étape consiste à établir une représentation temporelle commune des données actuelles, sans construire immédiatement un calendrier complexe.

Travaux :
- Rassembler les échéances des tâches, des objectifs et des étapes.
- Représenter les horaires des habitudes et leur récurrence.
- Distinguer les événements ponctuels des éléments récurrents.
- Gérer les actions sans date.
- Prévoir les événements sur plusieurs jours.
- Permettre de déplacer une échéance en modifiant l’objet d’origine, sans créer de doublon.

Architecture :
- Le calendrier ne possède pas de copie indépendante des tâches, objectifs, étapes ou habitudes.
- Il projette les objets existants à partir de leurs dates et horaires.
- Une modification dans le module d’origine doit se refléter automatiquement dans le calendrier.
- Les éventuels événements autonomes doivent rester distincts des projections des objets existants.

Critère : chaque élément apparaît au bon endroit, sans doublon et sans divergence avec son module d’origine.

## Phase 3 — Calendrier et organisation hebdomadaire

Deux vues complémentaires :

### Vue calendrier
- Vue hebdomadaire.
- Vue mensuelle.
- Échéances, horaires et événements.
- Objectifs et étapes.
- Habitudes récurrentes.

### Vue organisation
- Aujourd’hui.
- Cette semaine.
- En retard.
- À venir.
- Sans date.

Le calendrier doit rester une représentation temporelle du système personnel, et non devenir un calendrier professionnel généraliste.

## Phase 4 — Weekly Reset

Le Weekly Reset est une couche de lecture et de réorganisation au-dessus des données existantes. Il ne crée pas un second système de tâches.

### Bilan
- Actions terminées pendant la semaine.
- Habitudes réalisées pendant la semaine.
- Éléments à reporter ou à arbitrer.
- Objectifs actifs.

### En attente et réorganisation
- Montrer les actions non terminées, les échéances dépassées et les étapes d’objectifs inachevées.
- Permettre explicitement de reporter à la semaine suivante, choisir une nouvelle échéance, conserver sans échéance ou abandonner une action.
- Ne jamais supprimer automatiquement une action non terminée.

### Préparation
- Consulter les objectifs actifs.
- Visualiser les échéances à venir.
- Identifier les priorités de la semaine suivante.

### Règles de fonctionnement
- Reporter une action n’attribue aucun XP.
- Une action terminée ne peut pas être récompensée deux fois.
- Une habitude manquée ne devient pas automatiquement une tâche.
- Le bilan ne modifie pas rétroactivement les historiques.
- Aucune donnée n’est modifiée sans décision explicite de l’utilisateur.
- La première version fonctionne sans IA ; une aide IA pourra être ajoutée plus tard sans devenir une dépendance.

Critère : le bilan reflète les historiques réels et ne modifie aucune donnée sans action explicite.

## Ordre de réalisation

1. Finaliser les corrections de fiabilité et de cohérence de l’interface.
2. Implémenter et valider la Phase 3 — Calendrier.
3. Implémenter la Phase 4 — Weekly Reset au-dessus des données validées du calendrier et des modules existants.
4. Garder chaque phase isolée dans sa PR ; aucune fusion sans contrôles verts et validation fonctionnelle.
