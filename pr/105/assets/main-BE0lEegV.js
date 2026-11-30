import"./modulepreload-polyfill-B5Qt9EMX.js";import{V as G,P as Q,r as z,a as B,s as K,b as Y,n as W,c as X,T,M as Z,d as ee,L as te,e as ae,A as ne,f as oe,w as se,i as ie,l as le,g as re,h as H,v as ce,j as ue,k as de,m as D}from"./theme-CWPHmKbV.js";const J=[{id:"1997",year:1997,name:"1997 Edition",line:"Low-poly, quick, one more match before dinner.",legacyEra:"97"},{id:"2027",year:2027,name:"2027 Edition",line:"Floodlights, broadcast cameras, a bigger stage.",legacyEra:"2027"}],p=e=>e.map(n=>`<option value="${n}">${String(n).replace(/^./,o=>o.toUpperCase())}</option>`).join("");function me(e){return`
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${e}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <div class="menu-row">
          <label>Players<select name="mode">${p(Z)}</select></label>
          <label>Overs per side<select name="overs">${p(ee)}</select></label>
          <label>Your team<select name="batting">${p(T)}</select></label>
          <label>Opposition<select name="fielding">${p(T)}</select></label>
          <label>Venue<select name="venue">${Object.entries(G).map(([n,o])=>`<option value="${n}">${o.name}</option>`).join("")}</select></label>
          <label>Pitch<select name="surface">${Object.entries(Q).map(([n,o])=>`<option value="${n}">${o}</option>`).join("")}</select></label>
          <label>Time<select name="lighting">${p(te)}</select></label>
          <label>Difficulty<select name="assist">${p(["casual","classic","pro"])}</select></label>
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
    </section>`}function pe(e){const n=e.querySelector("form"),o=e.querySelector("#editor-team"),M=e.querySelector("#editor-players"),m=e.querySelector("#editor-status"),A=e.querySelector("#setup-status");if(!n||!o||!M||!m||!A)throw new Error("Missing match setup controls");const C=z(),c=a=>n.elements.namedItem(a);for(const[a,t]of Object.entries(C))c(a).value=String(t);const g=()=>({mode:c("mode").value,batting:c("batting").value,fielding:c("fielding").value,overs:Number(c("overs").value),venue:c("venue").value,surface:c("surface").value,lighting:c("lighting").value,assist:c("assist").value}),S=()=>o.value;let u=B(C.batting,C.mode);function L(){const a=u.map((t,r)=>{const l=document.createElement("li"),w=document.createElement("span");w.textContent=`${r+1}. ${t.gender==="male"?"M":"F"}`,l.append(w);for(const s of["name","batting","fielding"]){const i=document.createElement("input"),d=document.createElement("label");d.textContent=s==="name"?"Name":s==="batting"?"Batting":"Fielding",i.value=String(t[s]),s==="name"?(i.maxLength=40,i.addEventListener("input",()=>{t.name=i.value})):(i.type="number",i.min="0",i.max="100",i.addEventListener("input",()=>{t[s]=i.valueAsNumber})),d.append(i),l.append(d)}for(const s of[-1,1]){const i=r+s,d=document.createElement("button");d.type="button",d.textContent=s<0?"↑":"↓",d.setAttribute("aria-label",`Move player ${r+1} ${s<0?"up":"down"}`),d.disabled=i<0||i>=u.length,d.addEventListener("click",()=>{const R=u[i];R&&(u[r]=R,u[i]=t,L())}),l.append(d)}return l});M?.replaceChildren(...a)}function j(){u=B(S(),g().mode),m&&(m.textContent=""),L()}function N(){const a=c("batting"),t=c("fielding");a.value===t.value&&(t.value=T.find(l=>l!==a.value)??"");for(const l of t.options)l.disabled=l.value===a.value;if(!o)return;const r=o.value;o.innerHTML=p([a.value,t.value]),[a.value,t.value].includes(r)&&(o.value=r),j()}N();for(const a of["mode","batting","fielding"])c(a).addEventListener("change",N);o.addEventListener("change",j);function O(a){try{return u=K(S(),g().mode,a),m&&(m.textContent=`${S()} team saved.`),!0}catch(t){return m&&(m.textContent=t instanceof Error?t.message:"Could not save the team."),!1}}e.querySelector("#save-team")?.addEventListener("click",()=>O(u)),e.querySelector("#import-team")?.addEventListener("change",async a=>{const t=a.currentTarget,r=t.files?.[0];if(r)try{if(r.size>32e3)throw new Error("Team JSON must be smaller than 32 kB.");O(JSON.parse(await r.text()))&&L()}catch(l){m.textContent=l instanceof Error?l.message:"Could not import the team."}finally{t.value=""}}),e.querySelector("#export-team")?.addEventListener("click",()=>{if(!O(u))return;const a=URL.createObjectURL(new Blob([JSON.stringify(u,null,2)],{type:"application/json"})),t=document.createElement("a");t.href=a,t.download=`cricket-${S().toLowerCase()}-${g().mode}.json`,t.click(),setTimeout(()=>URL.revokeObjectURL(a),1e3)});const b=e.querySelector("#toss");n.addEventListener("submit",a=>{try{const t=g();K(S(),t.mode,u),Y(t),a.submitter?.getAttribute("name")==="match"&&b&&(a.preventDefault(),b.showModal())}catch(t){a.preventDefault(),A.textContent=t instanceof Error?t.message:"Could not save the match setup."}}),b?.querySelector("form")?.addEventListener("submit",a=>{if(a.submitter?.getAttribute("value")!=="toss")return;a.preventDefault();const t=b.querySelector('[name="call"]')?.value,r=b.querySelector('[name="decision"]')?.value,l=crypto.getRandomValues(new Uint8Array(1))[0]??0,w=W(g(),t,r,l%2?"heads":"tails");if(X(w)){const s=new URL(n.action);s.searchParams.set("match","1"),location.assign(s)}else{const s=b.querySelector("#toss-status");s&&(s.textContent="Could not save the match. Check your browser storage.")}})}const V=document.querySelector("#app");if(!V)throw new Error("Missing #app element");const v="/cricket97-and-2027/pr/105/";V.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${v}play/?quick=1">Quick Play</a>
        ${ae()?`<a href="${v}play/?match=1">Resume match</a>`:""}
        <div class="menu-row"><a href="#edition">Set up match</a><a href="#settings">Settings</a></div>
        <a href="${v}play/">Practice batting or bowling</a>
        <a href="${v}play/?lesson=batting">Learn to play</a>
      </div>
    </section>
    <section class="menu-panel" id="edition" aria-labelledby="edition-title">
      <header><h1 id="edition-title" tabindex="-1">Choose an edition</h1></header>
      <div class="menu-actions">
        <label>Edition<select id="edition-choice">
          ${[...J].reverse().map(({id:e,name:n})=>`<option value="${e}">${n}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${me(v)}
    <section class="menu-panel" id="settings" aria-labelledby="settings-title">
      <header><h1 id="settings-title" tabindex="-1">Settings</h1></header>
      <div class="menu-actions">
        <label>Batting assist<select id="setting-assist">
          <option value="casual">Casual</option><option value="classic">Classic</option><option value="pro">Pro</option>
        </select></label>
        <label>Ball trail<select id="setting-trail"><option value="on">On</option><option value="off">Off</option></select></label>
        <label>Graphics quality<select id="setting-quality"><option value="auto">Auto</option><option value="phone-low">Performance</option><option value="phone">Balanced</option><option value="desktop">High</option></select></label>
        <a href="#controls">Keyboard controls</a>
        <a class="primary" href="#home" id="save-settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="controls" aria-labelledby="controls-title">
      <header><h1 id="controls-title" tabindex="-1">Keyboard controls</h1></header>
      <div class="menu-actions">
        <label>Action<select id="control-action">
          ${Object.entries(ne).map(([e,{label:n}])=>`<option value="${e}">${n}</option>`).join("")}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
  </main>`;const I=document.querySelector("#match-setup");I&&pe(I);const k=document.querySelector("#edition-choice"),F=document.querySelector("#continue-edition"),E=document.querySelector("#setting-assist"),P=document.querySelector("#setting-trail"),$=document.querySelector("#setting-quality"),q=document.querySelector("#control-action"),he=document.querySelectorAll(".home > .menu-panel");if(!k||!F||!E||!P||!$||!q)throw new Error("Missing menu controls");function _(e){const n=["#edition","#match-setup","#settings","#controls"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=n==="#edition"?k?.value:"2027";for(const o of he)o.hidden=`#${o.id}`!==n,!o.hidden&&e&&o.querySelector("h1")?.focus()}k.addEventListener("change",()=>{const e=J.find(({id:n})=>n===k.value);e&&(document.documentElement.dataset.edition=e.id,F.href=e.id==="1997"?`${v}legacy/?era=${e.legacyEra}`:"#match-setup")});const x=oe();E.value=x.assist;P.value=x.trail?"on":"off";$.value=x.quality;document.querySelector("#save-settings")?.addEventListener("click",()=>{se({assist:E.value==="classic"||E.value==="pro"?E.value:"casual",trail:P.value==="on",quality:ie($.value)?$.value:"auto"})});window.addEventListener("hashchange",()=>_(!0));_(!!location.hash);let f=le(),h=!1;const U=document.querySelector("#assigned-key");function y(){const e=q?.value,n=f[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");U&&(U.textContent=h?"Press a key, or Escape to cancel.":`Current key: ${n}`)}q.addEventListener("change",()=>{h=!1,y()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(h=!1,y())});document.querySelector("#assign-key")?.addEventListener("click",()=>{h=!0,y()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{h=!1,f=re(),H(f),y()});window.addEventListener("keydown",e=>{!h||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!ce(e.code)||(e.preventDefault(),h=!1,e.code!=="Escape"&&(f=ue(f,q.value,e.code),H(f)),y())});de(e=>{const n=document.querySelector("dialog[open]");if(n){e==="back"?n.close():D(e,n);return}if(e==="back"){const o={"#controls":"settings","#match-setup":"edition"};location.hash=o[location.hash]??"home"}else{const o=document.querySelector(".home > .menu-panel:not([hidden])");o&&D(e,o)}});y();
