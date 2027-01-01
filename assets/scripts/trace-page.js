// The trace page: one trace on its own, so a trace has an address that can be sent to someone.
//
//   projects/trace/?t=spec-rl/fresh_traces/1978
//   projects/trace/?t=harness/scenes/breaking-change/approved/traces/run-320
//
// The part after "?t=" names a file under data/. It comes from the address bar, so anyone can
// type anything there. It is checked before it is used: only letters, digits, "-", "_" and "/",
// and it must start with "harness/" or "spec-rl/". The script adds ".json" itself. Anything
// else gets a plain message and no file is asked for.
//
// Three small things are added to the viewer, each read from a second file in data/:
//   a fresh spec-rl run   the same page as run the other ways, as links (fresh_runs.json)
//   a page I changed      what I changed on it, in the run's facts (notes_pages.json)
//   a harness run         the title of its scene, in the line under the headline (scene.json)
// If that second file cannot be read, the trace still shows, without the extra.
//
// Front-end ideas used here, in plain words:
// - `location.search` is the part of the address from the "?" on. `URLSearchParams` reads the
//   named values out of it.
// - `aria-current="page"` on a link tells a screen reader, and the stylesheet, "you are here".

import { el, getJson, markReady } from "./dom.js";
import { icon } from "./icons.js";
import { bareName, cleanTracePath, drawModel, pageEdit, readTrace } from "./trace-viewer.js";

const place = document.getElementById("trace");
const say = (words) => place.replaceChildren(el("p", { class: "problem", role: "alert", text: words }));

// Where a trace belongs: the name in the trail, the words of the trail's link, and where that
// link goes. The link names the place it leads to, so nobody has to guess.
function home(path) {
  if (path.startsWith("harness/")) return { name: "agent-ops-harness", crumb: "agent-ops-harness", href: "../agent-ops-harness/" };
  return { name: "spec-rl", crumb: "spec-rl: the data", href: path.startsWith("spec-rl/fresh_traces/") ? "../spec-rl/data/#fresh" : "../spec-rl/data/" };
}

// A fresh run: the same page was run once each way (a model, with or without tips).
// The others are one press away, so two models can be read side by side on one page.
async function samePage(trace, path) {
  const fresh = await getJson("spec-rl/fresh_runs.json");
  // In the order of the file's own summary: the local model without notes, with tips, then the two hosted models.
  const place = (run) => fresh.summary.findIndex((row) => row.batch === run.batch);
  const runs = fresh.runs.filter((run) => run.page === trace.run.page?.id).sort((a, b) => place(a) - place(b));
  if (runs.length < 2) return null;
  const link = (run) => {
    const here = `spec-rl/${run.trace.replace(/\.json$/, "")}` === path;
    return el(
      "a",
      { href: `?t=spec-rl/${run.trace.replace(/\.json$/, "")}`, "aria-current": here ? "page" : null },
      el("strong", { text: bareName(run.model) }),
      el("span", { text: run.notes ? "with tips" : "without notes" }),
      el("span", { class: `state state-${run.passed ? "ok" : "failed"}` }, icon(run.passed ? "circle-check" : "circle-x"), run.passed ? "passed" : "did not pass"),
    );
  };
  return el("nav", { class: "same-page", "aria-label": "The same page, run each way" }, el("p", {}, "One of ", el("a", { href: "../spec-rl/data/#fresh", text: `${new Set(fresh.runs.map((run) => run.page)).size} pages` }), ", run by"), el("ul", {}, runs.map((run) => el("li", {}, link(run)))));
}

// A harness run: the plain title of its scene, and the choice its recording plays.
async function sceneWords(scene, recording) {
  const file = await getJson(`harness/scenes/${scene}/scene.json`);
  const choice = file.recordings?.find((one) => one.recording === recording)?.choice;
  return `"${file.title}"${choice ? `, the recording "${choice}"` : ""}`;
}

// Something extra that may fail on its own: the page goes on without it.
const quietly = (work) => work.catch((error) => (console.warn(error.message), null));

async function main() {
  const asked = new URLSearchParams(location.search).get("t");
  const path = cleanTracePath(asked);
  if (!asked) return say("This page shows one trace. The address does not name one. Open a trace from a project's page.");
  if (!path) return say("This address does not name one of this site's trace files.");

  // The trail: Bhavya Raj Bhati, Projects, Traces, the place this trace belongs to, Trace.
  const { name, crumb: words, href } = home(path);
  const crumb = document.getElementById("trail-project");
  crumb.firstElementChild.textContent = words;
  crumb.firstElementChild.setAttribute("href", href);
  crumb.hidden = false;
  document.getElementById("trace-eyebrow").textContent = `${name}: a recorded run`;

  const file = `${path}.json`;
  let trace;
  try {
    trace = await getJson(file);
  } catch (error) {
    return say(`This trace could not be read. ${error.message}`);
  }
  const model = readTrace(trace, { file, edit: await pageEdit(trace) });
  document.getElementById("trace-title").textContent = model.run.title;
  document.title = `${model.run.title}, a trace from ${name}`;
  // A harness trace belongs to a recording of a scene. Its path says which, and the scene's file has its title.
  const [, , scene, recording] = path.split("/");
  if (name === "agent-ops-harness" && recording) {
    const from = (await quietly(sceneWords(scene, recording))) ?? `the recording "${recording}" of the scene "${scene}"`;
    document.getElementById("trace-lead").textContent = `One run of the agent from a recording of agent-ops-harness: ${from}. Under the counts is every step, with the exact words the model was sent and wrote.`;
  }
  const others = trace.run?.fresh ? await quietly(samePage(trace, path)) : null;
  place.replaceChildren(...[others, drawModel(model)].filter(Boolean));
}

main()
  .catch((error) => {
    console.error(error);
    say(`This trace could not be drawn. ${error.message}`);
  })
  .finally(markReady);
