(function(){
'use strict';

var sc   = document.currentScript;
var USER = sc && sc.dataset.user  || '';
var REPO = sc && sc.dataset.repo  || '';
var PAT  = sc && sc.dataset.token || '';
var BASE = 'https://' + USER + '.github.io/' + REPO + '/';
var API  = 'https://api.github.com/repos/' + USER + '/' + REPO + '/contents/qmep.html';
var STORE = 'qmep_v3';

var root = document.getElementById('qmep-root');
var isEditing = false, hasUnsaved = false;
var io = new IntersectionObserver(function(es){
  es.forEach(function(e){ if(e.isIntersecting) e.target.classList.add('in'); });
},{threshold:.08});

/* ── load content ── */
var cached = localStorage.getItem(STORE);
if(cached && cached[0]==='<') inject(cached);

fetch(BASE + 'qmep.html?v=' + Date.now())
  .then(function(r){ return r.text(); })
  .then(function(html){
    if(html && html.trim()[0]==='<'){
      inject(html);
      localStorage.setItem(STORE, html);
    }
  }).catch(function(){});

function inject(html){
  if(!root){ root = document.getElementById('qmep-root'); }
  if(!root) return;
  root.innerHTML = html;
  document.querySelectorAll('#qmep .rv').forEach(function(el){ io.observe(el); });
  if(isEditing) wireEditor();
}

function $id(id){ return document.getElementById(id); }

function toast(msg, type){
  var el = $id('qe-toast'); if(!el) return;
  el.textContent = msg;
  el.className = 'qe' + (type ? ' '+type : '');
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(function(){ el.classList.remove('show'); }, 2800);
}

function setStatus(t, l){
  var d = $id('qb-dot'), lb = $id('qb-status-lbl');
  if(d) d.className = 'qb-status-dot ' + t;
  if(lb) lb.textContent = l;
}

/* ── global onclick handlers — called directly by HTML buttons ── */
window._qmeToggle  = function(){ isEditing ? exitEditor() : enableEditor(); };
window._qmeSave    = function(){ publish(); };
window._qmeExit    = function(){ exitEditor(); };
window._qmeDiscard = function(){
  if(confirm('Discard all changes and reload?')){
    localStorage.removeItem(STORE); location.reload();
  }
};

/* ── editor ── */
function enableEditor(){
  isEditing = true;
  var bar = $id('qe-bar'); if(bar) bar.classList.add('show');
  document.body.classList.add('qe-open');
  var fab = $id('qe-fab');
  if(fab){
    fab.classList.add('on');
    fab.querySelector('svg').innerHTML = '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>';
  }
  var lbl = $id('qe-fab-lbl'); if(lbl) lbl.textContent = 'Exit editor';
  wireEditor();
  setStatus('draft', 'Unsaved changes');
}

function wireEditor(){
  var q = $id('qmep'); if(!q) return;
  q.classList.add('editing');
  q.querySelectorAll('[data-e]').forEach(function(el){
    el.contentEditable = 'true';
    el.oninput = onEdit;
  });
  q.querySelectorAll('[data-img]').forEach(wrapImg);
  document.querySelectorAll('#qmep .rv').forEach(function(el){ io.observe(el); });
}

function exitEditor(){
  if(hasUnsaved && !confirm('Exit without publishing?')) return;
  isEditing = false; hasUnsaved = false;
  var q = $id('qmep'); if(q) q.classList.remove('editing');
  document.body.classList.remove('qe-open');
  var bar = $id('qe-bar'); if(bar) bar.classList.remove('show');
  var fab = $id('qe-fab');
  if(fab){
    fab.classList.remove('on');
    fab.querySelector('svg').innerHTML = '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>';
  }
  var lbl = $id('qe-fab-lbl'); if(lbl) lbl.textContent = 'Edit page';
  document.querySelectorAll('#qmep [data-e]').forEach(function(el){
    el.removeAttribute('contenteditable');
  });
  hideFmt();
}

function onEdit(){ hasUnsaved = true; setStatus('draft', 'Unsaved'); }

function gatherHTML(){
  var q = $id('qmep'); if(!q) return '';
  var c = q.cloneNode(true);
  c.classList.remove('editing');
  c.querySelectorAll('[contenteditable]').forEach(function(el){ el.removeAttribute('contenteditable'); });
  c.querySelectorAll('.qe-img-wrap').forEach(function(w){
    var img = w.querySelector('img');
    if(img){ img.removeAttribute('style'); w.parentNode.insertBefore(img, w); }
    w.remove();
  });
  c.querySelectorAll('.qe-img-ov,.qe-pill,input[type=file]').forEach(function(el){ el.remove(); });
  return c.innerHTML;
}

/* ── publish ── */
async function publish(){
  var html = gatherHTML();
  localStorage.setItem(STORE, html);
  hasUnsaved = false;
  setStatus('saving', 'Publishing\u2026');
  var btn = $id('qb-publish');
  if(btn){ btn.disabled = true; btn.textContent = 'Publishing\u2026'; }
  try{
    var info = await fetch(API, {headers:{Authorization:'token '+PAT,'User-Agent':'QMEP'}});
    var sha  = info.ok ? (await info.json()).sha : null;
    var body = {message:'Content update', content:btoa(unescape(encodeURIComponent(html)))};
    if(sha) body.sha = sha;
    var res = await fetch(API, {
      method:'PUT',
      headers:{Authorization:'token '+PAT,'Content-Type':'application/json','User-Agent':'QMEP'},
      body:JSON.stringify(body)
    });
    if(res.ok){
      setStatus('live', 'Published');
      toast('Published \u2713  live in ~60s', 'success');
      inject(html);
    } else {
      var err = {}; try{ err = await res.json(); }catch(x){}
      setStatus('error', 'Failed');
      toast('Failed: ' + (err.message || res.status), 'error');
    }
  }catch(e){
    setStatus('error', 'Network error');
    toast('Network error \u2014 saved locally', 'warn');
  }
  if(btn){ btn.disabled = false; btn.textContent = 'Save & Publish'; }
}

/* ── image replace ── */
function wrapImg(img){
  if(img.parentElement.classList.contains('qe-img-wrap')) return;
  var w = document.createElement('div');
  w.className = 'qe-img-wrap';
  w.style.cssText = 'display:block;position:relative;width:100%;height:100%;overflow:hidden;';
  img.parentNode.insertBefore(w, img); w.appendChild(img);
  img.style.cssText += 'width:100%;height:100%;object-fit:cover;display:block;';
  var ov = document.createElement('div'); ov.className = 'qe-img-ov';
  ov.innerHTML = '<div class="qe-pill"><svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>Replace image</div>';
  w.appendChild(ov);
  var inp = document.createElement('input'); inp.type='file'; inp.accept='image/*'; inp.style.display='none';
  w.appendChild(inp);
  ov.addEventListener('click', function(){ inp.click(); });
  inp.addEventListener('change', function(e){
    var f = e.target.files[0]; if(!f) return;
    var rd = new FileReader();
    rd.onload = function(ev){ img.src = ev.target.result; onEdit(); toast('Image updated','success'); };
    rd.readAsDataURL(f);
  });
}

/* ── format toolbar ── */
var fmtT, savedRange=null, linkNewTab=false, curTab='pages', selUrl='';

document.addEventListener('selectionchange', function(){
  clearTimeout(fmtT);
  var sel = window.getSelection();
  if(!sel || sel.isCollapsed || !sel.toString().trim()){ fmtT = setTimeout(hideFmt,180); return; }
  var node = sel.anchorNode, q = $id('qmep');
  if(!node||!q||!q.contains(node)||!(node.parentElement&&node.parentElement.closest('[data-e]'))){
    fmtT = setTimeout(hideFmt,180); return;
  }
  posFmt(sel); syncFmt();
});

function posFmt(sel){
  var fmt = $id('qe-fmt'); if(!fmt) return;
  var r = sel.getRangeAt(0).getBoundingClientRect(); if(!r.width) return;
  var w = fmt.offsetWidth||260, l = r.left+r.width/2-w/2, t = r.top-46+scrollY;
  if(t<58) t = r.bottom+8+scrollY;
  fmt.style.left = Math.max(8, Math.min(l, innerWidth-w-8))+'px';
  fmt.style.top  = t+'px';
  fmt.classList.add('show');
}
function hideFmt(){ var fmt=$id('qe-fmt'); if(fmt) fmt.classList.remove('show'); }
function syncFmt(){
  var fmt = $id('qe-fmt'); if(!fmt) return;
  ['bold','italic','underline','strikeThrough'].forEach(function(cmd){
    var b = fmt.querySelector('[data-cmd="'+cmd+'"]');
    if(b) b.classList.toggle('on', document.queryCommandState(cmd));
  });
  var sw=$id('ff-swatch'), col=document.queryCommandValue('foreColor');
  if(sw&&col) sw.style.background=col;
}
document.addEventListener('mousedown', function(e){
  var fmt=$id('qe-fmt');
  var b = e.target.closest&&e.target.closest('[data-cmd]');
  if(b&&fmt&&fmt.contains(b)){ e.preventDefault(); document.execCommand(b.dataset.cmd,false,null); syncFmt(); onEdit(); return; }
  var fl=$id('ff-link');
  if(fl&&fl.contains(e.target)){ e.preventDefault(); var s=window.getSelection(); if(s&&!s.isCollapsed) savedRange=s.getRangeAt(0).cloneRange(); openLinkModal(); return; }
  var fu=$id('ff-unlink');
  if(fu&&fu.contains(e.target)){ e.preventDefault(); document.execCommand('unlink',false,null); onEdit(); return; }
});
document.addEventListener('input', function(e){
  if(e.target&&e.target.id==='ff-col'){
    var sw=$id('ff-swatch'); if(sw) sw.style.background=e.target.value;
    document.execCommand('foreColor',false,e.target.value); onEdit();
  }
});

/* ── link modal ── */
document.addEventListener('click', function(e){
  var lm=$id('qe-link'); if(!lm) return;
  if(e.target.closest('#qe-lclose')||e.target.closest('#qe-lcancel')||e.target===lm){ closeLinkModal(); return; }
  if(e.target.closest('#qe-lapply')){ applyLink(); return; }
  if(e.target.closest('#qe-unlink-btn')){ unlinkSel(); return; }
  var tab=e.target.closest('.qe-tab'); if(tab){ switchTab(tab.dataset.tab); return; }
  var ntog=e.target.closest('#qe-newtab'); if(ntog){ linkNewTab=!linkNewTab; var tg=$id('qe-newtab'); if(tg)tg.classList.toggle('on',linkNewTab); return; }
  var dl=e.target.closest&&e.target.closest('[data-link]');
  if(dl&&isEditing){ openLinkForEl(dl); e.preventDefault(); }
});

function openLinkModal(){
  buildPages();
  var anc=window.getSelection()?.anchorNode?.parentElement?.closest('a');
  if(anc){var u=$id('qe-url');if(u)u.value=anc.href||'';linkNewTab=anc.target==='_blank';}
  var tg=$id('qe-newtab'); if(tg) tg.classList.toggle('on',linkNewTab);
  switchTab('pages');
  var lm=$id('qe-link'); if(lm) lm.classList.add('open');
}
function openLinkForEl(el){
  var a=el.tagName==='A'?el:(el.querySelector('a')||el);
  var u=$id('qe-url'); if(u) u.value=a.href||'';
  linkNewTab=a.target==='_blank';
  var tg=$id('qe-newtab'); if(tg) tg.classList.toggle('on',linkNewTab);
  var rng=document.createRange(); rng.selectNodeContents(el);
  var s=window.getSelection(); s.removeAllRanges(); s.addRange(rng);
  savedRange=rng.cloneRange(); openLinkModal();
}
function closeLinkModal(){ var lm=$id('qe-link'); if(lm) lm.classList.remove('open'); selUrl=''; }
function switchTab(t){
  curTab=t;
  document.querySelectorAll('.qe-tab').forEach(function(tb){ tb.classList.toggle('on',tb.dataset.tab===t); });
  var tp=$id('qe-tab-pages'),tu=$id('qe-tab-url');
  if(tp) tp.style.display=t==='pages'?'block':'none';
  if(tu) tu.style.display=t==='url'?'block':'none';
  if(t==='url') setTimeout(function(){var u=$id('qe-url');if(u)u.focus();},40);
}
function applyLink(){
  var url=curTab==='pages'&&selUrl?selUrl:($id('qe-url')||{value:''}).value.trim();
  if(!url){toast('Enter a URL','warn');return;}
  if(savedRange){var s=window.getSelection();s.removeAllRanges();s.addRange(savedRange);}
  document.execCommand('createLink',false,url);
  var a=window.getSelection()?.anchorNode?.parentElement?.closest('a');
  if(a){a.target=linkNewTab?'_blank':'';if(linkNewTab)a.rel='noopener noreferrer';else a.removeAttribute('rel');}
  onEdit(); closeLinkModal(); toast('Link applied','success');
}
function unlinkSel(){
  if(savedRange){var s=window.getSelection();s.removeAllRanges();s.addRange(savedRange);}
  document.execCommand('unlink',false,null); onEdit(); closeLinkModal(); toast('Link removed');
}
function buildPages(){
  var list=$id('qe-pagelist'); if(!list) return; list.innerHTML='';
  var seen=new Set(),pages=[];
  ['header nav a[href]','nav[role="navigation"] a[href]'].forEach(function(sel){
    try{document.querySelectorAll(sel).forEach(function(a){
      var h=a.href,t=(a.textContent||'').trim();
      if(h&&t&&!h.startsWith('javascript')&&!seen.has(h)){seen.add(h);pages.push({text:t,href:h});}
    });}catch(x){}
  });
  if(!pages.length){list.innerHTML='<p class="qe-nopages">No pages found.</p>';return;}
  pages.forEach(function(p){
    var item=document.createElement('div'); item.className='qe-pi';
    item.innerHTML='<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg><div style="flex:1;min-width:0"><div class="qe-pi-name">'+esc(p.text)+'</div><div class="qe-pi-url">'+esc(p.href)+'</div></div>';
    item.addEventListener('click',function(){
      document.querySelectorAll('.qe-pi').forEach(function(i){i.classList.remove('sel');});
      item.classList.add('sel'); selUrl=p.href;
    });
    list.appendChild(item);
  });
}
function esc(s){return(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'){var lm=$id('qe-link');if(lm&&lm.classList.contains('open'))closeLinkModal();}
});

})();
