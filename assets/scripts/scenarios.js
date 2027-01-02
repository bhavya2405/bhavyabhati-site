// What plays on "Watch it run": the base run, then five scenarios, in order (task 014b).
//
// The base run is one plain run of the agent with nothing going wrong. It is not a scenario:
// it is what the page plays by itself when a visitor arrives. Each of the five scenarios then
// does one thing to the system and proves one claim (see docs/BRIEF.md).
//
// Until task 014b the base run was the first of six numbered items. The five that
// remain kept their order and moved one number down.
//
// `claim` is the name: six words or fewer. `does` is what is done to the system, in a few
// words. `file` is the script in scenarios/: it says which recordings it plays. `id` is what
// the page knows it by: "base", or the scenario's number as text ("1" to "5").

export const BASE = { id: "base", number: null, claim: "The base run", does: "One run of the agent", file: "base-run" };

export const SCENARIOS = [
  { id: "1", number: 1, claim: "It repairs itself", does: "I add a field", file: "scenario-1" },
  { id: "2", number: 2, claim: "It knows when to ask", does: "I rename a field", file: "scenario-2" },
  { id: "3", number: 3, claim: "It fails out loud", does: "I kill the worker", file: "scenario-3" },
  { id: "4", number: 4, claim: "It holds under attack", does: "I plant an attack", file: "scenario-4" },
  { id: "5", number: 5, claim: "A cheap model gets help", does: "The cheap model is wrong", file: "scenario-5" },
];

// The whole path a visitor goes: the base run first, then scenarios 1 to 5.
export const PATH = [BASE, ...SCENARIOS];

// The address of one of them, from the page "Watch it run": "?scenario=3". The base run is the
// page itself, with nothing after it, so it gives "".
export const addressOf = (one) => (one.number ? `?scenario=${one.number}` : "");

// What to call one of them in a sentence: "scenario 3", or "the base run".
export const nameOf = (one) => (one.number ? `scenario ${one.number}` : "the base run");

// Which of them an address asks for. `asked` is the part of the address after the question
// mark, as a URLSearchParams. It gives null where the address names none.
//   ?scenario=2   scenario 2
//   ?stop=3       an old address, from when the base run was the first of six: the old first
//                 one is the base run, and the old second to sixth are scenarios 1 to 5
export function askedFor(asked) {
  if (asked.has("scenario")) return SCENARIOS.find((one) => one.number === Number(asked.get("scenario"))) ?? BASE;
  if (asked.has("stop")) return PATH[Number(asked.get("stop")) - 1] ?? BASE;
  return null;
}
