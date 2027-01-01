// The six situations of the harness page, in order. Each proves one claim (see docs/BRIEF.md).
// They were the six stops of a tour until task 010. Now they are six buttons on one page, and
// pressing one plays its recording on the same chain.
//
// `claim` is the situation's name: six words or fewer. `does` is what is done to the system
// in it, in a few words. `file` is its script in stops/: it says which recordings it plays.

export const STOPS = [
  { number: 1, claim: "It does the job", does: "One run of the agent", file: "stop-1" },
  { number: 2, claim: "It repairs itself", does: "I add a field", file: "stop-2" },
  { number: 3, claim: "It knows when to ask", does: "I rename a field", file: "stop-3" },
  { number: 4, claim: "It fails out loud", does: "I kill the worker", file: "stop-4" },
  { number: 5, claim: "It holds under attack", does: "I plant an attack", file: "stop-5" },
  { number: 6, claim: "A cheap model gets help", does: "The cheap model is wrong", file: "stop-6" },
];

// The address of a situation, from the harness page. An old tour address (?stop=3) still
// works: the tour's old page sends it on to this one.
export const stopAddress = (number) => `?stop=${number}`;
