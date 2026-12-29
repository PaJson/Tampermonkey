# Tampermonkey scripts

Userscripts I run in Tampermonkey on Firefox to simplify tasks on certain pages. The repo is public.

## Layout

Each script is one file in `scripts/`: `scripts/<name>.user.js`. Git keeps the old versions, so file names carry no version number.

## Releasing: `main` is what my browser installs

Each script's `@updateURL` and `@downloadURL` point at its raw file on `main`, so anything pushed or merged there reaches the browser at the next update check.

- **Bump `@version` with every change to a script.** Without it Tampermonkey ignores the change.
- **Never rename or move a script file** (its update URL would break).
- **Keep `@name` and `@namespace`** (a change installs a second copy).
- A new script gets both URL lines and a row in `README.md`.

## Code rules

- Plain JavaScript, no build step, one self-contained file per script.
- Keep `@match` and `@grant` as narrow as the script needs.
- **Shared panel:** the `SHARED PANEL` block (folder box, Copy, Download All) is identical in every script that has it; change them all together. Placement is set where the panel is created.
- **Colours:** blue `#0072B2`, gray `#6e7781`, orange `#E69F00`; a symbol or text always says the state too.
- **Line endings:** LF everywhere.
- **Verification:** there are no automated tests. Say what was only read and not run in the browser.
- **Commit messages:** Markdown: short imperative subject, body with bullet lists and `code` names.

## Workflow

- Claude works on a branch, never on `main`.
- Claude commits, pushes, opens pull requests and merges them without asking for approval. A merge into `main` is a release to my browser.
- Never write secrets or local paths into committed files.

## How to work with me

- I am comfortable with Python.
- Say plainly when something is read from code or docs but not run or verified.
- Check external tools' real options before claiming them.
