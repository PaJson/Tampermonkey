# Tampermonkey scripts

Userscripts I run in Tampermonkey on Firefox to simplify tasks on certain pages. The repo is public.

## Layout

Each script is one file at the top level: `<name>.user.js`. Git keeps the old versions, so file names carry no version number.

## Releasing: `main` is what my browser installs

Each script's `@updateURL` and `@downloadURL` point at its raw file on `main`, so anything pushed or merged there reaches the browser at the next update check.

- **Bump `@version` with every change to a script.** Without it Tampermonkey ignores the change.
- **Never rename a script file** (its update URL would break).
- **Keep `@name` and `@namespace`** (a change installs a second copy).
- A new script gets both URL lines and a row in `README.md`.

## Code rules

- Plain JavaScript, no build step, one self-contained file per script.
- Keep `@match` and `@grant` as narrow as the script needs.
- **Line endings:** LF everywhere.
- **Verification:** there are no automated tests. Say what was only read and not run in the browser.
- **Commit messages:** Markdown: short imperative subject, body with bullet lists and `code` names.

## Workflow

- Claude works on a branch, never on `main`.
- Claude pushes or opens a pull request only when I approve.
- Never write secrets or local paths into committed files.

## How to work with me

- I am comfortable with Python.
- Say plainly when something is read from code or docs but not run or verified.
- Check external tools' real options before claiming them.
