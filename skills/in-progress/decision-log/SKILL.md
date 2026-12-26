---
name: decision-log
description: Record and read the clean-grill decision log. Use when clean-grill or clean-grill-audit has a question, an answer, an omission or an audit to log.
---

The **decision log** is a JSONL file that records, for every grilling question, the menu the agent had in mind, how the user's answer relates to it and which omissions they discussed, and later whether the decision held up. `scripts/decision-log.mjs` in this skill's directory is the only writer, so every entry has the same schema.

Run it from the project the decisions belong to, with a JSON payload on stdin:

```bash
node <this skill's directory>/scripts/decision-log.mjs <command> <<'EOF'
{ ... }
EOF
```

Write every text field in English, whatever language the session runs in. Translate the user's words faithfully, keeping their terms and names as they said them.

## Commands

- **`ask`**, `{ "mode", "decision", "question", "options", "favourite", "acceptable", "supersedes" }`. Prints the decision's `id`.
  - `mode`: `clean` for a clean question, `menu` for a menu question.
  - `decision`: one sentence naming the decision and the fact that forces it.
  - `question`: the question as you put it to the user.
  - `options` and `favourite`: the menu, and the option you recommend. For a clean question this is the **hidden menu**. Run `ask` before you put the question, so the menu is written before you hear the answer.
  - `acceptable`: for a clean question, the options that would close it without discussion. The favourite is one of them.
  - `supersedes`: only for a question that revisits a decision already answered, its `id`. Once this question has its answer, the earlier decision leaves `open`: this one carries it.
- **`answer`**, `{ "id", "answer", "match", "menu_revealed" }`. Run it when the user names a decision. To correct an answer, run it again with the same `id`, before you log an omission.
  - The latest answer before the first omission is the **first answer**: it counts for how often answers match the menu. The latest answer of all is the **last answer**: `open` prints it, and the audit judges it. With no omission, they are the same.
  - `answer`: the decision in the user's words.
  - `match`: `favourite` (the answer is your favourite), `option` (another option of the menu) or `outside` (none of them).
  - `menu_revealed`: `true` when the user asked for options and you showed the hidden menu before they answered.
- **`omission`**, `{ "id", "missed", "risk" }`. Records something the answer to a clean question misses. The next `answer` with the same `id` is the user's decision after discussing it.
  - `missed`: what the answer misses.
  - `risk`: what that risks.
- **`open`**, no payload. Prints, as a JSON array, this project's answered decisions that no audit has marked and no answered decision supersedes, each with its question, menu and last answer.
- **`audit`**, `{ "id", "status", "note" }`. Records whether an answered decision held up in implementation. To correct an audit, run it again with the same `id`: the latest audit counts.
  - `status`: `kept`, `changed` or `dropped`.
  - `note`: what was built instead, or why it was dropped, citing the evidence.
- **`void`**, `{ "id", "reason" }`. Takes a question out of the experiment: its menu was logged after the answer, or another question already holds its decision. It leaves the `open` list.
  - `reason`: which of the two, and the other question's `id` where there is one.

The script writes the `version` of the clean-grill skills into every entry, so answers given under different rules can be told apart. Entries without a `version` were written before version 2, when an answer closed its question with no check.

## Where the log lives

The script picks the log file by the project's git `origin` URL, from `~/.config/decision-log/routes.json`:

```json
{
  "routes": [
    { "remote": "gitlab.example.com", "log": "/abs/path/work-decision-log.jsonl" },
    { "remote": "", "log": "/abs/path/decision-log.jsonl" }
  ]
}
```

The first route whose `remote` is part of the `origin` URL wins. An empty `remote` matches every project, including one with no remote, which the log knows by its path. When the script refuses because `routes.json` is missing, no route matches, or a route's `log` is `null`, ask the user where that log lives, write it into `routes.json`, and run the command again.
