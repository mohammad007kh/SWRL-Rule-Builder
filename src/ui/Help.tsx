import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

interface HelpProps {
  onClose: () => void;
  onReset: () => void;
}

interface SectionProps {
  title: string;
  open?: boolean;
  children: ComponentChildren;
}

/** One help topic. Closed topics keep the dialog short; the student opens what they need. */
function Section({ title, open = false, children }: SectionProps) {
  return (
    <details class="help-section" open={open}>
      <summary>{title}</summary>
      <div class="help-text">{children}</div>
    </details>
  );
}

export function Help({ onClose, onReset }: HelpProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    // Start at the top: focus the title, not the last button in the dialog.
    heading.current?.focus();
  }, []);

  const close = (): void => dialog.current?.close();

  return (
    <dialog ref={dialog} class="help" aria-labelledby="help-title" onClose={onClose}>
      <header class="help-head">
        <h2 id="help-title" ref={heading} tabIndex={-1}>Help</h2>
        <button type="button" class="help-close" aria-label="Close help" onClick={close}>✕</button>
      </header>
      <div class="help-body">
        <Section title="1. What this tool does" open>
          <p>
            You build <b>SWRL rules</b> by picking parts from a list, instead of typing them. SWRL is the rule language of
            Protégé: a rule says <i>IF these facts are true, THEN add this fact</i>.
          </p>
          <p>
            When a rule is ready, you copy it into <b>Protégé</b> (SWRLTab), or copy <b>Java code</b> that adds the rules to
            your ontology. The tool only builds and checks rules. It does not run them.
          </p>
        </Section>

        <Section title="2. Build a rule in 4 steps" open>
          <ol>
            <li>
              <b>Choose a rule</b> in the rule list, or press <b>+ New</b>. Give it a short name without spaces, like{' '}
              <code>R3_LongBook</code>.
            </li>
            <li>
              <b>Pick a part.</b> Press <b>IF (body)</b> or <b>THEN (head)</b> above the cards. The selected part has a
              solid border. On a phone, press <b>+ Add</b> in the part instead.
            </li>
            <li>
              <b>Add items.</b> Tap or click an item in the <b>Palette</b>: it goes into the selected part. On a computer
              you can also drag it into IF or THEN. The palette has classes, object properties (OTP: link two things),
              data properties (DTP: give a thing a value), built-ins (tests and calculations) and sameAs / differentFrom.
            </li>
            <li>
              <b>Fill the slots.</b> Each card has slots in brackets. Tap a slot and choose a <b>variable</b> such as{' '}
              <code>?m</code>, an <b>individual</b> from your ontology (such as <code>SciFi</code>), or a <b>typed
              value</b> (such as <code>18</code> as <code>xsd:int</code>).
            </li>
          </ol>
          <p>
            Then <b>check</b>: the line under the editor says <i>Rule is valid</i> or shows the first problem. The{' '}
            <b>Checks</b> tab lists every problem with a fix. Codes starting with E are errors, W are warnings, I are
            notes.
          </p>
        </Section>

        <Section title="3. Reading a rule">
          <ul>
            <li>
              <b>IF</b> (the body) is a list of conditions. All of them must be true <b>at the same time</b>. Their order
              does not change the result.
            </li>
            <li>
              One exception, in Protégé only: a built-in that <b>computes</b> a value (for example the first value of{' '}
              <code>swrlb:multiply</code>) must come <b>before</b> a built-in that uses that value. The tool warns you
              (W07) when the order is wrong.
            </li>
            <li>
              <b>THEN</b> (the head) is the list of facts the rule adds. A rule can only add facts; it never removes them.
              SWRL has no <i>not</i>.
            </li>
            <li>
              A <b>variable</b> (<code>?m</code>) stands for any thing or value. The same name in two places means the
              same thing. Every variable in THEN must also appear in IF, because a rule cannot create new things.
            </li>
            <li>
              The <b>card numbers</b> (1, 2, 3 in IF; T1, T2 in THEN) are labels that match the diagram. They are not
              steps.
            </li>
          </ul>
          <table>
            <tbody>
              <tr><td>Class atom</td><td><code>Member(?m)</code></td></tr>
              <tr><td>Object property atom (OTP): the value is an individual</td><td><code>likesGenre(?m, SciFi)</code></td></tr>
              <tr><td>Data property atom (DTP): the value is a literal</td><td><code>hasAge(?m, ?a)</code></td></tr>
              <tr><td>Built-in (only in IF)</td><td><code>swrlb:greaterThanOrEqual(?a, 18)</code></td></tr>
              <tr><td>sameAs / differentFrom</td><td><code>differentFrom(?b1, ?b2)</code></td></tr>
            </tbody>
          </table>
          <p>
            In the text, <code>^</code> means <i>and</i>, and <code>-&gt;</code> separates IF from THEN.
          </p>
        </Section>

        <Section title="4. The diagram">
          <p>The Diagram tab draws the IF part and the THEN part as two pictures:</p>
          <ul>
            <li><b>Box:</b> a thing (an individual), with its classes inside.</li>
            <li><b>Rounded shape:</b> a value. A test or calculation on it is written inside.</li>
            <li><b>Arrow:</b> a property the data must have.</li>
            <li><b>Dotted arrow:</b> a value used to calculate another value.</li>
            <li><b>Pink:</b> what the rule adds.</li>
            <li><b>Red:</b> a part with an error.</li>
          </ul>
          <p>
            Point at a card or a line to highlight the same part in the other view. <b>Fit</b> shrinks a wide picture to
            the panel; <b>100%</b> keeps full size, and you scroll sideways.
          </p>
        </Section>

        <Section title="5. Built-ins">
          <ul>
            <li>
              Built-ins test or compute values, for example <code>swrlb:greaterThan(?p, 400)</code>. They are only
              allowed in IF.
            </li>
            <li>
              In arithmetic built-ins the <b>first value is the result</b>: <code>swrlb:multiply(?f, ?d, ?r)</code> means{' '}
              <code>?f = ?d × ?r</code>.
            </li>
            <li>
              Some built-ins take more values: use the <b>+</b> and <b>−</b> buttons on the card.
            </li>
            <li>
              <b>Types matter.</b> A number stored as text (<code>"18"</code> as <code>xsd:string</code>) never equals a
              number, and the rule then silently finds nothing. The tool warns you about this.
            </li>
            <li>
              Hover over a built-in name in the palette to see what it does and an example.
            </li>
          </ul>
        </Section>

        <Section title="6. Your own ontology">
          <ul>
            <li>
              Press <b>Load .owl file</b> (on a phone: in the <b>⋯</b> menu at the top). Files saved by Protégé as
              RDF/XML or OWL/XML work. For Turtle, first save the file again in Protégé as RDF/XML. Limit: 20 MB.
            </li>
            <li>The file is read only in your browser. It is never uploaded.</li>
            <li>
              The palette then shows your classes, properties and individuals. SWRL rules already in the file are
              imported and <b>replace</b> the rule list. If you have changed your rules, the tool asks first.
            </li>
            <li>
              The tool <b>never changes your file</b>. To put rules into the ontology, copy them into Protégé (see 7).
            </li>
            <li>
              No ontology yet? Use <b>Download sample .owl</b>. <b>Use sample</b> brings the sample and its example
              rules back.
            </li>
          </ul>
        </Section>

        <Section title="7. Using the rules in Protégé or Java">
          <p><b>Protégé</b> (Protégé tab):</p>
          <ol>
            <li>Fix all errors first. The Copy button is off while a rule has errors.</li>
            <li>In Protégé: Window → Tabs → SWRLTab.</li>
            <li>Press New. Type the rule name and comment.</li>
            <li>Paste the rule into the Body field and press OK.</li>
            <li>To run: OWL+SWRL → Drools, Run Drools, then Drools → OWL. Do not skip the last button.</li>
          </ol>
          <p><b>Java</b> (SWRLAPI and OWL API tabs):</p>
          <ul>
            <li><b>SWRLAPI</b>: adds the rules and runs them. Needs the SWRLAPI and SWRLAPI-Drools libraries (Maven).</li>
            <li><b>OWL API</b>: builds each rule atom by atom with plain OWL API, and saves it in the ontology.</li>
            <li>Choose <b>All rules</b> or <b>Only this rule</b>. Rules with errors are left out.</li>
            <li>Change the file name in the code if your ontology file has another name.</li>
            <li>
              <b>Enabled</b> off only marks a rule as disabled. SWRLAPI&apos;s <code>infer()</code> still runs it; to really stop
              a rule, delete it.
            </li>
          </ul>
        </Section>

        <Section title="8. Saving your work">
          <ul>
            <li>
              Your rules are saved <b>only in this browser</b>, on this device (<i>✓ Saved in this browser</i>). They stay
              after a refresh, but not in another browser, in private mode, or after you clear site data.
            </li>
            <li>
              To keep a copy: open the <b>Protégé</b> tab, open <i>All rules as text</i>, press <b>Copy all</b>, and paste
              it into a text file. Or paste the rules into Protégé and save the ontology there.
            </li>
          </ul>
          <div class="danger-zone">
            <p>
              <b>Clear my data</b> deletes all your rules in this browser and starts again with the sample. This cannot be
              undone.
            </p>
            <button
              type="button"
              class="danger"
              onClick={() => {
                if (window.confirm('Delete all your rules in this browser and start again with the sample?')) onReset();
              }}
            >
              Clear my data
            </button>
          </div>
        </Section>

        <Section title="9. Keyboard shortcuts">
          <table>
            <tbody>
              <tr><td><kbd>Tab</kbd></td><td>Move between buttons, cards and slots.</td></tr>
              <tr><td><kbd>Delete</kbd> or <kbd>Backspace</kbd></td><td>Delete the focused card.</td></tr>
              <tr><td><kbd>Alt</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd></td><td>Move the focused card up or down (this does not change the meaning).</td></tr>
              <tr><td><kbd>Enter</kbd> or <kbd>Space</kbd></td><td>Open a slot, press a button.</td></tr>
              <tr><td><kbd>↑</kbd> / <kbd>↓</kbd></td><td>Move inside a <b>⋯</b> menu.</td></tr>
              <tr><td><kbd>Esc</kbd></td><td>Close a slot picker, a menu, or this help.</td></tr>
            </tbody>
          </table>
        </Section>

        <Section title="About and privacy">
          <p>
            An independent student project for learning SWRL. It is not affiliated with or endorsed by the university, the
            course instructor, Stanford (Protégé, SWRLAPI) or W3C. The library sample is original example data.
          </p>
          <p>No accounts, no tracking, no cookies. Your rules are stored only in this browser (localStorage).</p>
        </Section>
      </div>
    </dialog>
  );
}
