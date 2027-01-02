// The back button of a phone closes what is open, and does not leave the page (task 014d).
//
// On a phone a sheet is the whole screen. A visitor there presses the phone's back button, or
// swipes back, to get out of it. Without this file that press would leave the page.
//
//   const left = closeOnBack(close)   call it when a sheet has opened. `close` is a function
//                                     that closes the sheet at once
//   left()                            call it when the sheet has closed, however it was closed
//
// sheet.js, inside.js and level2.js call it. On a laptop it does nothing at all.
//
// The idea, in plain words:
// - The browser keeps a list of where the visitor has been: the history. The back button
//   goes one entry down that list.
// - `history.pushState(state, "")` adds an entry for the page as it is now. Nothing loads.
//   This file adds one when a sheet opens. So the list holds one entry for every open sheet,
//   on top of the page's own entry.
// - When the visitor goes back, the browser moves to the entry below and tells the page with
//   a "popstate" event. This file then closes the sheet on top. A sheet that lies over
//   another one has an entry of its own, so they close one at a time.
// - A sheet can also be closed another way: its Close button, or a press on a link in it.
//   Its entry is of no use then, and it is taken away with `history.go(-1)`, which is the
//   back button pressed by code. That ends in a "popstate" too. Those are counted (`own`),
//   so they are not taken for the visitor's.
// - A page keeps its address up to date with `history.replaceState` (?scenario=2, ?box=write,
//   #fresh). That call changes the entry on top, and while a sheet is open the entry on top
//   is the sheet's. So before a sheet's entry is taken away its address is read, and then
//   written onto the entry below. The address the page set is not lost.
// - Taking an entry away waits for the page to finish what it is doing (`setTimeout` with no
//   time: "as soon as this press is dealt with"). A page often closes one sheet and opens the
//   next in the same press. The new sheet then uses the old one's entry, and the history is
//   not touched at all.
//
// What this cannot do:
// - The visitor's own press on back shows the address the page had when the sheet opened. An
//   address the page set while the sheet was open is lost then, unless the page sets it again
//   when the sheet closes (the pages that name an opened box in the address do).
// - A browser may skip an entry that was added before the visitor touched the page. So a
//   sheet that opens by itself when the page loads (?box=detect in the address) may not be
//   closed by the back button. Every sheet opened by a press is.
// - After a reload the entries are still in the browser's list and the sheets are closed. The
//   visitor then presses back once for each of them before the page is left.

// Where a sheet is the whole screen (panel.css): a phone held upright, and a phone held
// sideways, which is wide and very low. The first half is the site's phone width.
const phone = window.matchMedia("(max-width: 46rem), (max-height: 30rem) and (pointer: coarse)");

const open = []; // one function per open sheet, which closes it. The sheet on top is last
let spare = 0; // entries whose sheet has closed: to give to the next sheet, or to take away
let own = 0; // "popstate" events still to come from this file's own history.go
let address = null; // the address to write onto the entry this file is going back to

export function closeOnBack(close) {
  if (!phone.matches) return () => {};
  if (spare) spare -= 1; // a sheet closed in this same press: its entry is used again
  else history.pushState(history.state, "");
  open.push(close);
  return () => {
    const at = open.indexOf(close);
    if (at < 0) return; // the back button closed it: its entry is gone already
    open.splice(at, 1);
    spare += 1;
    setTimeout(tidy);
  };
}

// Take away the entries that no sheet needs any more, and keep the address the page has now.
function tidy() {
  if (!spare) return;
  address = location.href;
  own += 1;
  history.go(-spare);
  spare = 0;
}

window.addEventListener("popstate", () => {
  if (own) {
    own -= 1;
    if (address && address !== location.href) history.replaceState(history.state, "", address);
    if (!own) address = null;
    return;
  }
  // The visitor went back: the sheet on top closes.
  open.pop()?.();
});
