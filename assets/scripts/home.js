// The home page: one real number on each of the two project cards (task 010).
//
// The page itself is plain HTML: the name, one line, the two cards, experience and education.
// This script only adds the two numbers, so that neither is typed into the page by hand. Each
// is read from the project's own file in data/, and each can show where it comes from.
//
//   agent-ops-harness   failures made on purpose, and how many were caught (harness/project.json)
//   spec-rl             runs that passed with tips, of all runs (spec-rl/project.json)

import { count, getJson, markReady, showProblem } from "./dom.js";
import { stat } from "./page.js";

const place = (project) => document.querySelector(`[data-project="${project}"] [data-number]`);

async function draw() {
  const [harness, specRl] = await Promise.all([getJson("harness/project.json"), getJson("spec-rl/project.json")]);

  // The repos of the two projects are private for now. Each card says so under its source.
  const more = "Code repository: link coming soon.";

  const { failures_caught: caught, failures_made_on_purpose: made } = harness.counts;
  const measured = harness.sources.catch_table;
  place("harness").replaceChildren(
    stat({
      value: `${count(caught)} of ${count(made)}`,
      meaning: "failures I made on purpose, caught",
      // What the number counts, in one short line, with the numbers read from the same file.
      source: { file: "harness/project.json", date: measured.date, note: `"counts": ${count(made)} failures I made on purpose, ${count(caught)} caught by my code. Run with scripted models.`, more },
    }),
  );

  const result = specRl.headline;
  place("spec-rl").replaceChildren(
    stat({
      value: `${count(result.c_passed)} of ${count(result.c_runs)}`,
      meaning: `runs passed with tips, up from ${count(result.a_passed)}, on ${count(result.pages)} real docs pages`,
      source: { file: "spec-rl/project.json", task: result.task, date: specRl.date, note: `"headline": ${count(result.c_passed)} of ${count(result.c_runs)} runs passed with tips, ${count(result.a_passed)} without, on ${count(result.pages)} real docs pages.`, more },
    }),
  );
}

draw().then(markReady, showProblem);
