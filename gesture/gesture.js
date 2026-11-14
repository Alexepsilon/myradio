/* ---------- mode + buttons ---------- */
const modeSel=$("#mode"); modeSel.value=mode; modeSel.onchange=()=>{ mode=modeSel.value; save("mode",mode); };
$("#helpBtn").onclick=()=>{ $("#help").hidden=false; };
$("#helpClose").onclick=()=>{ $("#help").hidden=true; };
$("#help").addEventListener("click",e=>{ if (e.target.id==="help") e.target.hidden=true; });
document.addEventListener("keydown",e=>{ if (e.key==="Escape") $("#help").hidden=true; });

/* ---------- touch swipes on the player bar ---------- */
(()=>{
  const f=document.querySelector("footer"); let sx=0,sy=0,st=0,active=false;
  f.addEventListener("pointerdown",e=>{ if (e.target.closest("button,input,select,a")) return; sx=e.clientX; sy=e.clientY; st=Date.now(); active=true; });
  f.addEventListener("pointerup",e=>{
    if (!active) return; active=false;
    const dx=e.clientX-sx, dy=e.clientY-sy; if (Date.now()-st>900) return;
    if (Math.abs(dx)>50 && Math.abs(dx)>Math.abs(dy)*1.5) { if (dx<0) { step(1); flash("Next →"); } else { step(-1); flash("← Previous"); } }
    else if (dy<-50 && Math.abs(dy)>Math.abs(dx)*1.5) { randomStep(); flash("🎲 Random"); }
  });
  f.addEventListener("pointercancel",()=>{ active=false; });
})();

/* ---------- phone motion: shake = random, tilt = prev/next ---------- */
let motionOn=false, lastShake=0, tiltArmed=true;
function onMotion(e){
  const a=e.acceleration, g=e.accelerationIncludingGravity; let mag, thr;
  if (a && a.x!==null) { mag=Math.hypot(a.x,a.y,a.z); thr=16; } else if (g && g.x!==null) { mag=Math.hypot(g.x,g.y,g.z); thr=28; } else return;
  if (mag>thr && Date.now()-lastShake>1500) { lastShake=Date.now(); randomStep(); flash("📳 Shake → random"); }
}
function onOrient(e){
  const gm=e.gamma; if (gm===null || gm===undefined) return;
  if (tiltArmed && gm>40) { tiltArmed=false; step(1); flash("Tilt → next"); }
  else if (tiltArmed && gm<-40) { tiltArmed=false; step(-1); flash("Tilt → previous"); }
  else if (!tiltArmed && Math.abs(gm)<15) tiltArmed=true;
}
async function askPerm(cls){ try { if (typeof cls!=="undefined" && typeof cls.requestPermission==="function") return (await cls.requestPermission())==="granted"; } catch { return false; } return true; }
async function toggleMotion(){
  if (motionOn) { window.removeEventListener("devicemotion",onMotion); window.removeEventListener("deviceorientation",onOrient); motionOn=false; save("motion",false); $("#motionBtn").classList.remove("on"); flash("Motion off"); return; }
  if (!("DeviceMotionEvent" in window)) { flash("No motion sensors here"); return; }
  if (!SECURE && location.protocol!=="http:") { /* file:// – sensors usually unavailable, still try */ }
  const ok = (await askPerm(window.DeviceMotionEvent)) && (await askPerm(window.DeviceOrientationEvent));
  if (!ok) { flash("Motion permission denied"); return; }
  window.addEventListener("devicemotion",onMotion); window.addEventListener("deviceorientation",onOrient);
  motionOn=true; save("motion",true); $("#motionBtn").classList.add("on"); flash("📳 Shake = random · tilt = prev/next");
}
$("#motionBtn").onclick=toggleMotion;
if (store("motion",false) && "DeviceMotionEvent" in window && typeof DeviceMotionEvent.requestPermission!=="function") toggleMotion();

/* ---------- camera hand gestures (MediaPipe, runs locally in the browser) ---------- */
const MP_VER="0.10.14", MP_BASE="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@"+MP_VER;
let cam=null;
const camLabel = t => { $("#camLabel").textContent=t; };
async function toggleCamera(){
  if (cam) { stopCamera(); flash("Camera off"); return; }
  const box=$("#camBox"), video=$("#cam"); box.hidden=false; camLabel("loading model…"); $("#camBtn").classList.add("on");
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("camera API not available (needs https)");
    const vision = await import(MP_BASE+"/vision_bundle.mjs");
    const files = await vision.FilesetResolver.forVisionTasks(MP_BASE+"/wasm");
    const model = "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task";
    let rec;
    try { rec = await vision.GestureRecognizer.createFromOptions(files,{baseOptions:{modelAssetPath:model,delegate:"GPU"},runningMode:"VIDEO",numHands:1}); }
    catch { rec = await vision.GestureRecognizer.createFromOptions(files,{baseOptions:{modelAssetPath:model,delegate:"CPU"},runningMode:"VIDEO",numHands:1}); }
    camLabel("starting camera…");
    const stream = await navigator.mediaDevices.getUserMedia({video:{width:{ideal:320},height:{ideal:240},facingMode:"user"},audio:false});
    video.srcObject=stream; await video.play();
    cam={rec,stream,raf:0,last:0,xs:[],cool:0,hold:null,holdT:0};
    camLabel("show your hand");
    camLoop();
  } catch(e){ camLabel("unavailable"); stopCamera(); flash("Camera gestures unavailable"); nowS.textContent="Camera gestures: "+e.message; nowS.className="s err"; }
}
function stopCamera(){
  if (cam) { cancelAnimationFrame(cam.raf); try { cam.stream.getTracks().forEach(t=>t.stop()); } catch{} try { cam.rec.close(); } catch{} }
  cam=null; $("#cam").srcObject=null; $("#camBox").hidden=true; $("#camBtn").classList.remove("on");
}
function camLoop(){
  if (!cam) return; cam.raf=requestAnimationFrame(camLoop);
  const now=performance.now(); if (now-cam.last<66) return; cam.last=now;
  const video=$("#cam"); if (video.readyState<2) return;
  let r; try { r=cam.rec.recognizeForVideo(video, Math.round(now)); } catch { return; }
  const lm=r.landmarks&&r.landmarks[0], g=r.gestures&&r.gestures[0]&&r.gestures[0][0];
  if (!lm) { cam.xs=[]; cam.hold=null; camLabel("show your hand"); return; }
  const x = 1-lm[0].x;                          // wrist x, mirrored so "right" means the user's right
  cam.xs.push({t:now,x}); while (cam.xs.length && now-cam.xs[0].t>450) cam.xs.shift();
  const dx = cam.xs[cam.xs.length-1].x - cam.xs[0].x;
  const name = g && g.score>0.55 ? g.categoryName : null;
  camLabel(name ? name.replace("_"," ").toLowerCase() : "hand");
  if (now<cam.cool) return;
  if (cam.xs.length>=4 && Math.abs(dx)>0.25) {            // fast horizontal wave
    if (dx<0) { step(1); flash("👋 Next"); } else { step(-1); flash("👋 Previous"); }
    cam.cool=now+1300; cam.xs=[]; cam.hold=null; return;
  }
  const still = Math.abs(dx)<0.06;
  if (name && still && ["Open_Palm","Closed_Fist","Thumb_Up"].includes(name)) {
    if (cam.hold!==name) { cam.hold=name; cam.holdT=now; return; }
    if (now-cam.holdT>=900) {
      if (name==="Open_Palm") { toggle(); flash(wantPlay?"✋ Play":"✋ Pause"); }
      else if (name==="Closed_Fist") { randomStep(); flash("✊ Random"); }
      else if (name==="Thumb_Up" && cur) { toggleFav(cur); flash(favs[cur.id]?"👍 Favourited":"👍 Unfavourited"); }
      cam.cool=now+1600; cam.hold=null;
    }
  } else cam.hold=null;
}
$("#camBtn").onclick=toggleCamera;
document.addEventListener("visibilitychange",()=>{ if (document.hidden && cam) { stopCamera(); } });
