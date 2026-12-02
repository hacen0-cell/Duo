(() => {
"use strict";
const $=id=>document.getElementById(id);
const cfg=window.DUO_CONFIG||{};
const configured=cfg.SUPABASE_URL&&!cfg.SUPABASE_URL.includes("YOUR-PROJECT")&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");
let sb=null,user=null,profile=null,room=null,roomChannel=null,voiceChannel=null,pc=null,localStream=null,remoteAudio=null,isSignup=true,selectedGame="quiz",currentQuestion=0,myScore=0,opponentScore=0,gameQuestions=[];
const questions=[
{q:"ما عاصمة اليابان؟",a:["طوكيو","أوساكا","كيوتو","هيروشيما"],c:0},
{q:"كم عدد قارات العالم؟",a:["5","6","7","8"],c:2},
{q:"ما أكبر كوكب في المجموعة الشمسية؟",a:["الأرض","زحل","المشتري","نبتون"],c:2},
{q:"من رسم لوحة الموناليزا؟",a:["فان غوخ","ليوناردو دافنشي","بيكاسو","مونيه"],c:1},
{q:"ما العنصر الكيميائي الذي رمزه O؟",a:["الذهب","الأكسجين","الفضة","الهيدروجين"],c:1},
{q:"في أي قارة تقع موريتانيا؟",a:["آسيا","أوروبا","إفريقيا","أمريكا"],c:2},
{q:"كم ضلعاً للمثلث؟",a:["2","3","4","5"],c:1},
{q:"ما أسرع حيوان بري؟",a:["الأسد","الفهد","الحصان","الغزال"],c:1},
{q:"ما اللغة الرسمية في البرازيل؟",a:["الإسبانية","البرتغالية","الفرنسية","الإنجليزية"],c:1},
{q:"كم دقيقة في ساعتين؟",a:["60","90","120","180"],c:2}
];
const words=[{w:"مدرسة",hint:"مكان نتعلم فيه"},{w:"هاتف",hint:"نتصل ونراسل به"},{w:"محيط",hint:"مسطح مائي واسع جداً"},{w:"قمر",hint:"نراه ليلاً في السماء"}];
function toast(t){const el=$("toast");el.textContent=t;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2600)}
function show(id){$(id).classList.remove("hidden")}function hide(id){$(id).classList.add("hidden")}
function setOnline(v){$("connection").classList.toggle("online",v);$("connection").innerHTML=`<i></i> ${v?"متصل":"غير متصل"}`}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function init(){
 if(!configured||!window.supabase){toast("أضف إعدادات Supabase في config.js أولاً");return}
 sb=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
 sb.auth.onAuthStateChange((_e,session)=>{user=session?.user||null;setOnline(!!user);if(user)setTimeout(loadApp,0);else showAuth()});
 sb.auth.getSession().then(({data})=>{user=data.session?.user||null;setOnline(!!user);if(user)loadApp();else showAuth()});
}
function showAuth(){show("authView");hide("appView");hide("roomModal")}
async function loadApp(){
 hide("authView");show("appView");
 let {data,error}=await sb.from("duo_profiles").select("*").eq("id",user.id).maybeSingle();
 if(error){toast("تعذر تحميل الملف الشخصي: "+error.message);return}
 profile=data;
 if(!profile){const base=(user.email||"player").split("@")[0].replace(/[^a-z0-9_]/gi,"").slice(0,12)||"player";const uname=base+"_"+user.id.slice(0,4);const r=await sb.from("duo_profiles").insert({id:user.id,username:uname,display_name:uname}).select().single();if(r.error){toast(r.error.message);return}profile=r.data}
 $("welcomeName").textContent=profile.display_name||profile.username;$("profileName").textContent=profile.display_name||profile.username;$("myUsername").textContent="@"+profile.username;$("profileBtn").textContent=(profile.username||"?")[0].toUpperCase();
 await Promise.all([loadFriends(),loadHistory()]);
}
function authMode(){isSignup=!isSignup;$("usernameLabel").classList.toggle("hidden",!isSignup);$("authTitle").textContent=isSignup?"أهلاً بك في DUO PLAY":"مرحباً بعودتك";$("authSubtitle").textContent=isSignup?"أنشئ حسابك وابدأ التحدي":"سجّل الدخول لمتابعة اللعب";$("authSubmit").innerHTML=isSignup?'إنشاء حساب <span>←</span>':'تسجيل الدخول <span>←</span>';$("switchText").textContent=isSignup?"لديك حساب بالفعل؟":"ليس لديك حساب؟";$("switchAuth").textContent=isSignup?"تسجيل الدخول":"إنشاء حساب";$("password").autocomplete=isSignup?"new-password":"current-password"}
$("switchAuth").addEventListener("click",authMode);
$("authForm").addEventListener("submit",async e=>{e.preventDefault();if(!sb){toast("إعداد Supabase غير مكتمل");return}const email=$("email").value.trim(),password=$("password").value,username=$("username").value.trim();$("authSubmit").disabled=true;try{let r;if(isSignup){if(username.length<3)throw Error("اسم المستخدم يجب أن يكون 3 أحرف على الأقل");r=await sb.auth.signUp({email,password,options:{data:{username:username.toLowerCase(),display_name:username}}});if(r.error)throw r.error;if(!r.data.session)toast("تحقق من بريدك الإلكتروني لتأكيد الحساب، ثم سجّل الدخول.");else toast("تم إنشاء الحساب بنجاح")}else{r=await sb.auth.signInWithPassword({email,password});if(r.error)throw r.error}}catch(err){toast(err.message||"حدث خطأ")}finally{$("authSubmit").disabled=false}});
$("logoutBtn").addEventListener("click",async()=>{await leaveRoom();await sb.auth.signOut()});
$("profileBtn").addEventListener("click",()=>show("profileModal"));
$("copyUsername").addEventListener("click",()=>copy(profile?.username?"@"+profile.username:""));
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>{if(b.dataset.close==="roomModal")leaveRoom();else hide(b.dataset.close)}));
async function copy(t){try{await navigator.clipboard.writeText(t);toast("تم النسخ")}catch{toast("تعذر النسخ على هذا المتصفح")}}
$("friendForm").addEventListener("submit",async e=>{e.preventDefault();const name=$("friendName").value.trim().toLowerCase();if(!name)return;const {data:target,error}=await sb.from("duo_profiles").select("id,username,display_name").eq("username",name).maybeSingle();if(error||!target){toast("لم نعثر على هذا المستخدم");return}if(target.id===user.id){toast("لا يمكنك إضافة نفسك");return}const {error:err}=await sb.from("duo_friendships").insert({requester:user.id,addressee:target.id,status:"accepted"});if(err){toast(err.code==="23505"?"طلب الصداقة موجود مسبقاً":err.message);return}$("friendName").value="";toast("تم إرسال/إضافة الصديق");loadFriends()});
async function loadFriends(){const {data,error}=await sb.from("duo_friendships").select("*").or(`requester.eq.${user.id},addressee.eq.${user.id}`);if(error)return;const ids=[...new Set((data||[]).map(x=>x.requester===user.id?x.addressee:x.requester))];$("friendCount").textContent=ids.length;if(!ids.length){$("friendList").innerHTML='<div class="empty-state">أضف صديقك للبدء معاً ✨</div>';return}const {data:people}=await sb.from("duo_profiles").select("id,username,display_name").in("id",ids);$("friendList").innerHTML=(people||[]).map(p=>`<div class="friend-item"><div class="friend-left"><span class="friend-dot">${escapeHtml((p.username||"?")[0].toUpperCase())}</span><span><b>${escapeHtml(p.display_name||p.username)}</b><br><small style="color:#8491a8">@${escapeHtml(p.username)}</small></span></div><button class="secondary-btn invite-friend" data-id="${p.id}" style="padding:8px 10px">دعوة</button></div>`).join("");document.querySelectorAll(".invite-friend").forEach(b=>b.addEventListener("click",()=>createRoom(b.dataset.id)))}
async function loadHistory(){const {data:members}=await sb.from("duo_room_members").select("room_id").eq("user_id",user.id);const ids=(members||[]).map(x=>x.room_id);if(!ids.length){$("roomHistory").innerHTML='<div class="empty-state">ستظهر غرفك هنا بعد أول مباراة.</div>';return}const {data}=await sb.from("duo_rooms").select("*").in("id",ids).order("created_at",{ascending:false}).limit(8);$("roomHistory").innerHTML=(data||[]).map(r=>`<div class="history-item"><span>🎮 غرفة ${escapeHtml(r.code)} · ${escapeHtml(r.status)}</span><button class="secondary-btn reopen-room" data-code="${r.code}" style="padding:8px 12px">فتح</button></div>`).join("");document.querySelectorAll(".reopen-room").forEach(b=>b.addEventListener("click",()=>joinRoom(b.dataset.code)))}
function makeCode(){return Math.random().toString(36).slice(2,8).toUpperCase()}
$("createRoom").addEventListener("click",()=>createRoom());
$("joinRoom").addEventListener("click",()=>{const code=prompt("أدخل رمز الغرفة:");if(code)joinRoom(code.trim().toUpperCase())});
async function createRoom(inviteeId){const code=makeCode();const {data,error}=await sb.from("duo_rooms").insert({code,owner:user.id,status:"waiting"}).select().single();if(error){toast(error.message);return}const {error:meErr}=await sb.from("duo_room_members").insert({room_id:data.id,user_id:user.id});if(meErr){toast(meErr.message);return}room=data;await openRoom();if(inviteeId){const {error:e}=await sb.from("duo_room_members").insert({room_id:room.id,user_id:inviteeId});if(e)toast("أرسل رمز الغرفة لصديقك: "+code)}toast("تم إنشاء الغرفة")}
async function joinRoom(code){const {data,error}=await sb.from("duo_rooms").select("*").eq("code",code).maybeSingle();if(error||!data){toast("رمز الغرفة غير صحيح");return}const {data:members}=await sb.from("duo_room_members").select("user_id").eq("room_id",data.id);if((members||[]).length>=2&&!(members||[]).some(m=>m.user_id===user.id)){toast("الغرفة ممتلئة (لاعبان فقط)");return}const {error:e}=await sb.from("duo_room_members").upsert({room_id:data.id,user_id:user.id});if(e){toast(e.message);return}room=data;await openRoom()}
async function openRoom(){show("roomModal");$("roomCode").textContent=room.code;$("roomModalTitle").textContent="غرفة DUO";$("roomModalDesc").textContent="شارك الرمز مع صديقك وابدأوا اللعب.";$("gameArea").innerHTML='<div class="empty-state">اختر لعبة من الصفحة الرئيسية، أو انتظر صديقك.</div>';await refreshMembers();if(roomChannel)await sb.removeChannel(roomChannel);roomChannel=sb.channel("duo-room-"+room.id,{config:{presence:{key:user.id}}}).on("postgres_changes",{event:"*",schema:"public",table:"duo_room_members",filter:"room_id=eq."+room.id},refreshMembers).on("broadcast",{event:"game"},({payload})=>handleRemoteGame(payload)).subscribe(async status=>{if(status==="SUBSCRIBED")await roomChannel.track({username:profile.username,online_at:new Date().toISOString()})});await loadHistory()}
async function refreshMembers(){if(!room)return;const {data}=await sb.from("duo_room_members").select("user_id,duo_profiles(username,display_name)").eq("room_id",room.id);const arr=data||[];$("roomMembers").innerHTML=arr.map(m=>`<div class="member-item"><span>● ${escapeHtml(m.duo_profiles?.display_name||m.duo_profiles?.username||"لاعب")}</span><small>${m.user_id===room.owner?"منشئ الغرفة":"لاعب"}</small></div>`).join("");}
$("copyCode").addEventListener("click",()=>copy(room?.code||""));
document.querySelectorAll(".game-card").forEach(b=>b.addEventListener("click",()=>{selectedGame=b.dataset.game;if(!room){toast("أنشئ غرفة أو انضم إلى غرفة صديقك أولاً");return}startGame(selectedGame)}));
function startGame(type){selectedGame=type;currentQuestion=0;myScore=0;opponentScore=0;gameQuestions=[...questions].sort(()=>Math.random()-.5).slice(0,5);if(type==="quiz")renderQuiz();else if(type==="math")renderMath();else if(type==="memory")renderMemory();else renderWord();roomChannel?.send({type:"broadcast",event:"game",payload:{action:"start",type,by:user.id}})}
function handleRemoteGame(p){if(!p||p.by===user.id)return;if(p.action==="start"){toast("صديقك بدأ تحدي "+gameLabel(p.type));selectedGame=p.type;currentQuestion=0;myScore=0;opponentScore=0;gameQuestions=[...questions].sort(()=>Math.random()-.5).slice(0,5);if(p.type==="quiz")renderQuiz();else if(p.type==="math")renderMath();else if(p.type==="memory")renderMemory();else renderWord()}else if(p.action==="score"){opponentScore=p.score;updateScore()}else if(p.action==="finish"){toast("انتهى تحدي صديقك")}}
function gameLabel(t){return({quiz:"الثقافة العامة",math:"الحساب",memory:"الذاكرة",word:"خمن الكلمة"})[t]||"اللعبة"}
function updateScore(){const el=$("scoreline");if(el)el.innerHTML=`<span>أنت: ${myScore}</span><span>صديقك: ${opponentScore}</span>`}
function renderQuiz(){const q=gameQuestions[currentQuestion];if(!q)return finishGame();$("gameArea").innerHTML=`<div class="scoreline" id="scoreline"><span>أنت: ${myScore}</span><span>صديقك: ${opponentScore}</span></div><h3>🧠 ثقافة عامة · ${currentQuestion+1}/5</h3><div class="question">${escapeHtml(q.q)}</div><div class="answer-grid">${q.a.map((a,i)=>`<button class="answer-btn" data-answer="${i}">${escapeHtml(a)}</button>`).join("")}</div><div class="game-feedback" id="feedback">اختر الإجابة الصحيحة قبل صديقك!</div>`;document.querySelectorAll("[data-answer]").forEach(b=>b.addEventListener("click",()=>{const idx=+b.dataset.answer;document.querySelectorAll("[data-answer]").forEach(x=>x.disabled=true);if(idx===q.c){myScore++;b.classList.add("correct")}else{b.classList.add("wrong");document.querySelector(`[data-answer="${q.c}"]`)?.classList.add("correct")}roomChannel?.send({type:"broadcast",event:"game",payload:{action:"score",score:myScore,by:user.id}});$("feedback").textContent=idx===q.c?"إجابة صحيحة! 🎉":"ليست صحيحة، حاول في السؤال التالي.";setTimeout(()=>{currentQuestion++;renderQuiz()},1100)}))}
function renderMath(){const x=Math.floor(Math.random()*30)+10,y=Math.floor(Math.random()*20)+1,op=Math.random()>.5?"+":"×",ans=op==="+"?x+y:x*y;const opts=[ans,ans+2,Math.max(0,ans-3),ans+7].sort(()=>Math.random()-.5);$("gameArea").innerHTML=`<div class="scoreline" id="scoreline"><span>أنت: ${myScore}</span><span>صديقك: ${opponentScore}</span></div><h3>➗ تحدي الحساب · ${currentQuestion+1}/5</h3><div class="question">${x} ${op} ${y} = ؟</div><div class="answer-grid">${opts.map(n=>`<button class="answer-btn" data-math="${n}">${n}</button>`).join("")}</div><div class="game-feedback" id="feedback">اختر الناتج الصحيح!</div>`;document.querySelectorAll("[data-math]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-math]").forEach(x=>x.disabled=true);if(+b.dataset.math===ans){myScore++;b.classList.add("correct")}else b.classList.add("wrong");roomChannel?.send({type:"broadcast",event:"game",payload:{action:"score",score:myScore,by:user.id}});setTimeout(()=>{currentQuestion++;currentQuestion<5?renderMath():finishGame()},900)}))}
function renderMemory(){const sequence=Array.from({length:3},()=>Math.floor(Math.random()*4));const icons=["🔵","🟣","🟢","🟡"];$("gameArea").innerHTML=`<h3>🧩 تحدي الذاكرة</h3><p class="question">احفظ التسلسل ثم اضغط الألوان بالترتيب:</p><div class="game-feedback" id="memoryHint">استعد...</div><div class="answer-grid">${icons.map((v,i)=>`<button class="answer-btn" data-color="${i}" style="font-size:24px">${v}</button>`).join("")}</div>`;let pos=0;setTimeout(()=>{$("memoryHint").textContent="الآن دورك!";document.querySelectorAll("[data-color]").forEach(b=>b.addEventListener("click",()=>{if(+b.dataset.color===sequence[pos]){pos++;if(pos===sequence.length){myScore++;roomChannel?.send({type:"broadcast",event:"game",payload:{action:"score",score:myScore,by:user.id}});$("memoryHint").textContent="ممتاز! لقد نجحت 🎉";setTimeout(finishGame,1000)}}else{$("memoryHint").textContent="لم يطابق التسلسل. حاول مرة أخرى.";pos=0}}));},2500);$("memoryHint").textContent=sequence.map(i=>icons[i]).join("  ")}
function renderWord(){const item=words[Math.floor(Math.random()*words.length)];const mixed=item.w.split("").sort(()=>Math.random()-.5).join(" ");$("gameArea").innerHTML=`<h3>🔤 خمن الكلمة</h3><p class="question">التلميح: ${item.hint}</p><div class="room-code" style="letter-spacing:5px">${mixed}</div><input id="wordGuess" placeholder="اكتب الكلمة هنا" style="direction:rtl;text-align:right"><button id="wordCheck" class="primary-btn full" style="margin-top:10px">تحقق من الإجابة</button><div id="wordFeedback" class="game-feedback"></div>`;$("wordCheck").addEventListener("click",()=>{if($("wordGuess").value.trim()===item.w){myScore++;$("wordFeedback").textContent="إجابة صحيحة! 🎉";roomChannel?.send({type:"broadcast",event:"game",payload:{action:"score",score:myScore,by:user.id}});setTimeout(finishGame,900)}else $("wordFeedback").textContent="ليست الكلمة الصحيحة، حاول مجدداً."})}
function finishGame(){$("gameArea").innerHTML=`<h3>🏆 انتهى التحدي!</h3><div class="room-code" style="letter-spacing:1px">${myScore} نقاط</div><p class="question">${myScore>=3?"أداء رائع!":"أحسنت، حاول مرة أخرى!"}</p><button id="playAgain" class="primary-btn full">العب مرة أخرى</button>`;$("playAgain").addEventListener("click",()=>startGame(selectedGame));roomChannel?.send({type:"broadcast",event:"game",payload:{action:"finish",by:user.id}})}
$("voiceBtn").addEventListener("click",toggleVoice);
async function toggleVoice(){if(localStream){localStream.getTracks().forEach(t=>t.stop());localStream=null;if(pc){pc.close();pc=null}if(remoteAudio){remoteAudio.srcObject=null}if(voiceChannel){await sb.removeChannel(voiceChannel);voiceChannel=null}$("voiceBtn").textContent="🎙️ تشغيل المايك";$("voiceStatus").textContent="الميكروفون مغلق";return}try{if(!navigator.mediaDevices?.getUserMedia)throw Error("المتصفح لا يدعم الميكروفون أو أن الموقع ليس HTTPS");localStream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});$("voiceStatus").textContent="الميكروفون يعمل";$("voiceBtn").textContent="🔇 إيقاف المايك";await setupVoice()}catch(e){toast("تعذر تشغيل الميكروفون: "+e.message);if(localStream){localStream.getTracks().forEach(t=>t.stop());localStream=null}}}
async function setupVoice(){
 if(!room)return;
 voiceChannel=sb.channel("duo-voice-"+room.id,{config:{broadcast:{self:false},presence:{key:user.id}}});
 voiceChannel.on("broadcast",{event:"signal"},async({payload})=>{if(payload.from===user.id)return;await handleSignal(payload)});
 voiceChannel.on("presence",{event:"sync"},async()=>{const state=voiceChannel.presenceState();const others=Object.keys(state).filter(k=>k!==user.id);if(others.length&&user.id.localeCompare(others[0])<0&&pc?.signalingState==="stable"&&!pc.remoteDescription){try{const offer=await pc.createOffer();await pc.setLocalDescription(offer);await voiceChannel.send({type:"broadcast",event:"signal",payload:{from:user.id,description:pc.localDescription}})}catch(e){console.warn("voice offer",e)}}});
 await voiceChannel.subscribe(async s=>{if(s==="SUBSCRIBED"){createPeer();await voiceChannel.track({user_id:user.id})}});
}
let pendingCandidates=[];
function createPeer(){
 if(pc)pc.close();
 pc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}]});
 pendingCandidates=[];
 localStream?.getTracks().forEach(t=>pc.addTrack(t,localStream));
 pc.ontrack=e=>{if(!remoteAudio){remoteAudio=new Audio();remoteAudio.autoplay=true;remoteAudio.playsInline=true}remoteAudio.srcObject=e.streams[0];remoteAudio.play().catch(()=>{})};
 pc.onicecandidate=e=>{if(e.candidate)voiceChannel?.send({type:"broadcast",event:"signal",payload:{from:user.id,candidate:e.candidate}})};
}
async function handleSignal(p){
 try{
  if(!pc)createPeer();
  if(p.description){
   const desc=new RTCSessionDescription(p.description);
   await pc.setRemoteDescription(desc);
   for(const c of pendingCandidates.splice(0))await pc.addIceCandidate(new RTCIceCandidate(c));
   if(desc.type==="offer"){const answer=await pc.createAnswer();await pc.setLocalDescription(answer);voiceChannel?.send({type:"broadcast",event:"signal",payload:{from:user.id,description:pc.localDescription}})}
  }else if(p.candidate){
   if(pc.remoteDescription)await pc.addIceCandidate(new RTCIceCandidate(p.candidate));
   else pendingCandidates.push(p.candidate);
  }
 }catch(e){console.warn("voice signaling",e);toast("تعذر إنشاء الاتصال الصوتي؛ جرّب إيقاف المايك وتشغيله مجدداً")}
}
async function leaveRoom(){if(localStream)localStream.getTracks().forEach(t=>t.stop());localStream=null;if(pc)pc.close();pc=null;if(voiceChannel){await sb.removeChannel(voiceChannel);voiceChannel=null}if(roomChannel){await sb.removeChannel(roomChannel);roomChannel=null}if(room&&user)await sb.from("duo_room_members").delete().eq("room_id",room.id).eq("user_id",user.id);room=null;hide("roomModal")}
$("roomModal").addEventListener("click",e=>{if(e.target.id==="roomModal")leaveRoom()});
if("serviceWorker"in navigator&&location.protocol!=="file:")window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.warn));
init();
})();