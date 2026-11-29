import"./modulepreload-polyfill-B5Qt9EMX.js";import{A as b,r as v,w as k,l as w,d as E,s as h,v as S,a as q,b as $,n as K}from"./theme-kjRf1Hcs.js";const p=[{id:"1997",year:1997,name:"1997 Edition",line:"Low-poly, quick, one more match before dinner.",legacyEra:"97"},{id:"2027",year:2027,name:"2027 Edition",line:"Floodlights, broadcast cameras, a bigger stage.",legacyEra:"2027"}],y=document.querySelector("#app");if(!y)throw new Error("Missing #app element");const o="/cricket97-and-2027/pr/103/";y.innerHTML=`
  <main class="home">
    <section class="menu-panel" id="home" aria-labelledby="home-title">
      <header><h1 id="home-title" tabindex="-1">Cricket</h1><p>Then. Now. Always.</p></header>
      <div class="menu-actions">
        <a class="primary quick-play" href="${o}play/?quick=1">Quick Play</a>
        <div class="menu-row"><a href="#edition">Set up match</a><a href="#settings">Settings</a></div>
        <a href="${o}play/">Practice batting or bowling</a>
      </div>
    </section>
    <section class="menu-panel" id="edition" aria-labelledby="edition-title">
      <header><h1 id="edition-title" tabindex="-1">Choose an edition</h1></header>
      <div class="menu-actions">
        <label>Edition<select id="edition-choice">
          ${[...p].reverse().map(({id:e,name:t})=>`<option value="${e}">${t}</option>`).join("")}
        </select></label>
        <a class="primary" id="continue-edition" href="${o}legacy/?era=2027">Continue</a>
        <a href="#home">Back</a>
      </div>
    </section>
    <section class="menu-panel" id="settings" aria-labelledby="settings-title">
      <header><h1 id="settings-title" tabindex="-1">Settings</h1></header>
      <div class="menu-actions">
        <label>Batting assist<select id="setting-assist">
          <option value="casual">Casual</option><option value="classic">Classic</option><option value="pro">Pro</option>
        </select></label>
        <label>Ball trail<select id="setting-trail"><option value="on">On</option><option value="off">Off</option></select></label>
        <a href="#controls">Keyboard controls</a>
        <a class="primary" href="#home" id="save-settings">Done</a>
      </div>
    </section>
    <section class="menu-panel" id="controls" aria-labelledby="controls-title">
      <header><h1 id="controls-title" tabindex="-1">Keyboard controls</h1></header>
      <div class="menu-actions">
        <label>Action<select id="control-action">
          ${Object.entries(b).map(([e,{label:t}])=>`<option value="${e}">${t}</option>`).join("")}
        </select></label>
        <button type="button" id="assign-key">Change key</button>
        <p id="assigned-key" aria-live="polite"></p>
        <button type="button" id="reset-keys">Restore defaults</button>
        <a class="primary" href="#settings">Done</a>
      </div>
    </section>
  </main>`;const c=document.querySelector("#edition-choice"),m=document.querySelector("#continue-edition"),s=document.querySelector("#setting-assist"),d=document.querySelector("#setting-trail"),r=document.querySelector("#control-action"),L=document.querySelectorAll(".menu-panel");if(!c||!m||!s||!d||!r)throw new Error("Missing menu controls");function f(e){const t=["#edition","#settings","#controls"].includes(location.hash)?location.hash:"#home";document.documentElement.dataset.edition=t==="#edition"?c?.value:"2027";for(const l of L)l.hidden=`#${l.id}`!==t,!l.hidden&&e&&l.querySelector("h1")?.focus()}c.addEventListener("change",()=>{const e=p.find(({id:t})=>t===c.value);e&&(document.documentElement.dataset.edition=e.id,m.href=e.id==="1997"?`${o}play/?edition=1997&quick=1`:`${o}legacy/?era=${e.legacyEra}`)});const g=v();s.value=g.assist;d.value=g.trail?"on":"off";document.querySelector("#save-settings")?.addEventListener("click",()=>{k({assist:s.value==="classic"||s.value==="pro"?s.value:"casual",trail:d.value==="on"})});window.addEventListener("hashchange",()=>f(!0));f(!!location.hash);let i=w(),a=!1;const u=document.querySelector("#assigned-key");function n(){const e=r?.value,t=i[e].replace(/^Key/,"").replace(/^Digit/,"").replace(/^Arrow/,"Arrow ");u&&(u.textContent=a?"Press a key, or Escape to cancel.":`Current key: ${t}`)}r.addEventListener("change",()=>{a=!1,n()});window.addEventListener("hashchange",()=>{location.hash!=="#controls"&&(a=!1,n())});document.querySelector("#assign-key")?.addEventListener("click",()=>{a=!0,n()});document.querySelector("#reset-keys")?.addEventListener("click",()=>{a=!1,i=E(),h(i),n()});window.addEventListener("keydown",e=>{!a||location.hash!=="#controls"||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.code!=="Escape"&&!S(e.code)||(e.preventDefault(),a=!1,e.code!=="Escape"&&(i=q(i,r.value,e.code),h(i)),n())});$(e=>{if(e==="back")location.hash=location.hash==="#controls"?"settings":"home";else{const t=document.querySelector(".menu-panel:not([hidden])");t&&K(e,t)}});n();
