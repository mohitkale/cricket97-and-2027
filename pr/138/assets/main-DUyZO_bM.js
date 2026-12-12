import"./modulepreload-polyfill-B5Qt9EMX.js";import{V as Le,s as _,S as qe,P as $e,a as ie,b as Ae,n as Pe,c as Te,M as N,r as Me,t as le,d as xe,e as re,h as Oe,m as Ne,f as Ie,T as ce,L as Re,g as je,E as pe,A as De,i as he,w as Be,j as He,l as Fe,k as Ue,o as ve,v as Ke,p as Ge,q as _e,O as Je,u as Ve,x as ue}from"./theme-D3iXWOZZ.js";import{T as Qe,a as Ze,F as ze}from"./first-ball-assets-DcH8yNTa.js";const Ye="1.1.0",fe=[["India","New Zealand","dharamshala","green","day","Dharamshala"],["India","Australia","ahmedabad","dry","night","Ahmedabad"],["India","Pakistan","mcg","hard","night","Melbourne"],["England","New Zealand","lords","green","dusk","London"],[Qe,Ze,"lagaan","dry","day","Mitti Cup"]],f=e=>e.map(i=>`<option value="${i}">${String(i).replace(/^./,n=>n.toUpperCase())}</option>`).join("");function We(e,i){return`
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${e}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <input type="hidden" name="edition" value="2027" />
        
        <label data-modern>Fixture<select id="fixture"><option value="">Custom match</option>
          ${fe.map(([n,m,x,,,v])=>`<option value="${x}">${n} v ${m} · ${v}</option>`).join("")}
        </select></label>
        <div class="menu-row">
          <label id="player-mode">Players<select name="mode">${f(Ie)}</select></label>
          <label>Overs per side<select name="overs">${f(N[2027].overs)}</select></label>
          <label>Your team<select name="batting">${f(ce)}</select></label>
          <label>Opposition<select name="fielding">${f(ce)}</select></label>
          <label data-modern>Venue<select name="venue"><optgroup label="Stadiums and practice">${Object.entries(Le).filter(([n])=>!_(n)).map(([n,m])=>`<option value="${n}">${m.name}</option>`).join("")}</optgroup><optgroup label="Beyond the stadium">${Object.entries(qe).map(([n,m])=>`<option value="${n}">${m.name}</option>`).join("")}</optgroup></select></label>
          <label>Pitch<select name="surface">${Object.entries($e).map(([n,m])=>`<option value="${n}">${m}</option>`).join("")}</select></label>
          <label data-modern>Time<select name="lighting">${f(Re)}</select></label>
          <label>Difficulty<select name="assist">${f(["casual","classic","pro"])}</select></label>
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
    </section>`}function Xe(e,i){const n=e.querySelector("form"),m=e.querySelector("#editor-team"),x=e.querySelector("#editor-players"),v=e.querySelector("#editor-status"),Z=e.querySelector("#editor-hint"),z=e.querySelector("#setup-status");if(!n||!m||!x||!v||!z)throw new Error("Missing match setup controls");let c=i;const l=a=>n.elements.namedItem(a),ke=n.elements.namedItem("edition"),Y=e.querySelector("#match-setup-title"),B=e.querySelector("#format-label"),S=()=>({mode:l("mode").value,batting:l("batting").value,fielding:l("fielding").value,overs:Number(l("overs").value),venue:l("venue").value,surface:l("surface").value,lighting:l("lighting").value,assist:l("assist").value,...c==="1997"&&l("aspect").value==="4:3"&&{aspect:"4:3"}}),w=()=>m.value;let h=[];function H(){const a=h.map((t,r)=>{const d=document.createElement("li"),p=document.createElement("span");p.textContent=`${r+1}. ${t.gender==="male"?"M":"F"}`,d.append(p);for(const s of["name","batting","fielding"]){const o=document.createElement("input"),u=document.createElement("label");u.textContent=s==="name"?"Name":s==="batting"?"Batting":"Fielding",o.value=String(t[s]),s==="name"?(o.maxLength=40,o.addEventListener("input",()=>{t.name=o.value})):(o.type="number",o.min="0",o.max="100",o.addEventListener("input",()=>{t[s]=o.valueAsNumber})),u.append(o),d.append(u)}for(const s of[-1,1]){const o=r+s,u=document.createElement("button");u.type="button",u.textContent=s<0?"↑":"↓",u.setAttribute("aria-label",`Move player ${r+1} ${s<0?"up":"down"}`),u.disabled=o<0||o>=h.length,u.addEventListener("click",()=>{const se=h[o];se&&(h[r]=se,h[o]=t,H())}),d.append(u)}if(c==="2027"){const s=document.createElement("label");s.className="complexion",s.textContent="Skin tone";const o=document.createElement("select");o.innerHTML=f(["Default",...re]),o.value=t.tone??"Default",o.addEventListener("change",()=>{const u=re[o.selectedIndex-1];u?t.tone=u:delete t.tone}),s.append(o),d.append(s)}return d});x?.replaceChildren(...a)}function W(){h=xe(w(),S().mode,c),Z&&(Z.textContent=h.length===11?`${w()} uses this XI in every player mode. Use the arrows to change the batting order.`:"Players 1–11 play. Use the arrows to change the order or bring in a reserve."),v&&(v.textContent=""),H()}const O=l("venue"),F=()=>{const a=_(O.value);a&&(l("surface").value=a.pitch,l("lighting").value=a.light)};let X;function U(a=!1){const t=l("batting"),r=l("fielding");t.value===r.value&&(r.value=le(c).find(u=>u!==t.value)??"");for(const u of r.options)u.disabled=u.value===t.value;const d=S(),p=Oe(d.batting,d.fielding);a&&p&&p!==X&&(O.value=p,F()),X=p;const s=Ne(d);if(e.querySelector("#player-mode")?.toggleAttribute("hidden",s),B&&(B.toggleAttribute("data-cup",s),B.textContent=s?"Mitti Cup · Who can hit more sixes?":N[c].label),ee&&(ee.textContent=s?"Mitti Cup · Toss":"Toss"),!m)return;const o=m.value;m.innerHTML=f([t.value,r.value]),[t.value,r.value].includes(o)&&(m.value=o),W()}const q=e.querySelector("#fixture"),ee=e.querySelector("#toss-title"),te=["batting","fielding","venue","surface","lighting"];function ae(){const a=fe.find(t=>t[2]===q.value);a&&(te.forEach((t,r)=>{l(t).value=a[r]}),U())}q.addEventListener("change",ae);for(const a of te)l(a).addEventListener("change",()=>{q.value=""});function oe(a){q.value="",c=a,ke.value=c;const t=N[c],r=Me(c);for(const p of["batting","fielding"])l(p).innerHTML=f(le(c));l("overs").innerHTML=f(t.overs);for(const[p,s]of Object.entries(r))l(p).value=String(s);l("aspect").value=r.aspect??"";for(const p of e.querySelectorAll("[data-modern]"))p.hidden=c!=="2027";const d=e.querySelector("[data-retro]");d&&(d.hidden=c!=="1997"),Y&&(Y.textContent=`Cricket ${c}`),U()}oe(i),O.addEventListener("change",F);const ne=new URLSearchParams(location.search),K=ne.get("ground");K&&_(K)?(O.value=K,F()):ne.get("fixture")==="mitti"&&(q.value="lagaan",ae());for(const a of["mode","batting","fielding"])l(a).addEventListener("change",()=>U(a!=="mode"));m.addEventListener("change",W);function G(a){try{return h=ie(w(),S().mode,a,c),v&&(v.textContent=`${w()} team saved.`),!0}catch(t){return v&&(v.textContent=t instanceof Error?t.message:"Could not save the team."),!1}}e.querySelector("#save-team")?.addEventListener("click",()=>G(h)),e.querySelector("#import-team")?.addEventListener("change",async a=>{const t=a.currentTarget,r=t.files?.[0];if(r)try{if(r.size>32e3)throw new Error("Team JSON must be smaller than 32 kB.");G(JSON.parse(await r.text()))&&H()}catch(d){v.textContent=d instanceof Error?d.message:"Could not import the team."}finally{t.value=""}}),e.querySelector("#export-team")?.addEventListener("click",()=>{if(!G(h))return;const a=URL.createObjectURL(new Blob([JSON.stringify(h,null,2)],{type:"application/json"})),t=document.createElement("a");t.href=a,t.download=`cricket-${w().toLowerCase()}-${S().mode}.json`,t.click(),setTimeout(()=>URL.revokeObjectURL(a),1e3)});const E=e.querySelector("#toss");return n.addEventListener("submit",a=>{try{const t=S();ie(w(),t.mode,h),Ae(t,c),a.submitter?.getAttribute("name")==="match"&&E&&(a.preventDefault(),E.showModal())}catch(t){a.preventDefault(),z.textContent=t instanceof Error?t.message:"Could not save the match setup."}}),E?.querySelector("form")?.addEventListener("submit",a=>{if(a.submitter?.getAttribute("value")!=="toss")return;a.preventDefault();const t=E.querySelector('[name="call"]')?.value,r=E.querySelector('[name="decision"]')?.value,[d=0,p]=crypto.getRandomValues(new Uint32Array(2)),s=Pe(S(),t,r,d%2?"heads":"tails",N[c].ruleSet,c==="2027"?p:void 0);if(Te(s)){const o=new URL(n.action);o.searchParams.set("match","1"),c==="1997"&&(o.searchParams.set("edition",c),o.searchParams.set("preview","1997")),location.assign(o)}else{const o=E.querySelector("#toss-status");o&&(o.textContent="Could not save the match. Check your browser storage.")}}),oe}const be=document.querySelector("#app");if(!be)throw new Error("Missing #app element");const C="/cricket97-and-2027/pr/138/",et=new URLSearchParams(location.search),J=Ve(),ge=C+Je,tt=et.get("edition")==="1997";tt&&!J&&location.replace(ge);const ye="2027",Se=je(),we=Se?.match.rules.id==="1997-odi",at=Se&&(!we||J),ot=we?"&edition=1997&preview=1997":"";be.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${C}play/?quick=1">Quick Play</a>
        ${at?`<a href="${C}play/?match=1${ot}">Resume match</a>`:""}
        <div class="menu-row"><a href="#edition">Set up match</a><a href="#settings">Settings</a></div>
        <a href="${C}play/">Practice batting or bowling</a>
        <a href="${C}play/?lesson=batting">Learn to play</a>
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
          ${[...pe].reverse().map(({id:e,name:i})=>`<option value="${e}">${i}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${We(C)}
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
        <label>Cheerleader camera · Cricket 2027<select id="setting-cheers"><option value="on">After boundaries and wickets</option><option value="off">Off</option></select></label>
        <a href="#controls">Keyboard controls</a>
        <a class="primary" href="#home" id="save-settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="controls" aria-labelledby="controls-title">
      <header><h1 id="controls-title" tabindex="-1">Keyboard controls</h1></header>
      <div class="menu-actions">
        <label>Action<select id="control-action">
          ${Object.entries(De).map(([e,{label:i}])=>`<option value="${e}">${i}</option>`).join("")}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="credits" aria-labelledby="credits-title">
      <header><h1 id="credits-title" tabindex="-1">Credits</h1><p>Cricket: Then. Now. Always. · v${Ye}</p></header>
      <div class="menu-actions">
        <p>Character and motion assets include work by Quaternius, Grab3D, Cesium, and project contributors. Sky panoramas come from Poly Haven contributors.</p>
        <p>The cricket crowd was recorded by OroborosNZ. Original commentary was synthesized offline with eSpeak NG and Piper.</p>
        <p>The game collects no player data. Match saves, rosters, and settings stay in this browser.</p>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/ASSETS.md">Full asset credits and licences</a>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/PRIVACY.md">Game data and privacy</a>
        <a class="primary" href="#home">Back</a>
      </div>
    </section>
  </main>`;const de=document.querySelector("#match-setup"),nt=de&&Xe(de,ye),P=document.querySelector("#edition-choice"),Ee=document.querySelector("#continue-edition"),$=document.querySelector("#setting-assist"),V=document.querySelector("#setting-trail"),I=document.querySelector("#setting-quality"),M=document.querySelector("#setting-sound"),T=document.querySelector("#setting-palette"),A=document.querySelector("#setting-motion"),R=document.querySelector("#setting-casual-speed"),Q=document.querySelector("#setting-cheers"),j=document.querySelector("#control-action"),st=document.querySelectorAll(".home > .menu-panel");if(!P||!Ee||!$||!V||!I||!M||!T||!A||!R||!Q||!j)throw new Error("Missing menu controls");P.value=ye;function Ce(e){const i=["#edition","#match-setup","#settings","#controls","#credits"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=i==="#edition"||i==="#match-setup"?P?.value:"2027";for(const n of st)n.hidden=`#${n.id}`!==i,!n.hidden&&e&&n.querySelector("h1")?.focus()}P.addEventListener("change",()=>{const e=pe.find(({id:i})=>i===P.value);e&&(document.documentElement.dataset.edition=e.id,Ee.href=e.id==="1997"&&!J?ge:"#match-setup",nt?.("2027"))});const b=he();$.value=b.assist;V.value=b.trail?"on":"off";I.value=b.quality;M.value=b.sound?"on":"off";T.value=b.highContrast?"contrast":"standard";A.value=b.motion;R.value=String(b.casualSpeed);Q.value=b.cheerCamera?"on":"off";document.documentElement.toggleAttribute("data-high-contrast",b.highContrast);T.addEventListener("change",()=>{document.documentElement.toggleAttribute("data-high-contrast",T.value==="contrast")});let g;function D(){if(M?.value!=="on"||document.hidden){g?.pause();return}g||(g=new Audio(`/cricket97-and-2027/pr/138/assets/${ze.menu}`),g.loop=!0,g.volume=.24),g.play().catch(()=>{})}document.addEventListener("pointerdown",D,{once:!0});document.addEventListener("keydown",D,{once:!0});document.addEventListener("visibilitychange",()=>{g&&D()});M.addEventListener("change",D);window.addEventListener("pagehide",()=>g?.pause());document.querySelector("#save-settings")?.addEventListener("click",()=>{Be({assist:$.value==="classic"||$.value==="pro"?$.value:"casual",trail:V.value==="on",sound:M.value==="on",cheerCamera:Q.value==="on",scorerCamera:he().scorerCamera,quality:He(I.value)?I.value:"auto",highContrast:T.value==="contrast",motion:A.value==="reduce"||A.value==="full"?A.value:"system",casualSpeed:R.value==="0.7"?.7:R.value==="0.85"?.85:1})});window.addEventListener("hashchange",()=>Ce(!0));Ce(!!location.hash);let k=Fe(),y=!1;const me=document.querySelector("#assigned-key");function L(){const e=j?.value,i=k[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");me&&(me.textContent=y?"Press a key, or Escape to cancel.":`Current key: ${i}`)}j.addEventListener("change",()=>{y=!1,L()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(y=!1,L())});document.querySelector("#assign-key")?.addEventListener("click",()=>{y=!0,L()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{y=!1,k=Ue(),ve(k),L()});window.addEventListener("keydown",e=>{!y||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!Ke(e.code)||(e.preventDefault(),y=!1,e.code!=="Escape"&&(k=Ge(k,j.value,e.code),ve(k)),L())});_e(e=>{const i=document.querySelector("dialog[open]");if(i){e==="back"?i.close():ue(e,i);return}if(e==="back"){const n={"#controls":"settings","#match-setup":"edition"};location.hash=n[location.hash]??"home"}else{const n=document.querySelector(".home > .menu-panel:not([hidden])");n&&ue(e,n)}});L();
