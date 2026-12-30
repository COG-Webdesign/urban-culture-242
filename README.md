# Diffusion d’Urban Culture 242

[Site public](https://cog-webdesign.github.io/urban-culture-242/)

La rédaction gère les articles et les éditions dans BLRM. Depuis cette copie éditoriale, `npm run prepare:site` prépare la copie de diffusion voisine sans envoi distant. Les données publiables et leurs ressources sont reprises, le flux Instagram de diffusion est conservé. Les modifications manuelles des pages ou des catalogues de diffusion peuvent être remplacées lors du transfert suivant.

## Vérifier les fichiers

Utilisez Node.js 22. Ces commandes vérifient les données, les pages, les liens internes et les métadonnées avant diffusion.

```sh
npm run build
npm test
```

Le workflow GitHub Pages exécute ces contrôles avant chaque déploiement. Seuls `index.html`, `articles/`, `rendez-vous/` et `assets/` sont déployés. Le transfert automatique depuis BLRM est facultatif et s’active dans le dépôt éditorial.

## Collecte Instagram

Le flux automatique retient les publications dont le compte auteur est `@urban_culture_242`, classées par date décroissante. Une collaboration publiée par un autre compte peut être ajoutée par la rédaction dans un article ou une édition, avec un lien vers la source. Elle est exclue du flux automatique.

La collecte programmée toutes les trois heures est centralisée ici. Les tests éditoriaux ne sollicitent aucun service distant. Le collecteur utilisé par le workflow a besoin des dépendances installées par `npm ci`. Une erreur de collecte ou de génération bloque le déploiement et conserve la version en ligne.

Le workflow sélectionne Apify si le secret `APIFY_TOKEN` est configuré. Il demande au [collecteur Instagram d’Apify](https://apify.com/apify/instagram-post-scraper) au plus dix publications du profil public, avec une limite de 0,02 USD par exécution. Le flux peut conserver les deux publications précédentes nécessaires pour rester à douze entrées. Pour tester, lancez le workflow avec l’option d’actualisation Instagram activée.

En l’absence de clé Apify, le workflow peut lire le compte professionnel `@urban_culture_242` toutes les trois heures avec [Instagram API with Instagram Login](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/). Il conserve le dernier flux valide lorsque le service renvoie une erreur.

1. Dans le tableau de bord de l’application Meta, sous **Instagram → API setup with Instagram Login**, générez un jeton longue durée pour ce compte avec `instagram_business_basic`.
2. Dans **Settings → Secrets and variables → Actions** de ce dépôt, enregistrez le jeton sous `INSTAGRAM_ACCESS_TOKEN`.
3. Dans **Actions → Publier Urban Culture 242**, lancez **Run workflow** avec l’option d’actualisation Instagram activée.

Un jeton Instagram Login longue durée est valide 60 jours. Renouvelez le secret avant son expiration.

## Contenus éditoriaux

Les catalogues `content/articles.json` et `content/editions.json` contiennent les contenus retenus par la génération dans BLRM. Les dates s’interprètent à Brazzaville. Toute modification éditoriale, y compris un retrait, doit être faite dans BLRM et reprise par un nouveau transfert. Le générateur reconstruit les pages et la liste datée des publications Instagram à partir des données locales.
