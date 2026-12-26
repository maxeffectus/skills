# Matt Pocock Skills

A collection of agent skills (slash commands and behaviors) loaded by Claude Code. Skills are organized into buckets and consumed by per-repo configuration emitted by `/setup-matt-pocock-skills`.

## Language

**Issue tracker**:
The tool that hosts a repo's issues: GitHub Issues, Linear, a local `.scratch/` markdown convention, or similar. Skills like `to-tickets`, `to-spec`, and `triage` read from and write to it.
_Avoid_: backlog manager, backlog backend, issue host

**Issue**:
A single tracked unit of work inside an **Issue tracker**: a bug, task, spec, or slice produced by `to-tickets`.
_Avoid_: ticket (use only when quoting external systems that call them tickets, or for a **Decision ticket**, see below)

**Decision ticket**:
A `wayfinder` unit: a child **Issue** of a `wayfinder:map` holding a *question* whose resolution is a decision, not a slice of a build to execute. The **decision** qualifier is what keeps it distinct from an implementation ticket; `wayfinder` introduces the term, then uses "ticket".

**Triage role**:
A canonical state-machine label applied to an **Issue** during triage (e.g. `needs-triage`, `ready-for-afk`). Each role maps to a real label string in the **Issue tracker** via `docs/agents/triage-labels.md`.

**Clean question**:
A `clean-grill` question for a decision whose answer lives only in the user's head. One neutral sentence names the decision and the fact that forces it; the question itself comes from the Clean Language canon, built from the user's own words. It offers no options.

**Menu question**:
A question that offers a choice among known, enumerable alternatives, with the agent's recommended answer. The default question of `grilling`; in `clean-grill`, the kind asked where the answer lies among such alternatives.

**Hidden menu**:
The options and the favourite the agent would have offered for a **Clean question**, written to the **Decision log** before the question is put and never shown unless the user asks for options.

**Acceptable option**:
An option of a **Hidden menu** that the agent would accept without discussion, marked before the question is put. The favourite is always one.

**Omission**:
Something the user's answer to a **Clean question** misses, together with what that risks.

**Decision log**:
The JSONL file where `clean-grill` records every question with its menu, how the user's answer relates to it and each **Omission** discussed, and where `clean-grill-audit` records whether each decision was kept, changed or dropped. The `decision-log` skill owns its schema.

## Relationships

- An **Issue tracker** holds many **Issues**
- An **Issue** carries one **Triage role** at a time
- A **Decision ticket** is an **Issue** (a child of a `wayfinder:map`)

## Flagged ambiguities

- "backlog" was previously used to mean both the *tool* hosting issues and the *body of work* inside it. Resolved: the tool is the **Issue tracker**; "backlog" is no longer used as a domain term.
- "backlog backend" / "backlog manager". Resolved: collapsed into **Issue tracker**.
