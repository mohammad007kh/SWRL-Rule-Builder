# Checking the output against the real tools

The builder writes three things for each rule: SWRL text for Protégé, Java code for SWRLAPI,
and Java code for the OWL API. This page explains how we check that all three are correct,
using the same libraries Protégé uses. The check runs on your own computer only. It is not
part of the web site.

## Run it

You need Node.js, Maven, and a Java 8 runtime.

```
npm run verify
```

Maven may run on any JDK. The checker itself must run on Java 8, because the Drools engine
inside SWRLAPI 2.0.x does not start on Java 17 or newer. `run.sh` uses `java` from your PATH.
If that is not Java 8, set `JAVA8` to a Java 8 `java` program first.

## What it does

1. `tools/verify/export.ts` writes `tools/verify/generated/`: the library sample as
   `library.owl`, about 20 test rules with the facts we expect them to infer, and the Java
   code the builder generates for those rules.
2. Maven compiles the generated Java. This proves the SWRLAPI code (including the four
   argument `createSWRLRule` with comment and enabled flag) and the OWL API code compile.
3. For each rule the checker does three things:
   - **parse**: SWRLAPI reads the SWRL text without an error.
   - **OWLAPI=SWRLAPI**: the rule built by the generated OWL API code is the same rule
     SWRLAPI parsed (same atoms in IF and THEN, same variables, same typed values), and
     it carries the right name, comment and enabled flag.
   - **inference**: the Drools engine runs only that rule, and the new facts are exactly
     the facts we worked out by hand. Numbers are compared by value, so 4 and 4.0 match.
4. The generated OWL API code is also compiled against OWL API 5.1.9, the version used
   in the course Java project.
5. **Rule files for the import test**: the library ontology is saved with all test rules,
   by the OWL API, in RDF/XML and OWL/XML (`rules-swrlapi-*.owl`: rules parsed by SWRLAPI,
   as Protégé SWRLTab stores them; `rules-owlapi-*.owl`: rules built by the generated OWL
   API code). `tests/ruleImport.test.ts` loads these files with the app's reader and checks
   that every rule comes back with the same SWRL text, comment and enabled flag. The test
   is skipped when the files are missing.

The checker prints a table and stops with an error if any rule fails.

## What the test rules cover

- Every atom kind: class, object property, data property, built-in, sameAs, differentFrom.
- Individuals used as constants, in IF and in THEN.
- Every value type the builder offers: xsd:int, integer, double, decimal, float, string,
  boolean, date and dateTime.
- Arithmetic (multiply, subtract, add with three values, mod), string built-ins
  (stringConcat with four values, stringLength, containsIgnoreCase) and comparisons.
- A rule with a comment that contains quotes and a backslash, and a disabled rule.
- Subclasses: `Person(?p)` must also match members and librarians.

## Known limits of SWRLAPI

These are limits of SWRLAPI 2.0.11, not mistakes in the builder. The checker marks them
`LIMIT` and still fails if they ever behave differently, so this list stays true.

- **Dates cannot be compared.** `swrlb:lessThan` and the other ordering built-ins accept
  only numbers and text. With an `xsd:date` or `xsd:dateTime` value the engine stops with
  an error. The text still parses and the OWL API code matches. The builder now shows
  warning W09 for this. Compare a number instead, for example `daysLate`.
- **The enabled flag is ignored.** `createSWRLRule(name, text, comment, false)` keeps the
  rule off inside SWRLAPI, but `infer()` still runs it, and the saved file marks it as
  enabled. The generated SWRLAPI code now says so above each disabled rule. The generated
  OWL API code stores the flag correctly as false.

## Other things worth knowing

- sameAs in THEN makes the engine copy facts between the two individuals. That is correct
  OWL behaviour, so the checker allows those extra facts.
- The OWL API RDF/XML writer (also used by Protégé) may change the order of the atoms in
  IF or THEN (2 of the 20 test rules), because it keeps them in a set. The meaning is the
  same; the import test compares the atoms for RDF/XML and the exact text for OWL/XML,
  where the order is kept.
- differentFrom in IF only matches individuals that are stated to be different. The sample
  states none (OWL does not assume different names mean different things), so that rule
  correctly infers nothing.

## What is not checked

- The Protégé user interface itself. The checker uses SWRLAPI, the library behind the
  SWRLTab, but it does not click through Protégé.
- Rules on your own .owl files. Only the library sample is used.
- Built-ins that no test rule uses (for example the date built-ins, `pow`, `round`,
  `substring`, `matches`).
- Java versions other than 8 for running the engine.

## Versions

| Part | Version |
| --- | --- |
| SWRLAPI and swrlapi-drools-engine | 2.0.11 |
| OWL API used by SWRLAPI | 4.5.9 |
| Drools | 7.57.0.Final |
| OWL API for the compile check | 5.1.9 |
| Java to run the checker | 1.8 |
