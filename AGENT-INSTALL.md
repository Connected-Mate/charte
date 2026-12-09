# Install Charte with your coding agent

Copy the prompt below and paste it into Claude Code. It installs Charte, connects it, and checks that it works.

---

```text
Install Charte for me (brand-identity MCP server + /brand skill, https://github.com/Connected-Mate/charte). Follow these steps exactly, show me each command's result, and stop to ask me if anything fails.

1. Check that Node.js 20 or newer is installed (`node -v`). If it is missing or older, stop and tell me to install it from https://nodejs.org.
2. Clone the project into my home folder (skip the clone if ~/charte already exists, and run `git -C ~/charte pull` instead):
   git clone https://github.com/Connected-Mate/charte.git ~/charte
3. Install and register it: cd ~/charte && ./install.sh
4. Verify: run `claude mcp list` and confirm the line for "charte" says it is connected.
5. Tell me to restart you so the new tools and the /brand skill load. After the restart, I type /brand and describe my business.

Rules: do not use sudo, do not change any other MCP server or setting, do not commit or publish anything.
```

---

## What the prompt does

| Step | What happens |
|------|--------------|
| 1–2 | Checks Node.js ≥ 20, downloads Charte to `~/charte` |
| 3 | `install.sh` installs dependencies, registers the MCP server (`claude mcp add charte --scope user`) and links the `/brand` skill into `~/.claude/skills/brand` |
| 4–5 | Checks the connection, then a restart loads `/brand` |

Any other MCP client: add a server named `charte` with command `node` and argument `<absolute path>/src/server.js` (stdio).

## Version française

```text
Installe Charte pour moi (serveur MCP d'identité de marque + skill /brand, https://github.com/Connected-Mate/charte). Suis exactement ces étapes, montre-moi le résultat de chaque commande, et arrête-toi pour me demander si quelque chose échoue.

1. Vérifie que Node.js 20 ou plus récent est installé (`node -v`). S'il manque ou s'il est trop ancien, arrête-toi et dis-moi de l'installer depuis https://nodejs.org.
2. Clone le projet dans mon dossier personnel (si ~/charte existe déjà, ne clone pas et lance plutôt `git -C ~/charte pull`) :
   git clone https://github.com/Connected-Mate/charte.git ~/charte
3. Installe et enregistre-le : cd ~/charte && ./install.sh
4. Vérifie : lance `claude mcp list` et confirme que la ligne « charte » indique qu'il est connecté.
5. Dis-moi de te redémarrer pour charger les nouveaux outils et le skill /brand. Après le redémarrage, je tape /brand et je décris mon activité.

Règles : pas de sudo, ne modifie aucun autre serveur MCP ni réglage, ne commit et ne publie rien.
```
