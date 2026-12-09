# SWRL Rule Builder

A small browser tool for learning SWRL. You see the classes, properties and individuals of an
ontology, drag them into **IF** and **THEN**, and get:

- the rule as **SWRL text** for the Protégé SWRLTab, and
- **Java code**, in two styles: SWRLAPI (`createSWRLRule`) and OWL API (atom by atom).

It runs fully in the browser. No server, no accounts, no tracking. Your rules are saved in your
browser only.

## Features

- Palette: classes (as a tree), object properties (OTP), data properties (DTP), individuals,
  `swrlb:` built-ins (comparison, arithmetic, string, date), `sameAs` and `differentFrom`.
- Drag and drop, or click to add (works with keyboard and touch).
- Smart default variables: `Book(?b)` then `LongBook` gives `LongBook(?b)`.
- Click a slot to choose a variable, an individual or a typed value.
- Checks while you build, each with a fix and a link to the course dictionary:
  missing name, empty IF/THEN, unsafe THEN variable, unknown names, empty slots,
  OTP with a text value, DTP with an individual, built-in in THEN, unbound built-in input,
  result-first mistakes, numbers stored as text, wrong literal type.
- Load your own `.owl` file (RDF/XML or OWL/XML, as Protégé saves them). It is read in the
  browser and never uploaded.
- Download the library sample as `library.owl` to try the rules in Protégé.
- Light and dark theme. Narrow screens show the panels as tabs.

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (Vitest)
npm run e2e        # browser tests (Playwright; run `npx playwright install chromium` once)
npm run build      # static site in dist/
```

## Project layout

```
src/model/   pure logic, no UI: types, sample ontology, rule operations,
             SWRL text, Java code, checks, .owl reader
src/state/   app state (reducer) and saving in localStorage
src/ui/      Preact components
tests/       unit tests
e2e/         browser tests
```

Course files used for local checks go in `fixtures-local/`. That folder is in `.gitignore` and is
never committed.

## Notes

- Literals are written with their type, for example `"18"^^xsd:int`. Strings are written as
  `"text"` and booleans as `true`/`false`.
- This tool does not run the rules. Run them in Protégé (SWRLTab with Drools, or Pellet) or with
  the Java code.

## Disclaimer

An independent student project. It is not affiliated with or endorsed by the university, the
course instructor, Stanford (Protégé, SWRLAPI) or W3C. The library sample is original example data.

## License

MIT
