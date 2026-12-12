import"./modulepreload-polyfill-B5Qt9EMX.js";import{V as be,s as D,S as fe,P as ge,a as W,b as ye,n as Se,M as H,c as we,r as Ee,t as ee,d as ke,e as te,f as Ce,T as ae,L as Le,g as qe,E as ie,A as $e,h as Pe,w as Te,i as Me,l as Oe,j as Ae,k as le,v as xe,m as Ne,o as Ie,O as Re,p as je,q as ne}from"./theme-B9PWUDa7.js";import{F as Be}from"./first-ball-assets-BpRq4PF6.js";const De="1.1.0",v=e=>e.map(s=>`<option value="${s}">${String(s).replace(/^./,n=>n.toUpperCase())}</option>`).join("");function He(e,s){return`
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${e}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <input type="hidden" name="edition" value="2027" />
        
        <div class="menu-row">
          <label>Players<select name="mode">${v(Ce)}</select></label>
          <label>Overs per side<select name="overs">${v(H[2027].overs)}</select></label>
          <label>Your team<select name="batting">${v(ae)}</select></label>
          <label>Opposition<select name="fielding">${v(ae)}</select></label>
          <label data-modern>Venue<select name="venue"><optgroup label="Stadiums and practice">${Object.entries(be).filter(([n])=>!D(n)).map(([n,d])=>`<option value="${n}">${d.name}</option>`).join("")}</optgroup><optgroup label="Beyond the stadium">${Object.entries(fe).map(([n,d])=>`<option value="${n}">${d.name}</option>`).join("")}</optgroup></select></label>
          <label>Pitch<select name="surface">${Object.entries(ge).map(([n,d])=>`<option value="${n}">${d}</option>`).join("")}</select></label>
          <label data-modern>Time<select name="lighting">${v(Le)}</select></label>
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
    </section>`}function Ue(e,s){const n=e.querySelector("form"),d=e.querySelector("#editor-team"),F=e.querySelector("#editor-players"),b=e.querySelector("#editor-status"),G=e.querySelector("#editor-hint"),_=e.querySelector("#setup-status");if(!n||!d||!F||!b||!_)throw new Error("Missing match setup controls");let c=s;const l=a=>n.elements.namedItem(a),ve=n.elements.namedItem("edition"),J=e.querySelector("#match-setup-title"),V=e.querySelector("#format-label"),C=()=>({mode:l("mode").value,batting:l("batting").value,fielding:l("fielding").value,overs:Number(l("overs").value),venue:l("venue").value,surface:l("surface").value,lighting:l("lighting").value,assist:l("assist").value,...c==="1997"&&l("aspect").value==="4:3"&&{aspect:"4:3"}}),L=()=>d.value;let p=[];function I(){const a=p.map((t,u)=>{const r=document.createElement("li"),h=document.createElement("span");h.textContent=`${u+1}. ${t.gender==="male"?"M":"F"}`,r.append(h);for(const o of["name","batting","fielding"]){const i=document.createElement("input"),m=document.createElement("label");m.textContent=o==="name"?"Name":o==="batting"?"Batting":"Fielding",i.value=String(t[o]),o==="name"?(i.maxLength=40,i.addEventListener("input",()=>{t.name=i.value})):(i.type="number",i.min="0",i.max="100",i.addEventListener("input",()=>{t[o]=i.valueAsNumber})),m.append(i),r.append(m)}for(const o of[-1,1]){const i=u+o,m=document.createElement("button");m.type="button",m.textContent=o<0?"↑":"↓",m.setAttribute("aria-label",`Move player ${u+1} ${o<0?"up":"down"}`),m.disabled=i<0||i>=p.length,m.addEventListener("click",()=>{const Z=p[i];Z&&(p[u]=Z,p[i]=t,I())}),r.append(m)}if(c==="2027"){const o=document.createElement("label");o.className="complexion",o.textContent="Skin tone";const i=document.createElement("select");i.innerHTML=v(["Default",...te]),i.value=t.tone??"Default",i.addEventListener("change",()=>{const m=te[i.selectedIndex-1];m?t.tone=m:delete t.tone}),o.append(i),r.append(o)}return r});F?.replaceChildren(...a)}function Q(){p=ke(L(),C().mode,c),G&&(G.textContent=p.length===11?"Team NGP uses this XI in every player mode. Use the arrows to change the batting order.":"Players 1–11 play. Use the arrows to change the order or bring in a reserve."),b&&(b.textContent=""),I()}function z(){const a=l("batting"),t=l("fielding");a.value===t.value&&(t.value=ee(c).find(r=>r!==a.value)??"");for(const r of t.options)r.disabled=r.value===a.value;if(!d)return;const u=d.value;d.innerHTML=v([a.value,t.value]),[a.value,t.value].includes(u)&&(d.value=u),Q()}function Y(a){c=a,ve.value=c;const t=H[c],u=Ee(c);for(const h of["batting","fielding"])l(h).innerHTML=v(ee(c));l("overs").innerHTML=v(t.overs);for(const[h,o]of Object.entries(u))l(h).value=String(o);l("aspect").value=u.aspect??"";for(const h of e.querySelectorAll("[data-modern]"))h.hidden=c!=="2027";const r=e.querySelector("[data-retro]");r&&(r.hidden=c!=="1997"),J&&(J.textContent=`Cricket ${c}`),V&&(V.textContent=t.label),z()}Y(s);const R=l("venue"),X=()=>{const a=D(R.value);a&&(l("surface").value=a.pitch,l("lighting").value=a.light)};R.addEventListener("change",X);const j=new URLSearchParams(location.search).get("ground");j&&D(j)&&(R.value=j,X());for(const a of["mode","batting","fielding"])l(a).addEventListener("change",z);d.addEventListener("change",Q);function B(a){try{return p=W(L(),C().mode,a,c),b&&(b.textContent=`${L()} team saved.`),!0}catch(t){return b&&(b.textContent=t instanceof Error?t.message:"Could not save the team."),!1}}e.querySelector("#save-team")?.addEventListener("click",()=>B(p)),e.querySelector("#import-team")?.addEventListener("change",async a=>{const t=a.currentTarget,u=t.files?.[0];if(u)try{if(u.size>32e3)throw new Error("Team JSON must be smaller than 32 kB.");B(JSON.parse(await u.text()))&&I()}catch(r){b.textContent=r instanceof Error?r.message:"Could not import the team."}finally{t.value=""}}),e.querySelector("#export-team")?.addEventListener("click",()=>{if(!B(p))return;const a=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:"application/json"})),t=document.createElement("a");t.href=a,t.download=`cricket-${L().toLowerCase()}-${C().mode}.json`,t.click(),setTimeout(()=>URL.revokeObjectURL(a),1e3)});const S=e.querySelector("#toss");return n.addEventListener("submit",a=>{try{const t=C();W(L(),t.mode,p),ye(t,c),a.submitter?.getAttribute("name")==="match"&&S&&(a.preventDefault(),S.showModal())}catch(t){a.preventDefault(),_.textContent=t instanceof Error?t.message:"Could not save the match setup."}}),S?.querySelector("form")?.addEventListener("submit",a=>{if(a.submitter?.getAttribute("value")!=="toss")return;a.preventDefault();const t=S.querySelector('[name="call"]')?.value,u=S.querySelector('[name="decision"]')?.value,r=crypto.getRandomValues(new Uint8Array(1))[0]??0,h=Se(C(),t,u,r%2?"heads":"tails",H[c].ruleSet);if(we(h)){const o=new URL(n.action);o.searchParams.set("match","1"),c==="1997"&&(o.searchParams.set("edition",c),o.searchParams.set("preview","1997")),location.assign(o)}else{const o=S.querySelector("#toss-status");o&&(o.textContent="Could not save the match. Check your browser storage.")}}),Y}const re=document.querySelector("#app");if(!re)throw new Error("Missing #app element");const w="/cricket97-and-2027/pr/131/",Ke=new URLSearchParams(location.search),U=je(),ce=w+Re,Fe=Ke.get("edition")==="1997";Fe&&!U&&location.replace(ce);const ue="2027",de=qe(),me=de?.match.rules.id==="1997-odi",Ge=de&&(!me||U),_e=me?"&edition=1997&preview=1997":"";re.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${w}play/?quick=1">Quick Play</a>
        ${Ge?`<a href="${w}play/?match=1${_e}">Resume match</a>`:""}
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
          ${[...ie].reverse().map(({id:e,name:s})=>`<option value="${e}">${s}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${He(w)}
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
          ${Object.entries($e).map(([e,{label:s}])=>`<option value="${e}">${s}</option>`).join("")}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="credits" aria-labelledby="credits-title">
      <header><h1 id="credits-title" tabindex="-1">Credits</h1><p>Cricket: Then. Now. Always. · v${De}</p></header>
      <div class="menu-actions">
        <p>Character and motion assets include work by Quaternius, Grab3D, Cesium, and project contributors. Sky panoramas come from Poly Haven contributors.</p>
        <p>The cricket crowd was recorded by OroborosNZ. Original commentary was synthesized offline with eSpeak NG and Piper.</p>
        <p>The game collects no player data. Match saves, rosters, and settings stay in this browser.</p>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/ASSETS.md">Full asset credits and licences</a>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/PRIVACY.md">Game data and privacy</a>
        <a class="primary" href="#home">Back</a>
      </div>
    </section>
  </main>`;const oe=document.querySelector("#match-setup"),Je=oe&&Ue(oe,ue),P=document.querySelector("#edition-choice"),pe=document.querySelector("#continue-edition"),q=document.querySelector("#setting-assist"),K=document.querySelector("#setting-trail"),O=document.querySelector("#setting-quality"),M=document.querySelector("#setting-sound"),T=document.querySelector("#setting-palette"),$=document.querySelector("#setting-motion"),A=document.querySelector("#setting-casual-speed"),x=document.querySelector("#control-action"),Ve=document.querySelectorAll(".home > .menu-panel");if(!P||!pe||!q||!K||!O||!M||!T||!$||!A||!x)throw new Error("Missing menu controls");P.value=ue;function he(e){const s=["#edition","#match-setup","#settings","#controls","#credits"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=s==="#edition"||s==="#match-setup"?P?.value:"2027";for(const n of Ve)n.hidden=`#${n.id}`!==s,!n.hidden&&e&&n.querySelector("h1")?.focus()}P.addEventListener("change",()=>{const e=ie.find(({id:s})=>s===P.value);e&&(document.documentElement.dataset.edition=e.id,pe.href=e.id==="1997"&&!U?ce:"#match-setup",Je?.("2027"))});const g=Pe();q.value=g.assist;K.value=g.trail?"on":"off";O.value=g.quality;M.value=g.sound?"on":"off";T.value=g.highContrast?"contrast":"standard";$.value=g.motion;A.value=String(g.casualSpeed);document.documentElement.toggleAttribute("data-high-contrast",g.highContrast);T.addEventListener("change",()=>{document.documentElement.toggleAttribute("data-high-contrast",T.value==="contrast")});let f;function N(){if(M?.value!=="on"||document.hidden){f?.pause();return}f||(f=new Audio(`/cricket97-and-2027/pr/131/assets/${Be.menu}`),f.loop=!0,f.volume=.24),f.play().catch(()=>{})}document.addEventListener("pointerdown",N,{once:!0});document.addEventListener("keydown",N,{once:!0});document.addEventListener("visibilitychange",()=>{f&&N()});M.addEventListener("change",N);window.addEventListener("pagehide",()=>f?.pause());document.querySelector("#save-settings")?.addEventListener("click",()=>{Te({assist:q.value==="classic"||q.value==="pro"?q.value:"casual",trail:K.value==="on",sound:M.value==="on",quality:Me(O.value)?O.value:"auto",highContrast:T.value==="contrast",motion:$.value==="reduce"||$.value==="full"?$.value:"system",casualSpeed:A.value==="0.7"?.7:A.value==="0.85"?.85:1})});window.addEventListener("hashchange",()=>he(!0));he(!!location.hash);let E=Oe(),y=!1;const se=document.querySelector("#assigned-key");function k(){const e=x?.value,s=E[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");se&&(se.textContent=y?"Press a key, or Escape to cancel.":`Current key: ${s}`)}x.addEventListener("change",()=>{y=!1,k()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(y=!1,k())});document.querySelector("#assign-key")?.addEventListener("click",()=>{y=!0,k()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{y=!1,E=Ae(),le(E),k()});window.addEventListener("keydown",e=>{!y||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!xe(e.code)||(e.preventDefault(),y=!1,e.code!=="Escape"&&(E=Ne(E,x.value,e.code),le(E)),k())});Ie(e=>{const s=document.querySelector("dialog[open]");if(s){e==="back"?s.close():ne(e,s);return}if(e==="back"){const n={"#controls":"settings","#match-setup":"edition"};location.hash=n[location.hash]??"home"}else{const n=document.querySelector(".home > .menu-panel:not([hidden])");n&&ne(e,n)}});k();
