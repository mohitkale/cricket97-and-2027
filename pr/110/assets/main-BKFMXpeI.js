import"./modulepreload-polyfill-B5Qt9EMX.js";import{V as Y,P as W,r as X,a as K,s as U,b as Z,n as ee,c as te,T as x,M as ae,d as ne,L as oe,e as se,A as ie,f as le,w as re,i as ce,l as ue,g as de,h as V,v as me,j as pe,k as he,m as H}from"./theme-BBnXlgiS.js";import{F as ve}from"./first-ball-assets-VRFTYUbQ.js";const _=[{id:"1997",year:1997,name:"1997 Edition",line:"Low-poly, quick, one more match before dinner.",legacyEra:"97"},{id:"2027",year:2027,name:"2027 Edition",line:"Floodlights, broadcast cameras, a bigger stage.",legacyEra:"2027"}],h=e=>e.map(n=>`<option value="${n}">${String(n).replace(/^./,o=>o.toUpperCase())}</option>`).join("");function fe(e){return`
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${e}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <div class="menu-row">
          <label>Players<select name="mode">${h(ae)}</select></label>
          <label>Overs per side<select name="overs">${h(ne)}</select></label>
          <label>Your team<select name="batting">${h(x)}</select></label>
          <label>Opposition<select name="fielding">${h(x)}</select></label>
          <label>Venue<select name="venue">${Object.entries(Y).map(([n,o])=>`<option value="${n}">${o.name}</option>`).join("")}</select></label>
          <label>Pitch<select name="surface">${Object.entries(W).map(([n,o])=>`<option value="${n}">${o}</option>`).join("")}</select></label>
          <label>Time<select name="lighting">${h(oe)}</select></label>
          <label>Difficulty<select name="assist">${h(["casual","classic","pro"])}</select></label>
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
    </section>`}function be(e){const n=e.querySelector("form"),o=e.querySelector("#editor-team"),N=e.querySelector("#editor-players"),m=e.querySelector("#editor-status"),R=e.querySelector("#setup-status");if(!n||!o||!N||!m||!R)throw new Error("Missing match setup controls");const M=X(),c=a=>n.elements.namedItem(a);for(const[a,t]of Object.entries(M))c(a).value=String(t);const S=()=>({mode:c("mode").value,batting:c("batting").value,fielding:c("fielding").value,overs:Number(c("overs").value),venue:c("venue").value,surface:c("surface").value,lighting:c("lighting").value,assist:c("assist").value}),E=()=>o.value;let u=K(M.batting,M.mode);function A(){const a=u.map((t,r)=>{const l=document.createElement("li"),L=document.createElement("span");L.textContent=`${r+1}. ${t.gender==="male"?"M":"F"}`,l.append(L);for(const s of["name","batting","fielding"]){const i=document.createElement("input"),d=document.createElement("label");d.textContent=s==="name"?"Name":s==="batting"?"Batting":"Fielding",i.value=String(t[s]),s==="name"?(i.maxLength=40,i.addEventListener("input",()=>{t.name=i.value})):(i.type="number",i.min="0",i.max="100",i.addEventListener("input",()=>{t[s]=i.valueAsNumber})),d.append(i),l.append(d)}for(const s of[-1,1]){const i=r+s,d=document.createElement("button");d.type="button",d.textContent=s<0?"↑":"↓",d.setAttribute("aria-label",`Move player ${r+1} ${s<0?"up":"down"}`),d.disabled=i<0||i>=u.length,d.addEventListener("click",()=>{const D=u[i];D&&(u[r]=D,u[i]=t,A())}),l.append(d)}return l});N?.replaceChildren(...a)}function B(){u=K(E(),S().mode),m&&(m.textContent=""),A()}function I(){const a=c("batting"),t=c("fielding");a.value===t.value&&(t.value=x.find(l=>l!==a.value)??"");for(const l of t.options)l.disabled=l.value===a.value;if(!o)return;const r=o.value;o.innerHTML=h([a.value,t.value]),[a.value,t.value].includes(r)&&(o.value=r),B()}I();for(const a of["mode","batting","fielding"])c(a).addEventListener("change",I);o.addEventListener("change",B);function P(a){try{return u=U(E(),S().mode,a),m&&(m.textContent=`${E()} team saved.`),!0}catch(t){return m&&(m.textContent=t instanceof Error?t.message:"Could not save the team."),!1}}e.querySelector("#save-team")?.addEventListener("click",()=>P(u)),e.querySelector("#import-team")?.addEventListener("change",async a=>{const t=a.currentTarget,r=t.files?.[0];if(r)try{if(r.size>32e3)throw new Error("Team JSON must be smaller than 32 kB.");P(JSON.parse(await r.text()))&&A()}catch(l){m.textContent=l instanceof Error?l.message:"Could not import the team."}finally{t.value=""}}),e.querySelector("#export-team")?.addEventListener("click",()=>{if(!P(u))return;const a=URL.createObjectURL(new Blob([JSON.stringify(u,null,2)],{type:"application/json"})),t=document.createElement("a");t.href=a,t.download=`cricket-${E().toLowerCase()}-${S().mode}.json`,t.click(),setTimeout(()=>URL.revokeObjectURL(a),1e3)});const f=e.querySelector("#toss");n.addEventListener("submit",a=>{try{const t=S();U(E(),t.mode,u),Z(t),a.submitter?.getAttribute("name")==="match"&&f&&(a.preventDefault(),f.showModal())}catch(t){a.preventDefault(),R.textContent=t instanceof Error?t.message:"Could not save the match setup."}}),f?.querySelector("form")?.addEventListener("submit",a=>{if(a.submitter?.getAttribute("value")!=="toss")return;a.preventDefault();const t=f.querySelector('[name="call"]')?.value,r=f.querySelector('[name="decision"]')?.value,l=crypto.getRandomValues(new Uint8Array(1))[0]??0,L=ee(S(),t,r,l%2?"heads":"tails");if(te(L)){const s=new URL(n.action);s.searchParams.set("match","1"),location.assign(s)}else{const s=f.querySelector("#toss-status");s&&(s.textContent="Could not save the match. Check your browser storage.")}})}const G=document.querySelector("#app");if(!G)throw new Error("Missing #app element");const b="/cricket97-and-2027/pr/110/";G.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${b}play/?quick=1">Quick Play</a>
        ${se()?`<a href="${b}play/?match=1">Resume match</a>`:""}
        <div class="menu-row"><a href="#edition">Set up match</a><a href="#settings">Settings</a></div>
        <a href="${b}play/">Practice batting or bowling</a>
        <a href="${b}play/?lesson=batting">Learn to play</a>
      </div>
    </section>
    <section class="menu-panel" id="edition" aria-labelledby="edition-title">
      <header><h1 id="edition-title" tabindex="-1">Choose an edition</h1></header>
      <div class="menu-actions">
        <label>Edition<select id="edition-choice">
          ${[..._].reverse().map(({id:e,name:n})=>`<option value="${e}">${n}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${fe(b)}
    <section class="menu-panel" id="settings" aria-labelledby="settings-title">
      <header><h1 id="settings-title" tabindex="-1">Settings</h1></header>
      <div class="menu-actions">
        <label>Batting assist<select id="setting-assist">
          <option value="casual">Casual</option><option value="classic">Classic</option><option value="pro">Pro</option>
        </select></label>
        <label>Ball trail<select id="setting-trail"><option value="on">On</option><option value="off">Off</option></select></label>
        <label>Sound<select id="setting-sound"><option value="on">On</option><option value="off">Off</option></select></label>
        <label>Graphics quality<select id="setting-quality"><option value="auto">Auto</option><option value="phone-low">Performance</option><option value="phone">Balanced</option><option value="desktop">High</option></select></label>
        <a href="#controls">Keyboard controls</a>
        <a class="primary" href="#home" id="save-settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="controls" aria-labelledby="controls-title">
      <header><h1 id="controls-title" tabindex="-1">Keyboard controls</h1></header>
      <div class="menu-actions">
        <label>Action<select id="control-action">
          ${Object.entries(ie).map(([e,{label:n}])=>`<option value="${e}">${n}</option>`).join("")}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
  </main>`;const F=document.querySelector("#match-setup");F&&be(F);const $=document.querySelector("#edition-choice"),Q=document.querySelector("#continue-edition"),w=document.querySelector("#setting-assist"),j=document.querySelector("#setting-trail"),q=document.querySelector("#setting-quality"),k=document.querySelector("#setting-sound"),C=document.querySelector("#control-action"),ye=document.querySelectorAll(".home > .menu-panel");if(!$||!Q||!w||!j||!q||!k||!C)throw new Error("Missing menu controls");function z(e){const n=["#edition","#match-setup","#settings","#controls"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=n==="#edition"?$?.value:"2027";for(const o of ye)o.hidden=`#${o.id}`!==n,!o.hidden&&e&&o.querySelector("h1")?.focus()}$.addEventListener("change",()=>{const e=_.find(({id:n})=>n===$.value);e&&(document.documentElement.dataset.edition=e.id,Q.href=e.id==="1997"?`${b}legacy/?era=${e.legacyEra}`:"#match-setup")});const O=le();w.value=O.assist;j.value=O.trail?"on":"off";q.value=O.quality;k.value=O.sound?"on":"off";let p;function T(){if(k?.value!=="on"||document.hidden){p?.pause();return}p||(p=new Audio(`/cricket97-and-2027/pr/110/assets/${ve.menu}`),p.loop=!0,p.volume=.24),p.play().catch(()=>{})}document.addEventListener("pointerdown",T,{once:!0});document.addEventListener("keydown",T,{once:!0});document.addEventListener("visibilitychange",()=>{p&&T()});k.addEventListener("change",T);window.addEventListener("pagehide",()=>p?.pause());document.querySelector("#save-settings")?.addEventListener("click",()=>{re({assist:w.value==="classic"||w.value==="pro"?w.value:"casual",trail:j.value==="on",sound:k.value==="on",quality:ce(q.value)?q.value:"auto"})});window.addEventListener("hashchange",()=>z(!0));z(!!location.hash);let y=ue(),v=!1;const J=document.querySelector("#assigned-key");function g(){const e=C?.value,n=y[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");J&&(J.textContent=v?"Press a key, or Escape to cancel.":`Current key: ${n}`)}C.addEventListener("change",()=>{v=!1,g()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(v=!1,g())});document.querySelector("#assign-key")?.addEventListener("click",()=>{v=!0,g()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{v=!1,y=de(),V(y),g()});window.addEventListener("keydown",e=>{!v||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!me(e.code)||(e.preventDefault(),v=!1,e.code!=="Escape"&&(y=pe(y,C.value,e.code),V(y)),g())});he(e=>{const n=document.querySelector("dialog[open]");if(n){e==="back"?n.close():H(e,n);return}if(e==="back"){const o={"#controls":"settings","#match-setup":"edition"};location.hash=o[location.hash]??"home"}else{const o=document.querySelector(".home > .menu-panel:not([hidden])");o&&H(e,o)}});g();
