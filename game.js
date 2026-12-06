/* POP CAT · 打地鼠（无尽模式）
   独立重写：玩法借鉴 GBRJo/popcat-game 的打地鼠变体，代码为本站自有实现。
   猫图为原项目素材（来源与授权状态见 SOURCE.md）；全部音效为 Web Audio 实时合成的原创声音，不使用任何音频素材。 */
(function(){
"use strict";

/* ---------------- settings & records ---------------- */
var SET_KEY = "popcat.settings.v1";
var BEST_KEY = "popcat.best.v1";
var settings = { bgmOn:true, bgmVol:0.6, sfxOn:true, sfxVol:0.9 };
try{
  var saved = JSON.parse(localStorage.getItem(SET_KEY) || "null");
  if(saved && typeof saved === "object"){
    if(typeof saved.bgmOn === "boolean") settings.bgmOn = saved.bgmOn;
    if(typeof saved.bgmVol === "number") settings.bgmVol = Math.min(1, Math.max(0, saved.bgmVol));
    if(typeof saved.sfxOn === "boolean") settings.sfxOn = saved.sfxOn;
    if(typeof saved.sfxVol === "number") settings.sfxVol = Math.min(1, Math.max(0, saved.sfxVol));
  }
}catch(e){}
function saveSettings(){ try{ localStorage.setItem(SET_KEY, JSON.stringify(settings)); }catch(e){} }
/* one-time: saves written before built-in music existed may carry bgmOn:false
   that only meant "no music yet" -> default it on once, then respect the toggle */
try{
  if(!localStorage.getItem("popcat.bgm.intro.v1")){
    settings.bgmOn = true;
    localStorage.setItem("popcat.bgm.intro.v1", "1");
    saveSettings();
  }
}catch(e){}
var best = 0;
try{ best = parseInt(localStorage.getItem(BEST_KEY) || "0", 10) || 0; }catch(e){}
function saveBest(){ try{ localStorage.setItem(BEST_KEY, String(best)); }catch(e){} }

var parentMuted = false;   // 主站全局静音（kairos: 协议）

/* ---------------- dom ---------------- */
function $(s){ return document.querySelector(s); }
var views = { home: $("#view-home"), game: $("#view-game"), settings: $("#view-settings") };
function showView(name){
  Object.keys(views).forEach(function(k){ views[k].classList.toggle("active", k === name); });
}
var hudCount = $("#hudCount"), hudBest = $("#hudBest"), hudTime = $("#hudTime");
var stage = $("#stage");

/* build 9 holes in a 3x3 grid. Each hole owns its cat and a display state:
   empty -> appearing -> visible -> disappearing -> empty.
   Layers per hole: hole-back.png (shadow/base/back ring/wall/depth),
   the cat inside .cat-wrap, then hole-front.png (front ring strip). */
var holes = [];
(function buildStage(){
  for(var i=0;i<9;i++){
    var cell = document.createElement("div");
    cell.className = "hole st-empty";
    cell.innerHTML = '<img class="h-back" src="assets/hole-back.png" alt="">' +
                     '<div class="cat-wrap"><div class="cat"><img class="cat-p" src="assets/p_cat.png" alt="">' +
                     '<img class="cat-op" src="assets/op_cat.png" alt=""></div></div>' +
                     '<img class="h-front" src="assets/hole-front.png" alt="">';
    holes.push({ el: cell, cat: cell.querySelector(".cat"), state:"empty", up:false, hit:false,
                 hideTimer:null, popTimer:null, appearTimer:null, goneTimer:null });
    stage.appendChild(cell);
  }
})();

/* ---------------- audio: sfx via WebAudio (all synthesized, no samples) ---------------- */
var actx = null, sfxGain = null;
function ensureAudio(){
  if(actx) { if(actx.state === "suspended") actx.resume(); return; }
  var AC = window.AudioContext || window.webkitAudioContext;
  if(!AC) return;
  actx = new AC();
  sfxGain = actx.createGain();
  sfxGain.gain.value = settings.sfxVol;
  sfxGain.connect(actx.destination);
}
function sfxReady(){
  if(!settings.sfxOn || parentMuted) return false;
  ensureAudio();
  return !!actx;
}
/* one enveloped oscillator voice through the sfx bus */
function tone(o){
  var t0 = actx.currentTime + (o.when || 0);
  var osc = actx.createOscillator(), g = actx.createGain();
  osc.type = o.type || "sine";
  osc.frequency.setValueAtTime(o.f0, t0);
  if(o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t0 + o.dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(o.vol || 0.5, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  osc.connect(g); g.connect(sfxGain);
  osc.start(t0); osc.stop(t0 + o.dur + 0.05);
  return osc;
}
/* --- click POP: 4 soft variants, random detune, throttled + voice-capped --- */
var popRecipes = [
  { f0:640, f1:170, dur:0.075, type:"sine",     vol:0.85 },
  { f0:520, f1:140, dur:0.065, type:"triangle", vol:0.80 },
  { f0:760, f1:220, dur:0.060, type:"sine",     vol:0.75 },
  { f0:580, f1:150, dur:0.090, type:"sine",     vol:0.80 }
];
var lastPopAt = 0, popVoices = 0;
function playPop(){
  if(!sfxReady()) return;
  var now = performance.now();
  if(now - lastPopAt < 28 || popVoices > 4) return;   /* rapid-click guard: cap is 6 incl. sheen */
  lastPopAt = now;
  var r = popRecipes[Math.floor(Math.random()*popRecipes.length)];
  var det = 0.94 + Math.random()*0.13;                  /* never the same pitch twice */
  popVoices += 2;                                       /* main + sheen: BOTH count toward the cap */
  var osc = tone({ f0:r.f0*det, f1:r.f1*det, dur:r.dur, type:r.type, vol:r.vol });
  var sheen = tone({ f0:r.f0*2*det, f1:r.f1*2*det, dur:r.dur*0.6, type:"sine", vol:r.vol*0.22 });
  osc.onended = function(){ popVoices = Math.max(0, popVoices-1); };
  sheen.onended = function(){ popVoices = Math.max(0, popVoices-1); };
}
/* --- UI sounds, same design language --- */
function arp(notes, step, dur, type, vol){
  notes.forEach(function(f, i){ tone({ f0:f, dur:dur, type:type, vol:vol, when:i*step }); });
}
function sfxStart(){ if(sfxReady()) arp([523.25, 659.25, 783.99], 0.055, 0.12, "triangle", 0.42); }
function sfxPause(){ if(!sfxReady()) return; tone({ f0:587.33, dur:0.09, vol:0.32 }); tone({ f0:440, dur:0.11, vol:0.28, when:0.07 }); }
function sfxResume(){ if(!sfxReady()) return; tone({ f0:523.25, f1:783.99, dur:0.12, type:"triangle", vol:0.38 }); tone({ f0:1046.5, dur:0.08, vol:0.22, when:0.06 }); }
function sfxOpen(){ if(!sfxReady()) return; tone({ f0:880, dur:0.05, vol:0.28 }); tone({ f0:1318.5, dur:0.05, vol:0.16, when:0.03 }); }
function sfxClose(){ if(sfxReady()) tone({ f0:720, f1:540, dur:0.08, vol:0.26 }); }
function sfxEnd(){ if(sfxReady()) arp([783.99, 659.25, 523.25, 392.0], 0.07, 0.13, "triangle", 0.38); }
function sfxRecord(){
  if(!sfxReady()) return;
  tone({ f0:1318.5, dur:0.5, vol:0.38 }); tone({ f0:1975.5, dur:0.35, vol:0.14 });
  tone({ f0:2637.0, dur:0.25, vol:0.07 });
  arp([1567.98, 2093.0, 2637.02], 0.06, 0.18, "triangle", 0.20);
}

/* ---------------- audio: bgm engine ----------------
   Tracks: built-in home / game music (the user's own files) plus an optional
   custom upload that overrides both. One shared fade engine drives volume:
   el.volume = bgmVol x fade x duck (x 0 when parent-muted or bgm off), so
   the settings slider, scene crossfades and pause-ducking all compose.
   Built-in tracks loop with a 1s silent gap; the custom file loops directly. */
var BGM_FADE_MS = 40, BGM_GAP_MS = 1000;
function mkTrack(src, gapLoop){
  var el = new Audio();
  el.preload = "auto"; el.loop = false; el.volume = 0;
  if(src) el.src = src;
  var tr = { el: el, fade: 0, ok: !!src, gapLoop: gapLoop, gapTimer: null };
  el.addEventListener("error", function(){ tr.ok = false; });
  el.addEventListener("ended", function(){
    if(!tr.gapLoop || bgmActive !== tr) return;
    tr.gapTimer = setTimeout(function(){
      if(bgmActive !== tr || !settings.bgmOn) return;
      try{ tr.el.currentTime = 0; }catch(e){}
      var pr = tr.el.play(); if(pr && pr.catch) pr.catch(function(){});
    }, BGM_GAP_MS);
  });
  return tr;
}
var bgmHome = mkTrack("assets/bgm-home.mp3", true);
var bgmGame = mkTrack("assets/bgm-home.mp3", true); /* 与 home 同一首歌，共用一份文件；日后有第二首时再换回独立文件 */
var bgmCustomEl = new Audio();
bgmCustomEl.loop = true; bgmCustomEl.preload = "auto"; bgmCustomEl.volume = 0;
var bgmCustom = { el: bgmCustomEl, fade: 0, ok: false, gapLoop: false, gapTimer: null };
var bgmTracks = [bgmHome, bgmGame, bgmCustom];
var bgmActive = null;        /* track object that should be audible */
var bgmSceneWanted = "home"; /* "home" | "game" */
var bgmDuck = 1, bgmHidden = false, bgmTimer = null;
var bgmUrl = null, bgmName = "";
function bgmDesired(){
  if(bgmCustom.ok) return bgmCustom;
  return bgmSceneWanted === "game" ? bgmGame : bgmHome;
}
function bgmApplyOne(tr){
  var target = (tr === bgmActive && settings.bgmOn && !bgmHidden) ? 1 : 0;
  var diff = target - tr.fade;
  if(Math.abs(diff) < 0.001){ tr.fade = target; }
  else { tr.fade += Math.sign(diff) * Math.min(Math.abs(diff), 0.09); }
  var v = parentMuted ? 0 : settings.bgmVol * tr.fade * bgmDuck;
  tr.el.volume = Math.min(1, Math.max(0, v));
  if(tr.fade > 0 && tr.el.paused && tr.ok){
    var pr = tr.el.play(); if(pr && pr.catch) pr.catch(function(){});
  }
  if(tr.fade === 0 && !tr.el.paused) tr.el.pause();
  return tr.fade === target;
}
function bgmPulse(){
  if(bgmTimer) return;
  bgmTimer = setInterval(function(){
    var settled = true;
    bgmTracks.forEach(function(tr){ if(!bgmApplyOne(tr)) settled = false; });
    if(settled){ clearInterval(bgmTimer); bgmTimer = null; }
  }, BGM_FADE_MS);
  bgmTracks.forEach(bgmApplyOne);
}
function bgmScene(scene){
  var prev = bgmActive;
  bgmSceneWanted = scene;
  bgmActive = bgmDesired();
  /* home and game currently hold the SAME song (one file from the user):
     hand the playback position over so the crossfade is not the same song
     echoing against itself at two different offsets */
  if(prev && bgmActive && prev !== bgmActive && !bgmCustom.ok
     && (prev === bgmHome || prev === bgmGame) && (bgmActive === bgmHome || bgmActive === bgmGame)){
    try{
      var pt = prev.el.currentTime || 0;
      if(pt > 1 && pt < (bgmActive.el.duration || 1e9) - 1) bgmActive.el.currentTime = pt;
    }catch(e){}
  }
  bgmPulse();
}
function bgmSetDuck(f){ bgmDuck = f; bgmPulse(); }
function applyBgmVolume(){ bgmPulse(); }
function maybePlayBgm(){ bgmActive = bgmDesired(); bgmPulse(); }
function bgmPauseAll(){
  bgmTracks.forEach(function(tr){
    if(tr.gapTimer){ clearTimeout(tr.gapTimer); tr.gapTimer = null; }
    tr.el.pause();
  });
}
function idbOpen(){
  return new Promise(function(res, rej){
    var req = indexedDB.open("popcat-bgm", 1);
    req.onupgradeneeded = function(){ req.result.createObjectStore("files"); };
    req.onsuccess = function(){ res(req.result); };
    req.onerror = function(){ rej(req.error); };
  });
}
function idbSet(key, val){
  return idbOpen().then(function(db){
    return new Promise(function(res, rej){
      var tx = db.transaction("files", "readwrite");
      tx.objectStore("files").put(val, key);
      tx.oncomplete = res; tx.onerror = function(){ rej(tx.error); };
    });
  });
}
function idbGet(key){
  return idbOpen().then(function(db){
    return new Promise(function(res, rej){
      var rq = db.transaction("files", "readonly").objectStore("files").get(key);
      rq.onsuccess = function(){ res(rq.result || null); };
      rq.onerror = function(){ rej(rq.error); };
    });
  });
}
function idbDel(key){
  return idbOpen().then(function(db){
    return new Promise(function(res, rej){
      var tx = db.transaction("files", "readwrite");
      tx.objectStore("files").delete(key);
      tx.oncomplete = res; tx.onerror = function(){ rej(tx.error); };
    });
  });
}
function setBgmSource(blob, name){
  if(bgmUrl){ URL.revokeObjectURL(bgmUrl); bgmUrl = null; }
  bgmName = name || "";
  if(blob){
    bgmUrl = URL.createObjectURL(blob);
    bgmCustomEl.src = bgmUrl;
    bgmCustom.ok = true;
  } else {
    bgmCustomEl.removeAttribute("src");
    bgmCustomEl.load();
    bgmCustom.ok = false;
  }
  $("#bgmName").textContent = bgmCustom.ok ? bgmName : "内置音乐（首页 / 游戏）";
  maybePlayBgm();
}
if(window.indexedDB){
  idbGet("bgm").then(function(rec){
    if(rec && rec.blob) setBgmSource(rec.blob, rec.name || "自定义音乐");
  }).catch(function(){});
}

/* ---------------- game state ---------------- */
var playing = false, paused = false;
var score = 0;
var elapsedBase = 0, startStamp = 0, clockInt = null;
var spawnTimer = null;

function fmtTime(ms){
  var s = Math.floor(ms/1000);
  var m = Math.floor(s/60); s = s % 60;
  return String(m).padStart(2,"0") + ":" + String(s).padStart(2,"0");
}
function elapsedMs(){ return elapsedBase + (playing && !paused ? (Date.now() - startStamp) : 0); }
function tickClock(){ hudTime.textContent = fmtTime(elapsedMs()); }

/* ---------------- difficulty (all tuning lives here) ----------------
   Curve: easy start, gentle mid-game ramp, challenging but fair late game.
   - "stay" is the FULLY-VISIBLE time only; the rise (210ms) and fall (170ms)
     animations run outside it, so a cat is always hittable for >= stayMin.
   - Stay shrinks 35ms per 10 points from 630ms, reaching the 300ms floor
     around 100 points and holding there (the 200-point freeze also applies);
     the 300ms floor is a hard clamp that the freeze makes mostly symbolic.
   - Spawn gap tightens only mildly and also freezes at 200 points, so the
     two difficulty levers never spike together.
   - A second simultaneous cat is probabilistic, in two segments:
     0% before 15 points, 0->50% across 15-40, 50->75% across 40-80,
     then capped at 75%. Hard cap is always 2. */
var DIFF = {
  stayStart: 630, stayStepMs: 35, stayStepScore: 10,
  stayFreezeScore: 200, stayMin: 300, staySpread: 0.18,
  gapStartMin: 340, gapStartMax: 560, gapEndMin: 240, gapEndMax: 420,
  gapFreezeScore: 200,
  doubleFrom: 15, doubleMidScore: 40, doubleMid: 0.50, doubleFull: 80, doubleMax: 0.75, hardCap: 2
};
function difficulty(){
  var lv = Math.floor(Math.min(score, DIFF.stayFreezeScore) / DIFF.stayStepScore);
  var stayMean = Math.max(DIFF.stayMin, DIFF.stayStart - lv * DIFF.stayStepMs);
  var g = Math.min(score, DIFF.gapFreezeScore) / DIFF.gapFreezeScore;
  var pDouble = score < DIFF.doubleFrom ? 0
    : score >= DIFF.doubleFull ? DIFF.doubleMax
    : score < DIFF.doubleMidScore
      ? DIFF.doubleMid * (score - DIFF.doubleFrom) / (DIFF.doubleMidScore - DIFF.doubleFrom)
      : DIFF.doubleMid + (DIFF.doubleMax - DIFF.doubleMid) * (score - DIFF.doubleMidScore) / (DIFF.doubleFull - DIFF.doubleMidScore);
  return {
    stayMean: stayMean,
    rollStay: function(){
      var s = stayMean * (1 + (Math.random()*2 - 1) * DIFF.staySpread);
      return Math.max(DIFF.stayMin, Math.round(s));
    },
    gapMin: Math.round(DIFF.gapStartMin + (DIFF.gapEndMin - DIFF.gapStartMin) * g),
    gapMax: Math.round(DIFF.gapStartMax + (DIFF.gapEndMax - DIFF.gapStartMax) * g),
    pDouble: pDouble,
    cap: function(){ return 1 + (Math.random() < pDouble ? 1 : 0); }
  };
}
function rand(a,b){ return a + Math.random()*(b-a); }

function upCount(){ return holes.filter(function(h){ return h.up; }).length; }

function setHoleState(h, st){
  h.state = st;
  h.el.classList.remove("st-empty", "st-appearing", "st-visible", "st-disappearing");
  h.el.classList.add("st-" + st);
}
function clearHoleTimers(h){
  ["hideTimer","popTimer","appearTimer","goneTimer"].forEach(function(k){
    if(h[k]){ clearTimeout(h[k]); h[k] = null; }
  });
}
function raiseCat(h){
  if(h.state !== "empty") return;
  h.hit = false; h.up = true; h.stayMs = 0;
  setHoleState(h, "appearing");
  h.appearTimer = setTimeout(function(){
    h.appearTimer = null;
    if(h.state !== "appearing" || h.hit) return;
    setHoleState(h, "visible");
    /* the stay clock starts only once the cat is fully visible;
       rise/fall animation time never eats into it */
    h.stayMs = difficulty().rollStay();
    h.hideTimer = setTimeout(function(){ lowerCat(h); scheduleSpawn(); }, h.stayMs);
  }, 210);
}
function lowerCat(h){
  if(h.state === "empty" || h.state === "disappearing") return;
  clearHoleTimers(h);
  h.up = false; h.hit = false;
  h.cat.classList.remove("popping");
  setHoleState(h, "disappearing");
  h.goneTimer = setTimeout(function(){
    h.goneTimer = null;
    setHoleState(h, "empty");
  }, 170);
}
function resetHole(h){
  clearHoleTimers(h);
  h.up = false; h.hit = false;
  h.cat.classList.remove("popping");
  setHoleState(h, "empty");
}
function scheduleSpawn(){
  if(!playing || paused) return;
  if(spawnTimer) return;
  var d = difficulty();
  spawnTimer = setTimeout(function(){
    spawnTimer = null;
    if(!playing || paused) return;
    if(upCount() < Math.min(DIFF.hardCap, d.cap())){
      var down = holes.filter(function(h){ return h.state === "empty"; });
      if(down.length) raiseCat(down[Math.floor(Math.random()*down.length)]);
    }
    scheduleSpawn();
  }, rand(d.gapMin, d.gapMax));
}
function clearAllTimers(){
  if(spawnTimer){ clearTimeout(spawnTimer); spawnTimer = null; }
  holes.forEach(resetHole);
}

/* hit handling: pointerdown on the stage, delegated */
stage.addEventListener("pointerdown", function(e){
  if(!playing || paused) return;
  /* the whole hole cell is the hit area (>= the visual rim, cells never overlap) */
  var holeEl = e.target && e.target.closest ? e.target.closest(".hole") : null;
  if(!holeEl) return;
  var h = null;
  holes.forEach(function(x){ if(x.el === holeEl) h = x; });
  if(!h || !h.up || h.hit) return;
  e.preventDefault();
  h.hit = true;
  score++;
  hudCount.textContent = score;
  hudCount.classList.remove("bump"); void hudCount.offsetWidth; hudCount.classList.add("bump");
  playPop();
  h.cat.classList.add("popping");
  if(h.hideTimer){ clearTimeout(h.hideTimer); h.hideTimer = null; }
  h.popTimer = setTimeout(function(){ lowerCat(h); scheduleSpawn(); }, 120);
});

function startGame(){
  ensureAudio();
  clearAllTimers();
  score = 0; elapsedBase = 0; startStamp = Date.now();
  playing = true; paused = false;
  hudCount.textContent = "0";
  hudBest.textContent = best;
  tickClock();
  if(clockInt) clearInterval(clockInt);
  clockInt = setInterval(tickClock, 250);
  $("#pauseOverlay").hidden = true;
  $("#resultOverlay").hidden = true;
  showView("game");
  sfxStart();
  bgmSetDuck(1);
  bgmScene("game");
  scheduleSpawn();
}
function pauseGame(){
  if(!playing || paused) return;
  elapsedBase = elapsedMs();   /* settle BEFORE flagging paused, or elapsedMs() drops the live segment */
  paused = true;
  startStamp = Date.now();
  if(spawnTimer){ clearTimeout(spawnTimer); spawnTimer = null; }
  holes.forEach(function(h){
    if(h.hideTimer){ clearTimeout(h.hideTimer); h.hideTimer = null; }
    if(h.popTimer){ clearTimeout(h.popTimer); h.popTimer = null; }
    if(h.appearTimer){ clearTimeout(h.appearTimer); h.appearTimer = null; }
  });
  $("#pauseCount").textContent = score;
  $("#pauseOverlay").hidden = false;
  sfxPause();
  bgmSetDuck(0.22);
}
function resumeGame(){
  if(!playing || !paused) return;
  paused = false;
  startStamp = Date.now();
  $("#pauseOverlay").hidden = true;
  sfxResume();
  bgmSetDuck(1);
  /* cats that were up get a fresh stay window */
  holes.forEach(function(h){
    if(h.up && !h.hit){
      setHoleState(h, "visible");
      h.stayMs = difficulty().rollStay();
      h.hideTimer = setTimeout(function(){ lowerCat(h); scheduleSpawn(); }, h.stayMs);
    } else if(h.up && h.hit){
      /* pause cleared this cat's pop timer; re-arm it or the cat sticks forever */
      h.popTimer = setTimeout(function(){ lowerCat(h); scheduleSpawn(); }, 120);
    }
  });
  scheduleSpawn();
}
function endGame(){
  if(!playing) return;
  playing = false; paused = false;
  if(clockInt){ clearInterval(clockInt); clockInt = null; }
  clearAllTimers();
  var isNew = score > best;
  if(isNew){ best = score; saveBest(); }
  hudBest.textContent = best;
  $("#resScore").textContent = score;
  $("#resBest").textContent = best;
  $("#resNew").hidden = !isNew;
  $("#pauseOverlay").hidden = true;
  $("#resultOverlay").hidden = false;
  sfxEnd();
  if(isNew) setTimeout(sfxRecord, 260);
  bgmSetDuck(1);
  bgmScene("home");
}
function goHome(){
  /* leaving mid-game still counts: keep a record score earned so far */
  if(playing && score > best){ best = score; saveBest(); hudBest.textContent = best; }
  playing = false; paused = false;
  if(clockInt){ clearInterval(clockInt); clockInt = null; }
  clearAllTimers();
  $("#pauseOverlay").hidden = true;
  $("#resultOverlay").hidden = true;
  showView("home");
  bgmSetDuck(1);
  bgmScene("home");
}

/* ---------------- home cat teaser ---------------- */
var homeCat = $("#homeCat"), homePopTimer = null;
homeCat.addEventListener("pointerdown", function(){
  ensureAudio(); playPop();
  homeCat.classList.add("pop");
  if(homePopTimer) clearTimeout(homePopTimer);
  homePopTimer = setTimeout(function(){ homeCat.classList.remove("pop"); }, 130);
});

/* ---------------- buttons ---------------- */
$("#btnStart").addEventListener("click", startGame);
$("#btnSettings").addEventListener("click", function(){ ensureAudio(); sfxOpen(); showView("settings"); });
$("#btnSettingsBack").addEventListener("click", function(){ sfxClose(); showView(playing ? "game" : "home"); });
$("#btnPause").addEventListener("click", pauseGame);
$("#btnEnd").addEventListener("click", endGame);
$("#btnResume").addEventListener("click", resumeGame);
$("#btnRestart").addEventListener("click", startGame);
$("#btnPauseEnd").addEventListener("click", endGame);
$("#btnPauseHome").addEventListener("click", goHome);
$("#btnAgain").addEventListener("click", startGame);
$("#btnResultHome").addEventListener("click", goHome);
document.addEventListener("visibilitychange", function(){
  if(document.hidden){ pauseGame(); bgmHidden = true; bgmPauseAll(); }
  else { bgmHidden = false; bgmPulse(); }
});

/* ---------------- settings ui ---------------- */
var setBgmOn = $("#setBgmOn"), setBgmVol = $("#setBgmVol"),
    setSfxOn = $("#setSfxOn"), setSfxVol = $("#setSfxVol");
function syncSettingsUi(){
  setBgmOn.checked = settings.bgmOn;
  setBgmVol.value = Math.round(settings.bgmVol*100);
  setSfxOn.checked = settings.sfxOn;
  setSfxVol.value = Math.round(settings.sfxVol*100);
}
setBgmOn.addEventListener("change", function(){
  settings.bgmOn = setBgmOn.checked; saveSettings(); ensureAudio(); maybePlayBgm();
});
setBgmVol.addEventListener("input", function(){
  settings.bgmVol = setBgmVol.value/100; saveSettings(); applyBgmVolume();
});
setSfxOn.addEventListener("change", function(){
  settings.sfxOn = setSfxOn.checked; saveSettings();
});
setSfxVol.addEventListener("input", function(){
  settings.sfxVol = setSfxVol.value/100; saveSettings();
  if(sfxGain) sfxGain.gain.value = settings.sfxVol;
});
$("#btnSfxTest").addEventListener("click", function(){ ensureAudio(); playPop(); setTimeout(sfxOpen, 120); });

var bgmFile = $("#bgmFile");
$("#btnBgmFile").addEventListener("click", function(){ bgmFile.click(); });
bgmFile.addEventListener("change", function(){
  var f = bgmFile.files && bgmFile.files[0];
  if(!f) return;
  setBgmSource(f, f.name);
  if(window.indexedDB){
    idbSet("bgm", { blob: f, name: f.name }).catch(function(){});
  }
  bgmFile.value = "";
});
$("#btnBgmClear").addEventListener("click", function(){
  setBgmSource(null, "");
  if(window.indexedDB) idbDel("bgm").catch(function(){});
});

/* ---------------- parent protocol (owned game, kairos:) ---------------- */
function stopAll(){
  if(playing) pauseGame();
  bgmPauseAll();
}
function setParentMuted(m){
  parentMuted = !!m;
  bgmPulse();
}
window.addEventListener("message", function(e){
  var d = e.data;
  if(!d || typeof d !== "object" || typeof d.type !== "string") return;
  if(d.type === "kairos:stop") stopAll();
  if((d.type === "kairos:mute" || d.type === "kairos:muted") && typeof d.muted === "boolean") setParentMuted(d.muted);
});
window.addEventListener("pagehide", stopAll);
/* bfcache restore: pagehide stopped the music and visibilitychange may never
   fire if the page was frozen while visible -> re-kick the bgm engine */
window.addEventListener("pageshow", function(){
  if(document.hidden) return;
  bgmHidden = false;
  bgmActive = bgmDesired();
  bgmPulse();
});

/* ---------------- init ---------------- */
hudBest.textContent = best;
syncSettingsUi();
bgmScene("home");
/* autoplay policy: audio starts on the first real user gesture, never forced */
document.addEventListener("pointerdown", function(){
  ensureAudio();
  bgmActive = bgmDesired();
  bgmPulse();
}, { passive:true });

/* test/debug handle (harmless in production) */
window.__popcat = {
  start: startGame, pause: pauseGame, resume: resumeGame, end: endGame,
  raise: function(i){ if(holes[i]) raiseCat(holes[i]); },
  state: function(){ return { playing: playing, paused: paused, score: score, best: best,
                              up: holes.map(function(h){ return h.up; }),
                              stays: holes.map(function(h){ return h.stayMs || 0; }),
                              elapsed: Math.round(elapsedMs()) }; },
  diff: function(){ var d = difficulty(); return { stayMean: d.stayMean, gapMin: d.gapMin, gapMax: d.gapMax, pDouble: d.pDouble }; },
  setScore: function(n){ score = n|0; hudCount.textContent = score; },
  settings: settings,
  audio: function(){ return { scene: bgmSceneWanted, duck: bgmDuck,
    home: { fade: bgmHome.fade, vol: bgmHome.el.volume, paused: bgmHome.el.paused, ok: bgmHome.ok },
    game: { fade: bgmGame.fade, vol: bgmGame.el.volume, paused: bgmGame.el.paused, ok: bgmGame.ok },
    custom: { ok: bgmCustom.ok } }; }
};
})();
