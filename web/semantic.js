"use strict";

class Problem extends Error {
    constructor(phase, node, message) {
        super(message);
        this.phase = phase;
        this.line = node.line;
        this.col = node.col;
        this.id = node.id;
    }
}

// Перетворюємо номери дочірніх вузлів на посилання. Не змінюємо JSON парсера.
function treeOf(data) {
    function expand(id, depth) {
        const n = data.nodes[id];
        if (depth > 90) throw new Problem("limit", n, "Глибина AST перевищує 90 рівнів");
        return {...n, children: n.children.map(i => expand(i, depth+1))};
    }
    return expand(data.root, 0);
}

// Перевіряємо всі гілки до обчислення. Кожне ім'я отримує id свого оголошення.
function resolve(root) {
    const functions = new Map();
    const scopes = [];
    const fail = (n, msg) => { throw new Problem("semantic", n, msg); };
    function declare(n) {
        const scope = scopes.at(-1);
        if (scope.has(n.value)) fail(n, `Повторне оголошення «${n.value}»`);
        scope.set(n.value, n.id);
        n.binding = n.id;
    }
    function lookup(name) {
        for (let i=scopes.length-1; i>=0; i--)
            if (scopes[i].has(name)) return scopes[i].get(name);
    }
    function visit(n, loops) {
        const kids = n.children;
        switch (n.kind) {
            case "Number":
                if (Number(n.value) > 2147483647) fail(n, "Літерал перевищує INT_MAX");
                break;
            case "Block": case "For":
                scopes.push(new Map());
                kids.forEach(child => visit(child, loops + (n.kind === "For" ? 1 : 0)));
                scopes.pop();
                return;
            case "While":
                visit(kids[0], loops);
                visit(kids[1], loops+1);
                return;
            case "Break": case "Continue":
                if (!loops) fail(n, n.kind.toLowerCase() + " поза циклом");
                break;
            case "Var":
                declare(n);
                break;
            case "Name":
                n.binding = lookup(n.value);
                if (n.binding === undefined) fail(n, `Змінну «${n.value}» не оголошено`);
                break;
            case "Call": {
                if (lookup(n.value) !== undefined) fail(n, `«${n.value}» є змінною`);
                const f = functions.get(n.value);
                if (!f) fail(n, `Функцію «${n.value}» ще не визначено`);
                const arity = f.children[0].children.length;
                if (arity !== kids.length)
                    fail(n, `${n.value} очікує аргументів: ${arity}, отримано: ${kids.length}`);
                break;
            }
        }
        kids.forEach(c => visit(c, loops));
    }
    for (const fn of root.children) {
        if (functions.has(fn.value)) fail(fn, `Функція «${fn.value}» вже існує`);
        functions.set(fn.value, fn); // пряма рекурсія дозволена
        const [params, body] = fn.children;
        if (fn.value === "main" && params.children.length)
            fail(fn, "У MiniC функція main має бути без параметрів");
        scopes.push(new Map());
        params.children.forEach(declare);
        body.children.forEach(stmt => visit(stmt, 0)); // та сама область, що й параметри
        scopes.pop();
    }
    if (!functions.has("main")) fail(root, "Відсутня функція int main(void)");
    return functions;
}
if (typeof module !== "undefined") module.exports = {treeOf, resolve, Problem};
