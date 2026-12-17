"use strict";
const RuntimeProblem = typeof module !== "undefined" ? require("./semantic.js").Problem : Problem;

// Незалежний обхід AST. Жодного виконання тексту коду через eval.
function interpret(functions) {
    let steps = 0, depth = 0;
    const output = [];
    function fail(n, message) {
        const error = new RuntimeProblem("runtime", n, message);
        error.output = output;
        throw error;
    }
    function tick(n) {
        if (++steps > 100000) fail(n, "Перевищено ліміт 100 000 кроків");
    }
    function binary(n, op, a, b) {
        if ((op === "/" || op === "%") && b === 0) fail(n, "Ділення на нуль");
        switch (op) {
            case "+": return (a+b)|0;
            case "-": return (a-b)|0;
            case "*": return Math.imul(a,b);
            case "/": return (a/b)|0;
            case "%": return (a%b)|0;
            case "==": return +(a===b);
            case "!=": return +(a!==b);
            case ">": return +(a>b);
            case "<": return +(a<b);
            case ">=": return +(a>=b);
            case "<=": return +(a<=b);
            default: throw Error("Unknown operator " + op);
        }
    }
    // Власний набір локальних значень для кожного виклику, зокрема рекурсивного.
    function call(fn, args, at) {
        if (++depth > 96) fail(at, "Глибина викликів перевищує 96");
        const [params, body] = fn.children;
        const frame = new Map();
        params.children.forEach((p,i) => frame.set(p.binding, args[i]));
        function expr(n) {
            tick(n);
            const [x,y] = n.children, op = n.value;
            switch (n.kind) {
                case "Number": return Number(op);
                case "Name": {
                    const v = frame.get(n.binding);
                    if (v === undefined) fail(n, `«${op}» ще не має значення`);
                    return v;
                }
                case "Call": return call(functions.get(op), n.children.map(expr), n);
                case "Unary": {
                    const v = expr(x);
                    return op==="!" ? +!v : op==="-" ? (-v)|0 : v;
                }
                case "Binary": {
                    const a = expr(x);
                    // Права частина логічної операції може взагалі не виконуватися.
                    if (op==="&&") return +(!!a && !!expr(y));
                    if (op==="||") return +(!!a || !!expr(y));
                    return binary(n,op,a,expr(y));
                }
                default: throw Error("Unknown expression " + n.kind);
            }
        }
        // Сигнали return, break і continue проходять крізь вкладені блоки.
        function statement(n) {
            tick(n);
            const [x,y,z,body] = n.children;
            switch (n.kind) {
                case "Block": case "Decl":
                    for (const item of n.children) {
                        const signal = statement(item);
                        if (signal) return signal;
                    }
                    break;
                case "Var":
                    frame.set(n.binding, undefined);
                    if (x) frame.set(n.binding, expr(x));
                    break;
                case "Assign":
                    frame.set(x.binding, n.value==="=" ? expr(y) :
                        binary(n,n.value[0],expr(x),expr(y)));
                    break;
                case "Update":
                    frame.set(x.binding, (expr(x)+(n.value==="++" ? 1 : -1))|0);
                    break;
                case "Print":
                    if (output.length >= 1000) fail(n, "Ліміт виводу становить 1000 рядків");
                    output.push(expr(x));
                    break;
                case "Call": expr(n); break;
                case "If":
                    if (expr(x)) return statement(y);
                    if (z) return statement(z);
                    break;
                case "For": case "While": {
                    const isFor = n.kind === "For";
                    if (isFor) statement(x);
                    while (expr(isFor ? y : x)) {
                        const signal = statement(isFor ? body : y);
                        if (signal?.kind === "Return") return signal;
                        if (signal?.kind === "Break") break;
                        if (isFor) statement(z); // також після continue
                    }
                    break;
                }
                case "Return": return {kind: "Return", value: expr(x)};
                case "Continue": case "Break": return {kind: n.kind};
                case "Empty": break;
                default: throw Error("Unknown statement " + n.kind);
            }
        }
        const result = statement(body);
        depth--;
        if (!result && fn.value !== "main") fail(fn, `${fn.value} завершилась без return`);
        return result?.value ?? 0;
    }
    const main = functions.get("main");
    const value = call(main, [], main);
    return {output, value, steps};
}
if (typeof module !== "undefined") module.exports = interpret;
