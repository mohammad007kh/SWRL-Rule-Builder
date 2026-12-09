import { expect, type Locator, type Page, test } from '@playwright/test';

/** Drag a palette item to the END of a zone. */
async function dragTo(page: Page, label: string, zone: 'body' | 'head'): Promise<void> {
  const item = page.locator('.pitem', { has: page.locator('.plabel', { hasText: new RegExp(`^${label}$`) }) });
  const target: Locator = page.locator(`.zone.${zone} .cards`);
  const box = await target.boundingBox();
  if (!box) throw new Error('zone not visible');
  await item.dragTo(target, { targetPosition: { x: 20, y: box.height - 4 } });
}

async function pickValue(page: Page, slot: Locator, value: string, datatype: string): Promise<void> {
  await slot.click();
  const picker = page.getByRole('dialog');
  await picker.getByLabel('Value').fill(value);
  await picker.getByLabel('Datatype').selectOption(datatype);
  await picker.getByRole('button', { name: 'Use', exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('build a rule by dragging, then copy valid SWRL and Java', async ({ page }) => {
  const started = Date.now();
  await page.getByRole('button', { name: '+ New' }).click();
  await page.getByLabel('Name').fill('R3_LongBook');
  await dragTo(page, 'Book', 'body');
  await dragTo(page, 'hasPages', 'body');
  await dragTo(page, 'swrlb:greaterThan', 'body');
  await dragTo(page, 'LongBook', 'head');

  const cmp = page.locator('.zone.body .card.kind-builtin');
  await cmp.locator('.slot').nth(0).click();
  await page.getByRole('dialog').getByRole('button', { name: '?p' }).click();
  await pickValue(page, cmp.locator('.slot').nth(1), '400', 'xsd:int');

  await expect(page.locator('.status')).toHaveText('✓ Rule is valid');
  await expect(page.locator('.dpart.if .slines')).toContainText('?b has pages ?p');
  await expect(page.locator('.dpart.if .graph')).toContainText('?p > 400');
  await page.getByRole('tab', { name: 'Protégé' }).click();
  await expect(page.locator('.code-block').first()).toHaveText(
    'Book(?b) ^ hasPages(?b, ?p) ^ swrlb:greaterThan(?p, "400"^^xsd:int) -> LongBook(?b)',
  );
  await page.getByRole('tab', { name: 'SWRLAPI' }).click();
  await expect(page.locator('.code-block.java')).toContainText('ruleEngine.createSWRLRule("R3_LongBook",');
  expect(Date.now() - started).toBeLessThan(120_000);
});

test('a THEN variable that is not in IF gives E03', async ({ page }) => {
  await page.getByRole('button', { name: '+ New' }).click();
  await dragTo(page, 'Member', 'body');
  await dragTo(page, 'recommendedFor', 'head');
  await expect(page.locator('.status')).toContainText('is in THEN but not in IF');
  await page.getByRole('tab', { name: /Checks/ }).click();
  await expect(page.locator('.msgs')).toContainText('E03');
});

test('click to add works without dragging (keyboard and touch)', async ({ page }) => {
  await page.getByRole('button', { name: '+ New' }).click();
  await page.getByRole('button', { name: 'THEN (head)' }).click();
  await page.locator('.pitem', { hasText: 'Adult' }).click();
  await expect(page.locator('.zone.head .card')).toHaveCount(1);
  await page.locator('.zone.head .card').focus();
  await page.keyboard.press('Delete');
  await expect(page.locator('.zone.head .card')).toHaveCount(0);
});

test('rules are saved in the browser', async ({ page }) => {
  await page.getByRole('button', { name: '+ New' }).click();
  await page.getByLabel('Name').fill('R9_Saved');
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByRole('button', { name: 'R9_Saved', exact: true })).toBeVisible();
});

test('load an .owl file and use its names', async ({ page }) => {
  const owl = `<?xml version="1.0"?>
<Ontology xmlns="http://www.w3.org/2002/07/owl#" xml:base="http://ex.org/zoo" ontologyIRI="http://ex.org/zoo">
  <Declaration><Class IRI="#Lion"/></Declaration>
  <Declaration><DataProperty IRI="#weight"/></Declaration>
  <Declaration><NamedIndividual IRI="#Leo"/></Declaration>
  <ClassAssertion><Class IRI="#Lion"/><NamedIndividual IRI="#Leo"/></ClassAssertion>
</Ontology>`;
  await page.locator('#owl-file').setInputFiles({ name: 'zoo.owl', mimeType: 'application/xml', buffer: Buffer.from(owl) });
  await expect(page.locator('.notice')).toContainText('Loaded zoo.owl (OWL/XML): 1 class,');
  await expect(page.locator('.pitem', { hasText: 'Lion' })).toBeVisible();
  // The file has no rules: the sample rules (which use other names) are replaced by one empty rule.
  await expect(page.locator('.notice')).toContainText('one empty rule');
  await expect(page.locator('.rulelist tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Use sample' }).click();
  await expect(page.locator('.pitem', { hasText: 'Member' }).first()).toBeVisible();
  await expect(page.locator('.rulelist tbody tr').first()).toContainText('R1_AdultMember');
});

test('a Turtle file gives a clear message', async ({ page }) => {
  await page.locator('#owl-file').setInputFiles({ name: 'x.ttl', mimeType: 'text/turtle', buffer: Buffer.from('@prefix : <http://x#> .') });
  await expect(page.locator('.notice.error')).toContainText('RDF/XML');
});

test('narrow screen shows panels as tabs', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await expect(page.locator('.palette')).toBeHidden();
  await page.getByRole('button', { name: 'Palette' }).click();
  await expect(page.locator('.palette')).toBeVisible();
  await page.getByRole('button', { name: 'Output' }).click();
  await expect(page.getByRole('tab', { name: 'Protégé' })).toBeVisible();
});

test('side panels collapse and open again, and stay that way after reload', async ({ page }) => {
  await page.getByRole('button', { name: 'Hide the palette' }).click();
  await expect(page.locator('.palette')).toHaveCount(0);
  await page.getByRole('button', { name: 'Hide the output panel' }).click();
  await expect(page.getByRole('tab', { name: 'Diagram' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Show the palette' })).toBeVisible();
  await page.getByRole('button', { name: 'Show the palette' }).click();
  await page.getByRole('button', { name: 'Show the output panel' }).click();
  await expect(page.locator('.palette')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Diagram' })).toBeVisible();
});

test('diagram shows IF and THEN as separate numbered pictures, linked to the cards', async ({ page }) => {
  await expect(page.getByRole('tab', { name: 'Diagram' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.dpart.if .slines')).toContainText('1?m is a Member');
  await expect(page.locator('.dpart.if .slines')).toContainText('3test: ?a ≥ 18');
  await expect(page.locator('.dpart.then .slines')).toContainText('T1add: ?m is an Adult');
  await expect(page.locator('.dpart.if .graph')).not.toContainText('Adult');
  await expect(page.locator('.zone.body .card').first().locator('.num')).toHaveText('1');
  await page.locator('.zone.body .card').first().hover();
  await expect(page.locator('.sline.hl')).toContainText('?m is a Member');
});

test('moving a built-in to the top explains that the order is fine', async ({ page }) => {
  await page.locator('.link.name', { hasText: 'R2_LateFine' }).click();
  const mult = page.locator('.zone.body .card', { hasText: 'swrlb:multiply' });
  for (let i = 0; i < 5; i++) await mult.getByRole('button', { name: 'Move up' }).click();
  await expect(page.locator('.zone.body .card').first()).toContainText('swrlb:multiply');
  await expect(page.locator('.zone.body .card').first()).toContainText('Order is fine');
  await expect(page.locator('.status')).toHaveText('✓ Rule is valid');
});

test('the word lines and the legend can be closed, and the choice is remembered', async ({ page }) => {
  const words = page.locator('.dpart.if details.dsection');
  const legend = page.locator('details.legend-box');
  await expect(words).toHaveJSProperty('open', true);
  await expect(legend).toHaveJSProperty('open', true);
  await words.locator('> summary').click();
  await legend.locator('> summary').click();
  await expect(words).toHaveJSProperty('open', false);
  await expect(legend).toHaveJSProperty('open', false);
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('swrl-rule-builder:ui') ?? '{}')))
    .toMatchObject({ 'words-if': false, legend: false });
  await page.reload();
  await expect(page.locator('.dpart.if details.dsection')).toHaveJSProperty('open', false);
  await expect(page.locator('details.legend-box')).toHaveJSProperty('open', false);
});

test('shows that rules are saved in this browser', async ({ page }) => {
  await expect(page.locator('.save-state')).toHaveText('✓ Saved in this browser');
});

const ONE_RULE_OWX = `<?xml version="1.0"?>
<Ontology xmlns="http://www.w3.org/2002/07/owl#" xml:base="http://ex.org/zoo" ontologyIRI="http://ex.org/zoo">
  <Prefix name="rdfs" IRI="http://www.w3.org/2000/01/rdf-schema#"/>
  <Prefix name="xsd" IRI="http://www.w3.org/2001/XMLSchema#"/>
  <Declaration><Class IRI="#Animal"/></Declaration>
  <Declaration><Class IRI="#Heavy"/></Declaration>
  <Declaration><DataProperty IRI="#weight"/></Declaration>
  <DataPropertyRange><DataProperty IRI="#weight"/><Datatype abbreviatedIRI="xsd:double"/></DataPropertyRange>
  <DLSafeRule>
    <Annotation><AnnotationProperty abbreviatedIRI="rdfs:label"/><Literal>Z1_Heavy</Literal></Annotation>
    <Body>
      <ClassAtom><Class IRI="#Animal"/><Variable IRI="#a"/></ClassAtom>
      <DataPropertyAtom><DataProperty IRI="#weight"/><Variable IRI="#a"/><Variable IRI="#w"/></DataPropertyAtom>
      <BuiltInAtom IRI="http://www.w3.org/2003/11/swrlb#greaterThan">
        <Variable IRI="#w"/><Literal datatypeIRI="http://www.w3.org/2001/XMLSchema#double">150.0</Literal>
      </BuiltInAtom>
    </Body>
    <Head><ClassAtom><Class IRI="#Heavy"/><Variable IRI="#a"/></ClassAtom></Head>
  </DLSafeRule>
</Ontology>`;

test('loading an OWL/XML file imports its SWRL rule', async ({ page }) => {
  await page.locator('#owl-file').setInputFiles({ name: 'zoo.owx', mimeType: 'application/owl+xml', buffer: Buffer.from(ONE_RULE_OWX) });
  await expect(page.locator('.notice')).toContainText('1 SWRL rule (now in the rule list');
  await expect(page.locator('.notice')).toContainText('does not write rules back');
  const rows = page.locator('.rulelist tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Z1_Heavy');
  await expect(rows.first()).toContainText('Animal(?a) ^ weight(?a, ?w) ^ swrlb:greaterThan(?w, "150.0"^^xsd:double) -> Heavy(?a)');
  await expect(page.locator('.status')).toHaveText('✓ Rule is valid');

  // Replacing rules the student has (here: imported ones) asks first. "No" keeps them.
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('button', { name: 'Use sample' }).click();
  await expect(rows.first()).toContainText('Z1_Heavy');

  let question = '';
  page.once('dialog', (d) => {
    question = d.message();
    void d.accept();
  });
  await page.getByRole('button', { name: 'Use sample' }).click();
  await expect(rows.first()).toContainText('R1_AdultMember');
  expect(question).toContain('This replaces your 1 rule(s)');
});
