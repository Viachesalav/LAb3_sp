"use strict";
// Усі вхідні програми в цьому тесті задані прямо тут або в examples/.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {spawnSync} = require("node:child_process");
const {treeOf,resolve} = require("../web/semantic");
const interpret = require("../web/interpreter");
const generate = require("../web/python");
const createParser = require("../web/bridge");
const html = fs.readFileSync("dist/MiniC.html","utf8");
const bytes = Buffer.from(html.match(/application\/octet-stream">([^<]+)/)[1],"base64");
assert.deepEqual(bytes, fs.readFileSync("build/minic.wasm"), "Stale HTML");
const parse = createParser(bytes);
const temp = fs.mkdtempSync(path.join(os.tmpdir(),"minic-"));
let count=0, compared=0;
function exec(cmd,args,input) {
    const p=spawnSync(cmd,args,{encoding:"utf8",input,timeout:4000,maxBuffer:5*1024*1024});
    if (p.error) throw p.error;
    return p;
}
function analyze(source) {
    const data=parse(source);
    const native=exec("./build/minic",[],source);
    assert.equal(native.status,data.error?1:0);
    const raw=JSON.parse(native.stdout);
    for (const key of ["tokens","nodes","root","error"]) assert.deepEqual(data[key],raw[key],key);
    if(data.error) throw data.error;
    const ast=treeOf(data);
    const functions=resolve(ast);
    return {result:interpret(functions),code:generate(ast),data};
}
function good(title,source,output,value=0,compareC=true) {
    const {result,code,data}=analyze(source);
    assert.deepEqual(result.output,output,title);
    assert.equal(result.value,value,title);
    const expected=output.map(x=>x+"\n").join("");
    // Виклик як модуля повертає повний int, навіть якщо він не в межах 0..255.
    const py=exec("python3",["-c","import sys; ns={'__name__':'test'}; exec(sys.stdin.read(),ns); print(ns['fn_main'](), file=sys.stderr)"],code);
    assert.equal(py.status,0,py.stderr);
    assert.equal(py.stdout,expected,title);
    assert.equal(py.stderr.trim(),String(value),title);
    if(compareC) {
        const file=path.join(temp,"reference");
        const cc=exec("cc",["-std=c11","-pedantic-errors","-x","c","-","-o",file],source);
        assert.equal(cc.status,0,cc.stderr);
        const run=exec(file,[]);
        assert.equal(run.stdout,expected,title);
        assert.equal(run.status,value&255,title);
        compared++;
    }
    console.log("ok",++count,title);
    return data;
}
function invalid(title,source,phase,pattern,line) {
    let err;
    try {analyze(source);} catch(e) {err=e;}
    if (!err?.phase) throw err||Error("Expected rejection: "+title);
    assert.equal(err.phase,phase,title);
    if (pattern) assert.match(err.message,pattern,title);
    if (line) assert.equal(err.line,line,title);
    console.log("ok",++count,title);
}
const main = body => "#include <stdio.h>\nint main(void) { "+body+" }";
const example = name => fs.readFileSync("examples/"+name+".c","utf8");
try {
    const d=good("priority", example("01_priority"),[14]);
    assert.equal(d.tokens.length,27);
    assert.equal(d.nodes.length,15);
    assert.match(d.trace,/Shifting token '\*'/);
    assert.match(d.trace,/Reducing stack by rule 59[\s\S]*Reducing stack by rule 57/);
    const add=d.nodes.find(n=>n.value==="+");
    assert.equal(d.nodes[add.children[1]].value,"*");
    good("recursion",example("02_factorial"),[120]);
    good("continue in for",example("03_loop"),[30]);
    good("gcd",example("04_gcd"),[6]);
    good("dangling else",example("05_else"),[2]);
    good("parentheses",main("return (2+3)*4;"),[],20);
    good("left associative",main("return 20-3-2;"),[],15);
    good("negative division and remainder",main('printf("%d\\n",-7/3); return -7%3;'),[-2],-1);
    good("short circuit",main("return (0 && 1/0) || (1 || 10/0);"),[],1);
    good("unary and logical",main("return !0 + (+4) * -2 + (2==3 || 1 && 7);"),[],-6);
    good("comparisons",main("return 2>=1 && 3<5 && 7>3 && 2<=4 && 3!=4 && 0==0;"),[],1);
    good("nested loops",main("int s=0; for(int i=0;i<4;++i){int j=0;while(j<5){j++;if(j<2)continue;if(j==4)break;s+=j;}}return s;"),[],20);
    good("empty for clauses",main("int i=0;for(;;){++i;if(i==3)break;}return i;"),[],3);
    good("compound assignment",main("int n; n=2; n*=9; n-=1; n/=2; n%=5; n--; --n; return n;"),[],1);
    good("shadow",main('int x=4; {int x=5;printf("%d\\n",x);} return x;'),[5],4);
    good("comments and CRLF",main("/* коментар\n **/ int a=7; // x\r\n return a;"),[],7);
    good("fall through main",main(";"),[]);
    good("multiple calls",'int f(int x){return x+1;} int g(void){return 3;} int main(){f(0);return f(f(g()));}',[],5);
    good("python keywords",main("int class=9, def=3;return class+def;"),[],12);
    good("defined MiniC wrap",main("return 2147483647+1;"),[],-2147483648,false);
    invalid("syntax",example("06_syntax"),"syntax",/unexpected/,4);
    invalid("semantic",example("07_semantic"),"semantic",/оголошено/,5);
    invalid("runtime",example("08_runtime"),"runtime",/нуль/,5);
    invalid("bad character",main("return @;"),"lex",/символ/,2);
    invalid("unterminated comment",main("/* x\n a"),"lex",/коментар/,2);
    invalid("missing semicolon",main("return 1"),"syntax");
    invalid("unexpected EOF","int main(){\n","syntax",/end of file/,2);
    invalid("duplicate",main("int i=1,i=2;"),"semantic",/Повторне/);
    invalid("bad scope",main("{int x=0;}return x;"),"semantic",/оголошено/);
    invalid("for scope",main("for(int i=0;i<1;i++);return i;"),"semantic",/оголошено/);
    invalid("unreachable reference",main("if(0) return y; return 1;"),"semantic");
    invalid("uninitialized",main("int x;return x;"),"runtime",/значення/);
    invalid("break outside loop",main("break;"),"semantic");
    invalid("continue outside loop",main("continue;"),"semantic");
    invalid("no main","int f(){return 1;}","semantic");
    invalid("arity","int f(int x){return x;} int main(){return f();}","semantic");
    invalid("missing return","int f(){} int main(){return f();}","runtime");
    invalid("missing function",main("return f(1);"),"semantic");
    invalid("repeated parameter","int f(int a,int a){return a;}int main(){}","semantic");
    invalid("integer out of range",main("return 2147483648;"),"semantic");
    invalid("infinite loop",main("while(1) ;"),"runtime",/кроків/);
    invalid("call limit",main("return main();"),"runtime",/Глибина/);
    invalid("size limit"," ".repeat(32769),"limit");
    invalid("NUL",main("return 1;\0"),"limit");
    invalid("tree depth",main("return "+"1+".repeat(100)+"0;"),"limit");
    good("repeated parser use",main("return 42;"),[],42);
    console.log(`PASS: ${count} cases. ${compared} compared with C. Native and WebAssembly checked.`);
} finally {fs.rmSync(temp,{recursive:true,force:true});}
