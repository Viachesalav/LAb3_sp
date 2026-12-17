"use strict";
(() => {
const $ = id => document.getElementById(id);
const icons = {
    code:"M7 6l-6 6 6 6M17 6l6 6-6 6M14 3l-4 18",
    folder:"M3 19V5a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v3M3 19l3-8h17l-3 8z",
    reset:"M3 11a9 9 0 1 1 2 7M3 4v7h7",
    download:"M12 3v12M7 10l5 5 5-5M4 15v5h16v-5",
    terminal:"M4 5l7 7-7 7M13 19h7",
    files:"M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h5",
    play:"M6 3l14 9-14 9z",
    down:"M6 9l6 6 6-6",
    list:"M3 5h1M3 12h1M3 19h1M9 5h12M9 12h12M9 19h12",
    tree:"M9 2h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM12 7v5M5 16v-4h14v4",
    layers:"M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
    fit:"M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6",
    plus:"M4 12h16M12 4v16",minus:"M4 12h16",
    pointer:"M4 3l16 9-7 1 4 7-3 1-4-7-5 5z"
};
function icon(key) {
    return `<svg width="17" height="17" viewBox="0 0 24 24" fill="${key==="play"?"currentColor":"none"}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
}
document.querySelectorAll("[data-icon]").forEach(i=>i.innerHTML=icon(i.dataset.icon));
const code=$("code"), ink=$("ink"), gutter=$("gutter"), examples=$("examples");
const labels = ["Пріоритет операцій","Факторіал · рекурсія","Сума парних · for","Алгоритм Евкліда",
    "Вкладені if / else","Синтаксична помилка","Неоголошена змінна","Ділення на нуль"];
Object.keys(samples).forEach((file,i)=>examples.add(new Option(labels[i] || file,file)));
const titles = {ast:"AST як JSON",tokens:"токени як JSON",trace:"трасування Bison",python:"код Python"};
const phases = {lex:"Лексична помилка",syntax:"Синтаксична помилка",semantic:"Семантична помилка",
    runtime:"Помилка виконання",limit:"Ліміт аналізатора"};
const esc = str => String(str).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
let tab="ast", data={}, ast=null, python="", lastSource=null, dirty=false, highlight=0, bad=false;
let parser;
const tree=treeView(pick);
function colorize(source, py=false) {
    // Лише підсвічування редактора. Вкладку токенів заповнює Flex.
    const pat=/\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|#[^\n]*|"(?:[^"\\\n]|\\.)*"|'[^'\n]*'|\b[A-Za-z_]\w*\b|\b\d+\b|[+\-*=!<>%&|/]/g;
    let prev=0,result="";
    for (const m of source.matchAll(pat)) {
        const word=m[0];
        result+=esc(source.slice(prev,m.index));
        prev=m.index+word.length;
        let type="";
        if (word[0]==="#" || word.startsWith("//") || word.startsWith("/*"))
            type=py || word[0]!=="#" ? "comment":"fn";
        else if (/^["']/.test(word)) type="str";
        else if (/^\d/.test(word)) type="number";
        else if (/^(int|void|if|else|return|for|while|break|continue|def|or|and|not|raise|pass|None)$/.test(word)) type="kw";
        else if (/^[a-zA-Z_]/.test(word)) type=source[prev]==="("?"fn":"";
        else type="op";
        result+=type?word.split("\n").map(s=>`<span class="${type}">${esc(s)}</span>`).join("\n"):esc(word);
    }
    return result+esc(source.slice(prev));
}
function sync() {
    ink.scrollTop=gutter.scrollTop=code.scrollTop;
    ink.scrollLeft=code.scrollLeft;
}
function paint() {
    const lines=colorize(code.value).split("\n");
    const row=(s,i)=>`<div class="${i+1===highlight ? (bad?"bad":"here") : ""}">${s||" "}</div>`;
    gutter.innerHTML=lines.map((_,i)=>row(i+1,i)).join("");
    ink.innerHTML=lines.map(row).join("");
    sync();
}
function locate(n, error=false) {
    if (dirty) return;
    bad=error;highlight=n.line;paint();
    const height=parseFloat(getComputedStyle(code).lineHeight);
    const top=(n.line-1)*height;
    if (top<code.scrollTop || top+height+22>code.scrollTop+code.clientHeight)
        code.scrollTop=Math.max(0,top-code.clientHeight/3);
    const x=(n.col-1)*parseFloat(getComputedStyle(code).fontSize)*0.6;
    if (x<code.scrollLeft||x+32>code.scrollLeft+code.clientWidth)
        code.scrollLeft=Math.max(0,x-code.clientWidth/3);
    sync();
}
function pick(n) {
    if (dirty) return;
    locate(n);
    $("info").innerHTML=`<b>${esc(n.kind||n.type)}</b> <span>${esc(n.value||n.text||"")}</span> · <span>Рядок ${n.line}, стовпець ${n.col}</span>`;
}
function footer() {
    const notes={
        ast:ast?"Оберіть вузол, щоб підсвітити рядок коду":"Виправте код і повторіть запуск",
        tokens:"Лексеми Flex · натисніть рядок для переходу до коду",
        trace:"Трасування Bison · Shift зсуває токен, Reduce згортає правило",
        python:"Трансляція AST у Python 3 · кнопка вгорі зберігає файл"
    };
    $("info").innerHTML=icon("pointer")+`<span>${dirty?"Код змінено. Запустіть аналіз знову.":notes[tab]}</span>`;
}
function refreshExport() {
    $("export").disabled=dirty || !({ast,tokens:data.tokens?.length,trace:data.trace,python})[tab];
    $("export").title="Зберегти "+titles[tab];
}
function show(name) {
    tab=name;
    document.querySelectorAll("[data-tab]").forEach(b=>{
        b.classList.toggle("active",b.dataset.tab===name);
        b.setAttribute("aria-pressed",b.dataset.tab===name);
    });
    document.querySelectorAll(".view").forEach(v=>v.hidden=v.id!==name);
    if(name==="ast") tree.fit();
    footer();refreshExport();
}
// За кожною дією в журналі йде стан стеку після переходу.
function traceTable(log) {
    const rows=[];
    let action=null, n=0;
    for(const line of (data.trace||"").split("\n")) {
        const shift=line.match(/^Shifting token (.*?) \(\d/);
        const reduce=line.match(/^Reducing stack by rule (\d+)/);
        if(shift) action=["shift","Shift",shift[1]];
        if(reduce) action=["reduce","Reduce "+reduce[1],grammar[reduce[1]]||"—"];
        if(action && line.startsWith("Stack now ")) {
            const [cls,title,detail]=action;
            rows.push(`<tr><td>${++n}</td><td class="${cls}">${title}</td><td>${esc(detail)}</td><td>${esc(line.slice(10))}</td></tr>`);
            action=null;
        }
    }
    if (!data.error && !data.truncated) rows.push(`<tr><td>${++n}</td><td class="shift">Accept</td><td>unit</td><td>—</td></tr>`);
    $("trace").innerHTML=`<div class="options"><button class="on" id="compact">Кроки</button><button id="raw">Журнал Bison</button><span>${data.truncated?"Перші 128 КіБ": "LALR(1) · yyparse"}</span></div>
        <table id="actions"><thead><tr><th>№</th><th>Дія</th><th>Токен або правило</th><th>Стек станів після дії</th></tr></thead><tbody>${rows.join("")}</tbody></table>
        <pre hidden id="rawlog">${log}${data.truncated?"\n… Трасування обмежено до 128 КіБ.":""}</pre>`;
    function mode(raw) {
        $("actions").hidden=raw;$("rawlog").hidden=!raw;
        $("raw").classList.toggle("on",raw);$("compact").classList.toggle("on",!raw);
    }
    $("raw").onclick=()=>mode(true);
    $("compact").onclick=()=>mode(false);
}
function render() {
    const tokens=data.tokens||[];
    $("count").textContent=tokens.length;
    $("tokens").innerHTML=`<table><thead><tr><th>№</th><th>Рядок:ст.</th><th>Тип</th><th>Лексема</th></tr></thead><tbody>${tokens.map((t,i)=>
        `<tr data-index="${i}"><td>${i+1}</td><td>${t.line}:${t.col}</td><td>${esc(t.type)}</td><td>${esc(t.text)}</td></tr>`).join("")}</tbody></table>`;
    $("tokens").onclick=e=>{const row=e.target.closest("[data-index]");if(row) pick(tokens[row.dataset.index]);};
    const log=esc(data.trace||"").replace(/^Shifting token .*$/gm,'<span class="shift">$&</span>')
        .replace(/^Reducing stack .*$/gm,'<span class="reduce">$&</span>');
    traceTable(log);
    $("python").innerHTML=python?"<pre>"+colorize(python,true)+"</pre>":'<p class="note">Генерація коду потребує успішного синтаксичного й семантичного аналізу.</p>';
    tree.draw(ast,data.nodes?.length,"Дерево не побудовано. Перевірте повідомлення в консолі.");
    document.querySelectorAll(".view").forEach(v=>{v.scrollTop=0;v.scrollLeft=0;});
    show(tab);
}
function run() {
    dirty=false;highlight=0;bad=false;paint();
    lastSource=code.value;data={};ast=null;python="";
    const output=$("output"), status=$("status"), metrics=$("metrics");
    output.className=status.className="";
    try {
        if(!parser) parser=createParser(Uint8Array.from(atob($("wasm").textContent),c=>c.charCodeAt(0)));
        data=parser(code.value);
        if (data.error) throw data.error;
        ast=treeOf(data);
        const functions=resolve(ast);
        python=generatePython(ast);
        const result=interpret(functions);
        output.textContent=result.output.length?result.output.join("\n"):"Немає виводу";
        metrics.textContent=`main → ${result.value}     ·     Кроків: ${result.steps}`;
        status.textContent="Виконано";
    } catch (e) {
        if (!e.phase) console.error(e);
        status.className=output.className="bad";
        status.textContent=phases[e.phase] || "Помилка";
        output.textContent=(e.output?.length?e.output.join("\n")+"\n":"")+e.message;
        metrics.textContent=e.line?`Рядок ${e.line}  ·  Стовпець ${e.col}`:"Перевірте підтримку WebAssembly";
        if (e.line) locate(e,true);
    }
    render();
}
function loadCode(text,name="main.c") {
    $("filename").textContent=name;
    code.value=text;
    code.scrollLeft=code.scrollTop=0;
    tab="ast";run();
}
function edited() {
    highlight=0;paint();
    if (lastSource===code.value) return run();
    dirty=true;
    $("status").className="dirty";$("status").textContent="Змінено";
    $("output").className="";$("output").textContent="Натисніть «Запустити»";
    $("metrics").textContent="";footer();refreshExport();
}
function save(file,text) {
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
    link.download=file;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
}
$("export").onclick=()=>{
    const pair={ast:["ast.json",JSON.stringify(ast,null,2)],tokens:["tokens.json",JSON.stringify(data.tokens,null,2)],
        trace:["bison-trace.txt",data.trace],python:["main.py",python]}[tab];
    save(...pair);
};
$("save").onclick=()=>save($("filename").textContent,code.value);
$("open").onclick=()=>$("file").click();
$("file").onchange=async e=>{
    const file=e.target.files[0];e.target.value="";
    if(!file) return;
    if(file.size>32768) return alert("Оберіть файл розміром до 32 КіБ.");
    loadCode(await file.text(),file.name);
};
$("run").onclick=run;
examples.onchange=$("reset").onclick=()=>loadCode(samples[examples.value]);
code.oninput=edited;code.onscroll=sync;
code.onkeydown=e=>{
    if (e.key==="Tab") {
        e.preventDefault();code.setRangeText("    ",code.selectionStart,code.selectionEnd,"end");edited();
    }
};
document.addEventListener("keydown",e=>{
    if ((e.ctrlKey||e.metaKey) && e.key==="Enter") {e.preventDefault();run();}
});
document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>show(b.dataset.tab));
loadCode(samples[examples.value]);
})();
