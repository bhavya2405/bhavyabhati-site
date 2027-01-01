// The view "traces", for the part "langsmith": what did the model see and answer?
//
// The viewer itself is assets/scripts/trace-viewer.js. It is the same one the trace page and
// the trace sheet use. This file only fits it into the tour's pop-up:
//   - one tab for each run of the recording. A tab names the run and its model, says
//     "scripted" where a script answered in place of a model, and "local copy" where LangSmith
//     has no trace of the run. Six tabs still fit: they wrap.
//   - only the steps that had ended by `now` show, so opening this part never gives the ending
//     away. A trace read from the local copy has no time for each step, so it shows whole once
//     its run has ended.
//   - it opens on the run whose model wrote the most, because that run wrote the spec.

import { el } from "../dom.js";
import { drawModel, readTrace } from "../trace-viewer.js";
import { nth, record, tabs } from "./shared.js";

export function view({ things, recording, now, ended }) {
  const runs = recording.traces
    .map(({ file, data }) => {
      if (!data.steps) {
        // The local copy. Its run file says when the run ended.
        const run = recording.runs?.find((one) => String(one.data.run) === String(data.run));
        const over = run?.data.ended_at ? recording.seconds(run.data.ended_at) <= now : Boolean(ended);
        return over ? { file, trace: data, whole: true, model: readTrace(data, { file }) } : null;
      }
      // The numbers of the steps that have ended.
      const done = new Set(things.filter((thing) => thing.file === file).map((thing) => thing.step.step));
      return done.size ? { file, trace: data, whole: done.size === data.steps.length, model: readTrace(data, { file, shown: done }) } : null;
    })
    .filter(Boolean);
  if (!runs.length) return null;

  const written = (run) => run.model.best?.tokensOut ?? 0;
  const firstShown = runs.indexOf(runs.reduce((most, run) => (written(run) > written(most) ? run : most)));

  const place = el("div", { class: "trace-place" });
  const tabLabel = (run, index) => {
    const who = run.model.run.model;
    return [
      el("span", { class: "tab-run" }, `${nth(index)} run`, el("code", { class: "code-name", text: `run ${run.trace.run}` })),
      el("span", { class: "tab-model" }, who.scripted ? [el("span", { class: "scripted-tag", text: "scripted" }), "model"] : who.plain, run.model.source === "local" ? el("span", { class: "scripted-tag", text: "local copy" }) : null),
    ];
  };
  // One run has no tab. The viewer's own head names its model.
  const runTabs = tabs(runs.map(tabLabel), (index) => place.replaceChildren(drawModel(runs[index].model, { foot: false })), firstShown);

  // A run LangSmith has no trace of shows from the messages the agent itself held. The file says so in `about`, and the viewer's head shows that line.
  const local = runs.filter((run) => run.model.source === "local").map((run) => `Run ${run.trace.run} is a local copy: LangSmith has no trace of it, so it has no tree of steps and no step times.`);
  return {
    picture: el("div", { class: "traces" }, runTabs, place),
    // A trace is shown whole once every step of it has ended. Before that, only its finished steps,
    // without the file's own totals, which would say how many steps are still to come.
    raw: runs.map(({ file, trace, whole, model }) =>
      whole ? record(file, trace) : record(file, trace, { run: trace.run, model: trace.model, model_is_scripted: trace.model_is_scripted, source: trace.source, about: trace.about, steps: trace.steps.filter((step) => model.shown.some((one) => one.id === step.step)) }),
    ),
    // LangSmith is the one place that keeps the content of a run (data/harness/system.json says so). The site shows a copy.
    source: [runs.some((run) => run.model.source === "langsmith") ? "I send LangSmith, another company's tracing service, the prompt, the page text the model saw and every reply. This is this site's copy of what it kept, without its ids and links." : null, ...local].filter(Boolean).join(" "),
  };
}
