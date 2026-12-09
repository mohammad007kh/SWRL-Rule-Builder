import { useEffect, useRef } from 'preact/hooks';

interface HelpProps {
  onClose: () => void;
  onReset: () => void;
}

export function Help({ onClose, onReset }: HelpProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog ref={ref} class="help" aria-label="Help" onClose={onClose}>
      <div class="help-body">
        <h2>How to use the SWRL Rule Builder</h2>
        <ol>
          <li><b>Choose a rule</b> in the list, or click <b>+ New</b>. Give it a name, like <code>R3_LongBook</code>.</li>
          <li><b>Build the rule.</b> Drag items from the palette into <b>IF</b> (the conditions) and <b>THEN</b> (what the rule adds). You can also click an item: it goes into the part that is selected.</li>
          <li><b>Fill the slots.</b> Click a slot to choose a variable (<code>?m</code>), an individual (<code>SciFi</code>) or a typed value (<code>18</code> as xsd:int).</li>
          <li><b>Read the checks.</b> The line under the editor says <i>Rule is valid</i> or shows the first error. The Checks tab explains every message.</li>
          <li><b>Copy the result.</b> Paste the SWRL text into Protégé (SWRLTab), or copy the Java code.</li>
        </ol>

        <h3>Rule language in short</h3>
        <table>
          <tbody>
            <tr><td>Class atom</td><td><code>Member(?m)</code></td></tr>
            <tr><td>Object property atom (OTP), value is an individual</td><td><code>likesGenre(?m, SciFi)</code></td></tr>
            <tr><td>Data property atom (DTP), value is a literal</td><td><code>hasAge(?m, ?a)</code></td></tr>
            <tr><td>Built-in (only in IF)</td><td><code>swrlb:greaterThanOrEqual(?a, 18)</code></td></tr>
            <tr><td>sameAs / differentFrom</td><td><code>differentFrom(?b1, ?b2)</code></td></tr>
          </tbody>
        </table>
        <ul>
          <li>Atoms are joined with <code>^</code> (and). The arrow <code>-&gt;</code> separates IF and THEN.</li>
          <li><b>Order:</b> all IF conditions must be true together; the order of atoms and of rules does not change the result. The card numbers are only labels. One exception in Protégé (SWRLAPI): a built-in that computes a value must come before a built-in that uses that value.</li>
          <li>SWRL has no <b>not</b>. A rule can only add facts, never remove them.</li>
          <li><b>Safe rules:</b> every variable in THEN must also be in IF. SWRL cannot create new individuals.</li>
          <li><b>Result first:</b> in arithmetic built-ins the first value is the result. <code>swrlb:multiply(?f, ?d, ?r)</code> means ?f = ?d × ?r.</li>
          <li><b>Types matter:</b> a number stored as text (<code>"18"</code> as xsd:string) never matches a number. The rule then silently returns nothing.</li>
          <li>Values are written with their type, for example <code>"18"^^xsd:int</code>. Protégé shows this the same way it shows <code>18</code>.</li>
        </ul>

        <h3>Your own ontology</h3>
        <p>
          Click <b>Load .owl file</b> to use the classes and properties of your own ontology. Protégé files in RDF/XML or OWL/XML work.
          For Turtle files, save them again in Protégé as RDF/XML. The file is read only in your browser; it is never uploaded.
          SWRL rules already in your file appear in the rule list, ready to edit. This tool never changes your file: copy your rules from the <b>Protégé</b> tab into SWRLTab.
        </p>
        <p>
          No ontology yet? Click <b>Download sample .owl</b>, open it in Protégé, and paste the rules from this tool into SWRLTab.
        </p>

        <h3>About</h3>
        <p>
          An independent student project for learning SWRL. It is not affiliated with or endorsed by the university, the course instructor,
          Stanford (Protégé, SWRLAPI) or W3C. The library sample is original example data.
        </p>
        <p>
          <b>Privacy:</b> no accounts, no tracking, no cookies. Your rules are saved only in this browser (localStorage).
        </p>
        <div class="row end">
          <button
            type="button"
            class="danger"
            onClick={() => {
              if (window.confirm('Delete all your rules in this browser and start again with the sample?')) onReset();
            }}
          >
            Clear my data
          </button>
          <button type="button" onClick={() => ref.current?.close()}>Close</button>
        </div>
      </div>
    </dialog>
  );
}
