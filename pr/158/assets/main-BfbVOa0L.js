import"./modulepreload-polyfill-B5Qt9EMX.js";import{V as Le,s as G,S as $e,P as Pe,a as le,b as Ae,n as Te,c as xe,M as N,r as Me,t as re,d as Oe,e as ce,g as Ne,h as Ie,m as _e,f as Re,T as ue,L as je,i as Be,E as he,A as De,j as ve,w as Fe,k as He,l as Ue,o as Ke,p as fe,v as Ge,q as Je,u as Ve,O as Ye,x as Qe,y as de}from"./theme-DI2Xur8C.js";import{T as Ze,a as ze,F as We}from"./first-ball-assets-fgcO-yZY.js";const Xe="1.1.0",be=[["India","New Zealand","dharamshala","green","day","Dharamshala"],["India","Australia","ahmedabad","dry","night","Ahmedabad"],["India","Pakistan","mcg","hard","night","Melbourne"],["England","New Zealand","lords","green","dusk","London"],[Ze,ze,"lagaan","dry","day","Mitti Cup"]],f=e=>e.map(l=>`<option value="${l}">${String(l).replace(/^./,n=>n.toUpperCase())}</option>`).join("");function et(e,l){return`
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${e}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <input type="hidden" name="edition" value="2027" />
        
        <label data-modern>Fixture<select id="fixture"><option value="">Custom match</option>
          ${be.map(([n,p,O,,,v])=>`<option value="${O}">${n} v ${p} · ${v}</option>`).join("")}
        </select></label>
        <div class="menu-row">
          <label id="player-mode">Players<select name="mode">${f(Re)}</select></label>
          <label>Overs per side<select name="overs">${f(N[2027].overs)}</select></label>
          <label>Your team<select name="batting">${f(ue)}</select></label>
          <label>Opposition<select name="fielding">${f(ue)}</select></label>
          <label data-modern>Venue<select name="venue"><optgroup label="Stadiums and practice">${Object.entries(Le).filter(([n])=>!G(n)).map(([n,p])=>`<option value="${n}">${p.name}</option>`).join("")}</optgroup><optgroup label="Beyond the stadium">${Object.entries($e).map(([n,p])=>`<option value="${n}">${p.name}</option>`).join("")}</optgroup></select><small id="ground-guide"></small></label>
          <label>Pitch<select name="surface">${Object.entries(Pe).map(([n,p])=>`<option value="${n}">${p}</option>`).join("")}</select></label>
          <label data-modern>Time<select name="lighting">${f(je)}</select></label>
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
    </section>`}function tt(e,l){const n=e.querySelector("form"),p=e.querySelector("#editor-team"),O=e.querySelector("#editor-players"),v=e.querySelector("#editor-status"),Q=e.querySelector("#editor-hint"),Z=e.querySelector("#setup-status");if(!n||!p||!O||!v||!Z)throw new Error("Missing match setup controls");let c=l;const r=a=>n.elements.namedItem(a),qe=n.elements.namedItem("edition"),z=e.querySelector("#match-setup-title"),B=e.querySelector("#format-label"),S=()=>({mode:r("mode").value,batting:r("batting").value,fielding:r("fielding").value,overs:Number(r("overs").value),venue:r("venue").value,surface:r("surface").value,lighting:r("lighting").value,assist:r("assist").value,...c==="1997"&&r("aspect").value==="4:3"&&{aspect:"4:3"}}),w=()=>p.value;let h=[];function D(){const a=h.map((t,i)=>{const u=document.createElement("li"),m=document.createElement("span");m.textContent=`${i+1}. ${t.gender==="male"?"M":"F"}`,u.append(m);for(const s of["name","batting","fielding"]){const o=document.createElement("input"),d=document.createElement("label");d.textContent=s==="name"?"Name":s==="batting"?"Batting":"Fielding",o.value=String(t[s]),s==="name"?(o.maxLength=40,o.addEventListener("input",()=>{t.name=o.value})):(o.type="number",o.min="0",o.max="100",o.addEventListener("input",()=>{t[s]=o.valueAsNumber})),d.append(o),u.append(d)}for(const s of[-1,1]){const o=i+s,d=document.createElement("button");d.type="button",d.textContent=s<0?"↑":"↓",d.setAttribute("aria-label",`Move player ${i+1} ${s<0?"up":"down"}`),d.disabled=o<0||o>=h.length,d.addEventListener("click",()=>{const ie=h[o];ie&&(h[i]=ie,h[o]=t,D())}),u.append(d)}if(c==="2027"){const s=document.createElement("label");s.className="complexion",s.textContent="Skin tone";const o=document.createElement("select");o.innerHTML=f(["Default",...ce]),o.value=t.tone??"Default",o.addEventListener("change",()=>{const d=ce[o.selectedIndex-1];d?t.tone=d:delete t.tone}),s.append(o),u.append(s)}return u});O?.replaceChildren(...a)}function W(){h=Oe(w(),S().mode,c),Q&&(Q.textContent=h.length===11?`${w()} uses this XI in every player mode. Use the arrows to change the batting order.`:"Players 1–11 play. Use the arrows to change the order or bring in a reserve."),v&&(v.textContent=""),D()}const L=r("venue");function X(){const a=e.querySelector("#ground-guide");if(!a||c!=="2027")return;const{square:t,straight:i,pace:u,air:m,crosswind:s}=Ne(L.value),o=u>1?"Fast outfield":u<1?"Slower outfield":"Even outfield";a.textContent=`${t} m square · ${i} m straight · ${s?`${s} m/s crosswind on lofts`:m<.98?"Extra carry":o}`}const F=()=>{X();const a=G(L.value);a&&(r("surface").value=a.pitch,r("lighting").value=a.light)};let ee;function H(a=!1){const t=r("batting"),i=r("fielding");t.value===i.value&&(i.value=re(c).find(d=>d!==t.value)??"");for(const d of i.options)d.disabled=d.value===t.value;const u=S(),m=Ie(u.batting,u.fielding);a&&m&&m!==ee&&(L.value=m,F()),ee=m,X();const s=_e(u);if(e.querySelector("#player-mode")?.toggleAttribute("hidden",s),B&&(B.toggleAttribute("data-cup",s),B.textContent=s?"Mitti Cup · Who can hit more sixes?":N[c].label),te&&(te.textContent=s?"Mitti Cup · Toss":"Toss"),!p)return;const o=p.value;p.innerHTML=f([t.value,i.value]),[t.value,i.value].includes(o)&&(p.value=o),W()}const $=e.querySelector("#fixture"),te=e.querySelector("#toss-title"),ae=["batting","fielding","venue","surface","lighting"];function oe(){const a=be.find(t=>t[2]===$.value);a&&(ae.forEach((t,i)=>{r(t).value=a[i]}),H())}$.addEventListener("change",oe);for(const a of ae)r(a).addEventListener("change",()=>{$.value=""});function ne(a){$.value="",c=a,qe.value=c;const t=N[c],i=Me(c);for(const m of["batting","fielding"])r(m).innerHTML=f(re(c));r("overs").innerHTML=f(t.overs);for(const[m,s]of Object.entries(i))r(m).value=String(s);r("aspect").value=i.aspect??"";for(const m of e.querySelectorAll("[data-modern]"))m.hidden=c!=="2027";const u=e.querySelector("[data-retro]");u&&(u.hidden=c!=="1997"),z&&(z.textContent=`Cricket ${c}`),H()}ne(l),L.addEventListener("change",F);const se=new URLSearchParams(location.search),U=se.get("ground");U&&G(U)?(L.value=U,F()):se.get("fixture")==="mitti"&&($.value="lagaan",oe());for(const a of["mode","batting","fielding"])r(a).addEventListener("change",()=>H(a!=="mode"));p.addEventListener("change",W);function K(a){try{return h=le(w(),S().mode,a,c),v&&(v.textContent=`${w()} team saved.`),!0}catch(t){return v&&(v.textContent=t instanceof Error?t.message:"Could not save the team."),!1}}e.querySelector("#save-team")?.addEventListener("click",()=>K(h)),e.querySelector("#import-team")?.addEventListener("change",async a=>{const t=a.currentTarget,i=t.files?.[0];if(i)try{if(i.size>32e3)throw new Error("Team JSON must be smaller than 32 kB.");K(JSON.parse(await i.text()))&&D()}catch(u){v.textContent=u instanceof Error?u.message:"Could not import the team."}finally{t.value=""}}),e.querySelector("#export-team")?.addEventListener("click",()=>{if(!K(h))return;const a=URL.createObjectURL(new Blob([JSON.stringify(h,null,2)],{type:"application/json"})),t=document.createElement("a");t.href=a,t.download=`cricket-${w().toLowerCase()}-${S().mode}.json`,t.click(),setTimeout(()=>URL.revokeObjectURL(a),1e3)});const E=e.querySelector("#toss");return n.addEventListener("submit",a=>{try{const t=S();le(w(),t.mode,h),Ae(t,c),a.submitter?.getAttribute("name")==="match"&&E&&(a.preventDefault(),E.showModal())}catch(t){a.preventDefault(),Z.textContent=t instanceof Error?t.message:"Could not save the match setup."}}),E?.querySelector("form")?.addEventListener("submit",a=>{if(a.submitter?.getAttribute("value")!=="toss")return;a.preventDefault();const t=E.querySelector('[name="call"]')?.value,i=E.querySelector('[name="decision"]')?.value,[u=0,m]=crypto.getRandomValues(new Uint32Array(2)),s=Te(S(),t,i,u%2?"heads":"tails",N[c].ruleSet,c==="2027"?m:void 0);if(xe(s)){const o=new URL(n.action);o.searchParams.set("match","1"),c==="1997"&&(o.searchParams.set("edition",c),o.searchParams.set("preview","1997")),location.assign(o)}else{const o=E.querySelector("#toss-status");o&&(o.textContent="Could not save the match. Check your browser storage.")}}),ne}const ge=document.querySelector("#app");if(!ge)throw new Error("Missing #app element");const C="/cricket97-and-2027/pr/158/",at=new URLSearchParams(location.search),J=Qe(),ye=C+Ye,ot=at.get("edition")==="1997";ot&&!J&&location.replace(ye);const Se="2027",we=Be(),Ee=we?.match.rules.id==="1997-odi",nt=we&&(!Ee||J),st=Ee?"&edition=1997&preview=1997":"";ge.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${C}play/?quick=1">Quick Play</a>
        ${nt?`<a href="${C}play/?match=1${st}">Resume match</a>`:""}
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
          ${[...he].reverse().map(({id:e,name:l})=>`<option value="${e}">${l}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${et(C)}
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
          ${Object.entries(De).map(([e,{label:l}])=>`<option value="${e}">${l}</option>`).join("")}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="credits" aria-labelledby="credits-title">
      <header><h1 id="credits-title" tabindex="-1">Credits</h1><p>Cricket: Then. Now. Always. · v${Xe}</p></header>
      <div class="menu-actions">
        <p>Character and motion assets include work by Quaternius, Grab3D, Cesium, and project contributors. Sky panoramas come from Poly Haven contributors.</p>
        <p>Wrist-spin arm motion adapted from <a href="https://doi.org/10.17632/dh2997483c.1">Nipun Lakshan’s cricket kinematics</a> under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
        <p>Batting, pace and fielding motion tracked and retargeted from <a href="https://commons.wikimedia.org/wiki/File:USC_v_Palmwoods_%E2%80%93_2021-22_Sunshine_Coast_Cricket_Association_Division_6_Semi_Final_(1).webm">USC v Palmwoods by PattmanSport</a> under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
        <p>The cricket crowd was recorded by OroborosNZ. Original commentary was synthesized offline with eSpeak NG and Piper.</p>
        <p>The game collects no player data. Match saves, rosters, and settings stay in this browser.</p>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/ASSETS.md">Full asset credits and licences</a>
        <a href="https://github.com/mohitkale/cricket97-and-2027/blob/main/PRIVACY.md">Game data and privacy</a>
        <a class="primary" href="#home">Back</a>
      </div>
    </section>
  </main>`;const me=document.querySelector("#match-setup"),it=me&&tt(me,Se),T=document.querySelector("#edition-choice"),Ce=document.querySelector("#continue-edition"),P=document.querySelector("#setting-assist"),V=document.querySelector("#setting-trail"),I=document.querySelector("#setting-quality"),M=document.querySelector("#setting-sound"),x=document.querySelector("#setting-palette"),A=document.querySelector("#setting-motion"),_=document.querySelector("#setting-casual-speed"),Y=document.querySelector("#setting-cheers"),R=document.querySelector("#control-action"),lt=document.querySelectorAll(".home > .menu-panel");if(!T||!Ce||!P||!V||!I||!M||!x||!A||!_||!Y||!R)throw new Error("Missing menu controls");T.value=Se;function ke(e){const l=["#edition","#match-setup","#settings","#controls","#credits"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=l==="#edition"||l==="#match-setup"?T?.value:"2027";for(const n of lt)n.hidden=`#${n.id}`!==l,!n.hidden&&e&&n.querySelector("h1")?.focus()}T.addEventListener("change",()=>{const e=he.find(({id:l})=>l===T.value);e&&(document.documentElement.dataset.edition=e.id,Ce.href=e.id==="1997"&&!J?ye:"#match-setup",it?.("2027"))});const b=ve();P.value=b.assist;V.value=b.trail?"on":"off";I.value=b.quality;M.value=b.sound?"on":"off";x.value=b.highContrast?"contrast":"standard";A.value=b.motion;_.value=String(b.casualSpeed);Y.value=b.cheerCamera?"on":"off";document.documentElement.toggleAttribute("data-high-contrast",b.highContrast);x.addEventListener("change",()=>{document.documentElement.toggleAttribute("data-high-contrast",x.value==="contrast")});let g;function j(){if(M?.value!=="on"||document.hidden){g?.pause();return}g||(g=new Audio(`/cricket97-and-2027/pr/158/assets/${We.menu}`),g.loop=!0,g.volume=.24),g.play().catch(()=>{})}document.addEventListener("pointerdown",j,{once:!0});document.addEventListener("keydown",j,{once:!0});document.addEventListener("visibilitychange",()=>{g&&j()});M.addEventListener("change",j);window.addEventListener("pagehide",()=>g?.pause());document.querySelector("#save-settings")?.addEventListener("click",()=>{Fe({assist:P.value==="classic"||P.value==="pro"?P.value:"casual",trail:V.value==="on",sound:M.value==="on",cheerCamera:Y.value==="on",scorerCamera:ve().scorerCamera,quality:He(I.value)?I.value:"auto",highContrast:x.value==="contrast",motion:A.value==="reduce"||A.value==="full"?A.value:"system",casualSpeed:_.value==="0.7"?.7:_.value==="0.85"?.85:1})});window.addEventListener("hashchange",()=>ke(!0));ke(!!location.hash);let k=Ue(),y=!1;const pe=document.querySelector("#assigned-key");function q(){const e=R?.value,l=k[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");pe&&(pe.textContent=y?"Press a key, or Escape to cancel.":`Current key: ${l}`)}R.addEventListener("change",()=>{y=!1,q()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(y=!1,q())});document.querySelector("#assign-key")?.addEventListener("click",()=>{y=!0,q()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{y=!1,k=Ke(),fe(k),q()});window.addEventListener("keydown",e=>{!y||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!Ge(e.code)||(e.preventDefault(),y=!1,e.code!=="Escape"&&(k=Je(k,R.value,e.code),fe(k)),q())});Ve(e=>{const l=document.querySelector("dialog[open]");if(l){e==="back"?l.close():de(e,l);return}if(e==="back"){const n={"#controls":"settings","#match-setup":"edition"};location.hash=n[location.hash]??"home"}else{const n=document.querySelector(".home > .menu-panel:not([hidden])");n&&de(e,n)}});q();
