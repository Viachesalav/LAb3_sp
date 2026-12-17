#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const {spawnSync} = require("node:child_process");
const {treeOf, resolve} = require("./web/semantic");
const interpret = require("./web/interpreter");
const generatePython = require("./web/python");

function main() {
    const [file, mode="--run"] = process.argv.slice(2);
    if (!file || !["--run","--json","--ast","--tokens","--trace","--python"].includes(mode)) {
        console.error("node cli.js program.c [--run | --json | --ast | --tokens | --trace | --python]");
        process.exitCode=2;
        return;
    }
    const source = fs.readFileSync(file);
    const proc = spawnSync(path.join(__dirname,"build","minic"), [],
        {input:source, encoding:"utf8", maxBuffer:5*1024*1024});
    if (proc.error) throw Error("Спершу виконай make native. " + proc.error.message);
    const data=JSON.parse(proc.stdout);
    if (mode==="--trace") process.stdout.write(data.trace);
    if (mode==="--tokens") console.table(data.tokens);
    if (mode==="--json") console.log(proc.stdout.trim());
    if (data.error) throw data.error;
    if (["--tokens","--json","--trace"].includes(mode)) return;
    const root=treeOf(data);
    if (mode==="--ast") return console.log(JSON.stringify(root,null,2));
    const functions = resolve(root);
    if (mode==="--python") return process.stdout.write(generatePython(root));
    const result = interpret(functions);
    result.output.forEach(v=>console.log(v));
    console.error(`main → ${result.value}   |   кроків: ${result.steps}`);
}
try { main(); }
catch(e) {
    if (e.output) e.output.forEach(v=>console.log(v));
    console.error(e.phase ? `${e.phase} [${e.line}:${e.col}] ${e.message}` : e.message);
    process.exitCode = 1;
}
