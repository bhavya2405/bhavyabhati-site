// The next step: one button in one place that is always the next thing to do (task 014b).
// The two pages that play recordings use it: "Watch it run" (harness.js) and spec-rl's
// "Watch one page" (spec-rl-chain.js).
//
// A newcomer does not know which button comes next, when it is their turn, or what a press
// will do. So the page has one spot that answers all three:
//   the button      always the next step. Its words change, its place does not
//   "Your turn"     beside it when the recording has stopped and waits for the visitor. The
//                   button glows once then, and rests. With reduced motion it does not glow:
//                   it gets a clear outline (next-step.css)
//   the line        one short sentence by the button: what is happening now, and what the
//                   press will do
//   quieter buttons the other choices at the same moment (Reject, another page)
//   Auto next       a switch. While it is on, the page presses the next step itself after a
//                   few seconds, again and again, until the last step. Any press by the
//                   visitor on the page turns it off. Pause pauses it
//   the quiet line  for a visitor whose device asks for less motion: nothing starts by itself
//                   there, and one small line under the spot says so and says what to press
// While a recording plays and there is nothing to press, the spot shows no dead button. It
// shows that the recording is playing, with Pause.
//
// makeNextStep({ speed, onPause, onAuto }) gives back
//   { root, mini, show(state), auto, togglePause(), isOutOfSight(), holdsFocus }
//   speed()    how fast the replay plays now. Auto next waits a shorter time at a higher speed
//   onPause()  Pause or Play was pressed in the spot, while a recording plays
//   onAuto()   Auto next was switched, paused or has pressed: the page may want to redraw
//   root       the spot, for the band at the top of the page
//   mini       "Your turn" and the same button once more, for the mini player (player.js)
//   auto       { on, counting, paused }: is Auto next on, is it counting down to a press now,
//              and is that countdown paused
//   togglePause()    pause the countdown, or let it go on
//   isOutOfSight()   true when the button is not in the window (the visitor scrolled away)
//   holdsFocus       true while the keyboard is on the spot, or was when its button went away.
//                    The keyboard comes back to the button when it shows again, so a visitor
//                    can go through the whole page with the Enter key alone
//
// show(state) says what the spot shows now:
//   label    the button's words. null when there is nothing to press
//   sub      a few small words under them (the name of the scenario the press leads to)
//   press    () => ... what a press does
//   others   the quieter buttons: [{ label, press, href, answer }]. `answer` marks one that
//            answers the recording's question (Reject), as the main button does
//   turn     true when the recording waits for the visitor
//   playing  true while a recording plays. `paused` is true while it is paused
//   what     the line's first half: what is happening now
//   does     the line's second half: what the press will do
//   last     true at the end of the path. Auto next stops here
//   still    true while nothing has started because the device asks for less motion: the
//            quiet line shows
//
// Front-end ideas used here, in plain words:
// - `role="switch"` with `aria-checked` tells a screen reader that a button is an on/off switch.
// - `element.animate(keyframes, options)` plays a short animation once, from the script.
// - A "capture" listener on the document sees every click before the pressed element does.
//   It is how a press anywhere on the page turns Auto next off.

import { el } from "./dom.js";
import { icon } from "./icons.js";

// How long Auto next waits before it presses, in milliseconds at speed 1. The wait is counted
// at the replay's speed (2x at first, so about three and a half seconds), and never slower than 1x.
const AUTO_WAIT_MS = 7000;
// The button ignores presses for this long after its words change, in milliseconds. A new
// step appears where the last one was, so the second half of a double click would land on it.
const ARM_MS = 400;
// The glow when it becomes the visitor's turn: one pulse, in milliseconds.
const GLOW_MS = 1500;

const WORDS = {
  turn: "Your turn",
  auto: "Auto next",
  autoTitle: "Play the whole page by itself: after a few seconds it presses the next step for you.",
  playing: "Playing",
  paused: "Paused",
  pause: "Pause",
  play: "Play",
  spot: "The next step",
  others: "Other choices",
  // For a visitor whose device asks for less motion, while the recording waits for its first press.
  still: "Your device asks for less motion, so nothing starts by itself. Press Play.",
  autoWill: (label) => `Auto next presses "${label}" in a few seconds.`,
  autoWaits: (label) => `Auto next is paused. It would press "${label}".`,
  autoDid: (label) => `Auto next pressed "${label}".`,
  autoEnd: "Auto next has reached the end and is off.",
};

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

export function makeNextStep({ speed = () => 1, onPause = () => {}, onAuto = () => {} } = {}) {
  let shown = { label: null, others: [] }; // what show() was last given
  let holdsFocus = false; // is the keyboard on the spot, or was it when the button went away?
  const auto = { on: false, paused: false, waited: 0, did: null, ended: false };

  // The button, twice: in the band, and in the mini player. Both are painted together.
  const copy = () => {
    const label = el("span", { class: "next-label" });
    const sub = el("span", { class: "next-sub", hidden: true });
    const button = el("button", { type: "button", class: "button next-step", hidden: true }, label, sub, el("span", { class: "next-count", "aria-hidden": "true" }));
    const turn = el("span", { class: "next-turn", hidden: true }, icon("corner-down-right"), el("span", { text: WORDS.turn }));
    button.addEventListener("click", (event) => {
      if (button.hasAttribute("data-arming")) return event.preventDefault();
      shown.press?.();
    });
    return { button, label, sub, turn };
  };
  const [band, small] = [copy(), copy()];

  // "Playing", with Pause: what the spot shows while there is nothing to press.
  const playingWord = el("span", { class: "next-playing-word" });
  const pause = el("button", { type: "button", class: "quiet-button next-pause" });
  const playing = el("div", { class: "next-playing", hidden: true }, el("span", { class: "next-dot", "aria-hidden": "true" }), playingWord, pause);
  pause.addEventListener("click", () => onPause());

  const others = el("div", { class: "next-others", role: "group", "aria-label": WORDS.others });
  const line = el("p", { class: "next-line", "aria-live": "polite" });

  // The switch. It is offered with reduced motion too: the visitor turns it on themselves.
  const autoSwitch = el("button", { type: "button", class: "next-auto", role: "switch", "aria-checked": "false", title: WORDS.autoTitle }, el("span", { class: "next-auto-knob", "aria-hidden": "true" }), el("span", { text: WORDS.auto }));
  // The quiet line for a visitor whose device asks for less motion.
  const still = el("p", { class: "next-still", hidden: true, text: WORDS.still });

  const row = el("div", { class: "next-row" }, band.turn, band.button, playing, autoSwitch);
  const root = el("div", { class: "next", role: "group", "aria-label": WORDS.spot }, row, others, line, still);
  const mini = el("span", { class: "next-mini" }, small.turn, small.button);

  // Is Auto next counting down to a press right now?
  const counting = () => auto.on && Boolean(shown.label) && Boolean(shown.press) && !shown.playing && !shown.last;

  const sayLine = () => {
    const what = shown.what ?? "";
    let does = shown.does ?? "";
    if (counting()) does = auto.paused ? WORDS.autoWaits(shown.label) : WORDS.autoWill(shown.label);
    // While the recording plays after a press of Auto next, the line says who pressed.
    const lead = auto.on && auto.did && shown.playing ? `${WORDS.autoDid(auto.did)} ` : "";
    const end = auto.ended && shown.last ? ` ${WORDS.autoEnd}` : "";
    const words = `${lead}${what} ${does}`.trim() + end;
    if (line.textContent !== words) line.textContent = words;
  };

  const paintAuto = () => {
    autoSwitch.setAttribute("aria-checked", String(auto.on));
    root.dataset.auto = auto.on ? (auto.paused ? "paused" : "on") : "off";
    const share = counting() ? Math.min(auto.waited / AUTO_WAIT_MS, 1) : 0;
    for (const one of [band, small]) one.button.style.setProperty("--count", share.toFixed(3));
    sayLine();
  };

  // The countdown. It runs on the browser's own clock (requestAnimationFrame), and stands
  // still while a pop-up is open over the page, so nothing is pressed behind it.
  let lastTick = null;
  const tick = (timestamp) => {
    if (!auto.on) return (lastTick = null);
    const since = Math.min(timestamp - (lastTick ?? timestamp), 100);
    lastTick = timestamp;
    if (counting() && !auto.paused && !document.querySelector("dialog[open]") && !band.button.hasAttribute("data-arming")) {
      auto.waited += since * Math.max(speed(), 1);
      if (auto.waited >= AUTO_WAIT_MS) {
        auto.waited = 0;
        auto.did = shown.label;
        const press = shown.press;
        paintAuto();
        press();
        onAuto();
      } else paintAuto();
    }
    requestAnimationFrame(tick);
  };

  const setAuto = (on) => {
    if (auto.on === on) return;
    Object.assign(auto, { on, paused: false, waited: 0, did: null, ended: false });
    paintAuto();
    onAuto();
    if (on) requestAnimationFrame(tick);
  };
  autoSwitch.addEventListener("click", () => setAuto(!auto.on));

  // Any press by the visitor on the page's own controls turns Auto next off, so they take
  // over without a fight. Not the switch itself, and not the replay's own controls: Pause
  // pauses it, and a speed only changes how fast it goes.
  document.addEventListener(
    "click",
    (event) => {
      if (!auto.on || !event.target.closest?.("main, .mini")) return;
      const control = event.target.closest("button, a, summary, [role='button']");
      if (!control || control.matches(".next-auto, .next-pause, .player-play, .player-speed")) return;
      setAuto(false);
    },
    true,
  );

  const arm = (button) => {
    button.setAttribute("data-arming", "");
    setTimeout(() => button.removeAttribute("data-arming"), ARM_MS);
  };

  const quiet = ({ label, press, href = null, answer = false }) => {
    const one = href ? el("a", { class: "quiet-button next-other", href, text: label }) : el("button", { type: "button", class: "quiet-button next-other", text: label });
    if (answer) one.dataset.answer = "";
    if (!href) one.addEventListener("click", () => press());
    return one;
  };

  return {
    root,
    mini,
    auto: {
      get on() {
        return auto.on;
      },
      get counting() {
        return counting();
      },
      get paused() {
        return auto.paused;
      },
    },
    get holdsFocus() {
      return holdsFocus;
    },
    togglePause() {
      auto.paused = !auto.paused;
      paintAuto();
      onAuto();
    },
    // Is the button out of the window? Then the mini player shows it (player.js). The header
    // covers the top of the window, so a button under it counts as out of sight.
    isOutOfSight() {
      // The row is asked, not the spot: in a short window the spot has no box of its own (harness.css).
      const box = (band.button.hidden ? row : band.button).getBoundingClientRect();
      return box.bottom < 64 || box.top > innerHeight;
    },

    show(state) {
      const before = shown;
      shown = { others: [], ...state };
      const fresh = shown.label !== before.label || Boolean(shown.turn) !== Boolean(before.turn);
      // The keyboard is on the button or on Pause: it stays in the spot through what follows.
      // It is let go once the visitor has moved it somewhere else on the page.
      const focused = document.activeElement;
      if (focused?.matches?.(".next-step, .next-pause") && root.contains(focused)) holdsFocus = true;
      else if (focused && focused !== document.body && !root.contains(focused)) holdsFocus = false;
      if (fresh) auto.waited = 0;
      // At the end of the path Auto next has nothing more to press: it switches itself off.
      if (shown.last && auto.on) {
        Object.assign(auto, { on: false, ended: true });
        onAuto();
      } else if (fresh && !shown.last) auto.ended = false;

      for (const one of [band, small]) {
        one.button.hidden = !shown.label;
        one.label.textContent = shown.label ?? "";
        one.sub.hidden = !shown.sub;
        one.sub.textContent = shown.sub ?? "";
        one.turn.hidden = !(shown.turn && shown.label);
        one.button.dataset.turn = String(Boolean(shown.turn));
        // A new step takes no press for a moment. The first one of a page does: nothing was there before it.
        if (fresh && shown.label && before.label) arm(one.button);
      }
      root.dataset.turn = String(Boolean(shown.turn && shown.label));
      playing.hidden = Boolean(shown.label) || !shown.playing;
      playingWord.textContent = shown.paused ? WORDS.paused : WORDS.playing;
      playing.dataset.paused = String(Boolean(shown.paused));
      pause.replaceChildren(icon(shown.paused ? "play" : "pause"), el("span", { text: shown.paused ? WORDS.play : WORDS.pause }));
      if (fresh || shown.others.length !== before.others.length || shown.others.some((one, index) => one.label !== before.others[index]?.label)) others.replaceChildren(...shown.others.map(quiet));
      others.hidden = !shown.others.length;
      still.hidden = !shown.still;

      // The keyboard stays in the spot: from the button to Pause while it plays, and back.
      const target = shown.label ? band.button : playing.hidden ? null : pause;
      if (holdsFocus && target && document.activeElement !== target) target.focus({ preventScroll: true });
      // It has just become the visitor's turn: the button glows once, then rests.
      if (fresh && shown.turn && shown.label && !reducedMotion.matches) {
        for (const one of [band, small]) one.button.animate([{ boxShadow: "0 0 0 0 var(--glow)" }, { boxShadow: "0 0 0 0.9rem transparent" }], { duration: GLOW_MS, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
      }
      paintAuto();
    },
  };
}
