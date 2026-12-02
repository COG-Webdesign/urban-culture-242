# Publication d’Urban Culture 242

https://cog-webdesign.github.io/urban-culture-242/

Le workflow GitHub Pages publie chaque modification de `main`. La synchronisation Instagram s’exécute depuis l’environnement local de l’équipe, qui envoie les nouvelles données et leurs images à ce dépôt. Si Instagram ne fournit pas un flux exploitable, le site garde le dernier flux publié.

## Synchronisation sans ordinateur local

Le workflow sélectionne Apify si le secret `APIFY_TOKEN` est configuré. Il demande au [collecteur Instagram d’Apify](https://apify.com/apify/instagram-post-scraper) au plus dix publications du profil public, avec une limite de 0,02 USD par exécution. Le flux peut conserver les deux publications précédentes nécessaires pour rester à douze entrées. Pour tester, lancez le workflow avec l’option d’actualisation Instagram activée.

En l’absence de clé Apify, le workflow peut lire le compte professionnel `@urban_culture_242` toutes les trois heures avec [Instagram API with Instagram Login](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/). Il conserve le dernier flux valide lorsque le service renvoie une erreur.

1. Dans le tableau de bord de l’application Meta, sous **Instagram → API setup with Instagram Login**, générez un jeton longue durée pour ce compte avec `instagram_business_basic`.
2. Dans **Settings → Secrets and variables → Actions** de ce dépôt, enregistrez le jeton sous `INSTAGRAM_ACCESS_TOKEN`.
3. Dans **Actions → Publier Urban Culture 242**, lancez **Run workflow** avec l’option d’actualisation Instagram activée. Après un premier déploiement réussi via Meta, désactivez la récupération locale.

Un jeton Instagram Login longue durée est valide 60 jours. Renouvelez le secret avant son expiration.

## Rendez-vous éditoriaux

Les éditions sont conservées dans `content/editions.json`. Ajoutez une édition `week` ou `month` avec un identifiant unique, une période, un visuel crédité et les sujets retenus. Pour les sorties hebdomadaires, indiquez la date du relais et utilisez le thème `Annonce` pour les titres à venir. Dans le rendez-vous du mois, citez le post source ou identifiez l’archive et la source documentaire du sujet.

Lancez `npm run build:editions` pour générer les pages, les archives et les liens vers l’édition la plus récente de chaque format. Les anciennes éditions restent accessibles après les mises à jour du flux Instagram.
