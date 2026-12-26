# NexClean

NexClean nettoie, range et vérifie un PC Windows. Il montre toujours ce qu'il va faire avant de le faire.

![La carte du disque, avec un dossier d'exemple](docs/disque.png)

**Installer :** télécharge `NexClean-Installation.exe` dans les [Releases](../../releases/latest). Le détail est dans [INSTALLATION.md](INSTALLATION.md).

## Les 12 espaces

| Espace | Ce qu'il fait |
|---|---|
| Tableau de bord | L'état du disque, de l'antivirus et du démarrage, et un rapport PDF |
| Nettoyage | Temporaires, caches, rapports de plantage, vieux installateurs, corbeille |
| Doublons | Compare le contenu complet des fichiers (SHA-256), garde toujours une copie |
| Disque | Une carte où la surface d'un bloc est la taille du fichier |
| Rangement | Propose un plan par type ou par date, puis peut tout annuler |
| Inspecteur | Vrai type, sécurité, métadonnées et note de présentation d'un document |
| Antivirus | Pilote Microsoft Defender et cherche les fichiers louches |
| Logiciels | Liste et désinstalle avec le vrai programme de chaque logiciel |
| Démarrage | Coupe un programme comme le Gestionnaire des tâches |
| Assistant | Répond avec l'état du PC, avec ou sans IA |
| Historique | Tout ce qui a changé |
| Réglages | Seuils, dossiers ignorés, IA |

![Un document inspecté](docs/inspecteur.png)

## Architecture

```
interface (React)  →  gardien (Electron)  →  moteur (Node.js)  →  fichiers et Windows
 aucun accès au PC     vérifie chaque demande   processus séparé
```

- `src/commun/contrat.ts` : la liste complète des demandes possibles
- `src/interface/` : les pages
- `src/principal/` : la fenêtre, les secrets, la vérification
- `src/moteur/` : l'analyse et les actions, l'historique dans SQLite

## Règles de sécurité

- L'interface ne donne jamais un chemin à supprimer : seulement le numéro d'un fichier déjà montré.
- Juste avant de supprimer, NexClean vérifie que le fichier est au bon endroit et n'a pas changé.
- Les liens ne sont jamais suivis. Le dossier Windows et les programmes sont protégés.
- Les fichiers personnels vont à la corbeille. Seuls les caches et temporaires sont supprimés directement.
- C'est Defender qui met en quarantaine, pas NexClean.
- L'IA est éteinte au départ. Les clés sont chiffrées par Windows.

## Limites

- Pas de droits administrateur : les fichiers réservés à Windows ne sont pas nettoyés.
- La note de présentation suit des règles simples. Elle juge la forme, pas les idées.
- Un fichier « sans indice » n'est pas forcément sûr.
- L'installateur n'est pas signé : Windows affiche un avertissement.

## Développer

Il faut Node.js 24. `npm ci`, puis `node node_modules/electron/install.js`, puis `npm run demarrer`.

`npm test` teste le moteur avec de vrais fichiers. `npm run test:app` ouvre l'application et clique dedans. `npm run installateur` fabrique le `.exe` (il faut NSIS). GitHub lance tout ça sur Windows à chaque envoi.
