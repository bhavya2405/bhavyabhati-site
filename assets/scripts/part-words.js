// The words for ten parts of the system, as the base run and the five scenarios tell them (task 007, task 009).
//
// Until task 010 these ten were the tiles of a small map, and each had one line that says what
// it is, and longer words worked out from the recording (which model, how many cards so far).
// The map is gone: the chain and the eight blocks of "The whole system" took its place. The
// words stay. A part's pop-up shows them (harness.js), under what the data says about the part.
//
//   label   the part's plain name
//   icon    its icon
//   stops   which of the six use it, by their place on the path: 1 is the base run, 2 to 6 are scenarios 1 to 5
//   is      one line that says what it is
//   says    (facts) => the longer words, worked out from the data. A word in [[double
//           brackets]] can be pressed for its one line (terms.js)
//
// A scenario's script may add to a part (`stage.simple({ parts })`): its own words, and its
// own way to open something (the spec one run wrote, the notes).

// The ten parts, by the names the scenarios' scripts use for them.
export const MAP_PARTS = {
  docs: {
    label: "Docs page",
    icon: "file-text",
    stops: [1, 2, 3, 4, 5, 6],
    is: "A vendor's page about its API, made up for my test site.",
    // What has changed on the page by this moment of the recording, from the page's own record.
    says: ({ change }) => `A [[vendor]]'s page about its [[api|API]], made up for my [[test-site|test site]]. ${change ? `Changed so far in this recording: ${change}.` : "Not changed yet in this recording."}`,
  },
  api: {
    label: "The API",
    icon: "plug",
    stops: [2, 3, 4, 5, 6],
    is: "The page's API, made up for my test site.",
    // How many test requests code has sent it so far in this recording.
    says: ({ tests }) => `The page's [[api|API]], made up for my [[test-site|test site]]. Code sends it [[api-test|test requests]]: ${tests} so far in this recording.`,
  },
  agent: {
    label: "The agent",
    icon: "bot",
    stops: [1, 2, 3, 4, 5, 6],
    is: "An AI model with a browser and three tools.",
    // Which model, and which tools, by name: from the recording and from system.json.
    says: ({ model, tools }) => (model && tools.length ? `${capital(modelWords(model))}${model.hosted ? ", which is sent the page's text" : ""}. It has ${tools.length} [[tool|tools]]: ${tools.join(", ").replace("fetch the page", "fetch the page (in a real [[browser]])")}.` : null),
  },
  spec: {
    label: "The spec",
    icon: "file-code",
    stops: [1, 2, 3, 4, 5, 6],
    is: "The API written down for code. Its state says where it is: written, accepted or published.",
    // The version that this recording has published by now, if it has published one.
    says: ({ version }) => `The [[spec|API spec]]: the [[api|API]] written down for code. A run of the agent writes it, code accepts it, and the repair routine [[published-spec|publishes]] it.${version ? ` This recording has published version ${version}. Each demo reset publishes one too, so the numbers jump.` : " This recording has published nothing yet."}`,
  },
  routine: {
    label: "Repair routine",
    icon: "workflow",
    stops: [2, 3, 4, 5, 6],
    is: "Plain code, no AI, that checks the page and runs the repair.",
    says: () => "[[repair-routine|Plain code]], no AI. It checks the page, runs the agent, tests the new spec, then lets the [[rules]] choose: publish, or ask a person.",
  },
  stronger: {
    label: "Stronger model",
    icon: "sparkles",
    stops: [6],
    is: "The same agent with a larger model, called in when a check fails.",
    says: ({ models }) => {
      const model = models["the stronger model"];
      return model ? `The same agent, run with ${modelWords(model, "larger ")}. The repair routine [[stronger-model|calls it in]] when the first result fails a check.` : null;
    },
  },
  records: {
    label: "Records",
    icon: "database",
    stops: [1, 2, 3, 4, 5, 6],
    is: "Every step is written down: the run log, the traces and the timings.",
    says: () => "Every step is written down in three places: the [[run-log|run log]] with the cost, the [[trace|traces]] with what the model saw and wrote, and the timings.",
  },
  notes: {
    label: "Notes",
    icon: "file-pen-line",
    stops: [6],
    is: "Text, not a program. The next run on this page is given it, as tips.",
    says: () => "Text, not a program. The next run on this page is given it, as [[tips]].",
  },
  alerts: {
    label: "Alerts",
    icon: "bell",
    stops: [2, 3, 4, 5, 6],
    is: "A stand-in for the team's chat channel, on my laptop.",
    says: ({ cards }) => `A stand-in for the team's chat channel, on my laptop. [[alert-card|Alert cards]] land here: ${cards} so far in this recording.`,
  },
  reviewer: {
    label: "Reviewer",
    icon: "user-round",
    stops: [3, 5, 6],
    is: "A person who approves or rejects. Here it is you.",
    says: () => "A [[reviewer|person]] who approves or rejects a change. Here it is you: each answer plays its own [[recording]].",
  },
};


// A model in a sentence: "the model claude-haiku-5-5, [[hosted-model|hosted by Anthropic]]", or, for a
// stand-in, "a [[scripted-model|scripted model]] in the place of the AI model (its script is
// named obedient)". `size` is an extra word in front of "model" ("larger "). The model is one
// of the tour's facts (tour.js): { name, scripted, hosted }, where `hosted` is who hosts it, or null.
function modelWords(model, size = "") {
  if (model.scripted) return `a [[scripted-model|scripted model]] in the place of the ${size}AI model (its script is named ${model.name})`;
  return `the ${size}[[model]] ${model.name}${model.hosted ? `, [[hosted-model|hosted by ${model.hosted}]]` : ""}`;
}
const capital = (words) => words[0].toUpperCase() + words.slice(1);
