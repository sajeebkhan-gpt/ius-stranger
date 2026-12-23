"use strict";
/* IUS Stranger v1 — real anonymous text matching.
   Transport: Supabase Realtime Presence + Broadcast.
   Normal chat messages are broadcast only; they are not written to a database.
   A report (if the optional reports table exists) stores only the two anonymous
   session ids and a reason, never the chat text. */

const DEPTS = ["CSE", "EEE", "Textile", "English", "BBA", "MBA", "Prefer not to say"];
const DEPT_ICON = {CSE:"💻 CSE",EEE:"⚡ EEE",Textile:"🧵 Textile",English:"📖 English",
  BBA:"📈 BBA",MBA:"💼 MBA","Prefer not to say":"🕶️ Prefer not to say"};
const VIBES = ["☕ Adda","📚 Study help","🧭 Senior advice","🗣️ English practice","🎓 Campus"];
const ICE = [
  "Icebreaker: Banani campus er best cha kothay pawa jay? ☕",
  "Icebreaker: Which class do you secretly sleep in? 😴",
  "Icebreaker: One word for your department. Go!",
  "Icebreaker: Library or canteen — where does your adda live?",
  "Icebreaker: Guess my department from one hint. You first!",
  "Icebreaker: Best thing about IUS nobody talks about?"];
const AVATARS = ["🕶️","🦊","🐼","🦉","🐯","🌙"];
const BLOCKED = /(\+?880[\s-]?1[3-9]\d{8}|01[3-9][\s-]?\d{4}[\s-]?\d{4}|https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|bd|io|me)\b|facebook|instagram|whatsapp|telegram|@[a-z0-9_.]{3,})/i;

function isBlockedText(text){ return BLOCKED.test(String(text || "")); }
function cleanVibe(v){ return String(v || "").replace(/^\S+\s/, ""); }
/* Same topic first, then the person waiting longest. */
function sortCandidates(list, myVibe){
  return [...list].sort((a,b)=>{
    const av = a.vibe === myVibe ? 0 : 1, bv = b.vibe === myVibe ? 0 : 1;
    if (av !== bv) return av - bv;
    return (a.since || 0) - (b.since || 0);
  });
}
if (typeof module !== "undefined" && module.exports){
  module.exports = {DEPTS, VIBES, ICE, isBlockedText, cleanVibe, sortCandidates};
}

if (typeof document !== "undefined"){
const $ = id => document.getElementById(id);
const cfg = (typeof window !== "undefined" && window.IUS_CONFIG) || {};
const configured = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey &&
  String(cfg.supabaseUrl).startsWith("https://") &&
  !String(cfg.supabaseAnonKey).startsWith("__"));

let myDept = "CSE", myVibe = VIBES[0];
const myId = (crypto.randomUUID ? crypto.randomUUID() :
  "id-" + Date.now() + "-" + Math.random().toString(16).slice(2));
let blockedIds = new Set();
try { blockedIds = new Set(JSON.parse(localStorage.getItem("ius-blocked") || "[]")); } catch(e){}

let supabase = null, onlineCh = null, lobbyCh = null, roomCh = null;
let state = "home";           // home | searching | chatting
let partner = null;           // {id, dept, vibe}
let pendingClaim = null;      // {room, to, timer}
let triedAt = new Map();      // candidate id -> timestamp (claim cooldown)
let matchTimer = null, typingTimer = null, lastSentAt = 0, lastTypingAt = 0;
let partnerGone = false;

function chips(el, items, initial, fn, label){
  items.forEach(t=>{
    const b = document.createElement("button");
    b.className = "chip" + (t === initial ? " sel" : "");
    b.textContent = label ? label(t) : t;
    b.onclick = ()=>{ el.querySelectorAll(".chip").forEach(c=>c.classList.remove("sel"));
      b.classList.add("sel"); fn(t); };
    el.appendChild(b);
  });
}
chips($("deptChips"), DEPTS, myDept, t=>myDept=t, t=>DEPT_ICON[t]||t);
chips($("vibeChips"), VIBES, myVibe, t=>myVibe=t);

function show(id){
  document.querySelectorAll(".screen").forEach(s=>s.classList.remove("active"));
  $(id).classList.add("active");
}
function scrollMsgs(){ const m=$("msgs"); m.scrollTop = m.scrollHeight; }
function sysMsg(text, cls){
  const d=document.createElement("div"); d.className="sys "+(cls||""); d.textContent=text;
  $("msgs").insertBefore(d, $("typing")); scrollMsgs();
}
function addMsg(text, who){
  const d=document.createElement("div"); d.className="msg "+who; d.textContent=text;
  $("msgs").insertBefore(d, $("typing")); scrollMsgs();
}
function setOnline(n){ $("onlineCount").textContent = n == null ? "—" : String(n); }

function initSupabase(){
  if (!configured || typeof window.supabase === "undefined"){
    $("setupBox").style.display = "block";
    $("startBtn").disabled = true;
    $("startBtn").textContent = "Coming very soon";
    setOnline(null);
    return false;
  }
  supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth:{persistSession:false},
    realtime:{params:{eventsPerSecond:10}}
  });
  onlineCh = supabase.channel("ius-online-v1", {config:{presence:{key:myId}}});
  onlineCh.on("presence", {event:"sync"}, ()=>{
    setOnline(Object.keys(onlineCh.presenceState()).length);
  }).subscribe(async status=>{
    if (status === "SUBSCRIBED") await onlineCh.track({at:Date.now()});
  });
  return true;
}

async function leaveLobby(){
  if (lobbyCh){ try{ await supabase.removeChannel(lobbyCh); }catch(e){} lobbyCh=null; }
}
async function leaveRoom(notify){
  if (roomCh){
    if (notify){ try{ await roomCh.send({type:"broadcast",event:"leave",payload:{from:myId}}); }catch(e){} }
    try{ await supabase.removeChannel(roomCh); }catch(e){}
    roomCh=null;
  }
}
function clearSearchTimers(){
  if (matchTimer){ clearInterval(matchTimer); matchTimer=null; }
  if (pendingClaim && pendingClaim.timer) clearTimeout(pendingClaim.timer);
  pendingClaim=null;
}

async function startSearch(){
  if (!supabase) return;
  await leaveRoom(true);
  partner=null; partnerGone=false; triedAt.clear(); clearSearchTimers();
  state="searching"; show("searching");
  $("searchStatus").textContent = "Looking around Banani campus";
  await leaveLobby();

  lobbyCh = supabase.channel("ius-lobby-v1", {
    config:{presence:{key:myId}, broadcast:{self:false}}
  });
  lobbyCh.on("broadcast", {event:"claim"}, ({payload})=>onClaim(payload));
  lobbyCh.on("broadcast", {event:"accept"}, ({payload})=>onAccept(payload));
  lobbyCh.subscribe(async status=>{
    if (status !== "SUBSCRIBED" || state !== "searching") return;
    await lobbyCh.track({id:myId, dept:myDept, vibe:myVibe, since:Date.now()});
    tryMatch();
    matchTimer = setInterval(tryMatch, 1400);
  });
}

function lobbyCandidates(){
  if (!lobbyCh) return [];
  const out=[];
  Object.values(lobbyCh.presenceState()).forEach(entries=>{
    (entries||[]).forEach(p=>{
      if (p && p.id && p.id !== myId && !blockedIds.has(p.id)) out.push(p);
    });
  });
  return out;
}

async function tryMatch(){
  if (state !== "searching" || pendingClaim || !lobbyCh) return;
  const now = Date.now();
  const fresh = lobbyCandidates().filter(p => now - (triedAt.get(p.id)||0) > 4000);
  if (!fresh.length){
    $("searchStatus").textContent = "No one is waiting right now — stay here, the next student will match you";
    return;
  }
  $("searchStatus").textContent = "Someone is here — connecting…";
  const target = sortCandidates(fresh, myVibe)[0];
  const room = crypto.randomUUID ? crypto.randomUUID() :
    "room-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  triedAt.set(target.id, now);
  pendingClaim = {room, to:target.id, target,
    timer:setTimeout(()=>{ pendingClaim=null; tryMatch(); }, 2600)};
  try{
    await lobbyCh.send({type:"broadcast", event:"claim",
      payload:{from:myId, to:target.id, room, dept:myDept, vibe:myVibe,
               ice:Math.floor(Math.random()*ICE.length)}});
  }catch(e){ clearSearchTimers(); }
}

async function onClaim(p){
  if (!p || p.to !== myId || state !== "searching" || partner) return;
  /* Accept the first claim only; later claims are ignored because state changes. */
  partner = {id:p.from, dept:p.dept||"Prefer not to say", vibe:p.vibe||myVibe};
  state = "connecting";
  clearSearchTimers();
  try{
    await lobbyCh.send({type:"broadcast", event:"accept",
      payload:{from:myId, to:p.from, room:p.room, dept:myDept, vibe:myVibe}});
  }catch(e){}
  openChat(p.room, p.ice);
}

function onAccept(p){
  if (!p || p.to !== myId || state !== "searching") return;
  if (!pendingClaim || pendingClaim.room !== p.room) return;
  partner = {id:p.from, dept:p.dept||pendingClaim.target.dept||"Prefer not to say",
             vibe:p.vibe||pendingClaim.target.vibe||myVibe};
  const room = p.room;
  clearSearchTimers();
  openChat(room, null);
}

async function openChat(room, iceIdx){
  state="chatting"; partnerGone=false;
  await leaveLobby();
  $("msgs").querySelectorAll(".msg,.sys").forEach(n=>n.remove());
  $("typing").style.display="none";
  $("input").disabled=false; $("input").value="";
  $("strangerMeta").textContent =
    partner.dept + " · " + cleanVibe(partner.vibe) + " · anonymous";
  $("strangerAvatar").textContent = AVATARS[Math.floor(Math.random()*AVATARS.length)];
  show("chat");
  sysMsg("You're now chatting with a stranger from " + partner.dept + ". Say hi 👋");
  sysMsg(ICE[iceIdx == null ? Math.floor(Math.random()*ICE.length) : iceIdx % ICE.length], "ice");
  sysMsg("🛡️ Links, phone numbers and social handles are blocked automatically.");

  roomCh = supabase.channel("ius-room-" + room, {
    config:{presence:{key:myId}, broadcast:{self:false}}
  });
  roomCh.on("broadcast", {event:"msg"}, ({payload})=>{
    if (!payload || payload.from !== partner.id) return;
    $("typing").style.display="none";
    const text = String(payload.text||"").slice(0,500);
    if (isBlockedText(text)){
      sysMsg("🚫 A message with a link, phone number or social handle was blocked.","warn");
    } else if (text){ addMsg(text,"them"); }
  });
  roomCh.on("broadcast", {event:"typing"}, ({payload})=>{
    if (!payload || payload.from !== partner.id || partnerGone) return;
    $("typing").style.display="flex"; scrollMsgs();
    clearTimeout(typingTimer);
    typingTimer=setTimeout(()=>$("typing").style.display="none", 2600);
  });
  roomCh.on("broadcast", {event:"leave"}, ({payload})=>{
    if (payload && payload.from === partner.id) strangerLeft();
  });
  roomCh.on("presence", {event:"leave"}, ({leftPresences})=>{
    if ((leftPresences||[]).some(p=>p && p.id === partner.id)) strangerLeft();
  });
  roomCh.subscribe(async status=>{
    if (status === "SUBSCRIBED") await roomCh.track({id:myId});
  });
  setTimeout(()=>$("input").focus(), 350);
}

function strangerLeft(){
  if (state !== "chatting" || partnerGone) return;
  partnerGone=true;
  $("typing").style.display="none";
  $("input").disabled=true;
  sysMsg("👋 Stranger disconnected. Tap Next to meet someone new.","warn");
}

async function send(){
  const v=$("input").value.trim(); if(!v || state!=="chatting" || partnerGone) return;
  const now=Date.now();
  if (now-lastSentAt < 700){ sysMsg("Slow down a little 🙂","warn"); return; }
  if (isBlockedText(v)){
    $("input").value="";
    sysMsg("🚫 Blocked: sharing phone numbers, links or social handles is not allowed here.","warn");
    return;
  }
  lastSentAt=now; $("input").value="";
  addMsg(v,"me");
  try{ await roomCh.send({type:"broadcast",event:"msg",payload:{from:myId,text:v}}); }
  catch(e){ sysMsg("Message could not be sent. Check your connection.","warn"); }
}

$("startBtn").onclick = startSearch;
$("cancelSearch").onclick = async ()=>{
  state="home"; clearSearchTimers(); await leaveLobby(); show("home");
};
$("sendBtn").onclick = send;
$("input").addEventListener("keydown", e=>{ if(e.key==="Enter") send(); });
$("input").addEventListener("input", ()=>{
  const now=Date.now();
  if (!roomCh || state!=="chatting" || now-lastTypingAt < 1800) return;
  lastTypingAt=now;
  roomCh.send({type:"broadcast",event:"typing",payload:{from:myId}}).catch(()=>{});
});
$("nextBtn").onclick = startSearch;
$("reportBtn").onclick = async ()=>{
  if (partner){
    blockedIds.add(partner.id);
    try{ localStorage.setItem("ius-blocked", JSON.stringify([...blockedIds].slice(-200))); }catch(e){}
    /* Optional admin table; silently skipped until supabase-reports.sql is run. */
    try{ await supabase.from("reports").insert(
      {reporter:myId, reported:partner.id, reason:"reported_from_chat"}); }catch(e){}
  }
  sysMsg("🚩 Reported & blocked. This stranger will not match you again. Thank you for keeping campus safe.","warn");
  setTimeout(startSearch, 1200);
};
$("endBtn").onclick = async ()=>{
  const dept = partner ? partner.dept : "IUS";
  await leaveRoom(true);
  state="home"; partner=null;
  $("shareText").textContent = "I just talked to a stranger from " + dept + " 🎓";
  $("endModal").classList.add("open");
  show("home");
};
$("againBtn").onclick = ()=>{ $("endModal").classList.remove("open"); startSearch(); };
$("homeBtn").onclick = ()=>{ $("endModal").classList.remove("open"); show("home"); };
window.addEventListener("beforeunload", ()=>{
  if (roomCh) roomCh.send({type:"broadcast",event:"leave",payload:{from:myId}});
});

initSupabase();
}
