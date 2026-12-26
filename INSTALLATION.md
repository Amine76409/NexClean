# Installer NexClean

Il faut Windows 10 ou 11 en 64 bits, et environ 400 Mo.

1. Télécharge `NexClean-Installation.exe` dans les [Releases](../../releases/latest).
2. Ouvre-le. Si Windows affiche « Windows a protégé votre ordinateur », clique sur **Informations complémentaires**, puis **Exécuter quand même**. C'est parce que le programme n'est pas signé.
3. Suis les étapes. NexClean s'installe pour ton compte, sans droits administrateur.

Pour vérifier le fichier, compare son SHA-256 avec celui de la Release : `certutil -hashfile NexClean-Installation.exe SHA256`

## Désinstaller

Paramètres Windows > Applications > NexClean > Désinstaller. Tu peux garder ou effacer l'historique.

## En cas de problème

- **Nettoyage : des fichiers restent.** Ils sont utilisés. Ferme les programmes concernés et recommence.
- **Antivirus indisponible.** Un autre antivirus remplace Defender, ou il est désactivé.
- **Un programme du démarrage est grisé.** Il concerne tout le PC : utilise le bouton Gestionnaire des tâches.
- **Repartir de zéro.** Ferme NexClean et supprime le dossier `%APPDATA%\NexClean`.

## Lancer depuis le code

Installe [Node.js](https://nodejs.org) 24, puis double-clique sur `lancer.bat`.
