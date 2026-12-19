import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js';

export interface RenderedMathSvg {
  /** Self-contained <svg> element string with pure vector <path> glyphs */
  svg: string;
  /** Natural width in pixels at the requested fontSize */
  widthPx: number;
  /** Natural height in pixels at the requested fontSize */
  heightPx: number;
  /** Original SVG viewBox attribute value */
  viewBox: string;
}

interface MathJaxEngine {
  adaptor: ReturnType<typeof liteAdaptor>;
  doc: ReturnType<typeof mathjax.document>;
}

let cachedEngine: MathJaxEngine | null = null;
let renderCounter = 0;

function getMathJaxEngine(): MathJaxEngine {
  if (!cachedEngine) {
    const adaptor = liteAdaptor();
    RegisterHTMLHandler(adaptor);
    const tex = new TeX({ packages: AllPackages });
    const svg = new SVG({ fontCache: 'local' });
    const doc = mathjax.document('', { InputJax: tex, OutputJax: svg });
    cachedEngine = { adaptor, doc };
  }
  return cachedEngine;
}

function parseExAttribute(svgMarkup: string, attr: 'width' | 'height'): number | null {
  const match = svgMarkup.match(new RegExp(`${attr}="([0-9.]+)ex"`));
  if (!match) return null;
  const val = parseFloat(match[1]);
  return Number.isFinite(val) ? val : null;
}

function parseViewBox(svgMarkup: string): { raw: string; w: number; h: number } {
  const match = svgMarkup.match(/viewBox="([^"]+)"/);
  if (!match) return { raw: '0 0 100 40', w: 100, h: 40 };
  const parts = match[1].trim().split(/\s+/).map(Number);
  if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
    return { raw: match[1], w: parts[2], h: parts[3] };
  }
  return { raw: match[1], w: 100, h: 40 };
}

/**
 * Converts a LaTeX math expression into a standalone, 100% pure vector <svg>
 * (using MathJax TeX -> SVG glyph paths, zero <foreignObject> or external fonts).
 */
export function latexToVectorSvg(
  latex: string,
  options: {
    fontSize?: number;
    color?: string;
    display?: boolean;
    idPrefix?: string;
  } = {}
): RenderedMathSvg {
  const { fontSize = 18, color = '#0f172a', display = true } = options;
  const prefix = options.idPrefix || `eq${++renderCounter}`;

  const { adaptor, doc } = getMathJaxEngine();
  const node = doc.convert(latex.trim(), { display });
  let rawSvg = adaptor.innerHTML(node);

  // Extract only the <svg ...>...</svg> fragment
  const svgStart = rawSvg.indexOf('<svg');
  const svgEnd = rawSvg.lastIndexOf('</svg>');
  if (svgStart !== -1 && svgEnd !== -1) {
    rawSvg = rawSvg.slice(svgStart, svgEnd + 6);
  }

  const vb = parseViewBox(rawSvg);
  const exPx = fontSize * 0.52;
  const widthEx = parseExAttribute(rawSvg, 'width');
  const heightEx = parseExAttribute(rawSvg, 'height');

  let widthPx = widthEx ? widthEx * exPx : (vb.w / 1000) * fontSize;
  let heightPx = heightEx ? heightEx * exPx : (vb.h / 1000) * fontSize;

  if (!Number.isFinite(widthPx) || widthPx <= 0) widthPx = 120;
  if (!Number.isFinite(heightPx) || heightPx <= 0) heightPx = 40;

  // Namespace glyph IDs so multiple equations in the same SVG document never collide
  let cleanSvg = rawSvg
    .replace(/\bid="MJX-([^"]+)"/g, `id="MJX-${prefix}-$1"`)
    .replace(/\bxlink:href="#MJX-([^"]+)"/g, `xlink:href="#MJX-${prefix}-$1" href="#MJX-${prefix}-$1"`)
    .replace(/\bhref="#MJX-([^"]+)"/g, (m, g1) =>
      m.includes(`MJX-${prefix}-`) ? m : `href="#MJX-${prefix}-${g1}"`
    )
    // Resolve currentColor explicitly so external SVG editors (Illustrator, Figma, Inkscape) preserve ink color
    .replace(/stroke="currentColor"/g, `stroke="${color}"`)
    .replace(/fill="currentColor"/g, `fill="${color}"`);

  // Strip inline vertical-align style meant for HTML flow
  cleanSvg = cleanSvg.replace(/\sstyle="[^"]*"/, '');

  return {
    svg: cleanSvg,
    widthPx,
    heightPx,
    viewBox: vb.raw,
  };
}

/**
 * Fits a rendered vector math SVG cleanly inside a target card rectangle (x, y, width, height)
 * and returns a nested <svg> element ready to embed directly in a parent SVG document.
 */
export function buildEmbeddedMathSvg(
  latex: string,
  box: { x: number; y: number; width: number; height: number },
  options: { fontSize?: number; color?: string; paddingX?: number; paddingY?: number; idPrefix?: string } = {}
): string {
  const { fontSize = 18, color = '#0f172a', paddingX = 16, paddingY = 10, idPrefix } = options;
  const rendered = latexToVectorSvg(latex, { fontSize, color, display: true, idPrefix });

  const availW = Math.max(24, box.width - paddingX * 2);
  const availH = Math.max(20, box.height - paddingY * 2);
  const fitScale = Math.min(1.15, availW / rendered.widthPx, availH / rendered.heightPx);

  const finalW = rendered.widthPx * fitScale;
  const finalH = rendered.heightPx * fitScale;
  const posX = box.x + (box.width - finalW) / 2;
  const posY = box.y + (box.height - finalH) / 2;

  // Replace root <svg ...> opening tag attributes with exact positioned x, y, width, height
  return rendered.svg.replace(
    /^<svg\b[^>]*>/,
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" x="${posX.toFixed(2)}" y="${posY.toFixed(2)}" width="${finalW.toFixed(2)}" height="${finalH.toFixed(2)}" viewBox="${rendered.viewBox}" preserveAspectRatio="xMidYMid meet" color="${color}">`
  );
}
