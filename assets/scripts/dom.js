// Small helpers every page uses: build page elements, load a data file, write numbers the same way everywhere.
//
// Front-end ideas used here, in plain words:
// - This file is an "ES module". Another file takes what it needs from it with
//   `import { el } from "./dom.js"`. The browser loads the files itself. There is no build step.
// - `fetch` asks the server for a file. It answers later, so the functions that use it are
//   `async` and the callers write `await` to wait for the answer.
// - `import.meta.url` is the address of this very file. Data paths are worked out from it, so
//   they are right whatever folder the page is in, and whatever address the site has.

// The data/ folder, as an address. This file is in assets/scripts/, so data/ is two folders up.
const DATA = new URL("../../data/", import.meta.url);

// Build one element: el("p", { class: "quiet", text: "Hello" }, child1, child2).
// Text always goes in as text, never as HTML, so nothing in the data can turn into markup.
export function el(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue;
    if (name === "text") element.textContent = value;
    else if (name === "class") element.className = value;
    else element.setAttribute(name, value === true ? "" : value);
  }
  element.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

// The address of a file in data/, for a link or a picture: dataUrl("harness/project.json").
export function dataUrl(path) {
  return new URL(path, DATA).href;
}

// Load one JSON file from data/. An error names the file, so a broken page says what it could not read.
export async function getJson(path) {
  let response;
  try {
    response = await fetch(dataUrl(path));
  } catch {
    throw new Error(`Could not load data/${path}. Check the connection and load the page again.`);
  }
  if (!response.ok) throw new Error(`Could not load data/${path} (the server said ${response.status}).`);
  try {
    return await response.json();
  } catch {
    throw new Error(`data/${path} is not a JSON file the page can read.`);
  }
}

// How numbers are written. The data keeps exact numbers, the page rounds them for reading.
export const count = (value) => Number(value).toLocaleString("en-US");

// One style for a time and one for money, on the whole site (task 011):
//   a time    "<1 ms", "49 ms", "1.11 s", "12.3 s", "2 min 05 s", "20 h 30 min"
//   money     "$0.0021" below ten cents, so a small cost never reads as nothing. "$1.27" from there up
export function seconds(value) {
  const time = Number(value);
  if (time < 0.0005) return "<1 ms";
  if (time < 0.1) return `${Math.round(time * 1000)} ms`;
  if (time < 120) return `${time.toFixed(time < 10 ? 2 : 1)} s`;
  if (time < 3600) return `${Math.floor(Math.round(time) / 60)} min ${String(Math.round(time) % 60).padStart(2, "0")} s`;
  const minutes = Math.round(time / 60);
  return `${count(Math.floor(minutes / 60))} h ${String(minutes % 60).padStart(2, "0")} min`;
}
export const dollars = (value) => `$${Number(value).toFixed(Math.abs(Number(value)) >= 0.1 ? 2 : 4)}`;
// A count with its word: countOf(1, "run") is "1 run", countOf(3, "run") is "3 runs".
export const countOf = (value, one, many = `${one}s`) => `${count(value)} ${Number(value) === 1 ? one : many}`;

// Do some work whenever an element changes its size: whenResized(element, work).
// A ResizeObserver tells the page that an element has a new size. The work that follows often
// changes a size itself (a chart gets a row, a line is drawn longer), and a browser reports an
// error when that happens in the very same frame ("ResizeObserver loop completed with
// undelivered notifications"). So the work waits for the browser's next frame
// (requestAnimationFrame), and however many elements changed, it is done once.
export function whenResized(element, work) {
  let waiting = false;
  new ResizeObserver(() => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      work();
    });
  }).observe(element);
}

// Show a plain message when a page cannot be drawn, in place of an empty screen.
export function showProblem(error) {
  console.error(error);
  const box = el("p", { class: "problem", role: "alert", text: `This page could not be drawn. ${error.message}` });
  (document.querySelector("main") ?? document.body).prepend(box);
}

// Tell the tests (and anyone looking) that the page has finished drawing from the data.
export function markReady() {
  document.documentElement.dataset.ready = "true";
}
