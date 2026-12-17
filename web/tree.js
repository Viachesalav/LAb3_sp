"use strict";
// Кожне піддерево отримує власну смугу шириною не меншою за суму смуг дітей.
function treeView(onPick) {
    const svg = document.getElementById("canvas"), graph=document.getElementById("graph");
    const zoomBar = document.querySelector(".zoom");
    const ns="http://www.w3.org/2000/svg";
    const colors = {
        root:["#5848cf","#493bc2","#ffffff"], structure:["#edeaff","#b4a9f0","#4d3faf"],
        variable:["#e1f7ef","#80cdb7","#08694f"], literal:["#e5f1ff","#8bb3e4","#15579e"],
        operation:["#fff0df","#eeb37c","#a74b0b"], flow:["#fce8f0","#eaa8c6","#9c3167"]
    };
    const group = {Program:"root",Param:"variable",Name:"variable",Var:"variable",Decl:"variable",
        Number:"literal",Binary:"operation",Unary:"operation",Assign:"operation",Update:"operation",
        Return:"flow",If:"flow",While:"flow",For:"flow",Break:"flow",Continue:"flow"};
    function label(n) {
        const v=n.value.length>15 ? n.value.slice(0,14)+"…" : n.value;
        const names={Program:"Program",Function:v+"()", Params:n.children.length?"Params":"Params ∅",
            Block:"{  }  Block",Decl:"int",Var:"Var  "+v,Param:"int "+v,Print:"printf",Name:v,
            Number:v,Binary:v,Unary:"u "+v,Update:v,Assign:v,Call:v+"()",Return:"return",
            For:"for",While:"while",If:"if",Break:"break",Continue:"continue",Empty:";"};
        return names[n.kind] || n.kind;
    }
    let width, height, scale, tx, ty, drag;
    function element(parent, kind, attrs, text) {
        const el=document.createElementNS(ns,kind);
        for (const [key,val] of Object.entries(attrs)) el.setAttribute(key,val);
        if (text!==undefined) el.textContent=text;
        parent.append(el);
        return el;
    }
    function transform() {
        graph.setAttribute("transform",`translate(${tx} ${ty}) scale(${scale})`);
    }
    function fit() {
        const {clientWidth:w,clientHeight:h}=svg;
        if (!width || !w || !h) return;
        scale=Math.min(1.36,(w-36)/width,(h-65)/height);
        tx=(w-width*scale)/2;
        ty=(h-height*scale)/2-6;
        transform();
    }
    function zoom(factor, x=svg.clientWidth/2, y=svg.clientHeight/2) {
        if (!width) return;
        const next=Math.max(Math.min(0.1, scale),Math.min(4,scale*factor));
        const ratio=next/scale;
        tx=x-(x-tx)*ratio; ty=y-(y-ty)*ratio; scale=next;
        transform();
    }
    function draw(root, size, message) {
        graph.replaceChildren();
        const empty=document.getElementById("empty");
        empty.hidden=!!root;
        empty.textContent=message || "";
        zoomBar.hidden=!root;
        document.getElementById("nodeCount").textContent=root ? "AST  /  "+size : "";
        width=height=0;
        if (!root) return;
        const gap=16, row=67, box=36;
        function measure(n,depth) {
            const kids=n.children.map(c=>measure(c,depth+1));
            const text=label(n), w=Math.max(49,Math.ceil(text.length*8.6)+30);
            const total=kids.reduce((a,b)=>a+b.span,0)+Math.max(0,kids.length-1)*gap;
            height=Math.max(height,row*depth+box);
            return {n,kids,text,w,total,span:Math.max(w,total),y:depth*row+box/2};
        }
        const layout=measure(root,0);
        width=layout.span;
        const links=element(graph,"g",{"aria-hidden":"true"});
        const boxes=element(graph,"g",{});
        function place(item,left,parent,ancestors) {
            const {n,text,w,y,span,kids,total}=item, x=left+span/2;
            let path;
            if (parent) {
                const mid=(parent.y+y)/2;
                path=element(links,"path",{d:`M ${parent.x} ${parent.y+box/2} C ${parent.x} ${mid+7}, ${x} ${mid-7}, ${x} ${y-box/2}`});
            }
            const [bg,stroke,fg]=colors[group[n.kind]||"structure"];
            const title=`${n.kind} ${n.value} · рядок ${n.line}, стовпець ${n.col}`;
            const g=element(boxes,"g",{tabindex:0,role:"button","aria-label":title,"data-id":n.id});
            element(g,"title",{},title);
            element(g,"rect",{x:x-w/2,y:y-box/2,width:w,height:box,rx:9,fill:bg,stroke,"stroke-width":1.35});
            element(g,"text",{x,y:y+5,fill:fg,"text-anchor":"middle"},text);
            const chain=path ? [...ancestors,path] : ancestors;
            function pick() {
                graph.querySelectorAll(".chosen").forEach(el=>el.classList.remove("chosen"));
                for (const el of [...chain,g]) el.classList.add("chosen");
                onPick(n);
            }
            g.addEventListener("click",pick);
            g.addEventListener("keydown",e=>{if(["Enter"," "].includes(e.key)) {e.preventDefault();pick();}});
            let childLeft=left+(span-total)/2;
            for (const c of kids) {
                place(c,childLeft,{x,y},chain);
                childLeft+=c.span+gap;
            }
        }
        place(layout,0,null,[]);
        fit();
    }
    svg.addEventListener("wheel",e=>{
        if (!width) return;
        e.preventDefault();
        const r=svg.getBoundingClientRect();
        zoom(e.deltaY<0?1.13:1/1.13,e.clientX-r.left,e.clientY-r.top);
    },{passive:false});
    svg.onpointerdown=e=>{
        if (e.target.closest("[data-id]") || !width) return;
        drag=[e.clientX-tx,e.clientY-ty];svg.setPointerCapture(e.pointerId);
    };
    svg.onpointermove=e=>{if(drag){tx=e.clientX-drag[0];ty=e.clientY-drag[1];transform();}};
    svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=()=>{drag=null;};
    document.getElementById("fit").onclick=fit;
    document.getElementById("plus").onclick=()=>zoom(1.25);
    document.getElementById("minus").onclick=()=>zoom(0.8);
    new ResizeObserver(fit).observe(svg);
    return {draw,fit};
}
