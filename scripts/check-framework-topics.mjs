#!/usr/bin/env node
// Checks the Studio pack's framework files (for example `angular-*.md`).
//
// Every framework has an entry file, `skills/studio/<framework>-studio.md`,
// with a `## Topic table` that maps the shared topics to the file and section
// holding that framework's code. This script fails when:
//   - a required topic is missing from a framework's table;
//   - a row points to a file or a section heading that doesn't exist;
//   - a framework file isn't named in its entry file's table or text, or isn't
//     listed in skills-index.md (the router would never find it);
//   - a framework file's code blocks use another framework's APIs.
//
// Run: node scripts/check-framework-topics.mjs
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const STUDIO = join(process.cwd(), "skills", "studio");

/** The topics every framework covers, by number. Keep in step with the entry files' tables. */
const TOPICS = {
  1: "Install the SDKs and the stack's values",
  2: "Start the SDK and add the provider",
  3: "The template page route (catch-all)",
  4: "The canvas (section preview) route",
  5: "Register a component",
  6: "Slots",
  7: "Slot data",
  8: "Studio state",
  9: "Rich text",
  10: "Edit tags for Visual Editor",
  11: "Not-found pages and SEO",
  12: "Server rendering, hydration and errors",
};

/** Code that must never appear in a framework's own code blocks. */
const FORBIDDEN_IN_CODE = {
  angular: [
    /@contentstack\/studio-react/,
    /\[attr\.data-cslp\]/,
    /\buse(?:Studio|Composition|Data|Selected|Slot)\w*\(/,
    /<Slot[\s>]/,
    /<StudioComponent[\s/>]/,
    /<StudioCanvas[\s/>]/,
    // Class names from before studio-angular dropped the Component suffix (3cc439fe).
    /\bStudio(?:Component|Canvas|Composition|Preview|Pagination|InfiniteScroll|ResolutionFailure)Component\b/,
    /\bVisualEditorCreateCompositionButtonComponent\b/,
  ],
};

const errors = [];
const fail = (message) => errors.push(message);

const headings = (text) =>
  new Set(
    text
      .split("\n")
      .filter((line) => /^#{1,4} /.test(line))
      .map((line) => line.replace(/^#{1,4} /, "").trim()),
  );

const codeBlocks = (text) => [...text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]);

const index = readFileSync(join(STUDIO, "skills-index.md"), "utf8");
const files = readdirSync(STUDIO);
// An entry file is `<framework>-studio.md` with a topic table (install-studio.md and
// configure-studio.md share the suffix but aren't framework entries).
const entryFiles = files.filter(
  (name) =>
    /^[a-z]+-studio\.md$/.test(name) &&
    /^## Topic table$/m.test(readFileSync(join(STUDIO, name), "utf8")),
);
let checked = 0;

for (const entry of entryFiles) {
  const framework = entry.replace(/-studio\.md$/, "");
  const text = readFileSync(join(STUDIO, entry), "utf8");
  const table = text.split(/^## Topic table$/m)[1]?.split(/^## /m)[0];
  if (!table) {
    fail(`${entry}: no "## Topic table" section`);
    continue;
  }
  checked++;

  const rows = table.split("\n").filter((line) => /^\|\s*\d+\s*\|/.test(line));
  const seen = new Set();
  for (const row of rows) {
    const cells = row.split("|").map((cell) => cell.trim());
    const number = Number(cells[1]);
    seen.add(number);
    if (TOPICS[number] && cells[2] !== TOPICS[number]) {
      fail(`${entry}: topic ${number} is "${cells[2]}", expected "${TOPICS[number]}"`);
    }
    const target = cells[3].match(/\]\(([^)]+\.md)\)(?:\s*§\s*(.+))?/);
    if (!target) {
      fail(`${entry}: topic ${number} has no link to a file`);
      continue;
    }
    const [, file, section] = target;
    const path = join(STUDIO, file);
    if (!existsSync(path)) {
      fail(`${entry}: topic ${number} links to missing file ${file}`);
      continue;
    }
    if (section && !headings(readFileSync(path, "utf8")).has(section.trim())) {
      fail(`${entry}: topic ${number} links to "${file} § ${section.trim()}", which has no such heading`);
    }
  }
  for (const number of Object.keys(TOPICS).map(Number)) {
    if (!seen.has(number)) fail(`${entry}: topic ${number} ("${TOPICS[number]}") is missing`);
  }

  const frameworkFiles = files.filter((name) => name.startsWith(`${framework}-`) && name.endsWith(".md"));
  for (const name of frameworkFiles) {
    const slug = name.replace(/\.md$/, "");
    if (name !== entry && !text.includes(`(${name})`)) {
      fail(`${name}: not linked from ${entry}`);
    }
    if (!index.includes(slug)) fail(`${name}: not listed in skills-index.md`);
    const front = readFileSync(join(STUDIO, name), "utf8").match(/^---\nname: ([^\n]+)\n---/);
    if (!front || front[1] !== slug) fail(`${name}: frontmatter name must be "${slug}"`);

    for (const block of codeBlocks(readFileSync(join(STUDIO, name), "utf8"))) {
      for (const pattern of FORBIDDEN_IN_CODE[framework] ?? []) {
        if (pattern.test(block)) fail(`${name}: a code block matches ${pattern}, which isn't ${framework} code`);
      }
    }
  }
}

if (errors.length) {
  for (const message of errors) console.error(`✗ ${message}`);
  process.exit(1);
}
console.log(`✓ ${checked} framework entr${checked === 1 ? "y" : "ies"} checked: topics, links, sections, index and code`);
