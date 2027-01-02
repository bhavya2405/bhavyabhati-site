// The replay's controls, the same on every page that plays a recording (task 011).
//
// Two things, drawn from one state so they cannot disagree:
//   beside the line    Play or Pause, and the four speeds
//   the mini player    a thin bar that stays under the header once the chain has left the
//                      window: Play or Pause, the step that runs now, how far the recording
//                      is, its time, and the four speeds. A press on the step leads back up.
//                      It also carries the next-step button, with "Your turn" when the
//                      recording waits (next-step.js). So it comes in too when it is the
//                      visitor's turn and that button is not on screen (task 014b)
//
// makePlayer({ usual, onToggle, watch, top, isActive, lead, alsoWhen }) gives back
//   { play, fast, mini, paint(state), place(), speed, ask(wanted), reset() }
//   usual      the speed a recording starts at
//   onToggle   () => ... the Play or Pause button was pressed (either copy of it)
//   watch      the element whose leaving the window brings the mini player in: the chain's row
//   top        the element the mini player's step leads back up to
//   isActive   () => true while there is something to play
//   lead       an element that stands first in the mini player: the next-step button's copy
//   alsoWhen   () => true when the mini player is wanted although the chain is in the window
//   place()    work out again whether the mini player shows (the page calls it when the
//              recording stops or goes on)
//   play, fast the button and the row of speeds for beside the line
//   mini       the mini player. The page adds it to the document once
//   paint({ playing, step, share, time })   what both copies show now. `share` is how far
//              the recording is, from 0 to 1
//   speed      the speed in use. The visitor's own choice stays when another recording starts
//   ask(wanted)  a recording asks for a speed of its own. It is ignored once the visitor has chosen
//   reset()    back to the usual speed, unless the visitor has chosen one
//
// Front-end idea used here: a "scroll" listener is called while the page scrolls. The mini
// player asks where the chain's row is, at most once before each new picture of the screen.

import { el } from "./dom.js";
import { icon } from "./icons.js";

// The speeds a visitor can choose.
export const SPEEDS = [0.5, 1, 2, 4];

const WORDS = { play: "Play", pause: "Pause", speed: (speed) => `${speed}x`, speedTitle: "How fast the recording plays", mini: "The replay, in short", toChain: "Back up to the chain" };
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

export function makePlayer({ usual = 2, onToggle, watch, top, isActive, lead = null, alsoWhen = () => false }) {
  let speed = usual;
  let chosen = false; // true once the visitor has picked a speed
  const shown = { playing: false, step: "", share: 0, time: "" };
  const miniStep = el("button", { type: "button", class: "mini-step", title: WORDS.toChain });
  const miniFill = el("span", { class: "mini-fill" });
  const miniTime = el("span", { class: "mini-time" });

  const paint = (next = {}) => {
    Object.assign(shown, next);
    for (const { play, speeds } of copies) {
      play.replaceChildren(icon(shown.playing ? "pause" : "play"), el("span", { text: shown.playing ? WORDS.pause : WORDS.play }));
      speeds.forEach((button, index) => button.setAttribute("aria-pressed", String(SPEEDS[index] === speed)));
    }
    miniStep.textContent = shown.step;
    miniFill.style.setProperty("--share", shown.share.toFixed(4));
    miniTime.textContent = shown.time;
  };

  // Play or Pause, and the speeds. They are drawn twice, and both copies are painted together.
  const buttons = () => {
    const play = el("button", { type: "button", class: "quiet-button player-play" });
    const speeds = SPEEDS.map((one) => {
      const button = el("button", { type: "button", class: "player-speed", "aria-pressed": "false", text: WORDS.speed(one) });
      button.addEventListener("click", () => {
        speed = one;
        chosen = true;
        paint();
      });
      return button;
    });
    play.addEventListener("click", () => onToggle());
    return { play, speeds, fast: el("div", { class: "player-speeds", role: "group", "aria-label": WORDS.speedTitle }, speeds) };
  };
  const copies = [buttons(), buttons()];
  const mini = el("div", { class: "mini", role: "group", "aria-label": WORDS.mini, hidden: true }, lead, copies[1].play, miniStep, el("span", { class: "mini-track", "aria-hidden": "true" }, miniFill), miniTime, copies[1].fast);
  miniStep.addEventListener("click", () => top.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "auto" : "smooth" }));

  // The mini player shows while the chain's row is above the window, and when the page says
  // it is wanted for another reason (`alsoWhen`).
  let asked = false;
  const place = () => {
    asked = false;
    mini.hidden = !isActive() || (watch.getBoundingClientRect().bottom > 64 && !alsoWhen());
  };
  addEventListener("scroll", () => !asked && (asked = true) && requestAnimationFrame(place), { passive: true });
  paint();

  return {
    play: copies[0].play,
    fast: copies[0].fast,
    mini,
    paint,
    place,
    get speed() {
      return speed;
    },
    ask(wanted) {
      if (!chosen) speed = SPEEDS.includes(wanted) ? wanted : usual;
      paint();
    },
    reset() {
      if (!chosen) speed = usual;
      paint();
    },
  };
}
