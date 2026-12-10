// Safe scientific & financial math solver (zero eval/Function) for J.A.R.V.I.S.

function tokenizeExpression(expr: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  const s = expr.trim();
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = ch;
      i++;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        num += s[i++];
      }
      tokens.push(num);
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let ident = ch;
      i++;
      while (i < s.length && /[a-zA-Z]/.test(s[i])) {
        ident += s[i++];
      }
      tokens.push(ident.toLowerCase());
      continue;
    }
    if ('+-*/^%()'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    return [];
  }
  return tokens;
}

export function safeEvaluateMathExpression(rawExpr: string): number | null {
  const normalized = rawExpr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\bpi\b/gi, String(Math.PI))
    .replace(/\*\*+/g, '^');

  const tokens = tokenizeExpression(normalized);
  if (tokens.length === 0) return null;

  let pos = 0;
  const peek = () => tokens[pos] || '';
  const consume = () => tokens[pos++] || '';

  const parseExpr = (): number => {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') val *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('div0');
        val /= right;
      } else {
        if (right === 0) throw new Error('mod0');
        val %= right;
      }
    }
    return val;
  };

  const parsePower = (): number => {
    let base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) throw new Error('eof');
    if (tok === '(') {
      consume();
      const v = parseExpr();
      if (peek() === ')') consume();
      return v;
    }
    if (['sqrt', 'cbrt', 'abs', 'sin', 'cos', 'tan', 'log', 'ln'].includes(tok)) {
      const fn = consume();
      const arg = parseUnary();
      if (fn === 'sqrt') return Math.sqrt(arg);
      if (fn === 'cbrt') return Math.cbrt(arg);
      if (fn === 'abs') return Math.abs(arg);
      if (fn === 'sin') return Math.sin((arg * Math.PI) / 180);
      if (fn === 'cos') return Math.cos((arg * Math.PI) / 180);
      if (fn === 'tan') return Math.tan((arg * Math.PI) / 180);
      if (fn === 'log') return Math.log10(arg);
      if (fn === 'ln') return Math.log(arg);
    }
    if (tok === 'e') {
      consume();
      return Math.E;
    }
    const n = Number(consume());
    if (!Number.isFinite(n)) throw new Error('nan');
    return n;
  };

  try {
    const res = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(res)) return null;
    return Number(res.toFixed(6));
  } catch {
    return null;
  }
}

export function solveAdvancedCalculation(command: string, isHindi: boolean): string | null {
  const raw = String(command || '').trim();
  const lower = raw.toLowerCase();

  // 1. Percentage queries (standalone only): "15% of 2400", "2400 ka 18 percent"
  const pctEn = lower.match(/^(?:what\s+is\s+)?(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)\s*\??$/);
  if (pctEn) {
    const p = parseFloat(pctEn[1]);
    const base = parseFloat(pctEn[2]);
    const val = Number(((p / 100) * base).toFixed(4));
    return isHindi
      ? `जी सर, ${base} का ${p}% = ${val} होता है।`
      : `Yes sir, ${p}% of ${base} is ${val}.`;
  }
  const pctHi = lower.match(/^(\d+(?:\.\d+)?)\s*(?:ka|के|की)\s+(\d+(?:\.\d+)?)\s*(?:%|percent|pratishat|प्रतिशत)(?:\s+kitna.*)?\??$/);
  if (pctHi) {
    const base = parseFloat(pctHi[1]);
    const p = parseFloat(pctHi[2]);
    const val = Number(((p / 100) * base).toFixed(4));
    return isHindi
      ? `जी सर, ${base} का ${p}% = ${val} होता है।`
      : `Yes sir, ${p}% of ${base} is ${val}.`;
  }

  // 2. Compound Interest / Loan EMI
  const ciMatch = lower.match(/(?:compound\s*interest|ci).*?(\d+(?:\.\d+)?).*?(\d+(?:\.\d+)?)\s*%.*?(\d+(?:\.\d+)?)\s*(?:years?|yrs?|saal)/i);
  if (ciMatch) {
    const P = parseFloat(ciMatch[1]);
    const r = parseFloat(ciMatch[2]) / 100;
    const t = parseFloat(ciMatch[3]);
    const amount = P * Math.pow(1 + r, t);
    const interest = amount - P;
    return isHindi
      ? `जी सर, ${P} पर ${(r * 100).toFixed(1)}% ब्याज से ${t} साल में कुल राशि ${amount.toFixed(2)} और चक्रवृद्धि ब्याज ${interest.toFixed(2)} होगा।`
      : `Calculated, sir. Principal ${P} at ${(r * 100).toFixed(1)}% for ${t} years yields ${amount.toFixed(2)} total (${interest.toFixed(2)} compound interest).`;
  }

  const emiMatch = lower.match(/(?:emi|loan).*?(\d+(?:\.\d+)?).*?(\d+(?:\.\d+)?)\s*%.*?(\d+(?:\.\d+)?)\s*(months?|mahine|years?|yrs?|saal)/i);
  if (emiMatch) {
    const P = parseFloat(emiMatch[1]);
    const annualR = parseFloat(emiMatch[2]);
    const nRaw = parseFloat(emiMatch[3]);
    const months = /year|yr|saal/i.test(emiMatch[4]) ? Math.round(nRaw * 12) : Math.round(nRaw);
    const monthlyR = annualR / 12 / 100;
    const emi =
      monthlyR === 0
        ? P / Math.max(1, months)
        : (P * monthlyR * Math.pow(1 + monthlyR, months)) / (Math.pow(1 + monthlyR, months) - 1);
    return isHindi
      ? `जी सर, ${P} के लोन पर ${annualR}% सालाना ब्याज से ${months} महीनों की EMI लगभग ${emi.toFixed(2)} होगी।`
      : `Sir, for ${P} at ${annualR}% annual interest over ${months} months, the monthly EMI is ${emi.toFixed(2)}.`;
  }

  // 3. Unit conversions
  const conv = lower.match(/(\d+(?:\.\d+)?)\s*(km|kilometers?|miles?|kg|kilograms?|lbs?|pounds?|celsius|c|fahrenheit|f|gb|mb)\s+(?:to|in|into|mein|me)\s+(km|kilometers?|miles?|kg|kilograms?|lbs?|pounds?|celsius|c|fahrenheit|f|gb|mb)\b/i);
  if (conv) {
    const val = parseFloat(conv[1]);
    const u1 = conv[2].toLowerCase();
    const u2 = conv[3].toLowerCase();
    let out: number | null = null;
    let unitOut = u2;
    if (u1.startsWith('km') && u2.startsWith('mile')) { out = val * 0.621371; unitOut = 'miles'; }
    else if (u1.startsWith('mile') && u2.startsWith('km')) { out = val * 1.60934; unitOut = 'km'; }
    else if (u1.startsWith('kg') && (u2.startsWith('lb') || u2.startsWith('pound'))) { out = val * 2.20462; unitOut = 'lbs'; }
    else if ((u1.startsWith('lb') || u1.startsWith('pound')) && u2.startsWith('kg')) { out = val / 2.20462; unitOut = 'kg'; }
    else if ((u1 === 'c' || u1.startsWith('celsius')) && (u2 === 'f' || u2.startsWith('fahrenheit'))) { out = (val * 9) / 5 + 32; unitOut = '°F'; }
    else if ((u1 === 'f' || u1.startsWith('fahrenheit')) && (u2 === 'c' || u2.startsWith('celsius'))) { out = ((val - 32) * 5) / 9; unitOut = '°C'; }
    else if (u1 === 'gb' && u2 === 'mb') { out = val * 1024; unitOut = 'MB'; }
    else if (u1 === 'mb' && u2 === 'gb') { out = val / 1024; unitOut = 'GB'; }
    if (out !== null) {
      const rounded = Number(out.toFixed(3));
      return isHindi ? `जी सर, ${val} ${u1} = ${rounded} ${unitOut} होता है।` : `Yes sir, ${val} ${u1} equals ${rounded} ${unitOut}.`;
    }
  }

  // 4. Square root / power phrasing
  const sqrtMatch = lower.match(/(?:square\s*root\s+of|under\s*root|vargmul)\s+(\d+(?:\.\d+)?)/i);
  if (sqrtMatch) {
    const n = parseFloat(sqrtMatch[1]);
    const r = Number(Math.sqrt(n).toFixed(5));
    return isHindi ? `जी सर, ${n} का वर्गमूल ${r} है।` : `The square root of ${n} is ${r}, sir.`;
  }

  // 5. General multi-operator mathematical expression
  let candidate = lower
    .replace(/^(?:hey|hi|ok|please|calculate|solve|what\s+is|tell\s+me|kitna\s+hota\s+hai|batao)\s+/gi, '')
    .replace(/\bplus\b|\bjodo\b/gi, '+')
    .replace(/\bminus\b|\bghatao\b/gi, '-')
    .replace(/\b(?:times|multiplied\s+by|into|guna)\b/gi, '*')
    .replace(/\bdivided\s+by\b|\bbhag\b/gi, '/')
    .replace(/\bto\s+the\s+power\s+(?:of\s+)?|\bpower\b/gi, '^')
    .replace(/[?।=,]/g, '')
    .trim();

  if (/[0-9]/.test(candidate) && (/[+\-*/^%×÷]/.test(candidate) || /\b(sqrt|cbrt|sin|cos|tan|log|ln)\s*\(/.test(candidate))) {
    const evaluated = safeEvaluateMathExpression(candidate);
    if (evaluated !== null) {
      return isHindi
        ? `जी सर, गणना का उत्तर ${evaluated} है।`
        : `Calculated result: ${evaluated}, sir.`;
    }
  }
  return null;
}
