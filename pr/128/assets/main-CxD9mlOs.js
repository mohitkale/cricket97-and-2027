import"./modulepreload-polyfill-B5Qt9EMX.js";import{V as fe,P as be,s as X,a as ge,n as ye,b as Se,t as W,M as H,r as we,c as Ee,S as ee,d as ke,T as te,L as Ce,e as Le,E as se,A as qe,f as $e,w as Pe,i as Te,l as Ae,g as Me,h as ie,v as xe,j as Oe,k as Ne,O as Ie,m as Re,o as ae}from"./theme-DSSAkYuA.js";import{F as je}from"./first-ball-assets-DcJ3YPyK.js";const De="1.1.0",le=[["India","New Zealand","dharamshala","green","day","Dharamshala"],["India","Australia","ahmedabad","dry","night","Ahmedabad"],["India","Pakistan","mcg","hard","night","Melbourne"],["England","New Zealand","lords","green","dusk","London"]],f=e=>e.map(s=>`<option value="${s}">${String(s).replace(/^./,o=>o.toUpperCase())}</option>`).join("");function Be(e,s){return`
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${e}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <input type="hidden" name="edition" value="2027" />
        
        <label data-modern>Fixture<select id="fixture"><option value="">Custom match</option>
          ${le.map(([o,u,M,,,h])=>`<option value="${M}">${o} v ${u} · ${h}</option>`).join("")}
        </select></label>
        <div class="menu-row">
          <label>Players<select name="mode">${f(ke)}</select></label>
          <label>Overs per side<select name="overs">${f(H[2027].overs)}</select></label>
          <label>Your team<select name="batting">${f(te)}</select></label>
          <label>Opposition<select name="fielding">${f(te)}</select></label>
          <label data-modern>Venue<select name="venue">${Object.entries(fe).map(([o,u])=>`<option value="${o}">${u.name}</option>`).join("")}</select></label>
          <label>Pitch<select name="surface">${Object.entries(be).map(([o,u])=>`<option value="${o}">${u}</option>`).join("")}</select></label>
          <label data-modern>Time<select name="lighting">${f(Ce)}</select></label>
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
    </section>`}function He(e,s){const o=e.querySelector("form"),u=e.querySelector("#editor-team"),M=e.querySelector("#editor-players"),h=e.querySelector("#editor-status"),_=e.querySelector("#editor-hint"),G=e.querySelector("#setup-status");if(!o||!u||!M||!h||!G)throw new Error("Missing match setup controls");let d=s;const l=a=>o.elements.namedItem(a),ve=o.elements.namedItem("edition"),J=e.querySelector("#match-setup-title"),V=e.querySelector("#format-label"),C=()=>({mode:l("mode").value,batting:l("batting").value,fielding:l("fielding").value,overs:Number(l("overs").value),venue:l("venue").value,surface:l("surface").value,lighting:l("lighting").value,assist:l("assist").value,...d==="1997"&&l("aspect").value==="4:3"&&{aspect:"4:3"}}),L=()=>u.value;let p=[];function j(){const a=p.map((t,r)=>{const c=document.createElement("li"),v=document.createElement("span");v.textContent=`${r+1}. ${t.gender==="male"?"M":"F"}`,c.append(v);for(const n of["name","batting","fielding"]){const i=document.createElement("input"),m=document.createElement("label");m.textContent=n==="name"?"Name":n==="batting"?"Batting":"Fielding",i.value=String(t[n]),n==="name"?(i.maxLength=40,i.addEventListener("input",()=>{t.name=i.value})):(i.type="number",i.min="0",i.max="100",i.addEventListener("input",()=>{t[n]=i.valueAsNumber})),m.append(i),c.append(m)}for(const n of[-1,1]){const i=r+n,m=document.createElement("button");m.type="button",m.textContent=n<0?"↑":"↓",m.setAttribute("aria-label",`Move player ${r+1} ${n<0?"up":"down"}`),m.disabled=i<0||i>=p.length,m.addEventListener("click",()=>{const Y=p[i];Y&&(p[r]=Y,p[i]=t,j())}),c.append(m)}if(d==="2027"){const n=document.createElement("label");n.className="complexion",n.textContent="Skin tone";const i=document.createElement("select");i.innerHTML=f(["Default",...ee]),i.value=t.tone??"Default",i.addEventListener("change",()=>{const m=ee[i.selectedIndex-1];m?t.tone=m:delete t.tone}),n.append(i),c.append(n)}return c});M?.replaceChildren(...a)}function Q(){p=Ee(L(),C().mode,d),_&&(_.textContent=p.length===11?"Team NGP uses this XI in every player mode. Use the arrows to change the batting order.":"Players 1–11 play. Use the arrows to change the order or bring in a reserve."),h&&(h.textContent=""),j()}function D(){const a=l("batting"),t=l("fielding");a.value===t.value&&(t.value=W(d).find(c=>c!==a.value)??"");for(const c of t.options)c.disabled=c.value===a.value;if(!u)return;const r=u.value;u.innerHTML=f([a.value,t.value]),[a.value,t.value].includes(r)&&(u.value=r),Q()}const x=e.querySelector("#fixture"),Z=["batting","fielding","venue","surface","lighting"];x.addEventListener("change",()=>{const a=le.find(t=>t[2]===x.value);a&&(Z.forEach((t,r)=>{l(t).value=a[r]}),D())});for(const a of Z)l(a).addEventListener("change",()=>{x.value=""});function z(a){x.value="",d=a,ve.value=d;const t=H[d],r=we(d);for(const v of["batting","fielding"])l(v).innerHTML=f(W(d));l("overs").innerHTML=f(t.overs);for(const[v,n]of Object.entries(r))l(v).value=String(n);l("aspect").value=r.aspect??"";for(const v of e.querySelectorAll("[data-modern]"))v.hidden=d!=="2027";const c=e.querySelector("[data-retro]");c&&(c.hidden=d!=="1997"),J&&(J.textContent=`Cricket ${d}`),V&&(V.textContent=t.label),D()}z(s);for(const a of["mode","batting","fielding"])l(a).addEventListener("change",D);u.addEventListener("change",Q);function B(a){try{return p=X(L(),C().mode,a,d),h&&(h.textContent=`${L()} team saved.`),!0}catch(t){return h&&(h.textContent=t instanceof Error?t.message:"Could not save the team."),!1}}e.querySelector("#save-team")?.addEventListener("click",()=>B(p)),e.querySelector("#import-team")?.addEventListener("change",async a=>{const t=a.currentTarget,r=t.files?.[0];if(r)try{if(r.size>32e3)throw new Error("Team JSON must be smaller than 32 kB.");B(JSON.parse(await r.text()))&&j()}catch(c){h.textContent=c instanceof Error?c.message:"Could not import the team."}finally{t.value=""}}),e.querySelector("#export-team")?.addEventListener("click",()=>{if(!B(p))return;const a=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:"application/json"})),t=document.createElement("a");t.href=a,t.download=`cricket-${L().toLowerCase()}-${C().mode}.json`,t.click(),setTimeout(()=>URL.revokeObjectURL(a),1e3)});const S=e.querySelector("#toss");return o.addEventListener("submit",a=>{try{const t=C();X(L(),t.mode,p),ge(t,d),a.submitter?.getAttribute("name")==="match"&&S&&(a.preventDefault(),S.showModal())}catch(t){a.preventDefault(),G.textContent=t instanceof Error?t.message:"Could not save the match setup."}}),S?.querySelector("form")?.addEventListener("submit",a=>{if(a.submitter?.getAttribute("value")!=="toss")return;a.preventDefault();const t=S.querySelector('[name="call"]')?.value,r=S.querySelector('[name="decision"]')?.value,c=crypto.getRandomValues(new Uint8Array(1))[0]??0,v=ye(C(),t,r,c%2?"heads":"tails",H[d].ruleSet);if(Se(v)){const n=new URL(o.action);n.searchParams.set("match","1"),d==="1997"&&(n.searchParams.set("edition",d),n.searchParams.set("preview","1997")),location.assign(n)}else{const n=S.querySelector("#toss-status");n&&(n.textContent="Could not save the match. Check your browser storage.")}}),z}const re=document.querySelector("#app");if(!re)throw new Error("Missing #app element");const w="/cricket97-and-2027/pr/128/",Fe=new URLSearchParams(location.search),F=Re(),ce=w+Ie,Ke=Fe.get("edition")==="1997";Ke&&!F&&location.replace(ce);const de="2027",ue=Le(),me=ue?.match.rules.id==="1997-odi",Ue=ue&&(!me||F),_e=me?"&edition=1997&preview=1997":"";re.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${w}play/?quick=1">Quick Play</a>
        ${Ue?`<a href="${w}play/?match=1${_e}">Resume match</a>`:""}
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
          ${[...se].reverse().map(({id:e,name:s})=>`<option value="${e}">${s}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${Be(w)}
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
          ${Object.entries(qe).map(([e,{label:s}])=>`<option value="${e}">${s}</option>`).join("")}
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
  </main>`;const ne=document.querySelector("#match-setup"),Ge=ne&&He(ne,de),P=document.querySelector("#edition-choice"),pe=document.querySelector("#continue-edition"),q=document.querySelector("#setting-assist"),K=document.querySelector("#setting-trail"),O=document.querySelector("#setting-quality"),A=document.querySelector("#setting-sound"),T=document.querySelector("#setting-palette"),$=document.querySelector("#setting-motion"),N=document.querySelector("#setting-casual-speed"),U=document.querySelector("#setting-cheers"),I=document.querySelector("#control-action"),Je=document.querySelectorAll(".home > .menu-panel");if(!P||!pe||!q||!K||!O||!A||!T||!$||!N||!U||!I)throw new Error("Missing menu controls");P.value=de;function he(e){const s=["#edition","#match-setup","#settings","#controls","#credits"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=s==="#edition"||s==="#match-setup"?P?.value:"2027";for(const o of Je)o.hidden=`#${o.id}`!==s,!o.hidden&&e&&o.querySelector("h1")?.focus()}P.addEventListener("change",()=>{const e=se.find(({id:s})=>s===P.value);e&&(document.documentElement.dataset.edition=e.id,pe.href=e.id==="1997"&&!F?ce:"#match-setup",Ge?.("2027"))});const b=$e();q.value=b.assist;K.value=b.trail?"on":"off";O.value=b.quality;A.value=b.sound?"on":"off";T.value=b.highContrast?"contrast":"standard";$.value=b.motion;N.value=String(b.casualSpeed);U.value=b.cheerCamera?"on":"off";document.documentElement.toggleAttribute("data-high-contrast",b.highContrast);T.addEventListener("change",()=>{document.documentElement.toggleAttribute("data-high-contrast",T.value==="contrast")});let g;function R(){if(A?.value!=="on"||document.hidden){g?.pause();return}g||(g=new Audio(`/cricket97-and-2027/pr/128/assets/${je.menu}`),g.loop=!0,g.volume=.24),g.play().catch(()=>{})}document.addEventListener("pointerdown",R,{once:!0});document.addEventListener("keydown",R,{once:!0});document.addEventListener("visibilitychange",()=>{g&&R()});A.addEventListener("change",R);window.addEventListener("pagehide",()=>g?.pause());document.querySelector("#save-settings")?.addEventListener("click",()=>{Pe({assist:q.value==="classic"||q.value==="pro"?q.value:"casual",trail:K.value==="on",sound:A.value==="on",cheerCamera:U.value==="on",quality:Te(O.value)?O.value:"auto",highContrast:T.value==="contrast",motion:$.value==="reduce"||$.value==="full"?$.value:"system",casualSpeed:N.value==="0.7"?.7:N.value==="0.85"?.85:1})});window.addEventListener("hashchange",()=>he(!0));he(!!location.hash);let E=Ae(),y=!1;const oe=document.querySelector("#assigned-key");function k(){const e=I?.value,s=E[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");oe&&(oe.textContent=y?"Press a key, or Escape to cancel.":`Current key: ${s}`)}I.addEventListener("change",()=>{y=!1,k()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(y=!1,k())});document.querySelector("#assign-key")?.addEventListener("click",()=>{y=!0,k()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{y=!1,E=Me(),ie(E),k()});window.addEventListener("keydown",e=>{!y||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!xe(e.code)||(e.preventDefault(),y=!1,e.code!=="Escape"&&(E=Oe(E,I.value,e.code),ie(E)),k())});Ne(e=>{const s=document.querySelector("dialog[open]");if(s){e==="back"?s.close():ae(e,s);return}if(e==="back"){const o={"#controls":"settings","#match-setup":"edition"};location.hash=o[location.hash]??"home"}else{const o=document.querySelector(".home > .menu-panel:not([hidden])");o&&ae(e,o)}});k();
