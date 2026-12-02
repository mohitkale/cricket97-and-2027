import"./modulepreload-polyfill-B5Qt9EMX.js";import{V as Z,P as ee,r as te,a as F,s as J,b as ae,n as ne,c as oe,T as R,M as se,d as ie,L as le,e as re,A as ce,f as ue,w as de,i as me,l as pe,g as he,h as Q,v as ve,j as be,k as fe,m as V}from"./theme-CN6F3gPB.js";import{F as ge}from"./first-ball-assets-Die2Bdvd.js";const z=[{id:"1997",year:1997,name:"1997 Edition",line:"Low-poly, quick, one more match before dinner.",legacyEra:"97"},{id:"2027",year:2027,name:"2027 Edition",line:"Floodlights, broadcast cameras, a bigger stage.",legacyEra:"2027"}],v=e=>e.map(n=>`<option value="${n}">${String(n).replace(/^./,o=>o.toUpperCase())}</option>`).join("");function ye(e){return`
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${e}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <div class="menu-row">
          <label>Players<select name="mode">${v(se)}</select></label>
          <label>Overs per side<select name="overs">${v(ie)}</select></label>
          <label>Your team<select name="batting">${v(R)}</select></label>
          <label>Opposition<select name="fielding">${v(R)}</select></label>
          <label>Venue<select name="venue">${Object.entries(Z).map(([n,o])=>`<option value="${n}">${o.name}</option>`).join("")}</select></label>
          <label>Pitch<select name="surface">${Object.entries(ee).map(([n,o])=>`<option value="${n}">${o}</option>`).join("")}</select></label>
          <label>Time<select name="lighting">${v(le)}</select></label>
          <label>Difficulty<select name="assist">${v(["casual","classic","pro"])}</select></label>
          <p>Twenty20 rules</p>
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
    </section>`}function Se(e){const n=e.querySelector("form"),o=e.querySelector("#editor-team"),I=e.querySelector("#editor-players"),m=e.querySelector("#editor-status"),D=e.querySelector("#setup-status");if(!n||!o||!I||!m||!D)throw new Error("Missing match setup controls");const x=te(),c=a=>n.elements.namedItem(a);for(const[a,t]of Object.entries(x))c(a).value=String(t);const E=()=>({mode:c("mode").value,batting:c("batting").value,fielding:c("fielding").value,overs:Number(c("overs").value),venue:c("venue").value,surface:c("surface").value,lighting:c("lighting").value,assist:c("assist").value}),w=()=>o.value;let u=F(x.batting,x.mode);function j(){const a=u.map((t,r)=>{const l=document.createElement("li"),C=document.createElement("span");C.textContent=`${r+1}. ${t.gender==="male"?"M":"F"}`,l.append(C);for(const s of["name","batting","fielding"]){const i=document.createElement("input"),d=document.createElement("label");d.textContent=s==="name"?"Name":s==="batting"?"Batting":"Fielding",i.value=String(t[s]),s==="name"?(i.maxLength=40,i.addEventListener("input",()=>{t.name=i.value})):(i.type="number",i.min="0",i.max="100",i.addEventListener("input",()=>{t[s]=i.valueAsNumber})),d.append(i),l.append(d)}for(const s of[-1,1]){const i=r+s,d=document.createElement("button");d.type="button",d.textContent=s<0?"↑":"↓",d.setAttribute("aria-label",`Move player ${r+1} ${s<0?"up":"down"}`),d.disabled=i<0||i>=u.length,d.addEventListener("click",()=>{const H=u[i];H&&(u[r]=H,u[i]=t,j())}),l.append(d)}return l});I?.replaceChildren(...a)}function K(){u=F(w(),E().mode),m&&(m.textContent=""),j()}function U(){const a=c("batting"),t=c("fielding");a.value===t.value&&(t.value=R.find(l=>l!==a.value)??"");for(const l of t.options)l.disabled=l.value===a.value;if(!o)return;const r=o.value;o.innerHTML=v([a.value,t.value]),[a.value,t.value].includes(r)&&(o.value=r),K()}U();for(const a of["mode","batting","fielding"])c(a).addEventListener("change",U);o.addEventListener("change",K);function N(a){try{return u=J(w(),E().mode,a),m&&(m.textContent=`${w()} team saved.`),!0}catch(t){return m&&(m.textContent=t instanceof Error?t.message:"Could not save the team."),!1}}e.querySelector("#save-team")?.addEventListener("click",()=>N(u)),e.querySelector("#import-team")?.addEventListener("change",async a=>{const t=a.currentTarget,r=t.files?.[0];if(r)try{if(r.size>32e3)throw new Error("Team JSON must be smaller than 32 kB.");N(JSON.parse(await r.text()))&&j()}catch(l){m.textContent=l instanceof Error?l.message:"Could not import the team."}finally{t.value=""}}),e.querySelector("#export-team")?.addEventListener("click",()=>{if(!N(u))return;const a=URL.createObjectURL(new Blob([JSON.stringify(u,null,2)],{type:"application/json"})),t=document.createElement("a");t.href=a,t.download=`cricket-${w().toLowerCase()}-${E().mode}.json`,t.click(),setTimeout(()=>URL.revokeObjectURL(a),1e3)});const f=e.querySelector("#toss");n.addEventListener("submit",a=>{try{const t=E();J(w(),t.mode,u),ae(t),a.submitter?.getAttribute("name")==="match"&&f&&(a.preventDefault(),f.showModal())}catch(t){a.preventDefault(),D.textContent=t instanceof Error?t.message:"Could not save the match setup."}}),f?.querySelector("form")?.addEventListener("submit",a=>{if(a.submitter?.getAttribute("value")!=="toss")return;a.preventDefault();const t=f.querySelector('[name="call"]')?.value,r=f.querySelector('[name="decision"]')?.value,l=crypto.getRandomValues(new Uint8Array(1))[0]??0,C=ne(E(),t,r,l%2?"heads":"tails");if(oe(C)){const s=new URL(n.action);s.searchParams.set("match","1"),location.assign(s)}else{const s=f.querySelector("#toss-status");s&&(s.textContent="Could not save the match. Check your browser storage.")}})}const Y=document.querySelector("#app");if(!Y)throw new Error("Missing #app element");const g="/cricket97-and-2027/pr/113/";Y.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${g}play/?quick=1">Quick Play</a>
        ${re()?`<a href="${g}play/?match=1">Resume match</a>`:""}
        <div class="menu-row"><a href="#edition">Set up match</a><a href="#settings">Settings</a></div>
        <a href="${g}play/">Practice batting or bowling</a>
        <a href="${g}play/?lesson=batting">Learn to play</a>
      </div>
    </section>
    <section class="menu-panel" id="edition" aria-labelledby="edition-title">
      <header><h1 id="edition-title" tabindex="-1">Choose an edition</h1></header>
      <div class="menu-actions">
        <label>Edition<select id="edition-choice">
          ${[...z].reverse().map(({id:e,name:n})=>`<option value="${e}">${n}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${ye(g)}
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
          ${Object.entries(ce).map(([e,{label:n}])=>`<option value="${e}">${n}</option>`).join("")}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
  </main>`;const _=document.querySelector("#match-setup");_&&Se(_);const O=document.querySelector("#edition-choice"),W=document.querySelector("#continue-edition"),q=document.querySelector("#setting-assist"),B=document.querySelector("#setting-trail"),M=document.querySelector("#setting-quality"),$=document.querySelector("#setting-sound"),L=document.querySelector("#setting-palette"),k=document.querySelector("#setting-motion"),T=document.querySelector("#setting-casual-speed"),A=document.querySelector("#control-action"),Ee=document.querySelectorAll(".home > .menu-panel");if(!O||!W||!q||!B||!M||!$||!L||!k||!T||!A)throw new Error("Missing menu controls");function X(e){const n=["#edition","#match-setup","#settings","#controls"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=n==="#edition"?O?.value:"2027";for(const o of Ee)o.hidden=`#${o.id}`!==n,!o.hidden&&e&&o.querySelector("h1")?.focus()}O.addEventListener("change",()=>{const e=z.find(({id:n})=>n===O.value);e&&(document.documentElement.dataset.edition=e.id,W.href=e.id==="1997"?`${g}play/?quick=1&edition=1997`:"#match-setup")});const h=ue();q.value=h.assist;B.value=h.trail?"on":"off";M.value=h.quality;$.value=h.sound?"on":"off";L.value=h.highContrast?"contrast":"standard";k.value=h.motion;T.value=String(h.casualSpeed);document.documentElement.toggleAttribute("data-high-contrast",h.highContrast);L.addEventListener("change",()=>{document.documentElement.toggleAttribute("data-high-contrast",L.value==="contrast")});let p;function P(){if($?.value!=="on"||document.hidden){p?.pause();return}p||(p=new Audio(`/cricket97-and-2027/pr/113/assets/${ge.menu}`),p.loop=!0,p.volume=.24),p.play().catch(()=>{})}document.addEventListener("pointerdown",P,{once:!0});document.addEventListener("keydown",P,{once:!0});document.addEventListener("visibilitychange",()=>{p&&P()});$.addEventListener("change",P);window.addEventListener("pagehide",()=>p?.pause());document.querySelector("#save-settings")?.addEventListener("click",()=>{de({assist:q.value==="classic"||q.value==="pro"?q.value:"casual",trail:B.value==="on",sound:$.value==="on",quality:me(M.value)?M.value:"auto",highContrast:L.value==="contrast",motion:k.value==="reduce"||k.value==="full"?k.value:"system",casualSpeed:T.value==="0.7"?.7:T.value==="0.85"?.85:1})});window.addEventListener("hashchange",()=>X(!0));X(!!location.hash);let y=pe(),b=!1;const G=document.querySelector("#assigned-key");function S(){const e=A?.value,n=y[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");G&&(G.textContent=b?"Press a key, or Escape to cancel.":`Current key: ${n}`)}A.addEventListener("change",()=>{b=!1,S()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(b=!1,S())});document.querySelector("#assign-key")?.addEventListener("click",()=>{b=!0,S()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{b=!1,y=he(),Q(y),S()});window.addEventListener("keydown",e=>{!b||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!ve(e.code)||(e.preventDefault(),b=!1,e.code!=="Escape"&&(y=be(y,A.value,e.code),Q(y)),S())});fe(e=>{const n=document.querySelector("dialog[open]");if(n){e==="back"?n.close():V(e,n);return}if(e==="back"){const o={"#controls":"settings","#match-setup":"edition"};location.hash=o[location.hash]??"home"}else{const o=document.querySelector(".home > .menu-panel:not([hidden])");o&&V(e,o)}});S();
