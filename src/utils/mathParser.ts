/**
 * Safe recursive-descent mathematical expression evaluator for 2D coordinate graphing.
 * Supports: + - * / ^ ( ), unary +/-, implicit multiplication (2x, 3sin(x), (x+1)(x-1)),
 * constants (pi, e), and functions (sin, cos, tan, asin, acos, atan, sqrt, abs, ln, log, exp, floor, ceil).
 */

type TokenType = 'number' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma';

interface Token {
  type: TokenType;
  value: string;
}

const FUNCTIONS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
};

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const cleaned = input
    .trim()
    .replace(/^y\s*=\s*/i, '')
    .replace(/^f\s*\(\s*x\s*\)\s*=\s*/i, '');

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = '';
      let dotCount = 0;
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        if (cleaned[i] === '.') dotCount++;
        if (dotCount > 1) throw new Error('Invalid number literal');
        num += cleaned[i++];
      }
      tokens.push({ type: 'number', value: num });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < cleaned.length && /[a-zA-Z0-9_]/.test(cleaned[i])) {
        ident += cleaned[i++];
      }
      tokens.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }
    if (['+', '-', '*', '/', '^'].includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen', value: ch });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ch });
      i++;
      continue;
    }
    throw new Error(`Unexpected character "${ch}"`);
  }

  // Insert implicit multiplication tokens where appropriate:
  // number followed by ident or lparen: 2x -> 2 * x, 2(x+1) -> 2 * (x+1)
  // rparen followed by number, ident, or lparen: (x+1)(x-1) -> (x+1) * (x-1)
  // ident (non-function) followed by lparen or number: x(x+1) -> x * (x+1)
  const expanded: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const curr = tokens[idx];
    expanded.push(curr);
    const next = tokens[idx + 1];
    if (!next) continue;

    const currIsValue =
      curr.type === 'number' ||
      curr.type === 'rparen' ||
      (curr.type === 'ident' && !(curr.value in FUNCTIONS));

    const nextStartsFactor =
      next.type === 'ident' || next.type === 'lparen' || next.type === 'number';

    if (currIsValue && nextStartsFactor) {
      expanded.push({ type: 'op', value: '*' });
    }
  }

  return expanded;
}

export function evaluateExpression(expression: string, xValue: number): number {
  const tokens = tokenize(expression);
  if (tokens.length === 0) return NaN;

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): number {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseUnary();
    while (peek()?.type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parseUnary();
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseUnary(): number {
    if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const val = parseUnary();
      return op === '-' ? -val : val;
    }
    return parsePower();
  }

  function parsePower(): number {
    let base = parsePrimary();
    if (peek()?.type === 'op' && peek().value === '^') {
      consume();
      const exponent = parseUnary(); // right-associative
      base = Math.pow(base, exponent);
    }
    return base;
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.type === 'number') {
      consume();
      return parseFloat(tok.value);
    }

    if (tok.type === 'lparen') {
      consume();
      const val = parseExpression();
      if (peek()?.type !== 'rparen') {
        throw new Error('Missing closing parenthesis');
      }
      consume();
      return val;
    }

    if (tok.type === 'ident') {
      consume();
      if (tok.value === 'x') return xValue;
      if (tok.value in CONSTANTS) return CONSTANTS[tok.value];
      if (tok.value in FUNCTIONS) {
        if (peek()?.type !== 'lparen') {
          throw new Error(`Expected "(" after function ${tok.value}`);
        }
        consume();
        const arg = parseExpression();
        if (peek()?.type !== 'rparen') {
          throw new Error(`Missing closing ")" for ${tok.value}`);
        }
        consume();
        return FUNCTIONS[tok.value](arg);
      }
      throw new Error(`Unknown identifier "${tok.value}"`);
    }

    throw new Error(`Unexpected token "${tok.value}"`);
  }

  const result = parseExpression();
  if (pos < tokens.length) {
    throw new Error(`Unexpected token "${tokens[pos].value}"`);
  }
  return result;
}

export function validateExpression(expression: string): { valid: boolean; error?: string } {
  if (!expression.trim()) {
    return { valid: false, error: 'Expression cannot be empty' };
  }
  try {
    evaluateExpression(expression, 1);
    return { valid: true };
  } catch (err) {
    return { valid: false, error: err instanceof Error ? err.message : 'Invalid expression' };
  }
}

export interface GraphSamplePoint {
  x: number;
  y: number;
}

/**
 * Samples a function over [xMin, xMax] and splits into continuous polylines
 * wherever values are NaN, infinite, or have extreme asymptote jumps.
 */
export function sampleFunction(
  expression: string,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  steps = 260
): GraphSamplePoint[][] {
  const segments: GraphSamplePoint[][] = [];
  let current: GraphSamplePoint[] = [];
  const ySpan = Math.max(1, yMax - yMin);
  const dx = (xMax - xMin) / Math.max(10, steps);

  for (let i = 0; i <= steps; i++) {
    const x = xMin + i * dx;
    let y: number;
    try {
      y = evaluateExpression(expression, x);
    } catch {
      y = NaN;
    }

    const outOfBounds = !Number.isFinite(y) || y < yMin - ySpan * 2 || y > yMax + ySpan * 2;
    if (outOfBounds) {
      if (current.length > 1) segments.push(current);
      current = [];
      continue;
    }

    if (current.length > 0) {
      const prev = current[current.length - 1];
      if (Math.abs(y - prev.y) > ySpan * 1.4) {
        if (current.length > 1) segments.push(current);
        current = [{ x, y }];
        continue;
      }
    }
    current.push({ x, y });
  }

  if (current.length > 1) segments.push(current);
  return segments;
}
