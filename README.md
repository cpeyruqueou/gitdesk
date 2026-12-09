<!-- AI-generated -->
# GitDesk

Client Git graphique multiplateforme (Linux, Windows, macOS) dont l'ergonomie s'inspire de SourceTree.
Electron + React + TypeScript ; toutes les opérations passent par le binaire `git` installé sur la machine.

Guide complet d'installation et d'utilisation : [docs/GitDesk-guide.pdf](docs/GitDesk-guide.pdf) (aussi en [.docx](docs/GitDesk-guide.docx)).

## Fonctionnalités

- **Onglets de dépôts** et page d'accueil : ajouter un dépôt existant, cloner, créer.
- **Statut des fichiers** : fichiers indexés et non indexés, indexation / désindexation / rejet
  **par fichier, par bloc ou par ligne** (cliquer les lignes du diff, Maj+clic pour une plage).
- **Commit** : amend, push immédiat, `--no-verify`, Ctrl+Entrée.
- **Historique** : graphe des branches, toutes les branches ou la branche courante, recherche par
  message, auteur, SHA, fichier ou contenu (`-S`), chargement progressif.
- **Détails d'un commit** : métadonnées, fichiers, diff ; liens vers les parents.
- **Branches, tags, remotes, remises** dans la barre latérale avec menus contextuels :
  checkout, création, renommage, suppression (locale/distante), suivi, fusion, rebase, push de tags…
- **Opérations** : fetch, pull (merge ou rebase), push (plusieurs branches, tags, force-with-lease),
  merge (`--no-ff`, `--squash`), rebase, cherry-pick, revert, reset (soft/mixed/hard), stash.
- **Conflits** : bandeau d'opération en cours (continuer / passer / abandonner), résolution
  « ours » / « theirs », marquer comme résolu, outil de fusion externe.
- **Blame** et **historique d'un fichier** (suivi des renommages).
- **Git-flow** intégré (sans extension) : init, start/finish feature, release, hotfix.
- **Authentification** : les demandes de mot de passe HTTPS et de passphrase SSH s'affichent
  dans une boîte de dialogue (pont `GIT_ASKPASS` / `SSH_ASKPASS`).
- Thème clair/sombre/système, ouverture d'un terminal ou du gestionnaire de fichiers, journal d'activité.

## Prérequis

- `git` ≥ 2.25 dans le `PATH`
- Node.js ≥ 20 pour compiler

## Développement

```bash
npm install
npm run dev      # Vite + Electron avec rechargement à chaud de l'interface
npm start        # compile puis lance l'application
```

## Paquets Linux

Le paquet `.deb` se construit **sur Linux x86_64** (Debian, Ubuntu, Mint…), avec Node.js ≥ 20, npm et git installés :

```bash
cd gitdesk
./scripts/build-deb.sh     # vérifie les prérequis, installe les dépendances, construit le paquet
# ou, si node_modules a déjà été installé sous Linux :
npm run dist:linux
```

Résultat : `release/gitdesk_<version>_amd64.deb`. Installation et désinstallation :

```bash
sudo apt install ./release/gitdesk_0.1.0_amd64.deb
sudo apt remove gitdesk
```

Le paquet installe l'application dans `/opt/GitDesk`, la commande `gitdesk`, une entrée de menu
(catégorie Développement) et son icône. Il dépend de `git` et des bibliothèques nécessaires à Electron,
qu'`apt` installe au besoin.

- Si le dossier a été copié depuis Windows, `build-deb.sh` réinstalle `node_modules` (les binaires Windows ne conviennent pas).
- Remplacez le champ `build.linux.maintainer` de `package.json` (adresse fictive) avant de diffuser le paquet.
- L'icône est `public/icon.png` ; la version du paquet est celle de `package.json`.

## Architecture

| Dossier | Rôle |
|---|---|
| `src/main/git.ts` | exécution de git et analyse des sorties (status v2, log, diff, blame…) |
| `src/main/handlers.ts` | opérations exposées à l'interface (un handler = un canal IPC) |
| `src/main/askpass.ts` | pont d'authentification git/ssh → boîte de dialogue |
| `src/preload/preload.ts` | pont sécurisé (`contextIsolation`, `sandbox`) |
| `src/renderer/` | interface React (graphe dans `graph.ts`, actions dans `actions.tsx`) |
