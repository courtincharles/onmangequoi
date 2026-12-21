# onmangequoi

Maquette web interactive de planification de menus végétariens (midi et soir) avec exclusion d'ingrédients au démarrage et liste de courses agrégée.

## Structure du dépôt
- `index.html` : interface (accueil d'exclusion d'ingrédients, planning 7 jours midi/soir, liste de courses).
- `styles.css` : styles responsives.
- `app.js` : chargement des catalogues JSON, filtrage d'exclusion, génération hebdomadaire, sauvegarde `localStorage`.
- `data/index.json` : index léger des recettes.
- `data/recipes/01.json` & `02.json` : fiches recettes détaillées avec ingrédients et catégories.
- `assets/recipes/` : dossier prévu pour les images `.webp` des recettes.

## Publication GitHub Pages
1. **Settings > Pages > Build and deployment** : Source = `Deploy from a branch`, Branch = `main` / `/ (root)`.
2. Ouvrir `https://courtincharles.github.io/onmangequoi/`.
