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

À exécuter **sur Linux** (ou dans un conteneur Linux) :

```bash
npm install
npm run dist:linux   # produit release/GitDesk-<version>.AppImage et release/gitdesk_<version>_amd64.deb
```

- AppImage : `chmod +x GitDesk-*.AppImage && ./GitDesk-*.AppImage`
- Debian/Ubuntu : `sudo apt install ./release/gitdesk_*_amd64.deb`

Depuis Windows, on peut utiliser Docker :

```bash
docker run --rm -v "$PWD":/project -w /project electronuserland/builder \
  bash -c "npm ci && npm run dist:linux"
```

Pour une icône personnalisée, déposez `build/icon.png` (512×512).
Pensez à remplacer le champ `linux.maintainer` de `package.json` (requis pour le .deb).

## Architecture

| Dossier | Rôle |
|---|---|
| `src/main/git.ts` | exécution de git et analyse des sorties (status v2, log, diff, blame…) |
| `src/main/handlers.ts` | opérations exposées à l'interface (un handler = un canal IPC) |
| `src/main/askpass.ts` | pont d'authentification git/ssh → boîte de dialogue |
| `src/preload/preload.ts` | pont sécurisé (`contextIsolation`, `sandbox`) |
| `src/renderer/` | interface React (graphe dans `graph.ts`, actions dans `actions.tsx`) |
