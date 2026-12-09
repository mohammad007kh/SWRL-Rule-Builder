import java.io.File;
import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

import org.semanticweb.owlapi.apibinding.OWLManager;
import org.semanticweb.owlapi.formats.OWLXMLDocumentFormat;
import org.semanticweb.owlapi.formats.RDFXMLDocumentFormat;
import org.semanticweb.owlapi.model.*;
import org.swrlapi.core.SWRLRuleEngine;
import org.swrlapi.factory.SWRLAPIFactory;

/**
 * Checks the output of the SWRL Rule Builder against the real tools.
 * For each case in generated/cases.tsv:
 *  (a) SWRLAPI parses the SWRL text (createSWRLRule with name, comment, enabled flag);
 *  (b) the generated OWL API method builds the same rule (body and head compared as sets);
 *  (c) the Drools engine infers exactly the expected facts (numbers compared by value).
 */
public class Verify {

    static final String NS = "http://example.org/library#";
    static final String SWRLA_ENABLED = "http://swrl.stanford.edu/ontologies/3.3/swrla.owl#isRuleEnabled";

    /** Ends a case early once its expected engine error was checked. */
    static final class Done extends RuntimeException {}

    static final class Case {
        String name, method, comment, swrl, note, expectError;
        boolean enabled, allowExtra;
        Set<String> expected = new TreeSet<>();
    }

    public static void main(String[] args) throws Exception {
        File dir = new File(args.length > 0 ? args[0] : "generated");
        File owl = new File(dir, "library.owl");
        List<Case> cases = readCases(new File(dir, "cases.tsv"));

        // 0. The sample file loads in the OWL API.
        OWLOntology check = OWLManager.createOWLOntologyManager().loadOntologyFromOntologyDocument(owl);
        System.out.println("library.owl loads: " + check.getAxiomCount() + " axioms, "
                + check.getIndividualsInSignature().size() + " individuals");

        int failures = 0;
        System.out.println();
        System.out.println(String.format("%-24s %-6s %-14s %-10s %s", "case", "parse", "OWLAPI=SWRLAPI", "inference", "details"));
        for (Case c : cases) {
            String parse = "-", same = "-", infer = "-";
            List<String> details = new ArrayList<>();
            try {
                // Baseline: what Drools infers from the ontology alone (OWL 2 RL), without the rule.
                // Each run uses a fresh ontology and engine: a baseline run without the rule,
                // then a run with only the rule under test.
                OWLOntology base = OWLManager.createOWLOntologyManager().loadOntologyFromOntologyDocument(owl);
                SWRLAPIFactory.createSWRLRuleEngine(base).infer();
                Set<String> before = facts(base);
                OWLOntologyManager m = OWLManager.createOWLOntologyManager();
                OWLOntology o = m.loadOntologyFromOntologyDocument(owl);
                SWRLRuleEngine engine = SWRLAPIFactory.createSWRLRuleEngine(o);

                // (a) parse
                try {
                    engine.createSWRLRule(c.name, c.swrl, c.comment, c.enabled);
                    parse = "ok";
                } catch (Exception e) {
                    parse = "FAIL";
                    details.add("parse: " + e.getMessage());
                }

                // (b) compare with the generated OWL API code
                if (parse.equals("ok")) {
                    SWRLRule parsed = o.getAxioms(AxiomType.SWRL_RULE).iterator().next();
                    OWLOntologyManager m2 = OWLManager.createOWLOntologyManager();
                    OWLOntology o2 = m2.loadOntologyFromOntologyDocument(owl);
                    Method method = OwlapiGenerated.class.getDeclaredMethod(c.method,
                            OWLOntologyManager.class, OWLDataFactory.class, OWLOntology.class);
                    method.setAccessible(true);
                    method.invoke(null, m2, m2.getOWLDataFactory(), o2);
                    SWRLRule built = o2.getAxioms(AxiomType.SWRL_RULE).iterator().next();
                    same = "ok";
                    Set<String> pb = atoms(parsed.getBody()), ph = atoms(parsed.getHead());
                    Set<String> bb = atoms(built.getBody()), bh = atoms(built.getHead());
                    if (!pb.equals(bb) || !ph.equals(bh)) {
                        same = "FAIL";
                        details.add("SWRLAPI body " + pb + " head " + ph);
                        details.add("OWL API body " + bb + " head " + bh);
                    }
                    String enabled = annotation(built, m2.getOWLDataFactory().getOWLAnnotationProperty(IRI.create(SWRLA_ENABLED)));
                    String parsedEnabled = annotation(parsed, m.getOWLDataFactory().getOWLAnnotationProperty(IRI.create(SWRLA_ENABLED)));
                    if (!String.valueOf(c.enabled).equals(enabled)) {
                        same = "FAIL";
                        details.add("generated isRuleEnabled is " + enabled + ", expected " + c.enabled);
                    }
                    if (!String.valueOf(c.enabled).equals(parsedEnabled)) {
                        // SWRLAPI 2.0.11 writes isRuleEnabled true even for createSWRLRule(..., false).
                        details.add("SWRLAPI wrote isRuleEnabled " + parsedEnabled + " (known limit)");
                    }
                    String label = annotation(built, m2.getOWLDataFactory().getRDFSLabel());
                    if (!c.name.equals(label)) {
                        same = "FAIL";
                        details.add("rdfs:label is " + label);
                    }
                    if (!c.comment.isEmpty() && !c.comment.equals(annotation(built, m2.getOWLDataFactory().getRDFSComment()))) {
                        same = "FAIL";
                        details.add("rdfs:comment differs");
                    }

                    // (c) inference
                    infer = "ok";
                    if (!c.expectError.isEmpty()) {
                        try {
                            engine.infer();
                            infer = "FAIL";
                            details.add("expected the engine to fail with: " + c.expectError + " (limitation gone? update the case)");
                        } catch (Exception e) {
                            String all = "";
                            for (Throwable t = e; t != null; t = t.getCause()) all += " " + t.getMessage();
                            if (all.contains(c.expectError)) infer = "LIMIT";
                            else { infer = "FAIL"; details.add("unexpected error: " + e); }
                        }
                        throw new Done();
                    }
                    engine.infer();
                    Set<String> inferred = new TreeSet<>(facts(o));
                    inferred.removeAll(before);
                    Set<String> missing = new TreeSet<>(c.expected);
                    missing.removeAll(inferred);
                    Set<String> extra = new TreeSet<>(inferred);
                    extra.removeAll(c.expected);
                    if (!missing.isEmpty() || (!c.allowExtra && !extra.isEmpty())) {
                        infer = "FAIL";
                    }
                    if (!missing.isEmpty()) details.add("missing " + missing);
                    if (!extra.isEmpty()) details.add((c.allowExtra ? "extra (allowed) " : "extra ") + extra.size() + " " + shorten(extra));
                }
            } catch (Done d) {
                // expected-error case handled above
            } catch (Throwable e) {
                infer = "ERROR";
                Throwable root = e;
                while (root.getCause() != null) root = root.getCause();
                details.add(e + (root != e ? " / root: " + root : ""));
            }
            boolean ok = parse.equals("ok") && same.equals("ok") && (infer.equals("ok") || infer.equals("LIMIT"));
            if (!ok) failures++;
            System.out.println(String.format("%-24s %-6s %-14s %-10s %s", c.name, parse, same, infer,
                    details.isEmpty() ? c.note : String.join("; ", details)));
        }
        failures += writeRuleFiles(dir, owl, cases);
        System.out.println();
        System.out.println("LIMIT = known SWRLAPI limitation, failing exactly as documented in docs/VERIFICATION.md");
        System.out.println(failures == 0 ? "ALL " + cases.size() + " CASES PASS" : failures + " OF " + cases.size() + " CASES FAIL");
        System.exit(failures == 0 ? 0 : 1);
    }

    // ------------------------------------------------------------------ rule files for the import test

    /**
     * Saves the library ontology with all case rules, as the OWL API writes them, in RDF/XML and OWL/XML:
     * once with the rules parsed by SWRLAPI (what Protégé SWRLTab stores) and once built by the
     * generated OWL API code. tests/ruleImport.test.ts imports these files and compares the SWRL text.
     */
    static int writeRuleFiles(File dir, File owl, List<Case> cases) {
        try {
            OWLOntologyManager m = OWLManager.createOWLOntologyManager();
            OWLOntology o = m.loadOntologyFromOntologyDocument(owl);
            SWRLRuleEngine engine = SWRLAPIFactory.createSWRLRuleEngine(o);
            for (Case c : cases) engine.createSWRLRule(c.name, c.swrl, c.comment, c.enabled);
            save(m, o, new File(dir, "rules-swrlapi-rdfxml.owl"), new File(dir, "rules-swrlapi-owlxml.owl"));

            OWLOntologyManager m2 = OWLManager.createOWLOntologyManager();
            OWLOntology o2 = m2.loadOntologyFromOntologyDocument(owl);
            for (Case c : cases) {
                Method method = OwlapiGenerated.class.getDeclaredMethod(c.method,
                        OWLOntologyManager.class, OWLDataFactory.class, OWLOntology.class);
                method.setAccessible(true);
                method.invoke(null, m2, m2.getOWLDataFactory(), o2);
            }
            save(m2, o2, new File(dir, "rules-owlapi-rdfxml.owl"), new File(dir, "rules-owlapi-owlxml.owl"));
            System.out.println("rule files: " + o.getAxiomCount(AxiomType.SWRL_RULE) + " (SWRLAPI) and "
                    + o2.getAxiomCount(AxiomType.SWRL_RULE) + " (OWL API) rules saved in RDF/XML and OWL/XML");
            return 0;
        } catch (Throwable e) {
            System.out.println("rule files: FAIL " + e);
            return 1;
        }
    }

    static void save(OWLOntologyManager m, OWLOntology o, File rdf, File owx) throws OWLOntologyStorageException {
        m.saveOntology(o, new RDFXMLDocumentFormat(), IRI.create(rdf.toURI()));
        m.saveOntology(o, new OWLXMLDocumentFormat(), IRI.create(owx.toURI()));
    }

    static List<Case> readCases(File f) throws Exception {
        List<Case> out = new ArrayList<>();
        for (String line : Files.readAllLines(f.toPath(), StandardCharsets.UTF_8)) {
            if (line.trim().isEmpty()) continue;
            String[] p = line.split("\t", -1);
            Case c = new Case();
            c.name = p[0];
            c.method = p[1];
            c.enabled = Boolean.parseBoolean(p[2]);
            c.allowExtra = Boolean.parseBoolean(p[3]);
            c.comment = p[4];
            c.swrl = p[5];
            if (!p[6].isEmpty()) for (String fact : p[6].split("\\|")) c.expected.add(normFact(fact));
            c.note = p[7];
            c.expectError = p.length > 8 ? p[8] : "";
            out.add(c);
        }
        return out;
    }

    // ------------------------------------------------------------------ facts

    static String local(IRI iri) {
        String s = iri.toString();
        return s.startsWith(NS) ? s.substring(NS.length()) : "<" + s + ">";
    }

    static String number(String lex) {
        try {
            return new BigDecimal(lex.trim()).stripTrailingZeros().toPlainString();
        } catch (NumberFormatException e) {
            return lex;
        }
    }

    static String pair(String kind, String a, String b) {
        return a.compareTo(b) <= 0 ? kind + " " + a + " " + b : kind + " " + b + " " + a;
    }

    /** Normalise an expected fact: numbers by value, pairs sorted. */
    static String normFact(String f) {
        String[] p = f.split(" ", 4);
        switch (p[0]) {
            case "D": return "D " + p[1] + " " + p[2] + " " + number(p[3]);
            case "SAME":
            case "DIFF": return pair(p[0], p[1], p[2]);
            default: return f;
        }
    }

    /** All named class, property, sameAs and differentFrom assertions, as normalised strings. */
    static Set<String> facts(OWLOntology o) {
        Set<String> out = new TreeSet<>();
        for (OWLClassAssertionAxiom a : o.getAxioms(AxiomType.CLASS_ASSERTION)) {
            if (!a.getClassExpression().isAnonymous() && a.getIndividual().isNamed())
                out.add("C " + local(a.getClassExpression().asOWLClass().getIRI()) + " " + local(a.getIndividual().asOWLNamedIndividual().getIRI()));
        }
        for (OWLObjectPropertyAssertionAxiom a : o.getAxioms(AxiomType.OBJECT_PROPERTY_ASSERTION)) {
            if (!a.getProperty().isAnonymous() && a.getSubject().isNamed() && a.getObject().isNamed())
                out.add("O " + local(a.getProperty().asOWLObjectProperty().getIRI()) + " "
                        + local(a.getSubject().asOWLNamedIndividual().getIRI()) + " " + local(a.getObject().asOWLNamedIndividual().getIRI()));
        }
        for (OWLDataPropertyAssertionAxiom a : o.getAxioms(AxiomType.DATA_PROPERTY_ASSERTION)) {
            if (a.getSubject().isNamed())
                out.add("D " + local(a.getProperty().asOWLDataProperty().getIRI()) + " "
                        + local(a.getSubject().asOWLNamedIndividual().getIRI()) + " " + number(a.getObject().getLiteral()));
        }
        for (OWLSameIndividualAxiom a : o.getAxioms(AxiomType.SAME_INDIVIDUAL)) pairs("SAME", a.getIndividualsAsList(), out);
        for (OWLDifferentIndividualsAxiom a : o.getAxioms(AxiomType.DIFFERENT_INDIVIDUALS)) pairs("DIFF", a.getIndividualsAsList(), out);
        return out;
    }

    static void pairs(String kind, List<OWLIndividual> inds, Set<String> out) {
        for (OWLIndividual x : inds)
            for (OWLIndividual y : inds)
                if (x.isNamed() && y.isNamed() && !x.equals(y))
                    out.add(pair(kind, local(x.asOWLNamedIndividual().getIRI()), local(y.asOWLNamedIndividual().getIRI())));
    }

    static String shorten(Set<String> s) {
        List<String> l = new ArrayList<>(s);
        return l.size() <= 4 ? l.toString() : l.subList(0, 4) + " ...";
    }

    // ------------------------------------------------------------------ rule atoms

    static String arg(SWRLArgument a) {
        if (a instanceof SWRLVariable) {
            String iri = ((SWRLVariable) a).getIRI().toString();
            return "?" + iri.substring(Math.max(iri.lastIndexOf('#'), Math.max(iri.lastIndexOf('/'), iri.lastIndexOf(':'))) + 1);
        }
        if (a instanceof SWRLIndividualArgument) return local(((SWRLIndividualArgument) a).getIndividual().asOWLNamedIndividual().getIRI());
        if (a instanceof SWRLLiteralArgument) {
            OWLLiteral l = ((SWRLLiteralArgument) a).getLiteral();
            return "\"" + l.getLiteral() + "\"^^" + l.getDatatype().getIRI();
        }
        return a.toString();
    }

    static Set<String> atoms(Set<SWRLAtom> atoms) {
        Set<String> out = new TreeSet<>();
        for (SWRLAtom atom : atoms) {
            List<String> args = new ArrayList<>();
            for (SWRLArgument a : atom.getAllArguments()) args.add(arg(a));
            out.add(atom.getPredicate() + Arrays.toString(args.toArray()));
        }
        return out;
    }

    static String annotation(SWRLRule rule, OWLAnnotationProperty p) {
        for (OWLAnnotation a : rule.getAnnotations())
            if (a.getProperty().equals(p) && a.getValue() instanceof OWLLiteral) return ((OWLLiteral) a.getValue()).getLiteral();
        return null;
    }
}
