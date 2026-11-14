/* ---------- selection modes (replaces the plain next/previous of Euro Radio) ---------- */
let mode = store("mode","list");
const groupOf = s => s.curated ? s.group : (s.cc || "?");
function pool(kind){
  let list = (kind==="fav" ? Object.values(favs) : tabList()).filter(playable);
  if (kind==="group" && cur) list = list.filter(s=>groupOf(s)===groupOf(cur));
  return list;
}
function pick(m, d){
  const list = (m==="group"||m==="randomGroup") ? pool("group") : m==="randomFav" ? pool("fav") : pool("list");
  if (!list.length) { flash(m==="randomFav" ? "No favourites yet – star some stations first" : "Nothing to pick from in this list"); return; }
  let s;
  if (m.startsWith("random")) { const cand = (cur && list.length>1) ? list.filter(x=>x.id!==cur.id) : list; s = cand[Math.floor(Math.random()*cand.length)]; }
  else { const pos = cur ? list.findIndex(x=>x.id===cur.id) : -1; s = pos<0 ? (d>0 ? list[0] : list[list.length-1]) : list[(pos+d+list.length)%list.length]; }
  if (s && !(cur && s.id===cur.id)) play(s);
}
function step(d){ pick(mode, d); }
function randomStep(){ pick(mode==="list" ? "random" : mode==="group" ? "randomGroup" : mode, 1); }
