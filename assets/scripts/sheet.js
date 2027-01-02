// A pop-up sheet any page can open: the same sheet as the tour's pop-up, without the map.
//
// The tour's own pop-up (inside.js) is tied to the parts of the map. This one takes whatever a
// page gives it: an icon, a small name, a headline, one line, a body, and a line about the source.
// It uses the classes of assets/styles/panel.css. A page need not load that stylesheet in its
// <head>: this file adds it where it is missing (see LOOK below).
//
//   openSheet({ ... })     a sheet with a head, a body and a foot. One at a time: opening a second
//                          one closes the first.
//   openPicture({ ... })   one picture, large, with its caption. It opens over whatever is open,
//                          also over the tour's pop-up, and closes back to it.
//
// Front-end ideas used here, in plain words:
// - <dialog> is the browser's own pop-up. `showModal()` opens it over the page, keeps the keyboard
//   inside it and closes it on the Escape key. A second dialog opened the same way lies on top of
//   the first, and Escape closes only the top one.
// - `element.animate(frames, options)` moves an element from one look to another over some
//   milliseconds. The sheet grows out of the pressed thing like this: measure where that thing is
//   and where the sheet is, start the sheet squeezed onto it, and let it go to its own place.
//   Closing plays the same backwards. With "reduce motion" on, nothing moves.
// - On a phone a sheet is the whole screen, and the phone's back button closes it (back.js).

import { closeOnBack } from "./back.js";
import { el } from "./dom.js";
import { icon } from "./icons.js";

// The sheet's look is in panel.css. A page that does not load it gets it from here, as soon as
// this script is read, so it is there long before the first press: a <link> element put into
// <head>. `import.meta.url` is the address of this very file, so the stylesheet is found
// whatever folder the page is in. (Without it a sheet is a bare box, and not the whole screen
// on a phone: the overview's "More" was like that.)
const LOOK = new URL("../styles/panel.css", import.meta.url).href;
if (![...document.querySelectorAll('link[rel="stylesheet"]')].some((link) => link.href === LOOK)) document.head.append(el("link", { rel: "stylesheet", href: LOOK }));

// The motion, as docs/DESIGN.md sets it.
const OPEN_MS = 280;
const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";
const still = window.matchMedia("(prefers-reduced-motion: reduce)");

const shown = { sheet: null, picture: null }; // what is open now, one of each kind at most
let made = 0; // counts the sheets, so each headline has its own id

// Opens a modal sheet over the page. Returns { dialog, setBody(elementOrElements), setFoot(elementOrElements), close() }.
// icon: name in icons.js. name: small label over the headline. zone: "world" | "system" | "people" (hue and corners).
// question: the headline. line: one sentence under it. body: element(s) or null (shows "Loading." until setBody).
// source: short text for the footer ("data/harness/…"). opener: the element pressed (keyboard returns to it; the sheet grows out of it unless reduced motion).
// wide: true for a wide sheet (a trace viewer), false for a normal one.
export function openSheet({ icon, name, zone = "system", question, line, body = null, source = null, opener = null, wide = false }) {
  return show("sheet", { icon, name, zone, question, line, body, source, opener, wide });
}

// Opens one picture large, in place. `src` is the picture's address, `caption` the words under
// it (also read out in place of the picture), `opener` the thing that was pressed.
// A sheet that stays open under another one (task 010): a scenario's own chooser or table.
// A press inside it may open a sheet or a pop-up of its own, and closing that one leads back here.
export function openUnder({ icon, name, zone = "system", question, line, body = null, source = null, opener = null, wide = true }) {
  return show("under", { icon, name, zone, question, line, body, source, opener, wide });
}

export function openPicture({ src, caption, opener = null }) {
  // The frame scrolls sideways on a phone, where the picture is wider than the screen. tabindex 0 lets the arrow keys scroll it.
  const frame = el("div", { class: "sheet-picture-frame", tabindex: "0" }, el("img", { src, alt: caption }));
  const body = el("figure", { class: "sheet-picture" }, frame, el("figcaption", { text: caption }));
  return show("picture", { icon: "scan-search", name: "A recorded picture", zone: "system", body, opener, wide: true });
}

// Build one sheet and open it. `kind` is "sheet" or "picture".
function show(kind, { icon: iconName, name, zone, question, line, body, source, opener, wide }) {
  shown[kind]?.close(true); // one of each kind at a time: the one before closes at once

  const titleId = `sheet-title-${++made}`;
  const closeButton = el("button", { type: "button", class: "inside-close", "aria-label": "Close" }, el("span", { class: "inside-close-word", "aria-hidden": "true", text: "Close" }), icon("x"));
  const head = el(
    "header",
    { class: "inside-head" },
    el("span", { class: "inside-badge", "aria-hidden": "true" }, icon(iconName)),
    el("p", { class: question ? "inside-part" : "inside-part alone" }, el("span", { class: "inside-name", id: question ? null : titleId, text: name })),
    el("div", { class: "inside-walk" }, closeButton),
    question ? el("h2", { id: titleId, text: question }) : null,
  );
  const bodyPlace = el("div", { class: "sheet-body" });
  const footSlot = el("div", { class: "sheet-foot-slot" });
  const foot = el("footer", { class: "inside-foot" }, footSlot, source ? el("p", { class: "inside-source", text: source }) : null);
  const main = el("div", { class: "inside-body" }, line ? el("p", { class: "inside-line", text: line }) : null, bodyPlace);
  const content = el("div", { class: "inside-content" }, head, main);
  // tabindex -1 lets the script put the keyboard on the sheet itself.
  const dialog = el("dialog", { class: "inside sheet", "data-world": zone, "data-kind": kind, "data-wide": wide ? "true" : null, "aria-labelledby": titleId, tabindex: "-1" }, content);

  const setBody = (elements) => bodyPlace.replaceChildren(...[elements].flat().filter(Boolean));
  const setFoot = (elements) => {
    footSlot.replaceChildren(...[elements].flat().filter(Boolean));
    // An empty foot is left out, so its ruled line does not show.
    if (footSlot.hasChildNodes() || source) main.append(foot);
    else foot.remove();
  };
  setBody(body ?? el("p", { class: "inside-wait", role: "status" }, icon("loader"), "Loading."));
  setFoot([]);

  // Close: the sheet goes back into the thing that opened it, then the dialog closes.
  // `atOnce` skips the motion.
  let flight = null;
  const close = (atOnce = false) => {
    if (!dialog.open) return;
    const going = atOnce === true ? null : fly(dialog, opener, false);
    if (!going) return dialog.close();
    if (dialog.dataset.closing) return;
    dialog.dataset.closing = "true"; // panel.css fades the dark area out while this is set
    flight = going;
    going.finished.then(() => dialog.close(), () => {});
  };
  closeButton.addEventListener("click", () => close());

  // The Escape key asks the dialog to close ("cancel"). It closes the same way as the button.
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });

  // A press on the dark area around the sheet closes it. That press lands on the dialog itself,
  // and so does a press on the sheet's own scroll bar, so the place of the press is checked too.
  const isOutside = (event) => {
    const box = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
  };
  let pressedOutside = false;
  dialog.addEventListener("pointerdown", (event) => (pressedOutside = isOutside(event)));
  dialog.addEventListener("click", (event) => pressedOutside && isOutside(event) && close());
  // The wheel over the dark area does not scroll the page behind.
  dialog.addEventListener("wheel", (event) => isOutside(event) && event.preventDefault(), { passive: false });

  // When it has closed: take it out of the page and give the keyboard back to the thing that
  // opened it. If that thing is gone, the keyboard goes to the pop-up still open underneath.
  const api = { dialog, setBody, setFoot, close };
  let left = null; // on a phone: tells back.js that this sheet has closed
  dialog.addEventListener("close", () => {
    left?.();
    flight?.cancel();
    dialog.remove();
    if (shown[kind] === api) shown[kind] = null;
    if (opener?.isConnected) opener.focus();
    else [...document.querySelectorAll("dialog[open]")].at(-1)?.focus();
  });

  document.body.append(dialog);
  shown[kind] = api;
  dialog.showModal();
  left = closeOnBack(() => close(true)); // on a phone the back button closes it, at once
  dialog.focus(); // the keyboard starts on the sheet itself: Tab goes to its first control, the arrows scroll it
  fly(dialog, opener, true);
  return api;
}

// The motion between the pressed thing and the sheet. `opening` true grows the sheet out of it,
// false sends it back. It gives back the motion, or null when nothing moves.
function fly(dialog, opener, opening) {
  if (!opener?.isConnected || still.matches) return null;
  const from = opener.getBoundingClientRect();
  const to = dialog.getBoundingClientRect();
  if (!from.width || !to.width) return null; // the opener is hidden
  // The sheet, squeezed onto the opener: moved to its corner and scaled to its size.
  // panel.css sets the sheet's transform-origin to its top left corner, so the sums stay simple.
  const onOpener = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
  // The content would look squashed while the sheet is small, so it is clear near the opener.
  const content = dialog.firstElementChild;
  if (opening) {
    content.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: OPEN_MS });
    return dialog.animate([{ transform: onOpener, opacity: 0.85 }, { transform: "none", opacity: 1 }], { duration: OPEN_MS, easing: EASE });
  }
  // `fill: "forwards"` keeps the last frame until the dialog has closed.
  content.animate([{ opacity: 1 }, { opacity: 0, offset: 0.3 }, { opacity: 0 }], { duration: OPEN_MS, fill: "forwards" });
  return dialog.animate([{ transform: "none", opacity: 1, easing: EASE }, { transform: onOpener, opacity: 1, offset: 0.75 }, { transform: onOpener, opacity: 0 }], { duration: OPEN_MS, fill: "forwards" });
}
