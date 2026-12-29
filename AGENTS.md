# Working agreements

Read and follow [CLAUDE.md](CLAUDE.md) before working on this project. It is the project guide for
every agent, and its relative paths start at the repository root.

- Make a plan before edits, keep diffs small, and ask before adding a dependency.
- Put code, test, workflow and docs changes on a branch in a git worktree of its own and open a pull
  request. The maintainer approves the merge. Never push them to `main`: a push there publishes the site.
- This repository is public. Commit only with the GitHub noreply address in the local git config.
- Run `npm run validate`, `npm test` and `npm run build`, and report skipped browser tests by name.

Procedures are written once, for every agent. Open the matching file before doing the task, and
write its log entries to the `log.md` beside it:

- [refresh-tiers](.claude/skills/refresh-tiers/SKILL.md): read the tier lists and Warcraft Logs.
- [watch-creators](.claude/skills/watch-creators/SKILL.md): the morning run.
- [discord-scan](.claude/skills/discord-scan/SKILL.md): the class Discords.

The reasons behind the rules are in [docs/project-record.md](docs/project-record.md). It is history,
not instructions.
