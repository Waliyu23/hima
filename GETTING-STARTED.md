# Getting started with Hima in VS Code + Claude Code

## 1. Install the tools (once)
- Git: https://git-scm.com
- Node.js 20 LTS or newer: https://nodejs.org
- Docker Desktop: https://www.docker.com/products/docker-desktop
- Flutter SDK + Android Studio (for the Android emulator and SDK): https://docs.flutter.dev/get-started/install
- GitHub CLI (optional, makes step 3 easier): https://cli.github.com

## 2. Put this folder on your computer
Unzip `hima-starter.zip` somewhere you keep projects, e.g. `Documents/Projects/hima`.
Open that folder in VS Code (File > Open Folder).

## 3. Create the GitHub repository
Make a free account at https://github.com if you don't have one. Then, in the VS Code terminal:

```
git init
git add .
git commit -m "Project brief and feature spec"
gh auth login
gh repo create hima --private --source=. --push
```

No GitHub CLI? Create an empty private repo named `hima` on github.com, then run the
`git remote add origin ...` and `git push -u origin main` commands GitHub shows you.

## 4. Start Claude Code
Open the Claude Code panel in VS Code (or type `claude` in the terminal). It reads
`CLAUDE.md` automatically, so it already knows the project, stack, rules and phases.

## 5. Paste this first prompt

> Read CLAUDE.md and docs/feature-spec.pdf. We're starting Phase 0 for Hima.
> First check which tools I have installed (git, node, docker, flutter) and tell me
> what's missing. Then give me a short plan for Phase 0 and wait for my OK before
> writing code.

## 6. After that
- Each session: "Continue with Phase N" or "Read docs/progress.md and carry on."
- Test the app on your Android phone with USB debugging on, or in the Android emulator.
- Ask Claude Code to commit and push at the end of each session so nothing is lost.
