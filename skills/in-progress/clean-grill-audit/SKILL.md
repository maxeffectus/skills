---
name: clean-grill-audit
description: After implementation, check a project's open clean-grill decisions against the code, spec and ADRs, and mark each kept, changed or dropped.
disable-model-invocation: true
---

Call the Skill tool with "decision-log". Then audit the decisions that `clean-grill` logged for the current project. The judgement is yours, from the project's artifacts: the user only runs the command.

1. Run `open`. It prints this project's answered decisions that no audit has marked yet, each with its `decision`, `question`, last `answer`, hidden menu and `id`.
2. For each decision, find what was built: the code, the spec or issue, the ADRs, `GLOSSARY.md`, the commits since the decision's `ts`. Give it a status:
   - **kept**: what was built does what the answer says.
   - **changed**: the decision was carried out differently. Say how, and why where the artifacts show it.
   - **dropped**: the decision was reversed or abandoned.
   - Its part of the work is not built yet: leave it open for a later audit.
3. For each decision with a status, run `audit` with `{ "id", "status", "note" }`. The note cites the evidence: a `file:line`, a commit, an ADR, an issue.

Done when every decision from `open` has a status or a reason to stay open. Report the counts of kept, changed, dropped and still open, and list the changed and dropped decisions with their notes.
