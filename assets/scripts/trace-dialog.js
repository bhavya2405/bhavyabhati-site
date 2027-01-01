// Open one trace in a wide sheet over the page: openTrace("spec-rl/fresh_traces/1978", { opener }).
//
// A page that lists runs (a table of results, a page of notes) calls this when the visitor
// presses a run. The trace file is fetched only then, never when the page loads: there are
// about 1,800 of them, and one can be over a megabyte.
//
// The sheet opens at once with "Loading.", so the press is answered right away. The viewer
// (trace-viewer.js) is put in when the file has arrived. If the file cannot be read, the sheet
// says so in a plain line.
//
// Front-end ideas used here, in plain words:
// - `import.meta.url` is the address of this very file. The stylesheets and the trace page are
//   found from it, so this works whatever folder the calling page is in.
// - A stylesheet can be added to a page by a script: a <link> element put into <head>. The
//   viewer needs three, and a page that has them already gets none twice.

import { el, getJson } from "./dom.js";
import { icon } from "./icons.js";
import { openSheet } from "./sheet.js";
import { cleanTracePath, drawTrace, pageEdit } from "./trace-viewer.js";

// The stylesheets the sheet and the viewer need, from assets/styles/.
const SHEETS = ["panel.css", "views.css", "views/traces.css"];

function loadStyles() {
  const have = [...document.querySelectorAll('link[rel="stylesheet"]')].map((link) => link.href);
  for (const name of SHEETS) {
    const href = new URL(`../styles/${name}`, import.meta.url).href;
    if (!have.includes(href)) document.head.append(el("link", { rel: "stylesheet", href }));
  }
}

// The address of the page that shows this trace on its own.
export const tracePageUrl = (path) => `${new URL("../../projects/trace/", import.meta.url).href}?t=${path}`;

// `path` is the trace's file under data/, with or without ".json". `opener` is the thing that
// was pressed: the sheet grows out of it and the keyboard goes back to it. `title` is the small
// name over the headline. It gives back what openSheet gives back.
export function openTrace(path, { opener = null, title = "Trace" } = {}) {
  loadStyles();
  const clean = cleanTracePath(path);
  const sheet = openSheet({
    icon: "list-tree",
    name: title,
    zone: "system",
    question: "What did the model see and answer?",
    line: "The result is on top. Under it is every step of the run, with the exact words the model was sent and wrote.",
    opener,
    wide: true,
  });
  const problem = (words) => sheet.setBody(el("div", { class: "inside-problem", role: "alert" }, icon("triangle-alert"), el("p", {}, el("strong", { text: "This trace could not be shown. " }), words)));
  if (!clean) {
    problem("Its address is not one of this site's trace files.");
    return sheet;
  }
  const file = `${clean}.json`;
  getJson(file).then(
    async (trace) => {
      const edit = await pageEdit(trace); // what I changed on the docs page it read, where I changed one
      try {
        // The trace has an address of its own: the viewer's head links to it, and to the file as it is.
        sheet.setBody(drawTrace(trace, { file, edit, page: tracePageUrl(clean) }));
      } catch (error) {
        console.error(error);
        problem(error.message);
      }
      sheet.dialog.dataset.drawn = "true"; // a screenshot script waits for this
    },
    (error) => {
      problem(error.message);
      sheet.dialog.dataset.drawn = "true";
    },
  );
  return sheet;
}
