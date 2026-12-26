import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./decision-log.mjs", import.meta.url));

test("ask appends the hidden menu to the log routed by the remote", () => {
  const world = makeWorld({ remote: "https://github.com/someone/app.git" });

  const result = world.run("ask", {
    mode: "clean",
    decision: "Where retries live, because the client and the queue both retry",
    question: "And what would you like to have happen when a send fails?",
    options: ["client retries", "queue retries"],
    favourite: "queue retries",
    acceptable: ["queue retries"],
  });

  assert.equal(result.status, 0, result.stderr);
  const [entry] = world.entries(world.personalLog);
  assert.equal(entry.event, "ask");
  assert.equal(entry.id, result.stdout.trim());
  assert.equal(entry.project, "https://github.com/someone/app.git");
  assert.equal(entry.mode, "clean");
  assert.deepEqual(entry.options, ["client retries", "queue retries"]);
  assert.equal(entry.favourite, "queue retries");
  assert.deepEqual(entry.acceptable, ["queue retries"]);
});

test("ask refuses a clean question whose options are not marked acceptable or not", () => {
  const world = makeWorld({ remote: null });
  const { acceptable, ...unmarked } = cleanAsk();

  const result = world.run("ask", unmarked);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /acceptable/);
  assert.equal(existsSync(world.personalLog), false);
});

test("ask refuses an acceptable option that is not on the menu", () => {
  const world = makeWorld({ remote: null });

  const result = world.run("ask", { ...cleanAsk(), acceptable: ["queue retries", "no retries"] });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /acceptable/);
  assert.equal(existsSync(world.personalLog), false);
});

test("ask refuses a clean question whose favourite is not acceptable", () => {
  const world = makeWorld({ remote: null });

  const result = world.run("ask", { ...cleanAsk(), acceptable: ["client retries"] });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /acceptable/);
  assert.equal(existsSync(world.personalLog), false);
});

test("a session in a work repository writes to the work log, not the personal one", () => {
  const world = makeWorld({ remote: "git@gitlab.work.example:team/service.git" });

  const result = world.run("ask", menuAsk());

  assert.equal(result.status, 0, result.stderr);
  assert.equal(world.entries(world.workLog).length, 1);
  assert.equal(existsSync(world.personalLog), false);
});

test("a work repository whose log is not chosen yet is refused, and nothing is written", () => {
  const world = makeWorld({ remote: "git@gitlab.work.example:team/service.git", workLogChosen: false });

  const result = world.run("ask", menuAsk());

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /gitlab\.work\.example/);
  assert.equal(existsSync(world.personalLog), false);
});

test("a missing routes.json is refused with its path, and nothing is written", () => {
  const world = makeWorld({ remote: null });
  rmSync(world.routesFile);

  const result = world.run("ask", menuAsk());

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /^No routes\.json at /);
  assert.equal(existsSync(world.personalLog), false);
});

test("a project that no route matches is refused, and nothing is written", () => {
  const world = makeWorld({ remote: "https://github.com/someone/app.git" });
  writeFileSync(world.routesFile, JSON.stringify({ routes: [{ remote: "gitlab.work.example", log: world.workLog }] }));

  const result = world.run("ask", menuAsk());

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /github\.com\/someone\/app\.git/);
  assert.equal(existsSync(world.workLog), false);
});

test("a repository without a remote is known by its path and goes to the personal log", () => {
  const world = makeWorld({ remote: null });

  const result = world.run("ask", menuAsk());

  assert.equal(result.status, 0, result.stderr);
  const [entry] = world.entries(world.personalLog);
  assert.equal(realpathSync(entry.project), realpathSync(world.repo));
});

test("ask refuses a favourite that is not one of the options", () => {
  const world = makeWorld({ remote: null });

  const result = world.run("ask", { ...menuAsk(), favourite: "MongoDB" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /favourite/);
  assert.equal(existsSync(world.personalLog), false);
});

test("ask refuses a mode other than clean or menu", () => {
  const world = makeWorld({ remote: null });

  const result = world.run("ask", { ...menuAsk(), mode: "open" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /mode/);
  assert.equal(existsSync(world.personalLog), false);
});

test("answer records how the user's decision relates to the hidden menu", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", menuAsk()).stdout.trim();

  const result = world.run("answer", {
    id,
    answer: "No database: keep state in files",
    match: "outside",
    menu_revealed: true,
  });

  assert.equal(result.status, 0, result.stderr);
  const [, entry] = world.entries(world.personalLog);
  assert.equal(entry.event, "answer");
  assert.equal(entry.id, id);
  assert.equal(entry.answer, "No database: keep state in files");
  assert.equal(entry.match, "outside");
  assert.equal(entry.menu_revealed, true);
});

test("answer confirms the decision and match it wrote", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", menuAsk()).stdout.trim();

  const result = world.run("answer", { id, answer: "Postgres", match: "favourite" });

  assert.equal(result.stdout, `answered ${id}: favourite\n`);
});

test("answer refuses an id that was never asked", () => {
  const world = makeWorld({ remote: null });
  world.run("ask", menuAsk());

  const result = world.run("answer", { id: "nope", answer: "Postgres", match: "favourite" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /nope/);
  assert.equal(world.entries(world.personalLog).length, 1);
});

test("answer refuses a match outside favourite, option or outside", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", menuAsk()).stdout.trim();

  const result = world.run("answer", { id, answer: "Postgres", match: "close" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /match/);
  assert.equal(world.entries(world.personalLog).length, 1);
});

test("omission records what an answer misses and what that risks", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", cleanAsk()).stdout.trim();
  world.run("answer", { id, answer: "Both retry", match: "option" });

  const result = world.run("omission", { id, missed: "Two retry loops multiply", risk: "A failed send goes out many times" });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, `omission logged for ${id}\n`);
  const entry = world.entries(world.personalLog).at(-1);
  assert.equal(entry.event, "omission");
  assert.equal(entry.id, id);
  assert.equal(entry.missed, "Two retry loops multiply");
  assert.equal(entry.risk, "A failed send goes out many times");
});

test("omission refuses a question that has no answer yet", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", cleanAsk()).stdout.trim();

  const result = world.run("omission", { id, missed: "Two retry loops multiply", risk: "Duplicate sends" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, new RegExp(id));
  assert.equal(world.entries(world.personalLog).length, 1);
});

test("omission refuses a menu question", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", menuAsk()).stdout.trim();
  world.run("answer", { id, answer: "SQLite", match: "option" });

  const result = world.run("omission", { id, missed: "Two writers", risk: "Lock errors" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /clean/);
  assert.equal(world.entries(world.personalLog).length, 2);
});

test("omission refuses an entry that does not say both what is missed and what it risks", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", cleanAsk()).stdout.trim();
  world.run("answer", { id, answer: "Both retry", match: "option" });

  const noRisk = world.run("omission", { id, missed: "Two retry loops multiply" });
  const noMissed = world.run("omission", { id, risk: "Duplicate sends" });

  assert.notEqual(noRisk.status, 0);
  assert.match(noRisk.stderr, /risk/);
  assert.notEqual(noMissed.status, 0);
  assert.match(noMissed.stderr, /missed/);
  assert.equal(world.entries(world.personalLog).length, 2);
});

test("every entry carries the skill version, and a payload cannot set it", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", { ...cleanAsk(), version: 1 }).stdout.trim();
  world.run("answer", { id, answer: "Both retry", match: "option", version: 1 });
  world.run("omission", { id, missed: "Two retry loops multiply", risk: "Duplicate sends", version: 1 });
  world.run("audit", { id, status: "kept", note: "schema.sql", version: 1 });
  world.run("void", { id, reason: "Menu logged after the answer", version: 1 });

  const versions = world.entries(world.personalLog).map((entry) => entry.version);

  assert.deepEqual(versions, [2, 2, 2, 2, 2]);
});

test("open lists this project's answered decisions that no audit has marked yet", () => {
  const world = makeWorld({ remote: "https://github.com/someone/app.git" });
  const other = world.addRepo("https://github.com/someone/other.git");
  const answered = world.run("ask", menuAsk()).stdout.trim();
  world.run("answer", { id: answered, answer: "Postgres", match: "favourite" });
  world.run("ask", menuAsk());
  const elsewhere = world.run("ask", menuAsk(), other).stdout.trim();
  world.run("answer", { id: elsewhere, answer: "SQLite", match: "option" }, other);

  const result = world.run("open");

  assert.equal(result.status, 0, result.stderr);
  const open = JSON.parse(result.stdout);
  assert.equal(open.length, 1);
  assert.equal(open[0].id, answered);
  assert.equal(open[0].decision, menuAsk().decision);
  assert.equal(open[0].answer, "Postgres");
});

test("open shows only the latest answer to a decision answered twice", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", menuAsk()).stdout.trim();
  world.run("answer", { id, answer: "Postgres", match: "favourite" });
  world.run("answer", { id, answer: "SQLite", match: "option" });

  const open = JSON.parse(world.run("open").stdout);

  assert.equal(open.length, 1);
  assert.equal(open[0].answer, "SQLite");
  assert.equal(open[0].match, "option");
});

test("after an omission the log keeps the first answer, and open shows the last one", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", cleanAsk()).stdout.trim();
  world.run("answer", { id, answer: "Both retry", match: "option" });
  world.run("omission", { id, missed: "Two retry loops multiply", risk: "Duplicate sends" });
  world.run("answer", { id, answer: "Only the queue retries", match: "favourite" });

  const open = JSON.parse(world.run("open").stdout);

  assert.deepEqual(open.map((decision) => decision.answer), ["Only the queue retries"]);
  assert.deepEqual(
    world.entries(world.personalLog).map((entry) => entry.answer ?? entry.missed ?? entry.event),
    ["ask", "Both retry", "Two retry loops multiply", "Only the queue retries"],
  );
});

test("entries written before version 2 can still be opened and audited", () => {
  const world = makeWorld({ remote: "https://github.com/someone/app.git" });
  const { acceptable, ...ask } = cleanAsk();
  const old = { id: "0ld0ld00", ts: "2026-12-10T10:00:00.000Z", project: "https://github.com/someone/app.git" };
  mkdirSync(dirname(world.personalLog), { recursive: true });
  writeFileSync(
    world.personalLog,
    [
      { event: "ask", ...ask, ...old },
      { event: "answer", menu_revealed: false, answer: "Both retry", match: "option", ...old },
    ].map((entry) => JSON.stringify(entry) + "\n").join(""),
  );

  const open = JSON.parse(world.run("open").stdout);
  const audit = world.run("audit", { id: old.id, status: "kept", note: "queue.ts" });

  assert.deepEqual(open.map((decision) => decision.answer), ["Both retry"]);
  assert.equal(audit.status, 0, audit.stderr);
  assert.deepEqual(JSON.parse(world.run("open").stdout), []);
});

test("a superseded decision leaves the open list once the decision that revisits it is answered", () => {
  const world = makeWorld({ remote: null });
  const earlier = world.run("ask", menuAsk()).stdout.trim();
  world.run("answer", { id: earlier, answer: "Postgres", match: "favourite" });
  const later = world.run("ask", { ...menuAsk(), supersedes: earlier }).stdout.trim();

  const beforeAnswer = JSON.parse(world.run("open").stdout);
  world.run("answer", { id: later, answer: "SQLite", match: "option" });
  const afterAnswer = JSON.parse(world.run("open").stdout);

  assert.deepEqual(beforeAnswer.map((decision) => decision.id), [earlier]);
  assert.deepEqual(afterAnswer.map((decision) => decision.id), [later]);
  assert.equal(afterAnswer[0].supersedes, earlier);
});

test("ask refuses to supersede a decision that has no answer, and nothing is written", () => {
  const world = makeWorld({ remote: null });
  const unanswered = world.run("ask", menuAsk()).stdout.trim();

  const result = world.run("ask", { ...menuAsk(), supersedes: unanswered });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, new RegExp(unanswered));
  assert.equal(world.entries(world.personalLog).length, 1);
});

test("open runs without a payload, even when stdin stays open", async () => {
  const world = makeWorld({ remote: null });
  const child = spawn(process.execPath, [script, "open"], { cwd: world.repo, env: world.env });
  const timer = setTimeout(() => child.kill(), 5000);

  const [code] = await once(child, "exit");

  clearTimeout(timer);
  child.stdin.destroy();
  assert.equal(code, 0);
});

test("void marks a question invalid with its reason, and it leaves the open list", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", menuAsk()).stdout.trim();
  world.run("answer", { id, answer: "Postgres", match: "favourite" });

  const result = world.run("void", { id, reason: "Menu logged after the answer" });

  assert.equal(result.status, 0, result.stderr);
  const entry = world.entries(world.personalLog).at(-1);
  assert.equal(entry.event, "void");
  assert.equal(entry.id, id);
  assert.equal(entry.reason, "Menu logged after the answer");
  assert.deepEqual(JSON.parse(world.run("open").stdout), []);
});

test("void confirms the question it took out", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", menuAsk()).stdout.trim();

  const result = world.run("void", { id, reason: "Menu logged after the answer" });

  assert.equal(result.stdout, `voided ${id}\n`);
});

test("void refuses an id that was never asked", () => {
  const world = makeWorld({ remote: null });
  world.run("ask", menuAsk());

  const result = world.run("void", { id: "nope", reason: "" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /nope/);
  assert.equal(world.entries(world.personalLog).length, 1);
});

test("audit marks a decision kept, changed or dropped, and it leaves the open list", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", menuAsk()).stdout.trim();
  world.run("answer", { id, answer: "Postgres", match: "favourite" });

  const result = world.run("audit", { id, status: "changed", note: "Moved to SQLite for the embedded build" });

  assert.equal(result.status, 0, result.stderr);
  const entry = world.entries(world.personalLog).at(-1);
  assert.equal(entry.event, "audit");
  assert.equal(entry.id, id);
  assert.equal(entry.status, "changed");
  assert.equal(entry.note, "Moved to SQLite for the embedded build");
  assert.deepEqual(JSON.parse(world.run("open").stdout), []);
});

test("audit confirms the decision and status it wrote", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", menuAsk()).stdout.trim();
  world.run("answer", { id, answer: "Postgres", match: "favourite" });

  const result = world.run("audit", { id, status: "kept", note: "schema.sql" });

  assert.equal(result.stdout, `audited ${id}: kept\n`);
});

test("audit refuses a status other than kept, changed or dropped", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", menuAsk()).stdout.trim();
  world.run("answer", { id, answer: "Postgres", match: "favourite" });

  const result = world.run("audit", { id, status: "done", note: "" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /status/);
  assert.equal(world.entries(world.personalLog).length, 2);
});

test("audit refuses a decision that has no answer yet", () => {
  const world = makeWorld({ remote: null });
  const id = world.run("ask", menuAsk()).stdout.trim();

  const result = world.run("audit", { id, status: "kept", note: "" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, new RegExp(id));
  assert.equal(world.entries(world.personalLog).length, 1);
});

function menuAsk() {
  return {
    mode: "menu",
    decision: "Which database, because the service needs durable state",
    question: "Which database should the service use?",
    options: ["Postgres", "SQLite"],
    favourite: "Postgres",
  };
}

function cleanAsk() {
  return {
    mode: "clean",
    decision: "Where retries live, because the client and the queue both retry",
    question: "And what would you like to have happen when a send fails?",
    options: ["client retries", "queue retries", "both retry"],
    favourite: "queue retries",
    acceptable: ["queue retries", "client retries"],
  };
}

function makeWorld({ remote, workLogChosen = true }) {
  const root = mkdtempSync(join(tmpdir(), "clean-grill-"));
  const home = join(root, "home");
  const repo = join(root, "repo");
  const personalLog = join(root, "logs", "personal.jsonl");
  const workLog = join(root, "logs", "work.jsonl");
  const routesFile = join(home, ".config", "decision-log", "routes.json");
  mkdirSync(dirname(routesFile), { recursive: true });
  writeFileSync(
    routesFile,
    JSON.stringify({
      routes: [
        { remote: "gitlab.work.example", log: workLogChosen ? workLog : null },
        { remote: "", log: personalLog },
      ],
    }),
  );
  makeRepo(repo, remote);

  return {
    repo,
    routesFile,
    personalLog,
    workLog,
    addRepo(otherRemote) {
      const other = mkdtempSync(join(root, "repo-"));
      makeRepo(other, otherRemote);
      return other;
    },
    env: { ...process.env, HOME: home, USERPROFILE: home },
    run(command, payload, cwd = repo) {
      return spawnSync(process.execPath, [script, command], {
        cwd,
        input: payload === undefined ? "" : JSON.stringify(payload),
        encoding: "utf8",
        env: this.env,
      });
    },
    entries(log) {
      return readFileSync(log, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line));
    },
  };
}

function makeRepo(dir, remote) {
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q");
  if (remote) git(dir, "remote", "add", "origin", remote);
}

function git(cwd, ...args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
}
