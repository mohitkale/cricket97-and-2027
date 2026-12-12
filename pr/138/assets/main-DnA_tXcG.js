import"./modulepreload-polyfill-B5Qt9EMX.js";import{V as we,s as F,S as Ee,P as ke,a as ae,b as Ce,n as Le,c as qe,t as ne,M as K,r as $e,d as Pe,e as oe,f as Te,T as se,L as Ae,g as Me,E as ce,A as Oe,h as ue,w as xe,i as Ne,l as Ie,j as Re,k as de,v as je,m as De,o as Be,O as He,p as Ue,q as ie}from"./theme-CwlfFuAT.js";import{F as Fe}from"./first-ball-assets-CvGBTObo.js";const Ke="1.1.0",me=[["India","New Zealand","dharamshala","green","day","Dharamshala"],["India","Australia","ahmedabad","dry","night","Ahmedabad"],["India","Pakistan","mcg","hard","night","Melbourne"],["England","New Zealand","lords","green","dusk","London"]],f=e=>e.map(s=>`<option value="${s}">${String(s).replace(/^./,o=>o.toUpperCase())}</option>`).join("");function Ge(e,s){return`
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${e}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <input type="hidden" name="edition" value="2027" />
        
        <label data-modern>Fixture<select id="fixture"><option value="">Custom match</option>
          ${me.map(([o,d,M,,,h])=>`<option value="${M}">${o} v ${d} · ${h}</option>`).join("")}
        </select></label>
        <div class="menu-row">
          <label>Players<select name="mode">${f(Te)}</select></label>
          <label>Overs per side<select name="overs">${f(K[2027].overs)}</select></label>
          <label>Your team<select name="batting">${f(se)}</select></label>
          <label>Opposition<select name="fielding">${f(se)}</select></label>
          <label data-modern>Venue<select name="venue"><optgroup label="Stadiums and practice">${Object.entries(we).filter(([o])=>!F(o)).map(([o,d])=>`<option value="${o}">${d.name}</option>`).join("")}</optgroup><optgroup label="Beyond the stadium">${Object.entries(Ee).map(([o,d])=>`<option value="${o}">${d.name}</option>`).join("")}</optgroup></select></label>
          <label>Pitch<select name="surface">${Object.entries(ke).map(([o,d])=>`<option value="${o}">${d}</option>`).join("")}</select></label>
          <label data-modern>Time<select name="lighting">${f(Ae)}</select></label>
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
    </section>`}function _e(e,s){const o=e.querySelector("form"),d=e.querySelector("#editor-team"),M=e.querySelector("#editor-players"),h=e.querySelector("#editor-status"),V=e.querySelector("#editor-hint"),Q=e.querySelector("#setup-status");if(!o||!d||!M||!h||!Q)throw new Error("Missing match setup controls");let l=s;const i=a=>o.elements.namedItem(a),Se=o.elements.namedItem("edition"),Z=e.querySelector("#match-setup-title"),z=e.querySelector("#format-label"),C=()=>({mode:i("mode").value,batting:i("batting").value,fielding:i("fielding").value,overs:Number(i("overs").value),venue:i("venue").value,surface:i("surface").value,lighting:i("lighting").value,assist:i("assist").value,...l==="1997"&&i("aspect").value==="4:3"&&{aspect:"4:3"}}),L=()=>d.value;let p=[];function j(){const a=p.map((t,r)=>{const c=document.createElement("li"),v=document.createElement("span");v.textContent=`${r+1}. ${t.gender==="male"?"M":"F"}`,c.append(v);for(const u of["name","batting","fielding"]){const n=document.createElement("input"),m=document.createElement("label");m.textContent=u==="name"?"Name":u==="batting"?"Batting":"Fielding",n.value=String(t[u]),u==="name"?(n.maxLength=40,n.addEventListener("input",()=>{t.name=n.value})):(n.type="number",n.min="0",n.max="100",n.addEventListener("input",()=>{t[u]=n.valueAsNumber})),m.append(n),c.append(m)}for(const u of[-1,1]){const n=r+u,m=document.createElement("button");m.type="button",m.textContent=u<0?"↑":"↓",m.setAttribute("aria-label",`Move player ${r+1} ${u<0?"up":"down"}`),m.disabled=n<0||n>=p.length,m.addEventListener("click",()=>{const te=p[n];te&&(p[r]=te,p[n]=t,j())}),c.append(m)}if(l==="2027"){const u=document.createElement("label");u.className="complexion",u.textContent="Skin tone";const n=document.createElement("select");n.innerHTML=f(["Default",...oe]),n.value=t.tone??"Default",n.addEventListener("change",()=>{const m=oe[n.selectedIndex-1];m?t.tone=m:delete t.tone}),u.append(n),c.append(u)}return c});M?.replaceChildren(...a)}function Y(){p=Pe(L(),C().mode,l),V&&(V.textContent=p.length===11?"Team NGP uses this XI in every player mode. Use the arrows to change the batting order.":"Players 1–11 play. Use the arrows to change the order or bring in a reserve."),h&&(h.textContent=""),j()}function D(){const a=i("batting"),t=i("fielding");a.value===t.value&&(t.value=ne(l).find(c=>c!==a.value)??"");for(const c of t.options)c.disabled=c.value===a.value;if(!d)return;const r=d.value;d.innerHTML=f([a.value,t.value]),[a.value,t.value].includes(r)&&(d.value=r),Y()}const O=e.querySelector("#fixture"),X=["batting","fielding","venue","surface","lighting"];O.addEventListener("change",()=>{const a=me.find(t=>t[2]===O.value);a&&(X.forEach((t,r)=>{i(t).value=a[r]}),D())});for(const a of X)i(a).addEventListener("change",()=>{O.value=""});function W(a){O.value="",l=a,Se.value=l;const t=K[l],r=$e(l);for(const v of["batting","fielding"])i(v).innerHTML=f(ne(l));i("overs").innerHTML=f(t.overs);for(const[v,u]of Object.entries(r))i(v).value=String(u);i("aspect").value=r.aspect??"";for(const v of e.querySelectorAll("[data-modern]"))v.hidden=l!=="2027";const c=e.querySelector("[data-retro]");c&&(c.hidden=l!=="1997"),Z&&(Z.textContent=`Cricket ${l}`),z&&(z.textContent=t.label),D()}W(s);const B=i("venue"),ee=()=>{const a=F(B.value);a&&(i("surface").value=a.pitch,i("lighting").value=a.light)};B.addEventListener("change",ee);const H=new URLSearchParams(location.search).get("ground");H&&F(H)&&(B.value=H,ee());for(const a of["mode","batting","fielding"])i(a).addEventListener("change",D);d.addEventListener("change",Y);function U(a){try{return p=ae(L(),C().mode,a,l),h&&(h.textContent=`${L()} team saved.`),!0}catch(t){return h&&(h.textContent=t instanceof Error?t.message:"Could not save the team."),!1}}e.querySelector("#save-team")?.addEventListener("click",()=>U(p)),e.querySelector("#import-team")?.addEventListener("change",async a=>{const t=a.currentTarget,r=t.files?.[0];if(r)try{if(r.size>32e3)throw new Error("Team JSON must be smaller than 32 kB.");U(JSON.parse(await r.text()))&&j()}catch(c){h.textContent=c instanceof Error?c.message:"Could not import the team."}finally{t.value=""}}),e.querySelector("#export-team")?.addEventListener("click",()=>{if(!U(p))return;const a=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:"application/json"})),t=document.createElement("a");t.href=a,t.download=`cricket-${L().toLowerCase()}-${C().mode}.json`,t.click(),setTimeout(()=>URL.revokeObjectURL(a),1e3)});const S=e.querySelector("#toss");return o.addEventListener("submit",a=>{try{const t=C();ae(L(),t.mode,p),Ce(t,l),a.submitter?.getAttribute("name")==="match"&&S&&(a.preventDefault(),S.showModal())}catch(t){a.preventDefault(),Q.textContent=t instanceof Error?t.message:"Could not save the match setup."}}),S?.querySelector("form")?.addEventListener("submit",a=>{if(a.submitter?.getAttribute("value")!=="toss")return;a.preventDefault();const t=S.querySelector('[name="call"]')?.value,r=S.querySelector('[name="decision"]')?.value,[c=0,v]=crypto.getRandomValues(new Uint32Array(2)),u=Le(C(),t,r,c%2?"heads":"tails",K[l].ruleSet,l==="2027"?v:void 0);if(qe(u)){const n=new URL(o.action);n.searchParams.set("match","1"),l==="1997"&&(n.searchParams.set("edition",l),n.searchParams.set("preview","1997")),location.assign(n)}else{const n=S.querySelector("#toss-status");n&&(n.textContent="Could not save the match. Check your browser storage.")}}),W}const pe=document.querySelector("#app");if(!pe)throw new Error("Missing #app element");const w="/cricket97-and-2027/pr/138/",Je=new URLSearchParams(location.search),G=Ue(),he=w+He,Ve=Je.get("edition")==="1997";Ve&&!G&&location.replace(he);const ve="2027",fe=Me(),be=fe?.match.rules.id==="1997-odi",Qe=fe&&(!be||G),Ze=be?"&edition=1997&preview=1997":"";pe.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${w}play/?quick=1">Quick Play</a>
        ${Qe?`<a href="${w}play/?match=1${Ze}">Resume match</a>`:""}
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
          ${[...ce].reverse().map(({id:e,name:s})=>`<option value="${e}">${s}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${Ge(w)}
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
          ${Object.entries(Oe).map(([e,{label:s}])=>`<option value="${e}">${s}</option>`).join("")}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="credits" aria-labelledby="credits-title">
      <header><h1 id="credits-title" tabindex="-1">Credits</h1><p>Cricket: Then. Now. Always. · v${Ke}</p></header>
      <div class="menu-actions">
        <p>Character and motion assets include work by Quaternius, Grab3D, Cesium, and project contributors. Sky panoramas come from Poly Haven contributors.</p>
        <p>The cricket crowd was recorded by OroborosNZ. Original commentary was synthesized offline with eSpeak NG and Piper.</p>
        <p>The game collects no player data. Match saves, rosters, and settings stay in this browser.</p>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/ASSETS.md">Full asset credits and licences</a>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/PRIVACY.md">Game data and privacy</a>
        <a class="primary" href="#home">Back</a>
      </div>
    </section>
  </main>`;const le=document.querySelector("#match-setup"),ze=le&&_e(le,ve),P=document.querySelector("#edition-choice"),ge=document.querySelector("#continue-edition"),q=document.querySelector("#setting-assist"),_=document.querySelector("#setting-trail"),x=document.querySelector("#setting-quality"),A=document.querySelector("#setting-sound"),T=document.querySelector("#setting-palette"),$=document.querySelector("#setting-motion"),N=document.querySelector("#setting-casual-speed"),J=document.querySelector("#setting-cheers"),I=document.querySelector("#control-action"),Ye=document.querySelectorAll(".home > .menu-panel");if(!P||!ge||!q||!_||!x||!A||!T||!$||!N||!J||!I)throw new Error("Missing menu controls");P.value=ve;function ye(e){const s=["#edition","#match-setup","#settings","#controls","#credits"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=s==="#edition"||s==="#match-setup"?P?.value:"2027";for(const o of Ye)o.hidden=`#${o.id}`!==s,!o.hidden&&e&&o.querySelector("h1")?.focus()}P.addEventListener("change",()=>{const e=ce.find(({id:s})=>s===P.value);e&&(document.documentElement.dataset.edition=e.id,ge.href=e.id==="1997"&&!G?he:"#match-setup",ze?.("2027"))});const b=ue();q.value=b.assist;_.value=b.trail?"on":"off";x.value=b.quality;A.value=b.sound?"on":"off";T.value=b.highContrast?"contrast":"standard";$.value=b.motion;N.value=String(b.casualSpeed);J.value=b.cheerCamera?"on":"off";document.documentElement.toggleAttribute("data-high-contrast",b.highContrast);T.addEventListener("change",()=>{document.documentElement.toggleAttribute("data-high-contrast",T.value==="contrast")});let g;function R(){if(A?.value!=="on"||document.hidden){g?.pause();return}g||(g=new Audio(`/cricket97-and-2027/pr/138/assets/${Fe.menu}`),g.loop=!0,g.volume=.24),g.play().catch(()=>{})}document.addEventListener("pointerdown",R,{once:!0});document.addEventListener("keydown",R,{once:!0});document.addEventListener("visibilitychange",()=>{g&&R()});A.addEventListener("change",R);window.addEventListener("pagehide",()=>g?.pause());document.querySelector("#save-settings")?.addEventListener("click",()=>{xe({assist:q.value==="classic"||q.value==="pro"?q.value:"casual",trail:_.value==="on",sound:A.value==="on",cheerCamera:J.value==="on",scorerCamera:ue().scorerCamera,quality:Ne(x.value)?x.value:"auto",highContrast:T.value==="contrast",motion:$.value==="reduce"||$.value==="full"?$.value:"system",casualSpeed:N.value==="0.7"?.7:N.value==="0.85"?.85:1})});window.addEventListener("hashchange",()=>ye(!0));ye(!!location.hash);let E=Ie(),y=!1;const re=document.querySelector("#assigned-key");function k(){const e=I?.value,s=E[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");re&&(re.textContent=y?"Press a key, or Escape to cancel.":`Current key: ${s}`)}I.addEventListener("change",()=>{y=!1,k()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(y=!1,k())});document.querySelector("#assign-key")?.addEventListener("click",()=>{y=!0,k()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{y=!1,E=Re(),de(E),k()});window.addEventListener("keydown",e=>{!y||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!je(e.code)||(e.preventDefault(),y=!1,e.code!=="Escape"&&(E=De(E,I.value,e.code),de(E)),k())});Be(e=>{const s=document.querySelector("dialog[open]");if(s){e==="back"?s.close():ie(e,s);return}if(e==="back"){const o={"#controls":"settings","#match-setup":"edition"};location.hash=o[location.hash]??"home"}else{const o=document.querySelector(".home > .menu-panel:not([hidden])");o&&ie(e,o)}});k();
