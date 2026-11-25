# app

An Electron application with React and TypeScript

## Recommended IDE Setup

- [VSCode](https://code.visualstudio.com/) + [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) + [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode)

## Project Setup

### Install

```bash
$ npm install
```

### Development

```bash
$ npm run dev
```

### Tester l’aide à distance en local

L’aide à distance utilise le backend de signalisation défini à la racine du dépôt. Aucun
déploiement ni compte n’est nécessaire.

1. À la racine du dépôt, démarrez le backend :

   ```bash
   docker compose up --build
   ```

   L’API locale répond sur `http://127.0.0.1:8000/health` et la signalisation WebSocket sur
   `ws://127.0.0.1:8000/ws/help`.

2. Construisez l’application puis ouvrez-la dans deux terminaux distincts :

   ```bash
   cd app
   npm install
   npm run build
   npm run start
   ```

   Exécutez `npm run start` une seconde fois dans le deuxième terminal pour ouvrir une deuxième
   fenêtre de l’application.

3. Dans la première fenêtre, laissez **J’ai besoin d’aide** sélectionné et copiez le code affiché.
   Dans la deuxième, choisissez **J’aide un proche**, indiquez un prénom et saisissez le code.
4. Dans la première fenêtre, acceptez la confirmation native, puis choisissez l’écran à partager.
   Le bandeau rouge **Votre écran est partagé — Arrêter** doit rester visible.
5. Dans la deuxième fenêtre, cliquez sur la vidéo. Un cercle rouge doit apparaître dans la première.
   Vérifiez que le clic ne contrôle pas la souris de l’autre fenêtre ; terminez avec **Arrêter**.
6. Vérifiez aussi un code erroné, un refus de la confirmation et l’arrêt du backend pendant une
   session : chaque cas doit afficher une erreur en français.

Le code expire après dix minutes et ne peut servir qu’une fois. Pour arrêter le backend, utilisez
`Ctrl+C` dans le terminal Docker. Les sessions sont conservées uniquement en mémoire et ne
survivent pas à l’arrêt du backend.

Tests backend et lint (depuis la racine) :

```bash
backend\.venv\Scripts\python.exe -m pytest backend\tests -q
backend\.venv\Scripts\ruff.exe check backend
```

### Build

```bash
# For windows
$ npm run build:win

# For macOS
$ npm run build:mac

# For Linux
$ npm run build:linux
```
