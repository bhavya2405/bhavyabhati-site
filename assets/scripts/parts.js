// The eleven records a pop-up can show (level 3), and the part of the system each one belongs to.
//
// The site's picture of the system is the 34 parts of data/harness/system.json in eight groups
// (system-blocks.js). This file is only about the pop-up that opens a part's record: the docs
// page, the agent's run, the browser, the cost, the traces, the timings, the routine's steps,
// the API test, the decision, the alert cards, the versions. inside.js draws that pop-up, and
// walks through these eleven in this order with Previous and Next.
//
// Each entry:
// - `id` is the part's id in system.json. The review is done by a person, so the data has no
//   part for the reviewer: its entry stands for "Heal step 5: review by a person".
// - `label` is the part's name, as the rest of the site has it (task 014: one part has one
//   name on the whole site). `icon` is its icon in icons.js, the same one as on its card.
// - `zone` is where it belongs: the outside world, the system or the people. It gives the
//   pop-up its corners.
// - `realParts` are the system.json parts whose names stand small beside the label, where one
//   record belongs to two parts that work as a pair.
// - `realName` takes the place of those names, where a few plain words say more.
export const PARTS = [
  { id: "fake-docs-site", zone: "world", label: "Fake docs site", icon: "file-text", realName: "on my test site" },
  { id: "fake-api", zone: "world", label: "Fake API", icon: "plug", realName: "on my test site" },
  { id: "browser", zone: "system", label: "Browser", icon: "app-window" },
  { id: "agent", zone: "system", label: "The agent", icon: "bot" },
  { id: "temporal-server", zone: "system", label: "Temporal", icon: "workflow", realParts: ["temporal-server", "temporal-worker"] },
  { id: "run-log", zone: "system", label: "Run log", icon: "scroll-text" },
  { id: "langsmith", zone: "system", label: "LangSmith", icon: "list-tree" },
  { id: "grafana", zone: "system", label: "Grafana", icon: "chart-gantt", realParts: ["grafana", "otel-collector"] },
  { id: "versions-rollback", zone: "system", label: "Versions and rollback", icon: "file-check", realName: "every version, with its notes" },
  { id: "alert-catcher", zone: "people", label: "Alert catcher", icon: "bell", realName: "a stand-in for the team's chat" },
  { id: "reviewer", zone: "people", label: "Review by a person", icon: "user-check", realName: "you, in some situations" },
];

// The name of one part of system.json, without its article: "The fake docs site" is "fake docs site",
// because the label beside it already has the article.
const nameIn = (system, id) => (system.parts.find((one) => one.id === id)?.name ?? "").replace(/^The /, "");

// The small words beside a part's label in the pop-up's head. Two real parts are joined with "and".
export function realNameOf(part, system) {
  if (part.realName) return part.realName;
  const name = (part.realParts ?? [part.id]).map((id) => nameIn(system, id)).join(" and ");
  // Left out when it only repeats the label ("Run log", "The run log").
  return name.toLowerCase() === part.label.replace(/^The /, "").toLowerCase() ? "" : name;
}
