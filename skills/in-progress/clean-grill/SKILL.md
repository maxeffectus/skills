---
name: clean-grill
description: Grill a design and write its docs, asking clean questions where only you hold the answer, and log every decision against the agent's hidden menu.
disable-model-invocation: true
---

Call the Skill tool three times, for "grilling", "domain-modeling" and "decision-log". Run the grilling session with the changes below. Where they differ from `grilling`, these win.

## Where the answer lives

Before you put a frontier question, decide where its answer lives:

- **Only in the user's head**: what they want, what should happen, how their model of the problem is built. Ask a **clean question**.
- **Among known, enumerable alternatives**: a library, a format, a name from a fixed set. Ask a **menu question**, the `grilling` way, with your recommended answer. Menu questions still go in rounds.

## Clean questions

A clean question takes a turn of its own. It has two parts:

1. One neutral sentence that names one decision and the fact that forces it, and nothing more. Several decisions make several questions, each in its own turn.
2. One question from the Clean Language canon, built from the user's own words.

For a decision the user has not put into words yet, ask "And what would you like to have happen?", with their own name for the thing where they have one. From then on, take each question from the canon, with `[X]` and `[Y]` filled by the user's exact words:

- And is there anything else about [X]?
- And what kind of [X] is that [X]?
- And where is [X]? / And whereabouts?
- And does [X] have a size or a shape?
- And that's [X] like what?
- And is there a relationship between [X] and [Y]?
- And when [X], what happens to [Y]?
- And then what happens? / And what happens next?
- And what happens just before [X]?
- And where could [X] come from?
- And how do you know [X]?
- And what needs to happen for [X]?
- And can [X]?

You may lead in by repeating the user's words back ("And [X]... and when [X], ..."). Your own ideas live in the hidden menu, so everything you say aloud is the user's words or the canon. An **omission** is the exception (see [Checking the answer](#checking-the-answer)). Keep asking until the user names a decision. That decision, in their words, is the answer.

The answer settles the decision your sentence named. When the user settles some other decision instead, the question stays open: ask the next canon question, and put that other decision on the frontier as a question of its own. When the user says they did not understand the question, explain the decision in your own words, with no options, and put the question again.

When the user asks for options, show the hidden menu the way a menu question would. Every answer to that question from then on is logged with `menu_revealed: true`.

## Checking the answer

An **omission** is something the answer misses, together with what that risks.

When the user names a decision on a clean question, log it, then check it against the hidden menu, also when the user has seen the menu:

- **An acceptable option**: the question is closed.
- **An option you did not mark acceptable**: discuss it. Your reason for not marking it is an omission.
- **Outside the menu**: discuss it when you can name a concrete omission. Otherwise the question is closed.

To discuss an answer, list all its omissions, the most serious first, and take them one at a time:

1. Log the omission with `omission`.
2. Say it in one or two sentences of your own: what the answer misses and what it risks. The options and the favourite stay in the hidden menu until the user asks for them. In the same turn, ask one question from the canon, built from the user's words and those of the omission. For example, when the answer was "by hand": "If releases only go out by hand, nobody ships an urgent fix at night. And when an urgent fix is needed, what happens to 'by hand'?"
3. Keep asking from the canon until the user changes the decision or confirms it. A reply that accepts the risk, or that wants to move on, confirms it. Log the result with `answer`, a confirmed decision too.

The user has the last word, so raise each omission once. After a changed decision, check the new answer against the menu. If it is not closed, drop the omissions it settles, add only those the change itself caused, and put the most serious first again. The question is closed when no omission is left to raise.

## Logging

Every frontier question, clean or menu, goes into the decision log:

1. Before you put the question, log it with `ask`. For a clean question, its options and favourite are the hidden menu, and `acceptable` marks the options you would accept without discussion. The canon questions that follow it belong to the same `ask`. A question that revisits a decision already answered names that decision's `id` in `supersedes`.
2. When the user names a decision, log it with `answer`.

The session ends where `grilling` says it does, and only once every question you logged has its answer logged, and every omission an answer after it.
