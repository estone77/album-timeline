# Setup on a new machine

Two machines are in use: a Windows PC and a Mac. Each step has both versions.
Target versions: Node 26 LTS, Git 2.5x or newer.

## 1. Install the tools

**Windows (PowerShell):**

```powershell
winget install OpenJS.NodeJS.LTS
winget install Git.Git
winget install Microsoft.VisualStudioCode
```

Git for Windows includes Git Credential Manager, which handles GitHub sign-in on the first push.

**macOS (zsh, Terminal):** install [Homebrew](https://brew.sh) first, then:

```zsh
brew install git fnm gh
brew install --cask visual-studio-code
echo 'eval "$(fnm env --use-on-cd --shell zsh)"' >> ~/.zshrc
source ~/.zshrc
```

`fnm` (Fast Node Manager) reads the repo's `.nvmrc` and switches Node versions automatically.
`gh` (GitHub CLI) handles GitHub sign-in: run `gh auth login`, choose **GitHub.com**, **HTTPS**,
and **Yes** to "Authenticate Git with your GitHub credentials".

## 2. Clone the repository

```
git clone https://github.com/estone77/album-timeline.git
cd album-timeline
```

## 3. Set the commit identity (once per clone)

The identity is set per repo, so work repos on the same machine are unaffected. The noreply
address keeps a personal email out of the public commit history.

```
git config user.name "Ethan Pearlstone"
git config user.email "61264253+estone77@users.noreply.github.com"
```

## 4. Install the right Node version and the dependencies

**macOS:** `fnm install` (reads `.nvmrc`), then `node --version` should print `v26.x`.
**Windows:** `node --version` should print `v26.x`; if not, `winget upgrade OpenJS.NodeJS.LTS`.

```
npm ci
```

`npm ci` installs exactly what `package-lock.json` records. If it fails with `EBADDEVENGINES`,
the Node version is wrong: npm refuses to run on anything other than Node 26.

## 5. Run it

```
npm run dev
```

Open http://localhost:5173. Check that everything works: `npm test`, `npm run lint`, `npm run build`.

## 6. Open it on the iPhone

1. Put the computer and the iPhone on the same Wi-Fi network (not a guest network, which
   usually blocks device-to-device traffic).
2. Run `npm run dev:lan`. Vite prints a **Network** URL such as `http://192.168.1.155:5173/`.
3. Allow incoming connections:
   - **Windows:** the Wi-Fi network profile must be **Private**
     (Settings > Network & internet > Wi-Fi > your network > Network profile type).
     When Windows Firewall asks about Node.js, click **Allow**.
   - **macOS:** if asked "Do you want the application node to accept incoming network
     connections?", click **Allow**.
4. On the iPhone, open the Network URL in Safari. The audio test page is at `/spikes/audio/`.

**Phone can't connect?** Use the Network URL, not `localhost`. Re-check the network profile and
firewall prompt. Some routers enable "client isolation", which blocks devices from reaching
each other.

## Using Claude Code

The repo's `CLAUDE.md` holds the stack, commands, conventions, and session protocols, and
`.claude/launch.json` defines the `dev-lan` server for the desktop app's preview. Start each
session with `git pull` and by reading `docs/STATUS.md`.

**Session-start prompt** (paste into a new Claude Code session; edit the "Today" line):

```text
New session on Album Timeline. Run the start-of-session protocol in CLAUDE.md:
git pull, then read docs/STATUS.md. Use the teaching format from CLAUDE.md.

First, in a few lines: where we left off, the next step, and any open question
that blocks it. If this machine isn't set up yet (check node --version and that
node_modules exists), walk me through docs/SETUP.md first.

Today: pick up at Next steps item 1 in STATUS.md.

Plan before coding anything non-trivial and ask me before deciding open
questions. When I say we're wrapping up, run the end-of-session protocol:
update STATUS.md and PORTFOLIO.md (including the glossary and milestone log),
commit, push, and tell me exactly where we left off.
```
