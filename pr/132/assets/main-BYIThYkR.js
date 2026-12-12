import"./modulepreload-polyfill-B5Qt9EMX.js";import{V as me,P as pe,s as z,a as he,n as ve,M as j,b as be,r as fe,t as Y,c as ye,S as X,d as ge,T as Z,L as Se,e as we,E as ae,A as Ee,f as ke,w as Ce,i as Le,l as qe,g as $e,h as ne,v as Pe,j as Te,k as Me,O as Oe,m as Ae,o as W}from"./theme-Ds6fx5qZ.js";import{F as xe}from"./first-ball-assets-BpRq4PF6.js";const Ne="1.1.0",v=e=>e.map(o=>`<option value="${o}">${String(o).replace(/^./,s=>s.toUpperCase())}</option>`).join("");function Ie(e,o){return`
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${e}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <input type="hidden" name="edition" value="2027" />
        
        <div class="menu-row">
          <label>Players<select name="mode">${v(ge)}</select></label>
          <label>Overs per side<select name="overs">${v(j[2027].overs)}</select></label>
          <label>Your team<select name="batting">${v(Z)}</select></label>
          <label>Opposition<select name="fielding">${v(Z)}</select></label>
          <label data-modern>Venue<select name="venue">${Object.entries(me).map(([s,p])=>`<option value="${s}">${p.name}</option>`).join("")}</select></label>
          <label>Pitch<select name="surface">${Object.entries(pe).map(([s,p])=>`<option value="${s}">${p}</option>`).join("")}</select></label>
          <label data-modern>Time<select name="lighting">${v(Se)}</select></label>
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
    </section>`}function Re(e,o){const s=e.querySelector("form"),p=e.querySelector("#editor-team"),H=e.querySelector("#editor-players"),b=e.querySelector("#editor-status"),K=e.querySelector("#editor-hint"),U=e.querySelector("#setup-status");if(!s||!p||!H||!b||!U)throw new Error("Missing match setup controls");let i=o;const c=n=>s.elements.namedItem(n),de=s.elements.namedItem("edition"),F=e.querySelector("#match-setup-title"),_=e.querySelector("#format-label"),C=()=>({mode:c("mode").value,batting:c("batting").value,fielding:c("fielding").value,overs:Number(c("overs").value),venue:c("venue").value,surface:c("surface").value,lighting:c("lighting").value,assist:c("assist").value,...i==="1997"&&c("aspect").value==="4:3"&&{aspect:"4:3"}}),L=()=>p.value;let m=[];function I(){const n=m.map((t,u)=>{const l=document.createElement("li"),h=document.createElement("span");h.textContent=`${u+1}. ${t.gender==="male"?"M":"F"}`,l.append(h);for(const r of["name","batting","fielding"]){const a=document.createElement("input"),d=document.createElement("label");d.textContent=r==="name"?"Name":r==="batting"?"Batting":"Fielding",a.value=String(t[r]),r==="name"?(a.maxLength=40,a.addEventListener("input",()=>{t.name=a.value})):(a.type="number",a.min="0",a.max="100",a.addEventListener("input",()=>{t[r]=a.valueAsNumber})),d.append(a),l.append(d)}for(const r of[-1,1]){const a=u+r,d=document.createElement("button");d.type="button",d.textContent=r<0?"↑":"↓",d.setAttribute("aria-label",`Move player ${u+1} ${r<0?"up":"down"}`),d.disabled=a<0||a>=m.length,d.addEventListener("click",()=>{const Q=m[a];Q&&(m[u]=Q,m[a]=t,I())}),l.append(d)}if(i==="2027"){const r=document.createElement("label");r.className="complexion",r.textContent="Skin tone";const a=document.createElement("select");a.innerHTML=v(["Default",...X]),a.value=t.tone??"Default",a.addEventListener("change",()=>{const d=X[a.selectedIndex-1];d?t.tone=d:delete t.tone}),r.append(a),l.append(r)}return l});H?.replaceChildren(...n)}function G(){m=ye(L(),C().mode,i),K&&(K.textContent=m.length===11?"Team NGP uses this XI in every player mode. Use the arrows to change the batting order.":"Players 1–11 play. Use the arrows to change the order or bring in a reserve."),b&&(b.textContent=""),I()}function J(){const n=c("batting"),t=c("fielding");n.value===t.value&&(t.value=Y(i).find(l=>l!==n.value)??"");for(const l of t.options)l.disabled=l.value===n.value;if(!p)return;const u=p.value;p.innerHTML=v([n.value,t.value]),[n.value,t.value].includes(u)&&(p.value=u),G()}function V(n){i=n,de.value=i;const t=j[i],u=fe(i);for(const h of["batting","fielding"])c(h).innerHTML=v(Y(i));c("overs").innerHTML=v(t.overs);for(const[h,r]of Object.entries(u))c(h).value=String(r);c("aspect").value=u.aspect??"";for(const h of e.querySelectorAll("[data-modern]"))h.hidden=i!=="2027";const l=e.querySelector("[data-retro]");l&&(l.hidden=i!=="1997"),F&&(F.textContent=`Cricket ${i}`),_&&(_.textContent=t.label),J()}V(o);for(const n of["mode","batting","fielding"])c(n).addEventListener("change",J);p.addEventListener("change",G);function R(n){try{return m=z(L(),C().mode,n,i),b&&(b.textContent=`${L()} team saved.`),!0}catch(t){return b&&(b.textContent=t instanceof Error?t.message:"Could not save the team."),!1}}e.querySelector("#save-team")?.addEventListener("click",()=>R(m)),e.querySelector("#import-team")?.addEventListener("change",async n=>{const t=n.currentTarget,u=t.files?.[0];if(u)try{if(u.size>32e3)throw new Error("Team JSON must be smaller than 32 kB.");R(JSON.parse(await u.text()))&&I()}catch(l){b.textContent=l instanceof Error?l.message:"Could not import the team."}finally{t.value=""}}),e.querySelector("#export-team")?.addEventListener("click",()=>{if(!R(m))return;const n=URL.createObjectURL(new Blob([JSON.stringify(m,null,2)],{type:"application/json"})),t=document.createElement("a");t.href=n,t.download=`cricket-${L().toLowerCase()}-${C().mode}.json`,t.click(),setTimeout(()=>URL.revokeObjectURL(n),1e3)});const S=e.querySelector("#toss");return s.addEventListener("submit",n=>{try{const t=C();z(L(),t.mode,m),he(t,i),n.submitter?.getAttribute("name")==="match"&&S&&(n.preventDefault(),S.showModal())}catch(t){n.preventDefault(),U.textContent=t instanceof Error?t.message:"Could not save the match setup."}}),S?.querySelector("form")?.addEventListener("submit",n=>{if(n.submitter?.getAttribute("value")!=="toss")return;n.preventDefault();const t=S.querySelector('[name="call"]')?.value,u=S.querySelector('[name="decision"]')?.value,[l=0,h]=crypto.getRandomValues(new Uint32Array(2)),r=ve(C(),t,u,l%2?"heads":"tails",j[i].ruleSet,i==="2027"?h:void 0);if(be(r)){const a=new URL(s.action);a.searchParams.set("match","1"),i==="1997"&&(a.searchParams.set("edition",i),a.searchParams.set("preview","1997")),location.assign(a)}else{const a=S.querySelector("#toss-status");a&&(a.textContent="Could not save the match. Check your browser storage.")}}),V}const oe=document.querySelector("#app");if(!oe)throw new Error("Missing #app element");const w="/cricket97-and-2027/pr/132/",je=new URLSearchParams(location.search),D=Ae(),se=w+Oe,De=je.get("edition")==="1997";De&&!D&&location.replace(se);const ie="2027",le=we(),re=le?.match.rules.id==="1997-odi",Be=le&&(!re||D),He=re?"&edition=1997&preview=1997":"";oe.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${w}play/?quick=1">Quick Play</a>
        ${Be?`<a href="${w}play/?match=1${He}">Resume match</a>`:""}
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
          ${[...ae].reverse().map(({id:e,name:o})=>`<option value="${e}">${o}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${Ie(w)}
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
          ${Object.entries(Ee).map(([e,{label:o}])=>`<option value="${e}">${o}</option>`).join("")}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="credits" aria-labelledby="credits-title">
      <header><h1 id="credits-title" tabindex="-1">Credits</h1><p>Cricket: Then. Now. Always. · v${Ne}</p></header>
      <div class="menu-actions">
        <p>Character and motion assets include work by Quaternius, Grab3D, Cesium, and project contributors. Sky panoramas come from Poly Haven contributors.</p>
        <p>The cricket crowd was recorded by OroborosNZ. Original commentary was synthesized offline with eSpeak NG and Piper.</p>
        <p>The game collects no player data. Match saves, rosters, and settings stay in this browser.</p>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/ASSETS.md">Full asset credits and licences</a>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/PRIVACY.md">Game data and privacy</a>
        <a class="primary" href="#home">Back</a>
      </div>
    </section>
  </main>`;const ee=document.querySelector("#match-setup"),Ke=ee&&Re(ee,ie),P=document.querySelector("#edition-choice"),ce=document.querySelector("#continue-edition"),q=document.querySelector("#setting-assist"),B=document.querySelector("#setting-trail"),O=document.querySelector("#setting-quality"),M=document.querySelector("#setting-sound"),T=document.querySelector("#setting-palette"),$=document.querySelector("#setting-motion"),A=document.querySelector("#setting-casual-speed"),x=document.querySelector("#control-action"),Ue=document.querySelectorAll(".home > .menu-panel");if(!P||!ce||!q||!B||!O||!M||!T||!$||!A||!x)throw new Error("Missing menu controls");P.value=ie;function ue(e){const o=["#edition","#match-setup","#settings","#controls","#credits"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=o==="#edition"||o==="#match-setup"?P?.value:"2027";for(const s of Ue)s.hidden=`#${s.id}`!==o,!s.hidden&&e&&s.querySelector("h1")?.focus()}P.addEventListener("change",()=>{const e=ae.find(({id:o})=>o===P.value);e&&(document.documentElement.dataset.edition=e.id,ce.href=e.id==="1997"&&!D?se:"#match-setup",Ke?.("2027"))});const y=ke();q.value=y.assist;B.value=y.trail?"on":"off";O.value=y.quality;M.value=y.sound?"on":"off";T.value=y.highContrast?"contrast":"standard";$.value=y.motion;A.value=String(y.casualSpeed);document.documentElement.toggleAttribute("data-high-contrast",y.highContrast);T.addEventListener("change",()=>{document.documentElement.toggleAttribute("data-high-contrast",T.value==="contrast")});let f;function N(){if(M?.value!=="on"||document.hidden){f?.pause();return}f||(f=new Audio(`/cricket97-and-2027/pr/132/assets/${xe.menu}`),f.loop=!0,f.volume=.24),f.play().catch(()=>{})}document.addEventListener("pointerdown",N,{once:!0});document.addEventListener("keydown",N,{once:!0});document.addEventListener("visibilitychange",()=>{f&&N()});M.addEventListener("change",N);window.addEventListener("pagehide",()=>f?.pause());document.querySelector("#save-settings")?.addEventListener("click",()=>{Ce({assist:q.value==="classic"||q.value==="pro"?q.value:"casual",trail:B.value==="on",sound:M.value==="on",quality:Le(O.value)?O.value:"auto",highContrast:T.value==="contrast",motion:$.value==="reduce"||$.value==="full"?$.value:"system",casualSpeed:A.value==="0.7"?.7:A.value==="0.85"?.85:1})});window.addEventListener("hashchange",()=>ue(!0));ue(!!location.hash);let E=qe(),g=!1;const te=document.querySelector("#assigned-key");function k(){const e=x?.value,o=E[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");te&&(te.textContent=g?"Press a key, or Escape to cancel.":`Current key: ${o}`)}x.addEventListener("change",()=>{g=!1,k()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(g=!1,k())});document.querySelector("#assign-key")?.addEventListener("click",()=>{g=!0,k()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{g=!1,E=$e(),ne(E),k()});window.addEventListener("keydown",e=>{!g||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!Pe(e.code)||(e.preventDefault(),g=!1,e.code!=="Escape"&&(E=Te(E,x.value,e.code),ne(E)),k())});Me(e=>{const o=document.querySelector("dialog[open]");if(o){e==="back"?o.close():W(e,o);return}if(e==="back"){const s={"#controls":"settings","#match-setup":"edition"};location.hash=s[location.hash]??"home"}else{const s=document.querySelector(".home > .menu-panel:not([hidden])");s&&W(e,s)}});k();
