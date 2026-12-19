import test from 'node:test';
import assert from 'node:assert/strict';
import { latexToVectorSvg, buildEmbeddedMathSvg } from './latexToSvg';
import { exportPageToSVG } from './pdfAndExport';
import { createStarterDocument } from './boardState';

test('latexToVectorSvg converts LaTeX integral/fraction/sqrt into pure SVG vector paths', () => {
  const latex = String.raw`\int_{-2\sqrt{3}}^{2\sqrt{3}} \left(3 - \frac{x^2}{4}\right) dx = 8\sqrt{3} \approx 13.86`;
  const res = latexToVectorSvg(latex, { fontSize: 18, color: '#0f172a', idPrefix: 't1' });

  assert.ok(res.svg.startsWith('<svg'), 'should output an <svg> element');
  assert.ok(res.svg.includes('<defs>'), 'should contain glyph path definitions');
  assert.ok(res.svg.includes('<path id="MJX-t1-'), 'should namespace glyph IDs with idPrefix');
  assert.ok(res.svg.includes('fill="#0f172a"'), 'should apply explicit ink color');
  assert.ok(!res.svg.includes('\\frac'), 'should not dump raw LaTeX commands');
  assert.ok(!res.svg.includes('<foreignObject'), 'should use pure SVG vector paths rather than foreignObject');
  assert.ok(res.widthPx > 100 && res.heightPx > 20, 'should report positive natural pixel dimensions');
});

test('buildEmbeddedMathSvg centers and scales equation cleanly inside target card bounds', () => {
  const embedded = buildEmbeddedMathSvg(
    String.raw`x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`,
    { x: 500, y: 120, width: 380, height: 100 },
    { fontSize: 18, color: '#f1f5f9', idPrefix: 'quad' }
  );

  assert.ok(embedded.startsWith('<svg '), 'should emit positioned nested <svg>');
  assert.ok(embedded.includes('preserveAspectRatio="xMidYMid meet"'));
  const xMatch = embedded.match(/\bx="([0-9.]+)"/);
  const yMatch = embedded.match(/\by="([0-9.]+)"/);
  const wMatch = embedded.match(/\bwidth="([0-9.]+)"/);
  const hMatch = embedded.match(/\bheight="([0-9.]+)"/);
  assert.ok(xMatch && yMatch && wMatch && hMatch, 'should include numeric x, y, width, height');
  const x = parseFloat(xMatch[1]);
  const y = parseFloat(yMatch[1]);
  const w = parseFloat(wMatch[1]);
  const h = parseFloat(hMatch[1]);
  assert.ok(x >= 500 && x + w <= 880.1, `embedded x..x+w (${x}..${x + w}) must fit within 500..880`);
  assert.ok(y >= 120 && y + h <= 220.1, `embedded y..y+h (${y}..${y + h}) must fit within 120..220`);
});

test('exportPageToSVG preserves formatted vector math equations, 2D graphs, and callouts', async () => {
  const doc = createStarterDocument();
  const page = doc.pages[0];
  const svg = await exportPageToSVG(page, 'light');

  assert.ok(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>'), 'should have XML header');
  assert.ok(svg.includes('xmlns:xlink="http://www.w3.org/1999/xlink"'), 'should declare xlink namespace');
  // Formatted math SVG paths must be present, NOT raw LaTeX source text
  assert.ok(svg.includes('id="MJX-m1-'), 'should embed MathJax vector glyph paths for math object');
  assert.ok(!svg.includes('\\int_{-2\\sqrt{3}}'), 'must NOT emit raw LaTeX string in exported SVG');
  // 2D graph curves & clipPath must be present
  assert.ok(svg.includes('id="graph-clip-1"'), 'should include clipped 2D graph plot');
  assert.ok(svg.includes('y = 0.25*x^2 - 3'), 'should include graph legend label');
  // Beam measurement badge & callout leader line must be present
  assert.ok(svg.includes('8.00 cm'), 'should include measurement badge text');
  assert.ok(svg.includes('Maximum shear occurs'), 'should include callout text');
});
