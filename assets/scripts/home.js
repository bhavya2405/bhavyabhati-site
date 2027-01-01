// The home page: one real number on each of the two project cards (task 010).
//
// The page itself is plain HTML: the name, one line, the two cards, experience and education.
// This script only adds the two numbers, so that neither is typed into the page by hand. Each
// is read from the project's own file in data/, and each can show where it comes from.
//
//   agent-ops-harness   failures made on purpose, and how many were caught (harness/project.json)
//   spec-rl             runs that passed with tips, of all runs (spec-rl/project.json)

import { count, getJson, markReady, showProblem } from "./dom.js";
import { source, stat } from "./page.js";

const place = (project) => document.querySelector(`[data-project="${project}"] [data-number]`);

async function draw() {
  const [harness, specRl] = await Promise.all([getJson("harness/project.json"), getJson("spec-rl/project.json")]);

  const { failures_caught: caught, failures_made_on_purpose: made } = harness.counts;
  const measured = harness.sources.catch_table;
  place("harness").replaceChildren(
    stat({ value: `${count(caught)} of ${count(made)}`, meaning: "failures I made on purpose, caught", source: source({ file: "harness/project.json", date: measured.date, note: `"counts". Measured in the project's ${measured.file}, with scripted models.` }) }),
  );

  const result = specRl.headline;
  place("spec-rl").replaceChildren(
    stat({ value: `${count(result.c_passed)} of ${count(result.c_runs)}`, meaning: `runs passed with tips, up from ${count(result.a_passed)}, on ${count(result.pages)} real docs pages`, source: source({ file: "spec-rl/project.json", task: result.task, date: specRl.date, note: '"headline".' }) }),
  );
}

draw().then(markReady, showProblem);
