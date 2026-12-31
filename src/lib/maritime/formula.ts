import { calculateTariffExpression } from "./calculator";

/**
 * The formulas an estimate card works from: calculator arithmetic plus `$name` references,
 * comparisons and `if`. A formula is parsed and checked once, then resolved against the
 * current inputs into plain arithmetic, so the calculator still does every sum.
 */

type Node =
  | { kind: "number"; value: string }
  | { kind: "text"; value: string }
  | { kind: "ref"; name: string }
  | { kind: "group"; inner: Node }
  | { kind: "unary"; op: "-" | "+" | "not"; arg: Node }
  | { kind: "binary"; op: string; left: Node; right: Node }
  | { kind: "call"; name: string; args: Node[] };

/** What a `$name` can stand for while a formula is checked. */
export type Reference = { type: "number" } | { type: "date" } | { type: "choice"; options: readonly string[] };
/** What it stands for once there are inputs. `text` is a choice or a date. */
export type Resolved = { number: string; shown: string } | { text: string };

/** The formula met a case it was told it can't price. */
export class NeedsRecheck extends Error {}

const COMPARE = new Set(["==", "!=", "<", "<=", ">", ">="]);
const ARITHMETIC: Record<string, string> = { "+": "+", "-": "−", "*": "×", "/": "÷", "**": "^" };
const FUNCTIONS: Record<string, { args: [number, number]; shown: string }> = {
  ceil: { args: [1, 1], shown: "rounded up" },
  floor: { args: [1, 1], shown: "rounded down" },
  round: { args: [1, 2], shown: "rounded" },
  min: { args: [2, 20], shown: "maximum" },
  max: { args: [2, 20], shown: "minimum" },
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** 1234567.5 → 1,234,567.5, without passing through a float. */
export function grouped(value: string, currency?: string) {
  const [whole, fraction] = value.split(".");
  return whole.replace(currency === "INR" ? /\B(?=(\d{2})*\d{3}$)/g : /\B(?=(\d{3})+$)/g, ",") + (fraction === undefined ? "" : `.${fraction}`);
}

const TOKEN = /\s*(?:(\d+(?:\.\d+)?|\.\d+)(?![\w.])|"([^"]*)"|\$([a-z][a-z0-9_]*)|([a-z]+)|(\*\*|==|!=|<=|>=|[<>+\-*/(),]))/iy;
type Token = { type: "number" | "text" | "ref" | "name" | "symbol" | "end"; value: string };

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (source.slice(index).trim()) {
    TOKEN.lastIndex = index;
    const match = TOKEN.exec(source);
    if (!match) throw new Error(`Can't read the formula from '${source.slice(index).trim().slice(0, 24)}'.`);
    index = TOKEN.lastIndex;
    const type = (["number", "text", "ref", "name", "symbol"] as const).find((_, group) => match[group + 1] !== undefined)!;
    tokens.push({ type, value: match[1] ?? match[2] ?? match[3] ?? match[4] ?? match[5]! });
  }
  tokens.push({ type: "end", value: "" });
  return tokens;
}

/** Loosest first. `**` and the unary signs bind tighter than these. */
const LEVELS = [["or"], ["and"], [...COMPARE], ["+", "-"], ["*", "/"]];

function parse(source: string): Node {
  const tokens = tokenize(source);
  let index = 0;
  let depth = 0;
  const peek = () => tokens[index]!;
  const isOp = (value: string) => peek().value === value && (peek().type === "symbol" || peek().type === "name");
  const expect = (value: string) => {
    if (!isOp(value)) throw new Error(`Expected '${value}' ${peek().type === "end" ? "at the end" : `before '${peek().value}'`}.`);
    index++;
  };
  const level = (at: number): Node => {
    if (at === LEVELS.length) return unary();
    if (at === 2 && isOp("not")) { index++; return { kind: "unary", op: "not", arg: level(2) }; }
    let left = level(at + 1);
    while (LEVELS[at]!.some(isOp)) {
      const op = tokens[index++]!.value;
      left = { kind: "binary", op, left, right: level(at + 1) };
      if (at === 2) break;
    }
    return left;
  };
  const unary = (): Node => {
    if (isOp("-") || isOp("+")) { const op = tokens[index++]!.value as "-" | "+"; return { kind: "unary", op, arg: unary() }; }
    const base = atom();
    if (!isOp("**")) return base;
    index++;
    return { kind: "binary", op: "**", left: base, right: unary() };
  };
  const atom = (): Node => {
    if (++depth > 1_000) throw new Error("Split this formula into smaller lines.");
    const token = tokens[index++]!;
    if (token.type === "number") return { kind: "number", value: token.value };
    if (token.type === "text") return { kind: "text", value: token.value };
    if (token.type === "ref") return { kind: "ref", name: token.value };
    if (token.value === "(") { const inner = level(0); expect(")"); return { kind: "group", inner }; }
    if (token.type === "name") {
      expect("(");
      const args = [level(0)];
      while (isOp(",")) { index++; args.push(level(0)); }
      expect(")");
      return { kind: "call", name: token.value, args };
    }
    throw new Error(token.type === "end" ? "The formula ends too soon." : `Unexpected '${token.value}'.`);
  };
  const root = level(0);
  if (peek().type !== "end") throw new Error(`Unexpected '${peek().value}'.`);
  return root;
}

type Kind = "number" | "condition" | "text";

/** Every branch, taken or not, has to make sense, so a card can't fail on an input nobody tried. */
function check(node: Node, lookup: (name: string) => Reference): Kind {
  const need = (child: Node, kind: Kind) => {
    const found = check(child, lookup);
    if (found !== kind) throw new Error(`Expected a ${kind} where the formula has a ${found}.`);
  };
  switch (node.kind) {
    case "number": return "number";
    case "text": return "text";
    case "group": return check(node.inner, lookup);
    case "ref": return lookup(node.name).type === "number" ? "number" : "text";
    case "unary": { const kind = node.op === "not" ? "condition" : "number"; need(node.arg, kind); return kind; }
    case "binary": {
      if (node.op === "and" || node.op === "or") { need(node.left, "condition"); need(node.right, "condition"); return "condition"; }
      if (!COMPARE.has(node.op)) { need(node.left, "number"); need(node.right, "number"); return "number"; }
      const kind = check(node.left, lookup);
      if (kind === "condition") throw new Error("Compare numbers, options or dates.");
      need(node.right, kind);
      if (kind === "text") {
        const sides = [node.left, node.right];
        const fields = sides.flatMap(side => side.kind === "ref" ? [{ name: side.name, ...lookup(side.name) }] : []);
        const literal = sides.find(side => side.kind === "text");
        for (const field of fields) {
          if (field.type === "choice" && !["==", "!="].includes(node.op)) throw new Error(`Compare $${field.name} with == or !=.`);
          if (literal?.kind !== "text") continue;
          // A misspelt option would otherwise never match, and silently price the wrong branch.
          if (field.type === "choice" && !field.options.includes(literal.value)) throw new Error(`"${literal.value}" isn't an option of $${field.name}.`);
          if (field.type === "date" && !DATE.test(literal.value)) throw new Error(`Write dates as "YYYY-MM-DD".`);
        }
      }
      return "condition";
    }
    case "call": {
      if (node.name === "recheck") {
        if (node.args.length !== 1 || node.args[0]!.kind !== "text" || !node.args[0]!.value.trim()) throw new Error('recheck takes one quoted reason, as in recheck("rates for gas cargo").');
        return "number";
      }
      if (node.name === "if") {
        if (node.args.length < 3 || node.args.length % 2 === 0) throw new Error("if takes condition, value pairs and a last value for every other case.");
        node.args.forEach((arg, index) => need(arg, index % 2 === 0 && index < node.args.length - 1 ? "condition" : "number"));
        return "number";
      }
      const fn = Object.hasOwn(FUNCTIONS, node.name) ? FUNCTIONS[node.name] : undefined;
      if (!fn) throw new Error(`There is no function '${node.name}'.`);
      if (node.args.length < fn.args[0] || node.args.length > fn.args[1]) throw new Error(`Wrong number of values in ${node.name}().`);
      for (const arg of node.args) need(arg, "number");
      return "number";
    }
  }
}

/** Plain arithmetic for the calculator, and the same thing for people. `simple` needs no brackets around it. */
type Sum = { source: string; shown: string; simple: boolean };
const bracket = (sum: Sum): Sum => sum.simple ? sum : { source: `(${sum.source})`, shown: `(${sum.shown})`, simple: true };

function sum(node: Node, value: (name: string) => Resolved): Sum {
  switch (node.kind) {
    case "number": return { source: node.value, shown: grouped(node.value), simple: true };
    case "group": return bracket(sum(node.inner, value));
    case "ref": {
      const found = value(node.name);
      if (!("number" in found)) throw new Error("Expected a number.");
      const negative = found.number.startsWith("-");
      return bracket({ source: found.number, shown: found.shown, simple: !negative });
    }
    case "unary": { const arg = bracket(sum(node.arg, value)); return { source: `${node.op}${arg.source}`, shown: node.op === "-" ? `−${arg.shown}` : arg.shown, simple: false }; }
    case "binary": {
      // A branch stands where its `if` stood, so it keeps its own brackets.
      const side = (child: Node) => { const part = sum(child, value); return child.kind === "call" ? bracket(part) : part; };
      const left = side(node.left), right = side(node.right);
      return { source: `${left.source} ${node.op} ${right.source}`, shown: `${left.shown} ${ARITHMETIC[node.op]} ${right.shown}`, simple: false };
    }
    case "call": {
      if (node.name === "recheck") throw new NeedsRecheck((node.args[0] as Extract<Node, { kind: "text" }>).value);
      if (node.name === "if") {
        for (let index = 0; index + 1 < node.args.length; index += 2) if (holds(node.args[index]!, value)) return sum(node.args[index + 1]!, value);
        return sum(node.args.at(-1)!, value);
      }
      const args = node.args.map(arg => sum(arg, value));
      const source = `${node.name}(${args.map(arg => arg.source).join(", ")})`;
      const same = (arg: Sum) => /^-?0*\.?0*$/.test(calculateTariffExpression(`${source} - (${arg.source})`));
      // People see what the rule came to: the figure it picked, and the rule's name only where it changed something.
      const picked = args.findIndex(same);
      const kept = args[Math.max(picked, 0)]!;
      const limit = (node.name === "min" || node.name === "max") && node.args[picked]?.kind === "number" && node.args.some(arg => arg.kind !== "number");
      const plain = picked >= 0 && !limit;
      return { source, shown: plain || kept.source === "0" ? kept.shown : `(${kept.shown} ${FUNCTIONS[node.name]!.shown})`, simple: !plain || kept.simple };
    }
    case "text": throw new Error("Expected a number.");
  }
}

function holds(node: Node, value: (name: string) => Resolved): boolean {
  if (node.kind === "group") return holds(node.inner, value);
  if (node.kind === "unary") return !holds(node.arg, value);
  if (node.kind !== "binary") throw new Error("Expected a condition.");
  if (node.op === "and") return holds(node.left, value) && holds(node.right, value);
  if (node.op === "or") return holds(node.left, value) || holds(node.right, value);
  const text = (side: Node): string | undefined => {
    if (side.kind === "group") return text(side.inner);
    if (side.kind === "text") return side.value;
    if (side.kind !== "ref") return undefined;
    const found = value(side.name);
    return "text" in found ? found.text : undefined;
  };
  const left = text(node.left), right = text(node.right);
  // Dates are YYYY-MM-DD, which sorts as text.
  const order = left !== undefined && right !== undefined
    ? (left < right ? -1 : left > right ? 1 : 0)
    : Math.sign(Number(calculateTariffExpression(`(${sum(node.left, value).source}) - (${sum(node.right, value).source})`)));
  switch (node.op) {
    case "==": return order === 0;
    case "!=": return order !== 0;
    case "<": return order < 0;
    case "<=": return order <= 0;
    case ">": return order > 0;
    default: return order >= 0;
  }
}

function references(node: Node, found: Set<string>) {
  if (node.kind === "ref") found.add(node.name);
  else if (node.kind === "group") references(node.inner, found);
  else if (node.kind === "unary") references(node.arg, found);
  else if (node.kind === "binary") { references(node.left, found); references(node.right, found); }
  else if (node.kind === "call") for (const arg of node.args) references(arg, found);
  return found;
}

/** Throws, in words the model can act on, if any part of the formula can't work. */
export function compileFormula(source: string, lookup: (name: string) => Reference) {
  const root = parse(source);
  if (check(root, lookup) !== "number") throw new Error("A formula has to come out as a number.");
  return {
    references: references(root, new Set()),
    /** `value` may throw for an input still missing; only the inputs this case turns on are asked for. */
    evaluate(value: (name: string) => Resolved) {
      const { source: arithmetic, shown } = sum(root, value);
      return { result: calculateTariffExpression(arithmetic), shown: shown.replace(/^\(([^()]*)\)$/, "$1") };
    },
  };
}
