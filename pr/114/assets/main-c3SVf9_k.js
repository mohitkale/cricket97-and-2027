import"./modulepreload-polyfill-B5Qt9EMX.js";import{V as se,P as ie,s as Q,a as le,n as re,M as I,b as ce,r as ue,T as B,c as de,d as me,L as pe,e as he,A as ve,f as be,w as fe,i as ge,l as ye,g as Se,h as X,v as Ee,j as we,k as qe,m as z}from"./theme-BXMWdQxb.js";import{F as Le}from"./first-ball-assets-Die2Bdvd.js";const Z=[{id:"1997",year:1997,name:"1997 Edition",line:"Low-poly, quick, one more match before dinner.",legacyEra:"97"},{id:"2027",year:2027,name:"2027 Edition",line:"Floodlights, broadcast cameras, a bigger stage.",legacyEra:"2027"}],v=e=>e.map(o=>`<option value="${o}">${String(o).replace(/^./,n=>n.toUpperCase())}</option>`).join("");function ke(e){return`
    <section class="menu-panel match-setup" id="match-setup" aria-labelledby="match-setup-title">
      <header><h1 id="match-setup-title" tabindex="-1">Cricket 2027</h1></header>
      <form class="menu-actions" action="${e}play/" method="get">
        <input type="hidden" name="setup" value="1" />
        <input type="hidden" name="edition" value="2027" />
        <div class="menu-row">
          <label>Players<select name="mode">${v(me)}</select></label>
          <label>Overs per side<select name="overs">${v(I[2027].overs)}</select></label>
          <label>Your team<select name="batting">${v(B)}</select></label>
          <label>Opposition<select name="fielding">${v(B)}</select></label>
          <label data-modern>Venue<select name="venue">${Object.entries(se).map(([o,n])=>`<option value="${o}">${n.name}</option>`).join("")}</select></label>
          <label>Pitch<select name="surface">${Object.entries(ie).map(([o,n])=>`<option value="${o}">${n}</option>`).join("")}</select></label>
          <label data-modern>Time<select name="lighting">${v(pe)}</select></label>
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
    </section>`}function Ce(e,o){const n=e.querySelector("form"),g=e.querySelector("#editor-team"),K=e.querySelector("#editor-players"),p=e.querySelector("#editor-status"),U=e.querySelector("#setup-status");if(!n||!g||!K||!p||!U)throw new Error("Missing match setup controls");let u=o;const r=a=>n.elements.namedItem(a),ne=n.elements.namedItem("edition"),F=e.querySelector("#match-setup-title"),H=e.querySelector("#format-label"),q=()=>({mode:r("mode").value,batting:r("batting").value,fielding:r("fielding").value,overs:Number(r("overs").value),venue:r("venue").value,surface:r("surface").value,lighting:r("lighting").value,assist:r("assist").value,...u==="1997"&&r("aspect").value==="4:3"&&{aspect:"4:3"}}),L=()=>g.value;let d=[];function R(){const a=d.map((t,l)=>{const i=document.createElement("li"),h=document.createElement("span");h.textContent=`${l+1}. ${t.gender==="male"?"M":"F"}`,i.append(h);for(const s of["name","batting","fielding"]){const c=document.createElement("input"),m=document.createElement("label");m.textContent=s==="name"?"Name":s==="batting"?"Batting":"Fielding",c.value=String(t[s]),s==="name"?(c.maxLength=40,c.addEventListener("input",()=>{t.name=c.value})):(c.type="number",c.min="0",c.max="100",c.addEventListener("input",()=>{t[s]=c.valueAsNumber})),m.append(c),i.append(m)}for(const s of[-1,1]){const c=l+s,m=document.createElement("button");m.type="button",m.textContent=s<0?"↑":"↓",m.setAttribute("aria-label",`Move player ${l+1} ${s<0?"up":"down"}`),m.disabled=c<0||c>=d.length,m.addEventListener("click",()=>{const G=d[c];G&&(d[l]=G,d[c]=t,R())}),i.append(m)}return i});K?.replaceChildren(...a)}function J(){d=de(L(),q().mode),p&&(p.textContent=""),R()}function _(){const a=r("batting"),t=r("fielding");a.value===t.value&&(t.value=B.find(i=>i!==a.value)??"");for(const i of t.options)i.disabled=i.value===a.value;if(!g)return;const l=g.value;g.innerHTML=v([a.value,t.value]),[a.value,t.value].includes(l)&&(g.value=l),J()}function V(a){u=a,ne.value=u;const t=I[u],l=ue(u);r("overs").innerHTML=v(t.overs);for(const[h,s]of Object.entries(l))r(h).value=String(s);r("aspect").value=l.aspect??"";for(const h of e.querySelectorAll("[data-modern]"))h.hidden=u!=="2027";const i=e.querySelector("[data-retro]");i&&(i.hidden=u!=="1997"),F&&(F.textContent=`Cricket ${u}`),H&&(H.textContent=t.label),_()}V(o);for(const a of["mode","batting","fielding"])r(a).addEventListener("change",_);g.addEventListener("change",J);function N(a){try{return d=Q(L(),q().mode,a),p&&(p.textContent=`${L()} team saved.`),!0}catch(t){return p&&(p.textContent=t instanceof Error?t.message:"Could not save the team."),!1}}e.querySelector("#save-team")?.addEventListener("click",()=>N(d)),e.querySelector("#import-team")?.addEventListener("change",async a=>{const t=a.currentTarget,l=t.files?.[0];if(l)try{if(l.size>32e3)throw new Error("Team JSON must be smaller than 32 kB.");N(JSON.parse(await l.text()))&&R()}catch(i){p.textContent=i instanceof Error?i.message:"Could not import the team."}finally{t.value=""}}),e.querySelector("#export-team")?.addEventListener("click",()=>{if(!N(d))return;const a=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:"application/json"})),t=document.createElement("a");t.href=a,t.download=`cricket-${L().toLowerCase()}-${q().mode}.json`,t.click(),setTimeout(()=>URL.revokeObjectURL(a),1e3)});const S=e.querySelector("#toss");return n.addEventListener("submit",a=>{try{const t=q();Q(L(),t.mode,d),le(t,u),a.submitter?.getAttribute("name")==="match"&&S&&(a.preventDefault(),S.showModal())}catch(t){a.preventDefault(),U.textContent=t instanceof Error?t.message:"Could not save the match setup."}}),S?.querySelector("form")?.addEventListener("submit",a=>{if(a.submitter?.getAttribute("value")!=="toss")return;a.preventDefault();const t=S.querySelector('[name="call"]')?.value,l=S.querySelector('[name="decision"]')?.value,i=crypto.getRandomValues(new Uint8Array(1))[0]??0,h=re(q(),t,l,i%2?"heads":"tails",I[u].ruleSet);if(ce(h)){const s=new URL(n.action);s.searchParams.set("match","1"),u==="1997"&&s.searchParams.set("edition",u),location.assign(s)}else{const s=S.querySelector("#toss-status");s&&(s.textContent="Could not save the match. Check your browser storage.")}}),V}const ee=document.querySelector("#app");if(!ee)throw new Error("Missing #app element");const k="/cricket97-and-2027/pr/114/",te=new URLSearchParams(location.search).get("edition")==="1997"?"1997":"2027",ae=he(),$e=ae?.match.rules.id==="1997-odi"?"&edition=1997":"";ee.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${k}play/?quick=1">Quick Play</a>
        ${ae?`<a href="${k}play/?match=1${$e}">Resume match</a>`:""}
        <div class="menu-row"><a href="#edition">Set up match</a><a href="#settings">Settings</a></div>
        <a href="${k}play/">Practice batting or bowling</a>
        <a href="${k}play/?lesson=batting">Learn to play</a>
      </div>
    </section>
    <section class="menu-panel" id="edition" aria-labelledby="edition-title">
      <header><h1 id="edition-title" tabindex="-1">Choose an edition</h1></header>
      <div class="menu-actions">
        <label>Edition<select id="edition-choice">
          ${[...Z].reverse().map(({id:e,name:o})=>`<option value="${e}">${o}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="#match-setup">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    ${ke(k)}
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
          ${Object.entries(ve).map(([e,{label:o}])=>`<option value="${e}">${o}</option>`).join("")}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
  </main>`;const Y=document.querySelector("#match-setup"),Me=Y&&Ce(Y,te),M=document.querySelector("#edition-choice"),C=document.querySelector("#setting-assist"),D=document.querySelector("#setting-trail"),T=document.querySelector("#setting-quality"),P=document.querySelector("#setting-sound"),O=document.querySelector("#setting-palette"),$=document.querySelector("#setting-motion"),A=document.querySelector("#setting-casual-speed"),x=document.querySelector("#control-action"),Oe=document.querySelectorAll(".home > .menu-panel");if(!M||!C||!D||!T||!P||!O||!$||!A||!x)throw new Error("Missing menu controls");M.value=te;function oe(e){const o=["#edition","#match-setup","#settings","#controls"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=o==="#edition"||o==="#match-setup"?M?.value:"2027";for(const n of Oe)n.hidden=`#${n.id}`!==o,!n.hidden&&e&&n.querySelector("h1")?.focus()}M.addEventListener("change",()=>{const e=Z.find(({id:o})=>o===M.value);e&&(document.documentElement.dataset.edition=e.id,Me?.(e.id))});const f=be();C.value=f.assist;D.value=f.trail?"on":"off";T.value=f.quality;P.value=f.sound?"on":"off";O.value=f.highContrast?"contrast":"standard";$.value=f.motion;A.value=String(f.casualSpeed);document.documentElement.toggleAttribute("data-high-contrast",f.highContrast);O.addEventListener("change",()=>{document.documentElement.toggleAttribute("data-high-contrast",O.value==="contrast")});let b;function j(){if(P?.value!=="on"||document.hidden){b?.pause();return}b||(b=new Audio(`/cricket97-and-2027/pr/114/assets/${Le.menu}`),b.loop=!0,b.volume=.24),b.play().catch(()=>{})}document.addEventListener("pointerdown",j,{once:!0});document.addEventListener("keydown",j,{once:!0});document.addEventListener("visibilitychange",()=>{b&&j()});P.addEventListener("change",j);window.addEventListener("pagehide",()=>b?.pause());document.querySelector("#save-settings")?.addEventListener("click",()=>{fe({assist:C.value==="classic"||C.value==="pro"?C.value:"casual",trail:D.value==="on",sound:P.value==="on",quality:ge(T.value)?T.value:"auto",highContrast:O.value==="contrast",motion:$.value==="reduce"||$.value==="full"?$.value:"system",casualSpeed:A.value==="0.7"?.7:A.value==="0.85"?.85:1})});window.addEventListener("hashchange",()=>oe(!0));oe(!!location.hash);let E=ye(),y=!1;const W=document.querySelector("#assigned-key");function w(){const e=x?.value,o=E[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");W&&(W.textContent=y?"Press a key, or Escape to cancel.":`Current key: ${o}`)}x.addEventListener("change",()=>{y=!1,w()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(y=!1,w())});document.querySelector("#assign-key")?.addEventListener("click",()=>{y=!0,w()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{y=!1,E=Se(),X(E),w()});window.addEventListener("keydown",e=>{!y||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!Ee(e.code)||(e.preventDefault(),y=!1,e.code!=="Escape"&&(E=we(E,x.value,e.code),X(E)),w())});qe(e=>{const o=document.querySelector("dialog[open]");if(o){e==="back"?o.close():z(e,o);return}if(e==="back"){const n={"#controls":"settings","#match-setup":"edition"};location.hash=n[location.hash]??"home"}else{const n=document.querySelector(".home > .menu-panel:not([hidden])");n&&z(e,n)}});w();
