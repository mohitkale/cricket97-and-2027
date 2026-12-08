import"./modulepreload-polyfill-B5Qt9EMX.js";import{V as de,P as me,s as z,a as pe,n as he,M as j,b as ve,r as be,t as Y,c as fe,d as ye,T as X,L as ge,e as Se,E as te,A as we,f as Ee,w as ke,i as Ce,l as qe,g as Le,h as ae,v as $e,j as Pe,k as Te,O as Me,m as Ae,o as Z}from"./theme-Bczg1yDA.js";import{F as Oe}from"./first-ball-assets-Bx6Brap6.js";const xe="1.1.0",v=e=>e.map(o=>`<option value="${o}">${String(o).replace(/^./,n=>n.toUpperCase())}</option>`).join("");function Ne(e,o){return`
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${e}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <input type="hidden" name="edition" value="2027" />
        
        <div class="menu-row">
          <label>Players<select name="mode">${v(ye)}</select></label>
          <label>Overs per side<select name="overs">${v(j[2027].overs)}</select></label>
          <label>Your team<select name="batting">${v(X)}</select></label>
          <label>Opposition<select name="fielding">${v(X)}</select></label>
          <label data-modern>Venue<select name="venue">${Object.entries(de).map(([n,m])=>`<option value="${n}">${m.name}</option>`).join("")}</select></label>
          <label>Pitch<select name="surface">${Object.entries(me).map(([n,m])=>`<option value="${n}">${m}</option>`).join("")}</select></label>
          <label data-modern>Time<select name="lighting">${v(ge)}</select></label>
          <label>Difficulty<select name="assist">${v(["casual","classic","pro"])}</select></label>
          <label data-retro hidden>Picture<select name="aspect"><option value="">Fill screen</option><option value="4:3">4:3 with borders</option></select></label>
          <p id="format-label">Twenty20 rules</p>
        </div>
        <button class="primary" name="match" value="1">Play match</button>
        <div class="menu-row">
          <button>Practise batting</button>
          <button name="role" value="bowl">Practise bowling</button>
        </div>
        <p role="status" id="setup-status"></p>
        <details class="roster-editor">
          <summary>Edit teams and batting order</summary>
          <label>Team to edit<select id="editor-team"></select></label>
          <p id="editor-hint">Players 1–11 play. Use the arrows to change the order or bring in a reserve.</p>
          <ol id="editor-players"></ol>
          <div class="menu-row">
            <button type="button" id="save-team">Save team</button>
            <button type="button" id="export-team">Export JSON</button>
          </div>
          <label>Import JSON<input id="import-team" type="file" accept=".json,application/json" /></label>
          <p role="status" id="editor-status"></p>
        </details>
        <a href="#edition">Back</a>
      </form>
      <dialog id="toss" aria-labelledby="toss-title">
        <form method="dialog" class="menu-panel">
          <h2 id="toss-title">Toss</h2>
          <div class="menu-actions">
            <label>Call<select name="call"><option value="heads">Heads</option><option value="tails">Tails</option></select></label>
            <label>If you win<select name="decision"><option value="bat">Bat first</option><option value="bowl">Bowl first</option></select></label>
            <button class="primary" value="toss">Flip coin</button>
            <button value="cancel">Back</button>
            <p role="status" id="toss-status"></p>
          </div>
        </form>
      </dialog>
    </section>`}function Re(e,o){const n=e.querySelector("form"),m=e.querySelector("#editor-team"),H=e.querySelector("#editor-players"),b=e.querySelector("#editor-status"),U=e.querySelector("#editor-hint"),F=e.querySelector("#setup-status");if(!n||!m||!H||!b||!F)throw new Error("Missing match setup controls");let l=o;const r=a=>n.elements.namedItem(a),ue=n.elements.namedItem("edition"),K=e.querySelector("#match-setup-title"),G=e.querySelector("#format-label"),C=()=>({mode:r("mode").value,batting:r("batting").value,fielding:r("fielding").value,overs:Number(r("overs").value),venue:r("venue").value,surface:r("surface").value,lighting:r("lighting").value,assist:r("assist").value,...l==="1997"&&r("aspect").value==="4:3"&&{aspect:"4:3"}}),q=()=>m.value;let d=[];function R(){const a=d.map((t,c)=>{const i=document.createElement("li"),p=document.createElement("span");p.textContent=`${c+1}. ${t.gender==="male"?"M":"F"}`,i.append(p);for(const s of["name","batting","fielding"]){const u=document.createElement("input"),h=document.createElement("label");h.textContent=s==="name"?"Name":s==="batting"?"Batting":"Fielding",u.value=String(t[s]),s==="name"?(u.maxLength=40,u.addEventListener("input",()=>{t.name=u.value})):(u.type="number",u.min="0",u.max="100",u.addEventListener("input",()=>{t[s]=u.valueAsNumber})),h.append(u),i.append(h)}for(const s of[-1,1]){const u=c+s,h=document.createElement("button");h.type="button",h.textContent=s<0?"↑":"↓",h.setAttribute("aria-label",`Move player ${c+1} ${s<0?"up":"down"}`),h.disabled=u<0||u>=d.length,h.addEventListener("click",()=>{const Q=d[u];Q&&(d[c]=Q,d[u]=t,R())}),i.append(h)}return i});H?.replaceChildren(...a)}function _(){d=fe(q(),C().mode,l),U&&(U.textContent=d.length===11?"Team NGP uses this XI in every player mode. Use the arrows to change the batting order.":"Players 1–11 play. Use the arrows to change the order or bring in a reserve."),b&&(b.textContent=""),R()}function J(){const a=r("batting"),t=r("fielding");a.value===t.value&&(t.value=Y(l).find(i=>i!==a.value)??"");for(const i of t.options)i.disabled=i.value===a.value;if(!m)return;const c=m.value;m.innerHTML=v([a.value,t.value]),[a.value,t.value].includes(c)&&(m.value=c),_()}function V(a){l=a,ue.value=l;const t=j[l],c=be(l);for(const p of["batting","fielding"])r(p).innerHTML=v(Y(l));r("overs").innerHTML=v(t.overs);for(const[p,s]of Object.entries(c))r(p).value=String(s);r("aspect").value=c.aspect??"";for(const p of e.querySelectorAll("[data-modern]"))p.hidden=l!=="2027";const i=e.querySelector("[data-retro]");i&&(i.hidden=l!=="1997"),K&&(K.textContent=`Cricket ${l}`),G&&(G.textContent=t.label),J()}V(o);for(const a of["mode","batting","fielding"])r(a).addEventListener("change",J);m.addEventListener("change",_);function I(a){try{return d=z(q(),C().mode,a,l),b&&(b.textContent=`${q()} team saved.`),!0}catch(t){return b&&(b.textContent=t instanceof Error?t.message:"Could not save the team."),!1}}e.querySelector("#save-team")?.addEventListener("click",()=>I(d)),e.querySelector("#import-team")?.addEventListener("change",async a=>{const t=a.currentTarget,c=t.files?.[0];if(c)try{if(c.size>32e3)throw new Error("Team JSON must be smaller than 32 kB.");I(JSON.parse(await c.text()))&&R()}catch(i){b.textContent=i instanceof Error?i.message:"Could not import the team."}finally{t.value=""}}),e.querySelector("#export-team")?.addEventListener("click",()=>{if(!I(d))return;const a=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:"application/json"})),t=document.createElement("a");t.href=a,t.download=`cricket-${q().toLowerCase()}-${C().mode}.json`,t.click(),setTimeout(()=>URL.revokeObjectURL(a),1e3)});const S=e.querySelector("#toss");return n.addEventListener("submit",a=>{try{const t=C();z(q(),t.mode,d),pe(t,l),a.submitter?.getAttribute("name")==="match"&&S&&(a.preventDefault(),S.showModal())}catch(t){a.preventDefault(),F.textContent=t instanceof Error?t.message:"Could not save the match setup."}}),S?.querySelector("form")?.addEventListener("submit",a=>{if(a.submitter?.getAttribute("value")!=="toss")return;a.preventDefault();const t=S.querySelector('[name="call"]')?.value,c=S.querySelector('[name="decision"]')?.value,i=crypto.getRandomValues(new Uint8Array(1))[0]??0,p=he(C(),t,c,i%2?"heads":"tails",j[l].ruleSet);if(ve(p)){const s=new URL(n.action);s.searchParams.set("match","1"),l==="1997"&&(s.searchParams.set("edition",l),s.searchParams.set("preview","1997")),location.assign(s)}else{const s=S.querySelector("#toss-status");s&&(s.textContent="Could not save the match. Check your browser storage.")}}),V}const oe=document.querySelector("#app");if(!oe)throw new Error("Missing #app element");const w="/cricket97-and-2027/pr/123/",Ie=new URLSearchParams(location.search),B=Ae(),ne=w+Me,je=Ie.get("edition")==="1997";je&&!B&&location.replace(ne);const se="2027",ie=Se(),le=ie?.match.rules.id==="1997-odi",Be=ie&&(!le||B),De=le?"&edition=1997&preview=1997":"";oe.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${w}play/?quick=1">Quick Play</a>
        ${Be?`<a href="${w}play/?match=1${De}">Resume match</a>`:""}
        <div class="menu-row"><a href="#edition">Set up match</a><a href="#settings">Settings</a></div>
        <a href="${w}play/">Practice batting or bowling</a>
        <a href="${w}play/?lesson=batting">Learn to play</a>
        <div class="menu-row">
          <a href="#credits">Credits</a>
          <a href="https://github.com/mohitkale/cricket97-and-2027/issues/new?template=bug.yml">Play feedback</a>
        </div>
      </div>
    </section>
    <section class="menu-panel" id="edition" aria-labelledby="edition-title">
      <header><h1 id="edition-title" tabindex="-1">Choose an edition</h1></header>
      <div class="menu-actions">
        <label>Edition<select id="edition-choice">
          ${[...te].reverse().map(({id:e,name:o})=>`<option value="${e}">${o}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${Ne(w)}
    <section class="menu-panel" id="settings" aria-labelledby="settings-title">
      <header><h1 id="settings-title" tabindex="-1">Settings</h1></header>
      <div class="menu-actions">
        <label>Batting assist<select id="setting-assist">
          <option value="casual">Casual</option><option value="classic">Classic</option><option value="pro">Pro</option>
        </select></label>
        <label>Ball trail<select id="setting-trail"><option value="on">On</option><option value="off">Off</option></select></label>
        <label>Sound<select id="setting-sound"><option value="on">On</option><option value="off">Off</option></select></label>
        <label>Graphics quality<select id="setting-quality"><option value="auto">Auto</option><option value="phone-low">Performance</option><option value="phone">Balanced</option><option value="desktop">High</option></select></label>
        <label>Palette<select id="setting-palette"><option value="standard">Standard</option><option value="contrast">High contrast</option></select></label>
        <label>Motion<select id="setting-motion"><option value="system">System setting</option><option value="reduce">Reduced</option><option value="full">Full</option></select></label>
        <label>Casual play speed<select id="setting-casual-speed"><option value="1">Normal</option><option value="0.85">85%</option><option value="0.7">70%</option></select></label>
        <a href="#controls">Keyboard controls</a>
        <a class="primary" href="#home" id="save-settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="controls" aria-labelledby="controls-title">
      <header><h1 id="controls-title" tabindex="-1">Keyboard controls</h1></header>
      <div class="menu-actions">
        <label>Action<select id="control-action">
          ${Object.entries(we).map(([e,{label:o}])=>`<option value="${e}">${o}</option>`).join("")}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="credits" aria-labelledby="credits-title">
      <header><h1 id="credits-title" tabindex="-1">Credits</h1><p>Cricket: Then. Now. Always. · v${xe}</p></header>
      <div class="menu-actions">
        <p>Character and motion assets include work by Quaternius, Grab3D, Cesium, and project contributors. Sky panoramas come from Poly Haven contributors.</p>
        <p>The cricket crowd was recorded by OroborosNZ. Original commentary was synthesized offline with eSpeak NG and Piper.</p>
        <p>The game collects no player data. Match saves, rosters, and settings stay in this browser.</p>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/ASSETS.md">Full asset credits and licences</a>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/PRIVACY.md">Game data and privacy</a>
        <a class="primary" href="#home">Back</a>
      </div>
    </section>
  </main>`;const W=document.querySelector("#match-setup"),He=W&&Re(W,se),P=document.querySelector("#edition-choice"),re=document.querySelector("#continue-edition"),L=document.querySelector("#setting-assist"),D=document.querySelector("#setting-trail"),A=document.querySelector("#setting-quality"),M=document.querySelector("#setting-sound"),T=document.querySelector("#setting-palette"),$=document.querySelector("#setting-motion"),O=document.querySelector("#setting-casual-speed"),x=document.querySelector("#control-action"),Ue=document.querySelectorAll(".home > .menu-panel");if(!P||!re||!L||!D||!A||!M||!T||!$||!O||!x)throw new Error("Missing menu controls");P.value=se;function ce(e){const o=["#edition","#match-setup","#settings","#controls","#credits"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=o==="#edition"||o==="#match-setup"?P?.value:"2027";for(const n of Ue)n.hidden=`#${n.id}`!==o,!n.hidden&&e&&n.querySelector("h1")?.focus()}P.addEventListener("change",()=>{const e=te.find(({id:o})=>o===P.value);e&&(document.documentElement.dataset.edition=e.id,re.href=e.id==="1997"&&!B?ne:"#match-setup",He?.("2027"))});const y=Ee();L.value=y.assist;D.value=y.trail?"on":"off";A.value=y.quality;M.value=y.sound?"on":"off";T.value=y.highContrast?"contrast":"standard";$.value=y.motion;O.value=String(y.casualSpeed);document.documentElement.toggleAttribute("data-high-contrast",y.highContrast);T.addEventListener("change",()=>{document.documentElement.toggleAttribute("data-high-contrast",T.value==="contrast")});let f;function N(){if(M?.value!=="on"||document.hidden){f?.pause();return}f||(f=new Audio(`/cricket97-and-2027/pr/123/assets/${Oe.menu}`),f.loop=!0,f.volume=.24),f.play().catch(()=>{})}document.addEventListener("pointerdown",N,{once:!0});document.addEventListener("keydown",N,{once:!0});document.addEventListener("visibilitychange",()=>{f&&N()});M.addEventListener("change",N);window.addEventListener("pagehide",()=>f?.pause());document.querySelector("#save-settings")?.addEventListener("click",()=>{ke({assist:L.value==="classic"||L.value==="pro"?L.value:"casual",trail:D.value==="on",sound:M.value==="on",quality:Ce(A.value)?A.value:"auto",highContrast:T.value==="contrast",motion:$.value==="reduce"||$.value==="full"?$.value:"system",casualSpeed:O.value==="0.7"?.7:O.value==="0.85"?.85:1})});window.addEventListener("hashchange",()=>ce(!0));ce(!!location.hash);let E=qe(),g=!1;const ee=document.querySelector("#assigned-key");function k(){const e=x?.value,o=E[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");ee&&(ee.textContent=g?"Press a key, or Escape to cancel.":`Current key: ${o}`)}x.addEventListener("change",()=>{g=!1,k()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(g=!1,k())});document.querySelector("#assign-key")?.addEventListener("click",()=>{g=!0,k()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{g=!1,E=Le(),ae(E),k()});window.addEventListener("keydown",e=>{!g||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!$e(e.code)||(e.preventDefault(),g=!1,e.code!=="Escape"&&(E=Pe(E,x.value,e.code),ae(E)),k())});Te(e=>{const o=document.querySelector("dialog[open]");if(o){e==="back"?o.close():Z(e,o);return}if(e==="back"){const n={"#controls":"settings","#match-setup":"edition"};location.hash=n[location.hash]??"home"}else{const n=document.querySelector(".home > .menu-panel:not([hidden])");n&&Z(e,n)}});k();
