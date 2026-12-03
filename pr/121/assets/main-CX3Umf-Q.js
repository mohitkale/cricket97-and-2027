import"./modulepreload-polyfill-B5Qt9EMX.js";import{V as ce,P as ue,s as z,a as de,n as me,M as I,b as pe,r as he,T as B,c as ve,d as be,L as fe,e as ye,E as X,A as ge,f as Se,w as we,i as Ee,l as ke,g as Ce,h as ee,v as qe,j as Le,k as $e,O as Pe,m as Te,o as Y}from"./theme-xZmePV7o.js";import{F as Ae}from"./first-ball-assets-CU9jGW3O.js";const Me="1.0.0",b=e=>e.map(o=>`<option value="${o}">${String(o).replace(/^./,n=>n.toUpperCase())}</option>`).join("");function Oe(e,o){return`
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${e}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <input type="hidden" name="edition" value="2027" />
        
        <div class="menu-row">
          <label>Players<select name="mode">${b(be)}</select></label>
          <label>Overs per side<select name="overs">${b(I[2027].overs)}</select></label>
          <label>Your team<select name="batting">${b(B)}</select></label>
          <label>Opposition<select name="fielding">${b(B)}</select></label>
          <label data-modern>Venue<select name="venue">${Object.entries(ce).map(([n,d])=>`<option value="${n}">${d.name}</option>`).join("")}</select></label>
          <label>Pitch<select name="surface">${Object.entries(ue).map(([n,d])=>`<option value="${n}">${d}</option>`).join("")}</select></label>
          <label data-modern>Time<select name="lighting">${b(fe)}</select></label>
          <label>Difficulty<select name="assist">${b(["casual","classic","pro"])}</select></label>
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
          <p>Players 1–11 play. Use the arrows to change the order or bring in a reserve.</p>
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
    </section>`}function xe(e,o){const n=e.querySelector("form"),d=e.querySelector("#editor-team"),K=e.querySelector("#editor-players"),h=e.querySelector("#editor-status"),F=e.querySelector("#setup-status");if(!n||!d||!K||!h||!F)throw new Error("Missing match setup controls");let u=o;const r=a=>n.elements.namedItem(a),re=n.elements.namedItem("edition"),U=e.querySelector("#match-setup-title"),_=e.querySelector("#format-label"),C=()=>({mode:r("mode").value,batting:r("batting").value,fielding:r("fielding").value,overs:Number(r("overs").value),venue:r("venue").value,surface:r("surface").value,lighting:r("lighting").value,assist:r("assist").value,...u==="1997"&&r("aspect").value==="4:3"&&{aspect:"4:3"}}),q=()=>d.value;let m=[];function N(){const a=m.map((t,l)=>{const i=document.createElement("li"),v=document.createElement("span");v.textContent=`${l+1}. ${t.gender==="male"?"M":"F"}`,i.append(v);for(const s of["name","batting","fielding"]){const c=document.createElement("input"),p=document.createElement("label");p.textContent=s==="name"?"Name":s==="batting"?"Batting":"Fielding",c.value=String(t[s]),s==="name"?(c.maxLength=40,c.addEventListener("input",()=>{t.name=c.value})):(c.type="number",c.min="0",c.max="100",c.addEventListener("input",()=>{t[s]=c.valueAsNumber})),p.append(c),i.append(p)}for(const s of[-1,1]){const c=l+s,p=document.createElement("button");p.type="button",p.textContent=s<0?"↑":"↓",p.setAttribute("aria-label",`Move player ${l+1} ${s<0?"up":"down"}`),p.disabled=c<0||c>=m.length,p.addEventListener("click",()=>{const Q=m[c];Q&&(m[l]=Q,m[c]=t,N())}),i.append(p)}return i});K?.replaceChildren(...a)}function G(){m=ve(q(),C().mode),h&&(h.textContent=""),N()}function J(){const a=r("batting"),t=r("fielding");a.value===t.value&&(t.value=B.find(i=>i!==a.value)??"");for(const i of t.options)i.disabled=i.value===a.value;if(!d)return;const l=d.value;d.innerHTML=b([a.value,t.value]),[a.value,t.value].includes(l)&&(d.value=l),G()}function V(a){u=a,re.value=u;const t=I[u],l=he(u);r("overs").innerHTML=b(t.overs);for(const[v,s]of Object.entries(l))r(v).value=String(s);r("aspect").value=l.aspect??"";for(const v of e.querySelectorAll("[data-modern]"))v.hidden=u!=="2027";const i=e.querySelector("[data-retro]");i&&(i.hidden=u!=="1997"),U&&(U.textContent=`Cricket ${u}`),_&&(_.textContent=t.label),J()}V(o);for(const a of["mode","batting","fielding"])r(a).addEventListener("change",J);d.addEventListener("change",G);function j(a){try{return m=z(q(),C().mode,a),h&&(h.textContent=`${q()} team saved.`),!0}catch(t){return h&&(h.textContent=t instanceof Error?t.message:"Could not save the team."),!1}}e.querySelector("#save-team")?.addEventListener("click",()=>j(m)),e.querySelector("#import-team")?.addEventListener("change",async a=>{const t=a.currentTarget,l=t.files?.[0];if(l)try{if(l.size>32e3)throw new Error("Team JSON must be smaller than 32 kB.");j(JSON.parse(await l.text()))&&N()}catch(i){h.textContent=i instanceof Error?i.message:"Could not import the team."}finally{t.value=""}}),e.querySelector("#export-team")?.addEventListener("click",()=>{if(!j(m))return;const a=URL.createObjectURL(new Blob([JSON.stringify(m,null,2)],{type:"application/json"})),t=document.createElement("a");t.href=a,t.download=`cricket-${q().toLowerCase()}-${C().mode}.json`,t.click(),setTimeout(()=>URL.revokeObjectURL(a),1e3)});const S=e.querySelector("#toss");return n.addEventListener("submit",a=>{try{const t=C();z(q(),t.mode,m),de(t,u),a.submitter?.getAttribute("name")==="match"&&S&&(a.preventDefault(),S.showModal())}catch(t){a.preventDefault(),F.textContent=t instanceof Error?t.message:"Could not save the match setup."}}),S?.querySelector("form")?.addEventListener("submit",a=>{if(a.submitter?.getAttribute("value")!=="toss")return;a.preventDefault();const t=S.querySelector('[name="call"]')?.value,l=S.querySelector('[name="decision"]')?.value,i=crypto.getRandomValues(new Uint8Array(1))[0]??0,v=me(C(),t,l,i%2?"heads":"tails",I[u].ruleSet);if(pe(v)){const s=new URL(n.action);s.searchParams.set("match","1"),u==="1997"&&(s.searchParams.set("edition",u),s.searchParams.set("preview","1997")),location.assign(s)}else{const s=S.querySelector("#toss-status");s&&(s.textContent="Could not save the match. Check your browser storage.")}}),V}const te=document.querySelector("#app");if(!te)throw new Error("Missing #app element");const w="/cricket97-and-2027/pr/121/",Re=new URLSearchParams(location.search),D=Te(),ae=w+Pe,Ne=Re.get("edition")==="1997";Ne&&!D&&location.replace(ae);const oe="2027",ne=ye(),se=ne?.match.rules.id==="1997-odi",je=ne&&(!se||D),Ie=se?"&edition=1997&preview=1997":"";te.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${w}play/?quick=1">Quick Play</a>
        ${je?`<a href="${w}play/?match=1${Ie}">Resume match</a>`:""}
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
          ${[...X].reverse().map(({id:e,name:o})=>`<option value="${e}">${o}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${Oe(w)}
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
          ${Object.entries(ge).map(([e,{label:o}])=>`<option value="${e}">${o}</option>`).join("")}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="credits" aria-labelledby="credits-title">
      <header><h1 id="credits-title" tabindex="-1">Credits</h1><p>Cricket: Then. Now. Always. · v${Me}</p></header>
      <div class="menu-actions">
        <p>Character and motion assets include work by Quaternius, Grab3D, Cesium, and project contributors. Sky panoramas come from Poly Haven contributors.</p>
        <p>The cricket crowd was recorded by OroborosNZ. Original commentary was synthesized offline with eSpeak NG and Piper.</p>
        <p>The game collects no player data. Match saves, rosters, and settings stay in this browser.</p>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/ASSETS.md">Full asset credits and licences</a>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/PRIVACY.md">Game data and privacy</a>
        <a class="primary" href="#home">Back</a>
      </div>
    </section>
  </main>`;const Z=document.querySelector("#match-setup"),Be=Z&&xe(Z,oe),P=document.querySelector("#edition-choice"),ie=document.querySelector("#continue-edition"),L=document.querySelector("#setting-assist"),H=document.querySelector("#setting-trail"),M=document.querySelector("#setting-quality"),A=document.querySelector("#setting-sound"),T=document.querySelector("#setting-palette"),$=document.querySelector("#setting-motion"),O=document.querySelector("#setting-casual-speed"),x=document.querySelector("#control-action"),De=document.querySelectorAll(".home > .menu-panel");if(!P||!ie||!L||!H||!M||!A||!T||!$||!O||!x)throw new Error("Missing menu controls");P.value=oe;function le(e){const o=["#edition","#match-setup","#settings","#controls","#credits"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=o==="#edition"||o==="#match-setup"?P?.value:"2027";for(const n of De)n.hidden=`#${n.id}`!==o,!n.hidden&&e&&n.querySelector("h1")?.focus()}P.addEventListener("change",()=>{const e=X.find(({id:o})=>o===P.value);e&&(document.documentElement.dataset.edition=e.id,ie.href=e.id==="1997"&&!D?ae:"#match-setup",Be?.("2027"))});const y=Se();L.value=y.assist;H.value=y.trail?"on":"off";M.value=y.quality;A.value=y.sound?"on":"off";T.value=y.highContrast?"contrast":"standard";$.value=y.motion;O.value=String(y.casualSpeed);document.documentElement.toggleAttribute("data-high-contrast",y.highContrast);T.addEventListener("change",()=>{document.documentElement.toggleAttribute("data-high-contrast",T.value==="contrast")});let f;function R(){if(A?.value!=="on"||document.hidden){f?.pause();return}f||(f=new Audio(`/cricket97-and-2027/pr/121/assets/${Ae.menu}`),f.loop=!0,f.volume=.24),f.play().catch(()=>{})}document.addEventListener("pointerdown",R,{once:!0});document.addEventListener("keydown",R,{once:!0});document.addEventListener("visibilitychange",()=>{f&&R()});A.addEventListener("change",R);window.addEventListener("pagehide",()=>f?.pause());document.querySelector("#save-settings")?.addEventListener("click",()=>{we({assist:L.value==="classic"||L.value==="pro"?L.value:"casual",trail:H.value==="on",sound:A.value==="on",quality:Ee(M.value)?M.value:"auto",highContrast:T.value==="contrast",motion:$.value==="reduce"||$.value==="full"?$.value:"system",casualSpeed:O.value==="0.7"?.7:O.value==="0.85"?.85:1})});window.addEventListener("hashchange",()=>le(!0));le(!!location.hash);let E=ke(),g=!1;const W=document.querySelector("#assigned-key");function k(){const e=x?.value,o=E[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");W&&(W.textContent=g?"Press a key, or Escape to cancel.":`Current key: ${o}`)}x.addEventListener("change",()=>{g=!1,k()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(g=!1,k())});document.querySelector("#assign-key")?.addEventListener("click",()=>{g=!0,k()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{g=!1,E=Ce(),ee(E),k()});window.addEventListener("keydown",e=>{!g||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!qe(e.code)||(e.preventDefault(),g=!1,e.code!=="Escape"&&(E=Le(E,x.value,e.code),ee(E)),k())});$e(e=>{const o=document.querySelector("dialog[open]");if(o){e==="back"?o.close():Y(e,o);return}if(e==="back"){const n={"#controls":"settings","#match-setup":"edition"};location.hash=n[location.hash]??"home"}else{const n=document.querySelector(".home > .menu-panel:not([hidden])");n&&Y(e,n)}});k();
