import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  RefreshCw,
  ChevronRight,
  ChevronDown,
  Award,
  Layers,
  Divide,
  TrendingUp,
  Activity,
  HelpCircle,
  Sparkles,
  Check,
  X,
  ArrowRight,
  Calculator,
  Menu
} from 'lucide-react';

// ============================================================================
// UTILITY FUNCTIONS FOR POLYNOMIAL FORMATTING & MATH NORMALIZATION
// ============================================================================

const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const randNonZero = (min, max) => {
  let v = 0;
  while (v === 0) v = randInt(min, max);
  return v;
};
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);

function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) {
    const t = b;
    b = a % b;
    a = t;
  }
  return a || 1;
}

function formatFrac(num, den = 1) {
  if (den < 0) {
    num = -num;
    den = -den;
  }
  const g = gcd(num, den);
  num /= g;
  den /= g;
  if (den === 1) return `${num}`;
  return `${num}/${den}`;
}

// Render polynomial terms cleanly with JSX superscripts
function PolyDisplay({ terms, variable = 'x', className = '' }) {
  // terms: array of { coeff: number | string, exp: number, raw?: string }
  const filtered = terms.filter((t) => t.coeff !== 0 && t.coeff !== '0');
  if (filtered.length === 0) return <span className={className}>0</span>;

  return (
    <span className={`font-serif tracking-wide ${className}`}>
      {filtered.map((t, idx) => {
        const isFirst = idx === 0;
        let sign = '';
        let absCoeff = t.coeff;

        if (typeof t.coeff === 'number') {
          if (t.coeff < 0) {
            sign = isFirst ? '-' : ' - ';
            absCoeff = Math.abs(t.coeff);
          } else {
            sign = isFirst ? '' : ' + ';
          }
        } else if (typeof t.coeff === 'string') {
          if (t.coeff.startsWith('-')) {
            sign = isFirst ? '-' : ' - ';
            absCoeff = t.coeff.slice(1);
          } else {
            sign = isFirst ? '' : ' + ';
          }
        }

        const showCoeff =
          t.exp === 0 || (absCoeff !== 1 && absCoeff !== '1');

        return (
          <React.Fragment key={idx}>
            <span>{sign}</span>
            {showCoeff && <span>{absCoeff}</span>}
            {t.exp > 0 && <span>{variable}</span>}
            {t.exp > 1 && <sup className="text-[0.72em] ml-0.5">{t.exp}</sup>}
          </React.Fragment>
        );
      })}
    </span>
  );
}

// Render string math expressions with superscripts for ^n
function MathText({ text, className = '' }) {
  if (text === null || text === undefined) return null;
  const str = String(text);
  // Split on ^{...} or ^digit
  const parts = str.split(/(\^\{[^}]+\}|\^\d+)/g);
  return (
    <span className={`font-serif ${className}`}>
      {parts.map((part, i) => {
        if (part.startsWith('^{') && part.endsWith('}')) {
          return (
            <sup key={i} className="text-[0.72em] ml-0.5">
              {part.slice(2, -1)}
            </sup>
          );
        }
        if (part.startsWith('^')) {
          return (
            <sup key={i} className="text-[0.72em] ml-0.5">
              {part.slice(1)}
            </sup>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </span>
  );
}

function normalizeMath(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/\*\*/g, '^')
    .replace(/\*/g, '')
    .replace(/−/g, '-')
    .replace(/\+-/g, '-')
    .replace(/-\+/g, '-')
    .replace(/f\(x\)=/g, '')
    .replace(/y=/g, '');
}

// Compare factored expressions regardless of factor order
function checkFactoredMatch(userInput, expectedStr) {
  const u = normalizeMath(userInput);
  const e = normalizeMath(expectedStr);
  if (!u) return false;
  if (u === e) return true;

  // Split top-level parenthesized factors
  const splitFactors = (expr) => {
    const factors = [];
    let depth = 0;
    let current = '';
    for (let i = 0; i < expr.length; i++) {
      const ch = expr[i];
      if (ch === '(') {
        if (depth === 0 && current) {
          factors.push(current);
          current = '';
        }
        depth++;
        current += ch;
      } else if (ch === ')') {
        depth--;
        current += ch;
        if (depth === 0) {
          // check if followed by ^digit
          if (expr[i + 1] === '^') {
            current += '^';
            i++;
            while (i + 1 < expr.length && /\d/.test(expr[i + 1])) {
              current += expr[i + 1];
              i++;
            }
          }
          factors.push(current);
          current = '';
        }
      } else {
        current += ch;
      }
    }
    if (current) factors.push(current);
    return factors.sort();
  };

  const uF = splitFactors(u);
  const eF = splitFactors(e);
  if (uF.length === eF.length && uF.every((val, idx) => val === eF[idx])) {
    return true;
  }

  // Also test numerical equivalence at 4 transcendental points if it's a valid polynomial expression
  try {
    const toJs = (str) =>
      str
        .replace(/\^/g, '**')
        .replace(/(\d)([a-z(])/g, '$1*$2')
        .replace(/\)([a-z0-9(])/g, ')*$1')
        .replace(/([a-z])\(/g, '$1*(');
    const uJs = toJs(u);
    const eJs = toJs(e);
    // Ensure same structure (contains parentheses if expected has parentheses)
    if (e.includes('(') && !u.includes('(')) return false;
    const testVals = [-2.3, -0.7, 1.4, 3.1];
    let allClose = true;
    for (const x of testVals) {
      // eslint-disable-next-line no-new-func
      const fnU = new Function('x', `return ${uJs};`);
      // eslint-disable-next-line no-new-func
      const fnE = new Function('x', `return ${eJs};`);
      const vU = fnU(x);
      const vE = fnE(x);
      if (typeof vU !== 'number' || Number.isNaN(vU) || Math.abs(vU - vE) > 1e-4) {
        allClose = false;
        break;
      }
    }
    return allClose;
  } catch {
    return false;
  }
}

function checkListMatch(userInput, expectedArr) {
  const cleanTokens = (str) =>
    String(str)
      .toLowerCase()
      .replace(/x\s*=/g, '')
      .replace(/[()]/g, '')
      .split(/[,;]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => {
        if (t.includes('/')) {
          const [n, d] = t.split('/').map(Number);
          return d ? Number((n / d).toFixed(4)) : NaN;
        }
        return Number(Number(t).toFixed(4));
      })
      .filter((n) => !Number.isNaN(n))
      .sort((a, b) => a - b);

  const uNums = cleanTokens(userInput);
  const eNums = [...expectedArr]
    .map((n) => Number(Number(n).toFixed(4)))
    .sort((a, b) => a - b);

  if (uNums.length !== eNums.length) return false;
  return uNums.every((val, idx) => Math.abs(val - eNums[idx]) < 0.02);
}

// ============================================================================
// CURRICULUM & 29 SKILLS DEFINITION
// ============================================================================

const MODULES = [
  {
    id: 'vocab',
    title: '1. Vocabulary & Terminology',
    icon: BookOpen,
    skills: [
      { id: 'poly_vocab', name: 'Polynomial Vocabulary', badge: 'Q1–5' },
      { id: 'poly_term', name: 'Polynomial Terminology', badge: 'Q96–100' },
    ],
  },
  {
    id: 'factoring',
    title: '2. Advanced Factoring',
    icon: Layers,
    skills: [
      { id: 'factor_cubics', name: 'Factor Cubics', badge: 'Q6–10' },
      { id: 'multistep_factor', name: 'Multistep Factoring', badge: 'Q11–15' },
      { id: 'quartic_tri_1', name: 'Factoring Quartic Trinomial (Level 1)', badge: 'Q16–20' },
      { id: 'quartic_tri_2', name: 'Factoring Quartic Trinomial (Level 2)', badge: 'Q21–25' },
      { id: 'mixed_multistep', name: 'Mixed Multistep Factoring', badge: 'Q26–30' },
      { id: 'binomial_gcf_2', name: 'Binomial as GCF (Level 2)', badge: 'Q36–40' },
      { id: 'binomial_gcf_3', name: 'Binomial as GCF (Level 3)', badge: 'Q41–45' },
    ],
  },
  {
    id: 'division',
    title: '3. Division & Theorems',
    icon: Divide,
    skills: [
      { id: 'long_div_3', name: 'Polynomial Long Division (Level 3)', badge: 'Q46–50' },
      { id: 'long_div_4', name: 'Polynomial Long Division (Level 4)', badge: 'Q51–55' },
      { id: 'long_div_5', name: 'Polynomial Long Division (Level 5)', badge: 'Q56–60' },
      { id: 'synth_div_2', name: 'Synthetic Division (Level 2)', badge: 'Q61–65' },
      { id: 'synth_div_3', name: 'Synthetic Division (Level 3)', badge: 'Q66–70' },
      { id: 'rem_thm_1', name: 'Remainder Theorem (Level 1)', badge: 'Q71–75' },
      { id: 'rem_fac_thm_2', name: 'Remainder / Factor Theorem (Level 2)', badge: 'Q76–80' },
      { id: 'factor_thm', name: 'Factor Theorem', badge: 'Q81–85' },
      { id: 'synth_zeros_1', name: 'Synthetic Division to Find Zeros (Lev 1)', badge: 'Q86–90' },
      { id: 'synth_zeros_2', name: 'Synthetic Division to Find Zeros (Lev 2)', badge: 'Q91–95' },
    ],
  },
  {
    id: 'roots_extrema',
    title: '4. Roots, Extrema & Writing',
    icon: TrendingUp,
    skills: [
      { id: 'max_min_tech', name: 'Finding Maximum/Minimum Values with Technology', badge: 'Q31–35' },
      { id: 'num_x_int', name: 'Determine Number of X-Intercepts', badge: 'Q101–105' },
      { id: 'find_x_int_unfactored', name: 'Finding x-Intercepts in Unfactored Form', badge: 'Q106–110' },
      { id: 'write_func_graph', name: 'Write Polynomial Function From Graph', badge: 'Q111–115' },
    ],
  },
  {
    id: 'graphing_end',
    title: '5. Graphing & End Behavior',
    icon: Activity,
    skills: [
      { id: 'graph_factored_roots', name: 'Graph Factored Polynomial from Roots', badge: 'Q116–120' },
      { id: 'graph_state_factors', name: 'Graph Polynomials and State Factors', badge: 'Q121–125' },
      { id: 'inc_vs_pos', name: 'Increasing vs. Positive Graphically', badge: 'Q126–130' },
      { id: 'even_odd_graph', name: 'Even and Odd Degree from a Graph', badge: 'Q131–135' },
      { id: 'end_behav_graph', name: 'End Behavior Graphically', badge: 'Q136–140' },
      { id: 'end_behav_alg', name: 'End Behavior Algebraically', badge: 'Q141–145' },
    ],
  },
];

const ALL_SKILLS = MODULES.flatMap((m) => m.skills);

// ============================================================================
// DYNAMIC PROBLEM GENERATORS FOR ALL 29 SKILLS
// ============================================================================

const DEGREE_NAMES = {
  1: 'linear',
  2: 'quadratic',
  3: 'cubic',
  4: 'quartic',
  5: 'quintic',
};

function generateProblem(skillId) {
  switch (skillId) {
    // ------------------------------------------------------------------------
    // 1. POLYNOMIAL VOCABULARY (Q1-Q5)
    // ------------------------------------------------------------------------
    case 'poly_vocab': {
      const deg = pick([2, 3, 4, 5]);
      const numTerms = pick([2, 3, 4, 5].filter((n) => n <= deg + 1));
      const exps = [deg];
      const pool = [];
      for (let e = 1; e < deg; e++) pool.push(e);
      const chosenMid = shuffle(pool).slice(0, Math.max(0, numTerms - 2));
      exps.push(...chosenMid);
      if (numTerms > 1) exps.push(0);
      const uniqueExps = shuffle([...new Set(exps)]);

      const terms = uniqueExps.map((e) => {
        const useFrac = Math.random() < 0.25 && e > 0;
        if (useFrac) {
          const den = pick([2, 3, 4, 5, 6]);
          const num = pick([-1, 1]);
          return {
            exp: e,
            coeff: formatFrac(num, den),
            numVal: num / den,
          };
        }
        const c = randNonZero(-9, 9);
        return { exp: e, coeff: c, numVal: c };
      });

      const leadTermObj = terms.find((t) => t.exp === deg);
      const constTermObj = terms.find((t) => t.exp === 0);
      const constVal = constTermObj ? String(constTermObj.coeff) : '0';
      const leadTermStr =
        leadTermObj.coeff === 1
          ? `x^${deg}`
          : leadTermObj.coeff === -1
          ? `-x^${deg}`
          : `${leadTermObj.coeff}x^${deg}`;

      return {
        skillId,
        type: 'multi_field_vocab',
        prompt: 'Analyze the structure of the polynomial expression below:',
        terms,
        fields: [
          {
            key: 'type',
            label: 'Polynomial Type (Degree)',
            inputType: 'select',
            options: ['linear', 'quadratic', 'cubic', 'quartic', 'quintic'],
            answer: DEGREE_NAMES[deg],
          },
          {
            key: 'numTerms',
            label: 'Number of Terms',
            inputType: 'text',
            placeholder: 'e.g. 3',
            answer: String(terms.length),
          },
          {
            key: 'constant',
            label: 'Constant Term',
            inputType: 'text',
            placeholder: 'e.g. -6',
            answer: constVal,
          },
          {
            key: 'leadingTerm',
            label: 'Leading Term',
            inputType: 'text',
            placeholder: 'e.g. -8x^2 or (1/6)x^5',
            answer: leadTermStr,
          },
          {
            key: 'leadingCoeff',
            label: 'Leading Coefficient',
            inputType: 'text',
            placeholder: 'e.g. -8 or 1/6',
            answer: String(leadTermObj.coeff),
          },
        ],
        visual: { kind: 'vocab_anatomy', terms, deg },
        steps: [
          `Identify the highest exponent of x: the highest power is ${deg}, which makes this a **${DEGREE_NAMES[deg]}** polynomial.`,
          `Count the separated terms: there are **${terms.length}** terms.`,
          `The constant term (term without x) is **${constVal}**.`,
          `The leading term (term with highest degree ${deg}) is **${leadTermStr}**.`,
          `The leading coefficient (numerical factor of the leading term) is **${leadTermObj.coeff}**.`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 2. POLYNOMIAL TERMINOLOGY (Q96-Q100)
    // ------------------------------------------------------------------------
    case 'poly_term': {
      const deg = pick([2, 3, 4, 5]);
      const count = pick([2, 3, 4]);
      const exps = [deg];
      for (let i = 1; i < count; i++) {
        const candidate = randInt(0, deg - 1);
        if (!exps.includes(candidate)) exps.push(candidate);
      }
      const scrambled = shuffle(exps);
      const terms = scrambled.map((e) => ({
        exp: e,
        coeff: randNonZero(-9, 9),
      }));
      const lead = terms.find((t) => t.exp === deg);
      const constT = terms.find((t) => t.exp === 0);
      const ask = pick(['degree', 'leadingTerm', 'leadingCoeff', 'yIntercept']);

      const leadTermStr =
        lead.coeff === 1
          ? `x^${deg}`
          : lead.coeff === -1
          ? `-x^${deg}`
          : `${lead.coeff}x^${deg}`;

      const questionMap = {
        degree: {
          q: 'What is the degree of the polynomial f(x) defined below?',
          ans: String(deg),
          placeholder: 'Enter integer degree',
        },
        leadingTerm: {
          q: 'What is the leading term of the polynomial f(x) defined below?',
          ans: leadTermStr,
          placeholder: 'e.g. 6x^2',
        },
        leadingCoeff: {
          q: 'What is the leading coefficient of the polynomial f(x) defined below?',
          ans: String(lead.coeff),
          placeholder: 'Enter coefficient',
        },
        yIntercept: {
          q: 'What is the y-intercept of the polynomial f(x) defined below? Write the y-value only.',
          ans: String(constT ? constT.coeff : 0),
          placeholder: 'Enter y-value',
        },
      };

      return {
        skillId,
        type: 'single_input',
        prompt: questionMap[ask].q,
        terms,
        prefix: 'f(x) = ',
        placeholder: questionMap[ask].placeholder,
        answer: questionMap[ask].ans,
        checkMode: ask === 'leadingTerm' ? 'factored' : 'exact',
        visual: { kind: 'vocab_anatomy', terms, deg },
        steps: [
          `Write f(x) in standard form (descending powers of x): the highest exponent is ${deg}.`,
          `Leading term: ${leadTermStr} | Degree: ${deg} | Leading coefficient: ${lead.coeff} | y-intercept f(0): ${constT ? constT.coeff : 0}.`,
          `Final Answer: **${questionMap[ask].ans}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 3. FACTOR CUBICS (Q6-Q10)
    // ------------------------------------------------------------------------
    case 'factor_cubics': {
      // a*x*(x - r1)*(x - r2)
      const a = pick([-2, -1, 1, 2, 3]);
      let r1 = randNonZero(-8, 8);
      let r2 = randNonZero(-8, 8);
      while (r2 === r1) r2 = randNonZero(-8, 8);

      // Expand a*x*(x^2 - (r1+r2)x + r1*r2) = a*x^3 - a*(r1+r2)x^2 + a*r1*r2*x
      const c3 = a;
      const c2 = -a * (r1 + r2);
      const c1 = a * r1 * r2;

      const f1 = r1 > 0 ? `(x-${r1})` : `(x+${Math.abs(r1)})`;
      const f2 = r2 > 0 ? `(x-${r2})` : `(x+${Math.abs(r2)})`;
      const gcfStr = a === 1 ? 'x' : a === -1 ? '-x' : `${a}x`;
      const ans = `${gcfStr}${f1}${f2}`;

      const rawTerms = shuffle([
        { coeff: c3, exp: 3 },
        { coeff: c2, exp: 2 },
        { coeff: c1, exp: 1 },
      ]);

      return {
        skillId,
        type: 'single_input',
        prompt: 'Factor completely:',
        terms: rawTerms,
        placeholder: 'e.g. -2x(x-5)(x+9)',
        answer: ans,
        checkMode: 'factored',
        visual: {
          kind: 'factor_blocks',
          stages: [
            { title: '1. Standard Form', expr: `${c3}x^3 + ${c2}x^2 + ${c1}x`.replace(/\+\s*-/g, '- ') },
            { title: '2. Extract GCF', expr: `${gcfStr}(x^2 + ${-(r1 + r2)}x + ${r1 * r2})`.replace(/\+\s*-/g, '- ') },
            { title: '3. Complete Factorization', expr: ans },
          ],
        },
        steps: [
          `Arrange in descending order: ${c3}x^3 + ${c2}x^2 + ${c1}x.`.replace(/\+\s*-/g, '- '),
          `Factor out the Greatest Common Factor (GCF), which is ${gcfStr} (always factor out a negative if the leading term is negative).`,
          `This leaves ${gcfStr}(x^2 + ${-(r1 + r2)}x + ${r1 * r2}).`.replace(/\+\s*-/g, '- '),
          `Find two numbers that multiply to ${r1 * r2} and add to ${-(r1 + r2)}: they are ${-r1} and ${-r2}.`,
          `Completely factored form: **${ans}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 4. MULTISTEP FACTORING (Q11-Q15)
    // ------------------------------------------------------------------------
    case 'multistep_factor': {
      const variant = pick(['diff_fourth', 'gcf_quad', 'gcf_diff_sq']);
      if (variant === 'diff_fourth') {
        const k = pick([1, 2, 3]);
        const c = pick([1, 2, 3]);
        // k^4 x^4 - c^4 = (k^2 x^2 + c^2)(k x + c)(k x - c)
        const k4 = k ** 4;
        const c4 = c ** 4;
        const k2 = k ** 2;
        const c2 = c ** 2;
        const kx = k === 1 ? 'x' : `${k}x`;
        const k2x2 = k2 === 1 ? 'x^2' : `${k2}x^2`;
        const ans = `(${k2x2}+${c2})(${kx}+${c})(${kx}-${c})`;

        return {
          skillId,
          type: 'single_input',
          prompt: 'Factor completely:',
          terms: [
            { coeff: k4, exp: 4 },
            { coeff: -c4, exp: 0 },
          ],
          placeholder: 'e.g. (x^2+4)(x+2)(x-2)',
          answer: ans,
          checkMode: 'factored',
          visual: {
            kind: 'factor_blocks',
            stages: [
              { title: '1. Difference of Squares', expr: `(${k2x2})^2 - (${c2})^2` },
              { title: '2. First Split', expr: `(${k2x2}+${c2})(${k2x2}-${c2})` },
              { title: '3. Factor Remaining Diff. of Squares', expr: ans },
            ],
          },
          steps: [
            `Recognize a difference of two squares: (${k2x2})^2 - (${c2})^2.`,
            `Split into (${k2x2} + ${c2})(${k2x2} - ${c2}).`,
            `Notice (${k2x2} - ${c2}) is another difference of squares! Factor it into (${kx} + ${c})(${kx} - ${c}).`,
            `Completely factored form: **${ans}**`,
          ],
        };
      } else {
        const g = pick([2, 3, 5]);
        const a = pick([2, 3]);
        const b = pick([1, 2, 4]);
        // g*x*(a^2 x^2 - b^2) = g*a^2 x^3 - g*b^2 x
        const c3 = g * a * a;
        const c1 = -g * b * b;
        const ans = `${g}x(${a}x+${b})(${a}x-${b})`;
        return {
          skillId,
          type: 'single_input',
          prompt: 'Factor completely:',
          terms: [
            { coeff: c3, exp: 3 },
            { coeff: c1, exp: 1 },
          ],
          placeholder: 'e.g. 5x(3x+2)(3x-2)',
          answer: ans,
          checkMode: 'factored',
          visual: {
            kind: 'factor_blocks',
            stages: [
              { title: '1. Original', expr: `${c3}x^3 - ${Math.abs(c1)}x` },
              { title: '2. Factor GCF', expr: `${g}x(${a * a}x^2 - ${b * b})` },
              { title: '3. Difference of Squares', expr: ans },
            ],
          },
          steps: [
            `Factor out the GCF of ${g}x: ${g}x(${a * a}x^2 - ${b * b}).`,
            `Factor the difference of squares (${a * a}x^2 - ${b * b}) = (${a}x + ${b})(${a}x - ${b}).`,
            `Completely factored form: **${ans}**`,
          ],
        };
      }
    }

    // ------------------------------------------------------------------------
    // 5. FACTORING QUARTIC TRINOMIAL LEVEL 1 (Q16-Q20)
    // ------------------------------------------------------------------------
    case 'quartic_tri_1': {
      // (x^2 + p)(x^2 + q) where p or q might be negative perfect square
      const makeDiffSq = Math.random() < 0.55;
      const p = pick([2, 3, 5, 6, 7, 8]);
      const q = makeDiffSq ? -pick([1, 4, 9]) : pick([1, 2, 3, 4, 5]);

      const b = p + q;
      const c = p * q;

      const f1 = `(x^2+${p})`;
      let f2 = q > 0 ? `(x^2+${q})` : `(x^2-${Math.abs(q)})`;
      if (q < 0) {
        const root = Math.sqrt(Math.abs(q));
        f2 = `(x+${root})(x-${root})`;
      }
      const ans = `${f1}${f2}`;

      return {
        skillId,
        type: 'single_input',
        prompt: 'Factor completely over the integers:',
        terms: [
          { coeff: 1, exp: 4 },
          { coeff: b, exp: 2 },
          { coeff: c, exp: 0 },
        ],
        placeholder: 'e.g. (x^2+5)(x+1)(x-1)',
        answer: ans,
        checkMode: 'factored',
        visual: {
          kind: 'factor_blocks',
          stages: [
            { title: '1. Let u = x^2', expr: `u^2 + ${b}u + ${c}`.replace(/\+\s*-/g, '- ') },
            { title: '2. Factor Quadratic in u', expr: `(x^2 + ${p})(x^2 + ${q})`.replace(/\+\s*-/g, '- ') },
            { title: '3. Check Difference of Squares', expr: ans },
          ],
        },
        steps: [
          `Treat x^4 + ${b}x^2 + ${c} as a quadratic in x^2.`.replace(/\+\s*-/g, '- '),
          `Find two integers multiplying to ${c} and adding to ${b}: ${p} and ${q}.`,
          `Write as (x^2 + ${p})(x^2 + ${q}).`.replace(/\+\s*-/g, '- '),
          q < 0
            ? `Since x^2 - ${Math.abs(q)} is a difference of squares, split it into (x + ${Math.sqrt(Math.abs(q))})(x - ${Math.sqrt(Math.abs(q))}).`
            : `Neither factor is a difference of squares over the integers, so we are done.`,
          `Final Answer: **${ans}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 6. FACTORING QUARTIC TRINOMIAL LEVEL 2 (Q21-Q25)
    // ------------------------------------------------------------------------
    case 'quartic_tri_2': {
      // ±x*(x^2 - r1^2)*(x^2 + p) or ±x*(x^2 - r1^2)*(x^2 - r2^2)
      const neg = Math.random() < 0.4;
      const a = neg ? -1 : 1;
      const r1 = pick([1, 2, 3]);
      const useTwoDiff = Math.random() < 0.5;
      const r2 = useTwoDiff ? pick([2, 3, 4].filter((v) => v !== r1)) : null;
      const p = useTwoDiff ? -(r2 * r2) : pick([2, 3, 5]);
      const q = -(r1 * r1);

      const b = p + q;
      const c = p * q;

      const prefix = neg ? '-x' : 'x';
      const part1 = `(x+${r1})(x-${r1})`;
      const part2 = useTwoDiff ? `(x+${r2})(x-${r2})` : `(x^2+${p})`;
      const ans = `${prefix}${part1}${part2}`;

      const rawTerms = shuffle([
        { coeff: a, exp: 5 },
        { coeff: a * b, exp: 3 },
        { coeff: a * c, exp: 1 },
      ]);

      return {
        skillId,
        type: 'single_input',
        prompt: 'Factor completely over the integers:',
        terms: rawTerms,
        placeholder: 'e.g. x(x+2)(x-2)(x^2+3)',
        answer: ans,
        checkMode: 'factored',
        visual: {
          kind: 'factor_blocks',
          stages: [
            { title: '1. Reorder & Extract GCF', expr: `${prefix}(x^4 + ${b}x^2 + ${c})`.replace(/\+\s*-/g, '- ') },
            { title: '2. Factor Quartic Trinomial', expr: `${prefix}(x^2 + ${q})(x^2 + ${p})`.replace(/\+\s*-/g, '- ') },
            { title: '3. Complete Factorization', expr: ans },
          ],
        },
        steps: [
          `Write in standard form and factor out ${prefix}: ${prefix}(x^4 + ${b}x^2 + ${c}).`.replace(/\+\s*-/g, '- '),
          `Factor the quartic trinomial into (x^2 + ${q})(x^2 + ${p}).`.replace(/\+\s*-/g, '- '),
          `Split any difference of squares into linear factors: **${ans}**.`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 7. MIXED MULTISTEP FACTORING (Q26-Q30)
    // ------------------------------------------------------------------------
    case 'mixed_multistep': {
      // Factor by grouping: a*x^3 + a*b*x^2 - a*r^2*x - a*b*r^2 = a*(x + b)*(x + r)*(x - r)
      const a = pick([-1, 1, 2]);
      const b = randNonZero(-5, 5);
      const r = pick([2, 3, 4]);

      const c3 = a;
      const c2 = a * b;
      const c1 = -a * r * r;
      const c0 = -a * b * r * r;

      const leadStr = a === 1 ? '' : a === -1 ? '-' : `${a}`;
      const fb = b > 0 ? `(x+${b})` : `(x-${Math.abs(b)})`;
      const ans = `${leadStr}${fb}(x+${r})(x-${r})`;

      return {
        skillId,
        type: 'single_input',
        prompt: 'Factor completely by grouping:',
        terms: [
          { coeff: c3, exp: 3 },
          { coeff: c2, exp: 2 },
          { coeff: c1, exp: 1 },
          { coeff: c0, exp: 0 },
        ],
        placeholder: 'e.g. -(x+3)(x+3)(x-3)',
        answer: ans,
        checkMode: 'factored',
        visual: {
          kind: 'factor_blocks',
          stages: [
            { title: '1. Group Pairs', expr: `(${c3}x^3 + ${c2}x^2) + (${c1}x + ${c0})`.replace(/\+\s*-/g, '- ') },
            { title: '2. Factor Each Pair', expr: `${c3}x^2${fb} - ${Math.abs(c1)}${fb}` },
            { title: '3. Common Binomial & Diff. of Sq.', expr: ans },
          ],
        },
        steps: [
          `Group the first two terms and last two terms: (${c3}x^3 + ${c2}x^2) + (${c1}x + ${c0}).`.replace(/\+\s*-/g, '- '),
          `Factor out ${c3}x^2 from the first group and ${c1} from the second group: ${c3}x^2${fb} + ${c1}${fb}.`.replace(/\+\s*-/g, '- '),
          `Factor out the common binomial ${fb} and GCF ${a}: ${leadStr}${fb}(x^2 - ${r * r}).`,
          `Factor (x^2 - ${r * r}) as (x + ${r})(x - ${r}) to get **${ans}**.`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 8. BINOMIAL AS GCF LEVEL 2 (Q36-Q40)
    // ------------------------------------------------------------------------
    case 'binomial_gcf_2': {
      // k*(a*x + b)^n + (a*x + b)^(n+1) = (a*x + b)^n * (a*x + b + k)
      const a = pick([1, 2, 3, 4, 5]);
      const b = randNonZero(-6, 6);
      const k = randNonZero(-8, 8);
      const n = pick([2, 3, 4]);

      const binom = `${a === 1 ? '' : a}x${b > 0 ? `+${b}` : b}`;
      const exprText = `${k}(${binom})^${n} + (${binom})^${n + 1}`.replace(/\+\s*-/g, '- ');
      const newConst = b + k;
      const secondFactor =
        newConst === 0
          ? `${a === 1 ? 'x' : `${a}x`}`
          : `(${a === 1 ? '' : a}x${newConst > 0 ? `+${newConst}` : newConst})`;

      const ans =
        newConst === 0
          ? `${secondFactor}(${binom})^${n}`
          : `(${binom})^${n}${secondFactor}`;

      return {
        skillId,
        type: 'single_input',
        prompt: 'Factor completely:',
        customPromptMath: exprText,
        placeholder: 'e.g. (5x+2)^3(5x+8)',
        answer: ans,
        checkMode: 'factored',
        visual: {
          kind: 'factor_blocks',
          stages: [
            { title: '1. Identify Binomial GCF', expr: `GCF = (${binom})^${n}` },
            { title: '2. Factor Out GCF', expr: `(${binom})^${n} [ ${k} + (${binom}) ]` },
            { title: '3. Simplify Remaining Bracket', expr: ans },
          ],
        },
        steps: [
          `Both terms share the binomial factor (${binom}). The lowest power is ${n}, so the GCF is (${binom})^${n}.`,
          `Factor out (${binom})^${n}: (${binom})^${n} [ ${k} + (${binom}) ].`,
          `Combine like terms inside the bracket: ${k} + ${b} = ${newConst}.`,
          `Completely factored form: **${ans}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 9. BINOMIAL AS GCF LEVEL 3 (Q41-Q45)
    // ------------------------------------------------------------------------
    case 'binomial_gcf_3': {
      // (a*x + b)^2*(c*x + d) + (a*x + b)*(e*x + f)
      const a = pick([1, 2, 3, 4]);
      const b = randNonZero(-6, 6);
      const c = pick([1, 2, 3]);
      const d = randNonZero(-6, 6);
      const e = pick([1, 2, 3, 4]);
      const f = randNonZero(-6, 6);

      const binom = `${a === 1 ? '' : a}x${b > 0 ? `+${b}` : b}`;
      const f1 = `${c === 1 ? '' : c}x${d > 0 ? `+${d}` : d}`;
      const f2 = `${e === 1 ? '' : e}x${f > 0 ? `+${f}` : f}`;

      const exprText = `(${binom})^2(${f1}) + (${binom})(${f2})`;

      // Inside bracket: (ax+b)(cx+d) + (ex+f) = (ac)x^2 + (ad + bc + e)x + (bd + f)
      const qA = a * c;
      const qB = a * d + b * c + e;
      const qC = b * d + f;

      const quadStr = `${qA === 1 ? '' : qA}x^2${qB >= 0 ? `+${qB}` : qB}x${qC >= 0 ? `+${qC}` : qC}`;
      const ans = `(${binom})(${quadStr})`;

      return {
        skillId,
        type: 'single_input',
        prompt: 'Factor completely:',
        customPromptMath: exprText,
        placeholder: 'e.g. (x-8)(3x^2-30x+63)',
        answer: ans,
        checkMode: 'factored',
        visual: {
          kind: 'factor_blocks',
          stages: [
            { title: '1. Extract Binomial GCF', expr: `(${binom}) [ (${binom})(${f1}) + (${f2}) ]` },
            { title: '2. Expand Inside Bracket', expr: `(${binom}) [ ${a * c}x^2 + ${a * d + b * c}x + ${b * d} + ${f2} ]`.replace(/\+\s*-/g, '- ') },
            { title: '3. Combine Like Terms', expr: ans },
          ],
        },
        steps: [
          `Factor out the common binomial (${binom}): (${binom}) [ (${binom})(${f1}) + (${f2}) ].`,
          `Expand (${binom})(${f1}) = ${a * c}x^2 + ${a * d + b * c}x + ${b * d}.`.replace(/\+\s*-/g, '- '),
          `Add (${f2}) to combine like terms: ${quadStr}.`,
          `Completely factored form: **${ans}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 10-12. POLYNOMIAL LONG DIVISION (LEVELS 3, 4, 5) (Q46-Q60)
    // ------------------------------------------------------------------------
    case 'long_div_3':
    case 'long_div_4':
    case 'long_div_5': {
      // Build exact quotient q(x), divisor b(x), and remainder r(x), then multiply out!
      const isLinearDiv = skillId === 'long_div_3';
      let bCoeffs, qCoeffs, rCoeffs;

      if (isLinearDiv) {
        // b(x) = b1*x + b0, q(x) = q2*x^2 + q1*x + q0, r(x) = r0
        bCoeffs = [pick([1, 2, 3]), randNonZero(-5, 5)];
        qCoeffs = [pick([1, 2, 3]), randNonZero(-6, 6), randNonZero(-6, 6)];
        rCoeffs = [randNonZero(-9, 9)];
      } else if (skillId === 'long_div_4') {
        // b(x) = b2*x^2 + b1*x + b0, q(x) = q2*x^2 + q1*x + q0, r(x) = r1*x + r0
        bCoeffs = [pick([1, 2, 3]), randNonZero(-4, 4), randNonZero(-4, 4)];
        qCoeffs = [pick([1, 2, 3]), randNonZero(-4, 4), randNonZero(-4, 4)];
        rCoeffs = [randNonZero(-6, 6), randNonZero(-6, 6)];
      } else {
        // Level 5: may have missing x term in divisor (e.g. 2x^2 - 3) or dividend
        const missingMid = Math.random() < 0.5;
        bCoeffs = [pick([1, 2, 4]), missingMid ? 0 : randNonZero(-3, 3), randNonZero(-5, 5)];
        qCoeffs = [pick([1, 2, 3]), randNonZero(-4, 4), randNonZero(-4, 4)];
        rCoeffs = [randNonZero(-5, 5), randNonZero(-7, 7)];
      }

      // Multiply bCoeffs * qCoeffs + rCoeffs
      const degB = bCoeffs.length - 1;
      const degQ = qCoeffs.length - 1;
      const degD = degB + degQ;
      const dCoeffs = new Array(degD + 1).fill(0);

      for (let i = 0; i <= degB; i++) {
        for (let j = 0; j <= degQ; j++) {
          dCoeffs[i + j] += bCoeffs[i] * qCoeffs[j];
        }
      }
      // Add remainder aligned at the end
      for (let k = 0; k < rCoeffs.length; k++) {
        const idx = dCoeffs.length - rCoeffs.length + k;
        dCoeffs[idx] += rCoeffs[k];
      }

      const coeffsToStr = (arr) => {
        const deg = arr.length - 1;
        const pieces = [];
        arr.forEach((c, idx) => {
          const e = deg - idx;
          if (c === 0) return;
          const sign = pieces.length === 0 ? (c < 0 ? '-' : '') : c < 0 ? '-' : '+';
          const absC = Math.abs(c);
          const cPart = e === 0 || absC !== 1 ? `${absC}` : '';
          const xPart = e === 0 ? '' : e === 1 ? 'x' : `x^${e}`;
          pieces.push(`${sign}${cPart}${xPart}`);
        });
        return pieces.join('') || '0';
      };

      const dividendStr = coeffsToStr(dCoeffs);
      const divisorStr = coeffsToStr(bCoeffs);
      const quotientStr = coeffsToStr(qCoeffs);
      const remStr = coeffsToStr(rCoeffs);
      const fullAns = `${quotientStr}+(${remStr})/(${divisorStr})`;

      // Build long division tableau steps
      const stepsTableau = [];
      let working = [...dCoeffs];
      for (let step = 0; step <= degQ; step++) {
        const qTerm = qCoeffs[step];
        const qExp = degQ - step;
        const subRow = new Array(dCoeffs.length).fill(null);
        for (let j = 0; j <= degB; j++) {
          subRow[step + j] = qTerm * bCoeffs[j];
        }
        const remRow = [...working];
        for (let j = 0; j <= degB; j++) {
          remRow[step + j] -= subRow[step + j];
        }
        stepsTableau.push({
          qTerm,
          qExp,
          subRow,
          remRow: remRow.slice(step + 1),
        });
        working = remRow;
      }

      return {
        skillId,
        type: 'long_division',
        prompt: `Use the long division method to divide (${dividendStr}) by (${divisorStr}). Express in the form q(x) + r(x)/b(x):`,
        dividendStr,
        divisorStr,
        quotientStr,
        remStr,
        answer: fullAns,
        visual: {
          kind: 'long_div_tableau',
          dCoeffs,
          bCoeffs,
          qCoeffs,
          rCoeffs,
          stepsTableau,
          dividendStr,
          divisorStr,
          quotientStr,
          remStr,
        },
        steps: [
          `Set up polynomial long division with placeholders (0x^n) for any missing powers.`,
          `Divide leading terms step-by-step to obtain quotient q(x) = ${quotientStr}.`,
          `The remaining polynomial with degree less than the divisor is r(x) = ${remStr}.`,
          `Write final result: **${quotientStr} + (${remStr})/(${divisorStr})**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 13-14. SYNTHETIC DIVISION (LEVELS 2 & 3) (Q61-Q70)
    // ------------------------------------------------------------------------
    case 'synth_div_2':
    case 'synth_div_3': {
      const isLev3 = skillId === 'synth_div_3';
      const deg = isLev3 ? 4 : 3;
      const root = randNonZero(-5, 5); // divisor is (x - root)
      const coeffs = [];
      for (let e = deg; e >= 0; e--) {
        if (isLev3 && e === 1 && Math.random() < 0.7) {
          coeffs.push(0); // Force missing term placeholder!
        } else {
          coeffs.push(e === deg ? pick([1, 2, 3, 4]) : randNonZero(-8, 8));
        }
      }

      // Perform synthetic division
      const topRow = [...coeffs];
      const midRow = [null];
      const botRow = [coeffs[0]];
      for (let i = 1; i < coeffs.length; i++) {
        const prod = botRow[i - 1] * root;
        midRow.push(prod);
        botRow.push(topRow[i] + prod);
      }

      const qCoeffs = botRow.slice(0, -1);
      const rem = botRow[botRow.length - 1];

      const coeffsToStr = (arr) => {
        const d = arr.length - 1;
        const pieces = [];
        arr.forEach((c, idx) => {
          const e = d - idx;
          if (c === 0) return;
          const sign = pieces.length === 0 ? (c < 0 ? '-' : '') : c < 0 ? '-' : '+';
          const absC = Math.abs(c);
          const cPart = e === 0 || absC !== 1 ? `${absC}` : '';
          const xPart = e === 0 ? '' : e === 1 ? 'x' : `x^${e}`;
          pieces.push(`${sign}${cPart}${xPart}`);
        });
        return pieces.join('') || '0';
      };

      const dividendStr = coeffsToStr(coeffs);
      const divisorStr = root > 0 ? `x-${root}` : `x+${Math.abs(root)}`;
      const qStr = coeffsToStr(qCoeffs);
      const ans =
        rem === 0
          ? qStr
          : rem > 0
          ? `${qStr}+${rem}/(${divisorStr})`
          : `${qStr}-${Math.abs(rem)}/(${divisorStr})`;

      return {
        skillId,
        type: 'single_input',
        prompt: `Use synthetic division to divide (${dividendStr}) by (${divisorStr}). Express as q(x) + r/(${divisorStr}):`,
        placeholder: 'e.g. 4x^2+9x-2-5/(x+3)',
        answer: ans,
        checkMode: 'factored',
        visual: {
          kind: 'synthetic_grid',
          root,
          topRow,
          midRow,
          botRow,
          deg,
        },
        steps: [
          `Identify the zero of the divisor (${divisorStr}): c = ${root}.`,
          `Write all coefficients in descending order (using 0 for any missing powers): [${topRow.join(', ')}].`,
          `Bring down ${topRow[0]}, multiply by ${root}, add down each column to get bottom row: [${botRow.join(', ')}].`,
          `The last number (${rem}) is the remainder; the preceding numbers form q(x) = ${qStr}.`,
          `Final Result: **${ans}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 15. REMAINDER THEOREM LEVEL 1 (Q71-Q75)
    // ------------------------------------------------------------------------
    case 'rem_thm_1': {
      const deg = pick([2, 3, 4]);
      const c = randNonZero(-4, 4);
      const coeffs = [];
      for (let e = deg; e >= 0; e--) {
        coeffs.push(e === deg ? pick([1, 2, 3, 5]) : randInt(-5, 5));
      }
      // Compute f(c)
      let rem = 0;
      coeffs.forEach((coef, idx) => {
        const exp = deg - idx;
        rem += coef * Math.pow(c, exp);
      });

      const terms = coeffs
        .map((coef, idx) => ({ coeff: coef, exp: deg - idx }))
        .filter((t) => t.coeff !== 0);

      const divisorStr = c > 0 ? `x - ${c}` : `x + ${Math.abs(c)}`;

      return {
        skillId,
        type: 'single_input',
        prompt: `What is the remainder when f(x) is divided by (${divisorStr})?`,
        terms,
        prefix: 'f(x) = ',
        placeholder: 'Enter integer remainder',
        answer: String(rem),
        checkMode: 'exact',
        visual: {
          kind: 'remainder_eval',
          terms,
          c,
          rem,
        },
        steps: [
          `By the Remainder Theorem, the remainder when f(x) is divided by (${divisorStr}) equals f(${c}).`,
          `Substitute x = ${c} into f(x) and evaluate each power.`,
          `f(${c}) = **${rem}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 16. REMAINDER / FACTOR THEOREM LEVEL 2 (Q76-Q80)
    // ------------------------------------------------------------------------
    case 'rem_fac_thm_2': {
      // f(x) = a*x^3 + b*x^2 + k*x + d or a*x^2 + b*x + k
      const isFactor = Math.random() < 0.5;
      const c = pick([-2, -1, 1, 2, 3]);
      const a = pick([1, 2, 3]);
      const b = randNonZero(-6, 6);
      const k = randNonZero(-9, 9);
      const rem = isFactor ? 0 : randNonZero(-15, 25);

      // a*c^3 + b*c^2 + k*c + d = rem  => d = rem - (a*c^3 + b*c^2 + k*c)
      const d = rem - (a * c ** 3 + b * c ** 2 + k * c);
      const divisorStr = c > 0 ? `x - ${c}` : `x + ${Math.abs(c)}`;

      const prompt = isFactor
        ? `Given f(x) = ${a}x^3 + ${b}x^2 + kx + ${d} and (${divisorStr}) is a factor of f(x), find the value of k:`.replace(/\+\s*-/g, '- ')
        : `Given f(x) = ${a}x^3 + ${b}x^2 + kx + ${d}, and the remainder when divided by (${divisorStr}) is ${rem}, find k:`.replace(/\+\s*-/g, '- ');

      return {
        skillId,
        type: 'single_input',
        prompt,
        placeholder: 'Enter value of k',
        answer: String(k),
        checkMode: 'exact',
        visual: {
          kind: 'solve_k_box',
          c,
          rem,
          lhsEvaluated: `${a * c ** 3 + b * c ** 2 + d} + (${c})k`,
          k,
        },
        steps: [
          isFactor
            ? `Since (${divisorStr}) is a factor, the Factor Theorem states f(${c}) = 0.`
            : `By the Remainder Theorem, f(${c}) = ${rem}.`,
          `Substitute x = ${c}: ${a}(${c})^3 + ${b}(${c})^2 + k(${c}) + ${d} = ${rem}.`.replace(/\+\s*-/g, '- '),
          `Simplify: ${a * c ** 3 + b * c ** 2 + d} + ${c}k = ${rem}.`.replace(/\+\s*-/g, '- '),
          `Solve for k: ${c}k = ${rem - (a * c ** 3 + b * c ** 2 + d)}  ⇒  **k = ${k}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 17. FACTOR THEOREM (Q81-Q85)
    // ------------------------------------------------------------------------
    case 'factor_thm': {
      // Choose 3 roots r1, r2, r3 -> f(x) = (x - r1)(x - r2)(x - r3)
      const roots = [];
      while (roots.length < 3) {
        const r = randNonZero(-7, 7);
        if (!roots.includes(r)) roots.push(r);
      }
      const [r1, r2, r3] = roots;
      const b = -(r1 + r2 + r3);
      const c = r1 * r2 + r1 * r3 + r2 * r3;
      const d = -(r1 * r2 * r3);

      const terms = [
        { coeff: 1, exp: 3 },
        { coeff: b, exp: 2 },
        { coeff: c, exp: 1 },
        { coeff: d, exp: 0 },
      ];

      const validFactor = r1 > 0 ? `(x - ${r1})` : `(x + ${Math.abs(r1)})`;
      const distractors = [];
      while (distractors.length < 3) {
        const fakeR = randNonZero(-8, 8);
        if (!roots.includes(fakeR)) {
          const str = fakeR > 0 ? `(x - ${fakeR})` : `(x + ${Math.abs(fakeR)})`;
          if (!distractors.includes(str)) distractors.push(str);
        }
      }

      const choices = shuffle([validFactor, ...distractors]);

      return {
        skillId,
        type: 'multiple_choice',
        prompt: 'Which of the following binomials is a factor of f(x)?',
        terms,
        prefix: 'f(x) = ',
        choices,
        answer: validFactor,
        visual: {
          kind: 'factor_thm_table',
          choices,
          validFactor,
          terms,
        },
        steps: [
          `By the Factor Theorem, (x - c) is a factor of f(x) if and only if f(c) = 0.`,
          `Test each candidate zero: for ${validFactor}, c = ${r1}.`,
          `f(${r1}) = (${r1})^3 + ${b}(${r1})^2 + ${c}(${r1}) + ${d} = 0.`.replace(/\+\s*-/g, '- '),
          `Therefore, **${validFactor}** is a factor of f(x).`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 18-19. SYNTHETIC DIVISION TO FIND ZEROS (LEV 1 & 2) (Q86-Q95)
    // ------------------------------------------------------------------------
    case 'synth_zeros_1':
    case 'synth_zeros_2': {
      const a = skillId === 'synth_zeros_2' ? pick([2, 3]) : 1;
      const r1 = randNonZero(-6, 6);
      const r2 = randNonZero(-6, 6);
      // Third root might be fractional if a > 1: (a*x - p)
      const p = a === 1 ? randNonZero(-6, 6) : pick([-5, -4, -2, -1, 1, 2, 4, 5].filter((v) => v % a !== 0));
      const r3 = p / a;

      // Expand (x - r1)(x - r2)(a*x - p)
      // (x^2 - (r1+r2)x + r1*r2)*(a*x - p)
      const q2 = a;
      const q1 = -a * (r1 + r2) - p;
      const q0 = a * r1 * r2 + p * (r1 + r2);
      const c0 = -p * r1 * r2;

      const coeffs = [q2, q1, q0, c0];
      const terms = [
        { coeff: q2, exp: 3 },
        { coeff: q1, exp: 2 },
        { coeff: q0, exp: 1 },
        { coeff: c0, exp: 0 },
      ];

      // Synthetic division with r1
      const topRow = coeffs;
      const midRow = [null];
      const botRow = [coeffs[0]];
      for (let i = 1; i < coeffs.length; i++) {
        const prod = botRow[i - 1] * r1;
        midRow.push(prod);
        botRow.push(topRow[i] + prod);
      }

      const divisorStr = r1 > 0 ? `x - ${r1}` : `x + ${Math.abs(r1)}`;
      const zList = [r1, r2, r3];
      const formattedZeros = [...new Set([String(r1), String(r2), formatFrac(p, a)])];

      return {
        skillId,
        type: 'single_input',
        prompt: `If f(x) has a factor of (${divisorStr}), find all zeros of f(x) algebraically (separate with commas):`,
        terms,
        prefix: 'f(x) = ',
        placeholder: 'e.g. -4, -2, 5 or -1, -1/3, 4',
        answer: formattedZeros.join(', '),
        numericAnswers: zList,
        checkMode: 'list',
        visual: {
          kind: 'synthetic_grid',
          root: r1,
          topRow,
          midRow,
          botRow,
          deg: 3,
        },
        steps: [
          `Use synthetic division with c = ${r1} to depress the cubic into a quadratic.`,
          `The quotient coefficients are [${botRow[0]}, ${botRow[1]}, ${botRow[2]}], giving ${botRow[0]}x^2 + ${botRow[1]}x + ${botRow[2]} = 0.`.replace(/\+\s*-/g, '- '),
          `Factor the quadratic into (x - ${r2})(${a === 1 ? '' : a}x - ${p}) = 0.`.replace(/-\s*-/g, '+ '),
          `All zeros of f(x): **${formattedZeros.join(', ')}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 20. FINDING MAX/MIN VALUES WITH TECHNOLOGY (Q31-Q35)
    // ------------------------------------------------------------------------
    case 'max_min_tech': {
      const isMax = Math.random() < 0.65;
      const a = isMax ? -Number((randInt(6, 22) / 10).toFixed(1)) : Number((randInt(6, 22) / 10).toFixed(1));
      const b = Number((randInt(-280, 280) / 10).toFixed(1));
      const c = Number((randInt(-950, 950) / 10).toFixed(1));

      const vx = -b / (2 * a);
      const vy = a * vx * vx + b * vx + c;
      const vyRounded = Number(vy.toFixed(2));
      const vxRounded = Number(vx.toFixed(2));

      const terms = [
        { coeff: a, exp: 2 },
        { coeff: b, exp: 1 },
        { coeff: c, exp: 0 },
      ];

      return {
        skillId,
        type: 'single_input',
        prompt: `Find the ${isMax ? 'maximum' : 'minimum'} value of the function to the nearest hundredth:`,
        terms,
        prefix: 'f(x) = ',
        placeholder: 'e.g. 5.38',
        answer: vyRounded.toFixed(2),
        numericAnswers: [vyRounded],
        checkMode: 'list',
        visual: {
          kind: 'tech_graph',
          fn: (x) => a * x * x + b * x + c,
          extrema: [{ x: vxRounded, y: vyRounded, label: isMax ? 'Max' : 'Min' }],
          xRange: [Math.floor(vx - 6), Math.ceil(vx + 6)],
          yRange: isMax
            ? [Math.floor(vy - 30), Math.ceil(vy + 15)]
            : [Math.floor(vy - 15), Math.ceil(vy + 30)],
        },
        steps: [
          `Since a = ${a} (${a < 0 ? 'negative, opens downward' : 'positive, opens upward'}), the vertex gives the ${isMax ? 'maximum' : 'minimum'} value.`,
          `Vertex x-coordinate: x = -b / (2a) = -(${b}) / (2 · ${a}) ≈ ${vxRounded}.`,
          `Evaluate f(${vxRounded}) = ${a}(${vxRounded})^2 + ${b}(${vxRounded}) + ${c} ≈ **${vyRounded.toFixed(2)}**.`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 21. DETERMINE NUMBER OF X-INTERCEPTS (Q101-Q105)
    // ------------------------------------------------------------------------
    case 'num_x_int': {
      // Build product of factors: real linear (1), real quadratic with + roots (2), irreducible quadratic x^2+k (0)
      const factorPool = [
        { text: `(x - ${randInt(1, 9)})`, realRoots: 1 },
        { text: `(${pick([2, 3, 4])}x + ${pick([1, 3, 5])})^2`, realRoots: 1 },
        { text: `(x^2 - ${pick([2, 3, 5, 7])})`, realRoots: 2 },
        { text: `(x^2 + ${pick([1, 4, 9])})`, realRoots: 0 },
      ];
      const chosen = shuffle(factorPool).slice(0, pick([2, 3]));
      const lead = pick([-2, -1, 2, 4]);
      const leadStr = lead === 1 ? '' : lead === -1 ? '-' : `${lead}`;
      const exprText = `f(x) = ${leadStr}${chosen.map((f) => f.text).join('')}`;
      const totalReal = chosen.reduce((acc, f) => acc + f.realRoots, 0);

      return {
        skillId,
        type: 'single_input',
        prompt: 'How many distinct real x-intercepts would the function shown below have?',
        customPromptMath: exprText,
        placeholder: 'Enter whole number (e.g. 3)',
        answer: String(totalReal),
        checkMode: 'exact',
        visual: {
          kind: 'factor_root_breakdown',
          chosen,
          totalReal,
        },
        steps: chosen.map((f) => `Factor ${f.text} contributes ${f.realRoots} distinct real x-intercept(s).`).concat([
          `Total distinct real x-intercepts: **${totalReal}**`,
        ]),
      };
    }

    // ------------------------------------------------------------------------
    // 22. FINDING X-INTERCEPTS IN UNFACTORED FORM (Q106-Q110)
    // ------------------------------------------------------------------------
    case 'find_x_int_unfactored': {
      // GCF * (x - r1) * (x - r2)
      const g = pick([-4, -3, 2, 3, 5]);
      const p = pick([2, 3, 4]);
      let r1 = randNonZero(-6, 6);
      let r2 = randNonZero(-6, 6);
      while (r2 === r1) r2 = randNonZero(-6, 6);

      // g * x^p * (x^2 - (r1+r2)x + r1*r2)
      const cHigh = g;
      const cMid = -g * (r1 + r2);
      const cLow = g * r1 * r2;

      const terms = [
        { coeff: cHigh, exp: p + 2 },
        { coeff: cMid, exp: p + 1 },
        { coeff: cLow, exp: p },
      ];

      const zeros = [0, r1, r2].sort((a, b) => a - b);

      return {
        skillId,
        type: 'single_input',
        prompt: 'Factor to find all x-intercepts of the function (enter x-values separated by commas):',
        terms,
        prefix: 'f(x) = ',
        placeholder: 'e.g. -9, -1, 0',
        answer: zeros.join(', '),
        numericAnswers: zeros,
        checkMode: 'list',
        visual: {
          kind: 'poly_graph',
          fn: (x) => g * Math.pow(x, p) * (x - r1) * (x - r2),
          roots: [
            { x: 0, mult: p },
            { x: r1, mult: 1 },
            { x: r2, mult: 1 },
          ],
          yInt: 0,
          xRange: [-10, 10],
          yRange: [-150, 150],
        },
        steps: [
          `Set f(x) = 0 and factor out the GCF ${g}x^${p}: ${g}x^${p}(x^2 + ${-(r1 + r2)}x + ${r1 * r2}) = 0.`.replace(/\+\s*-/g, '- '),
          `Factor the quadratic into (x - ${r1})(x - ${r2}) = 0.`.replace(/-\s*-/g, '+ '),
          `Set each factor equal to zero: x = 0, x = ${r1}, x = ${r2}.`,
          `x-intercepts: **${zeros.join(', ')}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 23. WRITE POLYNOMIAL FUNCTION FROM GRAPH (Q111-Q115)
    // ------------------------------------------------------------------------
    case 'write_func_graph': {
      // Pick one cross root r1 and one bounce root r2, and clean integer y-intercept!
      const configs = [
        { r1: -6, m1: 1, r2: -2, m2: 2, a: -1, yInt: -24 },
        { r1: 5, m1: 1, r2: -4, m2: 2, a: 2.5, yInt: -200 },
        { r1: -1, m1: 1, r2: 2, m2: 2, a: -5, yInt: -20 },
        { r1: -4, m1: 1, r2: 5, m2: 2, a: -1.5, yInt: -150 },
        { r1: -2, m1: 2, r2: 5, m2: 1, a: -2, yInt: 40 },
        { r1: 3, m1: 1, r2: -2, m2: 2, a: 2, yInt: -24 },
      ];
      const cfg = pick(configs);
      const { r1, m1, r2, m2, a, yInt } = cfg;

      const f1 = `${r1 > 0 ? `(x-${r1})` : `(x+${Math.abs(r1)})`}${m1 > 1 ? `^${m1}` : ''}`;
      const f2 = `${r2 > 0 ? `(x-${r2})` : `(x+${Math.abs(r2)})`}${m2 > 1 ? `^${m2}` : ''}`;
      const aStr = a === 1 ? '' : a === -1 ? '-' : String(a);
      const ans = `${aStr}${f1}${f2}`;

      const fn = (x) => a * Math.pow(x - r1, m1) * Math.pow(x - r2, m2);
      const maxAbsY = Math.max(Math.abs(yInt) * 1.5, 60);
      const yLim = Math.ceil(maxAbsY / 50) * 50;

      return {
        skillId,
        type: 'single_input',
        prompt: 'Write a polynomial function f(x) in factored form that matches the graph below:',
        placeholder: 'e.g. -5(x+1)(x-2)^2',
        answer: ans,
        checkMode: 'factored',
        visual: {
          kind: 'poly_graph',
          fn,
          roots: [
            { x: r1, mult: m1 },
            { x: r2, mult: m2 },
          ],
          yInt,
          showYIntDot: true,
          xRange: [-10, 10],
          yRange: [-yLim, yLim],
        },
        steps: [
          `Identify x-intercepts and multiplicities from the graph:`,
          `• x = ${r1} (${m1 === 2 ? 'touches/bounces → even multiplicity 2' : 'crosses straight through → multiplicity 1'})`,
          `• x = ${r2} (${m2 === 2 ? 'touches/bounces → even multiplicity 2' : 'crosses straight through → multiplicity 1'})`,
          `Write template: f(x) = a${f1}${f2}.`,
          `Plug in the y-intercept (0, ${yInt}): ${yInt} = a(${-r1})^${m1}(${-r2})^${m2}  ⇒  a = ${a}.`,
          `Function: **f(x) = ${ans}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 24. GRAPH FACTORED POLYNOMIAL FROM ROOTS (Q116-Q120)
    // ------------------------------------------------------------------------
    case 'graph_factored_roots': {
      const presets = [
        {
          expr: 'f(x) = (x + 1)^2(x - 1)(x - 3)^2',
          fn: (x) => (x + 1) ** 2 * (x - 1) * (x - 3) ** 2,
          roots: [
            { x: -1, mult: 2 },
            { x: 1, mult: 1 },
            { x: 3, mult: 2 },
          ],
          yInt: -9,
          yRange: [-20, 20],
        },
        {
          expr: 'f(x) = (x + 6)(x + 2)^2(x - 1)',
          fn: (x) => (x + 6) * (x + 2) ** 2 * (x - 1),
          roots: [
            { x: -6, mult: 1 },
            { x: -2, mult: 2 },
            { x: 1, mult: 1 },
          ],
          yInt: -24,
          yRange: [-100, 100],
        },
        {
          expr: 'f(x) = -(x + 1)^2(x - 2)^2(3x - 12)',
          fn: (x) => -((x + 1) ** 2) * (x - 2) ** 2 * (3 * x - 12),
          roots: [
            { x: -1, mult: 2 },
            { x: 2, mult: 2 },
            { x: 4, mult: 1 },
          ],
          yInt: 48,
          yRange: [-100, 100],
        },
        {
          expr: 'f(x) = (x + 1)(x - 2)^2(x - 4)(x - 6)',
          fn: (x) => (x + 1) * (x - 2) ** 2 * (x - 4) * (x - 6),
          roots: [
            { x: -1, mult: 1 },
            { x: 2, mult: 2 },
            { x: 4, mult: 1 },
            { x: 6, mult: 1 },
          ],
          yInt: 96,
          yRange: [-200, 200],
        },
      ];
      const item = pick(presets);
      const yIntActual = item.yInt;

      return {
        skillId,
        type: 'interactive_graph_check',
        prompt: 'Analyze the factored polynomial to determine its y-intercept and end behavior, then verify on the interactive graph:',
        customPromptMath: item.expr,
        yIntAnswer: String(yIntActual),
        endRightAnswer: item.fn(20) > 0 ? '+∞' : '-∞',
        visual: {
          kind: 'poly_graph',
          fn: item.fn,
          roots: item.roots,
          yInt: yIntActual,
          showYIntDot: true,
          xRange: [-10, 10],
          yRange: item.yRange,
          interactiveReveal: true,
        },
        steps: [
          `Find x-intercepts from each factor: ${item.roots.map((r) => `x = ${r.x} (mult. ${r.mult} → ${r.mult % 2 === 0 ? 'bounces' : 'crosses'})`).join(', ')}.`,
          `Calculate y-intercept by plugging x = 0: f(0) = **${yIntActual}**.`,
          `As x → +∞, f(x) → **${item.fn(20) > 0 ? '+∞' : '-∞'}**.`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 25. GRAPH POLYNOMIALS AND STATE FACTORS (Q121-Q125)
    // ------------------------------------------------------------------------
    case 'graph_state_factors': {
      // Choose 3 or 4 distinct integer roots so expanded form is clean
      const r1 = pick([-6, -5, -4, -3]);
      const r2 = pick([-2, -1, 1, 2]);
      const r3 = pick([3, 4, 5, 6]);
      // (x - r1)(x - r2)(x - r3)
      const b = -(r1 + r2 + r3);
      const c = r1 * r2 + r1 * r3 + r2 * r3;
      const d = -(r1 * r2 * r3);

      const terms = [
        { coeff: 1, exp: 3 },
        { coeff: b, exp: 2 },
        { coeff: c, exp: 1 },
        { coeff: d, exp: 0 },
      ];

      const fmtF = (r) => (r > 0 ? `(x-${r})` : `(x+${Math.abs(r)})`);
      const ans = `${fmtF(r1)}${fmtF(r2)}${fmtF(r3)}`;

      return {
        skillId,
        type: 'single_input',
        prompt: 'Use the graph/table of points to find the real zeros and write the polynomial in factored form:',
        terms,
        prefix: 'f(x) = ',
        placeholder: 'e.g. (x+6)(x-2)(x-4)',
        answer: ans,
        checkMode: 'factored',
        visual: {
          kind: 'poly_graph',
          fn: (x) => (x - r1) * (x - r2) * (x - r3),
          roots: [
            { x: r1, mult: 1 },
            { x: r2, mult: 1 },
            { x: r3, mult: 1 },
          ],
          yInt: d,
          showYIntDot: true,
          xRange: [-10, 10],
          yRange: [-150, 150],
        },
        steps: [
          `Inspect the graph (or table of values where y = 0) to locate the x-intercepts: x = ${r1}, ${r2}, and ${r3}.`,
          `Convert each zero r into a linear factor (x - r): ${fmtF(r1)}, ${fmtF(r2)}, and ${fmtF(r3)}.`,
          `Since the leading coefficient is 1, f(x) = **${ans}**.`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 26. INCREASING VS. POSITIVE GRAPHICALLY (Q126-Q130)
    // ------------------------------------------------------------------------
    case 'inc_vs_pos': {
      // Construct a clean cubic/quartic with labeled points a, b, c, d, e
      // f(x) = 0.15 * (x + 4) * (x - 1) * (x - 5)
      const fn = (x) => 0.18 * (x + 4) * (x - 1) * (x - 5);
      // Roots: -4, 1, 5. Local max near x = -1.87 (y ≈ 3.8), local min near x = 3.2 (y ≈ -2.85)
      const pts = [
        { id: 'a', x: -4, y: 0 },
        { id: 'b', x: -1.87, y: fn(-1.87) },
        { id: 'c', x: 1, y: 0 },
        { id: 'd', x: 3.2, y: fn(3.2) },
        { id: 'e', x: 5, y: 0 },
      ];
      const intervals = [
        {
          from: 'a',
          to: 'b',
          x1: -4,
          x2: -1.87,
          ans: 'It is positive and increasing',
          reason: 'The curve lies ABOVE the x-axis (y > 0) and rises from left to right.',
        },
        {
          from: 'b',
          to: 'c',
          x1: -1.87,
          x2: 1,
          ans: 'It is positive and decreasing',
          reason: 'The curve lies ABOVE the x-axis (y > 0) and falls from left to right.',
        },
        {
          from: 'c',
          to: 'd',
          x1: 1,
          x2: 3.2,
          ans: 'It is negative and decreasing',
          reason: 'The curve lies BELOW the x-axis (y < 0) and falls from left to right.',
        },
        {
          from: 'd',
          to: 'e',
          x1: 3.2,
          x2: 5,
          ans: 'It is negative and increasing',
          reason: 'The curve lies BELOW the x-axis (y < 0) and rises from left to right.',
        },
      ];
      const chosen = pick(intervals);
      const choices = [
        'It is positive and increasing',
        'It is positive and decreasing',
        'It is negative and increasing',
        'It is negative and decreasing',
      ];

      return {
        skillId,
        type: 'multiple_choice',
        prompt: `The function f(x) is graphed below. What is true about the graph on the interval from point ${chosen.from} to point ${chosen.to}?`,
        choices,
        answer: chosen.ans,
        visual: {
          kind: 'poly_graph',
          fn,
          labeledPoints: pts,
          highlightInterval: [chosen.x1, chosen.x2],
          xRange: [-7, 8],
          yRange: [-6, 6],
        },
        steps: [
          `Sign (Positive vs. Negative): Check whether the highlighted segment is above (y > 0) or below (y < 0) the x-axis.`,
          `Behavior (Increasing vs. Decreasing): Trace from point ${chosen.from} to point ${chosen.to} (left to right) to see if y-values go up or down.`,
          chosen.reason,
          `Correct Statement: **${chosen.ans}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 27. EVEN AND ODD DEGREE FROM A GRAPH (Q131-Q135)
    // ------------------------------------------------------------------------
    case 'even_odd_graph': {
      const variants = [
        {
          fn: (x) => 0.15 * x ** 4 - 1.5 * x ** 2 + 2,
          yRange: [-5, 10],
          symType: 'y-axis',
          ans: 'f(x) has an even degree and is an even function',
          explain: 'Both ends go up (same direction → even degree), and the graph is symmetric across the y-axis (f(-x) = f(x) → even function).',
        },
        {
          fn: (x) => 0.12 * (x + 4) * (x + 1) * (x - 2) * (x - 3),
          yRange: [-10, 10],
          symType: 'none',
          ans: 'f(x) has an even degree, but is not an even function',
          explain: 'Both ends go in the same direction (even degree), but it is NOT symmetric across the y-axis.',
        },
        {
          fn: (x) => 0.15 * x ** 3 - 2.2 * x,
          yRange: [-8, 8],
          symType: 'origin',
          ans: 'f(x) has an odd degree and is an odd function',
          explain: 'Ends go in opposite directions (odd degree), and rotating 180° around the origin maps the graph onto itself (f(-x) = -f(x) → odd function).',
        },
        {
          fn: (x) => -0.12 * (x + 5) * (x + 2) * (x - 1) - 1,
          yRange: [-10, 10],
          symType: 'none',
          ans: 'f(x) has an odd degree, but is not an odd function',
          explain: 'Ends go in opposite directions (odd degree), but the graph does not have 180° rotational symmetry about the origin (f(0) ≠ 0).',
        },
      ];
      const v = pick(variants);
      const choices = [
        'f(x) has an even degree, but is not an even function',
        'f(x) has an even degree and is an even function',
        'f(x) has an odd degree, but is not an odd function',
        'f(x) has an odd degree and is an odd function',
      ];

      return {
        skillId,
        type: 'multiple_choice',
        prompt: 'Determine whether the degree of the graphed polynomial is even or odd and whether the function itself is even or odd:',
        choices,
        answer: v.ans,
        visual: {
          kind: 'poly_graph',
          fn: v.fn,
          symmetryOverlay: v.symType,
          xRange: [-8, 8],
          yRange: v.yRange,
        },
        steps: [
          `Check End Behavior for Degree Parity: Same end directions = Even degree; Opposite end directions = Odd degree.`,
          `Check Symmetry for Function Parity: y-axis reflection = Even function; 180° origin rotation = Odd function.`,
          v.explain,
          `Answer: **${v.ans}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 28. END BEHAVIOR GRAPHICALLY (Q136-Q140)
    // ------------------------------------------------------------------------
    case 'end_behav_graph': {
      const configs = [
        {
          fn: (x) => 0.1 * (x + 4) * (x + 1) * (x - 2) * (x - 4),
          left: '∞',
          right: '∞',
          desc: 'Even degree, positive leading coefficient (both ends rise).',
        },
        {
          fn: (x) => -0.1 * (x + 4) * (x + 1) * (x - 2) * (x - 4),
          left: '-∞',
          right: '-∞',
          desc: 'Even degree, negative leading coefficient (both ends fall).',
        },
        {
          fn: (x) => 0.15 * (x + 4) * (x - 1) * (x - 4),
          left: '-∞',
          right: '∞',
          desc: 'Odd degree, positive leading coefficient (falls left, rises right).',
        },
        {
          fn: (x) => -0.15 * (x + 4) * (x - 1) * (x - 4),
          left: '∞',
          right: '-∞',
          desc: 'Odd degree, negative leading coefficient (rises left, falls right).',
        },
      ];
      const cfg = pick(configs);
      const makeLabel = (l, r) => `as x → -∞, y → ${l} and as x → ∞, y → ${r}`;
      const ans = makeLabel(cfg.left, cfg.right);
      const choices = [
        makeLabel('∞', '∞'),
        makeLabel('-∞', '-∞'),
        makeLabel('-∞', '∞'),
        makeLabel('∞', '-∞'),
      ];

      return {
        skillId,
        type: 'multiple_choice',
        prompt: 'The graph of y = f(x) is shown below. What is the end behavior of f(x)?',
        choices,
        answer: ans,
        visual: {
          kind: 'poly_graph',
          fn: cfg.fn,
          showEndArrows: true,
          xRange: [-7, 7],
          yRange: [-15, 15],
        },
        steps: [
          `Trace the far-left arrow (as x → -∞): the graph heads toward y → ${cfg.left}.`,
          `Trace the far-right arrow (as x → ∞): the graph heads toward y → ${cfg.right}.`,
          cfg.desc,
          `Correct End Behavior: **${ans}**`,
        ],
      };
    }

    // ------------------------------------------------------------------------
    // 29. END BEHAVIOR ALGEBRAICALLY (Q141-Q145)
    // ------------------------------------------------------------------------
    case 'end_behav_alg':
    default: {
      const deg = pick([3, 4, 5, 6]);
      const leadC = pick([-8, -3, -2, -1, 1, 2, 5, 8]);
      const otherExps = shuffle([0, 1, 2, 3, 4, 5].filter((e) => e < deg)).slice(0, 4);
      const allExps = shuffle([deg, ...otherExps]);
      const terms = allExps.map((e) => ({
        exp: e,
        coeff: e === deg ? leadC : randNonZero(-250, 250),
      }));

      const isEven = deg % 2 === 0;
      const isPos = leadC > 0;
      const left = isEven ? (isPos ? '∞' : '-∞') : isPos ? '-∞' : '∞';
      const right = isPos ? '∞' : '-∞';

      const makeLabel = (l, r) => `as x → -∞, f(x) → ${l} and as x → ∞, f(x) → ${r}`;
      const ans = makeLabel(left, right);
      const choices = [
        makeLabel('∞', '∞'),
        makeLabel('-∞', '-∞'),
        makeLabel('-∞', '∞'),
        makeLabel('∞', '-∞'),
      ];

      const leadStr = `${leadC === 1 ? '' : leadC === -1 ? '-' : leadC}x^${deg}`;

      return {
        skillId,
        type: 'multiple_choice',
        prompt: 'The function f(x) is defined below (in scrambled term order). What is the end behavior of f(x)?',
        terms,
        prefix: 'f(x) = ',
        choices,
        answer: ans,
        visual: {
          kind: 'leading_term_test',
          deg,
          leadC,
          left,
          right,
        },
        steps: [
          `Scan all terms to locate the highest exponent: the leading term is **${leadStr}**.`,
          `Degree = ${deg} (**${isEven ? 'Even' : 'Odd'}**), Leading Coefficient = ${leadC} (**${isPos ? 'Positive' : 'Negative'}**).`,
          `By the Leading Term Test: ${ans}.`,
        ],
      };
    }
  }
}

// ============================================================================
// INTERACTIVE SVG VISUALIZERS FOR EVERY CONCEPT
// ============================================================================

function InteractivePolyGraph({ visual, showSolution }) {
  const {
    fn,
    roots = [],
    yInt,
    showYIntDot = false,
    xRange = [-10, 10],
    yRange = [-100, 100],
    extrema = [],
    labeledPoints = [],
    highlightInterval = null,
    symmetryOverlay = null,
    showEndArrows = false,
    interactiveReveal = false,
  } = visual;

  const svgRef = useRef(null);
  const [hoverCoord, setHoverCoord] = useState(null);

  const width = 520;
  const height = 340;
  const pad = 38;

  const [xMin, xMax] = xRange;
  const [yMin, yMax] = yRange;

  const toPxX = (x) => pad + ((x - xMin) / (xMax - xMin)) * (width - 2 * pad);
  const toPxY = (y) => height - pad - ((y - yMin) / (yMax - yMin)) * (height - 2 * pad);
  const toMathX = (px) => xMin + ((px - pad) / (width - 2 * pad)) * (xMax - xMin);

  // Build SVG path
  const pathData = useMemo(() => {
    const steps = 260;
    let d = '';
    let penDown = false;
    for (let i = 0; i <= steps; i++) {
      const x = xMin + (i / steps) * (xMax - xMin);
      const y = fn(x);
      if (Number.isFinite(y) && y >= yMin - (yMax - yMin) * 0.25 && y <= yMax + (yMax - yMin) * 0.25) {
        const px = toPxX(x);
        const py = Math.max(pad - 12, Math.min(height - pad + 12, toPxY(y)));
        d += `${penDown ? 'L' : 'M'} ${px.toFixed(1)} ${py.toFixed(1)} `;
        penDown = true;
      } else {
        penDown = false;
      }
    }
    return d;
  }, [fn, xMin, xMax, yMin, yMax]);

  // Highlight interval path
  const highlightPath = useMemo(() => {
    if (!highlightInterval) return '';
    const [hx1, hx2] = highlightInterval;
    const steps = 80;
    let d = '';
    for (let i = 0; i <= steps; i++) {
      const x = hx1 + (i / steps) * (hx2 - hx1);
      const y = fn(x);
      const px = toPxX(x);
      const py = toPxY(y);
      d += `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)} `;
    }
    return d;
  }, [highlightInterval, fn]);

  // Grid ticks
  const xTicks = useMemo(() => {
    const span = xMax - xMin;
    const step = span <= 16 ? 1 : 2;
    const arr = [];
    for (let x = Math.ceil(xMin / step) * step; x <= xMax; x += step) {
      if (x !== 0) arr.push(x);
    }
    return arr;
  }, [xMin, xMax]);

  const yTicks = useMemo(() => {
    const span = yMax - yMin;
    const rawStep = span / 8;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const niceSteps = [1, 2, 2.5, 5, 10];
    const step = niceSteps.find((s) => s * mag >= rawStep) * mag || 10;
    const arr = [];
    for (let y = Math.ceil(yMin / step) * step; y <= yMax; y += step) {
      if (Math.abs(y) > 1e-6) arr.push(Number(y.toFixed(2)));
    }
    return arr;
  }, [yMin, yMax]);

  const handleMouseMove = (e) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = width / rect.width;
    const px = (e.clientX - rect.left) * scaleX;
    const mx = Math.max(xMin, Math.min(xMax, toMathX(px)));
    const my = fn(mx);
    setHoverCoord({ x: mx, y: my });
  };

  const zeroX = toPxX(0);
  const zeroY = toPxY(0);
  const hideCurveInitially = interactiveReveal && !showSolution;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
      <div className="flex items-center justify-between mb-2 px-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-indigo-600" />
          Interactive Coordinate Plane (Hover to Trace)
        </span>
        {hoverCoord && !hideCurveInitially ? (
          <span className="text-xs font-mono bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-200">
            x = {hoverCoord.x.toFixed(2)}, y = {hoverCoord.y.toFixed(2)}
          </span>
        ) : (
          <span className="text-xs text-slate-400">Move cursor over graph</span>
        )}
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverCoord(null)}
        className="w-full h-auto rounded-lg bg-slate-50 border border-slate-200 cursor-crosshair select-none"
      >
        {/* Grid lines */}
        {xTicks.map((x) => (
          <g key={`x-${x}`}>
            <line
              x1={toPxX(x)}
              y1={pad}
              x2={toPxX(x)}
              y2={height - pad}
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            {zeroY >= pad && zeroY <= height - pad && (
              <text
                x={toPxX(x)}
                y={Math.min(height - pad + 14, Math.max(pad + 12, zeroY + 14))}
                textAnchor="middle"
                className="text-[10px] fill-slate-500 font-mono"
              >
                {x}
              </text>
            )}
          </g>
        ))}

        {yTicks.map((y) => (
          <g key={`y-${y}`}>
            <line
              x1={pad}
              y1={toPxY(y)}
              x2={width - pad}
              y2={toPxY(y)}
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            {zeroX >= pad && zeroX <= width - pad && (
              <text
                x={Math.max(pad - 6, Math.min(width - pad - 6, zeroX - 6))}
                y={toPxY(y) + 3}
                textAnchor="end"
                className="text-[10px] fill-slate-500 font-mono"
              >
                {y}
              </text>
            )}
          </g>
        ))}

        {/* Symmetry visual guides */}
        {symmetryOverlay === 'y-axis' && (
          <line
            x1={zeroX}
            y1={pad}
            x2={zeroX}
            y2={height - pad}
            stroke="#10b981"
            strokeWidth="3"
            strokeDasharray="6 4"
          />
        )}
        {symmetryOverlay === 'origin' && (
          <circle
            cx={zeroX}
            cy={zeroY}
            r="9"
            fill="none"
            stroke="#f59e0b"
            strokeWidth="2.5"
            strokeDasharray="3 2"
          />
        )}

        {/* Main Axes */}
        {zeroY >= pad && zeroY <= height - pad && (
          <line
            x1={pad - 8}
            y1={zeroY}
            x2={width - pad + 8}
            y2={zeroY}
            stroke="#334155"
            strokeWidth="2"
          />
        )}
        {zeroX >= pad && zeroX <= width - pad && (
          <line
            x1={zeroX}
            y1={pad - 8}
            x2={zeroX}
            y2={height - pad + 8}
            stroke="#334155"
            strokeWidth="2"
          />
        )}

        {/* Polynomial Curve */}
        {!hideCurveInitially ? (
          <path
            d={pathData}
            fill="none"
            stroke="#4f46e5"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        ) : (
          <text
            x={width / 2}
            y={height / 2}
            textAnchor="middle"
            className="text-xs fill-slate-400 font-medium"
          >
            Submit your values or click "Show Answer" to plot the full curve
          </text>
        )}

        {/* Highlighted Interval */}
        {highlightPath && (
          <path
            d={highlightPath}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
        )}

        {/* Roots / X-Intercepts */}
        {roots.map((r, i) => (
          <g key={`root-${i}`}>
            <circle
              cx={toPxX(r.x)}
              cy={zeroY}
              r="5"
              fill={r.mult % 2 === 0 ? '#ec4899' : '#10b981'}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            <text
              x={toPxX(r.x)}
              y={zeroY - 10}
              textAnchor="middle"
              className="text-[10px] font-bold fill-slate-700"
            >
              ({r.x}, 0){r.mult > 1 ? ` [m=${r.mult}]` : ''}
            </text>
          </g>
        ))}

        {/* Y-Intercept Dot */}
        {showYIntDot && typeof yInt === 'number' && yInt >= yMin && yInt <= yMax && (
          <g>
            <circle
              cx={zeroX}
              cy={toPxY(yInt)}
              r="5.5"
              fill="#0ea5e9"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            <text
              x={zeroX + 8}
              y={toPxY(yInt) + 4}
              className="text-[11px] font-bold fill-sky-700 font-mono"
            >
              (0, {yInt})
            </text>
          </g>
        )}

        {/* Extrema Markers */}
        {extrema.map((ex, i) => (
          <g key={`ext-${i}`}>
            <circle
              cx={toPxX(ex.x)}
              cy={toPxY(ex.y)}
              r="5.5"
              fill="#e11d48"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            {showSolution && (
              <text
                x={toPxX(ex.x)}
                y={toPxY(ex.y) - 10}
                textAnchor="middle"
                className="text-[11px] font-bold fill-rose-700 font-mono"
              >
                {ex.label}: ({ex.x}, {ex.y})
              </text>
            )}
          </g>
        ))}

        {/* Labeled Points (a, b, c, d, e) */}
        {labeledPoints.map((pt) => (
          <g key={pt.id}>
            <circle
              cx={toPxX(pt.x)}
              cy={toPxY(pt.y)}
              r="4.5"
              fill="#0f172a"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            <text
              x={toPxX(pt.x) + 6}
              y={toPxY(pt.y) - 6}
              className="text-xs font-bold fill-slate-900 font-serif"
            >
              {pt.id}
            </text>
          </g>
        ))}

        {/* End Behavior Badges */}
        {showEndArrows && (
          <>
            <rect x="8" y="8" width="110" height="22" rx="4" fill="#eef2ff" stroke="#c7d2fe" />
            <text x="63" y="23" textAnchor="middle" className="text-[10px] font-semibold fill-indigo-700">
              Left: x → -∞
            </text>
            <rect x={width - 118} y="8" width="110" height="22" rx="4" fill="#eef2ff" stroke="#c7d2fe" />
            <text x={width - 63} y="23" textAnchor="middle" className="text-[10px] font-semibold fill-indigo-700">
              Right: x → +∞
            </text>
          </>
        )}

        {/* Interactive Hover Crosshair */}
        {hoverCoord && !hideCurveInitially && hoverCoord.y >= yMin && hoverCoord.y <= yMax && (
          <g>
            <line
              x1={toPxX(hoverCoord.x)}
              y1={pad}
              x2={toPxX(hoverCoord.x)}
              y2={height - pad}
              stroke="#6366f1"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              cx={toPxX(hoverCoord.x)}
              cy={toPxY(hoverCoord.y)}
              r="4.5"
              fill="#4f46e5"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          </g>
        )}
      </svg>

      {roots.length > 0 && (
        <div className="flex flex-wrap gap-3 mt-2 text-xs text-slate-600 px-1">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
            Odd Multiplicity (Crosses)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-pink-500 inline-block" />
            Even Multiplicity (Bounces)
          </span>
          {showYIntDot && (
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" />
              y-Intercept
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function VisualPanel({ problem, showSolution }) {
  const { visual } = problem;
  if (!visual) return null;

  if (visual.kind === 'poly_graph' || visual.kind === 'tech_graph') {
    return <InteractivePolyGraph visual={visual} showSolution={showSolution} />;
  }

  if (visual.kind === 'vocab_anatomy') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Term-by-Term Anatomy Breakdown
        </div>
        <div className="flex flex-wrap gap-2.5">
          {visual.terms.map((t, i) => {
            const isLead = t.exp === visual.deg;
            const isConst = t.exp === 0;
            return (
              <div
                key={i}
                className={`px-3.5 py-2.5 rounded-lg border text-center transition-all ${
                  isLead && showSolution
                    ? 'bg-indigo-50 border-indigo-300 ring-2 ring-indigo-200'
                    : isConst && showSolution
                    ? 'bg-emerald-50 border-emerald-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="text-lg font-serif font-semibold text-slate-800">
                  <PolyDisplay terms={[t]} />
                </div>
                <div className="text-[11px] font-medium text-slate-500 mt-1">
                  Degree: {t.exp}
                </div>
                {showSolution && isLead && (
                  <div className="text-[10px] font-bold uppercase text-indigo-700 mt-1">
                    Leading Term
                  </div>
                )}
                {showSolution && isConst && (
                  <div className="text-[10px] font-bold uppercase text-emerald-700 mt-1">
                    Constant Term
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (visual.kind === 'factor_blocks') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Structural Decomposition Pipeline
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {visual.stages.map((st, idx) => {
            const locked = idx > 0 && !showSolution;
            return (
              <div
                key={idx}
                className={`p-3 rounded-lg border ${
                  locked
                    ? 'bg-slate-50 border-dashed border-slate-200 text-slate-400'
                    : idx === visual.stages.length - 1
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                    : 'bg-indigo-50/50 border-indigo-200 text-slate-800'
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                  {st.title}
                </div>
                <div className="text-sm font-medium break-all">
                  {locked ? 'Hidden until revealed...' : <MathText text={st.expr} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (visual.kind === 'synthetic_grid') {
    const { root, topRow, midRow, botRow } = visual;
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Synthetic Division Grid
        </div>
        <div className="inline-flex items-start font-mono text-sm">
          {/* Divisor root box */}
          <div className="pr-3 py-1.5 border-r-2 border-b-2 border-slate-800 font-bold text-indigo-700 text-base">
            {root}
          </div>

          {/* Coefficients table */}
          <div className="pl-3">
            {/* Top row */}
            <div className="flex gap-6 py-1.5 text-slate-800 font-semibold">
              {topRow.map((val, i) => (
                <div key={i} className="w-10 text-center">
                  {val}
                </div>
              ))}
            </div>

            {/* Middle row */}
            <div className="flex gap-6 py-1.5 border-b-2 border-slate-800 text-sky-700">
              {midRow.map((val, i) => (
                <div key={i} className="w-10 text-center">
                  {i === 0 ? '↓' : showSolution ? val : '?'}
                </div>
              ))}
            </div>

            {/* Bottom row */}
            <div className="flex gap-6 py-2 font-bold">
              {botRow.map((val, i) => {
                const isRem = i === botRow.length - 1;
                return (
                  <div
                    key={i}
                    className={`w-10 text-center rounded ${
                      isRem
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'text-emerald-700'
                    }`}
                  >
                    {i === 0 || showSolution ? val : '?'}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (visual.kind === 'long_div_tableau') {
    const { divisorStr, dividendStr, quotientStr, remStr, stepsTableau } = visual;
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-x-auto">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Polynomial Long Division Tableau
        </div>
        <div className="font-serif text-sm space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 w-24 text-xs font-sans">Quotient:</span>
            <span className="font-bold text-emerald-700">
              {showSolution ? <MathText text={quotientStr} /> : '???'}
            </span>
          </div>
          <div className="flex items-center gap-2 border-t-2 border-slate-800 pt-1.5">
            <span className="font-semibold text-indigo-700 pr-2 border-r-2 border-slate-800">
              <MathText text={divisorStr} />
            </span>
            <span className="font-semibold text-slate-800">
              <MathText text={dividendStr} />
            </span>
          </div>
          {showSolution && (
            <div className="pl-12 pt-2 space-y-2 border-l border-dashed border-slate-300 text-xs font-mono">
              {stepsTableau.map((st, idx) => (
                <div key={idx} className="bg-slate-50 p-2 rounded border border-slate-200">
                  <div className="text-slate-500">
                    Step {idx + 1}: Multiply divisor by{' '}
                    <span className="font-bold text-indigo-700">
                      {st.qTerm}x^{st.qExp}
                    </span>{' '}
                    and subtract
                  </div>
                  <div className="text-slate-700 mt-1">
                    Remaining coefficients: [{st.remRow.join(', ')}]
                  </div>
                </div>
              ))}
              <div className="bg-amber-50 border border-amber-200 p-2 rounded text-amber-900 font-semibold">
                Final Remainder r(x) = <MathText text={remStr} />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (visual.kind === 'remainder_eval') {
    const { terms, c, rem } = visual;
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
          Remainder Theorem Substitution Visual
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <div className="px-3 py-2 bg-indigo-50 border border-indigo-200 rounded-lg font-medium text-indigo-900">
            Test Value: x = {c}
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400" />
          <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
            Evaluate f({c}) in <PolyDisplay terms={terms} />
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400" />
          <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg font-bold text-emerald-800">
            Remainder = {showSolution ? rem : '?'}
          </div>
        </div>
      </div>
    );
  }

  if (visual.kind === 'solve_k_box') {
    const { c, rem, lhsEvaluated, k } = visual;
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
          Equation Setup via Remainder / Factor Theorem
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm font-mono">
          <span className="px-3 py-1.5 bg-indigo-50 border border-indigo-200 rounded text-indigo-900">
            f({c}) = {rem}
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400" />
          <span className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded">
            {lhsEvaluated} = {rem}
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400" />
          <span className="px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded font-bold text-emerald-800">
            k = {showSolution ? k : '?'}
          </span>
        </div>
      </div>
    );
  }

  if (visual.kind === 'factor_thm_table') {
    const { choices, validFactor } = visual;
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
          Candidate Zero Evaluation Table
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {choices.map((ch, idx) => {
            const m = ch.match(/x\s*([+-])\s*(\d+)/);
            const cVal = m ? (m[1] === '-' ? Number(m[2]) : -Number(m[2])) : 0;
            const isCorrect = ch === validFactor;
            return (
              <div
                key={idx}
                className={`p-2.5 rounded-lg border text-center ${
                  showSolution && isCorrect
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <div className="font-serif font-semibold">{ch}</div>
                <div className="text-xs font-mono text-slate-500 mt-1">Test c = {cVal}</div>
                <div className="text-xs font-bold mt-1">
                  {showSolution ? (isCorrect ? 'f(c) = 0 ✓' : 'f(c) ≠ 0 ✗') : 'f(c) = ?'}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (visual.kind === 'factor_root_breakdown') {
    const { chosen, totalReal } = visual;
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
          Factor-by-Factor Real Root Counter
        </div>
        <div className="flex flex-wrap gap-3">
          {chosen.map((f, idx) => (
            <div key={idx} className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="font-serif font-semibold text-slate-800">
                <MathText text={f.text} />
              </div>
              <div className="text-xs font-medium text-indigo-700 mt-1">
                {showSolution
                  ? `${f.realRoots} real root${f.realRoots === 1 ? '' : 's'}`
                  : 'Count real zeros...'}
              </div>
            </div>
          ))}
          {showSolution && (
            <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-300 flex items-center font-bold text-emerald-800 text-sm">
              Total = {totalReal} x-intercepts
            </div>
          )}
        </div>
      </div>
    );
  }

  if (visual.kind === 'leading_term_test') {
    const { deg, leadC, left, right } = visual;
    const isEven = deg % 2 === 0;
    const isPos = leadC > 0;
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Leading Term Test Visual Matrix
        </div>
        <div className="grid grid-cols-3 gap-3 text-center text-sm">
          <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200">
            <div className="text-xs text-indigo-600 font-semibold">Leading Term</div>
            <div className="text-lg font-serif font-bold text-indigo-950 mt-1">
              {showSolution ? (
                <MathText text={`${leadC === 1 ? '' : leadC === -1 ? '-' : leadC}x^${deg}`} />
              ) : (
                'Find max power'
              )}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500 font-semibold">Left End (x → -∞)</div>
            <div className="text-lg font-bold text-slate-800 mt-1">
              {showSolution ? `f(x) → ${left}` : '?'}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500 font-semibold">Right End (x → +∞)</div>
            <div className="text-lg font-bold text-slate-800 mt-1">
              {showSolution ? `f(x) → ${right}` : '?'}
            </div>
          </div>
        </div>
        {showSolution && (
          <div className="mt-2 text-xs text-slate-600">
            Rule: {isEven ? 'Even degree → both ends match.' : 'Odd degree → ends go opposite.'}{' '}
            {isPos ? 'Positive leading coeff → right side rises (+∞).' : 'Negative leading coeff → right side falls (-∞).'}
          </div>
        )}
      </div>
    );
  }

  return null;
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  const [activeSkillId, setActiveSkillId] = useState(ALL_SKILLS[0].id);
  const [expandedModules, setExpandedModules] = useState({
    vocab: true,
    factoring: true,
    division: true,
    roots_extrema: true,
    graphing_end: true,
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [problem, setProblem] = useState(() => generateProblem(ALL_SKILLS[0].id));
  const [userInput, setUserInput] = useState('');
  const [vocabInputs, setVocabInputs] = useState({});
  const [graphCheckInputs, setGraphCheckInputs] = useState({ yInt: '', endRight: '' });
  const [feedback, setFeedback] = useState(null); // { correct: boolean, message: string }
  const [showSolution, setShowSolution] = useState(false);
  const [masteredSkills, setMasteredSkills] = useState({});

  const activeSkill = useMemo(
    () => ALL_SKILLS.find((s) => s.id === activeSkillId) || ALL_SKILLS[0],
    [activeSkillId]
  );

  const activeModule = useMemo(
    () => MODULES.find((m) => m.skills.some((s) => s.id === activeSkillId)) || MODULES[0],
    [activeSkillId]
  );

  const loadSkill = (skillId) => {
    setActiveSkillId(skillId);
    setProblem(generateProblem(skillId));
    setUserInput('');
    setVocabInputs({});
    setGraphCheckInputs({ yInt: '', endRight: '' });
    setFeedback(null);
    setShowSolution(false);
    setMobileMenuOpen(false);
  };

  const handleNewProblem = () => {
    setProblem(generateProblem(activeSkillId));
    setUserInput('');
    setVocabInputs({});
    setGraphCheckInputs({ yInt: '', endRight: '' });
    setFeedback(null);
    setShowSolution(false);
  };

  const handleCheckAnswer = (overrideChoice = null) => {
    let isCorrect = false;

    if (problem.type === 'multi_field_vocab') {
      isCorrect = problem.fields.every((f) => {
        const val = vocabInputs[f.key] || '';
        if (f.key === 'leadingTerm') return checkFactoredMatch(val, f.answer);
        return normalizeMath(val) === normalizeMath(f.answer);
      });
    } else if (problem.type === 'interactive_graph_check') {
      const yOk = normalizeMath(graphCheckInputs.yInt) === normalizeMath(problem.yIntAnswer);
      const eOk = graphCheckInputs.endRight === problem.endRightAnswer;
      isCorrect = yOk && eOk;
    } else if (problem.type === 'multiple_choice') {
      const chosen = overrideChoice !== null ? overrideChoice : userInput;
      if (overrideChoice !== null) setUserInput(overrideChoice);
      isCorrect = chosen === problem.answer;
    } else if (problem.checkMode === 'factored' || problem.type === 'long_division') {
      isCorrect = checkFactoredMatch(userInput, problem.answer);
    } else if (problem.checkMode === 'list') {
      isCorrect = checkListMatch(userInput, problem.numericAnswers);
    } else {
      isCorrect = normalizeMath(userInput) === normalizeMath(problem.answer);
    }

    if (isCorrect) {
      setFeedback({
        correct: true,
        message: 'Spot on! Your answer is mathematically equivalent and verified.',
      });
      setMasteredSkills((prev) => ({
        ...prev,
        [activeSkillId]: (prev[activeSkillId] || 0) + 1,
      }));
      if (problem.type === 'interactive_graph_check') {
        setShowSolution(true);
      }
    } else {
      setFeedback({
        correct: false,
        message:
          'Not quite yet — double-check signs, powers, or click "Show Answer & Steps" below to inspect the worked solution.',
      });
    }
  };

  const masteredCount = Object.keys(masteredSkills).length;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col font-sans">
      {/* Top Header Bar */}
      <header className="bg-slate-900 text-white border-b border-slate-800 px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            aria-label="Toggle Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center shadow-inner">
            <Calculator className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight leading-tight">
              Unit 3: Polynomials Interactive Studio
            </h1>
            <p className="text-xs text-slate-400 hidden sm:block">
              All 29 Assignment Skills • Dynamic Visualizers • Instant Step-by-Step Solutions
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-slate-800 border border-slate-700 rounded-full px-3.5 py-1.5 flex items-center gap-2 text-xs font-medium">
            <Award className="w-4 h-4 text-amber-400" />
            <span>
              Skills Practiced: <strong className="text-white">{masteredCount}</strong> / {ALL_SKILLS.length}
            </span>
          </div>
        </div>
      </header>

      <div className="flex-1 flex relative">
        {/* Sidebar Navigation (29 Skills organized in 5 Modules) */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 w-80 shadow-2xl' : 'hidden'
          } lg:block lg:w-80 bg-white border-r border-slate-200 overflow-y-auto h-[calc(100vh-57px)] sticky top-[57px] shrink-0`}
        >
          <div className="p-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Assignment Skills (29)
            </span>
            {mobileMenuOpen && (
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="lg:hidden text-xs text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            )}
          </div>

          <div className="p-2 space-y-1.5">
            {MODULES.map((mod) => {
              const Icon = mod.icon;
              const isOpen = expandedModules[mod.id];
              return (
                <div key={mod.id} className="rounded-lg overflow-hidden">
                  <button
                    onClick={() =>
                      setExpandedModules((prev) => ({ ...prev, [mod.id]: !prev[mod.id] }))
                    }
                    className="w-full flex items-center justify-between px-3 py-2 text-left text-xs font-bold uppercase tracking-wide text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>{mod.title}</span>
                    </span>
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="mt-1 space-y-0.5 pl-2">
                      {mod.skills.map((skill) => {
                        const isActive = skill.id === activeSkillId;
                        const isDone = (masteredSkills[skill.id] || 0) > 0;
                        return (
                          <button
                            key={skill.id}
                            onClick={() => loadSkill(skill.id)}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs transition-all ${
                              isActive
                                ? 'bg-indigo-600 text-white font-semibold shadow-sm'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span className="truncate pr-2 flex items-center gap-2">
                              {isDone ? (
                                <CheckCircle2
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isActive ? 'text-emerald-300' : 'text-emerald-600'
                                  }`}
                                />
                              ) : (
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    isActive ? 'bg-indigo-300' : 'bg-slate-300'
                                  }`}
                                />
                              )}
                              <span className="truncate">{skill.name}</span>
                            </span>
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                                isActive
                                  ? 'bg-indigo-500 text-indigo-100'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {skill.badge}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* Main Interactive Practice Workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-5">
          {/* Breadcrumb & Action Header */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 uppercase tracking-wider">
                <span>{activeModule.title}</span>
                <span>•</span>
                <span>Review {activeSkill.badge}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                {activeSkill.name}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={handleNewProblem}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shadow-sm transition-all cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                New Problem
              </button>

              <button
                onClick={() => setShowSolution((prev) => !prev)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold border transition-all cursor-pointer ${
                  showSolution
                    ? 'bg-amber-100 border-amber-300 text-amber-900'
                    : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-800'
                }`}
              >
                {showSolution ? (
                  <>
                    <EyeOff className="w-4 h-4" />
                    Hide Answer
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" />
                    Show Answer & Steps
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Problem Statement Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm shrink-0 mt-0.5">
                ?
              </div>
              <div className="space-y-3 flex-1">
                <p className="text-base sm:text-lg font-medium text-slate-800 leading-snug">
                  {problem.prompt}
                </p>

                {/* Polynomial Expression Display */}
                {problem.terms && (
                  <div className="inline-block bg-slate-50 border border-slate-200 rounded-xl px-5 py-3 text-xl sm:text-2xl text-slate-900 shadow-inner">
                    {problem.prefix && <span className="font-serif mr-1">{problem.prefix}</span>}
                    <PolyDisplay terms={problem.terms} />
                  </div>
                )}

                {problem.customPromptMath && (
                  <div className="inline-block bg-slate-50 border border-slate-200 rounded-xl px-5 py-3 text-xl sm:text-2xl text-slate-900 shadow-inner">
                    <MathText text={problem.customPromptMath} />
                  </div>
                )}
              </div>
            </div>

            {/* Dynamic Visual Component (Graph, Division Table, Factor Blocks, etc.) */}
            <div className="pt-2">
              <VisualPanel problem={problem} showSolution={showSolution} />
            </div>

            {/* Interactive Student Answer Entry Section */}
            <div className="pt-4 border-t border-slate-100 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Interactive Answer Entry
                </span>
                <span className="text-xs text-slate-400">
                  Use ^ for exponents (e.g. x^2) • Fractions like 1/6 allowed
                </span>
              </div>

              {/* CASE A: Multi-field Vocabulary */}
              {problem.type === 'multi_field_vocab' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {problem.fields.map((f) => (
                    <div key={f.key} className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                        {f.label}
                      </label>
                      {f.inputType === 'select' ? (
                        <select
                          value={vocabInputs[f.key] || ''}
                          onChange={(e) =>
                            setVocabInputs((prev) => ({ ...prev, [f.key]: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          <option value="">Select type...</option>
                          {f.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={vocabInputs[f.key] || ''}
                          onChange={(e) =>
                            setVocabInputs((prev) => ({ ...prev, [f.key]: e.target.value }))
                          }
                          placeholder={f.placeholder}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* CASE B: Interactive Graph Check (Skill 24) */}
              {problem.type === 'interactive_graph_check' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      y-intercept value f(0):
                    </label>
                    <input
                      type="text"
                      value={graphCheckInputs.yInt}
                      onChange={(e) =>
                        setGraphCheckInputs((prev) => ({ ...prev, yInt: e.target.value }))
                      }
                      placeholder="e.g. -24"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      Right End Behavior (as x → +∞):
                    </label>
                    <select
                      value={graphCheckInputs.endRight}
                      onChange={(e) =>
                        setGraphCheckInputs((prev) => ({ ...prev, endRight: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">Select direction...</option>
                      <option value="+∞">f(x) → +∞ (Rises Up)</option>
                      <option value="-∞">f(x) → -∞ (Falls Down)</option>
                    </select>
                  </div>
                </div>
              )}

              {/* CASE C: Multiple Choice */}
              {problem.type === 'multiple_choice' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {problem.choices.map((choice, idx) => {
                    const selected = userInput === choice;
                    const isAnswer = showSolution && choice === problem.answer;
                    return (
                      <button
                        key={idx}
                        onClick={() => handleCheckAnswer(choice)}
                        className={`p-3.5 rounded-xl border text-left text-sm font-medium transition-all cursor-pointer flex items-center gap-3 ${
                          isAnswer
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-950 ring-2 ring-emerald-200'
                            : selected
                            ? 'bg-indigo-50 border-indigo-400 text-indigo-950'
                            : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                        }`}
                      >
                        <span className="w-6 h-6 rounded-full bg-slate-100 border border-slate-300 flex items-center justify-center text-xs font-bold shrink-0">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span>{choice}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* CASE D: Standard Free-Response Math Input */}
              {(problem.type === 'single_input' || problem.type === 'long_division') && (
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={userInput}
                    onChange={(e) => setUserInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCheckAnswer()}
                    placeholder={problem.placeholder || 'Type your answer here...'}
                    className="flex-1 px-4 py-3 rounded-xl border border-slate-300 bg-white text-base font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
                  />
                  <button
                    onClick={() => handleCheckAnswer()}
                    className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer shrink-0"
                  >
                    Check Answer
                  </button>
                </div>
              )}

              {/* Submit button for multi-field types */}
              {(problem.type === 'multi_field_vocab' ||
                problem.type === 'interactive_graph_check') && (
                <div>
                  <button
                    onClick={() => handleCheckAnswer()}
                    className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer"
                  >
                    Check My Answer
                  </button>
                </div>
              )}

              {/* Instant Feedback Banner */}
              {feedback && (
                <div
                  className={`p-4 rounded-xl border flex items-start gap-3 ${
                    feedback.correct
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                >
                  {feedback.correct ? (
                    <Check className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <X className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div className="text-sm font-medium">{feedback.message}</div>
                </div>
              )}
            </div>
          </div>

          {/* Step-by-Step Solution Drawer */}
          {showSolution && (
            <div className="bg-emerald-950 text-emerald-50 rounded-xl p-5 sm:p-6 shadow-md border border-emerald-800 space-y-4">
              <div className="flex items-center justify-between border-b border-emerald-800/80 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-400" />
                  <h3 className="font-bold text-base sm:text-lg text-white">
                    Complete Step-by-Step Solution
                  </h3>
                </div>
                {problem.answer && (
                  <div className="bg-emerald-900/90 border border-emerald-600 px-3 py-1 rounded-lg text-xs sm:text-sm font-mono text-emerald-200">
                    Answer: <strong className="text-white">{problem.answer}</strong>
                  </div>
                )}
              </div>

              <ol className="space-y-2.5 text-sm leading-relaxed">
                {problem.steps.map((step, i) => {
                  // Highlight **bold** segments cleanly
                  const segments = step.split(/(\*\*[^*]+\*\*)/g);
                  return (
                    <li key={i} className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-emerald-800 text-emerald-200 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span className="text-emerald-100">
                        {segments.map((seg, j) =>
                          seg.startsWith('**') && seg.endsWith('**') ? (
                            <strong key={j} className="text-white font-semibold">
                              <MathText text={seg.slice(2, -2)} />
                            </strong>
                          ) : (
                            <MathText key={j} text={seg} />
                          )
                        )}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}