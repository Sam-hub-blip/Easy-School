# RevISE — Application de révision

RevISE est une application web de révision (quiz, flashcards méthode Leitner, tableau de bord statistique) développée en **HTML/CSS/JS vanilla** — aucun framework, aucune dépendance serveur.

## Structure du projet

```
RevISE/
├── index.html                  # Page d'accueil (Grille des matières S1/S2)
├── chapitres.html              # Page de config (Choix chapitres + Nb questions)
├── quiz.html                   # Moteur de quiz (Timer, barre, options)
├── flashcards.html             # Mode révision (Cartes à retourner)
├── stats.html                  # Tableau de bord (KPIs, Graphique Chart.js)
│
├── css/
│   ├── common.css              # Design system (Variables, Navbar, Footer, Dark mode)
│   ├── home.css                # Style de la grille d'accueil
│   ├── chapitres.css           # Style de la page de sélection
│   ├── quiz.css                # Style du quiz
│   ├── flashcards.css          # Style des cartes (Effet 3D)
│   └── stats.css               # Style du dashboard
│
├── js/
│   ├── storage.js              # Module de sauvegarde (getHistory, Leitner, etc.)
│   ├── home.js                 # Logique d'affichage dynamique
│   ├── quiz.js                 # Coeur du quiz (Fetch, Timer, Score)
│   ├── flashcards.js           # Logique des cartes (Retournement, Leitner)
│   ├── stats.js                # Calculs et graphiques
│   ├── theme.js                # Gestion thème clair/sombre
│   └── toast.js                # Notifications toast
│
├── data/
│   ├── subjects.json           # Arborescence S1/S2
│   ├── analysis-2.json         # Banque : Analyse II
│   ├── algebra-2.json          # Banque : Algèbre II
│   ├── prog-c.json             # Banque : Programmation C
│   ├── financial-math.json     # Banque : Maths financières
│   ├── mechanics-1.json        # Banque : Mécanique S1
│   ├── thermodynamique.json    # Banque : Thermodynamique S2
│   ├── algo.json               # Banque : Algorithmique
│   └── structures.json         # Banque : Structures de données
│
└── vendor/
    └── chart.umd.min.js        # Chart.js 4.x (local, pas de CDN)
```

## Installation

1. Clonez ou téléchargez le dossier `RevISE/`
2. Ouvrez `index.html` dans un navigateur moderne
3. **Ou servez-le** avec n'importe quel serveur statique :
   ```bash
   # Python
   python3 -m http.server 8080 --directory RevISE/
   # Node.js (npx)
   npx serve RevISE/
   # PHP
   cd RevISE/ && php -S localhost:8080
   ```

> Note : Un serveur est recommandé pour éviter les erreurs CORS lors du chargement des fichiers JSON.

## Fonctionnalités

- **Quiz** : Mode Entraînement (feedback immédiat) ou Examen (timer compte à rebours, correction à la fin)
- **Flashcards** : Méthode Leitner (5 boîtes), retournement 3D, raccourcis clavier
- **Statistiques** : KPIs, graphiques (barres, ligne, donut), historique filtrable
- **Thème** : Clair/sombre, sauvegardé en localStorage
- **Filtres** : Par matière, par difficulté, nombre de questions

## Technologies

- HTML5, CSS3 (variables CSS, dark mode natif)
- JavaScript vanilla (ES6+, localStorage, Fetch API)
- Chart.js 4.x (fichier local, aucun CDN)
- Responsive mobile-first
  👥 Auteurs

Projet réalisé par
ZONGO Samuel
BAZIE Grace Pelagie
KOURAOGO Oceane
NABI Bassiratou 
PALE Brice 
— Promotion CS28.
