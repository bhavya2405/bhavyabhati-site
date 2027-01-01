// The overview of agent-ops-harness: the project's first page (task 012).
//
// The page itself is plain HTML: the project's name, its one sentence, and the ways on. This
// script adds what is read from data/: the six numbers, one per situation, and their limits
// (numbers.js draws them). Each number's "Play it" opens the page with the situations, on
// that situation.
//
// The numbers stood at the foot of the page with the situations until task 012. They do not
// change when a visitor picks another situation, so they are here now.

import { markReady, showProblem } from "./dom.js";
import { drawNumbers } from "./numbers.js";

drawNumbers(document.getElementById("numbers"))
  .then(() => {
    // An address that names the numbers (#numbers) lands on them once they are drawn.
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  })
  .then(markReady, showProblem);
