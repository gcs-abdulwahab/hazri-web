(function(){
'use strict';

/* ---------- configuration ---------- */
var CFG={url:'https://egsdpjwcihfbqqciiwpt.supabase.co',key:'sb_publishable_4AcL7ZCJ7W42TFQVJGfoSA_CLG07nUO'};
var DOMAIN='gcslahore.edu.pk';
var START_PW='Pakistan@1947'; /* starting password for new logins and resets; the app makes each person choose their own on first sign-in */
/* A college email: one plain name, then exactly @gcslahore.edu.pk (no spaces, no second @, no other domain). */
function phoneOk(p){return /^\+?[0-9][0-9 -]{6,18}$/.test(String(p||'').trim());}
function collegeEmail(em){return /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?@gcslahore\.edu\.pk$/.test(String(em||'').trim().toLowerCase());}
var GOOGLE_LOGIN=false; /* development: username + password. Set true to show Google sign-in. */
var sb=window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});

var app=document.getElementById('app');
var toastEl=document.getElementById('toast');
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
/* A roll number that opens the student's details (name, father name, father phone). cid = any register of the section. */
function rollBtn(cid,roll,cls){return '<button type="button" class="'+(cls||'roll')+' rollbtn" data-act="stuinfo" data-cid="'+esc(cid)+'" data-r="'+esc(roll)+'" title="Student details">'+esc(roll)+'</button>';}
/* ---------- student details dialog: any college user can edit; saved on every register of the section ---------- */
var stuDlg=null;
function stuInfoOpen(cid,roll){
  if(!stuDlg){stuDlg=document.createElement('dialog');stuDlg.className='studlg';document.body.appendChild(stuDlg);
    stuDlg.addEventListener('click',function(e){if(e.target===stuDlg)stuDlg.close();});
    stuDlg.addEventListener('submit',function(e){e.preventDefault();stuInfoSave();});
    stuDlg.addEventListener('click',function(e){if(e.target.closest('[data-dlg="close"]'))stuDlg.close();});}
  stuDlg.dataset.cid=cid;stuDlg.dataset.roll=roll;
  stuDlg.innerHTML='<p class="muted">Loading roll '+esc(roll)+'…</p>';
  if(!stuDlg.open)stuDlg.showModal();
  sb.rpc('student_info',{p_class:cid,p_roll:String(roll)}).then(function(r){
    if(stuDlg.dataset.cid!==cid||stuDlg.dataset.roll!==String(roll))return;
    if(r.error){console.error(r.error);stuDlg.innerHTML=stuInfoErr(/student_info|PGRST202/.test((r.error.code||'')+' '+(r.error.message||''))?'Student details are not switched on yet. Ask the registrar to run student-info.sql.':'Could not load the details. Check your connection and try again.');return;}
    if(!r.data){stuDlg.innerHTML=stuInfoErr('Roll '+roll+' was not found.');return;}
    var d=r.data,sp=splitName(d.section||'');
    stuDlg.innerHTML='<form class="stack" style="gap:10px"><div><p class="hint" style="margin:0">'+esc(dispName(sp.head+(sp.sec?' · '+sp.sec:'')))+'</p><h2 style="margin:2px 0 0">Roll '+esc(d.roll)+'</h2>'+(d.board_roll?'<p class="hint" style="margin:2px 0 0">Board roll no. <b class="mono">'+esc(d.board_roll)+'</b></p>':'')+'</div>'+
      '<label class="lbl">Student name<input class="field" name="name" dir="auto" maxlength="100" autocomplete="off" value="'+esc(d.name)+'"></label>'+
      '<label class="lbl">Father name<input class="field" name="father" dir="auto" maxlength="100" autocomplete="off" value="'+esc(d.father_name)+'"></label>'+
      '<label class="lbl">Father phone<input class="field mono" name="phone" type="tel" inputmode="tel" maxlength="20" autocomplete="off" placeholder="03001234567" value="'+esc(d.father_phone)+'"></label>'+
      '<p class="hint" style="margin:0">Saved for this student in every subject of the section.'+(d.updated_by?' Last changed by '+esc(teacherLabel(d.updated_by))+(d.updated_at?' · '+esc(fmtWhen(d.updated_at)):'')+'.':'')+'</p>'+
      '<p class="hint warn" data-dlg="msg" role="status" style="margin:0"></p>'+
      '<div class="row"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-dlg="close">Cancel</button></div></form>';
    var f=stuDlg.querySelector('[name="name"]');if(f)f.focus();
  },function(e){console.error(e);stuDlg.innerHTML=stuInfoErr('Could not load the details. Check your connection and try again.');});
}
/* Father name for a report heading: fetched once per section + roll, then the page redraws.
   Returns null while loading; {loaded,father} after. Quietly empty if student details are not switched on. */
function fatherInfo(cid,roll){
  var c=S.classes[cid];if(!c)return null;
  var key=c.name+'|'+rkey(roll),fi=ui.fi||(ui.fi={});
  if(fi[key])return fi[key].loaded?fi[key]:null;
  fi[key]={loaded:false};
  sb.rpc('student_info',{p_class:cid,p_roll:String(roll)}).then(function(r){
    if(r.error){console.error(r.error);return;} /* stays not-loaded: no father line, no retry loop */
    fi[key]={loaded:true,father:r.data&&r.data.father_name||''};
    render();
  },function(e){console.error(e);});
  return null;
}
function stuInfoErr(msg){return '<div class="stack" style="gap:10px"><p class="warn" style="margin:0">'+esc(msg)+'</p><div class="row"><button class="btn" type="button" data-dlg="close">Close</button></div></div>';}
function stuInfoSave(){
  var fm=stuDlg.querySelector('form');if(!fm||fm.dataset.busy)return;
  var cid=stuDlg.dataset.cid,roll=stuDlg.dataset.roll,msg=stuDlg.querySelector('[data-dlg="msg"]');
  var name=fm.name.value.trim(),father=fm.father.value.trim(),phone=fm.phone.value.trim().replace(/\s+/g,' ');
  if(phone&&!/^\+?[0-9][0-9 -]{6,18}$/.test(phone)){msg.textContent='Phone number should be digits only, for example 03001234567.';fm.phone.focus();return;}
  fm.dataset.busy='1';msg.textContent='Saving…';
  sb.rpc('update_student_info',{p_class:cid,p_roll:roll,p_name:name,p_father_name:father,p_father_phone:phone}).then(function(r){
    delete fm.dataset.busy;
    if(r.error){console.error(r.error);msg.textContent=r.error.message&&/phone|too long|college/i.test(r.error.message)?r.error.message:'Could not save. Check your connection and try again.';return;}
    /* keep the name in step on every register of the section that is loaded here */
    var c0=S.classes[cid],sec=c0&&c0.name,k=rkey(roll);
    if(sec)(ui.fi||(ui.fi={}))[sec+'|'+k]={loaded:true,father:father};
    Object.keys(S.classes).forEach(function(id){var c=S.classes[id];if(c.name!==sec)return;c.students.forEach(function(st){if(rkey(st.roll)===k){st.name=name;st.father=father;st.phone=phone;}});});
    stuDlg.close();toast('Saved the details of roll '+roll+'.');render();
  },function(e){delete fm.dataset.busy;console.error(e);msg.textContent='Could not save. Check your connection and try again.';});
}
function pad(n){return String(n).padStart(2,'0');}
function iso(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function todayISO(){return iso(new Date());}
function parseISO(s){var p=s.split('-').map(Number);return new Date(p[0],p[1]-1,p[2]);}
function addDays(s,n){var d=parseISO(s);d.setDate(d.getDate()+n);return iso(d);}
function fmtLong(s){return parseISO(s).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});}
function fmtShort(s){return parseISO(s).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});}
function fmtMonth(m){var p=m.split('-').map(Number);return new Date(p[0],p[1]-1,1).toLocaleDateString('en-GB',{month:'long',year:'numeric'});}
function newId(){
  if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,function(c){var r=Math.random()*16|0;return (c==='x'?r:(r&3|8)).toString(16);});
}
var NAMES={P:'Present',A:'Absent',L:'Leave'};

/* ---------- state ---------- */
var S={classes:{},att:{}};
/* ---------- shift: Morning or Evening, chosen in the menu, remembered on this device (Morning by default) ----------
   Every class's .students shows only the chosen shift's students, so all pages, stats, reports and Excel follow it.
   allOf(c) is always the whole register: used wherever the full list matters (roll numbers, merging, duplicates)
   and when saving, so marks and attendance of the other shift are never lost. */
var SHIFT=(function(){try{return localStorage.getItem('gcs-shift')==='Evening'?'Evening':'Morning';}catch(e){return 'Morning';}})();
var SHIFT_GEN=0;
function shiftOk(s){return SHIFT==='all'||(s.shift==='Evening'?'Evening':'Morning')===SHIFT;}
function wrapClass(c){
  if(!c||c.__w)return;
  var w={all:c.students||[],key:'',cache:null};
  Object.defineProperty(c,'__w',{value:w,enumerable:false});
  Object.defineProperty(c,'students',{configurable:true,enumerable:true,
    get:function(){
      if(SHIFT==='all'||oneShiftReg(c))return w.all; /* a BS register is already one shift: show all its students */
      var k=SHIFT+'|'+SHIFT_GEN+'|'+w.all.length;
      if(w.key!==k){w.key=k;w.cache=w.all.filter(shiftOk);}
      return w.cache;},
    set:function(v){
      /* Code changes the visible list; keep the other shift's students as they were. */
      w.all=SHIFT==='all'||oneShiftReg(c)?v:w.all.filter(function(s){return !shiftOk(s);}).concat(v).sort(function(a,b){return a.idx-b.idx;});
      w.key='';}});
}
/* BS Morning and Evening sections are separate registers, so the shift switch does not split their students. */
function oneShiftReg(c){return yearLevel(yearOf(c.name))==='bs';}
function wrapAll(){var cs=S.classes||{};for(var k in cs)if(!cs[k].__w)wrapClass(cs[k]);}
function allOf(c){return c?(c.__w?c.__w.all:(c.students||[])):[];}
function setAll(c,list){if(c.__w){c.__w.all=list;c.__w.key='';}else c.students=list;}
function setShift(v){
  SHIFT=v==='Evening'?'Evening':'Morning';SHIFT_GEN++;
  try{localStorage.setItem('gcs-shift',SHIFT);}catch(e){}
  render();
}
function shiftSeg(){
  return '<div class="seg shiftseg noprint" role="group" aria-label="Shift" title="Show students of this shift everywhere">'+[['Morning','Morning'],['Evening','Evening']].map(function(o){
    return '<button data-act="shift" data-v="'+o[0]+'" aria-pressed="'+(SHIFT===o[0])+'">'+o[1]+'</button>';}).join('')+'</div>';
}
function shiftNote(what){
  var other=SHIFT==='Morning'?'Evening':'Morning';
  return '<p class="hint noprint" role="status">'+esc(shiftWord())+': '+esc(what)+' with only '+other.toLowerCase()+' students are hidden. Switch to <button class="linkbtn" data-act="shift" data-v="'+other+'">'+other+'</button> to see them. New sections with no students yet show in both.</p>';
}
function shiftWord(){return SHIFT==='all'?'':SHIFT==='Morning'?'Morning shift':'Evening shift';}
var ui={auth:'loading',email:'',userId:null,authError:'',loading:false,loadError:'',
  view:'home',cid:null,tab:'mark',mode:'tap',date:todayISO(),period:'all',shortOnly:false,
  quick:'',qWho:'present',qOthers:true,save:'idle',confirm:null,lastKey:'',
  asg:{email:'',from:'',msg:''},imp:null,admin:null,adm:{rows:null,loading:false,err:'',group:'section',teacher:'',list:null,newEmail:'',msg:''},admC:null,
  draft:null,lastTop:'home',cFilter:'First Year',tp:{list:null,err:'',name:'',dept:'',email:'',pass:START_PW,msg:'',busy:false,open:'',cid:'',from:'',armed:'',secK:'',subSel:''},addText:'',gen:{from:'',to:'',step:'1',skip:''},
  secM:{filterProg:'all',filterYear:'First Year',openSec:'',createOpen:false,createHead:'',createName:'',createMsg:'',renameOpen:false,renameVal:'',renameMsg:'',delConfirm:false,stAddOpen:false,stRoll:'',stName:'',stMsg:'',bulkOpen:false,bulkText:'',bulkProg:null,renameBusy:'',delBusy:'',delMsg:'',dupOpen:false,dupName:'',dupTeachers:true,dupStudents:false,dupBusy:null,dupMsg:'',editRoll:null,editRollVal:'',editNameVal:'',armedRoll:null,tPickOpen:false,tFrom:todayISO(),selectedTids:{},tMsg:'',subSel:''}};
/* Intermediate years and BS semesters. A class name starts with one of these, e.g. "1st Semester · BSCS · Section G1". */
var INTER_YEARS=['First Year','Second Year'],BS_YEARS=['1st Semester','3rd Semester','5th Semester','7th Semester'],YEARS=INTER_YEARS.concat(BS_YEARS);
var LEVEL_LABEL={inter:'Intermediate',bs:'BS'};
function yearLevel(y){return BS_YEARS.indexOf(y)>=0?'bs':'inter';}
function levelYears(l){return l==='bs'?BS_YEARS:INTER_YEARS;}
/* An exam is for Intermediate (First and Second Year) or for BS (the semesters); it only reaches registers of its level. */
function exLevel(ex){return ex&&ex.level==='bs'?'bs':'inter';}
function exFits(c,ex){return !ex||yearLevel(yearOf(c.name))===exLevel(ex);}
function exYears(ex){return ex?levelYears(exLevel(ex)):YEARS;}
/* Big year tabs, Intermediate and BS in two groups. sub(y) gives an optional small second line. */
function yearTabs(cur,act,sub,years){
  var g=['inter','bs'].map(function(l){var ys=(years||YEARS).filter(function(y){return yearLevel(y)===l;});return ys.length?{l:l,ys:ys}:null;}).filter(Boolean);
  return '<div class="yeargroups">'+g.map(function(x){return '<div class="ygroup ygroup-'+x.l+'">'+(g.length>1?'<span class="ylab">'+LEVEL_LABEL[x.l]+'</span>':'')+
    '<nav class="yeartabs n'+x.ys.length+'" aria-label="'+LEVEL_LABEL[x.l]+' year">'+x.ys.map(function(y){return '<button data-act="'+act+'" data-v="'+esc(y)+'" aria-pressed="'+(cur===y)+'"><span>'+esc(y)+'</span>'+(sub?'<span class="ycount">'+sub(y)+'</span>':'')+'</button>';}).join('')+'</nav></div>';}).join('')+'</div>';
}
/* Small year buttons for forms and pickers, in the same two groups. */
function yearPills(cur,act,dis,years){
  var g=['inter','bs'].map(function(l){var ys=(years||YEARS).filter(function(y){return yearLevel(y)===l;});return ys.length?{l:l,ys:ys}:null;}).filter(Boolean);
  return '<span class="yearpills">'+g.map(function(x){return '<span class="tabs" role="group" aria-label="'+LEVEL_LABEL[x.l]+'">'+(g.length>1?'<span class="tabs-lab" aria-hidden="true">'+LEVEL_LABEL[x.l]+'</span>':'')+
    x.ys.map(function(y){return '<button type="button" data-act="'+act+'" data-v="'+esc(y)+'" aria-pressed="'+(cur===y)+'"'+(dis?' disabled':'')+'>'+esc(y)+'</button>';}).join('')+'</span>';}).join('')+'</span>';
}
var PROGRAMS_BUILTIN=['FSc Pre-Engineering','FSc Pre-Medical','ICS Physics','ICS Statistics','ICS Economics','I.Com','FA General Science','FA Humanities'];
var PROGRAM_SUBJECTS={'FSc Pre-Engineering':['Physics','Chemistry','Mathematics'],'FSc Pre-Medical':['Physics','Chemistry','Biology'],
  'ICS Physics':['Computer Science','Mathematics','Physics'],'ICS Statistics':['Computer Science','Mathematics','Statistics'],'ICS Economics':['Computer Science','Mathematics','Economics'],
  'I.Com':['Principles of Accounting','Principles of Economics','Principles of Commerce','Business Mathematics']};
/* Class names (programmes) come from the programs table once programs.sql has run; until then the built-in list. */
function progList(){
  if(S.programs&&S.programs.length)return S.programs;
  return PROGRAMS_BUILTIN.map(function(n,i){return {id:'',name:n,subjects:PROGRAM_SUBJECTS[n]||[],core:true,sort_no:i,level:'inter'};});
}
/* All class names, or (given a year) only those of that year's level: Intermediate or BS. */
function progNames(year){var l=year?yearLevel(year):'';return progList().filter(function(p){return !l||(p.level==='bs'?'bs':'inter')===l;}).map(function(p){return p.name;});}
function progByName(n){return progList().filter(function(p){return p.name===n;})[0]||null;}
/* ---------- monthly attendance: the registrar enables months; teachers enter totals per register ---------- */
function mtOf(cid,m){return (S.mt&&S.mt[cid]&&S.mt[cid][m])||null;}
function monthOpen(m){return !!(S.months&&S.months[m]);}
function seesAllMonths(){return isMgr()||!!ui.admin;}
/* The registrar or super admin can hide Attendance from teachers (app_settings.attendance_hidden). Admins always see it. */
/* Settings → Attendance (app_settings.attendance_off): when off, attendance and every attendance report are hidden from everyone, admins included. */
/* Until settings arrive, use the last values seen on this device; with none saved, keep Attendance hidden
   so it never flashes in the menu and then disappears. */
function attCache(){try{return JSON.parse(localStorage.getItem('hz_att')||'null');}catch(e){return null;}}
function saveAttCache(){try{localStorage.setItem('hz_att',JSON.stringify({off:S.attOff===true,hidden:!!S.attHidden}));}catch(e){}}
function attOff(){if(!S.setLoaded){var c=attCache();return c?c.off===true:true;}return S.attOff===true;}
function attHidden(){if(!S.setLoaded){var c=attCache();if(!c)return true;return c.off===true||(c.hidden===true&&!ui.admin);}return attOff()||(!!S.attHidden&&!ui.admin);}
function setAttHidden(v){
  if(!isMgr())return;S.attHidden=v;saveAttCache();
  run(async function(){chk(await sb.from('app_settings').upsert({key:'attendance_hidden',value:v,updated_by:ui.email,updated_at:new Date().toISOString()},{onConflict:'key'}));});
  render();toast(v?'Attendance is now hidden from teachers.':'Attendance is now shown to teachers.');
}
function monthVisible(m){return seesAllMonths()||monthOpen(m);}
/* ---------- Theme: follow the device, or always Light / always Dark. Saved on this device only. ---------- */
var THEME_KEY='gcs-theme';
function themePref(){try{var v=localStorage.getItem(THEME_KEY);return v==='light'||v==='dark'?v:'system';}catch(e){return 'system';}}
function applyTheme(p){var r=document.documentElement;if(p==='light'||p==='dark')r.setAttribute('data-theme',p);else r.removeAttribute('data-theme');}
function setTheme(p){try{if(p==='system')localStorage.removeItem(THEME_KEY);else localStorage.setItem(THEME_KEY,p);}catch(e){}applyTheme(p);render();}
applyTheme(themePref());
/* Paper is white: always print with the light colours. */
window.addEventListener('beforeprint',function(){document.documentElement.setAttribute('data-theme','light');});
window.addEventListener('afterprint',function(){applyTheme(themePref());});
/* ---------- Settings (registrar, super admin): college-wide switches kept in app_settings ---------- */
function settingSwitch(act,on,label,busy){
  return '<button type="button" class="switch" role="switch" aria-checked="'+on+'" aria-label="'+esc(label)+'" data-act="'+act+'"'+(busy?' disabled':'')+'><span class="switch-knob"></span><span class="switch-txt">'+(busy?'…':on?'On':'Off')+'</span></button>';
}
function settingRow(title,text,sw){
  return '<section class="card"><div class="row" style="justify-content:space-between;align-items:center;gap:16px"><div style="flex:1;min-width:220px"><h3 style="margin:0 0 4px">'+title+'</h3><p class="hint" style="margin:0">'+text+'</p></div>'+sw+'</div></section>';
}
function viewSettings(){
  if(!isMgr()){ui.view='home';return viewMain();}
  var h=topbar('Settings','College-wide options for teachers',false),wait=loadingBody();
  if(wait)return h+wait;
  if(ui.noSettings)return h+'<section class="empty"><h2>Settings are not available yet</h2><p class="muted">Run app-settings.sql in Supabase first.</p></section>';
  var lock=marksLocked(),busy=!!ui.setBusy;
  h+='<div class="stack">';
  h+=settingRow('Lock submitted marks',lock?
      '<b>On.</b> A teacher submits marks once. To change them, they send a request and you approve it.':
      '<b>Off.</b> Teachers can change their own subjects’ marks at any time while the exam is open. Closing an exam still locks it.',
    settingSwitch('marklock',lock,'Lock submitted marks',busy==='marklock'));
  var off=attOff();
  h+=settingRow('Attendance',off?
      '<b>Off.</b> Attendance, Attendance report and Reports are hidden from everyone, you included. Nothing is deleted: turn it on to bring them back.':
      '<b>On.</b> Attendance, Attendance report and Reports are available.',
    settingSwitch('attoff',!off,'Attendance and attendance reports',busy==='attoff'));
  if(!off)h+=settingRow('Attendance for teachers',S.attHidden?
      '<b>Hidden.</b> Teachers cannot see Attendance or enter totals. Admins still can.':
      '<b>Shown.</b> Teachers see the months you open under Attendance.',
    settingSwitch('attshow',!S.attHidden,'Show attendance to teachers',false));
  h+='<section class="card"><h3 style="margin:0 0 4px">College name</h3><p class="hint" style="margin:0 0 8px">Shown at the top of the student results page and on printed results.</p>'+
    '<div class="row" style="gap:8px;flex-wrap:wrap"><input class="field" id="setCollege" maxlength="150" style="flex:1;min-width:240px" value="'+esc(S.college||'')+'" placeholder="e.g. Govt. Graduate College of Science, Wahdat Road, Lahore" autocomplete="off"'+(busy==='college'?' disabled':'')+'>'+
    '<button class="btn primary" type="button" data-act="collegesave"'+(busy==='college'?' disabled':'')+'>'+(busy==='college'?'Saving…':'Save')+'</button></div></section>';
  var su=!!(ui.admin&&ui.admin.super);
  h+='<section class="card"><h3 style="margin:0 0 4px">Web app address</h3><p class="hint" style="margin:0 0 8px">Sent to teachers in WhatsApp reminders and used for the student results link.'+(su?'':' Only the super admin can change it.')+'</p>'+
    (su?'<div class="row" style="gap:8px;flex-wrap:wrap"><input class="field mono" id="setAppUrl" maxlength="200" style="flex:1;min-width:240px" value="'+esc(appUrl())+'" placeholder="hazri-web-nu.vercel.app" inputmode="url" autocapitalize="off" autocomplete="off"'+(busy==='appurl'?' disabled':'')+'>'+
      '<button class="btn primary" type="button" data-act="appurlsave"'+(busy==='appurl'?' disabled':'')+'>'+(busy==='appurl'?'Saving…':'Save')+'</button></div>'
      :'<p class="mono" style="margin:0">'+esc(appUrl())+'</p>')+'</section>';
  var pUrl=portalUrl();
  h+=settingRow('Student results page',S.portal?
      '<b>Open.</b> Students see their own exam marks without signing in: they choose year and shift and type their roll number. Link: <a href="'+esc(pUrl)+'" target="_blank" rel="noopener">'+esc(pUrl)+'</a>':
      '<b>Closed.</b> The results page tells students that results are not open yet. Turn it on when marks are ready to share.',
    settingSwitch('portal',!!S.portal,'Student results page',busy==='portal'));
  h+=demoCard();
  h+=resetCard();
  var tp=themePref();
  h+=settingRow('Theme','Light or dark colours on this device. <b>Device</b> follows the computer or phone setting.',
    '<div class="seg" role="group" aria-label="Theme" style="min-width:240px">'+[['system','Device'],['light','Light'],['dark','Dark']].map(function(o){
      return '<button data-act="theme" data-v="'+o[0]+'" aria-pressed="'+(tp===o[0])+'">'+o[1]+'</button>';}).join('')+'</div>');
  return h+'</div>';
}
async function setAttOff(off){
  if(!isMgr()||ui.setBusy)return;
  ui.setBusy='attoff';render();
  var r=await sb.from('app_settings').upsert({key:'attendance_off',value:off,updated_by:ui.email,updated_at:new Date().toISOString()},{onConflict:'key'});
  ui.setBusy=false;
  if(r.error){console.error(r.error);render();toast('Not changed: '+(r.error.message||'the connection failed')+'.');return;}
  S.attOff=off;saveAttCache();if(off)ui.ae=null;render();
  toast(off?'Attendance and attendance reports are turned off for everyone.':'Attendance and attendance reports are back on.');
}
/* The open results page: /results on the live site and on the local Next.js server (next.config.mjs). */
function portalUrl(){return appUrl()+'/results';}
/* The web app's public address, used in links sent to people (WhatsApp reminders, results link).
   Set by the super admin in Settings (app_settings.app_url). A local address is never sent out. */
var APP_URL_DEFAULT='https://hazri-web-nu.vercel.app';
function isLocalUrl(u){return /^(https?:\/\/)?(localhost|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(String(u||''));}
function normAppUrl(u){u=String(u||'').trim().replace(/\s+/g,'');if(!u)return '';if(!/^https?:\/\//i.test(u))u='https://'+u;return u.replace(/\/+$/,'');}
function appUrl(){var u=normAppUrl(S.appUrl);return u&&!isLocalUrl(u)?u:APP_URL_DEFAULT;}
async function setAppUrl(v){
  if(!(ui.admin&&ui.admin.super)||ui.setBusy)return;
  v=normAppUrl(v);
  if(!v){toast('Enter the web app address.');return;}
  if(isLocalUrl(v)){toast('Use the public address, not a local one like localhost.');return;}
  if(!/^https?:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/.*)?$/i.test(v)){toast('That does not look like a web address, e.g. hazri-web-nu.vercel.app');return;}
  if(v===normAppUrl(S.appUrl)){toast('The address is already '+v+'.');return;}
  ui.setBusy='appurl';render();
  var r=await sb.from('app_settings').upsert({key:'app_url',value:v,updated_by:ui.email,updated_at:new Date().toISOString()},{onConflict:'key'});
  ui.setBusy=false;
  if(r.error){console.error(r.error);render();toast('Not saved: '+(r.error.message||'the connection failed')+'.');return;}
  S.appUrl=v;render();
  toast('Saved. WhatsApp reminders and the results link now use '+v+'.');
}
async function setCollegeName(v){
  if(!isMgr()||ui.setBusy)return;
  v=String(v||'').replace(/\s+/g,' ').trim();
  if(!v){toast('Enter the college name.');return;}
  if(v.length>150){toast('The college name is too long (150 characters at most).');return;}
  if(v===S.college){toast('The college name is already '+v+'.');return;}
  ui.setBusy='college';render();
  var r=await sb.from('app_settings').upsert({key:'college_name',value:v,updated_by:ui.email,updated_at:new Date().toISOString()},{onConflict:'key'});
  ui.setBusy=false;
  if(r.error){console.error(r.error);render();toast('Not saved: '+(r.error.message||'the connection failed')+'.');return;}
  S.college=v;render();
  toast('College name saved. The results page now shows '+v+'.');
}
async function setPortal(v){
  if(!isMgr()||ui.setBusy)return;
  ui.setBusy='portal';render();
  var r=await sb.from('app_settings').upsert({key:'student_portal',value:v,updated_by:ui.email,updated_at:new Date().toISOString()},{onConflict:'key'});
  ui.setBusy=false;
  if(r.error){console.error(r.error);render();toast('Not changed: '+(r.error.message||'the connection failed')+'.');return;}
  S.portal=v;render();
  toast(v?'The student results page is open. Students can now see their own marks.':'The student results page is closed.');
}
async function setMarksLock(v){
  if(!isMgr()||ui.setBusy)return;
  ui.setBusy='marklock';render();
  var r=await sb.from('app_settings').upsert({key:'marks_lock',value:v,updated_by:ui.email,updated_at:new Date().toISOString()},{onConflict:'key'});
  ui.setBusy=false;
  if(r.error){console.error(r.error);render();toast('Not changed: '+(r.error.message||'the connection failed')+'.');return;}
  S.marksLock=v;render();
  toast(v?'Submitted marks are locked. Teachers need your approval to change them.':'Marks are unlocked. Teachers can change their marks while the exam is open.');
}
function isMine(c){return ui.noAssign||(c.assign||[]).some(function(a){return a.email===ui.email;});}
function canEditMonth(c,m){return isMgr()||(monthOpen(m)&&isMine(c));}
function sessionMonths(){
  var d=new Date(),y=d.getMonth()+1>=9?d.getFullYear():d.getFullYear()-1,out={};
  for(var i=0;i<12;i++){var x=new Date(y,8+i,1);out[x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')]=1;}
  Object.keys(S.months||{}).forEach(function(m){out[m]=1;});
  return Object.keys(out).sort();
}
function openMonths(){return Object.keys(S.months||{}).filter(monthOpen).sort();}
function curMonth(){var now=todayISO().slice(0,7),o=openMonths(),past=o.filter(function(m){return m<=now;});return past.length?past[past.length-1]:o.length?o[0]:now;}
/* entry status of one register for one month */
function mtStatus(c,m){
  var e=mtOf(c.id,m),n=c.students.length;
  if(!e)return {state:'none',filled:0,n:n,P:0,H:0};
  var filled=0,P=0,H=0;c.students.forEach(function(st){var v=e.att[st.id];if(v!=null&&v!==''){filled++;P+=+v;H+=e.delivered;}});
  return {state:e.delivered>0&&n>0&&filled===n?'done':'part',filled:filled,n:n,P:P,H:H,delivered:e.delivered};
}
function mtChip(c,m){
  var st=mtStatus(c,m);
  if(!st.n)return '<span class="chip">No students</span>';
  if(st.state==='none')return '<span class="chip">'+esc(fmtMonthShort(m))+': not entered</span>';
  if(st.state==='part')return '<span class="chip L">'+esc(fmtMonthShort(m))+': '+st.filled+'/'+st.n+'</span>';
  return '<span class="chip P">'+esc(fmtMonthShort(m))+': '+pctText(st.H?st.P/st.H*100:null)+'</span>';
}
function fmtMonthShort(m){var p=m.split('-').map(Number);return new Date(p[0],p[1]-1,1).toLocaleDateString('en-GB',{month:'short'});}
function monthProgress(list,m){
  var done=list.filter(function(c){return mtStatus(c,m).state==='done';}).length,all=list.length;
  return '<span class="prog"><span class="'+(all&&done===all?'t-yes':'t-no')+'">'+done+'/'+all+' entered</span><span class="bar"><i class="P" style="flex:'+done+'"></i><i class="U" style="flex:'+(all-done)+'"></i></span></span>';
}
function myRegs(){return classList().filter(function(c){return seesAllMonths()||isMine(c);});}
/* HQ (Holy Quran) is attendance only: it has no marks, so it is left out of everything to do with exams. */
function noMarks(c){return /^(hq|holy quran|quran|tarjama?[ -]?(tul|ul)[ -]?quran|translation of (the )?holy quran)$/i.test(String(c&&c.subject||'').trim());}
/* Registers with marks; given an exam, only those of its level (Intermediate or BS). */
function examRegs(ex){return myRegs().filter(function(c){return !noMarks(c)&&exFits(c,ex);});}
function viewAtt(){
  var mgr=isMgr(),h=topbar('Attendance',mgr?'Add months and open them for teachers':'Months open for entry',false),wait=loadingBody();
  if(wait)return h+wait;
  if(ui.noMonthly)return h+'<section class="empty"><h2>'+(mgr?'Attendance months are not available yet':'No month is open yet')+'</h2><p class="muted">'+(mgr?'Monthly attendance is being switched on for the college. Please check again shortly.':'The registrar opens a month when its attendance is due.')+'</p></section>';
  var months=seesAllMonths()?Object.keys(S.months||{}).sort():openMonths(),regs=myRegs(),A=ui.amf||(ui.amf={m:nextNewMonth(),open:true,del:''});
  h+='<div class="stack">';
  if(mgr&&!ui.noSettings)h+='<section class="card"><h3>Teachers</h3><p class="hint">'+(S.attHidden?'<b class="warn">Attendance is hidden from teachers.</b> They cannot see this page or enter totals.':'<b class="done">Attendance is shown to teachers.</b> They see the months you open.')+'</p>'+
    '<div class="row"><button class="btn small'+(S.attHidden?' primary':'')+'" data-act="atthide" data-v="'+(S.attHidden?'0':'1')+'">'+(S.attHidden?'Show Attendance to teachers':'Hide Attendance from teachers')+'</button></div></section>';
  if(mgr)h+='<section class="card"><h3>Add a month</h3><div class="row" style="align-items:flex-end"><label class="lbl" style="flex:1;min-width:170px">Month<input class="field mono" id="amNew" type="month" value="'+esc(A.m)+'"></label>'+
    '<button class="btn primary" data-act="amadd">Add month</button></div>'+
    '<label class="chk"><input type="checkbox" id="amOpen"'+(A.open?' checked':'')+'><span>Open for teachers straight away</span></label></section>';
  if(!months.length)return h+'<section class="empty"><h2>'+(mgr?'No months yet':'No month is open yet')+'</h2><p class="muted">'+(mgr?'Add the first month above, for example September.':'The registrar opens a month when its attendance is due. It then appears here.')+'</p></section></div>';
  h+='<ul class="classes">'+months.map(function(m){
    var op=monthOpen(m),n=monthEntries(m),armed=A.del===m;
    return '<li class="card"><button class="tog" data-act="attmonth" data-m="'+m+'"><span><h2 style="margin:0">'+esc(fmtMonth(m))+'</h2><span class="hint">'+(seesAllMonths()?(op?'<b class="done">Open to teachers</b>':'Closed for teachers'):'')+'</span>'+monthProgress(regs,m)+'</span></button>'+
      '<div class="row" style="gap:6px;margin-top:10px">'+
      (mgr?'<button class="btn small'+(op?'':' primary')+'" data-act="attmtog" data-m="'+m+'">'+(op?'Close for teachers':'Open for teachers')+'</button>':'')+
      '<button class="btn small" data-act="attmonth" data-m="'+m+'">'+(canEditAny(m)?'Enter':'View')+'</button>'+
      (mgr?'<button class="btn small danger'+(armed?' armed':'')+'" data-act="amdel" data-m="'+m+'">'+(armed?(n?'Tap again: delete month and '+n+' entr'+(n===1?'y':'ies'):'Tap again to delete'):'Delete')+'</button>':'')+
      '</div></li>';
  }).join('')+'</ul></div>';
  return h;
}
function monthEntries(m){var n=0;Object.keys(S.mt||{}).forEach(function(cid){if(S.mt[cid][m])n++;});return n;}
function nextNewMonth(){
  var have=Object.keys(S.months||{}).sort(),now=todayISO().slice(0,7);
  if(!have.length)return now;
  var p=have[have.length-1].split('-').map(Number),d=new Date(p[0],p[1],1);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
}
function addMonth(){
  if(!isMgr())return;var A=ui.amf,m=String(A.m||'').trim();
  if(!/^[0-9]{4}-[0-9]{2}$/.test(m)){toast('Choose a month first.');return;}
  if(S.months&&m in S.months){toast(fmtMonth(m)+' is already in the list.');return;}
  var op=!!A.open;S.months=S.months||{};S.months[m]=op;
  run(async function(){chk(await sb.from('attendance_months').insert({month:m,open:op,updated_by:ui.email}));});
  ui.amf={m:nextNewMonth(),open:A.open,del:''};render();
  toast(fmtMonth(m)+' added'+(op?' and open for teachers.':'. Open it when teachers should enter it.'));
}
function deleteMonth(m){
  if(!isMgr())return;var n=monthEntries(m);
  delete S.months[m];Object.keys(S.mt||{}).forEach(function(cid){delete S.mt[cid][m];});ui.amf.del='';
  run(async function(){
    if(n)chk(await sb.from('monthly_totals').delete().eq('month',m));
    chk(await sb.from('attendance_months').delete().eq('month',m));
  });
  render();toast(fmtMonth(m)+' deleted'+(n?' with its '+n+' entr'+(n===1?'y':'ies')+'.':'.'));
}
function canEditAny(m){return isMgr()||monthOpen(m);}
function toggleMonthOpen(m){
  if(!isMgr()||!m)return;var op=!monthOpen(m);S.months=S.months||{};S.months[m]=op;
  run(async function(){chk(await sb.from('attendance_months').upsert({month:m,open:op,updated_by:ui.email,updated_at:new Date().toISOString()},{onConflict:'month'}));});
  render();toast(fmtMonth(m)+(op?' is open. Teachers can now enter it.':' is closed. Teachers can no longer see it.'));
}
function viewAttMonth(){
  var m=ui.am,h=topbar(fmtMonth(m),seesAllMonths()?(monthOpen(m)?'Open to teachers':'Closed for teachers'):'Enter totals for each of your subjects','attback'),wait=loadingBody();
  if(wait)return h+wait;
  if(!monthVisible(m)){ui.view='att';return viewAtt();}
  var all=myRegs(),f=ui.cFilter||YEARS[0],list=seesAllMonths()?all.filter(function(c){return c.name.indexOf(f)===0;}):all;
  h+='<div class="stack">';
  if(seesAllMonths())h+=yearTabs(f,'cfilter');
  if(!list.length)return h+'<section class="empty"><p class="muted">'+(seesAllMonths()?'No '+esc(f)+' classes.':'No subjects are assigned to you yet.')+'</p></section></div>';
  h+='<div class="card">'+monthProgress(list,m)+'</div>';
  var byC={},num=function(a,b){return a.localeCompare(b,undefined,{numeric:true});};
  list.forEach(function(c){var sp=splitName(c.name),g=byC[sp.head]||(byC[sp.head]={});(g[sp.sec]||(g[sp.sec]=[])).push(c);});
  h+=sortHeads(Object.keys(byC)).map(function(hd){
    var g=byC[hd],secs=Object.keys(g).sort(num),regs=[].concat.apply([],secs.map(function(k){return g[k];})),key='am|'+hd,open=isOpen(key,!seesAllMonths());
    var head='<div class="headrow"><button class="tog" data-act="tog" data-k="'+esc(key)+'" aria-expanded="'+open+'"><span class="chev" aria-hidden="true"></span><span><h2 style="margin:0">'+esc(hd.indexOf(f+' · ')===0&&seesAllMonths()?hd.slice(f.length+3):hd)+'</h2>'+monthProgress(regs,m)+'</span></button></div>';
    if(!open)return '<section class="cgroup">'+head+'</section>';
    return '<section class="cgroup">'+head+'<div class="stack" style="gap:10px">'+secs.map(function(sn){
      return '<div class="card secbox">'+(secShow(hd,sn)?'<h3 style="margin:0 0 8px">'+esc(secShow(hd,sn))+'</h3>':'')+'<ul class="subrows">'+g[sn].sort(function(a,b){return (a.subject||'').localeCompare(b.subject||'');}).map(function(c){
        var tch=currentTeacher(c,todayISO());
        return '<li><div class="subrow"><button class="subopen" data-act="attopen" data-cid="'+esc(c.id)+'"><span><b>'+esc(c.subject||'Register')+'</b><br><span class="tline '+(tch?'t-yes':'t-no')+'">'+(tch?esc(teacherLabel(tch)):'No teacher assigned')+'</span></span>'+mtChip(c,m)+'</button></div></li>';
      }).join('')+'</ul></div>';
    }).join('')+'</div></section>';
  }).join('');
  return h+'</div>';
}
function startEntry(cid,m){
  var c=S.classes[cid];if(!c)return;var e=mtOf(cid,m),att={};
  allOf(c).forEach(function(st){var v=e&&e.att[st.id];att[st.id]=v==null?'':String(v);});
  ui.ae={cid:cid,m:m,del:e&&e.delivered?String(e.delivered):'',att:att,dirty:false,warned:false};
  ui.cid=cid;ui.am=m;ui.view='attentry';window.scrollTo(0,0);render();
}
function aePct(E,sid,thr){
  var d=parseInt(E.del,10),raw=E.att[sid],v=parseInt(raw,10);
  if(raw===''||raw==null)return {t:'–',cls:''};
  if(isNaN(v)||String(v)!==String(raw).trim()||v<0)return {t:'Whole number',cls:'short'};
  if(!(d>0))return {t:'–',cls:''};
  if(v>d)return {t:'More than '+d,cls:'short'};
  var p=v/d*100;return {t:(Math.round(p*10)/10)+'%',cls:p<thr?'short':''};
}
function aeSummary(c,E){
  var d=parseInt(E.del,10),n=c.students.length,filled=0,P=0;
  c.students.forEach(function(st){var v=parseInt(E.att[st.id],10);if(E.att[st.id]!==''&&!isNaN(v)){filled++;P+=v;}});
  return filled+' of '+n+' entered'+(d>0&&filled?' · class average '+pctText(P/(filled*d)*100):'');
}
function viewAttEntry(){
  var E=ui.ae,c=E&&S.classes[E.cid];if(!c){ui.view='att';return viewAtt();}
  var m=E.m,ro=!canEditMonth(c,m),thr=c.threshold==null?75:c.threshold,e=mtOf(c.id,m);
  var h=topbar(c.subject||'Register',c.name+' · '+fmtMonth(m),'aeback');
  h+='<div class="stack">';
  if(ro)h+='<p class="hint warn" role="status">'+(monthOpen(m)?'This subject is not assigned to you, so you can only view it.':esc(fmtMonth(m))+' is closed. Only the registrar can change it.')+'</p>';
  if(!c.students.length)return h+teacherAddBox(c,true)+'</div>';
  h+='<section class="card"><div class="row" style="align-items:flex-end"><label class="lbl" style="flex:1;min-width:180px">Lectures delivered in '+esc(fmtMonth(m))+'<input class="field mono" id="aeDel" type="number" inputmode="numeric" min="0" max="500" value="'+esc(E.del)+'"'+(ro?' disabled':'')+'></label>'+
    (ro?'':'<button class="btn" data-act="aefill">Everyone attended all</button>')+'</div>'+
    '<p class="hint" id="aeSum">'+esc(aeSummary(c,E))+'</p>'+(e&&e.by?'<p class="hint">Last saved by '+esc(teacherLabel(e.by))+(e.at?' · '+esc(fmtWhen(e.at)):'')+'</p>':'')+'</section>';
  h+='<div class="tbl-wrap"><table><thead><tr><th>Student</th><th>Attended</th><th>%</th></tr></thead><tbody>'+c.students.map(function(st,i){
    var pc=aePct(E,st.id,thr);
    return '<tr><td class="nm" dir="auto">'+rollBtn(c.id,st.roll)+' '+esc(st.name)+'</td><td><input class="field mono" style="width:90px" type="number" inputmode="numeric" min="0" data-ae="'+esc(st.id)+'" data-i="'+i+'" value="'+esc(E.att[st.id])+'" aria-label="Lectures attended by '+esc(st.name||st.roll)+'"'+(ro?' disabled':'')+'></td><td class="mono" id="aep'+i+'"><b class="'+pc.cls+'">'+esc(pc.t)+'</b></td></tr>';
  }).join('')+'</tbody></table></div>';
  if(!ro)h+='<div class="row"><button class="btn primary" data-act="aesave">Save</button><button class="btn" data-act="aeback">Back</button></div>';
  return h+teacherAddBox(c,false)+'</div>';
}
function aeRefresh(){
  var E=ui.ae,c=E&&S.classes[E.cid];if(!c)return;var thr=c.threshold==null?75:c.threshold;
  c.students.forEach(function(st,i){var el=document.getElementById('aep'+i);if(el){var pc=aePct(E,st.id,thr);el.innerHTML='<b class="'+pc.cls+'">'+esc(pc.t)+'</b>';}});
  var sm=document.getElementById('aeSum');if(sm)sm.textContent=aeSummary(c,E);
}
function saveEntry(){
  var E=ui.ae,c=E&&S.classes[E.cid];if(!c||!canEditMonth(c,E.m))return;
  var d=parseInt(E.del,10);
  if(String(E.del).trim()===''||isNaN(d)||String(d)!==String(E.del).trim()||d<1||d>500){toast('Enter the lectures delivered this month (1 to 500).');var el=document.getElementById('aeDel');if(el)el.focus();return;}
  var att={},blank=0,bad='';
  c.students.forEach(function(st){var raw=String(E.att[st.id]==null?'':E.att[st.id]).trim();if(raw===''){blank++;return;}var v=parseInt(raw,10);
    if(isNaN(v)||String(v)!==raw||v<0)bad=bad||'Roll '+st.roll+': enter a whole number.';else if(v>d)bad=bad||'Roll '+st.roll+': '+v+' is more than the '+d+' lectures delivered.';else att[st.id]=v;});
  if(bad){toast(bad);return;}
  var oldAtt=(mtOf(c.id,E.m)&&mtOf(c.id,E.m).att)||{};
  var changes={};
  c.students.forEach(function(st){
    var oldV=oldAtt[st.id]==null?'':String(oldAtt[st.id]);
    var newV=att[st.id]==null?'':String(att[st.id]);
    if(oldV!==newV)changes[st.id]=(newV===''?null:parseInt(newV,10));
  });
  /* Keep the other shift's saved values in the local copy (only changes are sent to the database). */
  allOf(c).forEach(function(st){if(!shiftOk(st)&&oldAtt[st.id]!=null)att[st.id]=oldAtt[st.id];});
  var row={delivered:d,att:att,by:ui.email,at:new Date().toISOString()},cid=c.id,m=E.m;
  (S.mt[cid]||(S.mt[cid]={}))[m]=row;E.dirty=false;
  run(async function(){chk(await sb.rpc('save_month',{p_class:cid,p_month:m,p_delivered:d,p_changes:changes}));});
  render();toast(blank?'Saved. '+blank+' student'+(blank===1?' is':'s are')+' still blank.':'Saved. '+c.students.length+' students entered.');
}
/* ---------- exams: the registrar creates an exam (e.g. December Test) and opens it; teachers enter marks per register ---------- */
function examById(id){return (S.exams||[]).filter(function(x){return x.id===id;})[0]||null;}
function emOf(cid,eid){return (S.em&&S.em[cid]&&S.em[cid][eid])||null;}
/* Teachers see an open exam only when it is for their level: a BS midterm is not shown to Intermediate-only teachers. */
function examVisible(ex){return !!ex&&(seesAllMonths()||ex.open&&(examRegs(ex).length>0||!myRegs().length));}
/* Teachers submit marks once: after saving, only the registrar or super admin can change them,
   unless the registrar approved the teacher's change request (then the teacher may resubmit once). */
/* Settings → "Lock submitted marks" (app_settings.marks_lock, on by default). Off: teachers can change their marks any time the exam is open. */
function marksLocked(){return S.marksLock!==false;}
function canEditExam(c,ex){return !!ex&&(isMgr()||(ex.open&&isMine(c)&&(!emOf(c.id,ex.id)||!marksLocked()||mcrApproved(c.id,ex.id))));}
/* ---------- requests to change submitted marks ---------- */
function mcrList(cid,eid){return (S.mcr||[]).filter(function(r){return r.class_id===cid&&r.exam_id===eid;});}
function mcrOpen(cid,eid){return mcrList(cid,eid).filter(function(r){return r.status==='pending'||r.status==='approved';})[0]||null;}
function mcrApproved(cid,eid){var r=mcrOpen(cid,eid);return !!r&&r.status==='approved'&&r.requested_by===ui.email;}
function mcrPending(){return (S.mcr||[]).filter(function(r){return r.status==='pending'&&S.classes[r.class_id]&&examById(r.exam_id);});}
/* Date and time of a saved change, in local time, e.g. "5 Dec 2026, 8:37 pm". */
function fmtWhen(iso){
  if(!iso)return '';var d=new Date(iso);if(isNaN(d))return fmtShort(String(iso).slice(0,10));
  return d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})+', '+d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',hour12:true}).toLowerCase();
}
function mcrWhen(iso){return fmtWhen(iso);}
/* Teacher, marks submitted: ask the registrar, or see where the request stands. */
function mcrTeacherBox(c,ex){
  if(ui.noMcr)return '<p class="hint warn noprint" role="status">Marks are submitted. Only the registrar can change them now. You can still print them.</p>';
  var op=mcrOpen(c.id,ex.id),last=mcrList(c.id,ex.id)[0],F=ui.mcrf&&ui.mcrf.key===c.id+'|'+ex.id?ui.mcrf:null;
  if(op&&op.status==='pending')return '<section class="card noprint"><p class="hint warn" role="status" style="margin:0"><b>Change requested.</b> You asked the registrar on '+esc(mcrWhen(op.created_at))+' to change these marks: “'+esc(op.reason)+'”. You can change them once the registrar approves. You can still print them.</p></section>';
  var s='<section class="card noprint">';
  if(last&&last.status==='declined')s+='<p class="hint warn" role="status">The registrar declined your request of '+esc(mcrWhen(last.created_at))+(last.decision_note?': “'+esc(last.decision_note)+'”':'')+'.</p>';
  s+='<p class="hint" style="margin-top:0">Marks are submitted. To change them, ask the registrar. Once approved, you can change and resubmit them one time. You can still print them.</p>';
  if(!F)return s+'<div class="row"><button class="btn small" data-act="mcrform" data-cid="'+esc(c.id)+'" data-eid="'+esc(ex.id)+'">Request a change</button></div></section>';
  return s+'<label class="lbl">What needs to change, and why?<textarea class="field" id="mcrReason" rows="3" maxlength="500" placeholder="e.g. Roll 12 was entered as 3 instead of 33.">'+esc(F.reason)+'</textarea></label>'+
    (F.msg?'<p class="hint warn" role="alert">'+esc(F.msg)+'</p>':'')+
    '<div class="row"><button class="btn primary small" data-act="mcrsend" data-cid="'+esc(c.id)+'" data-eid="'+esc(ex.id)+'"'+(F.busy?' disabled':'')+'>'+(F.busy?'Sending…':'Send request to registrar')+'</button><button class="btn small" data-act="mcrformx">Cancel</button></div></section>';
}
/* Registrar: one pending request, with Approve / Decline. */
function mcrDecideRow(r,withLink){
  var c=S.classes[r.class_id],ex=examById(r.exam_id),D=ui.mcrd||{};
  return '<li style="display:block;padding:10px 0"><b>'+esc(teacherLabel(r.requested_by))+'</b> <span class="hint">'+esc(r.requested_by)+' · '+esc(mcrWhen(r.created_at))+'</span>'+
    (withLink&&c&&ex?'<br><span class="hint">'+esc(ex.name)+' · '+esc(c.subject||'Register')+' · '+esc(secLabel(c.name))+'</span>':'')+
    '<p style="margin:6px 0">“'+esc(r.reason)+'”</p>'+
    '<div class="row" style="gap:6px">'+(withLink&&c&&ex?'<button class="btn small" data-act="notifopen" data-cid="'+esc(r.class_id)+'" data-eid="'+esc(r.exam_id)+'">Open the marks</button>':'')+
    '<button class="btn small primary" data-act="mcrok" data-id="'+esc(r.id)+'"'+(D[r.id]?' disabled':'')+'>Approve</button>'+
    '<button class="btn small danger" data-act="mcrno" data-id="'+esc(r.id)+'"'+(D[r.id]?' disabled':'')+'>Decline</button></div></li>';
}
function mcrMgrCard(list,title,withLink){
  if(!list.length)return '';
  return '<section class="card noprint"><h3 style="margin:0">'+esc(title)+' <span class="chip A">'+list.length+'</span></h3><p class="hint" style="margin:4px 0 0">If you approve, the teacher can change and resubmit the marks once. You will be notified of every mark they change.</p><ul class="list">'+list.map(function(r){return mcrDecideRow(r,withLink);}).join('')+'</ul></section>';
}
async function mcrSend(cid,eid){
  var F=ui.mcrf;if(!F||F.busy)return;var why=String(F.reason||'').trim();
  if(!why){F.msg='Write what needs to change and why.';render();var ta=document.getElementById('mcrReason');if(ta)ta.focus();return;}
  F.busy=true;F.msg='';render();
  var r=await sb.rpc('request_marks_change',{p_class:cid,p_exam:eid,p_reason:why});
  F.busy=false;
  if(r.error){F.msg=r.error.message||'Could not send the request.';return render();}
  S.mcr=[{id:r.data,class_id:cid,exam_id:eid,requested_by:ui.email,reason:why,status:'pending',created_at:new Date().toISOString()}].concat(S.mcr||[]);
  ui.mcrf=null;render();toast('Request sent. You can change the marks once the registrar approves.');
}
async function mcrDecide(id,ok){
  var r=(S.mcr||[]).filter(function(x){return x.id===id;})[0];if(!r||!isMgr())return;
  ui.mcrd=ui.mcrd||{};if(ui.mcrd[id])return;ui.mcrd[id]=1;render();
  var res=await sb.rpc('decide_marks_change',{p_id:id,p_approve:ok,p_note:null});
  delete ui.mcrd[id];
  if(res.error){toast(res.error.message||'Could not save the decision.');return render();}
  r.status=ok?'approved':'declined';r.decided_by=ui.email;r.decided_at=new Date().toISOString();
  render();toast((ok?'Approved. ':'Declined. ')+teacherLabel(r.requested_by)+' has been notified.');
}
/* ---------- papers not on the list: a teacher has an answer sheet whose roll is not in their register.
   They report it (roll, name, marks); the registrar finds the student and, if marked Absent or left
   without marks there, enters the reported marks with one click. Or dismisses the report. ---------- */
function prPending(){return (S.pr||[]).filter(function(r){return r.status==='pending'&&examById(r.exam_id);});}
function prOf(cid,eid){return (S.pr||[]).filter(function(r){return r.class_id===cid&&r.exam_id===eid;});}
function prMk(r){return r.marks==null?'':esc(String(+r.marks))+' / '+esc(String(r.total));}
function prNoMarks(r){return r.marks==null;}
function prStatusChip(r){return r.status==='done'?'<span class="chip P">'+(prNoMarks(r)?'Dealt with':'Marks entered')+'</span>':r.status==='dismissed'?'<span class="chip A">Dismissed</span>':'<span class="chip L">Waiting for the registrar</span>';}
/* Teacher, in the marks page: report a paper, and see what happened to earlier reports for this register. */
function prTeacherCard(c,ex,E,e){
  if(ui.noPr)return '';
  var key=c.id+'|'+ex.id,F=ui.prf&&ui.prf.key===key?ui.prf:null,mine=prOf(c.id,ex.id).filter(function(r){return r.reported_by===ui.email;});
  var tot=eeTotalOk(E)?parseInt(E.total,10):(e?e.total:0);
  var s='<section class="card noprint" id="prCard"><h3 style="margin:0">Answer sheet from another section?</h3>'+
    '<p class="hint" style="margin:4px 0 8px">If a roll number belongs to another section, and its teacher has marked the student absent or not entered marks yet, report it to the registrar. A roll number that is in no section: add it to your own list instead.</p>';
  if(mine.length)s+='<ul class="list" style="margin:0 0 8px">'+mine.map(function(r){var rc=r.resolved_class&&S.classes[r.resolved_class];
    return '<li style="display:block;padding:6px 0"><b class="mono">Roll '+esc(r.roll)+'</b>'+(r.name?' '+esc(r.name):'')+(prNoMarks(r)?' ':' · <span class="mono">'+prMk(r)+'</span> ')+prStatusChip(r)+
      '<br><span class="hint">Reported '+esc(fmtWhen(r.created_at))+(r.status==='done'&&rc?' · entered in '+esc(secLabel(rc.name)):'')+(r.status==='dismissed'&&r.resolved_note?' · registrar: “'+esc(r.resolved_note)+'”':'')+'</span></li>';}).join('')+'</ul>';
  if(!F)return s+'<div class="row"><button class="btn small" data-act="prform" data-cid="'+esc(c.id)+'" data-eid="'+esc(ex.id)+'">Report an answer sheet from another section</button></div></section>';
  return s+'<div class="row" style="align-items:flex-end">'+
    '<label class="lbl" style="flex:0 1 120px">Roll no.<input class="field mono" id="prRoll" maxlength="30" autocomplete="off" value="'+esc(F.roll)+'"></label>'+
    '<label class="lbl" style="flex:1 1 180px">Student name <span class="hint">(optional)</span><input class="field" id="prName" maxlength="100" autocomplete="off" dir="auto" value="'+esc(F.name)+'"></label></div>'+
    '<label class="lbl">Note for the registrar <span class="hint">(optional)</span><input class="field" id="prNote" maxlength="500" autocomplete="off" placeholder="e.g. Sat the paper with my section" value="'+esc(F.note)+'"></label>'+
    (F.msg?'<p class="hint warn" role="alert">'+esc(F.msg)+'</p>':'')+
    '<div class="row"><button class="btn primary small" data-act="prsend" data-cid="'+esc(c.id)+'" data-eid="'+esc(ex.id)+'"'+(F.busy?' disabled':'')+'>'+(F.busy?'Sending…':'Send to registrar')+'</button><button class="btn small" data-act="prformx">Cancel</button></div></section>';
}
function prOpenForm(cid,eid,roll){
  ui.prf={key:cid+'|'+eid,roll:roll||'',name:'',marks:'',note:'',msg:'',busy:false};render();
  var el=document.getElementById(roll?'prName':'prRoll');if(el){el.scrollIntoView({block:'center'});el.focus();}
}
async function prSend(cid,eid){
  var F=ui.prf,E=ui.ee,c=S.classes[cid];if(!F||F.busy||!c)return;
  var roll=String(F.roll||'').trim(),nm=String(F.name||'').trim();
  var bad=!roll?['Enter the roll number.','prRoll']:
    allOf(c).some(function(s){return rkey(s.roll)===rkey(roll);})?['Roll '+roll+' is already in this list. Enter its marks in the list instead.','prRoll']:null;
  if(bad){F.msg=bad[0];render();var fe=document.getElementById(bad[1]);if(fe)fe.focus();return;}
  F.busy=true;F.msg='';render();
  var r=await sb.rpc('report_paper',{p_class:cid,p_exam:eid,p_roll:roll,p_name:nm||null,p_marks:null,p_total:null,p_note:F.note||null});
  F.busy=false;
  if(r.error){F.msg=r.error.message||'Could not send the report.';return render();}
  S.pr=[{id:r.data,class_id:cid,exam_id:eid,roll:roll,name:nm||null,marks:null,total:null,note:String(F.note||'').trim()||null,reported_by:ui.email,status:'pending',created_at:new Date().toISOString()}].concat(S.pr||[]);
  ui.prf=null;render();toast('Roll '+roll+' reported to the registrar.');
}
/* Where the reported roll is: registers of the same subject that have a student with that roll, the teacher's own first. */
function prMatches(r){
  var c0=S.classes[r.class_id],k=rkey(r.roll),out=[];if(!c0)return out;
  allReportClasses().forEach(function(c){if(noMarks(c)||subjKey(c.subject)!==subjKey(c0.subject))return;
    allOf(c).forEach(function(st){if(rkey(st.roll)===k)out.push({c:c,st:st});});});
  return out.sort(function(a,b){return (a.c.id===r.class_id?0:1)-(b.c.id===r.class_id?0:1)||numCmp(a.c.name,b.c.name);});
}
function prMatchRow(r,m){
  var e=emOf(m.c.id,r.exam_id),v=e?e.marks[m.st.id]:null,busy=(ui.prd||{})[r.id];
  var who='<b>'+esc(m.c.name)+'</b> · '+esc(m.st.name||'(no name)')+(m.st.shift?' <span class="hint">('+esc(m.st.shift)+')</span>':'');
  var state,btn='';
  if(!e)state='<span class="hint">No marks entered in this register yet. Once the teacher submits, you can enter it here.</span>';
  else if(e.total!==r.total)state='<span class="hint warn">This register is out of '+e.total+', the paper is out of '+r.total+'. Open the register and enter it yourself.</span>';
  else if(markNum(v)!=null)state='<span class="hint">Already has <b class="mono">'+esc(String(v))+'</b> marks here.</span>';
  else{state='<span class="hint">'+(v==='A'?'Marked <b class="short">Absent</b> here.':'No marks here yet.')+'</span>';
    btn='<button class="btn small primary" data-act="prapply" data-id="'+esc(r.id)+'" data-sid="'+esc(m.st.id)+'"'+(busy?' disabled':'')+'>Enter '+esc(String(+r.marks))+' marks</button>';}
  return '<li style="display:block;padding:6px 0 6px 10px;border-left:3px solid var(--line,#ddd)">'+who+'<br>'+state+
    '<div class="row" style="gap:6px;margin-top:4px">'+btn+(e||S.classes[m.c.id]?'<button class="btn small" data-act="notifopen" data-cid="'+esc(m.c.id)+'" data-eid="'+esc(r.exam_id)+'">Open register</button>':'')+'</div></li>';
}
function prMgrRow(r){
  if(prNoMarks(r))return prMgrRowStudent(r);
  var c=S.classes[r.class_id],ex=examById(r.exam_id),ms=prMatches(r),arm=ui.prArm===r.id,busy=(ui.prd||{})[r.id];
  return '<li style="display:block;padding:10px 0"><b class="mono">Roll '+esc(r.roll)+'</b>'+(r.name?' '+esc(r.name):'')+' · <b class="mono">'+prMk(r)+'</b> marks'+
    '<br><span class="hint">Reported by '+esc(teacherLabel(r.reported_by))+' · '+esc(fmtWhen(r.created_at))+(c&&ex?' · '+esc(ex.name)+' · '+esc(c.subject||'Register')+' · '+esc(secLabel(c.name)):'')+'</span>'+
    (r.note?'<p style="margin:6px 0">“'+esc(r.note)+'”</p>':'')+
    (ms.length?'<ul class="list" style="margin:6px 0">'+ms.map(function(m){return prMatchRow(r,m);}).join('')+'</ul>':
      '<p class="hint warn" style="margin:6px 0">No student with roll '+esc(r.roll)+' is in any '+esc(c&&c.subject||'')+' register. Add the student to the right section on the Sections page, then come back here to enter the marks.</p>')+
    '<div class="row" style="gap:6px">'+prDismissBtn(r,busy)+'</div>'+prDismissBox(r,busy)+'</li>';
}
/* A report without marks (roll, optional name, note): the answer sheet belongs to a student of another section.
   Show where the student is and their marks state there; the registrar sorts it out, then marks it done (the teacher is told). */
function prMgrRowStudent(r){
  var c=S.classes[r.class_id],ex=examById(r.exam_id),arm=ui.prArm===r.id,busy=(ui.prd||{})[r.id],ms=prMatches(r).filter(function(m){return m.c.id!==r.class_id;});
  return '<li style="display:block;padding:10px 0"><b class="mono">Roll '+esc(r.roll)+'</b>'+(r.name?' '+esc(r.name):'')+
    '<br><span class="hint">Reported by '+esc(teacherLabel(r.reported_by))+' · '+esc(fmtWhen(r.created_at))+(c&&ex?' · '+esc(ex.name)+' · '+esc(c.subject||'Register')+' · '+esc(secLabel(c.name)):'')+'</span>'+
    (r.note?'<p style="margin:6px 0">“'+esc(r.note)+'”</p>':'')+
    (ms.length?'<ul class="list" style="margin:6px 0">'+ms.map(function(m){
      var e=emOf(m.c.id,r.exam_id),v=e?e.marks[m.st.id]:null;
      var st=!e||v==null||v===''?'No marks entered there yet.':v==='A'?'Marked <b class="short">Absent</b> there.':'Has <b class="mono">'+esc(String(v))+'</b> marks there.';
      return '<li style="display:block;padding:6px 0 6px 10px;border-left:3px solid var(--line,#ddd)"><b>'+esc(secLabel(m.c.name))+'</b> · '+esc(m.st.name||'(no name)')+(m.st.shift?' <span class="hint">('+esc(m.st.shift)+')</span>':'')+'<br><span class="hint">'+st+'</span>'+
        '<div class="row" style="gap:6px;margin-top:4px"><button class="btn small" data-act="notifopen" data-cid="'+esc(m.c.id)+'" data-eid="'+esc(r.exam_id)+'">Open register</button></div></li>';}).join('')+'</ul>':
      '<p class="hint warn" style="margin:6px 0">No other '+esc(c&&c.subject||'')+' register has roll '+esc(r.roll)+'.</p>')+
    '<div class="row" style="gap:6px;margin-top:4px"><button class="btn small primary" data-act="praddst" data-id="'+esc(r.id)+'"'+(busy?' disabled':'')+'>Mark as done</button>'+
    prDismissBtn(r,busy)+'</div>'+prDismissBox(r,busy)+'</li>';
}
async function prAddStudent(id){
  var r=(S.pr||[]).filter(function(x){return x.id===id;})[0];if(!r||!isMgr())return;
  ui.prd=ui.prd||{};if(ui.prd[id])return;ui.prd[id]=1;render();
  var q=await sb.rpc('close_roll_report',{p_id:id});
  delete ui.prd[id];
  if(q.error){toast(q.error.message||'Could not close the report.');return render();}
  r.status='done';r.resolved_by=ui.email;r.resolved_at=new Date().toISOString();
  render();toast('Marked as done. '+teacherLabel(r.reported_by)+' has been told.');
}
function prMgrCard(list,title){
  if(ui.noPr||!list.length)return '';
  return '<section class="card noprint"><h3 style="margin:0">'+esc(title)+' <span class="chip A">'+list.length+'</span></h3><p class="hint" style="margin:4px 0 0">A teacher has an answer sheet whose roll number belongs to another section, where the student is Absent or has no marks. Sort it out with that section&#39;s teacher, then mark it done, or dismiss it. The teacher is told either way.</p><ul class="list">'+list.map(prMgrRow).join('')+'</ul></section>';
}
async function prApply(id,sid){
  var r=(S.pr||[]).filter(function(x){return x.id===id;})[0];if(!r||!isMgr())return;
  ui.prd=ui.prd||{};if(ui.prd[id])return;ui.prd[id]=1;render();
  var res=await sb.rpc('apply_paper_report',{p_id:id,p_student:sid});
  delete ui.prd[id];
  if(res.error){toast(res.error.message||'Could not enter the marks.');return render();}
  var st=null,cid='';allReportClasses().some(function(c){var f=allOf(c).filter(function(s){return s.id===sid;})[0];if(f){st=f;cid=c.id;return true;}});
  var e=cid&&emOf(cid,r.exam_id);if(e)e.marks[sid]=+r.marks;
  if(ui.ee&&ui.ee.cid===cid&&ui.ee.eid===r.exam_id)ui.ee.marks[sid]=String(+r.marks); /* the open marks page shows it too */
  r.status='done';r.resolved_by=ui.email;r.resolved_at=new Date().toISOString();r.resolved_class=cid;
  render();toast('Entered '+(+r.marks)+' / '+r.total+' for roll '+r.roll+(cid?' in '+secLabel(S.classes[cid].name):'')+'. '+teacherLabel(r.reported_by)+' has been told.');
}
/* Dismiss needs a reason, which the teacher sees. */
function prDismissBtn(r,busy){return ui.prArm===r.id?'':'<button class="btn small danger" data-act="prdismiss" data-id="'+esc(r.id)+'"'+(busy?' disabled':'')+'>Dismiss</button>';}
function prDismissBox(r,busy){
  if(ui.prArm!==r.id)return '';
  return '<div class="card" style="margin-top:8px;padding:10px"><label class="lbl">Why are you dismissing it? <span class="hint">The teacher will see this.</span>'+
    '<textarea class="field" id="prReason" rows="2" maxlength="500" placeholder="e.g. Roll number does not match any student; check the answer sheet.">'+esc(ui.prReason||'')+'</textarea></label>'+
    (ui.prReasonMsg?'<p class="hint warn" role="alert">'+esc(ui.prReasonMsg)+'</p>':'')+
    '<div class="row" style="gap:6px"><button class="btn small danger" data-act="prdismissgo" data-id="'+esc(r.id)+'"'+(busy?' disabled':'')+'>'+(busy?'Dismissing…':'Dismiss with this reason')+'</button><button class="btn small" data-act="prdismissx"'+(busy?' disabled':'')+'>Cancel</button></div></div>';
}
async function prDismiss(id){
  var r=(S.pr||[]).filter(function(x){return x.id===id;})[0];if(!r||!isMgr())return;
  if(ui.prArm!==id){ui.prArm=id;ui.prReason='';ui.prReasonMsg='';render();var ta=document.getElementById('prReason');if(ta)ta.focus();return;}
  var why=String(ui.prReason||'').trim();
  if(!why){ui.prReasonMsg='Write the reason, so the teacher knows why.';render();var tb=document.getElementById('prReason');if(tb)tb.focus();return;}
  ui.prd=ui.prd||{};if(ui.prd[id])return;ui.prd[id]=1;ui.prReasonMsg='';render();
  var res=await sb.rpc('dismiss_paper_report',{p_id:id,p_note:why});
  delete ui.prd[id];
  if(res.error){ui.prReasonMsg=res.error.message||'Could not dismiss the report.';return render();}
  ui.prArm=null;ui.prReason='';r.resolved_note=why;
  r.status='dismissed';r.resolved_by=ui.email;r.resolved_at=new Date().toISOString();
  render();toast('Report for roll '+r.roll+' dismissed. '+teacherLabel(r.reported_by)+' has been told.');
}
function visibleExams(){return (S.exams||[]).filter(examVisible);}
function markNum(v){return typeof v==='number'?v:null;}
function exStatus(c,ex){
  var e=emOf(c.id,ex.id),n=c.students.length;
  if(!e)return {state:'none',filled:0,n:n,got:0,max:0};
  var filled=0,got=0,max=0;
  c.students.forEach(function(st){var v=e.marks[st.id];if(v==null||v==='')return;filled++;if(markNum(v)!=null){got+=v;max+=e.total;}});
  return {state:n>0&&filled===n?'done':'part',filled:filled,n:n,got:got,max:max};
}
/* Saved-marks statistics for one register: total, highest / average / lowest, pass / fail / absent, top scorer. */
function exStats(c,ex){
  var e=emOf(c.id,ex.id);if(!e||!c.students.length)return null;
  var pm=passOf(ex),tot=e.total||0,r={total:tot,n:c.students.length,took:0,pass:0,fail:0,abs:0,none:0,sum:0,hi:null,lo:null,top:null,dist:0,vals:[]};
  c.students.forEach(function(st){var v=e.marks[st.id];
    if(v==null||v===''){r.none++;return;}if(v==='A'){r.abs++;return;}
    v=+v;r.took++;r.sum+=v;r.vals.push(v);
    if(r.hi==null||v>r.hi){r.hi=v;r.top=st;}if(r.lo==null||v<r.lo)r.lo=v;
    var pc=tot?v/tot*100:0;if(pc>=pm)r.pass++;else r.fail++;if(pc>=80)r.dist++;});
  r.avg=r.took?r.sum/r.took:null;r.avgPct=r.took&&tot?r.avg/tot*100:null;r.passRate=r.took?r.pass/r.took*100:null;
  var s=r.vals.slice().sort(function(a,b){return a-b;}),m=s.length;r.median=m?(m%2?s[(m-1)/2]:(s[m/2-1]+s[m/2])/2):null;
  return r;
}
function fmtMk(v){return v==null?'–':String(Math.round(v*10)/10);}
/* One line of stats under a subject, plus a pass / fail / absent bar. */
function exStatsLine(c,ex){
  var r=exStats(c,ex);if(!r||!r.took&&!r.abs)return '';
  var bits=['Out of <b>'+r.total+'</b>'];
  if(r.took)bits.push('Highest <b>'+fmtMk(r.hi)+'</b>','Average <b>'+fmtMk(r.avg)+'</b>','Lowest <b>'+fmtMk(r.lo)+'</b>');
  bits.push('<b class="t-yes">'+r.pass+'</b> passed','<b class="short">'+r.fail+'</b> failed','<b>'+r.abs+'</b> absent');
  if(r.passRate!=null)bits.push('pass rate <b>'+pct1(r.passRate)+'</b>');
  return '<span class="exst">'+bits.join(' · ')+'</span>'+
    '<span class="bar exbar" aria-hidden="true"><i class="P" style="flex:'+r.pass+'"></i><i class="A" style="flex:'+r.fail+'"></i><i class="L" style="flex:'+r.abs+'"></i><i class="U" style="flex:'+r.none+'"></i></span>';
}
/* Teacher: all their subjects for one exam, combined (percentages, since totals can differ by subject). */
function exMyOverview(list,ex){
  var a={n:0,took:0,pass:0,fail:0,abs:0,dist:0,pcs:[],best:null,worst:null,subs:0},pm=passOf(ex);
  list.forEach(function(c){var r=exStats(c,ex);if(!r)return;a.subs++;a.n+=r.n;a.took+=r.took;a.pass+=r.pass;a.fail+=r.fail;a.abs+=r.abs;a.dist+=r.dist;
    var e=emOf(c.id,ex.id);c.students.forEach(function(st){var v=e.marks[st.id];if(typeof v==='number'&&r.total)a.pcs.push({pc:v/r.total*100,st:st,c:c,v:v,t:r.total});});
    if(r.avgPct!=null){if(!a.best||r.avgPct>a.best.v)a.best={v:r.avgPct,c:c};if(!a.worst||r.avgPct<a.worst.v)a.worst={v:r.avgPct,c:c};}});
  if(!a.subs)return '';
  var avg=a.pcs.length?a.pcs.reduce(function(s,x){return s+x.pc;},0)/a.pcs.length:null;
  var top=a.pcs.slice().sort(function(x,y){return y.pc-x.pc;})[0],low=a.pcs.slice().sort(function(x,y){return x.pc-y.pc;})[0];
  var secOf=function(c){var sp=splitName(c.name);return (sp.sec||sp.head)+' · '+(c.subject||'');};
  var h='<section class="card result"><h3 style="margin:0 0 4px">Your results in '+esc(ex.name)+'</h3><p class="hint" style="margin:0 0 10px">'+a.subs+' subject'+(a.subs===1?'':'s')+' · '+a.n+' students · pass mark '+pm+'%</p>'+
    '<div class="tally tiles rtiles"><div class="rp"><b>'+a.pass+'</b><small>Passed</small></div><div class="rf"><b>'+a.fail+'</b><small>Failed</small></div><div class="ra"><b>'+a.abs+'</b><small>Absent</small></div>'+
    '<div><b>'+pct1(a.took?a.pass/a.took*100:null)+'</b><small>Pass rate</small></div><div><b>'+pct1(avg)+'</b><small>Average</small></div><div><b>'+a.dist+'</b><small>80% or more</small></div></div>';
  var notes=[];
  if(top)notes.push('Highest: <b>'+esc(top.st.name||top.st.roll)+'</b> (roll '+esc(top.st.roll)+', '+esc(secOf(top.c))+') with '+fmtMk(top.v)+'/'+top.t+' · '+pct1(top.pc));
  if(low)notes.push('Lowest: <b>'+esc(low.st.name||low.st.roll)+'</b> (roll '+esc(low.st.roll)+', '+esc(secOf(low.c))+') with '+fmtMk(low.v)+'/'+low.t+' · '+pct1(low.pc));
  if(a.best&&a.worst&&a.best.c!==a.worst.c)notes.push('Best section: <b>'+esc(secOf(a.best.c))+'</b> (average '+pct1(a.best.v)+') · lowest: <b>'+esc(secOf(a.worst.c))+'</b> ('+pct1(a.worst.v)+')');
  return h+(notes.length?'<ul class="hint exnotes">'+notes.map(function(n){return '<li>'+n+'</li>';}).join('')+'</ul>':'')+'</section>';
}
function exChip(c,ex){
  var st=exStatus(c,ex);
  if(!st.n)return '<span class="chip">No students</span>';
  if(st.state==='none')return '<span class="chip pending"><span class="pdot" aria-hidden="true"></span>Not entered</span>';
  if(st.state==='part')return '<span class="chip L">'+st.filled+'/'+st.n+'</span>';
  return '<span class="chip P">Avg '+pctText(st.max?st.got/st.max*100:null)+'</span>';
}
function exProgress(list,ex){
  var done=list.filter(function(c){return exStatus(c,ex).state==='done';}).length,all=list.length;
  return '<span class="prog"><span class="'+(all&&done===all?'t-yes':'t-no')+'">'+done+'/'+all+' entered</span><span class="bar"><i class="P" style="flex:'+done+'"></i><i class="U" style="flex:'+(all-done)+'"></i></span></span>';
}
function examMissing(mgr){
  return '<section class="empty"><h2>'+(mgr?'Exams are not available yet':'No exam is open yet')+'</h2><p class="muted">'+(mgr?'Exams need a one-time database update (exams.sql). Please check again shortly.':'The registrar opens an exam when its marks are due.')+'</p></section>';
}
/* Teacher: has every subject of theirs (with students) been fully submitted for this exam? */
function myExamDone(ex){
  var regs=examRegs(ex).filter(function(c){return c.students.length;});
  return regs.length>0&&regs.every(function(c){return exStatus(c,ex).state==='done';});
}
function examBtnLabel(ex,mgr){
  if(mgr)return 'Enter marks';
  if(!ex.open)return 'View';
  if(myExamDone(ex))return marksLocked()?'View marks':'View or change marks';
  return 'Enter marks';
}
function viewExams(){
  var mgr=isMgr(),h=topbar('Exams',mgr?'Create exams and open them for teachers':'Exams open for marks',false),wait=loadingBody();
  if(wait)return h+wait;
  if(ui.noExams)return h+examMissing(mgr);
  /* Intermediate and BS tabs: each shows only its own exams, and the add form adds to the open tab.
     Teachers get the tabs only when they have open exams of both levels. */
  var all=visibleExams(),F=ui.exf||(ui.exf={name:'',open:true,del:''}),cnt={inter:0,bs:0};
  all.forEach(function(x){cnt[exLevel(x)]++;});
  var tabs=seesAllMonths()||(cnt.inter>0&&cnt.bs>0),
    lv=ui.exLv==='bs'||ui.exLv==='inter'?ui.exLv:(!tabs&&all.length?exLevel(all[0]):yearLevel(ui.cFilter||'')),
    list=tabs?all.filter(function(x){return exLevel(x)===lv;}):all;
  F.level=lv;
  h+='<div class="stack'+(ui.paneAnim==='exams'?' pane-in':'')+'">';if(ui.paneAnim==='exams')ui.paneAnim='';
  if(tabs)h+='<div class="seg" role="group" aria-label="Exams for">'+[['inter','Intermediate'],['bs','BS']].map(function(o){return '<button type="button" data-act="exlevel" data-v="'+o[0]+'" aria-pressed="'+(lv===o[0])+'">'+o[1]+' ('+cnt[o[0]]+')</button>';}).join('')+'</div>';
  if(mgr&&!ui.noMcr)h+=mcrMgrCard(mcrPending(),'Requests to change submitted marks',true);
  if(mgr)h+=prMgrCard(prPending(),'Papers not on a teacher’s list');
  if(mgr)h+='<section class="card"><h3>'+(lv==='bs'?'Add a BS exam':'Add an Intermediate exam')+'</h3>'+
    '<p class="hint" style="margin-top:0">For '+(lv==='bs'?'1st, 3rd, 5th and 7th Semester':'First and Second Year')+' classes only.</p>'+
    '<div class="row" style="align-items:flex-end">'+
    '<label class="lbl" style="flex:2;min-width:180px">Exam name<input class="field" id="exName" maxlength="100" placeholder="'+(lv==='bs'?'Midterm Exam':'December Test')+'" value="'+esc(F.name)+'" autocomplete="off"></label>'+
    '<label class="lbl" style="flex:0 1 130px">Pass mark %<input class="field mono" id="exPass" type="number" inputmode="decimal" min="0" max="100" step="0.5" value="'+esc(F.pass==null?'33':F.pass)+'"></label>'+
    '<button class="btn primary" data-act="exadd">Add exam</button></div>'+
    '<label class="chk"><input type="checkbox" id="exOpen"'+(F.open?' checked':'')+'><span>Open for teachers straight away</span></label>'+
    '<p class="hint">Each teacher enters the total marks for their own subject when entering marks.</p></section>';
  var lvName=tabs?LEVEL_LABEL[lv]+' ':'';
  if(!list.length)return h+'<section class="empty"><h2>'+(mgr?'No '+lvName+'exams yet':'No '+lvName+'exam is open yet')+'</h2><p class="muted">'+(mgr?'Add the first one above, for example '+(lv==='bs'?'Midterm Exam':'December Test')+'.':'The registrar opens an exam when its marks are due. It then appears here.')+'</p></section></div>';
  h+='<ul class="classes">'+list.map(function(ex){
    var armed=F.del===ex.id,n=examEntries(ex.id),regs=examRegs(ex);
    return '<li class="card"><button class="tog" data-act="exopen" data-id="'+esc(ex.id)+'"><span><h2 style="margin:0">'+esc(ex.name)+' <span class="chip lvchip'+(exLevel(ex)==='bs'?' bs':'')+'">'+LEVEL_LABEL[exLevel(ex)]+'</span></h2><span class="hint">Pass mark '+ex.pass+'%'+(seesAllMonths()?' · '+(ex.open?'<b class="done">Open to teachers</b>':'Closed for teachers'):'')+'</span>'+exProgress(regs,ex)+'</span></button>'+
      '<div class="row" style="gap:6px;margin-top:10px">'+
      (mgr?'<button class="btn small'+(ex.open?'':' primary')+'" data-act="extog" data-id="'+esc(ex.id)+'">'+(ex.open?'Close for teachers':'Open for teachers')+'</button>':'')+
      '<button class="btn small" data-act="exopen" data-id="'+esc(ex.id)+'">'+examBtnLabel(ex,mgr)+'</button>'+
      (ui.admin?'<button class="btn small" data-act="exrep" data-id="'+esc(ex.id)+'">Exam report</button>':'')+'<button class="btn small" data-act="exxl" data-id="'+esc(ex.id)+'">'+(ui.admin?'Download Excel':'Download my marks (Excel)')+'</button>'+
      (mgr?'<button class="btn small" data-act="expass" data-id="'+esc(ex.id)+'">Pass mark</button>':'')+
      (mgr?'<button class="btn small danger'+(armed?' armed':'')+'" data-act="exdel" data-id="'+esc(ex.id)+'">'+(armed?(n?'Tap again: delete exam and '+n+' entr'+(n===1?'y':'ies'):'Tap again to delete'):'Delete')+'</button>':'')+
      '</div>'+(mgr&&F.pe===ex.id?'<div class="row" style="align-items:flex-end;margin-top:10px"><label class="lbl" style="flex:0 1 160px">Pass mark %<input class="field mono" id="exPassEdit" type="number" inputmode="decimal" min="0" max="100" step="0.5" value="'+esc(F.peVal)+'"></label><button class="btn small primary" data-act="expasssave" data-id="'+esc(ex.id)+'">Save</button><button class="btn small" data-act="expasscancel">Cancel</button></div>':'')+'</li>';
  }).join('')+'</ul></div>';
  return h;
}
function parsePass(v){var s2=String(v==null?'':v).trim();if(!/^\d+(\.\d{1,2})?$/.test(s2))return null;var n=parseFloat(s2);return n>=0&&n<=100?n:null;}
function savePass(id){
  var ex=examById(id),F=ui.exf;if(!isMgr()||!ex||!F)return;var pm=parsePass(F.peVal);
  if(pm==null){toast('Pass mark must be a number from 0 to 100.');return;}
  ex.pass=pm;F.pe='';
  run(async function(){chk(await sb.from('exams').update({pass_pct:pm,updated_by:ui.email,updated_at:new Date().toISOString()}).eq('id',ex.id));});
  render();toast(ex.name+': pass mark is now '+pm+'%.');
}
function examEntries(eid){var n=0;Object.keys(S.em||{}).forEach(function(cid){if(S.em[cid][eid])n++;});return n;}
function addExam(){
  if(!isMgr())return;var F=ui.exf,name=String(F.name||'').trim().replace(/\s+/g,' ');
  if(!name){toast('Enter the exam name, for example December Test.');var ni=document.getElementById('exName');if(ni)ni.focus();return;}
  var lv=F.level==='bs'?'bs':'inter',lvTxt=LEVEL_LABEL[lv];
  if((S.exams||[]).some(function(x){return exLevel(x)===lv&&x.name.toLowerCase()===name.toLowerCase();})){toast(lvTxt+' already has '+name+'.');return;}
  var pm=parsePass(F.pass==null?'33':F.pass);if(pm==null){toast('Pass mark must be a number from 0 to 100.');var pi=document.getElementById('exPass');if(pi)pi.focus();return;}
  var ex={id:newId(),name:name.slice(0,100),pass:pm,open:!!F.open,created:new Date().toISOString(),level:lv};
  S.exams=(S.exams||[]).concat([ex]);
  /* level is sent only for BS: Intermediate is the column's default, so this works before bs-semesters.sql too. */
  var row={id:ex.id,name:ex.name,pass_pct:ex.pass,open:ex.open,updated_by:ui.email};if(lv==='bs')row.level='bs';
  run(async function(){chk(await sb.from('exams').insert(row));});
  ui.exf={name:'',pass:F.pass,open:F.open,del:'',level:lv};render();
  toast(ex.name+' ('+lvTxt+') added'+(ex.open?' and open for teachers.':'. Open it when teachers should enter marks.'));
}
function toggleExam(id){
  var ex=examById(id);if(!isMgr()||!ex)return;ex.open=!ex.open;
  run(async function(){chk(await sb.from('exams').update({open:ex.open,updated_by:ui.email,updated_at:new Date().toISOString()}).eq('id',ex.id));});
  render();toast(ex.name+(ex.open?' is open. Teachers can now enter marks.':' is closed. Teachers can no longer see it.'));
}
function deleteExam(id){
  var ex=examById(id);if(!isMgr()||!ex)return;var n=examEntries(id);
  S.exams=S.exams.filter(function(x){return x.id!==id;});Object.keys(S.em||{}).forEach(function(cid){delete S.em[cid][id];});ui.exf.del='';
  run(async function(){chk(await sb.from('exams').delete().eq('id',id));});
  render();toast(ex.name+' deleted'+(n?' with its '+n+' entr'+(n===1?'y':'ies')+'.':'.'));
}
function viewExam(){
  var ex=examById(ui.ex),wait=loadingBody();
  if(!wait&&!examVisible(ex)){ui.view='exams';return viewExams();}
  var h=topbar(ex?ex.name:'Exam',ex?(seesAllMonths()?(ex.open?'Open to teachers':'Closed for teachers'):myExamDone(ex)?'All your marks are submitted':'Enter marks for each of your subjects'):'','exback');
  if(wait)return h+wait;
  /* Only the years of this exam's level: semesters for a BS exam, First / Second Year for an Intermediate one. */
  var all=examRegs(ex),eys=exYears(ex),f=eys.indexOf(ui.cFilter)>=0?ui.cFilter:eys[0],list=seesAllMonths()?all.filter(function(c){return yearOf(c.name)===f;}):all;
  h+='<div class="stack">';
  if(seesAllMonths())h+=yearTabs(f,'cfilter',null,eys);
  if(!list.length)return h+'<section class="empty"><p class="muted">'+(seesAllMonths()?'No '+esc(f)+' classes.':myRegs().length?(examRegs().length?'This exam is for '+LEVEL_LABEL[exLevel(ex)]+' classes. None of your subjects is one.':'Your subjects have no marks. HQ is attendance only.'):'No subjects are assigned to you yet.')+'</p></section></div>';
  h+='<div class="card">'+exProgress(list,ex)+(ui.admin?'<div class="row" style="margin-top:10px"><button class="btn primary" data-act="exrep" data-id="'+esc(ex.id)+'">Exam report</button></div>':'')+'</div>';
  if(seesAllMonths()){
    var mode=ui.exMode||'grid';
    h+=(mode==='teacher'?'':exSummary(list,ex))+'<div class="seg" role="group" aria-label="View">'+[['grid','By class'],['teacher','By teacher'],['list','List']].map(function(o){return '<button data-act="exmode" data-v="'+o[0]+'" aria-pressed="'+(mode===o[0])+'">'+o[1]+'</button>';}).join('')+'</div>';
    if(mode==='grid')return h+exGrid(list,ex)+'</div>';
    if(mode==='teacher')return h+exByTeacher(list,ex)+'</div>';
  }
  var byC={},num=function(a,b){return a.localeCompare(b,undefined,{numeric:true});};
  /* Teachers: one flat list of tiles, each showing its class and section. No collapsible groups. */
  if(!seesAllMonths()){
    var tiles=list.slice().sort(function(a,b){return num(a.name,b.name)||(a.subject||'').localeCompare(b.subject||'');});
    return h+exMyOverview(tiles,ex)+'<div class="card"><ul class="subrows">'+tiles.map(function(c){
      var sp=splitName(c.name);
      return '<li><div class="subrow"><button class="subopen" data-act="eeopen" data-cid="'+esc(c.id)+'"><span style="flex:1;min-width:0"><b>'+esc(sp.head)+'</b>'+(secShow(sp.head,sp.sec)?' · <b>'+esc(secShow(sp.head,sp.sec))+'</b>':'')+'<br><span class="tline">'+esc(c.subject||'Register')+'</span>'+exStatsLine(c,ex)+'</span>'+exChip(c,ex)+'</button></div></li>';
    }).join('')+'</ul></div></div>';
  }
  list.forEach(function(c){var sp=splitName(c.name),g=byC[sp.head]||(byC[sp.head]={});(g[sp.sec]||(g[sp.sec]=[])).push(c);});
  h+=sortHeads(Object.keys(byC)).map(function(hd){
    var g=byC[hd],secs=Object.keys(g).sort(num),regs=[].concat.apply([],secs.map(function(k){return g[k];})),key='ex|'+hd,open=isOpen(key,!seesAllMonths());
    var head='<div class="headrow"><button class="tog" data-act="tog" data-k="'+esc(key)+'" aria-expanded="'+open+'"><span class="chev" aria-hidden="true"></span><span><h2 style="margin:0">'+esc(hd.indexOf(f+' · ')===0&&seesAllMonths()?hd.slice(f.length+3):hd)+'</h2>'+exProgress(regs,ex)+'</span></button></div>';
    if(!open)return '<section class="cgroup">'+head+'</section>';
    return '<section class="cgroup">'+head+'<div class="stack" style="gap:10px">'+secs.map(function(sn){
      return '<div class="card secbox">'+(secShow(hd,sn)?'<h3 style="margin:0 0 8px">'+esc(secShow(hd,sn))+'</h3>':'')+'<ul class="subrows">'+g[sn].sort(function(a,b){return (a.subject||'').localeCompare(b.subject||'');}).map(function(c){
        var tch=currentTeacher(c,todayISO());
        return '<li><div class="subrow"><button class="subopen" data-act="eeopen" data-cid="'+esc(c.id)+'"><span><b>'+esc(c.subject||'Register')+'</b></span>'+exChip(c,ex)+'</button><span class="assign">'+exTeachBtn(tch,'No teacher assigned',c)+'</span></div></li>';
      }).join('')+'</ul></div>';
    }).join('')+'</div></section>';
  }).join('');
  return h+'</div>';
}
/* Registrar views of who has submitted marks: totals, a class grid (sections × subjects) and pending work by teacher. */
function exSummary(list,ex){
  var n={done:0,part:0,none:0};list.forEach(function(c){var s=exStatus(c,ex);if(!s.n)return;n[s.state]++;});
  var all=n.done+n.part+n.none;
  return '<div class="tally tiles"><div><b>'+n.done+'<span class="of">/'+all+'</span></b><small>Submitted</small></div><div><b>'+n.part+'</b><small>Partly entered</small></div><div><b>'+n.none+'</b><small>Not submitted</small></div><div><b>'+(all?Math.round(n.done/all*100):0)+'%</b><small>Complete</small><span class="bar tilebar" title="'+n.done+' submitted, '+(n.part+n.none)+' not done"><i class="P" style="flex:'+n.done+'"></i><i class="L" style="flex:'+n.part+'"></i><i class="A" style="flex:'+n.none+'"></i></span></div></div>';
}
function exCell(c,ex){
  var s=exStatus(c,ex),tch=currentTeacher(c,todayISO());
  var st=!s.n?'<span class="chip">No students</span>':s.state==='done'?'<span class="chip P">✓ Submitted</span>':s.state==='part'?'<span class="chip L">'+s.filled+'/'+s.n+' entered</span>':'<span class="chip A">Not submitted</span>';
  /* Registrar: a small icon at the tile's top right changes the teacher (the "No teacher" line already offers Assign). */
  var re=tch&&isMgr()?'<button type="button" class="greassign noprint" data-act="subtch" data-cid="'+esc(c.id)+'" title="Change teacher for '+esc(c.subject||'this register')+'" aria-label="Change teacher for '+esc(c.subject||'this register')+'"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8 1.3 0 2.4.4 3.3 1"/><path d="M15 13h6m0 0-2.2-2.2M21 13l-2.2 2.2M21 18h-6m0 0 2.2-2.2M15 18l2.2 2.2"/></svg></button>':'';
  return '<div class="gcell"><div class="gtop'+(re?' hasre':'')+'"><button class="gopen" data-act="eeopen" data-cid="'+esc(c.id)+'" title="Open '+esc(c.subject||'register')+'">'+st+'</button>'+re+'</div>'+exTeachBtn(tch,'No teacher',c)+'</div>';
}
/* A teacher's name on the exam pages: opens "By teacher" showing only that teacher, so all their registers can be reviewed. */
function exTeachBtn(tch,none,c){
  /* No teacher: the registrar can assign one right here (same menu as on the section cards). */
  if(!tch&&c&&isMgr())return '<button type="button" class="tline t-no tlink" data-act="subtch" data-cid="'+esc(c.id)+'" aria-haspopup="dialog" title="Assign a teacher to '+esc(c.subject||'this register')+'">'+esc(none)+' · <u>Assign a teacher</u></button>';
  if(!tch)return '<span class="tline t-no">'+esc(none)+'</span>';
  return '<button type="button" class="tline t-yes tlink" data-act="exteach" data-v="'+esc(tch)+'" title="See all of '+esc(teacherLabel(tch))+'’s registers for this exam">'+esc(teacherLabel(tch))+'</button>';
}
function exGrid(list,ex){
  var heads={},order=[];
  list.forEach(function(c){var sp=splitName(c.name);if(!heads[sp.head]){heads[sp.head]={secs:{},subs:[],codes:{}};order.push(sp.head);}var H=heads[sp.head];if(c.code&&!H.codes[subjKey(c.subject)])H.codes[subjKey(c.subject)]=c.code;
    (H.secs[sp.sec]||(H.secs[sp.sec]={}))[subjKey(c.subject)]=c;if(!H.subs.some(function(x){return subjKey(x)===subjKey(c.subject);}))H.subs.push(c.subject||'Register');});
  return sortHeads(order).map(function(hd){
    var H=heads[hd],secs=Object.keys(H.secs).sort(numCmp),regs=[];secs.forEach(function(s){Object.keys(H.secs[s]).forEach(function(k){regs.push(H.secs[s][k]);});});
    var f=yearOf(hd),title=hd.indexOf(f+' · ')===0?hd.slice(f.length+3):hd;
    return '<section class="card"><div class="row" style="justify-content:space-between;align-items:baseline"><h2 style="margin:0">'+esc(title)+'</h2>'+exProgress(regs,ex)+'</div>'+
      '<div class="tbl-wrap" style="margin-top:10px"><table class="grid"><thead><tr><th>Section</th>'+H.subs.map(function(s){var cd=H.codes[subjKey(s)];return '<th>'+(cd?'<span class="ccode">'+esc(cd)+'</span><br>':'')+esc(s)+'</th>';}).join('')+'</tr></thead><tbody>'+
      secs.map(function(sn){return '<tr><th scope="row">'+esc(secShow(hd,sn)||(yearLevel(yearOf(hd))==='bs'?(/\(Evening\)$/.test(sn||'')?'Evening':'Morning'):sn&&secs.length>1?sn:'All'))+'</th>'+H.subs.map(function(s){var c=H.secs[sn][subjKey(s)];return '<td>'+(c?exCell(c,ex):'<span class="muted">—</span>')+'</td>';}).join('')+'</tr>';}).join('')+
      '</tbody></table></div></section>';
  }).join('');
}
function exByTeacher(list,ex){
  /* Every teacher with registers due for this exam: how many are due, done and left. Pending teachers first, then those who have submitted all. */
  var by={},keys=[];
  list.forEach(function(c){var s=exStatus(c,ex);if(!s.n)return;var t=currentTeacher(c,todayISO())||'';if(!by[t]){by[t]=[];keys.push(t);}by[t].push({c:c,s:s});});
  if(!keys.length)return '<section class="empty"><h2>No registers due</h2><p class="muted">No subjects with students for '+esc(ex.name)+'.</p></section>';
  var left=function(t){return by[t].filter(function(x){return x.s.state!=='done';}).length;};
  var byName=function(a,b){if(!a)return 1;if(!b)return -1;return teacherLabel(a).localeCompare(teacherLabel(b));};
  var pend=keys.filter(function(t){return left(t)>0;}).sort(byName),done=keys.filter(function(t){return left(t)===0;}).sort(byName);
  var due=0,fin=0;keys.forEach(function(t){due+=by[t].length;fin+=by[t].length-left(t);});
  var named=function(a){return a.filter(Boolean).length;},pl=function(n,w){return n+' '+w+(n===1?'':'s');};
  var teacher=function(t){
    var n=by[t].length,l=left(t);
    var tq=((t?teacherLabel(t):'No teacher assigned')+' '+t).toLowerCase();
    return '<li class="tq-item" data-tq="'+esc(tq)+'"'+(tqMatch(tq)?'':' hidden')+' style="display:block;padding:12px 14px"><div class="row" style="justify-content:space-between;align-items:baseline;gap:8px 16px;flex-wrap:wrap;margin-bottom:4px"><span><b class="'+(t?'':'short')+'">'+(t?esc(teacherLabel(t)):'No teacher assigned')+'</b>'+(t?' <span class="hint">'+esc(t)+'</span>':'')+'</span>'+
      '<span class="hint tqcounts"><span><b>'+n+'</b> due</span><span class="cnt-done"><b>'+(n-l)+'</b> done</span><span class="cnt-left'+(l?'':' zero')+'"><b>'+l+'</b> left</span></span></div>'+exProgress(by[t].map(function(x){return x.c;}),ex)+
      (t&&l?waRemind(t,by[t].filter(function(x){return x.s.state!=='done';}),ex):'')+
      '<ul class="subrows" style="margin-top:6px">'+by[t].sort(function(a,b){return numCmp(a.c.name,b.c.name);}).map(function(x){
        return '<li><div class="subrow"><button class="subopen s-'+x.s.state+'" data-act="eeopen" data-cid="'+esc(x.c.id)+'"><span><b>'+esc(x.c.subject||'Register')+'</b><br><span class="hint">'+esc(shiftSecLabel(x.c.name))+'</span></span>'+(x.s.state==='done'?'<span class="chip P">✓ Submitted</span>':x.s.state==='part'?'<span class="chip L">'+x.s.filled+'/'+x.s.n+' entered</span>':'<span class="chip A">Not submitted</span>')+'</button>'+(t&&x.s.state!=='done'?waIcon(t,x,ex):'')+'</div></li>';
      }).join('')+'</ul></li>';
  };
  /* The tiles filter the list: all teachers, only those who have submitted every register, or only those with registers left. */
  var tf=ui.exTF||'all';
  var none=function(a){return '<p class="muted tq-none"'+(a.some(function(t){return tqMatch(((t?teacherLabel(t):'No teacher assigned')+' '+t).toLowerCase());})?' hidden':'')+'>No teacher matches that name.</p>';};
  var tile=function(v,cls,n,label,sub){return '<button class="'+cls+'" data-act="extf" data-v="'+v+'" aria-pressed="'+(tf===v)+'"><b>'+n+'</b><small>'+label+'</small><span class="hint">'+sub+'</span></button>';};
  var pendSec=pend.length?'<section class="card"><h3>Still to submit</h3><p class="hint">'+pl(named(pend),'teacher')+' with '+pl(due-fin,'register')+' left.</p>'+none(pend)+'<ul class="list">'+pend.map(teacher).join('')+'</ul></section>':'<section class="empty"><h2>Everyone has submitted</h2><p class="muted">All subjects with students have marks entered for '+esc(ex.name)+'.</p></section>';
  var doneSec=done.length?'<section class="card"><h3>All submitted</h3><p class="hint">'+pl(named(done),'teacher')+' have entered marks for every register.</p>'+none(done)+'<ul class="list">'+done.map(teacher).join('')+'</ul></section>':'<section class="empty"><h2>No teacher has finished yet</h2><p class="muted">Nobody has entered marks for all of their registers for '+esc(ex.name)+'.</p></section>';
  return '<label class="tqsearch"><span class="sr-only">Filter by teacher name</span><input class="field" type="search" id="exTQ" value="'+esc(ui.exTQ||'')+'" placeholder="Filter by teacher name or email…" autocomplete="off" spellcheck="false"></label>'+
    '<div class="tally tiles tfilter">'+tile('all','',named(keys),'All teachers',pl(due,'register')+' due<span class="bar tilebar"><i class="P" style="flex:'+fin+'"></i><i class="A" style="flex:'+(due-fin)+'"></i></span>')+tile('done','P',named(done),'Done',fin+' of '+due+' registers')+tile('left','A',named(pend),'Left',pl(due-fin,'register')+' left')+'</div>'+
    (tf==='done'?doneSec:tf==='left'?pendSec:pendSec+(done.length?doneSec:''));
}
/* WhatsApp reminder about unsubmitted marks. Opens WhatsApp (app or web) on the registrar's device with the message
   typed in; the registrar presses Send. Pakistani numbers like 03001234567 become 923001234567 for wa.me. */
function waNumber(p){
  var d=String(p||'').trim().replace(/[\s-]/g,'');
  if(!d)return '';
  if(d.charAt(0)==='+')d=d.slice(1);else if(d.indexOf('00')===0)d=d.slice(2);else if(d.charAt(0)==='0')d='92'+d.slice(1);
  return /^[0-9]{8,15}$/.test(d)?d:'';
}
function teacherPhone(em){var e=String(em||'').toLowerCase(),r=(ui.tp.list||[]).filter(function(x){return String(x.email||'').toLowerCase()===e;})[0];return r&&r.phone||'';}
/* The wa.me link for a reminder about some of a teacher's registers (left = [{c,s}] not yet submitted). '' without a phone number. */
function waHref(t,left,ex){
  var num=waNumber(teacherPhone(t));if(!num)return '';
  var st=function(x){return x.s.state==='part'?x.s.filled+' of '+x.s.n+' entered, not submitted':'not submitted';};
  var body=left.length===1?'Your '+(left[0].c.subject||'')+' marks for '+shiftSecLabel(left[0].c.name)+' in '+ex.name+' are '+st(left[0])+'.'
    :'Your marks for '+ex.name+' are not complete yet:\n'+left.map(function(x){return '• '+(x.c.subject||'Register')+', '+shiftSecLabel(x.c.name)+': '+st(x);}).join('\n');
  var txt='Assalam o Alaikum '+teacherLabel(t)+',\n\n'+body+'\n\nPlease enter and submit them in Hazri Register: '+appUrl()+'\n\nRegistrar';
  return 'https://wa.me/'+num+'?text='+encodeURIComponent(txt);
}
var WA_ICON='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.4z"/><path d="M9 8.6c.2 2.9 2.6 5.5 5.6 6.1l1.2-1.4-2-1-.9.8a5 5 0 0 1-2.3-2.3l.8-.9-1-2z" fill="currentColor" stroke-width="1"/></svg>';
/* One button for all of a teacher's due registers (shown when more than one is due), or the no-phone note. */
/* Add a teacher's phone right where WhatsApp is unavailable (registrar / super admin). */
function waPhoneBox(t){
  if(!isMgr()||!t)return 'Ask the registrar to add one.';
  if(ui.waPh!==t)return '<button type="button" class="linkbtn" data-act="waphone" data-em="'+esc(t)+'">Add phone number</button>';
  return '<span class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap;align-items:center"><input class="field mono" id="waPhIn" type="tel" inputmode="tel" autocomplete="off" placeholder="03001234567" value="'+esc(ui.waPhVal||'')+'" aria-label="Phone number for '+esc(teacherLabel(t))+'" style="width:170px"'+(ui.waPhBusy?' disabled':'')+'>'+
    '<button type="button" class="btn primary small" data-act="waphsave"'+(ui.waPhBusy?' disabled':'')+'>'+(ui.waPhBusy?'Saving…':'Save')+'</button><button type="button" class="btn small" data-act="waphcancel">Cancel</button>'+
    (ui.waPhMsg?'<span class="warn" role="alert">'+esc(ui.waPhMsg)+'</span>':'')+'</span>';
}
async function saveWaPhone(){
  var em=ui.waPh,v=String(ui.waPhVal||'').trim().replace(/\s+/g,' ');if(!em||ui.waPhBusy||!isMgr())return;
  if(!phoneOk(v)||!waNumber(v)){ui.waPhMsg='Enter a valid number, like 03001234567.';render();var i0=document.getElementById('waPhIn');if(i0)i0.focus();return;}
  ui.waPhBusy=true;ui.waPhMsg='';render();
  var r=await sb.from('teachers').update({phone:v}).ilike('email',em).select('id');
  ui.waPhBusy=false;
  if(r.error||!r.data||!r.data.length){ui.waPhMsg=r.error?(r.error.message||'Could not save.'):'This teacher is not in the teacher list.';render();return;}
  ui.waPh=null;ui.waPhVal='';toast('Saved '+v+' for '+teacherLabel(em)+'. WhatsApp reminders are ready.');
  await loadTeachers();
}
function waRemind(t,left,ex){
  var href=waHref(t,left,ex);
  if(!href)return '<div class="hint noprint waph" style="margin:6px 0 0">No phone number for this teacher, so no WhatsApp reminder. '+waPhoneBox(t)+'</div>';
  if(left.length<2)return '';
  return '<p class="noprint" style="margin:8px 0 0"><a class="btn wa" href="'+href+'" target="_blank" rel="noopener" title="Opens WhatsApp with one reminder about all '+left.length+' registers to '+esc(teacherLabel(t))+' ('+esc(teacherPhone(t))+'). You press Send.">'+WA_ICON+'<span>WhatsApp about all '+left.length+'</span></a></p>';
}
/* WhatsApp icon beside one register that is still due. */
function waIcon(t,x,ex){
  var href=waHref(t,[x],ex),what=(x.c.subject||'Register')+', '+secLabel(x.c.name);
  if(!href)return isMgr()&&t?'<button type="button" class="waicon off noprint" data-act="waphone" data-em="'+esc(t)+'" title="No phone number for '+esc(teacherLabel(t))+'. Click to add one." aria-label="Add a phone number for '+esc(teacherLabel(t))+'">'+WA_ICON+'</button>'
    :'<span class="waicon off noprint" title="No phone number for '+esc(teacherLabel(t))+'." role="img" aria-label="WhatsApp not available: no phone number">'+WA_ICON+'</span>';
  return '<a class="waicon noprint" href="'+href+'" target="_blank" rel="noopener" title="WhatsApp '+esc(teacherLabel(t))+' about '+esc(what)+'" aria-label="Send WhatsApp reminder about '+esc(what)+'">'+WA_ICON+'</a>';
}
/* Teacher-name filter on the exam "By teacher" view: every typed word must appear in the teacher's name or email. */
function tqMatch(hay){var q=String(ui.exTQ||'').trim().toLowerCase();return !q||q.split(/\s+/).every(function(w){return hay.indexOf(w)>=0;});}
function exTQApply(){
  document.querySelectorAll('.tq-item').forEach(function(li){li.hidden=!tqMatch(li.getAttribute('data-tq')||'');});
  document.querySelectorAll('.tq-none').forEach(function(p){var sec=p.closest('section');p.hidden=!sec||!!sec.querySelector('.tq-item:not([hidden])');});
}
function startExamEntry(cid,eid){
  var c=S.classes[cid],ex=examById(eid);if(!c||!examVisible(ex))return;if(noMarks(c)){toast((c.subject||'This subject')+' has no marks; it is attendance only.');return;}var e=emOf(cid,eid),marks={};
  allOf(c).forEach(function(st){var v=e&&e.marks[st.id];marks[st.id]=v==null?'':String(v);}); /* both shifts: switching shift keeps typed marks */
  ui.ee={cid:cid,eid:eid,total:e?String(e.total):'',marks:marks,dirty:false,warned:false};
  ui.view='examentry';window.scrollTo(0,0);render();
}
/* A mark is blank, A (absent), or a number from 0 to the total with up to two decimals. */
function parseMark(raw,tot){
  var s=String(raw==null?'':raw).trim();
  if(s==='')return {blank:true};
  if(/^(a|ab|abs|absent)$/i.test(s))return {v:'A'};
  if(!/^\d+(\.\d{1,2})?$/.test(s))return {err:'Enter marks as a number, or A for absent.'};
  var v=parseFloat(s);if(tot>0&&v>tot)return {err:'More than '+tot};
  return {v:v};
}
function eeCell(E,sid){
  var tot=parseInt(E.total,10),p=parseMark(E.marks[sid],tot);
  if(p.blank)return {t:'–',cls:''};
  if(p.err)return {t:p.err.indexOf('More')===0?p.err:'Number or A',cls:'short'};
  if(p.v==='A')return {t:'Absent',cls:'short'};
  if(!(tot>0))return {t:'–',cls:''};
  var pc=p.v/tot*100;
  var pm=passOf(examById(E.eid));
  return {t:(Math.round(pc*10)/10)+'%'+(pc<pm?' · Fail':''),cls:pc<pm?'short':''};
}
/* Pass mark for exams, as a % of the subject's total marks. */
var PASS_PCT=33;
function passOf(ex){return ex&&ex.pass!=null?ex.pass:PASS_PCT;}
/* Result of one saved subject: passed / failed / absent / not entered. */
function exResult(c,e,pm){
  if(pm==null)pm=PASS_PCT;
  var r={n:c.students.length,pass:0,fail:0,abs:0,none:0,got:0,k:0,total:e?e.total:0};
  c.students.forEach(function(st){var v=e?e.marks[st.id]:null;
    if(v==null||v===''){r.none++;return;}if(v==='A'){r.abs++;return;}
    var pc=v/e.total*100;r.got+=pc;r.k++;if(pc>=pm)r.pass++;else r.fail++;});
  r.avg=r.k?r.got/r.k:null;r.passPct=r.k?r.pass/r.k*100:null;return r;
}
function exResultCard(c,e,ex){
  var pm=passOf(ex),r=exResult(c,e,pm);
  return '<section class="card result" id="eeResult" tabindex="-1"><h3 style="margin:0 0 4px">Saved result</h3>'+
    '<p class="hint" style="margin:0 0 10px">Out of '+r.total+' marks · pass mark '+pm+'%'+(e.by?' · saved by '+esc(teacherLabel(e.by))+(e.at?' on '+esc(fmtWhen(e.at)):''):'')+'</p>'+
    '<div class="tally tiles rtiles"><div class="rp"><b>'+r.pass+'</b><small>Passed</small></div><div class="rf"><b>'+r.fail+'</b><small>Failed</small></div><div class="ra"><b>'+r.abs+'</b><small>Absent</small></div><div><b>'+r.none+'</b><small>Not entered</small></div></div>'+
    '<p class="hint" style="margin:10px 0 0">'+r.n+' student'+(r.n===1?'':'s')+(r.k?' · pass rate '+pct1(r.passPct)+' of those who took the test · class average '+pct1(r.avg):'')+'</p></section>';
}
/* Live preview while marks are typed: the same tiles as the saved result, from what is in the form now.
   A mark that cannot be read (more than the total, not a number) counts under "Check". */
function eePreviewStats(c,E,pm){
  var tot=parseInt(E.total,10),ok=tot>0&&tot<=1000,marks={},err=0;
  c.students.forEach(function(st){var p=parseMark(E.marks[st.id],ok?tot:0);if(p.blank)return;if(p.err&&p.v!=='A'){err++;return;}marks[st.id]=p.v;});
  var r=exResult(c,{total:ok?tot:0,marks:marks},pm);
  if(!ok){r.pass=r.fail=0;r.avg=r.passPct=null;r.k=0;}
  r.none-=err;r.err=err;r.ok=ok;return r;
}
function eePreviewInner(c,E,ex){
  var pm=passOf(ex),r=eePreviewStats(c,E,pm),done=r.none===0&&r.err===0&&r.ok;
  return '<h3 style="margin:0 0 4px">Preview</h3>'+
    '<p class="hint" style="margin:0 0 10px">'+(r.ok?'Out of '+r.total+' marks · pass mark '+pm+'%':'Enter the total marks to see passes and fails')+' · updates as you type, not saved yet</p>'+
    '<div class="tally tiles rtiles"><div class="rp"><b>'+r.pass+'</b><small>Passed</small></div><div class="rf"><b>'+r.fail+'</b><small>Failed</small></div><div class="ra"><b>'+r.abs+'</b><small>Absent</small></div>'+
    '<div class="'+(r.none?'rmiss':'')+'"><b>'+r.none+'</b><small>Not marked yet</small></div>'+(r.err?'<div class="rmiss"><b>'+r.err+'</b><small>Check these</small></div>':'')+'</div>'+
    '<p class="hint" style="margin:10px 0 0">'+r.n+' student'+(r.n===1?'':'s')+(r.k?' · pass rate '+pct1(r.passPct)+' of those who took the test · class average '+pct1(r.avg):'')+
    (done?' · <b class="t-yes">Every student is marked.</b>':'')+'</p>'+eeChangeNote(c,E,emOf(c.id,ex.id));
}
/* Changes against the saved result (when re-opening saved marks). Compared after normalising, so "34", "34.0"
   and " 34 " are the same and "a" / "absent" equal a saved Absent. */
function eeNorm(raw){var p=parseMark(raw,0);if(p.blank)return '';if(p.v==='A')return 'A';if(p.err)return '?'+String(raw).trim();return String(+p.v);}
function eeSavedRaw(e,sid){var v=e&&e.marks[sid];return v==null?'':String(v);}
function eeChanged(E,e,sid){return !!e&&eeNorm(E.marks[sid])!==eeNorm(eeSavedRaw(e,sid));}
function eeShow(n){return n===''?'blank':n==='A'?'Absent':n.charAt(0)==='?'?n.slice(1):n;}
function eeWas(e,sid){return 'was '+eeShow(eeNorm(eeSavedRaw(e,sid)));}
function eeChangeNote(c,E,e){
  if(!e)return '';
  var ch=c.students.filter(function(st){return eeChanged(E,e,st.id);}),tch=String(E.total).trim()!==String(e.total);
  var of='the saved result'+(e.at?' ('+(e.by?esc(teacherLabel(e.by))+', ':'')+esc(fmtWhen(e.at))+')':'');
  if(!ch.length&&!tch){
    var L=E.lastSave;
    if(L)return '<p class="hint chgnote saved" style="margin:8px 0 0"><b class="t-yes">✓ Saved'+(L.at?' at '+esc(fmtWhen(L.at)):'')+'.</b> '+
      (L.n||L.tot?'This save changed '+(L.n?L.n+' mark'+(L.n===1?'':'s'):'')+(L.n&&L.tot?' and ':'')+(L.tot?'the total ('+esc(L.tot)+')':'')+(L.shown.length?': '+L.shown.map(esc).join(' · ')+(L.n>8?' · and '+(L.n-8)+' more':''):'')+'.':'Nothing was different from before, so no marks changed.')+'</p>';
    return '<p class="hint chgnote none" style="margin:8px 0 0">All marks here are saved'+(e.by||e.at?' — last saved'+(e.by?' by '+esc(teacherLabel(e.by)):'')+(e.at?' on '+esc(fmtWhen(e.at)):''):'')+'. Change a mark and the difference will show here before you save.</p>';
  }
  var shown=ch.slice(0,8).map(function(st){return 'Roll '+esc(st.roll)+': '+esc(eeShow(eeNorm(eeSavedRaw(e,st.id))))+' → <b>'+esc(eeShow(eeNorm(E.marks[st.id])))+'</b>';});
  return '<p class="hint chgnote" style="margin:8px 0 0"><b>'+(ch.length?ch.length+' mark'+(ch.length===1?'':'s')+' changed':'')+(ch.length&&tch?' and ':'')+(tch?'total changed from '+e.total+' to '+esc(String(E.total).trim()||'blank'):'')+'</b> compared with '+of+
    (shown.length?': '+shown.join(' · ')+(ch.length>8?' · and '+(ch.length-8)+' more (highlighted below)':''):'')+'.</p>';
}
/* Marks can only be typed once a valid total (whole number 1–1000) is entered. */
function eeTotalOk(E){var s=String(E.total==null?'':E.total).trim(),t=parseInt(s,10);return /^\d+$/.test(s)&&t>=1&&t<=1000;}
function eeSummary(c,E){
  var tot=parseInt(E.total,10),filled=0,got=0,k=0,ab=0;
  c.students.forEach(function(st){var p=parseMark(E.marks[st.id],tot);if(p.blank||p.err)return;filled++;if(p.v==='A')ab++;else{got+=p.v;k++;}});
  return filled+' of '+c.students.length+' entered'+(ab?' · '+ab+' absent':'')+(tot>0&&k?' · class average '+pctText(got/(k*tot)*100):'');
}
function viewExamEntry(){
  var E=ui.ee,c=E&&S.classes[E.cid],ex=E&&examById(E.eid);if(!c||!ex){ui.view='exams';ui.ee=null;return viewExams();}
  var ro=!canEditExam(c,ex),e=emOf(c.id,ex.id),mgr=isMgr(),tch=currentTeacher(c,todayISO());
  var h=topbar(c.subject||'Register',c.name+' · '+ex.name,'eeback');
  h+='<div class="stack">';
  h+='<div class="row noprint"><button class="btn" data-act="eeprint">Print marks</button><button class="btn" data-act="exxl" data-id="'+esc(ex.id)+'" title="One sheet per section, with every student&#39;s marks">'+(ui.admin?'Download Excel':'Download my marks (Excel)')+'</button></div>';
  h+='<p class="printonly"><b>'+esc(ex.name)+'</b> · '+esc(dispName(c.name))+' · '+esc(c.subject||'')+(tch?' · Teacher: '+esc(teacherLabel(tch)):'')+'</p>';
  var lock=marksLocked(),tOk=eeTotalOk(E);
  var redo=!mgr&&!!e&&!ro&&lock; /* teacher resubmitting after the registrar approved a change */
  if(ro&&e&&isMine(c)&&ex.open)h+=mcrTeacherBox(c,ex);
  else if(ro)h+='<p class="hint warn noprint" role="status">'+(e&&isMine(c)?'Marks are submitted. Only the registrar can change them now. You can still print them.':ex.open?'This subject is not assigned to you, so you can only view it.':esc(ex.name)+' is closed. Only the registrar can change it.')+'</p>';
  if(redo)h+='<p class="hint warn noprint" role="status"><b>The registrar approved your change request.</b> Change the marks below and resubmit. You can do this once; the marks lock again after you resubmit.</p>';
  if(mgr&&!ui.noMcr){var pr=mcrOpen(c.id,ex.id);if(pr&&pr.status==='pending')h+=mcrMgrCard([pr],'Change request',false);else if(pr&&pr.status==='approved')h+='<p class="hint noprint" role="status">You approved '+esc(teacherLabel(pr.requested_by))+'’s request to change these marks. They have not resubmitted yet.</p>';}
  if(mgr)h+=prMgrCard(prPending().filter(function(r){return r.exam_id===ex.id&&(r.class_id===c.id||prMatches(r).some(function(m){return m.c.id===c.id;}));}),'Papers reported for this register');
  if(!c.students.length)return h+teacherAddBox(c,true)+'</div>';
  if(e)h+=exResultCard(c,e,ex);
  if(!ro)h+='<section class="card result preview noprint" id="eePreview" aria-live="polite">'+eePreviewInner(c,E,ex)+'</section>';
  if(ro){
    h+='<p class="hint">Total marks: <b>'+(e?e.total:'not entered')+'</b></p>';
  }else{
    h+='<section class="card noprint"><div class="row" style="align-items:flex-end"><label class="lbl" style="flex:1;min-width:160px">Total marks for '+esc(c.subject||'this subject')+'<input class="field mono" id="eeTotal" type="number" inputmode="numeric" min="1" max="1000" value="'+esc(E.total)+'"></label></div>'+
      '<p class="hint warn" id="eeNeedTotal" role="status"'+(tOk?' hidden':'')+'><b>Enter the total marks first.</b> The marks boxes unlock once the total is filled in.</p>'+
      (c.students.length===allOf(c).length?'':'<p class="hint"><b>'+esc(shiftWord())+' only:</b> '+c.students.length+' of '+allOf(c).length+' students are shown. Both shifts are saved together, so enter the other shift too (switch it in the menu) before submitting.</p>')+
      '<p class="hint">For a student who did not take the test, press Absent (or type A).</p>'+
      '<div class="row"><button class="btn small" data-act="eeabsall" data-eelock'+(tOk?'':' disabled')+'>Mark all blank students absent</button></div>'+
      '<p class="hint" id="eeSum">'+esc(eeSummary(c,E))+'</p>'+
      (mgr?'':lock?'<p class="hint warn"><b>Check carefully before submitting.</b> Once submitted, you cannot change the marks without the registrar’s approval.</p>':
        '<p class="hint">You can change these marks again later, while '+esc(ex.name)+' is open.</p>')+'</section>';
    h+=qeCard(c,E,tOk);
  }
  if(!mgr&&isMine(c)&&ex.open)h+=prTeacherCard(c,ex,E,e);
  h+=teacherAddBox(c,false);
  h+='<div class="tbl-wrap"><table class="marks mk4"><thead><tr><th>Roll</th><th>Student</th><th>Marks'+(ro&&e?' (out of '+e.total+')':'')+'</th><th>%</th></tr></thead><tbody>'+c.students.map(function(st,i){
    var pc=eeCell(E,st.id),ab=parseMark(E.marks[st.id],0).v==='A',who=esc(st.name||st.roll),val=String(E.marks[st.id]==null?'':E.marks[st.id]);
    var cell=ro?(ab?'<b class="short">Absent</b>':'<span class="mono">'+(val===''?'–':esc(val))+'</span>'):
      '<span class="mkcell">'+(ab?'<span class="field mono abs" aria-hidden="true">Absent</span>':'<input class="field mono" style="width:90px" type="text" inputmode="decimal" autocomplete="off" data-ee="'+esc(st.id)+'" data-i="'+i+'" value="'+esc(val)+'" aria-label="Marks of '+who+'"'+(tOk?'':' disabled title="Enter the total marks first"')+'>')+
      '<button class="btn small'+(ab?' danger armed':'')+'" data-act="eeabs" data-eelock data-sid="'+esc(st.id)+'" aria-pressed="'+ab+'"'+(tOk?'':' disabled')+' aria-label="'+(ab?'Undo absent for ':'Mark absent: ')+who+'">'+(ab?'Undo':'Absent')+'</button></span>';
    var miss=!ro&&E.showMiss&&String(val).trim()==='',chg=!ro&&eeChanged(E,e,st.id),cl=[];
    if(ab)cl.push('ab');else if(miss)cl.push('miss');if(chg)cl.push('chg');
    if(!ro&&e)cell+='<span class="was" id="eew'+i+'"'+(chg?'':' hidden')+'>'+esc(eeWas(e,st.id))+'</span>';
    return '<tr id="eer'+i+'"'+(cl.length?' class="'+cl.join(' ')+'"':'')+'><td>'+rollBtn(c.id,st.roll,'mono')+'</td><td class="nm" dir="auto">'+esc(st.name)+'</td><td>'+cell+'</td><td class="mono" id="eep'+i+'"><b class="'+pc.cls+'">'+esc(pc.t)+'</b></td></tr>';
  }).join('')+'</tbody></table></div>';
  if(!ro)h+='<div class="row noprint"><button class="btn primary'+(E.confirm?' danger armed':'')+'" data-act="eesave">'+(mgr?'Save':!lock?(e?'Save changes':'Submit marks'):E.confirm?(redo?'Tap again to resubmit: marks lock again after':'Tap again to submit: marks cannot be changed after'):(redo?'Resubmit marks':'Submit marks'))+'</button>'+(E.confirm?'<button class="btn" data-act="eecancel">Not yet</button>':'<button class="btn" data-act="eeback">Back</button>')+'</div>';
  h+='<p class="printonly hint">Printed '+esc(fmtLong(todayISO()))+(e&&e.by?' · submitted by '+esc(teacherLabel(e.by)):'')+'</p>';
  return h+'</div>';
}
/* ---------- Quick entry: answer sheets come in any order, so type a roll number, then the marks, then Enter ---------- */
function qeState(E){return E.qe||(E.qe={roll:'',mark:'',log:[],msg:'',bad:false});}
/* The student with this roll in the shown list; {other:true} when the roll is only in the other shift. */
function qeFind(c,roll){
  var k=rkey(String(roll||'').trim());if(!k)return null;
  var st=c.students.filter(function(s){return rkey(s.roll)===k;})[0];if(st)return {st:st};
  return allOf(c).some(function(s){return rkey(s.roll)===k;})?{other:true}:null;
}
function qeLeft(c,E){return c.students.filter(function(s){return String(E.marks[s.id]==null?'':E.marks[s.id]).trim()==='';}).length;}
function qeInfoHtml(c,E){
  var Q=qeState(E),r=String(Q.roll||'').trim(),f=qeFind(c,r);
  if(Q.msg)return '<span class="'+(Q.bad?'warn':'t-yes')+'">'+Q.msg+'</span>';
  if(!r){var n=qeLeft(c,E);return n?'<b>'+n+'</b> student'+(n===1?'':'s')+' still without marks. Type a roll number from the answer sheet.':'<b class="t-yes">Every student has marks.</b> You can still type a roll number to correct one.';}
  if(!f)return '<span class="warn">No student with roll <b>'+esc(r)+'</b> in this register.</span>'+(!isMgr()&&!ui.noPr?' <button class="linkbtn" data-act="prform" data-cid="'+esc(c.id)+'" data-eid="'+esc(E.eid)+'" data-roll="'+esc(r)+'">Report this paper to the registrar</button>':'');
  if(f.other)return '<span class="warn">Roll <b>'+esc(r)+'</b> is in the '+(SHIFT==='Morning'?'evening':'morning')+' shift. Switch the shift in the menu to enter it.</span>';
  var cur=String(E.marks[f.st.id]==null?'':E.marks[f.st.id]).trim();
  return '→ <b>'+esc(f.st.name||'Roll '+f.st.roll)+'</b>'+(cur?' · <span class="warn">already has '+(cur.toUpperCase()==='A'?'Absent':esc(cur))+'</span> (Enter replaces it)':' · no marks yet');
}
/* Open or closed is remembered on this device; closed by default. */
function qeOpen(){try{return localStorage.getItem('gcs-qe')==='1';}catch(e){return false;}}
function qeCard(c,E,tOk){
  var Q=qeState(E),dis=tOk?'':' disabled';
  if(!qeOpen())return '<div class="row noprint"><button class="btn qeopen" data-act="qetoggle" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>Quick entry</button><span class="hint">Answer sheets in random order? Type the roll number, then the marks.</span></div>';
  return '<section class="card qecard noprint" id="qeCard"><div class="row" style="justify-content:space-between;align-items:center;margin:0 0 2px"><h3 style="margin:0">Quick entry <span class="hint" style="font-weight:400">· for answer sheets in any order</span></h3><button class="btn small" data-act="qetoggle" aria-expanded="true">Close</button></div>'+
    '<p class="hint" style="margin:0 0 8px">Type the <b>roll number</b>, press Enter, type the <b>marks</b> (or A for absent), press Enter. The marks go into the list below and the box is ready for the next sheet.</p>'+
    '<div class="row qerow" style="align-items:flex-end"><label class="lbl">Roll no.<input class="field mono qein" id="qeRoll" inputmode="numeric" autocomplete="off" value="'+esc(Q.roll)+'" data-eelock'+dis+'></label>'+
    '<label class="lbl">Marks<input class="field mono qein" id="qeMark" inputmode="decimal" autocomplete="off" placeholder="'+(tOk?'out of '+esc(String(E.total).trim()):'')+'" value="'+esc(Q.mark)+'" data-eelock'+dis+'></label>'+
    '<button class="btn primary" data-act="qeadd" data-eelock'+dis+'>Enter</button></div>'+
    '<p class="hint" id="qeInfo" role="status" aria-live="polite" style="margin:8px 0 0">'+(tOk?qeInfoHtml(c,E):'<span class="warn">Enter the total marks above first.</span>')+'</p>'+
    '<ul class="qelog" id="qeLog"'+(qeLive(Q).length?'':' hidden')+'>'+qeLogItems(Q)+'</ul>'+
    '</section>';
}
/* Recent entries fade out over 15 seconds, then go. The fade keeps going across redraws (negative delay = age). */
var QE_TTL=15000,qeTimer=null;
/* Only the latest entry stays (for 15 s). The one before it fades out smoothly for 0.8 s after a new entry, then goes. */
var QE_OUT=800;
function qeLive(Q){var now=Date.now(),a=Q.log[0];if(!a||now-a.t>=QE_TTL)return [];
  var out=[{x:a,cls:'qenew',age:now-a.t}],b=Q.log[1];if(b&&now-a.t<QE_OUT)out.push({x:b,cls:'qeold',age:now-a.t});return out;}
function qeLogItems(Q){
  return qeLive(Q).map(function(it){var x=it.x,i=Q.log.indexOf(x);
    return '<li class="'+it.cls+'" style="animation-delay:-'+it.age+'ms"><span class="mono">Roll '+esc(x.roll)+'</span> '+esc(x.name||'')+' → <b class="mono">'+(x.val==='A'?'Absent':esc(x.val))+'</b>'+(x.prev!==''&&x.prev!==x.val?' <span class="hint">(was '+(x.prev==='A'?'Absent':esc(x.prev))+')</span>':'')+' <button class="linkbtn" data-act="qeundo" data-i="'+i+'">Undo</button></li>';}).join('');}
/* Every second: drop entries older than 15 s from the list on screen, and clear the "✓ Roll …" line once it is 15 s old. */
function qeTick(){
  var E=ui.ee,Q=E&&E.qe;if(!Q){clearInterval(qeTimer);qeTimer=null;return;}
  var now=Date.now(),ul=document.getElementById('qeLog');
  if(ul){var live=qeLive(Q);if(live.length!==ul.children.length){ul.innerHTML=qeLogItems(Q);ul.hidden=!live.length;}}
  if(Q.msg&&Q.msgAt&&now-Q.msgAt>=QE_TTL){Q.msg='';Q.bad=false;qeRefreshInfo();}
  if(!qeLive(Q).length&&!Q.msg){clearInterval(qeTimer);qeTimer=null;}
}
function qeStartTick(){if(!qeTimer)qeTimer=setInterval(qeTick,250);}
function qeRefreshInfo(){var E=ui.ee,c=E&&S.classes[E.cid],el=document.getElementById('qeInfo');if(c&&el&&eeTotalOk(E))el.innerHTML=qeInfoHtml(c,E);}
function qeFocus(id){var el=document.getElementById(id);if(el){el.focus();try{el.select();}catch(e){}}}
function qeAdd(){
  var E=ui.ee,c=E&&S.classes[E.cid];if(!c)return;var Q=qeState(E);
  if(!eeTotalOk(E)){toast('Enter the total marks first.');qeFocus('eeTotal');return;}
  var f=qeFind(c,Q.roll);
  if(!f||f.other){Q.msg='';qeRefreshInfo();qeFocus('qeRoll');return;}
  var raw=String(Q.mark||'').trim();
  if(!raw){qeFocus('qeMark');return;}
  var tot=parseInt(E.total,10),p=parseMark(raw,tot);
  if(p.err&&p.v!=='A'){Q.msg=esc('Roll '+f.st.roll+': '+(p.err.indexOf('More')===0?'more than the total of '+tot:p.err)+'. Fix the marks and press Enter.');Q.bad=true;render();qeFocus('qeMark');return;}
  var val=p.v==='A'?'A':String(p.v),prev=String(E.marks[f.st.id]==null?'':E.marks[f.st.id]).trim();
  E.marks[f.st.id]=val;E.dirty=true;E.warned=false;
  Q.log.unshift({sid:f.st.id,roll:f.st.roll,name:f.st.name,val:val,prev:prev.toUpperCase()==='A'?'A':prev,t:Date.now()});if(Q.log.length>20)Q.log.length=20;
  Q.msgAt=Date.now();qeStartTick();
  Q.msg='✓ Roll '+esc(f.st.roll)+(f.st.name?' ('+esc(f.st.name)+')':'')+': '+(val==='A'?'Absent':esc(val))+(prev&&prev!==val?' — replaced '+(prev.toUpperCase()==='A'?'Absent':esc(prev)):'')+'. Next roll number…';
  Q.bad=!!(prev&&prev!==val);Q.roll='';Q.mark='';
  render();qeFocus('qeRoll');
  var i=c.students.indexOf(f.st),tr=document.getElementById('eer'+i);if(tr){tr.classList.remove('qeflash');void tr.offsetWidth;tr.classList.add('qeflash');}
}
function qeUndo(i){
  var E=ui.ee;if(!E)return;var Q=qeState(E),x=Q.log[i];if(!x)return;
  E.marks[x.sid]=x.prev;E.dirty=true;Q.log.splice(i,1);Q.msg='Undone: roll '+esc(x.roll)+' is back to '+(x.prev===''?'blank':x.prev==='A'?'Absent':esc(x.prev))+'.';Q.bad=false;
  render();qeFocus('qeRoll');
}
function eeRefresh(){
  var E=ui.ee,c=E&&S.classes[E.cid];if(!c)return;
  var sv=emOf(c.id,E.eid); /* saved result, to mark changed rows */
  c.students.forEach(function(st,i){var el=document.getElementById('eep'+i);if(el){var pc=eeCell(E,st.id);el.innerHTML='<b class="'+pc.cls+'">'+esc(pc.t)+'</b>';}
    var tr=document.getElementById('eer'+i);
    if(E.showMiss&&tr&&!tr.classList.contains('ab'))tr.classList.toggle('miss',String(E.marks[st.id]==null?'':E.marks[st.id]).trim()==='');
    if(sv&&tr){var ch=eeChanged(E,sv,st.id);tr.classList.toggle('chg',ch);var w=document.getElementById('eew'+i);if(w)w.hidden=!ch;}});
  var sm=document.getElementById('eeSum');if(sm)sm.textContent=eeSummary(c,E);
  var pv=document.getElementById('eePreview'),ex=examById(E.eid);if(pv&&ex)pv.innerHTML=eePreviewInner(c,E,ex);
  /* Lock or unlock the marks boxes as the total is typed, without re-rendering (keeps the cursor in the total box). */
  var ok=eeTotalOk(E);
  document.querySelectorAll('[data-ee],[data-eelock]').forEach(function(el){el.disabled=!ok;if(el.hasAttribute('data-ee')){if(ok)el.removeAttribute('title');else el.title='Enter the total marks first';}});
  var nt=document.getElementById('eeNeedTotal');if(nt)nt.hidden=ok;
  var qi=document.getElementById('qeInfo');if(qi){if(ok)qeRefreshInfo();else qi.innerHTML='<span class="warn">Enter the total marks above first.</span>';}
}
function saveExamEntry(){
  var E=ui.ee,c=E&&S.classes[E.cid],ex=E&&examById(E.eid);if(!c||!canEditExam(c,ex))return;
  var tot=parseInt(E.total,10);
  if(isNaN(tot)||String(tot)!==String(E.total).trim()||tot<1||tot>1000){toast('Enter the total marks (1 to 1000).');var el=document.getElementById('eeTotal');if(el)el.focus();return;}
  /* Always the whole register (both shifts), so saving never drops the other shift's marks. */
  var marks={},blank=0,bad='',hidBlank=0;
  allOf(c).forEach(function(st){var p=parseMark(E.marks[st.id],tot);if(p.blank){blank++;if(!shiftOk(st))hidBlank++;return;}if(p.err){bad=bad||'Roll '+st.roll+': '+(p.err.indexOf('More')===0?'marks are more than the total of '+tot+'.':p.err);return;}marks[st.id]=p.v;});
  if(bad){toast(bad);return;}
  /* No one may be left unmarked, whoever saves: every student needs marks or Absent. The blank rows are highlighted. */
  if(blank&&hidBlank===blank){E.confirm=false;toast(blank+' '+(SHIFT==='Morning'?'evening':'morning')+'-shift student'+(blank===1?' has':'s have')+' no marks yet. Switch the shift in the menu to '+(SHIFT==='Morning'?'Evening':'Morning')+' and enter them too. Your marks here are kept.');render();return;}
  if(blank){E.confirm=false;E.showMiss=true;render();toast(blank+' student'+(blank===1?' has':'s have')+' no marks (highlighted). Enter marks or press Absent for every student before '+(isMgr()?'saving':'submitting')+'.');var fb=null;c.students.some(function(st){if(parseMark(E.marks[st.id],tot).blank){fb=document.querySelector('[data-ee="'+st.id+'"]');return true;}});if(fb){fb.scrollIntoView({block:'center'});fb.focus();}return;}
  /* "Tap again" only when submitting locks the marks. */
  if(!isMgr()&&marksLocked()){
    if(!E.confirm){E.confirm=true;render();var sb2=document.querySelector('[data-act="eesave"]');if(sb2)sb2.focus();return;}
  }
  E.confirm=false;
  var row={total:tot,marks:marks,by:ui.email,at:new Date().toISOString()},cid=c.id,eid=ex.id,mgrSave=isMgr(),had=!!emOf(cid,eid);
  var redo=!mgrSave&&had&&marksLocked(),freeEdit=!mgrSave&&had&&!marksLocked();
  var notes=mgrSave?marksChangeNotes(c,ex,emOf(cid,eid),row):[];
  /* What this save changes compared with the marks saved before, shown under the preview after saving. */
  var prevE=emOf(cid,eid),chgSt=prevE?allOf(c).filter(function(st){return eeChanged(E,prevE,st.id);}):[];
  var lastSave=prevE?{at:row.at,n:chgSt.length,tot:String(prevE.total)!==String(tot)?prevE.total+' → '+tot:'',
    shown:chgSt.slice(0,8).map(function(st){return 'Roll '+st.roll+': '+eeShow(eeNorm(eeSavedRaw(prevE,st.id)))+' → '+eeShow(eeNorm(E.marks[st.id]));})}:null;
  /* Wait for the database before telling anyone the marks are saved. If it refuses, nothing changes on screen
     and the typed marks stay in the form so they can be submitted again. */
  if(E.saving)return;E.saving=true;toast('Saving marks…');
  run(async function(){var rec={class_id:cid,exam_id:eid,total:tot,marks:marks,updated_by:ui.email,updated_at:row.at};
    try{
      if(mgrSave)chk(await sb.from('exam_marks').upsert(rec,{onConflict:'class_id,exam_id'}));
      else if(redo)chk(await sb.rpc('resubmit_marks',{p_class:cid,p_exam:eid,p_total:tot,p_marks:marks}));
      else if(freeEdit){
        var ur2=chk(await sb.from('exam_marks').update(rec).eq('class_id',cid).eq('exam_id',eid).select('class_id'));
        if(!ur2.data||!ur2.data.length)throw {message:'the registrar has locked submitted marks. Ask the registrar to change them'};
      }
      else chk(await sb.from('exam_marks').insert(rec));
    }catch(e){
      E.saving=false;console.error(e);render();
      var dup=!redo&&e&&(e.code==='23505'||/duplicate|row-level security/i.test(e.message||''));
      if(redo&&e&&e.code==='P0001'){toast('Not saved: '+e.message);return;}
      toast(dup?'Not saved: marks for this register were already submitted. Ask the registrar to check or correct them.'
               :'Not saved: '+(e&&e.message?e.message:'the connection failed')+'. Your marks are still here; please try again.');
      return;
    }
    E.saving=false;
    S.em=S.em||{};(S.em[cid]||(S.em[cid]={}))[eid]=row;E.dirty=false;E.lastSave=lastSave;
    if(redo){var ur=mcrOpen(cid,eid);if(ur){ur.status='used';ur.used_at=row.at;}}
    if(notes.length&&!ui.noNotif){try{chk(await sb.from('notifications').insert(notes));}catch(ne){console.error(ne);toast('Marks saved, but the teacher could not be notified.');}}
    if(ui.ee!==E)return;
    render();window.scrollTo(0,0);var rc=document.getElementById('eeResult');if(rc)rc.focus({preventScroll:true});
    var rr=exResult(c,row,passOf(ex));toast('Saved'+(lastSave?' ('+(lastSave.n?lastSave.n+' mark'+(lastSave.n===1?'':'s')+' changed':'no marks changed')+')':'')+'. '+rr.pass+' passed, '+rr.fail+' failed, '+rr.abs+' absent'+(rr.none?', '+rr.none+' not entered':'')+'.'+(redo?' The marks are locked again and the registrar has been told what changed.':'')+(notes.length?' '+notes.map(function(n){return teacherLabel(n.recipient);}).join(' and ')+' will be notified of '+notes[0].details.changes.length+' change'+(notes[0].details.changes.length===1?'':'s')+'.':''));
  });
}
/* ---------- notifications: the registrar changed marks a teacher had submitted ---------- */
function marksChangeNotes(c,ex,prev,row){
  if(!prev)return [];
  var changes=[];
  allOf(c).forEach(function(st){var a=prev.marks[st.id],b=row.marks[st.id];a=a==null?'':a;b=b==null?'':b;if(String(a)!==String(b))changes.push({roll:st.roll,name:st.name||'',from:a,to:b});});
  var totCh=prev.total!==row.total;
  if(!changes.length&&!totCh)return [];
  var to={};[prev.by,currentTeacher(c,todayISO())].forEach(function(e){e=String(e||'').trim().toLowerCase();if(e&&e!==ui.email)to[e]=1;});
  var title=ex.name+' · '+(c.subject||'Register')+' · '+secLabel(c.name);
  return Object.keys(to).map(function(r){return {recipient:r,kind:'marks_changed',title:title,created_by:ui.email,
    details:{exam_id:ex.id,exam:ex.name,class_id:c.id,cls:c.name,subject:c.subject||'',changes:changes,total_from:prev.total,total_to:row.total}};});
}
function unreadNotifs(){return (S.notifs||[]).filter(function(n){return !n.read_at;}).length;}
function markVal(v){return v===''||v==null?'blank':v==='A'?'Absent':String(v);}
function viewNotifs(){
  var h=topbar('Notifications',isMgr()?'Marks changed by teachers after your approval':'New subjects, changes to your submitted marks and your change requests',false),wait=loadingBody();
  if(wait)return h+wait;
  var list=S.notifs||[],fresh=ui.notifNew||{};
  if(!list.length)return h+'<section class="empty"><h2>No notifications</h2><p class="muted">When the registrar gives you a subject or changes marks you submitted, you will see it here.</p></section>';
  return h+'<div class="stack">'+list.map(function(n){
    var d=n.details||{},ch=d.changes||[],when=fmtWhen(n.created_at);
    var canOpen=d.class_id&&d.exam_id&&S.classes[d.class_id]&&examById(d.exam_id);
    if(n.kind==='paper_report'&&d.status==='handled')
      return '<section class="card notif'+(fresh[n.id]?' new':'')+'"><div class="row" style="justify-content:space-between;align-items:baseline"><h3 style="margin:0">'+(fresh[n.id]?'<span class="chip A">New</span> ':'')+esc(n.title)+'</h3><span class="hint">'+esc(when)+'</span></div>'+
        '<p style="margin:6px 0"><span class="chip P">Dealt with</span> '+esc(teacherLabel(n.created_by||''))+' has dealt with roll <b class="mono">'+esc(String(d.roll||''))+'</b>'+(d.name?' ('+esc(d.name)+')':'')+', which you reported.</p></section>';
    if(n.kind==='paper_report'&&d.status==='added')
      return '<section class="card notif'+(fresh[n.id]?' new':'')+'"><div class="row" style="justify-content:space-between;align-items:baseline"><h3 style="margin:0">'+(fresh[n.id]?'<span class="chip A">New</span> ':'')+esc(n.title)+'</h3><span class="hint">'+esc(when)+'</span></div>'+
        '<p style="margin:6px 0"><span class="chip P">Added to your list</span> '+esc(teacherLabel(n.created_by||''))+' added roll <b class="mono">'+esc(String(d.roll||''))+'</b>'+(d.name?' ('+esc(d.name)+')':'')+', which you reported. You can now enter their marks.</p>'+
        (canOpen?'<div class="row" style="margin-top:8px"><button class="btn small primary" data-act="notifopen" data-cid="'+esc(d.class_id)+'" data-eid="'+esc(d.exam_id)+'">Enter the marks</button></div>':'')+'</section>';
    if(n.kind==='paper_report'){var pdn=d.status==='done';
      return '<section class="card notif'+(fresh[n.id]?' new':'')+'"><div class="row" style="justify-content:space-between;align-items:baseline"><h3 style="margin:0">'+(fresh[n.id]?'<span class="chip A">New</span> ':'')+esc(n.title)+'</h3><span class="hint">'+esc(when)+'</span></div>'+
        '<p style="margin:6px 0"><span class="chip '+(pdn?'P':'A')+'">'+(pdn?'Marks entered':'Dismissed')+'</span> '+(d.marks==null?'The roll number you reported, ':'The paper you reported, ')+'roll <b class="mono">'+esc(String(d.roll||''))+'</b>'+(d.name?' ('+esc(d.name)+')':'')+(d.marks==null?'':' with <b class="mono">'+esc(String(d.marks))+' / '+esc(String(d.total))+'</b>')+': '+
        (pdn?esc(teacherLabel(n.created_by||''))+' entered these marks'+(d.from==='A'?' in place of Absent':'')+'.':esc(teacherLabel(n.created_by||''))+' dismissed it'+(d.note?': “'+esc(d.note)+'”':'.'))+'</p>'+
        (canOpen?'<div class="row" style="margin-top:8px"><button class="btn small" data-act="notifopen" data-cid="'+esc(d.class_id)+'" data-eid="'+esc(d.exam_id)+'">Open the marks</button></div>':'')+'</section>';}
    if(n.kind==='assigned'){var cids=(d.class_ids||[]).filter(function(id){return S.classes[id];});
      return '<section class="card notif'+(fresh[n.id]?' new':'')+'"><div class="row" style="justify-content:space-between;align-items:baseline"><h3 style="margin:0">'+(fresh[n.id]?'<span class="chip A">New</span> ':'')+esc(n.title)+'</h3><span class="hint">'+esc(when)+'</span></div>'+
        '<p style="margin:6px 0"><span class="chip P">New subject</span> '+esc(teacherLabel(n.created_by||''))+' assigned you <b>'+esc((d.subjects||[]).join(', ')||'a subject')+'</b> in <b>'+esc(d.section||'')+'</b>'+(d.from?', from '+esc(fmtShortY(d.from)):'')+'. You can now enter its attendance and marks.</p>'+
        (cids.length?'<div class="row" style="margin-top:8px">'+cids.map(function(id){return '<button class="btn small primary" data-act="open" data-cid="'+esc(id)+'">Open '+esc(S.classes[id].subject||'register')+'</button>';}).join('')+'</div>':'')+'</section>';}
    if(n.kind==='unassigned')
      return '<section class="card notif'+(fresh[n.id]?' new':'')+'"><div class="row" style="justify-content:space-between;align-items:baseline"><h3 style="margin:0">'+(fresh[n.id]?'<span class="chip A">New</span> ':'')+esc(n.title)+'</h3><span class="hint">'+esc(when)+'</span></div>'+
        '<p style="margin:6px 0"><span class="chip">Reassigned</span> '+esc(teacherLabel(n.created_by||''))+' gave <b>'+esc((d.subjects||[]).join(', ')||'this subject')+'</b> in <b>'+esc(d.section||'')+'</b> to '+esc(d.to_name||d.to||'another teacher')+(d.from?' from '+esc(fmtShortY(d.from)):'')+'. It is no longer on your list.</p></section>';
    if(n.kind==='roll_clash'){var fsec=String(d.from_section||''),msec=String(d.my_section||''),yr=fsec.split(' · ')[0];
      return '<section class="card notif'+(fresh[n.id]?' new':'')+'"><div class="row" style="justify-content:space-between;align-items:baseline"><h3 style="margin:0">'+(fresh[n.id]?'<span class="chip A">New</span> ':'')+esc(n.title)+'</h3><span class="hint">'+esc(when)+'</span></div>'+
        '<p style="margin:6px 0"><b>'+esc(d.by_name||teacherLabel(n.created_by||''))+'</b>'+(d.by_phone?' (<a href="tel:'+esc(d.by_phone)+'">'+esc(d.by_phone)+'</a>)':'')+' tried to add roll <b class="mono">'+esc(String(d.roll||''))+'</b>'+(d.name?' ('+esc(d.name)+')':'')+' to <b>'+esc(fsec.slice(yr.length+3)||fsec)+'</b>'+(d.exam?' while entering '+esc(d.exam)+' marks':'')+' for '+esc(d.subject||'their subject')+'.</p>'+
        '<p class="hint" style="margin:0">This student is in your '+esc(msec.slice(yr.length+3)||msec)+'. A student can be in one section only, so it was not added there. Please contact them to check the roll number.'+(n.created_by?' Email: <a href="mailto:'+esc(n.created_by)+'">'+esc(n.created_by)+'</a>':'')+'</p></section>';}
    if(n.kind==='marks_request'){var okd=d.status==='approved';
      return '<section class="card notif'+(fresh[n.id]?' new':'')+'"><div class="row" style="justify-content:space-between;align-items:baseline"><h3 style="margin:0">'+(fresh[n.id]?'<span class="chip A">New</span> ':'')+esc(n.title)+'</h3><span class="hint">'+esc(when)+'</span></div>'+
        '<p style="margin:6px 0"><span class="chip '+(okd?'P':'A')+'">'+(okd?'Approved':'Declined')+'</span> '+esc(teacherLabel(n.created_by||''))+(okd?' approved your request to change these marks. You can now change and resubmit them once.':' declined your request to change these marks.')+'</p>'+
        (d.reason?'<p class="hint" style="margin:0">Your request: “'+esc(d.reason)+'”</p>':'')+(d.note?'<p class="hint" style="margin:4px 0 0">Registrar’s note: “'+esc(d.note)+'”</p>':'')+
        (canOpen?'<div class="row" style="margin-top:8px"><button class="btn small'+(okd?' primary':'')+'" data-act="notifopen" data-cid="'+esc(d.class_id)+'" data-eid="'+esc(d.exam_id)+'">'+(okd?'Change the marks':'Open the marks')+'</button></div>':'')+'</section>';}
    return '<section class="card notif'+(fresh[n.id]?' new':'')+'"><div class="row" style="justify-content:space-between;align-items:baseline"><h3 style="margin:0">'+(fresh[n.id]?'<span class="chip A">New</span> ':'')+esc(n.title)+'</h3><span class="hint">'+esc(when)+'</span></div>'+
      '<p class="hint" style="margin:4px 0 8px">'+esc(teacherLabel(n.created_by||''))+' changed '+(ch.length?ch.length+' student'+(ch.length===1?'&#39;s marks':'s&#39; marks'):'the marks')+(d.total_from!==d.total_to&&d.total_to?' · total marks '+esc(String(d.total_from))+' → '+esc(String(d.total_to)):'')+'.</p>'+
      (ch.length?'<div class="tbl-wrap"><table><thead><tr><th>Roll</th><th>Student</th><th>Was</th><th>Now</th></tr></thead><tbody>'+ch.map(function(x){return '<tr><td class="mono">'+esc(x.roll)+'</td><td class="nm">'+esc(x.name)+'</td><td class="mono"><s>'+esc(markVal(x.from))+'</s></td><td class="mono"><b>'+esc(markVal(x.to))+'</b></td></tr>';}).join('')+'</tbody></table></div>':'')+
      (d.class_id&&d.exam_id&&S.classes[d.class_id]&&examById(d.exam_id)?'<div class="row" style="margin-top:8px"><button class="btn small" data-act="notifopen" data-cid="'+esc(d.class_id)+'" data-eid="'+esc(d.exam_id)+'">Open the marks</button></div>':'')+'</section>';
  }).join('')+'</div>';
}
/* Opening Notifications marks everything as read; the ones that were unread stay highlighted this time. */
function openNotifs(){
  var now=new Date().toISOString(),fresh={},any=false;
  (S.notifs||[]).forEach(function(n){if(!n.read_at){fresh[n.id]=1;n.read_at=now;any=true;}});
  ui.notifNew=fresh;
  if(any)run(async function(){chk(await sb.from('notifications').update({read_at:now}).eq('recipient',ui.email).is('read_at',null));});
}
/* Teachers only load their own registers. For a report, fetch the student's whole class from
   student_report_data (year + roll) and keep it apart from their own classes (ext). */
function rptKey(y,r){return y+'|'+rkey(r);}
function rptNeeds(year,roll){return !ui.admin&&!!roll&&!(ui.rptLoaded||{})[rptKey(year,roll)];}
function rptLoad(year,roll){
  if(ui.rptBusy)return;ui.rptBusy=true;ui.rptErr='';
  sb.rpc('student_report_data',{p_year:year,p_roll:String(roll).trim()}).then(function(r){
    ui.rptBusy=false;ui.rptLoaded=ui.rptLoaded||{};
    if(r.error){console.error(r.error);ui.rptErr=/student_report_data|PGRST202/.test((r.error.code||'')+' '+(r.error.message||''))?'Student reports are not switched on yet.':'Could not load the report. Check your connection and try again.';render();return;}
    ui.rptLoaded[rptKey(year,roll)]=1;if(r.data&&r.data.found)rptMerge(r.data,year);render();
  },function(e){console.error(e);ui.rptBusy=false;ui.rptErr='Could not load the report. Check your connection and try again.';render();});
}
function rptMerge(d,year){
  var add={};
  (d.classes||[]).forEach(function(c){if(S.classes[c.id])return;add[c.id]=1;
    S.classes[c.id]={id:c.id,name:c.name,subject:c.subject||'',threshold:c.threshold,leaveAsPresent:false,nextIdx:0,students:[],assign:[],createdAt:Date.parse(c.created_at)||0,archived:false,ext:true};});
  (d.students||[]).forEach(function(s){if(add[s.class_id])S.classes[s.class_id].students.push({id:s.id,idx:s.idx,roll:s.roll,name:s.name||'',shift:s.shift==='Evening'?'Evening':'Morning',pp:0,ph:0});});
  Object.keys(add).forEach(function(k){S.classes[k].students.sort(function(a,b){return a.idx-b.idx;});});
  S.em=S.em||{};(d.exam_marks||[]).forEach(function(r){var m=S.em[r.class_id]||(S.em[r.class_id]={});if(!m[r.exam_id])m[r.exam_id]={total:r.total||100,marks:r.marks||{},by:r.updated_by||'',at:r.updated_at||''};});
  S.mt=S.mt||{};(d.monthly_totals||[]).forEach(function(r){var m=S.mt[r.class_id]||(S.mt[r.class_id]={});if(!m[r.month])m[r.month]={delivered:r.delivered||0,att:r.attended||{},by:'',at:''};});
  (d.students||[]).forEach(function(s){ui.rptLoaded[rptKey(year,s.roll)]=1;});
}
/* Shown instead of a report while a teacher's lookup is loading (or failed). */
function rptWait(year,roll){
  if(!rptNeeds(year,roll))return '';
  if(ui.rptErr)return '<section class="empty"><p class="warn">'+esc(ui.rptErr)+'</p></section>';
  rptLoad(year,roll);return '<p class="muted">Loading the report for roll '+esc(roll)+'…</p>';
}
/* ---------- exam student report: marks per subject, compared with the section and the other sections of the class ---------- */
function subjKey(s){return String(s||'').trim().toLowerCase();}
function avgOf(a){return a.length?a.reduce(function(x,y){return x+y;},0)/a.length:null;}
function rankOf(list,v){if(v==null)return null;return 1+list.filter(function(x){return x!=null&&x>v+1e-9;}).length;}
function pct1(v){return v==null?'–':(Math.round(v*10)/10)+'%';}
function numCmp(a,b){return a.localeCompare(b,undefined,{numeric:true});}
/* Grade bands as used by the Punjab boards (33% to pass). min = lowest % for the band; cls = chip colour. */
var GRADES=[{min:80,g:'A+',label:'Outstanding',cls:'P'},{min:70,g:'A',label:'Excellent',cls:'P'},{min:60,g:'B',label:'Very good',cls:'P'},{min:50,g:'C',label:'Good',cls:'blue'},{min:40,g:'D',label:'Satisfactory',cls:'L'},{min:33,g:'E',label:'Needs improvement',cls:'L'},{min:0,g:'F',label:'Fail',cls:'A'}];
function gradeOf(p){if(p==null)return null;for(var i=0;i<GRADES.length;i++)if(p>=GRADES[i].min-1e-9)return GRADES[i];return GRADES[GRADES.length-1];}
function gradeChip(p,full){var g=gradeOf(p);return g?'<span class="chip '+g.cls+'">'+g.g+(full?' · '+g.label:'')+'</span>':'–';}
/* Plain-language verdict and outlook for one student, from their marks and their section's. */
function erVerdict(R,r,secRank){
  var g=gradeOf(r.pct);if(!g)return '';
  var n=R.overall.length,top=n?Math.max(1,Math.round(secRank/n*100)):null,diff=R.avg!=null?r.pct-R.avg:null;
  var subs=R.subjects.map(function(s){var x=r.subj[s.key];return x?{name:s.name,pct:x.pct,ab:x.v==='A',avg:s.avg}:null;}).filter(Boolean);
  var scored=subs.filter(function(x){return x.pct!=null;}).sort(function(a,b){return b.pct-a.pct;});
  var fail=subs.filter(function(x){return x.ab||(x.pct!=null&&x.pct<33);});
  var weak=scored.filter(function(x){return x.pct>=33&&x.avg!=null&&x.pct<x.avg;});
  var pts=[];
  pts.push('Ranks <b>'+secRank+' of '+n+'</b> in the section'+(top==null||n<2?'':top<=50?' (top '+top+'%)':' (bottom '+Math.max(1,Math.round((n-secRank+1)/n*100))+'%)')+(diff!=null?', '+(Math.abs(diff)<0.05?'level with':(Math.round(Math.abs(diff)*10)/10)+' points '+(diff>0?'above':'below'))+' the section average':'')+'.');
  if(scored.length>1)pts.push('Strongest: <b>'+esc(scored[0].name)+'</b> ('+pct1(scored[0].pct)+'). Weakest: <b>'+esc(scored[scored.length-1].name)+'</b> ('+pct1(scored[scored.length-1].pct)+').');
  if(fail.length)pts.push('<span class="short">Below the 33% pass mark in '+fail.map(function(x){return esc(x.name)+(x.ab?' (absent)':'');}).join(', ')+'.</span>');
  else if(weak.length)pts.push('Below the section average in '+weak.map(function(x){return esc(x.name);}).join(', ')+'.');
  /* Outlook: the overall % this result points to (rounded to 5%), and the marks needed for the next 5% step. */
  var pred=Math.min(100,Math.round(r.pct/5)*5),nxt=pred+5,out;
  out='If this level is kept up, about <b>'+pred+'%</b> is expected in the final exam.';
  if(nxt<=100&&r.max){var need=Math.max(1,Math.ceil(nxt*r.max/100-r.got-1e-9));out+=' About <b>'+need+' more mark'+(need===1?'':'s')+'</b> overall would raise it to <b>'+nxt+'%</b>.';}
  if(fail.length)out+=' <span class="short">At risk of failing '+(fail.length===1?'one subject':fail.length+' subjects')+'; passing '+(fail.length===1?'it':'each')+' should come first.</span>';
  return '<div class="verdict"><div class="row" style="align-items:center;gap:8px"><span class="hint">Performance</span>'+gradeChip(r.pct,true)+'</div>'+
    '<ul>'+pts.map(function(p){return '<li>'+p+'</li>';}).join('')+'</ul><p class="outlook"><b>Outlook:</b> '+out+'</p>'+
    '<p class="hint" style="margin:0">Grades: A+ 80%+, A 70%+, B 60%+, C 50%+, D 40%+, E 33%+, below 33% fail. The expected % is rounded to the nearest 5% and is based on this one exam only.</p></div>';
}
/* One section's results. Absent counts as 0 in a student's overall %, but is left out of subject averages. */
function secResults(head,sec,ex){
  var regs=regsOfR(head,sec).filter(function(c){return !noMarks(c);}).sort(function(a,b){return (a.createdAt||0)-(b.createdAt||0)||(a.subject||'').localeCompare(b.subject||'');});
  var subjects=regs.map(function(c){return {key:subjKey(c.subject),name:c.subject||'Register',c:c,e:emOf(c.id,ex.id)};});
  var rolls={},order=[];
  subjects.forEach(function(s){s.c.students.forEach(function(st){
    var k=rkey(st.roll);if(!k)return;
    var r=rolls[k]||(rolls[k]={roll:st.roll,name:'',shift:st.shift||'Morning',subj:{},got:0,max:0});if(order.indexOf(k)<0)order.push(k);
    if(!r.name&&st.name)r.name=st.name;
    var v=s.e?s.e.marks[st.id]:null;if(v==null||v==='')return;
    r.subj[s.key]={v:v,total:s.e.total,pct:typeof v==='number'?v/s.e.total*100:null};
    r.max+=s.e.total;if(typeof v==='number')r.got+=v;
  });});
  order.sort(function(a,b){return numCmp(rolls[a].roll,rolls[b].roll);});
  order.forEach(function(k){var r=rolls[k];r.pct=r.max?r.got/r.max*100:null;});
  subjects.forEach(function(s){
    s.pcts=order.map(function(k){var x=rolls[k].subj[s.key];return x?x.pct:null;}).filter(function(x){return x!=null;});
    s.avg=avgOf(s.pcts);s.top=s.pcts.length?Math.max.apply(null,s.pcts):null;
  });
  var ov=order.map(function(k){return rolls[k].pct;}).filter(function(x){return x!=null;});
  return {head:head,sec:sec,subjects:subjects,rolls:rolls,order:order,overall:ov,avg:avgOf(ov)};
}
function classResults(head,ex){
  var secs=regsOfR(head).map(function(c){return splitName(c.name).sec;}).filter(function(s,i,a){return a.indexOf(s)===i;}).sort(numCmp);
  var list=secs.map(function(s){return secResults(head,s,ex);}),subj={},subOrder=[],all=[];
  list.forEach(function(R){R.subjects.forEach(function(s){if(!subj[s.key]){subj[s.key]={name:s.name,pcts:[]};subOrder.push(s.key);}subj[s.key].pcts=subj[s.key].pcts.concat(s.pcts);});all=all.concat(R.overall);});
  subOrder.forEach(function(k){subj[k].avg=avgOf(subj[k].pcts);});
  return {secs:list,subj:subj,subOrder:subOrder,overall:all,avg:avgOf(all)};
}
/* The report is found by year + roll number alone: a roll number belongs to one section per year. */
function erFind(year,roll){
  var secs=Object.keys(rollSections(year)[rkey(roll)]||{}).sort(numCmp);
  if(!secs.length)return null;var sp=splitName(secs[0]);
  return {head:sp.head,sec:sp.sec,others:secs.slice(1)};
}
/* Teacher of a register, for hover text: who is assigned now, else who entered the marks. */
function erTeacherOf(c,e){var em=(c&&currentTeacher(c,todayISO()))||(e&&e.by)||'';return em?teacherLabel(em):'';}
function erTip(c,e){var t=erTeacherOf(c,e);return t?' title="Teacher: '+esc(t)+'"':'';}
function erChart(R,C,r){
  var rows=R.subjects.map(function(s){var x=r.subj[s.key],cs=C.subj[s.key];return {name:s.name,me:x?x.pct:null,ab:x&&x.v==='A',sec:s.avg,cls:cs?cs.avg:null,tch:erTeacherOf(s.c,s.e)};});
  var pos=function(v){return Math.max(0,Math.min(100,v));},who=r.name||'Roll '+r.roll,ticks=[0,20,40,60,80,100];
  /* Grouped columns: per subject, this student · section average · class average, on one 0–100% axis with the 33% pass line.
     Only the student's column carries a value label; hovering or focusing a subject shows all three. */
  var bar=function(cls,v,lab){return v==null?'<span class="cc-b '+cls+' none"></span>':'<span class="cc-b '+cls+'" style="height:'+pos(v)+'%">'+(lab?'<em>'+Math.round(v)+'%</em>':'')+'</span>';};
  var tipRow=function(cls,v,name){return '<span class="cc-tr"><i class="'+cls+'"></i><b>'+(v==null?'–':pct1(v))+'</b> '+esc(name)+'</span>';};
  return '<section class="card"><h3>Compared with the section and the class</h3>'+
    '<div class="erlegend" aria-hidden="true"><span><i class="k-me"></i>'+esc(who)+'</span><span><i class="k-sec"></i>Section average</span><span><i class="k-cls"></i>Class average</span><span><i class="k-pass"></i>Pass mark 33%</span></div>'+
    '<div class="cc-scroll"><div class="cc" style="--n:'+rows.length+'" role="img" aria-label="Column chart of '+esc(who)+'’s percentage in each subject next to the section and class averages. The table above has the same numbers.">'+
    '<div class="cc-y" aria-hidden="true">'+ticks.map(function(v){return '<span style="bottom:'+v+'%">'+v+'</span>';}).join('')+'<span class="cc-y33" style="bottom:33%">33</span></div>'+
    '<div class="cc-plot"><div class="cc-fail" aria-hidden="true"></div>'+ticks.slice(1).map(function(v){return '<i class="cc-grid" style="bottom:'+v+'%"></i>';}).join('')+
    '<div class="cc-pass" style="bottom:33%" aria-hidden="true"></div>'+
    '<div class="cc-groups">'+rows.map(function(x){
      var lab=x.name+(x.tch?' (teacher '+x.tch+')':'')+': '+(x.ab?'absent':x.me!=null?pct1(x.me):'no marks')+', section average '+(x.sec!=null?pct1(x.sec):'–')+', class average '+(x.cls!=null?pct1(x.cls):'–');
      return '<div class="cc-g" tabindex="0" aria-label="'+esc(lab)+'">'+
        (x.ab?'<span class="cc-b b-me ab"><em>Absent</em></span>':bar('b-me',x.me,true))+bar('b-sec',x.sec)+bar('b-cls',x.cls)+
        '<span class="cc-tip" aria-hidden="true"><span class="cc-tt">'+esc(x.name)+(x.tch?' <span style="font-weight:400;opacity:.8">· '+esc(x.tch)+'</span>':'')+'</span>'+
        (x.ab?'<span class="cc-tr"><i class="k-me"></i><b>Absent</b> '+esc(who)+'</span>':tipRow('k-me',x.me,who))+tipRow('k-sec',x.sec,'Section average')+tipRow('k-cls',x.cls,'Class average')+'</span></div>';
    }).join('')+'</div></div>'+
    '<span class="cc-unit hint" aria-hidden="true">%</span>'+
    '<div class="cc-x" aria-hidden="true">'+rows.map(function(x){return '<span><b>'+esc(x.name)+'</b>'+(x.ab?gradeChip(0):x.me!=null?gradeChip(x.me):'')+'</span>';}).join('')+'</div>'+
    '</div></div></section>';
}
function viewExamReport(){
  var wait=loadingBody();
  var h=isMgr()?topbar('Results','One student’s report card',false):topbar('Exam report','Choose the exam, year and roll number',false);
  if(wait)return h+wait;
  if(ui.noExams)return h+examMissing(isMgr());
  var exs=(S.exams||[]).slice().reverse();
  if(!exs.length)return h+'<section class="empty"><h2>No exams yet</h2><p class="muted">'+(isMgr()?'Add an exam in Exams, for example December Test. Its reports appear here once teachers enter marks.':'Reports appear here once the registrar adds an exam and teachers enter marks.')+'</p>'+(isMgr()?'<div class="row"><button class="btn primary" data-act="nav" data-v="exams">Go to Exams</button></div>':'')+'</section>';
  var ex=examById(ui.erEx)||exs[0];ui.erEx=ex.id;
  var E=ui.er||(ui.er={year:YEARS[0],q:'',roll:''}),eys=exYears(ex);if(eys.indexOf(E.year)<0)E.year=eys[0];
  var rw=E.roll?rptWait(E.year,E.roll):'';
  var found=E.roll&&!rw?erFind(E.year,E.roll):null;
  /* Exam and year are tabs (a dropdown only when there are many exams); roll number search beside them. */
  h+='<div class="stack">'+rsModeSeg('exreport')+'<section class="card noprint erpick">'+
    '<div class="erpick-f"><span class="lbl-t" id="erExL">Exam</span>'+(exs.length<=5?
      '<div class="tabs" role="group" aria-labelledby="erExL">'+exs.map(function(x){return '<button type="button" data-act="erex" data-v="'+esc(x.id)+'" aria-pressed="'+(x.id===ex.id)+'">'+esc(x.name)+'</button>';}).join('')+'</div>':
      '<select class="field" id="erEx" aria-labelledby="erExL">'+exs.map(function(x){return '<option value="'+esc(x.id)+'"'+(x.id===ex.id?' selected':'')+'>'+esc(x.name)+'</option>';}).join('')+'</select>')+'</div>'+
    '<div class="erpick-f"><span class="lbl-t" id="erYrL">Year</span><span aria-labelledby="erYrL">'+yearPills(E.year,'eryear',false,eys)+'</span></div>'+
    '<div class="erpick-f"><label class="lbl-t" for="erQ">Roll number</label><div class="erpick-q"><input class="field mono" id="erQ" value="'+esc(E.q)+'" placeholder="e.g. 401" autocomplete="off" inputmode="numeric">'+
    '<button class="btn primary" data-act="ergo">Show report</button></div></div>'+
    '</section>';
  if(!E.roll)return h+'<section class="empty"><p class="muted">Choose the year and type a roll number to see that student&#39;s '+esc(ex.name)+' report.</p></section></div>';
  if(rw)return h+rw+'</div>';
  if(!found)return h+'<section class="empty"><h2>Roll number '+esc(E.roll)+' not found</h2><p class="muted">No student has roll number '+esc(E.roll)+' in '+esc(E.year)+'. Check the number, or try the other year.</p></section></div>';
  E.head=found.head;E.sec=found.sec;
  if(found.others.length)h+='<p class="hint warn" role="status">Roll '+esc(E.roll)+' is also in '+esc(found.others.map(secLabel).join(', '))+'. Showing '+esc(secLabel(E.head+(E.sec?' · '+E.sec:'')))+'. '+dupFixHint()+'</p>';
  var R=secResults(E.head,E.sec,ex),C=classResults(E.head,ex);
  var r=R.rolls[rkey(E.roll)],secRank=rankOf(R.overall,r.pct),clsRank=rankOf(C.overall,r.pct),entered=R.subjects.some(function(s){return s.e;});
  var fcid=R.subjects[0]?R.subjects[0].c.id:null,fi=fcid?fatherInfo(fcid,r.roll):null;
  /* The roll number is the main heading; the student and father names sit under it. */
  h+='<section class="card report"><div class="er-head"><div class="er-id"><p class="er-eyebrow">'+esc(ex.name)+' · result</p><h2>Roll <span class="mono">'+esc(r.roll)+'</span></h2>'+
    (r.name?'<p class="er-father er-sname" dir="auto"><span class="hint">Student name</span> <b>'+esc(r.name)+'</b></p>'
      :fcid?'<p class="hint noprint" style="margin:0">Student name not added yet. <button type="button" class="linkbtn" data-act="stuinfo" data-cid="'+esc(fcid)+'" data-r="'+esc(r.roll)+'">Add it</button></p>':'')+
    (fi&&fi.father?'<p class="er-father" dir="auto"><span class="hint">Father name</span> <b>'+esc(fi.father)+'</b></p>'
      :fi&&fi.loaded&&fcid?'<p class="hint noprint" style="margin:0">Father name not added yet. <button type="button" class="btn small" data-act="stuinfo" data-cid="'+esc(fcid)+'" data-r="'+esc(r.roll)+'">Add father name</button></p>':'')+
    '<div class="er-meta"><span class="chip">'+esc(E.head)+'</span>'+(E.sec?'<span class="chip blue">'+esc(E.sec)+'</span>':'')+'<span class="chip">'+esc(r.shift)+'</span></div></div>'+
    '<div class="er-actions noprint"><button class="btn small" data-act="erstep" data-v="-1">‹ Previous roll</button><button class="btn small" data-act="erstep" data-v="1">Next roll ›</button><button class="btn small primary" data-act="erprint">🖨 Print</button></div></div>';
  if(!entered)return h+'<p class="muted">No marks are entered for '+esc(E.sec||E.head)+' in '+esc(ex.name)+' yet.</p></section></div>';
  h+='<div class="tally tiles"><div><b>'+pct1(r.pct)+'</b><small>'+(r.max?(Math.round(r.got*100)/100)+' of '+r.max+' marks':'Overall')+'</small></div>'+
    '<div><b>'+(secRank?secRank+'<span class="of">/'+R.overall.length+'</span>':'–')+'</b><small>Position in section</small></div>'+
    '<div><b>'+(clsRank?clsRank+'<span class="of">/'+C.overall.length+'</span>':'–')+'</b><small>Position in class</small></div>'+
    '<div><b>'+pct1(R.avg)+'</b><small>Section average</small></div></div>';
  if(r.pct!=null)h+=erVerdict(R,r,secRank);
  h+='<div class="tbl-wrap" style="margin-top:12px"><table><thead><tr><th>Subject</th><th>Marks</th><th>%</th><th>Grade</th><th>Section avg</th><th>Section highest</th><th>Position in section</th><th>Class avg</th></tr></thead><tbody>'+R.subjects.map(function(s){
    var x=r.subj[s.key],cs=C.subj[s.key];
    var mk=!s.e?'<span class="muted">Not entered</span>':!x?'–':x.v==='A'?'<b class="short">Absent</b>':esc(String(x.v))+' / '+x.total;
    var below=x&&x.pct!=null&&s.avg!=null&&x.pct<s.avg;
    return '<tr'+erTip(s.c,s.e)+'><td>'+esc(s.name)+'</td><td class="mono">'+mk+'</td><td class="mono">'+(x&&x.pct!=null?'<b'+(below?' class="short"':'')+'>'+pct1(x.pct)+'</b>':'–')+'</td><td>'+(x&&x.v==='A'?gradeChip(0):x&&x.pct!=null?gradeChip(x.pct):'–')+'</td><td class="mono">'+pct1(s.avg)+'</td><td class="mono">'+pct1(s.top)+'</td><td class="mono">'+(x&&x.pct!=null?rankOf(s.pcts,x.pct)+' / '+s.pcts.length:'–')+'</td><td class="mono">'+pct1(cs?cs.avg:null)+'</td></tr>';
  }).join('')+'<tr class="total"><td><b>Overall</b></td><td class="mono"><b>'+(r.max?(Math.round(r.got*100)/100)+' / '+r.max:'–')+'</b></td><td class="mono"><b>'+pct1(r.pct)+'</b></td><td>'+gradeChip(r.pct)+'</td><td class="mono">'+pct1(R.avg)+'</td><td class="mono">'+pct1(R.overall.length?Math.max.apply(null,R.overall):null)+'</td><td class="mono">'+(secRank?secRank+' / '+R.overall.length:'–')+'</td><td class="mono">'+pct1(C.avg)+'</td></tr></tbody></table></div>'+
    '<p class="hint">A subject % in red is below the section average. An absent subject counts as 0 in the overall %.</p></section>';
  h+=erChart(R,C,r);
  /* every section of this class, side by side */
  h+='<section class="card noprint"><h3>All sections of '+esc(E.head)+'</h3><p class="hint">Average % in each subject. This student&#39;s section is highlighted.</p><div class="tbl-wrap"><table><thead><tr><th>Section</th>'+C.subOrder.map(function(k){return '<th>'+esc(C.subj[k].name)+'</th>';}).join('')+'<th>Overall</th><th>Students</th></tr></thead><tbody>'+
    C.secs.map(function(S2){var me=S2.sec===E.sec,by={};S2.subjects.forEach(function(s){by[s.key]=s;});
      return '<tr'+(me?' class="hl"':'')+'><td>'+(me?'<b>':'')+esc(S2.sec||E.head)+(me?'</b>':'')+'</td>'+C.subOrder.map(function(k){return '<td class="mono"'+(by[k]?erTip(by[k].c,by[k].e):'')+'>'+(by[k]?pct1(by[k].avg):'<span class="muted">n/a</span>')+'</td>';}).join('')+'<td class="mono"><b>'+pct1(S2.avg)+'</b></td><td class="mono">'+S2.order.length+'</td></tr>';
    }).join('')+'<tr class="total"><td><b>Whole class</b></td>'+C.subOrder.map(function(k){return '<td class="mono">'+pct1(C.subj[k].avg)+'</td>';}).join('')+'<td class="mono"><b>'+pct1(C.avg)+'</b></td><td class="mono">'+C.secs.reduce(function(n,S2){return n+S2.order.length;},0)+'</td></tr></tbody></table></div></section>';
  return h+'<div class="row noprint printbar"><button class="btn primary" data-act="erprint">🖨 Print report</button></div></div>';
}
/* Previous / next roll number within the student's section. */
function erStep(d){
  var ex=examById(ui.erEx),E=ui.er;if(!ex||!E||!E.roll)return;var f=erFind(E.year,E.roll);if(!f)return;
  var R=secResults(f.head,f.sec,ex),i=R.order.indexOf(rkey(E.roll))+d;
  if(i<0||i>=R.order.length){toast(d<0?'This is the first roll number in the section.':'This is the last roll number in the section.');return;}
  E.roll=R.rolls[R.order[i]].roll;E.q=E.roll;render();
}
function erGo(){var E=ui.er;if(!E)return;ui.rptErr='';var q=String(E.q||'').trim();if(!q){toast('Type a roll number.');var el=document.getElementById('erQ');if(el)el.focus();return;}E.roll=q;render();}
/* ---------- registrar: results of all students in a section, subject by subject, with marks editable in place ---------- */
function rsHeads(year){
  var h={};reportClasses().forEach(function(c){if(noMarks(c))return;var sp=splitName(c.name);if(yearOf(sp.head)===year)h[sp.head]=1;});
  return sortHeads(Object.keys(h));
}
function rsSecs(head){return regsOfR(head).filter(function(c){return !noMarks(c);}).map(function(c){return splitName(c.name).sec;}).filter(function(s,i,a){return a.indexOf(s)===i;}).sort(numCmp);}
function rsState(){
  var exs=(S.exams||[]).slice().reverse(),R=ui.rs2||(ui.rs2={year:YEARS[0],head:'',sec:null,q:'',f:'all',sort:'roll',edit:null});
  var ex=examById(ui.erEx)||exs[0]||null;if(ex)ui.erEx=ex.id;
  var eys=exYears(ex);if(eys.indexOf(R.year)<0)R.year=eys[0];
  var heads=rsHeads(R.year);if(heads.indexOf(R.head)<0)R.head=heads[0]||'';
  var secs=R.head?rsSecs(R.head):[];if(secs.indexOf(R.sec)<0)R.sec=secs.length?secs[0]:null;
  return {R:R,ex:ex,exs:exs,heads:heads,secs:secs};
}
/* One student's mark in one subject, as a table cell: click to change it. */
function rsCell(s,r,ex,R,pass){
  var st=s.c.students.filter(function(x){return rkey(x.roll)===rkey(r.roll);})[0];
  if(!st)return '<td class="muted" title="Not in this register">n/a</td>';
  var x=r.subj[s.key],ed=R.edit&&R.edit.cid===s.c.id&&R.edit.sid===st.id;
  if(ed)return '<td class="rs-ed"><input class="field mono" id="rsIn" value="'+esc(R.edit.v)+'" aria-label="'+esc(s.name)+' marks for roll '+esc(r.roll)+' out of '+s.e.total+'" autocomplete="off" inputmode="decimal" data-total="'+s.e.total+'"><span class="hint">/'+s.e.total+'</span>'+
    '<button class="btn small primary" data-act="rssave"'+(R.edit.busy?' disabled':'')+'>'+(R.edit.busy?'…':'Save')+'</button><button class="btn small" data-act="rscancel">✕</button></td>';
  if(!s.e)return '<td class="muted">–</td>';
  var cls=!x?'rs-none':x.v==='A'?'rs-ab':x.pct!=null&&x.pct<pass?'rs-fail':'';
  var txt=!x?'Not entered':x.v==='A'?'Absent':esc(String(x.v));
  return '<td class="'+cls+'"><button type="button" class="rs-mark" data-act="rsedit" data-cid="'+esc(s.c.id)+'" data-sid="'+esc(st.id)+'" title="Change '+esc(s.name)+' marks for roll '+esc(r.roll)+'">'+txt+'</button></td>';
}
function viewResults(){
  var wait=loadingBody(),h=topbar('Results','Every student’s marks, subject by subject',false);
  if(wait)return h+wait;
  if(!isMgr()){ui.view='home';return viewMain();}
  if(ui.noExams)return h+examMissing(true);
  var Z=rsState(),R=Z.R,ex=Z.ex;
  if(!ex)return h+'<section class="empty"><h2>No exams yet</h2><p class="muted">Add an exam in Exams first. Results appear here once marks are entered.</p><div class="row"><button class="btn primary" data-act="nav" data-v="exams">Go to Exams</button></div></section>';
  h+='<div class="stack">'+rsModeSeg('results')+'<section class="card noprint erpick">'+
    '<div class="erpick-f"><span class="lbl-t" id="rsExL">Exam</span>'+(Z.exs.length<=5?
      '<div class="tabs" role="group" aria-labelledby="rsExL">'+Z.exs.map(function(x){return '<button type="button" data-act="erex" data-v="'+esc(x.id)+'" aria-pressed="'+(x.id===ex.id)+'">'+esc(x.name)+'</button>';}).join('')+'</div>':
      '<select class="field" id="erEx" aria-labelledby="rsExL">'+Z.exs.map(function(x){return '<option value="'+esc(x.id)+'"'+(x.id===ex.id?' selected':'')+'>'+esc(x.name)+'</option>';}).join('')+'</select>')+'</div>'+
    '<div class="erpick-f"><span class="lbl-t" id="rsYrL">Year</span><span aria-labelledby="rsYrL">'+yearPills(R.year,'rsyear',false,exYears(ex))+'</span></div>'+
    (Z.heads.length?'<div class="erpick-f"><label class="lbl-t" for="rsHead">Class</label><select class="field" id="rsHead">'+Z.heads.map(function(hd){return '<option value="'+esc(hd)+'"'+(hd===R.head?' selected':'')+'>'+esc(secLabel(hd))+'</option>';}).join('')+'</select></div>':'')+
    (Z.secs.length>1||(Z.secs.length===1&&Z.secs[0])?'<div class="erpick-f"><span class="lbl-t" id="rsSecL">Section</span><div class="tabs" role="group" aria-labelledby="rsSecL">'+Z.secs.map(function(s){return '<button type="button" data-act="rssec" data-v="'+esc(s)+'" aria-pressed="'+(s===R.sec)+'">'+esc(s?s.replace(/^Section /,''):'All')+'</button>';}).join('')+'</div></div>':'')+
    '</section>';
  if(!R.head)return h+'<section class="empty"><p class="muted">No '+esc(R.year)+' classes with marks.</p></section></div>';
  var S1=secResults(R.head,R.sec||'',ex),pass=passOf(ex),subs=S1.subjects;
  if(!subs.length)return h+'<section class="empty"><p class="muted">This section has no subjects with marks.</p></section></div>';
  var rows=S1.order.map(function(k){var r=S1.rolls[k];
    var fails=subs.filter(function(s){var x=r.subj[s.key];return x&&(x.v==='A'||(x.pct!=null&&x.pct<pass));}).length;
    var miss=subs.filter(function(s){return s.c.students.some(function(st){return rkey(st.roll)===k;})&&!r.subj[s.key];}).length;
    var abs=subs.filter(function(s){var x=r.subj[s.key];return x&&x.v==='A';}).length;
    return {r:r,pos:rankOf(S1.overall,r.pct),fails:fails,miss:miss,abs:abs};});
  var cnt={all:rows.length,pass:0,fail:0,abs:0,miss:0};
  rows.forEach(function(x){if(x.fails)cnt.fail++;else if(x.r.pct!=null&&!x.miss)cnt.pass++;if(x.abs)cnt.abs++;if(x.miss)cnt.miss++;});
  var q=String(R.q||'').trim().toLowerCase();
  var shown=rows.filter(function(x){
    if(R.f==='pass'&&(x.fails||x.r.pct==null||x.miss))return false;
    if(R.f==='fail'&&!x.fails)return false;if(R.f==='abs'&&!x.abs)return false;if(R.f==='miss'&&!x.miss)return false;
    return !q||String(x.r.roll).toLowerCase().indexOf(q)>=0||String(x.r.name||'').toLowerCase().indexOf(q)>=0;});
  if(R.sort==='pos')shown.sort(function(a,b){return (a.pos||1e9)-(b.pos||1e9)||numCmp(a.r.roll,b.r.roll);});
  var tile=function(v,cls,n,label){return '<button class="'+cls+'" data-act="rsf" data-v="'+v+'" aria-pressed="'+(R.f===v)+'"><b>'+n+'</b><small>'+label+'</small></button>';};
  h+='<div class="tally tiles rsfilter noprint">'+tile('all','',cnt.all,'Students')+tile('pass','P',cnt.pass,'Passed all')+tile('fail','A',cnt.fail,'Failed a subject')+tile('abs','L',cnt.abs,'Absent in a subject')+tile('miss','',cnt.miss,'Marks missing')+'</div>';
  h+='<section class="card"><div class="row noprint" style="justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">'+
    '<h3 style="margin:0">'+esc(secLabel(R.head))+(R.sec?' · '+esc(R.sec):'')+' · '+esc(ex.name)+'</h3>'+
    '<div class="row" style="gap:6px;flex-wrap:wrap"><input class="field" type="search" id="rsQ" value="'+esc(R.q||'')+'" placeholder="Roll no. or name" aria-label="Find a student" autocomplete="off" style="width:180px">'+
    '<div class="seg" role="group" aria-label="Sort"><button data-act="rssort" data-v="roll" aria-pressed="'+(R.sort!=='pos')+'">By roll</button><button data-act="rssort" data-v="pos" aria-pressed="'+(R.sort==='pos')+'">By position</button></div>'+
    '<button class="btn small" data-act="exxl" data-id="'+esc(ex.id)+'">Download Excel</button><button class="btn small" data-act="erprint">🖨 Print</button></div></div>'+
    '<h3 class="printonly" style="margin:0 0 8px">'+esc(secLabel(R.head))+(R.sec?' · '+esc(R.sec):'')+' · '+esc(ex.name)+'</h3>'+
    '<p class="hint noprint" style="margin:0 0 8px">Click any mark to change it: type a number, or A for absent, then press Enter. The subject teacher is told about the change. Pass mark '+pass+'%.</p>'+
    '<div class="tbl-wrap"><table class="rs-tbl"><thead><tr><th>Roll</th><th>Name</th>'+subs.map(function(s){
      var rt=currentTeacher(s.c,todayISO());return '<th><span class="rs-sh">'+(s.c.code?'<span class="ccode">'+esc(s.c.code)+'</span><br>':'')+esc(s.name)+'</span><span class="rs-tch'+(rt?'':' none')+'">'+esc(rt?teacherLabel(rt):'No teacher')+'</span>'+(s.e?'<span class="hint">out of '+s.e.total+' · avg '+pct1(s.avg)+'</span>':'<span class="rs-ne">Not entered</span>')+'<button class="linkbtn noprint" data-act="rsee" data-cid="'+esc(s.c.id)+'">'+(s.e?'Edit all':'Enter marks')+'</button></th>';}).join('')+
    '<th>Total</th><th>%</th><th>Grade</th><th>Position</th><th class="noprint"></th></tr></thead><tbody>'+
    (shown.length?shown.map(function(x){var r=x.r;
      return '<tr class="'+(x.fails?'rs-rowfail':'')+'"><td class="mono">'+rollBtn((subs.filter(function(s){return s.c.students.some(function(st){return rkey(st.roll)===rkey(r.roll);});})[0]||subs[0]).c.id,r.roll)+'</td><td dir="auto">'+(r.name?esc(r.name):'<span class="muted">–</span>')+'</td>'+
        subs.map(function(s){return rsCell(s,r,ex,R,pass);}).join('')+
        '<td class="mono">'+(r.max?(Math.round(r.got*100)/100)+'/'+r.max:'–')+'</td><td class="mono"><b'+(r.pct!=null&&r.pct<pass?' class="short"':'')+'>'+pct1(r.pct)+'</b></td><td>'+(r.pct!=null?gradeChip(r.pct):'–')+'</td><td class="mono">'+(x.pos?x.pos+'/'+S1.overall.length:'–')+'</td>'+
        '<td class="noprint"><button class="btn small" data-act="rsrep" data-r="'+esc(r.roll)+'">Report</button></td></tr>';
    }).join(''):'<tr><td colspan="'+(subs.length+7)+'" class="muted">No students match.</td></tr>')+
    '</tbody><tfoot><tr class="total"><td colspan="2"><b>Section average</b></td>'+subs.map(function(s){return '<td class="mono">'+pct1(s.avg)+'</td>';}).join('')+'<td></td><td class="mono"><b>'+pct1(S1.avg)+'</b></td><td colspan="3"></td></tr></tfoot></table></div></section>';
  return h+'</div>';
}
function rsEditStart(cid,sid){
  var c=S.classes[cid],ex=examById(ui.erEx),e=c&&ex?emOf(cid,ex.id):null,R=ui.rs2;if(!c||!R)return;
  if(!e){toast('Enter the total marks for this subject first.');startExamEntry(cid,ex.id);ui.eeFrom='results';return;}
  var v=e.marks[sid];R.edit={cid:cid,sid:sid,v:v==null?'':String(v)};render();
  var el=document.getElementById('rsIn');if(el){el.focus();el.select();}
}
/* Save one changed mark: the register's other marks are kept as they are, and the teacher is notified. */
function rsSave(){
  var R=ui.rs2,E=R&&R.edit;if(!E||E.busy)return;
  var el=document.getElementById('rsIn');if(el)E.v=el.value;
  var c=S.classes[E.cid],ex=examById(ui.erEx),prev=c&&ex?emOf(c.id,ex.id):null;if(!prev||!isMgr())return;
  var p=parseMark(E.v,prev.total);
  if(p.blank){toast('Type the marks, or A for absent.');if(el)el.focus();return;}
  if(p.err){toast(p.err.indexOf('More')===0?'Marks cannot be more than the total of '+prev.total+'.':p.err);if(el)el.focus();return;}
  if(String(prev.marks[E.sid])===String(p.v)){R.edit=null;render();return;}
  var marks={};Object.keys(prev.marks).forEach(function(k){marks[k]=prev.marks[k];});marks[E.sid]=p.v;
  var row={total:prev.total,marks:marks,by:ui.email,at:new Date().toISOString()},notes=marksChangeNotes(c,ex,prev,row);
  E.busy=true;render();
  run(async function(){
    try{chk(await sb.from('exam_marks').upsert({class_id:c.id,exam_id:ex.id,total:row.total,marks:marks,updated_by:ui.email,updated_at:row.at},{onConflict:'class_id,exam_id'}));}
    catch(err){console.error(err);E.busy=false;render();toast('Not saved: '+(err&&err.message?err.message:'the connection failed')+'. Try again.');return;}
    S.em[c.id][ex.id]=row;if(R.edit===E)R.edit=null;
    if(notes.length&&!ui.noNotif){try{chk(await sb.from('notifications').insert(notes));}catch(ne){console.error(ne);}}
    render();
    var st=allOf(c).filter(function(x){return x.id===E.sid;})[0];
    toast('Saved: roll '+(st?st.roll:'')+', '+(c.subject||'Register')+' '+markVal(prev.marks[E.sid])+' → '+markVal(p.v)+'.'+(notes.length?' '+notes.map(function(n){return teacherLabel(n.recipient);}).join(' and ')+' will be notified.':''));
  });
}
/* Registrar's Results page has two parts: the whole-section sheet and one student's report card (the Exam report view). */
function rsModeSeg(cur){
  if(!isMgr())return '';
  return '<div class="seg noprint" role="group" aria-label="Show">'+[['results','Section sheet'],['exreport','Student report']].map(function(o){return '<button data-act="rsmode" data-v="'+o[0]+'" aria-pressed="'+(cur===o[0])+'">'+o[1]+'</button>';}).join('')+'</div>';
}
/* Switching keeps the exam and year; from a student's report it opens that student's section. */
function rsMode(v){
  if(v===ui.view)return;
  var R=ui.rs2||(ui.rs2={year:YEARS[0],head:'',sec:null,q:'',f:'all',sort:'roll',edit:null}),E=ui.er||(ui.er={year:R.year,q:'',roll:''});
  if(v==='results'){R.year=E.year;if(E.roll&&E.head){R.head=E.head;R.sec=E.sec||'';R.q='';}R.edit=null;}
  else if(E.year!==R.year){E.year=R.year;E.q='';E.roll='';}
  goNav(v,true);
}
function rsReport(roll){
  var R=ui.rs2;if(!R)return;
  ui.er={year:R.year,q:roll,roll:roll};goNav('exreport',true);
}
/* ---------- student attendance report: by year + roll number, each subject by month, compared with the section ---------- */
function arData(head,sec){
  var regs=regsOfR(head,sec).slice().sort(function(a,b){return (a.createdAt||0)-(b.createdAt||0)||(a.subject||'').localeCompare(b.subject||'');});
  var months={};regs.forEach(function(c){Object.keys((S.mt&&S.mt[c.id])||{}).forEach(function(m){months[m]=1;});});
  return {regs:regs,months:Object.keys(months).sort(),thr:regs.length&&regs[0].threshold!=null?regs[0].threshold:75};
}
/* One student's totals in one register over the chosen months. */
function arTotals(c,roll,months){
  var st=c.students.filter(function(s){return rkey(s.roll)===rkey(roll);})[0],D=0,P=0,by={};
  if(!st)return null;
  months.forEach(function(m){var e=mtOf(c.id,m),v=e?e.att[st.id]:null;if(v==null||v==='')return;by[m]={d:e.delivered,p:+v};D+=e.delivered;P+=+v;});
  return {D:D,P:P,pct:D?P/D*100:null,by:by};
}
function arSectionAvg(c,months){
  var ps=[];c.students.forEach(function(s){var t=arTotals(c,s.roll,months);if(t&&t.pct!=null)ps.push(t.pct);});return avgOf(ps);
}
function viewAttReport(){
  var wait=loadingBody();
  if(attHidden()){ui.view='home';return viewMain();}
  var h=topbar('Attendance report','Choose the year and roll number',false);
  if(wait)return h+wait;
  if(ui.noMonthly)return h+'<section class="empty"><h2>Attendance months are not available yet</h2></section>';
  var A=ui.ar||(ui.ar={year:YEARS[0],q:'',roll:'',m:'all'});if(YEARS.indexOf(A.year)<0)A.year=YEARS[0];
  var rw=A.roll?rptWait(A.year,A.roll):'';
  var found=A.roll&&!rw?erFind(A.year,A.roll):null,D=found?arData(found.head,found.sec):null;
  if(D&&A.m!=='all'&&D.months.indexOf(A.m)<0)A.m='all';
  h+='<div class="stack"><section class="card noprint">'+
    '<div class="lbl">Year'+yearPills(A.year,'aryear')+'</div>'+
    '<div class="row" style="align-items:flex-end;margin-top:10px"><label class="lbl" style="flex:1;min-width:160px">Roll number<input class="field mono" id="arQ" value="'+esc(A.q)+'" placeholder="e.g. 1200" autocomplete="off" inputmode="numeric"></label>'+
    (D&&D.months.length?'<label class="lbl" style="flex:1;min-width:160px">Period<select class="field" id="arM"><option value="all">Whole session</option>'+D.months.map(function(m){return '<option value="'+m+'"'+(A.m===m?' selected':'')+'>'+esc(fmtMonth(m))+'</option>';}).join('')+'</select></label>':'')+
    '<button class="btn primary" data-act="argo">Show report</button></div>'+
    (found?'<div class="row" style="margin-top:10px"><button class="btn" data-act="arstep" data-v="-1">‹ Previous roll</button><button class="btn" data-act="arstep" data-v="1">Next roll ›</button><button class="btn primary" data-act="erprint">🖨 Print report</button></div>':'')+
    '</section>';
  if(!A.roll)return h+'<section class="empty"><p class="muted">Choose the year and type a roll number to see that student&#39;s attendance.</p></section></div>';
  if(rw)return h+rw+'</div>';
  if(!found)return h+'<section class="empty"><h2>Roll number '+esc(A.roll)+' not found</h2><p class="muted">No student has roll number '+esc(A.roll)+' in '+esc(A.year)+'. Check the number, or try the other year.</p></section></div>';
  if(found.others.length)h+='<p class="hint warn" role="status">Roll '+esc(A.roll)+' is also in '+esc(found.others.map(secLabel).join(', '))+'. '+dupFixHint()+'</p>';
  var months=A.m==='all'?D.months:[A.m],name='',shift='Morning';
  D.regs.forEach(function(c){c.students.forEach(function(s){if(rkey(s.roll)===rkey(A.roll)){if(!name&&s.name)name=s.name;if(s.shift==='Evening')shift='Evening';}});});
  var rows=D.regs.map(function(c){return {c:c,t:arTotals(c,A.roll,months),avg:arSectionAvg(c,months)};});
  var TD=0,TP=0;rows.forEach(function(r){if(r.t){TD+=r.t.D;TP+=r.t.P;}});
  var pct=TD?TP/TD*100:null,short=pct!=null&&pct<D.thr;
  var period=A.m==='all'?'Whole session'+(D.months.length?' ('+fmtMonthShort(D.months[0])+' – '+fmtMonthShort(D.months[D.months.length-1])+')':''):fmtMonth(A.m);
  h+='<section class="card report"><p class="hint" style="margin:0">Attendance · '+esc(period)+'</p><h2 style="margin:4px 0 2px">'+esc(name||'Roll '+A.roll)+'</h2>'+
    '<p class="hint" style="margin:0 0 12px">Roll '+esc(A.roll)+' · '+esc(found.head)+(found.sec?' · '+esc(found.sec):'')+' · <b>'+esc(shift)+'</b></p>';
  if(!TD)return h+'<p class="muted">No attendance is entered for this student'+(A.m==='all'?'':' in '+esc(fmtMonth(A.m)))+' yet.</p></section></div>';
  h+='<div class="tally tiles"><div><b'+(short?' class="short"':'')+'>'+pct1(pct)+'</b><small>Overall attendance</small></div><div><b>'+TP+'<span class="of">/'+TD+'</span></b><small>Lectures attended</small></div><div><b>'+(TD-TP)+'</b><small>Lectures missed</small></div><div><b class="'+(short?'short':'done')+'">'+(short?'Short':'OK')+'</b><small>Minimum '+D.thr+'%</small></div></div>';
  if(short)h+='<p class="hint warn" style="margin-top:10px"><b>Below the minimum attendance of '+D.thr+'%.</b></p>';
  h+='<div class="tbl-wrap" style="margin-top:12px"><table><thead><tr><th>Subject</th><th>Delivered</th><th>Attended</th><th>%</th><th>Section avg</th></tr></thead><tbody>'+rows.map(function(r){
    var t=r.t,low=t&&t.pct!=null&&t.pct<D.thr;
    return '<tr><td>'+esc(r.c.subject||'Register')+'</td><td class="mono">'+(t&&t.D?t.D:'–')+'</td><td class="mono">'+(t&&t.D?t.P:'–')+'</td><td class="mono">'+(t&&t.pct!=null?'<b'+(low?' class="short"':'')+'>'+pct1(t.pct)+'</b>':'<span class="muted">Not entered</span>')+'</td><td class="mono">'+pct1(r.avg)+'</td></tr>';
  }).join('')+'<tr class="total"><td><b>Overall</b></td><td class="mono"><b>'+TD+'</b></td><td class="mono"><b>'+TP+'</b></td><td class="mono"><b'+(short?' class="short"':'')+'>'+pct1(pct)+'</b></td><td></td></tr></tbody></table></div>'+
    '<p class="hint">A % in red is below the minimum of '+D.thr+'%.</p></section>';
  if(A.m==='all'&&D.months.length>1){
    h+='<section class="card"><h3>Month by month</h3><p class="hint">Lectures attended out of delivered.</p><div class="tbl-wrap"><table><thead><tr><th>Subject</th>'+D.months.map(function(m){return '<th>'+esc(fmtMonthShort(m))+'</th>';}).join('')+'</tr></thead><tbody>'+rows.map(function(r){
      return '<tr><td>'+esc(r.c.subject||'Register')+'</td>'+D.months.map(function(m){var x=r.t&&r.t.by[m];if(!x)return '<td class="mono muted">–</td>';var p=x.d?x.p/x.d*100:null;return '<td class="mono"'+(p!=null&&p<D.thr?' style="color:var(--ai)"':'')+' title="'+pct1(p)+'">'+x.p+'/'+x.d+'</td>';}).join('')+'</tr>';
    }).join('')+'<tr class="total"><td><b>All subjects</b></td>'+D.months.map(function(m){var d=0,p=0;rows.forEach(function(r){var x=r.t&&r.t.by[m];if(x){d+=x.d;p+=x.p;}});return '<td class="mono"><b>'+(d?pct1(p/d*100):'–')+'</b></td>';}).join('')+'</tr></tbody></table></div></section>';
  }
  return h+'<div class="row noprint printbar"><button class="btn primary" data-act="erprint">🖨 Print report</button></div></div>';
}
function arStep(d){
  var A=ui.ar;if(!A||!A.roll)return;var f=erFind(A.year,A.roll);if(!f)return;
  var rolls=[],seen={};regsOfR(f.head,f.sec).forEach(function(c){c.students.forEach(function(s){var k=rkey(s.roll);if(k&&!seen[k]){seen[k]=1;rolls.push(s.roll);}});});
  rolls.sort(numCmp);var i=rolls.map(rkey).indexOf(rkey(A.roll))+d;
  if(i<0||i>=rolls.length){toast(d<0?'This is the first roll number in the section.':'This is the last roll number in the section.');return;}
  A.roll=rolls[i];A.q=A.roll;render();
}
function arGo(){var A=ui.ar;if(!A)return;ui.rptErr='';var q=String(A.q||'').trim();if(!q){toast('Type a roll number.');var el=document.getElementById('arQ');if(el)el.focus();return;}A.roll=q;render();}
/* Excel: a summary sheet plus one sheet per section with each student's marks in every subject. */
function exportExam(eid){
  var ex=examById(eid);if(!ex)return;var groups={},order=[];
  classList().forEach(function(c){if(noMarks(c)||!exFits(c,ex))return;var p=splitName(c.name),k=p.head+'|'+p.sec;if(!groups[k]){groups[k]={head:p.head,sec:p.sec,regs:[]};order.push(k);}groups[k].regs.push(c);});
  if(!order.length){toast('No classes to export.');return;}
  order.sort(function(a,b){return a.localeCompare(b,undefined,{numeric:true});});
  var mine=!ui.admin,by=mine?' · '+teacherLabel(ui.email):''; /* a teacher's file: only their subjects, named after them */
  var wb=XLSX.utils.book_new(),used={summary:1},sum=[[ex.name+' · marks'+by],[],['Class','Section','Students','Subjects','Subjects not entered','Average %']],sheets=[],any=false;
  order.forEach(function(k){
    var g=groups[k],regs=g.regs.slice().sort(function(a,b){return (a.createdAt||0)-(b.createdAt||0)||(a.subject||'').localeCompare(b.subject||'');});
    var rolls=[],names={},seen={};
    regs.forEach(function(c){c.students.forEach(function(st){if(!seen[st.roll]){seen[st.roll]=1;rolls.push(st.roll);}if(st.name&&!names[st.roll])names[st.roll]=st.name;});});
    var ents=regs.map(function(c){return emOf(c.id,eid);});if(ents.some(Boolean))any=true;
    var head=['Roll','Name'].concat(regs.map(function(c,i){return (c.subject||'Register')+(ents[i]?' ('+ents[i].total+')':'');})).concat(['Obtained','Total','%']);
    var rows=[[g.head+(g.sec?' · '+g.sec:'')+' · '+ex.name+by],head],SG=0,SM=0;
    rolls.forEach(function(roll){
      var row=[roll,names[roll]||''],got=0,max=0;
      regs.forEach(function(c,i){var st=c.students.filter(function(x){return x.roll===roll;})[0],e=ents[i],v=st&&e?e.marks[st.id]:null;
        if(v==null){row.push('');return;}row.push(v);if(markNum(v)!=null){got+=v;max+=e.total;}else max+=e.total;});
      row.push(max?Math.round(got*100)/100:'',max||'',max?Math.round(got/max*1000)/10:'');SG+=got;SM+=max;rows.push(row);
    });
    var ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=[{wch:10},{wch:24}].concat(head.slice(2).map(function(){return {wch:14};}));
    sheets.push([mxSheetName(g.head,g.sec,used),ws]);
    sum.push([g.head,g.sec.replace(/^Section /,''),rolls.length,regs.length,ents.filter(function(x){return !x;}).length,SM?Math.round(SG/SM*1000)/10:'']);
  });
  var ss=XLSX.utils.aoa_to_sheet(sum);ss['!cols']=[{wch:34},{wch:10},{wch:10},{wch:10},{wch:18},{wch:12}];
  XLSX.utils.book_append_sheet(wb,ss,'Summary');
  sheets.forEach(function(p){XLSX.utils.book_append_sheet(wb,p[1],p[0]);});
  XLSX.writeFile(wb,'GCS-'+(ex.name.replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-')||'exam')+(mine?'-'+String(ui.email).split('@')[0].replace(/[^\w.\-]+/g,''):'')+(SHIFT==='all'?'':'-'+SHIFT)+'.xlsx');
  toast(any?'Excel downloaded: '+ex.name+', '+order.length+' section'+(order.length===1?'':'s')+'.':'Excel downloaded, but no marks are entered for '+ex.name+' yet.');
}
function regMonthsView(c){
  if(attHidden())return '<section class="empty"><h2>Attendance is turned off</h2><p class="muted">'+(attOff()?'Attendance is turned off for now.':'The registrar has turned off attendance for teachers for now.')+'</p></section>';
  var months=Object.keys((S.mt&&S.mt[c.id])||{}).filter(monthVisible).sort();
  var open=openMonths().filter(function(m){return months.indexOf(m)<0;});
  var h='<div class="stack">';
  var btns=months.concat(open).filter(function(v,i,a){return a.indexOf(v)===i;}).sort();
  if(btns.length&&!attHidden())h+='<div class="row">'+btns.map(function(m){return '<button class="btn small" data-act="attopen" data-cid="'+esc(c.id)+'" data-m="'+m+'">'+(canEditMonth(c,m)?'Enter ':'View ')+esc(fmtMonth(m))+'</button>';}).join('')+'</div>';
  if(!months.length||!c.students.length)return h+'<section class="empty"><h2>Nothing entered yet</h2><p class="muted">Open a month from Attendance and enter the totals. They appear here.</p></section></div>';
  var thr=c.threshold==null?75:c.threshold;
  h+='<div class="tbl-wrap"><table><thead><tr><th>Student</th>'+months.map(function(m){return '<th>'+esc(fmtMonthShort(m))+'</th>';}).join('')+'<th>Total</th></tr></thead><tbody>'+c.students.map(function(st){
    var P=0,H=0;
    var cells=months.map(function(m){var e=mtOf(c.id,m),v=e&&e.att[st.id];if(v==null)return '<td class="mono">–</td>';P+=+v;H+=e.delivered;return '<td class="mono">'+v+'/'+e.delivered+'</td>';}).join('');
    var pc=H?P/H*100:null;
    return '<tr><td class="nm" dir="auto">'+rollBtn(c.id,st.roll)+' '+esc(st.name)+'</td>'+cells+'<td class="mono"><b class="'+(pc!=null&&pc<thr?'short':'')+'">'+pctText(pc)+'</b></td></tr>';
  }).join('')+'</tbody></table></div>';
  return h+'</div>';
}
function blankDraft(){return {year:'',prog:'Other',name:'',subjects:[],subIn:'',secText:'',sections:[]};}
function isMgr(){return !!(ui.admin&&(ui.admin.manager||ui.admin.super));}
function myAssign(c,date){return (c.assign||[]).some(function(a){return a.email===ui.email&&a.from<=date&&(!a.to||date<=a.to);});}
function dayBy(cid,date){return (S.by&&S.by[cid]&&S.by[cid][date])||'';}
/* Months the registrar has closed: closed_months table does not exist. */
function isClosed(d){return false;}
function closedFor(d){return false;}
function closedNote(d){return '';}
function teacherMinDate(){return '';}
function canEdit(c,date){
  if(isMgr())return true;
  if(isFuture(date))return false;
  if(ui.noAssign)return true;
  return myAssign(c,date);
}
function lockReason(c,date){
  if(isFuture(date))return 'Future dates cannot be marked.';
  return 'You are not assigned to this class on this date, so you can only view it.';
}
function cls(){return ui.view==='adminclass'?ui.admC:S.classes[ui.cid];}
function isFuture(d){return d>todayISO();}
function activeClasses(){return Object.keys(S.classes).map(function(k){return S.classes[k];}).filter(function(c){return !c.archived&&!c.ext;});}
/* Reports also see classes loaded only for a teacher's student lookup (ext). */
/* Shift switch: a register belongs to the chosen shift when it has students of that shift. Lists people see
   (classes, sections, reports) hide the others; checks across the college (roll numbers, merging) use every register. */
function inShift(c){
  if(SHIFT==='all')return true;
  /* BS: Morning and Evening are separate sections; the name decides, not the students in it. */
  if(yearLevel(yearOf(splitName(c.name).head))==='bs')return (/\(Evening\)$/.test(c.name)?'Evening':'Morning')===SHIFT;
  if(c.students.length>0)return true;
  if(allOf(c).length)return false;
  var m=/\((Morning|Evening)\)$/.exec(c.name);return !m||m[1]===SHIFT; /* empty registers show in both shifts, unless named for one */
}
function allReportClasses(){return Object.keys(S.classes).map(function(k){return S.classes[k];}).filter(function(c){return !c.archived;});}
function reportClasses(){return allReportClasses().filter(inShift);}
function regsOfR(head,sec){return reportClasses().filter(function(c){var s=splitName(c.name);return s.head===head&&(sec==null||s.sec===sec);});}
/* Which shift a section (its registers) belongs to, from its students; an empty one from its name, e.g. "IP1 (Evening)". */
function regsShift(regs){
  /* BS: Morning and Evening are separate sections, so the name decides. */
  if(regs&&regs[0]&&yearLevel(yearOf(splitName(regs[0].name).head))==='bs')return /\(Evening\)$/.test(regs[0].name)?'Evening':'Morning';
  var m=0,e=0;(regs||[]).forEach(function(c){allOf(c).forEach(function(st){if(st.shift==='Evening')e++;else m++;});});
  if(m&&e)return 'Morning & Evening';if(m)return 'Morning';if(e)return 'Evening';
  var x=regs&&regs[0]&&/\((Morning|Evening)\)$/.exec(regs[0].name);return x?x[1]:'';
}
/* Empty sections have no shift yet: they show in both shifts until students are added. */
function shiftTag(sh){return '<span class="chip shtag'+(sh==='Evening'?' ev':sh==='Morning'?' mo':'')+'"'+(sh?'':' title="No students yet, so it shows in both shifts"')+'>'+esc(sh||'No students yet')+'</span>';}
function classList(){return activeClasses().filter(inShift).filter(function(c){return isMgr()||!!ui.admin||ui.noAssign||(c.assign||[]).some(function(a){return a.email===ui.email;});}).sort(function(a,b){return (a.createdAt||0)-(b.createdAt||0);});}
function dayOf(cid,date){return (S.att[cid]&&S.att[cid][date])||{};}
function dayCounts(c,date){var m=dayOf(c.id,date),P=0,A=0,L=0;c.students.forEach(function(s){var v=m[s.id];if(v==='P')P++;else if(v==='A')A++;else if(v==='L')L++;});return {P:P,A:A,L:L,N:c.students.length,U:c.students.length-P-A-L};}

/* ---------- saving to Supabase ---------- */
function saveText(){return {idle:'',saving:'Saving…',saved:'Saved',error:'Not saved'}[ui.save]||'';}
function setSave(s){ui.save=s;var el=document.getElementById('saveState');if(el){el.textContent=saveText();el.className='save'+(s==='error'?' err':'');}}
var chain=Promise.resolve(),inflight=0,hadError=false,dayTimers={};
function chk(r){if(r&&r.error)throw r.error;return r;}
function settle(){if(!inflight&&!Object.keys(dayTimers).length)setSave(hadError?'error':'saved');}
function run(fn){
  inflight++;setSave('saving');
  chain=chain.then(fn).then(function(){inflight--;settle();},function(e){
    inflight--;hadError=true;console.error(e);setSave('error');
    toast('Could not save the last change. Check your connection, then reload the page.');
  });
}
function encodeDay(c,day){
  var len=0;c.students.forEach(function(s){if(day[s.id]&&s.idx+1>len)len=s.idx+1;});
  if(!len)return '';
  var arr=[];for(var i=0;i<len;i++)arr.push('-');
  c.students.forEach(function(s){if(day[s.id])arr[s.idx]=day[s.id];});
  return arr.join('');
}
var dayChanges={};
function recordDayChange(cid,date,sid,v){
  var k=cid+'|'+date;
  (dayChanges[k]||(dayChanges[k]={}))[sid]=v||'';
}
async function saveDay(cid,date){
  var k=cid+'|'+date;
  var currentChanges=dayChanges[k];
  if(!currentChanges||!Object.keys(currentChanges).length)return;
  var toSend=Object.assign({},currentChanges);
  try{
    chk(await sb.rpc('save_day',{p_class:cid,p_day:date,p_changes:toSend}));
    if(dayChanges[k]){
      Object.keys(toSend).forEach(function(sid){
        if(dayChanges[k][sid]===toSend[sid])delete dayChanges[k][sid];
      });
      if(!Object.keys(dayChanges[k]).length)delete dayChanges[k];
    }
    var bm=(S.by||(S.by={}));(bm[cid]||(bm[cid]={}));
    bm[cid][date]=ui.email;
  }catch(e){
    // Keep unsaved changes in dayChanges[k] and re-throw so run() displays error toast
    throw e;
  }
}
function persistDay(cid,date){
  var k=cid+'|'+date;setSave('saving');clearTimeout(dayTimers[k]);
  dayTimers[k]=setTimeout(function(){delete dayTimers[k];run(function(){return saveDay(cid,date);});},350);
}
function flushDays(){
  Object.keys(dayTimers).forEach(function(k){
    clearTimeout(dayTimers[k]);delete dayTimers[k];
    var p=k.split('|');run(function(){return saveDay(p[0],p[1]);});
  });
}
async function insertStudents(cid,list){
  for(var i=0;i<list.length;i+=400){
    var rows=list.slice(i,i+400).map(function(s){return {id:s.id,class_id:cid,idx:s.idx,roll:s.roll,name:s.name||'',shift:s.shift==='Evening'?'Evening':'Morning',
      father_name:s.father||null,father_phone:s.phone||null,board_roll:s.board||null};});
    chk(await sb.from('students').insert(rows));
  }
}
function dbCreateClass(c){
  run(async function(){
    chk(await sb.from('classes').insert({id:c.id,name:c.name,subject:c.subject||'',threshold:c.threshold,leave_as_present:c.leaveAsPresent,next_idx:c.nextIdx}));
    await insertStudents(c.id,c.students);
  });
}
function dbUpdateClass(c){
  run(async function(){chk(await sb.from('classes').update({name:c.name,subject:c.subject||'',threshold:c.threshold,leave_as_present:c.leaveAsPresent}).eq('id',c.id));});
}
function dbUpdateStudent(s,details){
  var u={roll:s.roll,name:s.name||'',shift:s.shift==='Evening'?'Evening':'Morning'};
  if(details){u.father_name=s.father||null;u.father_phone=s.phone||null;u.info_updated_by=ui.email;u.info_updated_at=new Date().toISOString();}
  run(async function(){chk(await sb.from('students').update(u).eq('id',s.id));});
}
function dbDeleteClass(id){
  run(async function(){chk(await sb.from('classes').delete().eq('id',id));});
}

/* ---------- loading from Supabase ---------- */
async function fetchAll(table,orders,onPage){
  /* The server sends at most 1000 rows per request. Get the first page with the total count,
     then fetch all the remaining pages at once instead of one after another. */
  var step=1000;
  function page(from,withCount){
    var q=sb.from(table).select('*',withCount?{count:'exact'}:undefined);
    orders.forEach(function(o){q=q.order(o);});
    return q.range(from,from+step-1).then(function(r){chk(r);if(onPage)onPage();return r;});
  }
  var first=await page(0,true),out=first.data||[];
  if(out.length<step)return out;
  var total=first.count;
  if(typeof total!=='number'){ /* no count: fall back to one page after another */
    for(var from=step;;from+=step){var r=await page(from);out=out.concat(r.data||[]);if(!r.data||r.data.length<step)break;}
    return out;
  }
  /* A few pages at a time, so a slow database is not flooded. */
  var froms=[];for(var f=step;f<total;f+=step)froms.push(f);
  var reqs=froms,rest=[];
  for(var b=0;b<froms.length;b+=4)rest=rest.concat(await Promise.all(froms.slice(b,b+4).map(function(x){return page(x);})));
  rest.forEach(function(r){out=out.concat(r.data||[]);});
  /* Rows added while fetching: pick up anything past the counted total. */
  if(rest.length&&rest[rest.length-1].data&&rest[rest.length-1].data.length===step){
    for(var g=reqs.length*step+step;;g+=step){var r2=await page(g);out=out.concat(r2.data||[]);if(!r2.data||r2.data.length<step)break;}
  }
  return out;
}
/* onTick (optional) is called once per page fetched and once per extra query, to drive a progress bar. */
async function loadAll(quiet,onTick){
  var t=onTick||null;
  var res=await Promise.all([fetchAll('classes',['id'],t),fetchAll('students',['id'],t),fetchAll('attendance_days',['class_id','day'],t),fetchAll('class_teachers',['id'],t).catch(function(){return null;}),fetchAll('closed_months',['month'],t).catch(function(){return null;}),fetchAll('programs',['sort_no','name'],t).catch(function(){return null;}),fetchAll('attendance_months',['month'],t).catch(function(){return null;}),fetchAll('monthly_totals',['class_id','month'],t).catch(function(){return null;}),fetchAll('app_settings',['key'],t).catch(function(){return null;}),fetchAll('exams',['created_at'],t).catch(function(){return null;}),fetchAll('exam_marks',['class_id','exam_id'],t).catch(function(){return null;})]);
  ui.noExams=(res[9]===null||res[10]===null);
  var exams=(res[9]||[]).map(function(r){return {id:r.id,name:r.name,total:r.total_marks||100,pass:r.pass_pct==null?33:+r.pass_pct,open:!!r.open,created:r.created_at||'',level:r.level==='bs'?'bs':'inter'};}),em={};
  (res[10]||[]).forEach(function(r){(em[r.class_id]||(em[r.class_id]={}))[r.exam_id]={total:r.total||100,marks:r.marks||{},by:r.updated_by||'',at:r.updated_at||''};});
  var next={classes:{},att:{},by:{},closed:{}};
  ui.noSettings=(res[8]===null);next.setLoaded=true;
  next.marksLock=true; /* default: submitted marks are locked */
  (res[8]||[]).forEach(function(r){if(r.key==='attendance_hidden')next.attHidden=r.value===true;if(r.key==='demo_mode')next.demo=r.value===true;if(r.key==='marks_lock')next.marksLock=r.value!==false;if(r.key==='attendance_off')next.attOff=r.value===true;if(r.key==='student_portal')next.portal=r.value===true;if(r.key==='class_defs'&&Array.isArray(r.value))next.classDefs=r.value;if(r.key==='class_order'&&r.value&&typeof r.value==='object')next.classOrder=r.value;if(r.key==='college_name')next.college=typeof r.value==='string'?r.value:'';if(r.key==='app_url')next.appUrl=typeof r.value==='string'?r.value:'';});
  ui.noMonthly=(res[6]===null||res[7]===null);next.months={};next.mt={};
  (res[6]||[]).forEach(function(r){next.months[r.month]=!!r.open;});
  (res[7]||[]).forEach(function(r){(next.mt[r.class_id]||(next.mt[r.class_id]={}))[r.month]={delivered:r.delivered||0,att:r.attended||{},by:r.updated_by||'',at:r.updated_at||''};});
  ui.noPrograms=(res[5]===null);next.programs=(res[5]||[]).map(function(p){return {id:p.id,name:p.name,subjects:p.subjects||[],core:p.core!==false,sort_no:p.sort_no||0,level:p.level==='bs'?'bs':'inter'};});
  ui.progLevel=!!(res[5]&&res[5].length&&('level' in res[5][0])); /* bs-semesters.sql has run: programs have a level */
  ui.noLocks=(res[4]===null);(res[4]||[]).forEach(function(r){next.closed[r.month]=1;});
  ui.noAssign=(res[3]===null);
  if(res[0].length)ui.canArchive=('archived_at' in res[0][0]);
  res[0].forEach(function(c){
    next.classes[c.id]={id:c.id,name:c.name,subject:c.subject||'',code:c.course_code||'',threshold:c.threshold,leaveAsPresent:!!c.leave_as_present,nextIdx:c.next_idx||0,students:[],assign:[],createdAt:Date.parse(c.created_at)||0,archived:!!c.archived_at};
  });
  (res[3]||[]).forEach(function(a){var c=next.classes[a.class_id];if(c)c.assign.push({id:a.id,email:a.teacher_email,from:a.from_day,to:a.to_day||null});});
  res[1].forEach(function(s){var c=next.classes[s.class_id];if(c)c.students.push({id:s.id,idx:s.idx,roll:s.roll,name:s.name||'',father:s.father_name||'',phone:s.father_phone||'',board:s.board_roll||'',shift:s.shift==='Evening'?'Evening':'Morning',pp:s.prior_present||0,ph:s.prior_held||0});});
  Object.keys(next.classes).forEach(function(k){next.classes[k].students.sort(function(a,b){return a.idx-b.idx;});});
  res[2].forEach(function(d){
    var c=next.classes[d.class_id];if(!c)return;
    var m={};
    c.students.forEach(function(s){var ch=d.marks.charAt(s.idx);if(ch==='P'||ch==='A'||ch==='L')m[s.id]=ch;});
    if(Object.keys(m).length){(next.att[c.id]||(next.att[c.id]={}))[d.day]=m;}
    if(d.marked_by)(next.by[c.id]||(next.by[c.id]={}))[d.day]=d.marked_by;
  });
  next.exams=exams;next.em=em;ui.rptLoaded={};ui.rptErr='';
  var nr=await sb.from('notifications').select('*').eq('recipient',ui.email).order('created_at',{ascending:false}).limit(100);
  ui.noNotif=!!nr.error;next.notifs=nr.data||[];if(t)t();
  var mr=await sb.from('marks_change_requests').select('*').order('created_at',{ascending:false}).limit(2000);
  ui.noMcr=!!mr.error;next.mcr=mr.data||[];if(t)t();
  var prr=await sb.from('paper_reports').select('*').order('created_at',{ascending:false}).limit(2000);
  ui.noPr=!!prr.error;next.pr=prr.data||[];if(t)t();
  if(quiet&&refreshBlocked())return false; /* the user started editing while we fetched: keep their state */
  S=next;lastLoad=Date.now();saveAttCache();
  return true;
}
/* ---------- keeping data fresh: marks, attendance and requests saved by other users appear without reloading ----------
   A quiet refresh runs when the tab comes back into view, on menu navigation, and every 2 minutes while visible.
   It never runs while something is being saved or edited, or while the cursor is in a text field. */
var lastLoad=0,refreshing=false;
function refreshBlocked(){
  if(ui.auth!=='in'||ui.loading||ui.demoBusy||inflight||Object.keys(dayTimers).length)return true;
  if((ui.ee&&(ui.ee.dirty||ui.ee.saving))||(ui.ae&&ui.ae.dirty))return true;
  var a=document.activeElement;if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return true;
  return !!document.querySelector('dialog[open]');
}
function quietRefresh(maxAge){
  if(refreshing||refreshBlocked()||Date.now()-lastLoad<maxAge)return;
  refreshing=true;
  loadAll(true).then(function(ok){refreshing=false;if(ok&&!refreshBlocked())render();},function(e){refreshing=false;console.error('Background refresh failed',e);});
}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')quietRefresh(30000);});
window.addEventListener('focus',function(){quietRefresh(30000);});
setInterval(function(){if(document.visibilityState==='visible')quietRefresh(120000);},30000);
/* ---------- live updates: when anyone saves marks, attendance, students, exams or settings, every open page reloads
   its data quietly within a few seconds (Supabase realtime; needs realtime.sql run once). Changes come in bursts,
   e.g. while a teacher types, so reloads wait 1.5 s for quiet and run at most once every 10 s. They also wait while
   this user is typing or has unsaved work (refreshBlocked); the 2-minute refresh above is the fallback. ---------- */
var LIVE_TABLES=['exam_marks','monthly_totals','attendance_days','students','classes','class_teachers','exams','app_settings','notifications','marks_change_requests','attendance_months','programs'];
var liveCh=null,liveTimer=null,liveState='';
function liveStart(){
  if(liveCh||ui.auth!=='in'||!sb.channel)return;
  liveCh=sb.channel('live-'+Math.random().toString(36).slice(2));
  LIVE_TABLES.forEach(function(t){liveCh.on('postgres_changes',{event:'*',schema:'public',table:t},liveKick);});
  liveCh.subscribe(function(st){var was=liveState;liveState=st;if((was==='SUBSCRIBED')!==(st==='SUBSCRIBED'))liveBadge();});
}
function liveStop(){clearTimeout(liveTimer);liveTimer=null;if(liveCh){try{sb.removeChannel(liveCh);}catch(e){}liveCh=null;}liveState='';}
function liveKick(){clearTimeout(liveTimer);liveTimer=setTimeout(liveRun,1500);}
function liveRun(){
  liveTimer=null;if(ui.auth!=='in')return;
  var wait=refreshing||refreshBlocked()?3000:Math.max(0,10000-(Date.now()-lastLoad));
  if(wait){liveTimer=setTimeout(liveRun,wait);return;}
  quietRefresh(0);
}
/* The "Live" dot in the menu, updated without a full redraw. */
function liveHtml(){return liveState==='SUBSCRIBED'?'<span class="live-dot" title="Live: changes by others appear within seconds">Live</span>':'';}
function liveBadge(){var el=document.getElementById('liveBadge');if(el)el.innerHTML=liveHtml();}
function startLoad(){
  ui.loading=true;ui.loadError='';render();
  ui.mustPw=false;
  /* Still on a starting password (START_PW, or the older 123456)? Then they must choose their own before using the app. */
  sb.rpc('my_password_is_default').then(function(r){if(!r.error&&r.data===true){ui.mustPw=true;ui.pw={cur:START_PW,n1:'',n2:'',msg:'',busy:false};render();}},function(){});
  loadAll().then(function(){ui.loading=false;render();},function(e){
    console.error(e);ui.loading=false;ui.loadError='Could not load your classes. Check your connection and try again.';render();
  });
}

/* ---------- sign in ---------- */
function friendlyAuthError(m){
  if(/database error|sign ?up|gcslahore|not allowed|hook|access_denied/i.test(m||''))return 'That Google account is not allowed. Sign in with your @'+DOMAIN+' account.';
  return m||'';
}
function handleSession(session){
  if(!session){
    if(ui.auth!=='out'){ui.auth='out';ui.userId=null;ui.email='';S={classes:{},att:{}};ui.view='home';ui.cid=null;ui.admin=null;ui.admC=null;render();}
    return;
  }
  var email=String(session.user.email||'').toLowerCase();
  if(!collegeEmail(email)){
    ui.authError='Only @'+DOMAIN+' accounts can use this app. You signed in as '+email+'.';
    sb.auth.signOut();return;
  }
  if(ui.userId===session.user.id&&ui.auth==='in')return;
  ui.userId=session.user.id;ui.email=email;ui.auth='in';ui.authError='';
  ui.admin=null;
  if(!ui.pendingRoute){var rv=routeFromUrl();if(rv&&rv!=='home')ui.pendingRoute=rv;}
  setTimeout(startLoad,0);
  setTimeout(checkAdmin,0);
}
function signIn(){
  ui.authError='';
  try{var rv=routeFromUrl();if(rv&&rv!=='home')sessionStorage.setItem('hz-route',rv);}catch(e){}
  sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname,queryParams:{hd:DOMAIN,prompt:'select_account'}}})
    .then(function(r){if(r&&r.error){ui.authError='Could not start Google sign-in. Try again.';render();}});
}
function signOut(){flushDays();chain.then(function(){return sb.auth.signOut();});}

/* ---------- students, classes ---------- */
function parseStudents(text,existing){
  var out=[],n=existing.length;
  text.split(/\r?\n/).map(function(l){return l.trim();}).filter(Boolean).forEach(function(line){
    var roll='',name='';
    if(line.indexOf('\t')>=0){
      var tIdx=line.indexOf('\t');
      var p1=line.slice(0,tIdx).trim(),p2=line.slice(tIdx+1).trim();
      if(!/\d/.test(p1)&&/\d/.test(p2)){roll=p2;name=p1;}
      else{roll=p1;name=p2;}
    }else if(line.indexOf('|')>=0){
      var barIdx=line.indexOf('|');
      var b1=line.slice(0,barIdx).trim(),b2=line.slice(barIdx+1).trim();
      if(!/\d/.test(b1)&&/\d/.test(b2)){roll=b2;name=b1;}
      else{roll=b1;name=b2;}
    }else if(/^(\S*\d\S*)\s*,\s*(.+)$/.test(line)){
      var m1=line.match(/^(\S*\d\S*)\s*,\s*(.+)$/);
      roll=m1[1];name=m1[2];
    }else if(/^([^,]+?)\s*,\s*(\S*\d\S*)$/.test(line)){
      var m2=line.match(/^([^,]+?)\s*,\s*(\S*\d\S*)$/);
      roll=m2[2];name=m2[1];
    }else{
      var m3=line.match(/^(\S*\d\S*)\s+(.+)$/);
      if(m3){roll=m3[1];name=m3[2];}
      else if(/^\S*\d\S*$/.test(line)){roll=line;} /* a lone roll number such as "103" */
      else{name=line;}
    }
    n++;var auto=!roll;if(auto)roll=String(n);
    out.push({id:newId(),roll:roll.slice(0,40),name:name.slice(0,200),auto:auto});
  });
  return out;
}
function newClass(name,subject,studentsText,genRolls){
  var typed=parseStudents(studentsText||'',[]),have={};
  typed.forEach(function(s){have[s.roll]=1;});
  (genRolls||[]).forEach(function(r){if(!have[r]){have[r]=1;typed.push({id:newId(),roll:r,name:''});}});
  var c={id:newId(),name:name.slice(0,200),subject:(subject||'').slice(0,200),threshold:75,leaveAsPresent:false,nextIdx:0,students:typed,createdAt:Date.now()};
  c.students.forEach(function(s){s.idx=c.nextIdx++;});
  S.classes[c.id]=c;
  return c;
}
function setDay(cid,date,day){
  if(isFuture(date)){toast('Attendance cannot be marked for a future date.');return;}
  var gc=S.classes[cid];if(gc&&!canEdit(gc,date)){toast(lockReason(gc,date));return;}
  var prev=(S.att[cid]&&S.att[cid][date])||{};
  var a=S.att[cid]||(S.att[cid]={}),clean={};
  Object.keys(day).forEach(function(k){if(day[k])clean[k]=day[k];});
  if(Object.keys(clean).length)a[date]=clean;else delete a[date];
  if(gc&&gc.students){
    gc.students.forEach(function(st){
      var oldV=prev[st.id]||'';
      var newV=clean[st.id]||'';
      if(oldV!==newV)recordDayChange(cid,date,st.id,newV);
    });
  }
  persistDay(cid,date);
}

/* ---------- dictated and typed roll numbers ---------- */
var NUMW={zero:0,oh:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,
  'صفر':0,'ایک':1,'دو':2,'تین':3,'چار':4,'پانچ':5,'چھ':6,'سات':7,'آٹھ':8,'نو':9,'دس':10,'گیارہ':11,'بارہ':12,'تیرہ':13,'چودہ':14,'پندرہ':15,'سولہ':16,'سترہ':17,'اٹھارہ':18,'انیس':19,'بیس':20,'تیس':30,'چالیس':40,'پچاس':50,'ساٹھ':60};
var FILLER=/^(and|also|roll|rolls|number|numbers|no|nos|present|absent|is|are|the|plus|اور|رول|نمبر)$/;
function isNumW(w){return Object.prototype.hasOwnProperty.call(NUMW,w);}
function nextTok(toks,k){while(k<toks.length&&(/^\s+$/.test(toks[k])||toks[k]==='-'))k++;return k;}
function normalizeSpoken(t){
  t=String(t).replace(/[٠-٩]/g,function(d){return d.charCodeAt(0)-0x0660;}).replace(/[۰-۹]/g,function(d){return d.charCodeAt(0)-0x06F0;}).toLowerCase();
  var toks=t.match(/[a-zؠ-يٱ-ۓ]+|\d+|\s+|[^a-z\d\sؠ-يٱ-ۓ]/g)||[],out=[],i=0;
  while(i<toks.length){
    var w=toks[i];
    if(isNumW(w)){
      var n=NUMW[w],j=i+1,k=nextTok(toks,j);
      if(n>=20&&n%10===0&&k<toks.length&&isNumW(toks[k])&&NUMW[toks[k]]>=1&&NUMW[toks[k]]<=9){n+=NUMW[toks[k]];j=k+1;}
      else if(n>=1&&n<=9&&toks[k]==='hundred'){
        n*=100;j=k+1;var k3=nextTok(toks,j);if(toks[k3]==='and')k3=nextTok(toks,k3+1);
        if(k3<toks.length&&isNumW(toks[k3])){
          var m=NUMW[toks[k3]];
          if(m>=20&&m%10===0){n+=m;j=k3+1;var k4=nextTok(toks,j);if(k4<toks.length&&isNumW(toks[k4])&&NUMW[toks[k4]]>=1&&NUMW[toks[k4]]<=9){n+=NUMW[toks[k4]];j=k4+1;}}
          else if(m>=1&&m<=19){n+=m;j=k3+1;}
        }
      }
      out.push(String(n));i=j;continue;
    }
    if(FILLER.test(w)){out.push(' ');i++;continue;}
    out.push(w);i++;
  }
  return out.join('').replace(/(\d+)\s*(?:-|–|—|to|through|thru|till|until|تا)\s*(\d+)/g,'$1-$2');
}
function norm(s){return String(s).toLowerCase().replace(/\s+/g,' ').trim();}
function parseQuick(c,text){
  var ids=new Set(),unmatched=[],st=c.students;
  function byRoll(t){
    var n=norm(t),ex=st.filter(function(s){return norm(s.roll)===n;});
    if(ex.length)return ex;
    if(/^\d+$/.test(n)){var v=parseInt(n,10);return st.filter(function(s){return /^\d+$/.test(s.roll)&&parseInt(s.roll,10)===v;});}
    return [];
  }
  function byRange(t){
    var m=t.match(/^(\d+)\s*(?:-|–|—|to)\s*(\d+)$/i);if(!m)return null;
    var a=+m[1],b=+m[2];if(a>b){var x=a;a=b;b=x;}
    return st.filter(function(s){return /^\d+$/.test(s.roll)&&+s.roll>=a&&+s.roll<=b;});
  }
  normalizeSpoken(text).split(/[\n,;،\t]+/).map(function(p){return p.trim();}).filter(Boolean).forEach(function(piece){
    var h=byRoll(piece);
    if(h.length){h.forEach(function(s){ids.add(s.id);});return;}
    var r=byRange(piece);
    if(r){if(r.length)r.forEach(function(s){ids.add(s.id);});else unmatched.push(piece);return;}
    if(/\s/.test(piece)){
      var subs=piece.split(/\s+/),ok=[],bad=false;
      subs.forEach(function(sub){var a=byRoll(sub);if(!a.length){var b=byRange(sub);a=b||[];}if(a.length)ok=ok.concat(a);else bad=true;});
      if(!bad&&ok.length){ok.forEach(function(s){ids.add(s.id);});return;}
    }
    unmatched.push(piece);
  });
  return {ids:ids,unmatched:unmatched};
}
function computeQuick(c,r){
  var day=Object.assign({},dayOf(c.id,ui.date));
  var listed=ui.qWho==='present'?'P':'A',other=ui.qWho==='present'?'A':'P';
  c.students.forEach(function(s){
    if(r.ids.has(s.id))day[s.id]=listed;
    else if(ui.qOthers&&day[s.id]!=='L')day[s.id]=other;
  });
  return day;
}
function quickPreviewHTML(c,r){
  if(!ui.quick.trim())return '<p class="hint">Type, paste or speak roll numbers only, like <span class="mono">1, 4, 7-12</span>. Separate them with commas, spaces or new lines. Spoken numbers such as “seven to twelve” are converted for you.</p>';
  var day=computeQuick(c,r),P=0,A=0,L=0;
  c.students.forEach(function(s){var v=day[s.id];if(v==='P')P++;else if(v==='A')A++;else if(v==='L')L++;});
  var matched=c.students.filter(function(s){return r.ids.has(s.id);});
  var h='<p><b>'+matched.length+'</b> matched · result: <span class="chip P">'+P+' present</span> <span class="chip A">'+A+' absent</span>'+(L?' <span class="chip L">'+L+' leave</span>':'')+'</p>';
  if(matched.length)h+='<div class="names">'+matched.map(function(s){return '<span dir="auto">'+esc(s.roll)+(s.name?' · '+esc(s.name):'')+'</span>';}).join('')+'</div>';
  if(r.unmatched.length)h+='<p class="warn">No student with roll number: '+r.unmatched.map(function(u){return '<span class="mono">'+esc(u)+'</span>';}).join(', ')+'</p>';
  return h;
}
function updateQuickPreview(){
  var el=document.getElementById('quickPreview'),btn=document.getElementById('applyQ');
  if(!el||!ui.cid||!cls())return;
  var r=parseQuick(cls(),ui.quick);
  el.innerHTML=quickPreviewHTML(cls(),r);
  if(btn)btn.disabled=r.ids.size===0;
}

/* ---------- reports ---------- */
function monthsOf(c){var a=S.att[c.id]||{},m={};Object.keys(a).forEach(function(d){m[d.slice(0,7)]=1;});return Object.keys(m).sort().reverse();}
function sessionDates(c,period){
  return sessionDates0(c,period);
}
function sessionDates0(c,period){
  var a=S.att[c.id]||{};
  return Object.keys(a).filter(function(d){return (period==='all'||d.indexOf(period)===0)&&c.students.some(function(s){return a[d][s.id];});}).sort();
}
var ALLTIME=true;
function hasPrior(c){return c.students.some(function(x){return x.ph>0;});}
function stats(c,dates,sid){
  var P=0,A=0,L=0,a=S.att[c.id]||{};
  dates.forEach(function(d){var v=a[d]&&a[d][sid];if(v==='P')P++;else if(v==='A')A++;else if(v==='L')L++;});
  if(ALLTIME){var st0=c.students.filter(function(x){return x.id===sid;})[0];if(st0&&st0.ph){P+=st0.pp;A+=Math.max(0,st0.ph-st0.pp);}}
  var held=P+A+L,num=P+(c.leaveAsPresent?L:0);
  return {P:P,A:A,L:L,held:held,pct:held?num/held*100:null};
}
function csvCell(v){v=String(v==null?'':v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}
/* Monthly Excel for the registrar: one sheet per section, every subject's held / present / % per student.
   Teachers get only the registers they can see. */
function mxMonths(){var m={};if(!ui.noMonthly&&Object.keys(S.months||{}).length)Object.keys(S.months).forEach(function(x){m[x]=1;});else m[curMonth()]=1;openMonths().forEach(function(x){m[x]=1;});Object.keys(S.mt||{}).forEach(function(cid){Object.keys(S.mt[cid]).forEach(function(x){m[x]=1;});});return Object.keys(m).filter(monthVisible).sort().reverse();}
function lockBlock(){
  return '';
}
function toggleMonth(){}
function monthExportCard(){
  if(attHidden()||!classList().length)return '';
  var ms=mxMonths();if(!ui.mx||ms.indexOf(ui.mx)<0)ui.mx=ms[0];
  return '<section class="card"><h3>Monthly attendance</h3><p class="hint">Excel file, one sheet per section: each student&#39;s lectures delivered, attended and % in every subject.'+(isMgr()?'':' Only your registers are included.')+'</p>'+
  '<div class="row"><label class="lbl" style="flex:1;min-width:160px"><span class="sr">Month</span><select class="field" id="mxSel">'+ms.map(function(m){return '<option value="'+m+'"'+(ui.mx===m?' selected':'')+'>'+esc(fmtMonth(m))+'</option>';}).join('')+'</select></label><button class="btn primary" data-act="mxdo">Download Excel</button></div>'+lockBlock()+'</section>';
}
function mxSheetName(head,sec,used){
  var n=(head.replace(/^First Year · /,'1st ').replace(/^Second Year · /,'2nd ').replace(/^(\d)(st|rd|th) Semester · /,'S$1 ').replace(/ · /g,' ')+(sec?' '+sec.replace(/^Section /,''):'')).replace(/[\[\]:*?\/\\]/g,'').slice(0,31),b=n,i=2;
  while(used[n.toLowerCase()]){var suf=' ('+(i++)+')';n=b.slice(0,31-suf.length)+suf;}
  used[n.toLowerCase()]=1;return n;
}
function exportMonth(){
  var m=ui.mx||todayISO().slice(0,7),mName=fmtMonth(m),groups={},order=[];
  ALLTIME=false;
  classList().forEach(function(c){var p=splitName(c.name),k=p.head+'|'+p.sec;if(!groups[k]){groups[k]={head:p.head,sec:p.sec,regs:[]};order.push(k);}groups[k].regs.push(c);});
  if(!order.length){toast('No classes to export.');return;}
  order.sort(function(a,b){return a.localeCompare(b,undefined,{numeric:true});});
  var wb=XLSX.utils.book_new(),used={summary:1},sum=[['Attendance · '+mName],[],['Class','Section','Students','Subjects','Subjects not entered','Attendance %','Students below minimum']],sheets=[],anyMarked=false;
  order.forEach(function(k){
    var g=groups[k],regs=g.regs.slice().sort(function(a,b){return (a.createdAt||0)-(b.createdAt||0)||(a.subject||'').localeCompare(b.subject||'');});
    var thr=regs[0].threshold==null?75:regs[0].threshold,rolls=[],names={},seen={};
    regs.forEach(function(c){c.students.forEach(function(st){var rk=String(st.roll).trim();if(!seen[rk.toLowerCase()]){seen[rk.toLowerCase()]=1;rolls.push(rk);}if(st.name&&!names[rk.toLowerCase()])names[rk.toLowerCase()]=st.name;});});
    rolls.sort(function(a,b){return a.localeCompare(b,undefined,{numeric:true});});
    var ents=regs.map(function(c){return mtOf(c.id,m);}),title=g.head+(g.sec?' · '+g.sec:'')+' · '+mName;
    var r1=['Roll','Name'],r2=['',''],merges=[{s:{r:0,c:0},e:{r:0,c:5+regs.length*3}},{s:{r:1,c:0},e:{r:2,c:0}},{s:{r:1,c:1},e:{r:2,c:1}}];
    regs.forEach(function(c,i){r1.push(c.subject||'Register','','');r2.push('Delivered','Attended','%');merges.push({s:{r:1,c:2+i*3},e:{r:1,c:4+i*3}});});
    var tc=2+regs.length*3;r1.push('Total','','','Below '+thr+'%');r2.push('Delivered','Attended','%','');merges.push({s:{r:1,c:tc},e:{r:1,c:tc+2}},{s:{r:1,c:tc+3},e:{r:2,c:tc+3}});
    var rows=[[title],r1,r2],low=0,TH=0,TP=0;
    rolls.forEach(function(roll){
      var rk=roll.toLowerCase(),row=[roll,names[rk]||''],H=0,P=0;
      regs.forEach(function(c,i){
        var st=c.students.filter(function(x){return String(x.roll).trim().toLowerCase()===rk;})[0],e=ents[i],v=st&&e?e.att[st.id]:null;
        if(v==null){row.push('','','');return;}
        var d=e.delivered;H+=d;P+=v;
        row.push(d,v,d?Math.round(v/d*1000)/10:'');
      });
      var pc=H?Math.round(P/H*1000)/10:'';row.push(H,P,pc,pc!==''&&pc<thr?'Yes':'');if(pc!==''&&pc<thr)low++;TH+=H;TP+=P;
      rows.push(row);
    });
    var foot=['','Lectures delivered'];regs.forEach(function(c,i){foot.push(ents[i]?ents[i].delivered:'Not entered','','');if(ents[i])anyMarked=true;});rows.push([],foot);
    var ws=XLSX.utils.aoa_to_sheet(rows);ws['!merges']=merges;
    ws['!cols']=[{wch:10},{wch:24}].concat(r1.slice(2).map(function(){return {wch:8};}));
    sheets.push([mxSheetName(g.head,g.sec,used),ws]);
    sum.push([g.head,g.sec?g.sec.replace(/^Section /,''):'Whole class',rolls.length,regs.length,ents.filter(function(x){return !x;}).length,TH?Math.round(TP/TH*1000)/10:'',low]);
  });
  var ss=XLSX.utils.aoa_to_sheet(sum);ss['!cols']=[{wch:34},{wch:10},{wch:10},{wch:10},{wch:18},{wch:13},{wch:22}];
  XLSX.utils.book_append_sheet(wb,ss,'Summary');
  sheets.forEach(function(p){XLSX.utils.book_append_sheet(wb,p[1],p[0]);});
  XLSX.writeFile(wb,'GCS-attendance-'+m+(SHIFT==='all'?'':'-'+SHIFT)+'.xlsx');
  toast(anyMarked?'Excel downloaded: '+order.length+' section'+(order.length===1?'':'s')+', '+mName+'.':'Excel downloaded, but nothing is entered for '+mName+' yet.');
}
function exportCsv(){
  var c=cls();if(!c)return;
  ALLTIME=ui.period==='all';
  var dates=sessionDates(c,ui.period);
  var rows=[['Roll','Name','Present','Absent','Attendance %'].concat(dates)];
  c.students.forEach(function(s){
    var t=stats(c,dates,s.id),a=S.att[c.id]||{};
    rows.push([s.roll,s.name,t.P,t.A,t.pct==null?'':Math.round(t.pct*10)/10].concat(dates.map(function(d){return (a[d]&&a[d][s.id])||'';})));
  });
  var csv='﻿'+rows.map(function(r){return r.map(csvCell).join(',');}).join('\r\n');
  var fname=(c.name.replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-')||'class')+'-attendance-'+(ui.period==='all'?'all':ui.period)+'.csv';
  var url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  var a=document.createElement('a');a.href=url;a.download=fname;document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(url);},3000);
  toast('CSV downloaded.');
}

/* ---------- roll numbers from a pattern ---------- */
function addSubject(quiet){
  var d=ui.draft,have={};d.subjects.forEach(function(s){have[s.toLowerCase()]=1;});
  d.subIn.split(',').map(function(s){return s.trim().slice(0,200);}).filter(Boolean).forEach(function(s){if(!have[s.toLowerCase()]){have[s.toLowerCase()]=1;d.subjects.push(s);}});
  d.subIn='';if(quiet)return;render();var el=document.getElementById('subIn');if(el)el.focus();
}
function genResult(existing){
  var g=ui.gen,ex={};(existing||[]).forEach(function(s){ex[s.roll]=1;});
  if(g.from.trim()===''&&g.to.trim()===''){return {list:[],msg:'Optional. Example: from 604, to 1200, step 4 gives 604, 608, 612 … 1200.'};}
  var a=parseInt(g.from,10),b=parseInt(g.to,10),st=parseInt(g.step.trim()===''?'1':g.step,10);
  if(isNaN(a)||isNaN(b)||isNaN(st)||st<1){return {list:[],error:true,msg:'Enter whole numbers for From and To, and a Step of 1 or more.'};}
  if(b<a){return {list:[],error:true,msg:'“To” must be the same as or larger than “From”.'};}
  if(Math.floor((b-a)/st)+1>1500){return {list:[],error:true,msg:'That makes more than 1,500 roll numbers. Use a smaller range.'};}
  var skip={};
  normalizeSpoken(g.skip||'').split(/[\s,;]+/).forEach(function(tok){
    var m=tok.match(/^(\d+)-(\d+)$/);
    if(m){var x=+m[1],y=Math.min(+m[2],x+5000);for(;x<=y;x++)skip[x]=1;}
    else if(/^\d+$/.test(tok))skip[+tok]=1;
  });
  var list=[],dup=0;
  for(var n=a;n<=b;n+=st){if(skip[n])continue;if(ex[String(n)]){dup++;continue;}list.push(String(n));}
  if(!list.length){return {list:[],error:dup===0,msg:dup?'These roll numbers are already in the class.':'Nothing is left after skipping.'};}
  return {list:list,msg:list.length+' roll numbers: '+list.slice(0,3).join(', ')+(list.length>3?' … '+list[list.length-1]:'')+'.'+(dup?' '+dup+' already in the class, left out.':'')};
}
function genBlock(existing){
  var g=ui.gen,r=genResult(existing);
  return '<div class="gen"><h3>Generate roll numbers</h3><p class="hint">For classes whose roll numbers follow a pattern. Students are added with roll numbers only. You can add names later.</p>'+
  '<div class="gen-grid"><label class="lbl">From<input class="field mono" id="genFrom" inputmode="numeric" value="'+esc(g.from)+'"></label><label class="lbl">To<input class="field mono" id="genTo" inputmode="numeric" value="'+esc(g.to)+'"></label><label class="lbl">Step<input class="field mono" id="genStep" inputmode="numeric" value="'+esc(g.step)+'"></label></div>'+
  '<label class="lbl">Skip these (optional)<input class="field mono" id="genSkip" value="'+esc(g.skip)+'" placeholder="e.g. 700, 744, 800-812"></label>'+
  '<p class="hint'+(r.error?' warn':'')+'" id="genInfo">'+esc(r.msg)+'</p></div>';
}

/* ---------- toast ---------- */
var toastTimer=null,toastUndo=null;
function toast(msg,undo){
  toastUndo=undo||null;
  toastEl.innerHTML='<span>'+esc(msg)+'</span>'+(undo?'<button data-act="toastundo">Undo</button>':'');
  toastEl.hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){toastEl.hidden=true;toastUndo=null;},undo?9000:4500);
}

/* ---------- views ---------- */
function topbar(title,sub,back,noShift){
  return '<header class="top">'+(back?'<button class="icon-btn" data-act="'+(back==='admin'?'adminhome':typeof back==='string'?back:'home')+'" aria-label="Back">←</button>':'')+
    '<div class="ttl"><h1 dir="auto">'+esc(title)+(SHIFT==='all'||noShift?'':' <span class="shift-badge" title="Only '+esc(shiftWord().toLowerCase())+' students are shown. Change it in the menu.">'+esc(shiftWord())+'</span>')+'</h1>'+(sub?'<p class="sub">'+esc(sub)+'</p>':'')+(noShift?'':shiftSeg())+'</div>'+
    '<span class="save'+(ui.save==='error'?' err':'')+'" id="saveState" aria-live="polite">'+saveText()+'</span></header>';
}
function viewSignIn(){
  return '<main class="signin"><div><h1>GCS Register</h1><p class="muted" style="margin-top:6px">Attendance, exam marks and results for teachers and the registrar.</p></div>'+
    '<form class="card" id="loginForm" autocomplete="on"><label class="lbl">Username<input class="field" id="loginEmail" type="email" inputmode="email" autocapitalize="off" autocomplete="username" placeholder="name@'+esc(DOMAIN)+'" value="'+esc(ui.loginEmail||'')+'" required></label>'+
    '<label class="lbl">Password<input class="field" id="loginPass" type="password" autocomplete="current-password" value="'+esc(ui.loginPass||'')+'" required></label>'+
    '<button class="btn primary" type="submit"'+(ui.signingIn?' disabled':'')+'>'+(ui.signingIn?'Signing in…':'Sign in')+'</button>'+
    /* No self-service reset: the registrar sets a new password for the teacher. */
    '<details class="forgot"><summary>Forgot your password?</summary><p class="hint">Contact the registrar&#39;s office. The registrar will set a new password for you, which you can change after signing in (menu → Change password).</p>'+'</details></form>'+
    (GOOGLE_LOGIN?'<button class="btn" data-act="signin">Sign in with Google</button>':'')+
    (ui.authError?'<p class="hint warn" role="alert">'+esc(ui.authError)+'</p>':'')+'</main>';
}
/* ---------- menu ---------- */
var ICONS={
  home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  att:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8.5 15l2 2 4-4"/>',
  classes:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v16"/>',
  sections:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  teachers:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.8 2.7 2.5 3 5.2"/>',
  assign:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5 1.6 0 3 .5 4.1 1.4"/><path d="M19 14v6M16 17h6"/>',
  exams:'<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 17h4.5"/>',
  bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  attreport:'<circle cx="9" cy="7.5" r="3.5"/><path d="M2.5 21c.6-3.8 3.1-6 6.5-6 1.4 0 2.6.4 3.6 1"/><rect x="14" y="12" width="8" height="9" rx="1.5"/><path d="M14 15h8M16.5 17.8l1.2 1.2 2-2"/>',
  report:'<circle cx="12" cy="7.5" r="3.5"/><path d="M5 21c.6-3.8 3.4-6 7-6s6.4 2.2 7 6"/><path d="M16.5 3.5l1.2 1.2 2.3-2.3"/>',
  reports:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  results:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14.5h18M9 9v11M15 9v11"/>',
  admins:'<path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  settings:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>'
};
function navItems(){
  var it=[{v:'home',label:'Dashboard'}];
  if(!attHidden())it.push({v:'att',label:'Attendance'});
  it.push({v:'exams',label:'Exams',badge:isMgr()?(ui.noMcr?0:mcrPending().length)+(ui.noPr?0:prPending().length):0});
  if(!ui.noNotif&&(!ui.admin||(S.notifs||[]).length))it.push({v:'notifs',label:'Notifications',icon:'bell',badge:unreadNotifs()});
  if(isMgr())it.push({v:'results',label:'Results',icon:'results'});
  if(!isMgr())it.push({v:'exreport',label:'Exam report',icon:'report'}); /* the registrar reaches it inside Results */
  if(!attHidden())it.push({v:'attreport',label:'Attendance report',icon:'attreport'});
  it.push({v:'classes',label:isMgr()||ui.admin?'Classes':'My classes'});
  if(isMgr())it.push({v:'sections',label:'Sections',icon:'sections'});
  if(ui.admin)it.push({v:'teachers',label:'Teachers'});
  if(ui.admin&&!attOff())it.push({v:'admin',label:'Reports',icon:'reports'});
  if(ui.admin&&ui.admin.super)it.push({v:'manage',label:'Admins',icon:'admins'});
  if(isMgr())it.push({v:'settings',label:'Settings',icon:'settings'});
  return it;
}
function navSection(){
  var v=ui.view;
  if(v==='admin'||v==='adminclass')return 'admin';
  if(v==='attmonth'||v==='attentry')return 'att';
  if(v==='examentry'&&ui.eeFrom==='results')return 'results';
  if(v==='exreport'&&isMgr())return 'results';
  if(v==='exam'||v==='examentry')return 'exams';
  if(v==='class'||v==='new'||v==='newsec')return ui.lastTop||'classes';
  if(v==='sections'||v==='sectiondetail')return 'sections';
  return v;
}
function viewNav(){
  var cur=navSection(),role=ui.admin?(ui.admin.super?'Super admin':ui.admin.manager?'Manager':'Admin'):'Teacher';
  return '<nav class="nav" aria-label="Main menu"><div class="brand">GCS Register'+(S.demo?' <span class="demo-badge" title="Demo mode is on: test marks and attendance are shown">DEMO</span>':'')+'<span id="liveBadge">'+liveHtml()+'</span></div>'+
    shiftSeg()+navItems().map(function(n){
    return '<button data-act="nav" data-v="'+n.v+'"'+(cur===n.v?' aria-current="page"':'')+'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[n.icon||n.v]+'</svg><span>'+esc(n.label)+'</span>'+(n.badge?'<span class="badge" aria-label="'+n.badge+' new">'+n.badge+'</span>':'')+'</button>';
  }).join('')+'<div class="who"><b>'+esc(role)+'</b><br>'+esc(ui.email)+'<br><button class="linkbtn" data-act="nav" data-v="password">Change password</button><br><button class="linkbtn" data-act="signout">Sign out</button></div></nav>';
}

/* ---------- dashboard ---------- */
function statusChip(c,t){return attHidden()?'':mtChip(c,curMonth());}
function classCard(c,t){
  var k=dayCounts(c,t);
  return '<li><button class="class-card" data-act="open" data-cid="'+esc(c.id)+'"><span class="cc-top"><span><span class="cc-name" dir="auto">'+esc(dispName(c.name))+'</span><br><span class="cc-sub">'+(c.subject?esc(c.subject)+' · ':'')+k.N+' students</span></span>'+statusChip(c,t)+'</span><span class="bar"><i class="P" style="flex:'+k.P+'"></i><i class="A" style="flex:'+k.A+'"></i><i class="L" style="flex:'+k.L+'"></i><i class="U" style="flex:'+k.U+'"></i></span></button></li>';
}
function currentTeacher(c,t){var a=(c.assign||[]).filter(function(a){return a.from<=t&&(!a.to||t<=a.to);})[0];return a?a.email:'';}
function teacherLabel(em){var r=(ui.tp.list||[]).filter(function(x){return x.email===em;})[0];return r&&r.name?r.name:em.split('@')[0];}
/* Shimmering placeholder cards shown while the registers load. */
function skeletonHtml(n){
  n=n||4;var cards='';
  for(var i=0;i<n;i++)cards+='<li class="skel-card"><span class="skel skel-title"></span><span class="skel skel-line"></span><span class="skel skel-line short"></span></li>';
  return '<div class="stack" role="status" aria-live="polite"><span class="sr-only">Loading your registers…</span>'+
    '<div class="skel-tabs"><span class="skel"></span><span class="skel"></span></div>'+
    '<ul class="classes skel-list" aria-hidden="true">'+cards+'</ul></div>';
}
function loadingBody(){
  if(ui.loading)return skeletonHtml();
  if(ui.loadError)return '<section class="empty"><p class="warn">'+esc(ui.loadError)+'</p><div class="row"><button class="btn primary" data-act="reload">Try again</button></div></section>';
  return '';
}
/* Sections, registers and students in each shift, whatever shift is chosen in the menu. A register counts in a shift
   when it has students of that shift; an empty one by its name, e.g. "(Evening)", else in both. */
function shiftSplit(){
  var out={Morning:{sec:0,reg:0,stu:0},Evening:{sec:0,reg:0,stu:0}},secs={};
  activeClasses().filter(function(c){return isMgr()||!!ui.admin||ui.noAssign||(c.assign||[]).some(function(a){return a.email===ui.email;});}).forEach(function(c){
    var n={Morning:0,Evening:0};allOf(c).forEach(function(st){n[st.shift==='Evening'?'Evening':'Morning']++;});
    if(!n.Morning&&!n.Evening){var m=/\((Morning|Evening)\)$/.exec(c.name);if(m)n[m[1]]=-1;else{n.Morning=-1;n.Evening=-1;}}
    var g=secs[c.name]||(secs[c.name]={Morning:-2,Evening:-2});
    ['Morning','Evening'].forEach(function(x){if(n[x]){out[x].reg++;g[x]=Math.max(g[x],n[x]);}});
  });
  Object.keys(secs).forEach(function(k){['Morning','Evening'].forEach(function(x){var v=secs[k][x];if(v>-2){out[x].sec++;if(v>0)out[x].stu+=v;}});});
  return out;
}
/* Dashboard: students in each programme (year · class) and, opened, in each of its sections, by shift. Both shifts whatever the menu shows. */
function distData(){
  var secs={};
  activeClasses().forEach(function(c){
    var n={M:0,E:0};allOf(c).forEach(function(st){n[st.shift==='Evening'?'E':'M']++;});
    var g=secs[c.name]||(secs[c.name]={name:c.name,regs:0,M:0,E:0});g.regs++;g.M=Math.max(g.M,n.M);g.E=Math.max(g.E,n.E);
  });
  var heads={};
  Object.keys(secs).forEach(function(k){var g=secs[k],sp=splitName(k),H=heads[sp.head]||(heads[sp.head]={head:sp.head,secs:[],regs:0,M:0,E:0});
    g.sec=sp.sec;H.secs.push(g);H.regs+=g.regs;H.M+=g.M;H.E+=g.E;});
  return sortHeads(Object.keys(heads)).map(function(k){var H=heads[k];H.secs.sort(function(a,b){return numCmp(a.sec,b.sec);});return H;});
}
function distCard(){
  var D=distData();if(!D.length)return '';
  var tot={M:0,E:0,regs:0,secs:0},byYear={};
  D.forEach(function(H){tot.M+=H.M;tot.E+=H.E;tot.regs+=H.regs;tot.secs+=H.secs.length;var y=yearOf(H.head);(byYear[y]||(byYear[y]=[])).push(H);});
  var max=Math.max.apply(null,D.map(function(H){return H.M+H.E;}).concat([1]));
  var bar=function(M,E,mx){return '<span class="bar dist-bar" title="Morning '+M+', Evening '+E+'"><i class="P" style="flex:'+M+'"></i><i class="L" style="flex:'+E+'"></i><i class="U" style="flex:'+Math.max(0,mx-M-E)+'"></i></span>';};
  var nums=function(x){return '<td class="mono">'+x.M+'</td><td class="mono">'+x.E+'</td><td class="mono"><b>'+(x.M+x.E)+'</b></td>';};
  return '<section class="card dist"><h3 style="margin:0 0 4px">Students by programme and section</h3>'+
    '<p class="hint" style="margin:0 0 10px">Both shifts. <span class="dist-key"><i class="P"></i>Morning</span> <span class="dist-key"><i class="L"></i>Evening</span> Open a programme to see its sections.</p>'+
    Object.keys(byYear).sort(function(a,b){return YEARS.indexOf(a)-YEARS.indexOf(b);}).map(function(y){
      var L=byYear[y],yt={M:0,E:0,secs:0,regs:0};L.forEach(function(H){yt.M+=H.M;yt.E+=H.E;yt.secs+=H.secs.length;yt.regs+=H.regs;});
      return '<h4 class="dist-year">'+esc(y)+' <span class="hint">'+yt.secs+' sections · '+(yt.M+yt.E)+' students</span></h4>'+
        '<div class="tbl-wrap"><table class="dist-tbl"><thead><tr><th>Programme</th><th>Sections</th><th>Registers</th><th>Morning</th><th>Evening</th><th>Students</th><th class="dist-bcol"></th></tr></thead><tbody>'+
        L.map(function(H){
          var key='dist|'+H.head,open=!!(ui.open||{})[key],smax=Math.max.apply(null,H.secs.map(function(g){return g.M+g.E;}).concat([1]));
          return '<tr class="dist-prog"><td><button class="linkbtn dist-tog" data-act="tog" data-k="'+esc(key)+'" aria-expanded="'+open+'"><span class="chev" aria-hidden="true"></span>'+esc(secLabel(H.head))+'</button></td><td class="mono">'+H.secs.length+'</td><td class="mono">'+H.regs+'</td>'+nums(H)+'<td class="dist-bcol">'+bar(H.M,H.E,max)+'</td></tr>'+
            (open?H.secs.map(function(g){return '<tr class="dist-sec"><td>'+esc(g.sec||'(no section)')+'</td><td></td><td class="mono">'+g.regs+'</td>'+nums(g)+'<td class="dist-bcol">'+bar(g.M,g.E,smax)+'</td></tr>';}).join(''):'');
        }).join('')+'<tr class="total"><td><b>'+esc(y)+'</b></td><td class="mono">'+yt.secs+'</td><td class="mono">'+yt.regs+'</td>'+nums(yt)+'<td class="dist-bcol"></td></tr></tbody></table></div>';
    }).join('')+
    '<p class="hint" style="margin:10px 0 0"><b>Whole college:</b> '+tot.secs+' sections, '+tot.regs+' registers, '+(tot.M+tot.E)+' students ('+tot.M+' morning, '+tot.E+' evening).</p></section>';
}
function viewHome(){
  var list=classList(),mine=myRegs(),h=topbar('Dashboard',fmtLong(todayISO()),false),wait=loadingBody();
  if(wait)return h+wait;
  var groups={},students=0;list.forEach(function(c){if(!groups[c.name]){groups[c.name]=1;students+=c.students.length;}});
  var om=openMonths(),cm=curMonth(),done=mine.filter(function(c){return mtStatus(c,cm).state==='done';}).length;
  h+='<div class="stack">';
  var un=!ui.admin?unreadNotifs():0;
  if(un)h+='<section class="card notif new" role="status"><h3 style="margin:0 0 4px">'+((S.notifs||[]).filter(function(n){return !n.read_at;}).every(function(n){return n.kind==='assigned';})?'You have been given a new subject':'You have new notifications')+'</h3><p class="hint" style="margin:0 0 8px">'+un+' new notification'+(un===1?'':'s')+'. Open them to see the details.</p><button class="btn primary" data-act="nav" data-v="notifs">View notifications</button></section>';
  var sp=shiftSplit(),spl=function(k){return '<span class="shsplit">'+['Morning','Evening'].map(function(x){return '<span class="'+(x===SHIFT?'cur':'')+'">'+x+' <b>'+sp[x][k]+'</b></span>';}).join('')+'</span>';};
  h+='<div class="tally tiles"><div><b>'+Object.keys(groups).length+'</b><small>Sections</small>'+spl('sec')+'</div><div><b>'+list.length+'</b><small>Registers</small>'+spl('reg')+'</div><div><b>'+students+'</b><small>Students</small>'+spl('stu')+'</div>'+(attHidden()?'':'<div><b>'+done+'<span class="of">/'+mine.length+'</span></b><small>'+esc(fmtMonthShort(cm))+' entered</small></div>')+'</div>';
  if(isMgr())h+='<div class="row">'+(attOff()?'':'<button class="btn primary" data-act="nav" data-v="att">Attendance months</button>')+'<button class="btn'+(attOff()?' primary':'')+'" data-act="newclass">+ Add class</button>'+(attOff()?'':'<button class="btn" data-act="nav" data-v="admin">Reports</button>')+'</div>';
  if(!list.length){
    h+=isMgr()?'<section class="empty"><h2>Add your first class</h2><p class="muted">Choose the year, class and subjects, then add its sections. Add students on the Sections page and assign teachers from Classes.</p><div class="row"><button class="btn primary" data-act="newclass">Add a class</button></div></section>'
      :'<section class="empty"><h2>No classes assigned yet</h2><p class="muted">Your manager adds classes and assigns them to teachers. Once a class is assigned to you it appears here.</p></section>';
  }else if(attHidden()){
    /* Attendance is hidden from teachers: no month cards on the dashboard. */
  }else if(ui.noMonthly){
    h+='<section class="empty"><h2>No month is open yet</h2><p class="muted">'+(isMgr()?'Monthly attendance is being switched on for the college. Please check again shortly.':'The registrar opens a month when its attendance is due.')+'</p></section>';
  }else if(!om.length){
    h+='<section class="empty"><h2>No month is open</h2><p class="muted">'+(isMgr()?'Open a month in Attendance so teachers can enter it.':'The registrar opens a month when its attendance is due.')+'</p>'+(isMgr()?'<div class="row"><button class="btn primary" data-act="nav" data-v="att">Open a month</button></div>':'')+'</section>';
  }else{
    h+='<section><h2 style="margin-bottom:10px">Open for entry</h2><ul class="classes">'+om.map(function(m){
      return '<li><button class="class-card" data-act="attmonth" data-m="'+m+'"><span class="cc-top"><span><span class="cc-name">'+esc(fmtMonth(m))+'</span><br><span class="cc-sub">'+(seesAllMonths()?'All registers':'Your subjects')+'</span></span></span>'+monthProgress(mine,m)+'</button></li>';
    }).join('')+'</ul></section>';
  }
  var oe=list.length&&!ui.noExams?(S.exams||[]).filter(function(x){return x.open&&examVisible(x);}):[];
  if(oe.length)h+='<section><h2 style="margin-bottom:10px">Exams open for marks</h2><ul class="classes">'+oe.map(function(ex){
    return '<li><button class="class-card" data-act="exopen" data-id="'+esc(ex.id)+'"><span class="cc-top"><span><span class="cc-name">'+esc(ex.name)+'</span><br><span class="cc-sub">'+(seesAllMonths()?'All '+LEVEL_LABEL[exLevel(ex)]+' registers':'Your subjects')+'</span></span></span>'+exProgress(mine.filter(function(c){return !noMarks(c)&&exFits(c,ex);}),ex)+'</button></li>';
  }).join('')+'</ul></section>';
  if(ui.admin&&list.length)h+=distCard();
  return h+'</div><p class="hint signed">Signed in as '+esc(ui.email)+' · <button class="linkbtn" data-act="nav" data-v="password">Change password</button> · <button class="linkbtn" data-act="signout">Sign out</button></p>';
}

/* ---------- classes, grouped by year · class → section → subjects ---------- */
function splitName(n){var p=n.split(' · '),i=p.length>=3&&/^Section /.test(p[p.length-1])?p.length-1:-1;return i<0?{head:n,sec:''}:{head:p.slice(0,i).join(' · '),sec:p[i]};}
/* Teachers: one flat list of their own subjects. No year tabs, collapsible groups or "with a teacher" counts
   (every subject here is theirs). The year is shown only when they teach in more than one. */
function viewMyClasses(){
  var t=todayISO(),list=classList(),h=topbar('My classes',list.length?list.length+' subject'+(list.length===1?'':'s')+' assigned to you':'Your subjects',false);
  var years=YEARS.filter(function(y){return list.some(function(c){return c.name.indexOf(y)===0;});}),showYear=years.length>1;
  h+='<div class="stack">'+monthExportCard();
  if(!list.length)return h+(SHIFT!=='all'?'<section class="empty"><h2>No '+esc(shiftWord().toLowerCase())+' classes</h2><p class="muted">None of your subjects has '+(SHIFT==='Morning'?'morning':'evening')+'-shift students. Choose another shift in the menu.</p></section></div>':
    '<section class="empty"><h2>No classes assigned yet</h2><p class="muted">The registrar assigns subjects to teachers. Once one is assigned to you it appears here.</p></section></div>');
  var num=function(a,b){return a.localeCompare(b,undefined,{numeric:true});};
  var tiles=list.slice().sort(function(a,b){return num(a.name,b.name)||(a.subject||'').localeCompare(b.subject||'');});
  return h+'<div class="card"><ul class="subrows">'+tiles.map(function(c){
    var sp=splitName(c.name),y=yearOf(c.name),hd=sp.head.indexOf(y+' · ')===0?sp.head.slice(y.length+3):sp.head,n=c.students.length;
    return '<li><div class="subrow"><button class="subopen" data-act="open" data-cid="'+esc(c.id)+'"><span><b>'+esc(hd)+'</b>'+(secShow(sp.head,sp.sec)?' · <b>'+esc(secShow(sp.head,sp.sec))+'</b>':'')+(showYear?' <span class="hint">('+esc(y)+')</span>':'')+
      '<br><span class="tline">'+esc(c.subject||'Register')+' · '+n+' student'+(n===1?'':'s')+'</span></span>'+statusChip(c,t)+'</button></div></li>';
  }).join('')+'</ul></div></div>';
}
function viewClasses(){
  if(!isMgr()&&!ui.admin){var w0=loadingBody();return w0?topbar('My classes','',false)+w0:viewMyClasses();}
  var h=topbar('Classes','Programs and their subjects',false,true),wait=loadingBody();
  if(wait)return h+wait;
  /* Programs and subjects are the same for both shifts, so the shift does not filter this page. */
  var all=activeClasses(),cnt={};YEARS.forEach(function(y){cnt[y]=allHeads().filter(function(hd){return hd.indexOf(y+' · ')===0;}).length;});
  /* Open on a year that has classes, unless the user picked one. */
  if(!ui.cFilterSet&&!cnt[ui.cFilter||YEARS[0]]){var fy=YEARS.filter(function(y){return cnt[y];})[0];if(fy)ui.cFilter=fy;}
  var f=ui.cFilter||YEARS[0],list=all.filter(function(c){return !f||c.name.indexOf(f)===0;});
  var heads={},order=[];
  list.forEach(function(c){var s=splitName(c.name);if(!heads[s.head]){heads[s.head]={};order.push(s.head);}if(c.subject)heads[s.head][c.subject]=1;});
  /* Classes added without sections yet. */
  classDefs().forEach(function(d){if(d.head.indexOf(f+' · ')!==0)return;if(!heads[d.head]){heads[d.head]={};order.push(d.head);(d.subjects||[]).forEach(function(x){heads[d.head][x]=1;});}});
  sortHeads(order);
  var pc=cnt;
  h+=yearTabs(f,'cfilter',function(y){return pc[y]+' program'+(pc[y]===1?'':'s');});
  h+='<div class="stack">'+(isMgr()?'<div class="row"><button class="btn primary" data-act="newclass">+ Add class</button></div>':'');
  if(!order.length)return h+'<section class="empty"><p class="muted">'+(f?'No '+esc(f)+' classes yet.':'No classes yet.')+'</p></section>'+'</div>';
  var mgr=isMgr(),E=ui.ce;
  h+=order.map(function(hd){
    var subs=Object.keys(heads[hd]).sort(),dk='h|'+hd,nAll=regsOf(hd).length;
    if(E&&E.kind==='head'&&E.head===hd)return '<section class="cgroup">'+editHeadForm(E)+'</section>';
    return '<section class="card'+(mgr?' cdrag':'')+'" data-hd="'+esc(hd)+'"'+(mgr?' draggable="true"':'')+'><div class="row" style="justify-content:space-between;align-items:flex-start;gap:10px">'+(mgr?'<button type="button" class="draghandle" title="Drag to change the order (or focus and press the Up / Down arrow keys)" aria-label="Move '+esc(hd)+'. Use the Up and Down arrow keys"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></button>':'')+'<div style="flex:1;min-width:0"><h3 style="margin:0">'+esc(hd.indexOf(f+' · ')===0?hd.slice(f.length+3):hd)+'</h3>'+(nAll?'':'<p class="hint" style="margin:4px 0 0">No sections yet. Add them on the <button type="button" class="linkbtn" data-act="nav" data-v="sections">Sections</button> page.</p>')+
      '<ul class="picks" style="margin:8px 0 0">'+(subs.length?subs.map(function(x){return '<li style="padding:4px 12px">'+esc(x)+'</li>';}).join(''):'<li style="padding:4px 12px" class="muted">No subjects</li>')+'</ul></div>'+
      (mgr?'<div class="row" style="gap:6px"><button class="btn small" data-act="ceh" data-h="'+esc(hd)+'">Edit</button><button class="btn small danger'+(ui.cdel===dk?' armed':'')+'" data-act="cdel" data-k="'+esc(dk)+'">'+(ui.cdel===dk?(nAll?'Tap again to delete '+nAll+' register'+(nAll===1?'':'s'):'Tap again to delete'):'Delete')+'</button></div>':'')+
      '</div></section>';
  }).join('');
  return h+'</div>';
}

/* Classes are saved on their own (year, name, subjects) in app_settings.class_defs, so a class can exist before it has sections. */
function classDefs(){return Array.isArray(S.classDefs)?S.classDefs:[];}
function classDef(hd){return classDefs().filter(function(d){return d.head===hd;})[0]||null;}
function saveClassDefs(list){
  S.classDefs=list;
  return sb.from('app_settings').upsert({key:'class_defs',value:list,updated_by:ui.email,updated_at:new Date().toISOString()},{onConflict:'key'}).then(chk);
}
/* Every class: from its section registers plus the ones saved without sections. */
function allHeads(){var seen={},out=[];activeClasses().forEach(function(c){var hd=splitName(c.name).head;if(!seen[hd]){seen[hd]=1;out.push(hd);}});classDefs().forEach(function(d){if(!seen[d.head]){seen[d.head]=1;out.push(d.head);}});return out;}
/* Program order on Classes (and in program lists): set by dragging, saved per year in app_settings.class_order. */
function progOrderIdx(hd){var y=yearOf(hd),p=hd.slice(y.length+3),L=(S.classOrder||{})[y]||[],i=L.indexOf(p);if(i>=0)return i;var pr=progByName(p);return 1000+(pr&&pr.sort_no!=null?pr.sort_no:500);}
function sortHeads(a){return a.sort(function(x,z){var yx=yearOf(x),yz=yearOf(z);if(yx!==yz)return YEARS.indexOf(yx)-YEARS.indexOf(yz);return progOrderIdx(x)-progOrderIdx(z)||x.localeCompare(z);});}
function saveClassOrder(heads){
  if(!heads.length||!isMgr())return;
  var y=yearOf(heads[0]),o=Object.assign({},S.classOrder||{});
  o[y]=heads.map(function(h){return h.slice(y.length+3);});S.classOrder=o;render();
  run(async function(){chk(await sb.from('app_settings').upsert({key:'class_order',value:o,updated_by:ui.email,updated_at:new Date().toISOString()},{onConflict:'key'}));});
}
function cdragHeads(){return [].map.call(document.querySelectorAll('.cdrag'),function(el){return el.getAttribute('data-hd');});}
(function(){
  var from=null;
  function clear(){[].forEach.call(document.querySelectorAll('.cdrag'),function(el){el.classList.remove('dragging','drop-before','drop-after');});}
  document.addEventListener('dragstart',function(e){var c=e.target.closest&&e.target.closest('.cdrag');if(!c)return;from=c.getAttribute('data-hd');c.classList.add('dragging');try{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',from);}catch(x){}});
  document.addEventListener('dragover',function(e){if(!from)return;var c=e.target.closest&&e.target.closest('.cdrag');if(!c)return;e.preventDefault();
    var r=c.getBoundingClientRect(),after=e.clientY>r.top+r.height/2;
    [].forEach.call(document.querySelectorAll('.cdrag'),function(el){if(el!==c)el.classList.remove('drop-before','drop-after');});
    c.classList.toggle('drop-after',after);c.classList.toggle('drop-before',!after);});
  document.addEventListener('drop',function(e){if(!from)return;var c=e.target.closest&&e.target.closest('.cdrag');if(!c){from=null;clear();return;}e.preventDefault();
    var to=c.getAttribute('data-hd'),after=c.classList.contains('drop-after'),L=cdragHeads().filter(function(h){return h!==from;}),i=L.indexOf(to);
    if(i>=0&&to!==from){L.splice(after?i+1:i,0,from);from=null;clear();saveClassOrder(L);}else{from=null;clear();}});
  document.addEventListener('dragend',function(){from=null;clear();});
  /* Keyboard: Up / Down arrow on the handle moves the program. */
  document.addEventListener('keydown',function(e){var b=e.target.closest&&e.target.closest('.draghandle');if(!b||(e.key!=='ArrowUp'&&e.key!=='ArrowDown'))return;e.preventDefault();
    var hd=b.closest('.cdrag').getAttribute('data-hd'),L=cdragHeads(),i=L.indexOf(hd),j=i+(e.key==='ArrowUp'?-1:1);if(j<0||j>=L.length)return;
    L.splice(i,1);L.splice(j,0,hd);saveClassOrder(L);
    var nb=document.querySelector('.cdrag[data-hd="'+(window.CSS&&CSS.escape?CSS.escape(hd):hd)+'"] .draghandle');if(nb)nb.focus();});
})();
function isOpen(k,def){var v=ui.open&&ui.open[k];return v==null?def:v;}
function teachChip(n,of){return '<span class="tcount '+(n===of?'t-yes':'t-no')+'">'+n+'/'+of+' with a teacher</span>';}
function regsOf(head,sec){return activeClasses().filter(function(c){var s=splitName(c.name);return s.head===head&&(sec==null||s.sec===sec);});}
function editHeadForm(E){
  return '<div class="card" style="margin-bottom:10px"><h3>Edit class</h3>'+
  '<div class="lbl">Year'+yearPills(E.year,'ceyear')+'</div>'+
  '<label class="lbl">Class name<select class="field" id="ceProg">'+(E.year?progNames(E.year):progNames()).concat(progNames().indexOf(E.prog)>=0&&(E.year?progNames(E.year):progNames()).indexOf(E.prog)<0?[E.prog]:[]).concat(['Other']).map(function(p){return '<option'+(E.prog===p?' selected':'')+'>'+esc(p)+'</option>';}).join('')+'</select></label>'+
  (E.prog==='Other'?'<label class="lbl">Other class name<input class="field" id="ceOther" value="'+esc(E.other)+'" autocomplete="off"></label>':'')+
  (regsOf(E.head).length?'<p class="hint">Renames all '+regsOf(E.head).length+' registers in this class. Students and attendance are kept.</p>':'')+
  (E.msg?'<p class="hint warn" role="alert">'+esc(E.msg)+'</p>':'')+
  '<div class="row"><button class="btn primary" data-act="cesave">Save</button><button class="btn" data-act="cecancel">Cancel</button></div></div>';
}
function startEditHead(hd){
  var p=hd.split(' · '),yr=YEARS.indexOf(p[0])>=0?p[0]:'',rest=yr?p.slice(1).join(' · '):hd;
  ui.ce={kind:'head',head:hd,year:yr,prog:progNames().indexOf(rest)>=0?rest:'Other',other:progNames().indexOf(rest)>=0?'':rest,msg:''};ui.cdel='';render();
}
function saveClassEdit(){
  var E=ui.ce;if(!E)return;
  if(E.kind==='head'){
    var nm=E.prog==='Other'?E.other.trim():E.prog;
    if(!E.year){E.msg='Choose the year or semester.';return render();}
    if(!nm){E.msg='Enter the class name.';return render();}
    var nh=E.year+' · '+nm;
    if(nh!==E.head&&regsOf(nh).length){E.msg=nh+' already exists.';return render();}
    if(nh!==E.head&&classDef(nh)){E.msg=nh+' already exists.';return render();}
    regsOf(E.head).forEach(function(c){var s=splitName(c.name);c.name=(nh+(s.sec?' · '+s.sec:'')).slice(0,200);dbUpdateClass(c);});
    if(classDef(E.head)){var oh=E.head;run(function(){return saveClassDefs(classDefs().map(function(d){return d.head===oh?{head:nh,subjects:d.subjects}:d;}));});}
    toast('Renamed to '+nh+'.');
  }else{
    var v=E.val.trim().replace(/^section\s+/i,'');
    if(!v){E.msg='Enter the section name.';return render();}
    var ns='Section '+v;
    if(ns.toLowerCase()!==E.sec.toLowerCase()&&regsOf(E.head).some(function(c){return splitName(c.name).sec.toLowerCase()===ns.toLowerCase();})){E.msg=ns+' already exists in this class.';return render();}
    regsOf(E.head,E.sec).forEach(function(c){c.name=(E.head+' · '+ns).slice(0,200);dbUpdateClass(c);});
    toast(E.sec+' renamed to '+ns+'.');
  }
  ui.ce=null;render();
}
/* Registers with students are only hidden (archived), so students and attendance are never lost.
   Empty registers are removed for real. */
function removeRegs(regs){
  var keep=regs.filter(function(c){return c.students.length;});
  if(keep.length&&!ui.canArchive){toast('This has students, so it cannot be deleted yet. Please try again later.');return false;}
  var now=new Date().toISOString();
  /* Always archive when possible: a register's students, attendance, monthly totals and exam marks stay in the
     database (deleting a register row would cascade them away). Only very old databases without archiving delete. */
  regs.forEach(function(c){
    if(ui.canArchive||c.students.length){c.archived=true;run(async function(){chk(await sb.from('classes').update({archived_at:now}).eq('id',c.id));});}
    else{delete S.classes[c.id];delete S.att[c.id];dbDeleteClass(c.id);}
  });
  return true;
}
/* A student (roll number) belongs to one section per year. Adding them to a second section is a mistake,
   e.g. when students are moved into a Super section but left in their old one. */
function yearOf(name){return String(name||'').split(' · ')[0];}
/* How a section is shown. BS: a programme with one section shows no section ("1st Semester · BS English");
   several groups show G1 / G2; a programme with an Evening shift adds Morning / Evening ("G1 Evening").
   Intermediate keeps "Section …". The stored names stay unchanged. */
var secCnt={n:-1,m:{}};
function secInfoOf(head){var ac=activeClasses();if(secCnt.n!==ac.length){var m={};ac.forEach(function(c){var sp=splitName(c.name);if(!sp.sec)return;
  var I=m[sp.head]||(m[sp.head]={g:{},ng:0,ev:false});var b=secBase(sp.sec);if(!I.g[b]){I.g[b]=1;I.ng++;}if(/\(Evening\)$/.test(sp.sec))I.ev=true;});secCnt={n:ac.length,m:m};}
  return secCnt.m[head]||{g:{},ng:0,ev:false};}
function secBase(sec){return String(sec||'').replace(/^Section /,'').replace(/\s*\((Morning|Evening)\)$/,'');}
function secShow(head,sec){if(!sec||yearLevel(yearOf(head))!=='bs')return sec||'';
  var I=secInfoOf(head),out=[];if(I.ng>1)out.push(secBase(sec));if(I.ev)out.push(/\(Evening\)$/.test(sec)?'Evening':'Morning');return out.join(' ');}
function dispName(n){var sp=splitName(n||''),sh=secShow(sp.head,sp.sec);return sp.head+(sh?' · '+sh:'');}
function rkey(r){return String(r==null?'':r).trim().toLowerCase();}
/* Section label with its shift, for BS registers (Evening sections are separate registers). */
function shiftSecLabel(name){var sp=splitName(name||'');if(yearLevel(yearOf(sp.head))!=='bs')return secLabel(name);
  var I=secInfoOf(sp.head),g=I.ng>1?secBase(sp.sec):'',h=secLabel(sp.head);return h+(g?' · '+g:'')+' · '+(/\(Evening\)$/.test(sp.sec)?'Evening':'Morning')+' shift';}
function secLabel(name){var y=yearOf(name);return name.indexOf(y+' · ')===0?name.slice(y.length+3):name;}
function rollSections(year){
  var m={};allReportClasses().forEach(function(c){if(yearOf(c.name)!==year)return;allOf(c).forEach(function(s){var k=rkey(s.roll);if(k)(m[k]||(m[k]={}))[c.name]=1;});});return m;
}
function rollElsewhere(idx,roll,here){return Object.keys(idx[rkey(roll)]||{}).filter(function(n){return n!==here;});}
/* Remove one roll number from every subject register of a section (server-side, via remove_student),
   then drop it from the local copy. Their marks there are removed with them. */
async function removeRollFrom(secName,roll){
  var k=rkey(roll),n=0;
  var r=await sb.rpc('remove_student',{p_section:secName,p_roll:String(roll).trim()});
  if(r.error)throw r.error;
  activeClasses().forEach(function(c){if(c.name!==secName)return;
    var all=allOf(c),before=all.length;
    setAll(c,all.filter(function(s){return rkey(s.roll)!==k;}));
    n+=before-allOf(c).length;});
  return n;
}
function dupStudents(){
  var out=[];YEARS.forEach(function(y){var idx=rollSections(y);Object.keys(idx).forEach(function(k){var secs=Object.keys(idx[k]).sort();if(secs.length>1){
    var nm='',roll=k,sh={};activeClasses().forEach(function(c){if(secs.indexOf(c.name)<0)return;allOf(c).forEach(function(s){if(rkey(s.roll)===k){roll=s.roll;if(!nm&&s.name)nm=s.name;if(!sh[c.name])sh[c.name]=s.shift==='Evening'?'Evening':'Morning';}});});
    out.push({year:y,key:k,roll:roll,name:nm,secs:secs,shifts:sh});}});});
  return out.sort(function(a,b){return a.year.localeCompare(b.year)||a.roll.localeCompare(b.roll,undefined,{numeric:true});});
}
function dupBlock(){
  var d=dupStudents();if(!d.length)return '';
  return '<section class="card"><h3 class="warn">Students in more than one section</h3><p class="hint">A student should be in one section only. Choose the section each student belongs to; they are removed from the other sections, together with their marks there.</p><ul class="list">'+d.map(function(x){
    return '<li style="display:block;padding:8px 0"><b>'+esc(x.roll)+'</b>'+(x.name?' · '+esc(x.name):'')+' <span class="hint">('+esc(x.year)+')</span><div class="row" style="gap:6px;margin-top:6px">'+x.secs.map(function(s){
      var key=x.year+'|'+x.key+'|'+s,armed=ui.dupArmed===key;
      return '<button class="btn small'+(armed?' danger armed':'')+'" data-act="dupkeep" data-k="'+esc(key)+'"'+(ui.dupBusy?' disabled':'')+'>'+(armed?'Tap again: keep in '+esc(secLabel(s)):'Keep in '+esc(secLabel(s)))+(x.shifts[s]?' · '+esc(x.shifts[s]):'')+'</button>';
    }).join('')+'</div></li>';
  }).join('')+'</ul></section>';
}
async function dupKeep(key){
  if(!isMgr()||ui.dupBusy)return;
  if(ui.dupArmed!==key){ui.dupArmed=key;return render();}
  ui.dupArmed='';var p=key.split('|'),year=p[0],k=p[1],keep=p.slice(2).join('|'),idx=rollSections(year),n=0,from=[];
  ui.dupBusy=true;render();
  try{
    var secs=rollElsewhere(idx,k,keep);
    for(var i=0;i<secs.length;i++){n+=await removeRollFrom(secs[i],k);from.push(secLabel(secs[i]));}
    toast('Kept in '+secLabel(keep)+'. Removed from '+from.join(', ')+' ('+n+' register'+(n===1?'':'s')+').');
  }catch(e){
    toast('Could not fix roll '+k+': '+((e&&e.message)||e));
  }finally{ui.dupBusy=false;render();}
}
function safeNext(c){var m=c.nextIdx||0;allOf(c).forEach(function(s){if(s.idx+1>m)m=s.idx+1;});c.nextIdx=m;return m;}
function mergePlan(head,from,to){
  var src=regsOf(head,from),dst=regsOf(head,to),by={};
  dst.forEach(function(c){by[c.subject.toLowerCase()]=c;});
  var pairs=[],moveOver=[],srcSubs={};
  src.forEach(function(c){srcSubs[c.subject.toLowerCase()]=1;if(by[c.subject.toLowerCase()])pairs.push([c,by[c.subject.toLowerCase()]]);else moveOver.push(c);});
  var fillIn=dst.filter(function(c){return !srcSubs[c.subject.toLowerCase()];});
  var srcStudents=src.length?allOf(src[0]):[],dstRolls={};
  (dst[0]?allOf(dst[0]):[]).forEach(function(s){dstRolls[s.roll]=1;});
  /* Monthly totals can only be combined when both registers recorded the same lectures delivered that month. */
  var monthClash=[];
  pairs.forEach(function(p){
    var sm=(S.mt&&S.mt[p[0].id])||{},dm=(S.mt&&S.mt[p[1].id])||{};
    Object.keys(sm).forEach(function(m){var se=sm[m],de=dm[m];
      if(de&&Object.keys(se.att||{}).length&&se.delivered!==de.delivered)monthClash.push({subject:p[0].subject||'Register',month:m,from:se.delivered,to:de.delivered});});
  });
  return {src:src,dst:dst,pairs:pairs,moveOver:moveOver,fillIn:fillIn,students:srcStudents.length,clash:srcStudents.filter(function(s){return dstRolls[s.roll];}).length,monthClash:monthClash};
}
function mergeForm(M){
  var others=regsOf(M.head).map(function(c){return splitName(c.name).sec;}).filter(function(s,i,a){return s&&s!==M.from&&a.indexOf(s)===i;}).sort();
  var h='<div class="card merge"><h3>Merge '+esc(M.from)+'</h3><label class="lbl">Into<select class="field" id="mgTo"><option value="">Choose a section…</option>'+others.map(function(s){return '<option'+(M.to===s?' selected':'')+'>'+esc(s)+'</option>';}).join('')+'</select></label>';
  if(M.to){
    var P=mergePlan(M.head,M.from,M.to);
    h+='<ul class="hint mergelist"><li>'+P.students+' student'+(P.students===1?'':'s')+' move from '+esc(M.from)+' into '+esc(M.to)+', with all their attendance.</li>'+
      (P.moveOver.length?'<li>'+esc(P.moveOver.map(function(c){return c.subject;}).join(', '))+' '+(P.moveOver.length===1?'is':'are')+' only in '+esc(M.from)+', so '+(P.moveOver.length===1?'it moves':'they move')+' across, and '+esc(M.to)+'’s students are added to '+(P.moveOver.length===1?'it':'them')+'.</li>':'')+
      (P.fillIn.length&&P.students?'<li>'+esc(P.fillIn.map(function(c){return c.subject;}).join(', '))+' '+(P.fillIn.length===1?'is':'are')+' only in '+esc(M.to)+'; the moved students are added there too.</li>':'')+
      (P.clash?'<li class="warn">'+P.clash+' roll number'+(P.clash===1?' is':'s are')+' used in both sections. Both students are kept; check them afterwards.</li>':'')+
      (P.monthClash.length?'<li class="warn">Cannot merge yet: the lectures delivered differ for '+esc(P.monthClash.map(function(x){return x.subject+' in '+fmtMonth(x.month)+' ('+x.from+' in '+M.from+', '+x.to+' in '+M.to+')';}).join('; '))+'. Make them match in Attendance first.</li>':'')+
      '<li>'+esc(M.from)+' is then removed. Teacher assignments for '+esc(M.to)+' stay as they are.</li></ul>';
  }
  var blocked=M.to&&mergePlan(M.head,M.from,M.to).monthClash.length;
  return h+'<div class="row"><button class="btn primary" data-act="mgdo"'+(!M.to||M.busy||blocked?' disabled':'')+'>'+(M.busy?'Merging…':'Merge sections')+'</button><button class="btn" data-act="mgcancel"'+(M.busy?' disabled':'')+'>Cancel</button></div></div>';
}
function mergeSections(){
  var M=ui.mg;if(!M||!M.to||M.busy)return;
  var P=mergePlan(M.head,M.from,M.to),toName=M.head+' · '+M.to,snapshot=P.src.length?allOf(P.src[0]).slice():[],dstSnap=P.dst.length?allOf(P.dst[0]).slice():[];
  if(P.monthClash.length){toast('Cannot merge: lectures delivered differ between the sections for some months.');return;}
  M.busy=true;render();
  run(async function(){
    try{
      for(var i=0;i<P.pairs.length;i++){
        var s=P.pairs[i][0],d=P.pairs[i][1];safeNext(d);
        var moved=allOf(s).map(function(st){return {id:st.id,idx:d.nextIdx++,roll:st.roll,name:st.name,shift:st.shift,father:st.father,phone:st.phone,pp:st.pp||0,ph:st.ph||0};});
        if(moved.length){
          var rows=moved.map(function(st){return {id:st.id,class_id:d.id,idx:st.idx,roll:st.roll,name:st.name||''};});
          for(var k=0;k<rows.length;k+=400)chk(await sb.from('students').upsert(rows.slice(k,k+400),{onConflict:'id'}));
          chk(await sb.from('classes').update({next_idx:d.nextIdx}).eq('id',d.id));
          setAll(d,allOf(d).concat(moved));setAll(s,[]);
        }
        /* Daily marks: the students now belong to the target register, so save_day finds their new positions. */
        var days=S.att[s.id]||{};
        var dt=S.att[d.id]||(S.att[d.id]={});
        for(var date in days){
          var dayMarks=days[date];if(!Object.keys(dayMarks).length)continue;
          chk(await sb.rpc('save_day',{p_class:d.id,p_day:date,p_changes:dayMarks}));
          dt[date]=Object.assign({},dt[date]||{},dayMarks);
        }
        /* Monthly totals: add the moved students' lectures attended to the target register's month. */
        S.mt=S.mt||{};
        var sm=S.mt[s.id]||{},dm=S.mt[d.id]||(S.mt[d.id]={});
        for(var mo in sm){
          var se=sm[mo],mAtt=se.att||{};if(!Object.keys(mAtt).length)continue;
          var de=dm[mo],del=de?de.delivered:se.delivered;
          chk(await sb.rpc('save_month',{p_class:d.id,p_month:mo,p_delivered:del,p_changes:mAtt}));
          dm[mo]={delivered:del,att:Object.assign({},de?de.att:{},mAtt),by:ui.email,at:new Date().toISOString()};
        }
        /* Archive rather than delete when possible, so the source register's rows are never cascaded away. */
        if(ui.canArchive)chk(await sb.from('classes').update({archived_at:new Date().toISOString()}).eq('id',s.id));
        else chk(await sb.from('classes').delete().eq('id',s.id));
        delete S.classes[s.id];delete S.att[s.id];delete S.mt[s.id];
      }
      for(var j=0;j<P.moveOver.length;j++){var mc=P.moveOver[j];mc.name=toName.slice(0,200);chk(await sb.from('classes').update({name:mc.name}).eq('id',mc.id));
        if(dstSnap.length){safeNext(mc);var addT=dstSnap.map(function(st){return {id:newId(),roll:st.roll,name:st.name||'',shift:st.shift,idx:mc.nextIdx++};});await insertStudents(mc.id,addT);chk(await sb.from('classes').update({next_idx:mc.nextIdx}).eq('id',mc.id));setAll(mc,allOf(mc).concat(addT));}}
      for(var f=0;f<P.fillIn.length;f++){
        var fc=P.fillIn[f];if(!snapshot.length)continue;safeNext(fc);
        var add=snapshot.map(function(st){return {id:newId(),roll:st.roll,name:st.name||'',shift:st.shift,idx:fc.nextIdx++};});
        await insertStudents(fc.id,add);
        chk(await sb.from('classes').update({next_idx:fc.nextIdx}).eq('id',fc.id));
        setAll(fc,allOf(fc).concat(add));
      }
      ui.mg=null;render();toast('Merged '+M.from+' into '+M.to+'. '+P.students+' student'+(P.students===1?'':'s')+' moved with their attendance.');
    }catch(e){
      console.error(e);ui.mg=null;setSave('error');
      toast('The merge stopped part-way: '+(e.message||'could not save')+'. Nothing was deleted that had not been moved. Reloading…');
      startLoad();
    }
  });
}
/* Students are added once per section at the class level, and go into every subject register of that section. */
function asBase(){var A=ui.as;if(!A)return null;var r=regsOf(A.head,A.sec);return r.length?r[0]:null;}
function asCountText(){var b=asBase(),have={},seen={},n=0,dup=0,other=0,idx=b?rollSections(yearOf(b.name)):{};(b?allOf(b):[]).forEach(function(s){have[s.roll]=1;});
  if(ui.as.text.trim())parseStudents(ui.as.text,b?allOf(b):[]).forEach(function(s){if(seen[s.roll])return;seen[s.roll]=1;if(have[s.roll])dup++;else{n++;if(b&&rollElsewhere(idx,s.roll,b.name).length)other++;}});
  return n||dup?n+' to add.'+(dup?' '+dup+' already in this section.':'')+(other?' '+other+' '+(other===1?'is':'are')+' in another section.':''):'One per line: roll number, name. Pasting two columns from Excel or Sheets works too.';}
function asMovesBlock(A){
  if(!A.moves||!A.moves.length)return '';var M=A.moves,n=M.length;
  return '<div id="asMoves" class="card" role="alert" style="margin:10px 0"><p class="warn"><b>'+n+' student'+(n===1?' is':'s are')+' already in another section.</b> A student can be in one section only.</p>'+
    '<ul class="hint" style="margin:6px 0 10px 18px">'+M.slice(0,12).map(function(m){return '<li>'+esc(m.roll)+' · in '+esc(m.from.map(secLabel).join(', '))+'</li>';}).join('')+(n>12?'<li>and '+(n-12)+' more</li>':'')+'</ul>'+
    '<p class="hint">Move them here to take them out of their old section (their marks there are removed), or skip them.</p>'+
    '<div class="row"><button class="btn primary" data-act="asmove">Move '+(n===1?'it':'them')+' here</button><button class="btn" data-act="asskip">Skip '+(n===1?'it':'them')+'</button></div></div>';
}
function addStudentsForm(A,secs,inSection){
  var named=secs.filter(Boolean),b=asBase();
  return '<div class="card merge" style="margin-bottom:10px"><h3>Add students to '+esc(inSection?(A.sec||A.head):A.head)+'</h3>'+
  (named.length&&!inSection?'<label class="lbl">Section<select class="field" id="asSec"><option value="">Choose a section…</option>'+named.map(function(s){return '<option'+(A.sec===s?' selected':'')+'>'+esc(s)+'</option>';}).join('')+'</select></label>':'')+
  (b?'<p class="hint">'+esc(A.sec||'This class')+' has '+b.students.length+' student'+(b.students.length===1?'':'s')+'. New students go into all '+regsOf(A.head,A.sec).length+' subject registers. Roll numbers already in the section are skipped.</p>'+
    '<div class="row" style="align-items:flex-end"><label class="lbl" style="flex:0 1 150px">Roll number<input class="field mono" id="asRoll" value="'+esc(A.roll||'')+'" autocomplete="off" inputmode="numeric"></label>'+
    '<label class="lbl" style="flex:1;min-width:180px">Student name<input class="field" id="asName" value="'+esc(A.name||'')+'" autocomplete="off" dir="auto" placeholder="Zainab Malik"></label>'+
    '<div class="lbl" style="flex:0 1 200px">Shift<span class="seg shiftseg" role="group" aria-label="Shift">'+['Morning','Evening'].map(function(sh){return '<button type="button" data-act="shpick" data-k="as" data-v="'+sh+'" aria-pressed="'+((A.shift==='Evening'?'Evening':'Morning')===sh)+'">'+sh+'</button>';}).join('')+'</span></div>'+
    '<button class="btn primary" data-act="asone">Add student</button></div>'+
    '<p class="hint" style="margin-top:12px"><b>Or add many at once</b>, one per line: roll number, name. Pasting two columns from Excel works too. They get the shift chosen above ('+(A.shift==='Evening'?'Evening':'Morning')+').</p>'+
    '<label class="lbl"><span class="sr">New students</span><textarea id="asIn" placeholder="One per line: roll number, name&#10;31, Zainab Malik">'+esc(A.text)+'</textarea></label><p class="hint" id="asCount">'+asCountText()+'</p>'+genBlock(b.students):'')+
  asMovesBlock(A)+
  '<div class="row"><button class="btn primary" data-act="asdo"'+(b?'':' disabled')+'>Add students</button><button class="btn" data-act="ascancel">Cancel</button></div></div>';
}
/* Add a single student (roll number + name) and keep the form open for the next one. */
function addOneStudent(){
  var A=ui.as;if(!A||!isMgr())return;
  var roll=String(A.roll||'').trim(),name=String(A.name||'').trim().replace(/\s+/g,' ');
  if(!roll){toast('Enter the roll number.');var ri=document.getElementById('asRoll');if(ri)ri.focus();return;}
  if(/[,	|]/.test(roll)||roll.length>40){toast('The roll number cannot contain commas and must be short.');return;}
  if(!name){toast('Enter the student’s name.');var ni=document.getElementById('asName');if(ni)ni.focus();return;}
  var head=A.head,sec=A.sec,keep=A.text;
  A.text=roll+'	'+name;A.decide='';resetGen();
  addStudentsToSection();
  if(!ui.as){ui.as={head:head,sec:sec,text:keep||'',roll:'',name:'',shift:A.shift};render();var r2=document.getElementById('asRoll');if(r2)r2.focus();}
}
function addStudentsToSection(){
  var A=ui.as,b=asBase();if(!b){toast('Choose a section first.');return;}
  var gr=genResult(allOf(b));if(gr.error){toast(gr.msg);return;}
  var typed=parseStudents(A.text,allOf(b)),list=[],seen={};
  typed.forEach(function(s){if(!seen[s.roll]){seen[s.roll]=1;list.push({roll:s.roll,name:s.name,shift:A.shift==='Evening'?'Evening':'Morning'});}});
  gr.list.forEach(function(r){if(!seen[r]){seen[r]=1;list.push({roll:r,name:'',shift:A.shift==='Evening'?'Evening':'Morning'});}});
  if(!list.length){toast('Type, paste or generate at least one student.');return;}
  var regs=regsOf(A.head,A.sec),added=0,skipped=0,here=b.name,idx=rollSections(yearOf(here)),moved=0;
  var moves=list.filter(function(s){return rollElsewhere(idx,s.roll,here).length;}).map(function(s){return {roll:s.roll,from:rollElsewhere(idx,s.roll,here)};});
  if(moves.length&&!A.decide){A.moves=moves;render();var mb=document.getElementById('asMoves');if(mb)mb.scrollIntoView({block:'nearest'});return;}
  if(moves.length&&A.decide==='skip'){var sk={};moves.forEach(function(m){sk[rkey(m.roll)]=1;});list=list.filter(function(s){return !sk[rkey(s.roll)];});}
  if(moves.length&&A.decide==='move')moves.forEach(function(m){m.from.forEach(function(sec){removeRollFrom(sec,m.roll).then(function(){render();},function(e){toast('Could not remove roll '+m.roll+' from '+secLabel(sec)+': '+((e&&e.message)||e));});});moved++;});
  if(!list.length){ui.as=null;resetGen();render();toast('Nothing added: '+moves.length+' student'+(moves.length===1?' is':'s are')+' in another section.');return;}
  regs.forEach(function(c,ri){
    var have={};allOf(c).forEach(function(s){have[s.roll]=1;});safeNext(c);
    var add=list.filter(function(s){return !have[s.roll];}).map(function(s){return {id:newId(),roll:s.roll,name:s.name||'',shift:s.shift||'Morning',idx:c.nextIdx++};});
    if(ri===0){added=add.length;skipped=list.length-add.length;}
    if(add.length){c.students=c.students.concat(add);dbAddStudents(c,add);}
  });
  var where=A.sec||A.head;ui.as=null;resetGen();render();
  toast(added+' student'+(added===1?'':'s')+' added to '+where+' in '+regs.length+' register'+(regs.length===1?'':'s')+'.'+(skipped?' '+skipped+' already there, skipped.':'')+(moved?' '+moved+' moved here from another section.':'')+(moves.length&&A.decide==='skip'?' '+moves.length+' in another section, skipped.':''));
}
/* Edit or remove students once per section: a change applies to that roll number in every subject register. */
function esStudents(E){var out=[],seen={};regsOf(E.head,E.sec).forEach(function(c){c.students.forEach(function(s){if(!seen[s.roll]){seen[s.roll]=1;out.push({roll:s.roll,name:s.name||'',shift:s.shift||'Morning'});}});});return out;}
function editStudentsForm(E){
  var list=esStudents(E),nr=regsOf(E.head,E.sec).length;
  return '<div class="card merge" style="margin-bottom:10px"><h3>Edit students in '+esc(E.sec||E.head)+'</h3>'+
  '<p class="hint">Changes and removals apply to all '+nr+' subject register'+(nr===1?'':'s')+'. Removing a student preserves attendance marks.</p>'+
  (list.length?'<ul class="list">'+list.map(function(s){var armed=E.armed===s.roll;
    return '<li class="srow-edit"><input class="r" data-field="esroll" data-roll="'+esc(s.roll)+'" value="'+esc(s.roll)+'" aria-label="Roll number"><input data-field="esname" data-roll="'+esc(s.roll)+'" dir="auto" value="'+esc(s.name)+'" placeholder="Name (optional)" aria-label="Name"><span class="seg shiftseg" role="group" aria-label="Shift of '+esc(s.name||s.roll)+'">'+['Morning','Evening'].map(function(sh){var on=(s.shift==='Evening'?'Evening':'Morning')===sh;return '<button type="button" data-act="esshift" data-roll="'+esc(s.roll)+'" data-v="'+sh+'" aria-pressed="'+on+'">'+sh+'</button>';}).join('')+'</span><button class="btn small danger'+(armed?' armed':'')+'" data-act="esrm" data-roll="'+esc(s.roll)+'">'+(armed?'Remove?':'Remove')+'</button></li>';
  }).join('')+'</ul>':'<p class="muted">No students yet.</p>')+
  '<div class="row"><button class="btn primary" data-act="escancel">Done</button></div></div>';
}
function esEdit(roll,field,val){
  var E=ui.es;if(!E)return false;var regs=regsOf(E.head,E.sec);
  if(field==='esroll'){
    val=val.slice(0,40);if(!val||val===roll)return false;
    if(regs.some(function(c){return c.students.some(function(s){return s.roll===val;});})){toast('Roll number '+val+' is already in this section.');return true;}
    var oth=regs.length?rollElsewhere(rollSections(yearOf(regs[0].name)),val,regs[0].name):[];
    if(oth.length){toast('Roll number '+val+' is already in '+secLabel(oth[0])+'. A student can be in one section only.');return true;}
  }else if(field!=='esshift')val=val.slice(0,200);
  regs.forEach(function(c){c.students.forEach(function(s){if(s.roll!==roll)return;if(field==='esroll')s.roll=val;else if(field==='esshift')s.shift=val==='Evening'?'Evening':'Morning';else s.name=val;dbUpdateStudent(s);});});
  if(field==='esroll'){toast('Roll number changed in '+regs.length+' register'+(regs.length===1?'':'s')+'.');return true;}
  return false;
}
function esRemove(roll){
  var E=ui.es;if(!E)return;
  var secName=E.sec?(E.head+' · '+E.sec):E.head;
  sb.rpc('remove_student',{p_section:secName,p_roll:roll}).then(function(r){
    if(r.error){toast(r.error.message||'Could not remove student.');}
    else{
      E.armed='';toast('Roll number '+roll+' removed from section.');
      loadAll();
    }
  });
}
/* Assign a teacher to one subject register, straight from the Classes page.
   A listed teacher without a login gets one here (email + password) before being assigned. */
function assignForm(c,cur){
  var A=ui.ta,h='<div class="assignbox">';
  if(ui.noAssign||ui.tp.err==='setup')return h+'<p class="hint warn">Assigning teachers needs a one-time database setup.</p><div class="row"><button class="btn small" data-act="tacancel">Close</button></div></div>';
  var none=!(ui.tp.list||[]).length,pick=A.tid?tById(A.tid):null;
  h+=(none?'':teacherFreeBox('taQ'))+'<div class="row" style="align-items:flex-end"><label class="lbl" style="flex:2;min-width:180px">Teacher for '+esc(c.subject||'this register')+'<select class="field" id="taWho" data-combo="Type a teacher’s name or department"><option value="">'+(none?'No teachers yet':'Choose a teacher…')+'</option>'+teacherOptions(A.tid)+'</select></label>'+
    '<label class="lbl" style="flex:1;min-width:140px">From<input class="field mono" id="taFrom" type="date" value="'+esc(A.from||todayISO())+'"></label></div>'+
    (pick&&!pick.email?'<p class="hint">'+esc(pick.name)+' has no login yet. Enter their college email to create one.</p>'+loginFields('ta',A.lEmail,A.lPass):'')+
    (cur?'<p class="hint">'+esc(teacherLabel(cur))+' teaches this now. Additional teachers can be assigned concurrently.</p>':'')+
    (none?'<p class="hint">Add teachers on the <button class="linkbtn" data-act="nav" data-v="teachers">Teachers</button> page first.</p>':'')+
    (ui.asg.msg?'<p class="hint warn" role="alert">'+esc(ui.asg.msg)+'</p>':'')+
    '<div class="row"><button class="btn primary small" data-act="tado"'+(A.busy?' disabled':'')+'>'+(A.busy?'Assigning…':pick&&!pick.email?'Create login and assign':'Assign')+'</button><button class="btn small" data-act="tacancel">Cancel</button></div>';
  return h+'</div>';
}
async function doAssign(){
  var A=ui.ta,c=A&&S.classes[A.cid];if(!c||A.busy)return;
  var tch=A.tid?tById(A.tid):null;
  if(!tch){ui.asg.msg='Choose a teacher.';return render();}
  A.busy=true;ui.asg.msg='';render();
  if(!tch.email){
    try{var res=await setTeacherLogin(tch.id,A.lEmail,A.lPass==null?START_PW:A.lPass);toast(res==='created'?'Login created for '+tch.name+'.':'Linked '+tch.name+' to their existing login.');}
    catch(e){A.busy=false;ui.asg.msg=e.message;return render();}
  }
  ui.asg.email=tch.email;ui.asg.from=A.from||todayISO();
  await addAssignment(c);A.busy=false;if(!ui.asg.msg)ui.ta=null;render();
}
/* ---------- quick assign: one teacher → year → several sections × several courses ---------- */
function qaState(){return ui.qa||(ui.qa={tid:'',year:YEARS[0],secs:{},subs:{},from:todayISO(),busy:false,msg:'',lEmail:'',lPass:START_PW});}
function qaSections(year){
  var seen={},out=[];
  activeClasses().forEach(function(c){var sp=splitName(c.name);if(sp.head.indexOf(year+' · ')!==0)return;var k=sp.head+'|'+sp.sec;if(!seen[k]){seen[k]=1;out.push({key:k,head:sp.head,sec:sp.sec});}});
  return out.sort(secCmp);
}
function qaRegsIn(Q){return activeClasses().filter(function(c){var sp=splitName(c.name);return Q.secs[sp.head+'|'+sp.sec]&&sp.head.indexOf(Q.year+' · ')===0;});}
function qaSubjects(Q){var seen={},out=[];qaRegsIn(Q).forEach(function(c){var k=(c.subject||'').toLowerCase();if(!seen[k]){seen[k]=1;out.push(c.subject||'');}});return out.sort();}
function qaTargets(Q){return qaRegsIn(Q).filter(function(c){return Q.subs[(c.subject||'').toLowerCase()];}).sort(function(a,b){return (a.name+a.subject).localeCompare(b.name+b.subject,undefined,{numeric:true});});}
function regLabel(c){var sp=splitName(c.name),sh=secShow(sp.head,sp.sec);return sp.head.replace(/^(First|Second) Year · /,'')+(sh?' · '+sh:'')+' — '+(c.subject||'Register');}
/* Bulk assign (one teacher to many sections and subjects at once). No longer in the menu: teachers are assigned
   per subject from Sections. Kept so it can be put back by re-adding {v:'assign',label:'Assign'} in navItems. */
function viewQuickAssign(){
  var Q=qaState(),P=ui.tp,h=topbar('Assign','One teacher to many sections and courses at once',false);
  if(!isMgr())return h+'<section class="empty"><p class="muted">Only managers can assign teachers.</p></section>';
  if(P.list===null)return h+'<p class="muted">Loading…</p>';
  if(ui.noAssign||P.err==='setup')return h+'<section class="empty"><p class="hint warn">Assigning teachers needs a one-time database setup.</p></section>';
  if(!(P.list||[]).length)return h+'<section class="empty"><h2>No teachers yet</h2><p class="muted">Add teachers on the Teachers page first.</p><div class="row"><button class="btn primary" data-act="nav" data-v="teachers">Teachers</button></div></section>';
  var pick=Q.tid?tById(Q.tid):null,secs=qaSections(Q.year),subs=qaSubjects(Q),tg=qaTargets(Q),t=todayISO();
  h+='<div class="stack"><section class="card"><h3>1. Teacher</h3>'+teacherFreeBox('qaQ')+
    '<label class="lbl">Teacher<select class="field" id="qaWho" data-combo="Type a teacher’s name or department"><option value="">Choose a teacher…</option>'+teacherOptions(Q.tid)+'</select></label>';
  if(pick&&!pick.email)h+='<p class="hint">'+esc(pick.name)+' has no login yet. Enter their college email to create one.</p>'+loginFields('qa',Q.lEmail,Q.lPass);
  if(pick&&pick.email){
    var now=activeClasses().filter(function(c){return currentTeacher(c,t)===pick.email;});
    h+='<p class="hint">'+(now.length?esc(tName(pick))+' teaches '+now.length+' register'+(now.length===1?'':'s')+' now: '+now.map(function(c){return esc(c.name.split(' · ')[0].replace(' Year',''))+' '+esc(regLabel(c));}).join(', ')+'.':esc(tName(pick))+' is not assigned to any register yet.')+'</p>';
  }
  h+='</section><section class="card"><h3>2. Year</h3>'+yearPills(Q.year,'qayear')+'</section>';
  h+='<section class="card"><h3>3. Sections</h3>';
  if(!secs.length)h+='<p class="muted">No '+esc(Q.year)+' classes yet.</p>';
  else{
    var byHead={};secs.forEach(function(x){(byHead[x.head]||(byHead[x.head]=[])).push(x);});
    h+='<div class="row"><button class="btn small" data-act="qasecall">Select all</button><button class="btn small" data-act="qasecnone">Clear</button></div>'+
      Object.keys(byHead).map(function(hd){return '<div class="lbl">'+esc(hd.replace(Q.year+' · ',''))+'<div class="checks">'+byHead[hd].map(function(x){
        return '<label class="chk"><input type="checkbox" data-qsec="'+esc(x.key)+'"'+(Q.secs[x.key]?' checked':'')+'><span>'+esc(x.sec||'Whole class')+'</span></label>';}).join('')+'</div></div>';}).join('');
  }
  h+='</section><section class="card"><h3>4. Courses</h3>';
  if(!subs.length)h+='<p class="muted">Choose sections first. Their courses appear here.</p>';
  else h+='<div class="row"><button class="btn small" data-act="qasuball">Select all</button><button class="btn small" data-act="qasubnone">Clear</button></div><div class="checks">'+subs.map(function(sb0){var k=sb0.toLowerCase();
      return '<label class="chk"><input type="checkbox" data-qsub="'+esc(k)+'"'+(Q.subs[k]?' checked':'')+'><span>'+esc(sb0||'Register')+'</span></label>';}).join('')+'</div>';
  h+='</section><section class="card"><h3>5. Check and assign</h3><label class="lbl" style="max-width:220px">From<input class="field mono" id="qaFrom" type="date" value="'+esc(Q.from||t)+'"></label>';
  if(tg.length){
    var em=pick&&pick.email;
    h+='<ul class="list">'+tg.map(function(c){var ct=currentTeacher(c,t);
      var note=em&&ct===em?'<span class="chip P">Already teaching</span>':ct?'<span class="hint">also taught by '+esc(teacherLabel(ct))+'</span>':'<span class="hint">no teacher now</span>';
      return '<li class="srow-edit" style="grid-template-columns:minmax(0,1fr) auto"><span>'+esc(regLabel(c))+'</span>'+note+'</li>';}).join('')+'</ul>'+
      '<p class="hint">Teachers are assigned to the selected registers from the start date.</p>';
  }else h+='<p class="muted">Choose sections and courses to see the registers.</p>';
  if(Q.msg)h+='<p class="hint warn" role="alert">'+esc(Q.msg)+'</p>';
  h+='<div class="row"><button class="btn primary" data-act="qado"'+(Q.busy||!tg.length||!pick?' disabled':'')+'>'+(Q.busy?'Assigning…':'Assign '+(pick?esc(tName(pick))+' to ':'')+tg.length+' register'+(tg.length===1?'':'s'))+'</button></div></section></div>';
  return h;
}
async function doQuickAssign(){
  var Q=qaState(),pick=Q.tid?tById(Q.tid):null,tg=qaTargets(Q),from=Q.from||todayISO();
  if(!pick){Q.msg='Choose a teacher.';return render();}
  if(!tg.length||Q.busy)return;
  Q.busy=true;Q.msg='';render();
  if(!pick.email){
    try{var res=await setTeacherLogin(pick.id,Q.lEmail,Q.lPass==null?START_PW:Q.lPass);toast(res==='created'?'Login created for '+pick.name+'.':'Linked '+pick.name+' to their existing login.');}
    catch(e){Q.busy=false;Q.msg=e.message;return render();}
  }
  var ok=0,fail=[];
  for(var i=0;i<tg.length;i++){
    var c=tg[i],subs=c.subject?[c.subject]:null;
    var r=await sb.rpc('assign_teacher',{p_section:c.name,p_email:pick.email.toLowerCase().trim(),p_from:from,p_subjects:subs});
    if(!r.error){ok++;await refreshAssign(c);}
    else fail.push(regLabel(c)+': '+(r.error.message||'failed'));
  }
  Q.busy=false;
  if(!fail.length){Q.secs={};Q.subs={};}
  Q.msg=fail.length?'Not assigned — '+fail.join(' '):'';
  toast((ok?'Assigned '+tName(pick)+' to '+ok+' register'+(ok===1?'':'s')+'.':'Nothing new to assign.')+(fail.length?' '+fail.length+' could not be assigned.':''));
  render();
}
/* Add a section to an existing class: one register per subject the class already teaches. */
function classSubjects(head){var seen={},out=[];regsOf(head).sort(function(a,b){return (a.createdAt||0)-(b.createdAt||0);}).forEach(function(c){var k=(c.subject||'').toLowerCase();if(!seen[k]){seen[k]=1;out.push(c.subject||'');}});return out;}
function nextSectionName(head){
  var names=regsOf(head).map(function(c){return splitName(c.name).sec.replace(/^Section /,'');}).filter(function(s,i,a){return s&&a.indexOf(s)===i;});
  if(!names.length)return 'A';
  var m=names.map(function(n){return n.match(/^(.*?)(\d+)$/);});
  if(m.every(function(x){return x&&x[1]===m[0][1];}))return m[0][1]+(Math.max.apply(null,m.map(function(x){return +x[2];}))+1);
  if(names.every(function(n){return /^[A-Z]$/i.test(n);})){var mx=Math.max.apply(null,names.map(function(n){return n.toUpperCase().charCodeAt(0);}));if(mx<90)return String.fromCharCode(mx+1);}
  return '';
}
function addSectionForm(N){
  var subs=classSubjects(N.head);
  return '<div class="card merge" style="margin-bottom:10px"><h3>New section in '+esc(N.head)+'</h3>'+
    '<label class="lbl">Section name<input class="field" id="nsName" value="'+esc(N.name)+'" placeholder="E3" autocomplete="off"'+(N.busy?' disabled':'')+'></label>'+
    '<div class="lbl">Subjects<div class="checks">'+subs.map(function(s,i){return '<label class="chk"><input type="checkbox" data-nsub="'+i+'"'+(N.skip[s.toLowerCase()]?'':' checked')+(N.busy?' disabled':'')+'><span>'+esc(s||'Register')+'</span></label>';}).join('')+'</div></div>'+
    (N.busy?'<p class="hint" role="status" aria-live="polite">Creating '+esc(N.busy)+'… please wait.</p>':'<p class="hint">Add the students afterwards on the Sections page.</p>')+
    (N.msg?'<p class="hint warn" role="alert">'+esc(N.msg)+'</p>':'')+
    '<div class="row"><button class="btn primary'+(N.busy?' busy':'')+'" data-act="nsdo"'+(N.busy?' disabled aria-busy="true"':'')+'>'+(N.busy?'<span class="spin" aria-hidden="true"></span>Creating section…':'Create section')+'</button><button class="btn" data-act="nscancel"'+(N.busy?' disabled':'')+'>Cancel</button></div></div>';
}
function createSection(){
  var N=ui.ns;if(!N||N.busy)return;
  var v=N.name.trim().replace(/^section\s+/i,'');
  if(!v){N.msg='Enter the section name.';return render();}
  var sec='Section '+v;
  if(regsOf(N.head).some(function(c){return splitName(c.name).sec.toLowerCase()===sec.toLowerCase();})){N.msg=sec+' already exists in '+N.head+'.';return render();}
  var subs=classSubjects(N.head).filter(function(s){return !N.skip[s.toLowerCase()];});
  if(!subs.length){N.msg='Choose at least one subject.';return render();}
  var nm=(N.head+' · '+sec).slice(0,200),now=Date.now();
  var made=subs.map(function(s,i){return {id:newId(),name:nm,subject:(s||'').slice(0,200),threshold:75,leaveAsPresent:false,nextIdx:0,students:[],assign:[],createdAt:now+i};});
  /* Show progress and wait for the database, so the section only appears once it really exists. */
  N.busy=sec+' with '+subs.length+' subject register'+(subs.length===1?'':'s');N.msg='';render();
  var p=chain.then(async function(){
    chk(await sb.from('classes').insert(made.map(function(c){return {id:c.id,name:c.name,subject:c.subject,threshold:c.threshold,leave_as_present:c.leaveAsPresent,next_idx:0};})));
  });
  chain=p.catch(function(){});
  p.then(function(){
    made.forEach(function(c){S.classes[c.id]=c;});
    if(ui.ns===N)ui.ns=null;ui.open=ui.open||{};ui.open['s|'+N.head+'|'+sec]=true;render();
    toast(sec+' added to '+N.head+' with '+subs.length+' subject register'+(subs.length===1?'':'s')+'.');
  },function(e){
    console.error(e);N.busy='';
    N.msg=e&&e.code==='23505'?sec+' already exists in '+N.head+'. Reload the page to see it.':'Could not create the section. Check your connection and try again.';
    render();
  });
}
async function deleteGroup(key){
  if(ui.cdel!==key){ui.cdel=key;ui.ce=null;return render();}
  var p=key.split('|'),regs=p[0]==='h'?regsOf(p[1]):regsOf(p[1],p.slice(2).join('|'));
  ui.cdel='';
  var label=p[0]==='h'?p[1]:p.slice(2).join('|')+' of '+p[1];
  if(p[0]==='h'&&classDef(p[1])){run(function(){return saveClassDefs(classDefs().filter(function(d){return d.head!==p[1];}));});if(!regs.length){toast('Deleted '+label+'.');return render();}}
  if(removeRegs(regs))toast(regs.some(function(c){return c.students.length;})?'Deleted '+label+'.':'Deleted '+label+' ('+regs.length+' register'+(regs.length===1?'':'s')+').');
  render();
}

/* ---------- sections management (manager only) ---------- */
function allSections(){
  var seen={},out=[];
  activeClasses().forEach(function(c){
    var sp=splitName(c.name);
    if(!sp.sec)return;
    var k=sp.head+'|'+sp.sec;
    if(!seen[k]){
      seen[k]=true;
      var regs=regsOf(sp.head,sp.sec);
      if(!regs.some(inShift))return; /* no students of the chosen shift */
      var tchs=sectionTeachers(sp.head,sp.sec);
      var stCount=regs.length&&regs[0].students?regs[0].students.length:0;
      out.push({
        key:k,
        head:sp.head,
        sec:sp.sec,
        name:sp.sec.replace(/^Section /,''),
        regs:regs,
        studentsCount:stCount,
        teachers:tchs
      });
    }
  });
  return out.sort(secCmp);
}
/* Year, then the program order set on the Classes page, then section name (A1, A2 … A10). */
function secCmp(a,b){
  var yx=yearOf(a.head),yz=yearOf(b.head);
  if(yx!==yz)return YEARS.indexOf(yx)-YEARS.indexOf(yz);
  return progOrderIdx(a.head)-progOrderIdx(b.head)||a.head.localeCompare(b.head)||String(a.sec).localeCompare(String(b.sec),undefined,{numeric:true});
}
/* Each subject register of a section with the teachers assigned to it today. */
function secSubjectTeachers(regs){
  var t=todayISO();
  return regs.map(function(c){
    var seen={},em=[];
    (c.assign||[]).forEach(function(a){if(a.from<=t&&(!a.to||t<=a.to)&&!seen[a.email]){seen[a.email]=1;em.push(a.email);}});
    return {cid:c.id,subject:c.subject||'General',teachers:em};
  }).sort(function(a,b){return a.subject.localeCompare(b.subject);});
}
/* ---------- subject teacher menu on section cards: assign, change or remove the teacher of one subject ---------- */
var stMenu=null;
function subTchClose(){if(stMenu){stMenu.remove();stMenu=null;}}
function subTchOpen(cid,anchor){
  var c=S.classes[cid];if(!c)return;
  subTchClose();
  var sp=splitName(c.name),cur=secSubjectTeachers([c])[0].teachers.map(function(x){return String(x).toLowerCase();});
  /* Teachers from the subject's own department first, then everyone else, each alphabetical.
     Teachers without a login are listed too: picking one asks for their college email and creates the login. */
  var subj=String(c.subject||'').toLowerCase(),sd=subjDept(c.subject,sp.head).toLowerCase();
  var fromDept=function(x){var d=String(x.department||'').toLowerCase();return d&&((sd&&d===sd)||(subj&&(d.indexOf(subj)>=0||subj.indexOf(d)>=0)))?0:1;};
  var tKey=function(x){return x.email?String(x.email).toLowerCase():'id:'+x.id;};
  var list=(ui.tp.list||[]).filter(function(x){return !x.removed_at&&(x.email||x.id)&&(!x.email||cur.indexOf(String(x.email).toLowerCase())<0);}).sort(function(a,b){
    return fromDept(a)-fromDept(b)||(a.email?0:1)-(b.email?0:1)||String(a.name||a.email).localeCompare(String(b.name||b.email));});
  var m=document.createElement('div');m.className='ctxmenu';m.setAttribute('role','dialog');m.setAttribute('aria-label',(c.subject||'Subject')+' teacher');
  m.innerHTML='<p class="hint" style="margin:0">'+esc(dispName(c.name))+'</p>'+
    '<h3 style="margin:2px 0 8px">'+esc(c.subject||'General')+'</h3>'+
    (cur.length?'<div class="ctx-cur">'+cur.map(function(em){return '<div class="ctx-row"><span><span class="chip blue">'+esc(teacherLabel(em))+'</span> <span class="subtch-em">'+esc(em)+'</span></span><button type="button" class="btn small danger" data-ctx="rm" data-em="'+esc(em)+'">Remove</button></div>';}).join('')+'</div>'
      :'<p class="hint" style="margin:0 0 6px">No teacher is assigned to this subject.</p>')+
    '<label class="lbl" style="margin-top:6px">'+(cur.length?'Change to':'Assign teacher')+
      '<input class="field" type="search" data-ctx="q" placeholder="Type a name or department…" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="ctxTList" aria-autocomplete="list"></label>'+
    '<input type="hidden" data-ctx="pick" value="">'+
    '<div data-ctx="login" hidden style="margin-top:8px"><p class="hint" style="margin:0 0 6px" data-ctx="lhint"></p>'+
      '<div class="row" style="gap:6px"><label class="lbl" style="flex:2;min-width:180px">College email<input class="field" data-ctx="lemail" type="email" inputmode="email" autocapitalize="off" autocomplete="off" placeholder="name@'+esc(DOMAIN)+'"></label>'+
      '<label class="lbl" style="flex:1;min-width:110px">Password<input class="field mono" data-ctx="lpass" autocomplete="off" value="'+esc(START_PW)+'"></label></div></div>'+
    '<ul class="combo-list ctx-tlist" id="ctxTList" role="listbox" aria-label="Teachers"></ul>'+
    '<p class="hint warn" data-ctx="msg" role="status" style="margin:4px 0 0"></p>'+
    '<div class="row" style="margin-top:8px"><button type="button" class="btn primary small" data-ctx="save">'+(cur.length?'Reassign':'Assign')+'</button><button type="button" class="btn small" data-ctx="close">Cancel</button></div>';
  document.body.appendChild(m);stMenu=m;m.dataset.cid=cid;
  var qIn=m.querySelector('[data-ctx="q"]'),pick=m.querySelector('[data-ctx="pick"]'),ul=m.querySelector('#ctxTList'),act=0,shown=[];
  function draw(){
    var q=qIn.value.trim().toLowerCase(),words=q.split(/\s+/).filter(Boolean);
    shown=list.filter(function(x){var hay=(String(x.name||'')+' '+String(x.department||'')+' '+String(x.email||'')).toLowerCase();return words.every(function(w){return hay.indexOf(w)>=0;});});
    if(act>=shown.length)act=Math.max(0,shown.length-1);
    ul.innerHTML=shown.length?shown.map(function(x,i){var em=tKey(x);
      return '<li role="option" id="ctxT'+i+'" data-ctx="opt" data-em="'+esc(em)+'" aria-selected="'+(pick.value===em)+'" class="'+(i===act?'act':'')+'"><b>'+esc(x.name||x.email)+'</b>'+(x.department?' <span class="hint">· '+esc(x.department)+'</span>':'')+(x.email?'':' <span class="chip nologin-chip">No login yet</span>')+'</li>';}).join('')
      :'<li class="muted" style="padding:6px 8px">'+(list.length?'No teacher matches “'+esc(qIn.value.trim())+'”.':'Teacher list not loaded yet.')+'</li>';
    qIn.setAttribute('aria-activedescendant',shown.length?'ctxT'+act:'');
  }
  function choose(em){
    pick.value=em;var x=list.filter(function(y){return tKey(y)===em;})[0];
    if(x)qIn.value=x.name||x.email;
    var lg=m.querySelector('[data-ctx="login"]'),noL=em.indexOf('id:')===0,svb=m.querySelector('[data-ctx="save"]');
    lg.hidden=!noL;if(svb)svb.textContent=noL?'Create login & '+(cur.length?'reassign':'assign'):(cur.length?'Reassign':'Assign');
    if(noL)m.querySelector('[data-ctx="lhint"]').textContent=(x?x.name:'This teacher')+' has no login yet. Enter their college email to create one; they sign in with this password and then choose their own.';
    act=0;draw();
    var msg=m.querySelector('[data-ctx="msg"]');if(msg)msg.textContent='';
    var lem=m.querySelector('[data-ctx="lemail"]');if(em.indexOf('id:')===0&&lem)lem.focus();else{var sv=m.querySelector('[data-ctx="save"]');if(sv)sv.focus();}
  }
  qIn.addEventListener('input',function(){pick.value='';act=0;draw();});
  qIn.addEventListener('keydown',function(e){
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!shown.length)return;act=(act+(e.key==='ArrowDown'?1:-1)+shown.length)%shown.length;draw();
      var li=ul.querySelector('.act');if(li)li.scrollIntoView({block:'nearest'});}
    else if(e.key==='Enter'){e.preventDefault();if(shown[act])choose(tKey(shown[act]));}
  });
  draw();
  var r=anchor.getBoundingClientRect(),w=m.offsetWidth,hgt=m.offsetHeight;
  var left=Math.min(Math.max(8,r.left),window.innerWidth-w-8);
  var top=r.bottom+6;if(top+hgt>window.innerHeight-8&&r.top-hgt-6>8)top=r.top-hgt-6;
  m.style.left=(left+window.scrollX)+'px';m.style.top=(top+window.scrollY)+'px';
  m.addEventListener('click',function(e){e.stopPropagation();var b=e.target.closest('[data-ctx]');if(!b||b.tagName==='SELECT')return;
    var k=b.getAttribute('data-ctx');
    if(k==='opt')choose(b.getAttribute('data-em'));
    else if(k==='close')subTchClose();
    else if(k==='save')subTchSave(cid,cur);
    else if(k==='rm')subTchRemove(cid,b.getAttribute('data-em'));});
  qIn.focus();
}
/* The department that normally teaches a subject, for listing its teachers first. */
function subjDept(subject,head){
  var s=String(subject||''),p=String(head||'').split(' · ')[1]||'';
  var R=[[/ICT|Computer|Programming|Database|Algorithm|Digital Logic|Automata|Object Oriented|Discrete|Assembly|Capstone/i,'Computer Science'],[/Statistic/i,'Statistics'],[/Economic/i,'Economics'],
    [/Accounting|Auditing|Commerce|Management|Marketing|Financ|Corporate|Business/i,'Commerce'],[/Calculus|Algebra|Mathematic|Quantitative Reasoning/i,'Mathematics'],[/English|Expository|Literary|Poetic/i,'English'],
    [/Urdu/i,'Urdu'],[/Islam|Quran|^HQ$/i,'Islamiat'],[/Pakistan Studies|Civics|Citizenship|Political/i,'Political Science'],[/Chemi/i,'Chemistry'],[/Physics|Science Wonders|What is Science|Everyday Science|Natural Science/i,'Physics'],
    [/Biolog|Botany|Cell|Biotech|Ecology|Anatomy|Nutrition|Environmental Science/i,'Zoology'],[/Geograph|Disaster/i,'Geography'],[/Educat/i,'Education'],[/Psycholog|Behavio/i,'Psychology'],
    [/Sociolog|Social Work|Anthropolog|Gender|Migration|Resettlement|Pakistani Society/i,'Sociology'],[/Media|Communication|Public Relations/i,'Mass Communication']];
  for(var i=0;i<R.length;i++)if(R[i][0].test(s))return R[i][1];
  var P=[[/CS|Computer/i,'Computer Science'],[/BBA|Commerce|Business/i,'Commerce'],[/Psycholog/i,'Psychology'],[/Sociology/i,'Sociology'],[/Statistic/i,'Statistics'],[/Econom/i,'Economics'],[/English/i,'English'],[/Mass Com|Media/i,'Mass Communication'],[/Urdu/i,'Urdu'],[/Chem/i,'Chemistry'],[/Political/i,'Political Science'],[/Education/i,'Education']];
  for(var j=0;j<P.length;j++)if(P[j][0].test(p))return P[j][1];
  return '';
}
function subTchBusy(on,txt){
  if(!stMenu)return;stMenu.querySelectorAll('button,select,input').forEach(function(b){b.disabled=on;});
  var msg=stMenu.querySelector('[data-ctx="msg"]');if(msg)msg.textContent=txt||'';
}
async function subTchSave(cid,cur){
  var c=S.classes[cid];if(!c||!stMenu)return;
  var em=stMenu.querySelector('[data-ctx="pick"]').value;
  if(!em){subTchBusy(false,'Choose a teacher first.');return;}
  var sp=splitName(c.name),subs=[c.subject||''];
  if(em.indexOf('id:')===0){
    /* No login yet: create it first (the database links or creates the account), then assign by that email. */
    var le=String(stMenu.querySelector('[data-ctx="lemail"]').value||'').trim().toLowerCase(),lp=String(stMenu.querySelector('[data-ctx="lpass"]').value||'');
    if(!collegeEmail(le)){subTchBusy(false,'Enter a full @'+DOMAIN+' email address.');stMenu.querySelector('[data-ctx="lemail"]').focus();return;}
    subTchBusy(true,'Creating login…');
    try{await setTeacherLogin(em.slice(3),le,lp);}catch(e){console.error(e);subTchBusy(false,e.message||'Could not create the login.');return;}
    em=le;loadTeachers();
  }
  subTchBusy(true,'Saving…');
  try{
    /* End the current teachers yesterday and start the new one today, so past attendance keeps the old name. */
    for(var i=0;i<cur.length;i++){var r=await sb.rpc('unassign_teacher',{p_section:c.name,p_email:cur[i],p_subjects:subs});if(r.error)throw r.error;}
    await assignTeachersToSection(sp.head,sp.sec,[em],todayISO(),subs);
    subTchClose();render();
    toast(teacherLabel(em)+(cur.length?' now teaches ':' assigned to ')+(c.subject||'the subject')+' in '+dispName(c.name)+'.');
  }catch(e){console.error(e);subTchBusy(false,'Could not save: '+(e.message||'check your connection and try again.'));}
}
async function subTchRemove(cid,em){
  var c=S.classes[cid];if(!c||!stMenu)return;
  var sp=splitName(c.name);
  subTchBusy(true,'Removing…');
  try{
    await removeTeacherFromSection(sp.head,sp.sec,em,[c.subject||'']);
    subTchClose();render();
    toast(teacherLabel(em)+' removed from '+(c.subject||'the subject')+' in '+dispName(c.name)+'.');
  }catch(e){console.error(e);subTchBusy(false,'Could not remove: '+(e.message||'check your connection and try again.'));}
}
document.addEventListener('click',function(e){if(stMenu&&!stMenu.contains(e.target)&&!e.target.closest('[data-act="subtch"]'))subTchClose();},true);
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'&&stMenu){subTchClose();return;}
  var t=e.target;
  if((e.key==='Enter'||e.key===' ')&&t&&t.classList&&t.classList.contains('sec-card')&&t.getAttribute('data-act')==='secopen'){e.preventDefault();t.click();}
});
function sectionTeachers(head,sec){
  var regs=regsOf(head,sec),t=todayISO(),seen={},out=[];
  regs.forEach(function(c){
    (c.assign||[]).forEach(function(a){
      if(a.from<=t&&(!a.to||t<=a.to)){
        if(!seen[a.email]){
          seen[a.email]=true;
          out.push(a.email);
        }
      }
    });
  });
  return out;
}
/* "IP1, IP2, Section IP3" -> {list:['IP1','IP2','IP3'], dup:[...repeated], exist:[...already in the program]} */
/* Sections belong to one shift (their students' shift). A name that is only used by the other shift's section
   gets the shift added, e.g. IP1 in Evening when Morning already has IP1 -> "IP1 (Evening)", with its own registers. */
function secCreateParse(head,text){
  var have={},other={},seen={},list=[],dup=[],exist=[];
  if(head){var g={};regsOf(head).forEach(function(c){var s=splitName(c.name).sec.toLowerCase();(g[s]||(g[s]=[])).push(c);});
    Object.keys(g).forEach(function(s){have[s]=1;if(SHIFT!=='all'&&!g[s].some(inShift))other[s]=1;});}
  String(text||'').split(/[,;\n]+/).forEach(function(x){
    var v=x.trim().replace(/^section\s+/i,'').replace(/\s+/g,' ');if(!v)return;
    if(other[('Section '+v).toLowerCase()])v+=' ('+SHIFT+')';
    var k=('Section '+v).toLowerCase();
    if(seen[k]){dup.push(v);return;}seen[k]=1;
    if(have[k]){exist.push(v);return;}
    list.push(v);
  });
  return {list:list,dup:dup,exist:exist};
}
function secSubjectsFor(head){
  var subs=classSubjects(head);
  if(!subs.length&&classDef(head))subs=(classDef(head).subjects||[]).slice();
  if(!subs.length){var pName=head.split(' · ').slice(1).join(' · '),yr=head.split(' · ')[0];subs=defaultSubjects(pName,yr);}
  return subs.length?subs:['General'];
}
function secCreateWhereText(head,name,subs){
  if(!head)return 'Choose a class / program.';
  var P=secCreateParse(head,name),n=P.list.length;
  var what=n>1?n+' sections (<b>'+esc(P.list.join(', '))+'</b>)':n===1?'<b>Section '+esc(P.list[0])+'</b>':'the section';
  return 'Will create '+what+' in <b>'+esc(head)+'</b>'+
    (subs&&subs.length?', each with '+subs.length+' subject register'+(subs.length===1?'':'s')+': '+esc(subs.join(', '))+'.':'.')+
    (P.exist.length?' <span class="warn">Already exist, will be skipped: '+esc(P.exist.join(', '))+'.</span>':'')+
    (P.dup.length?' <span class="warn">Typed twice: '+esc(P.dup.join(', '))+'.</span>':'')+
    '<br>Separate several names with commas, e.g. <span class="mono">IP3, IP4, IP5</span>.';
}
function secCreateProgHtml(p){
  var tot=p.total||1,pct=Math.round((p.n||0)/tot*100);
  return '<div style="margin-top:4px"><div class="bar" role="progressbar" aria-label="Creating sections" aria-valuemin="0" aria-valuemax="'+tot+'" aria-valuenow="'+(p.n||0)+'"><i class="P" style="width:'+pct+'%;transition:width .3s"></i></div>'+
    '<p class="hint" aria-live="polite" style="margin-top:6px">'+esc(p.text||'Checking…')+'</p></div>';
}
/* Create one or more comma-separated sections in a program. Returns {made:[...], failed:[...], skipped:[...], error:''}. */
/* opts.subs: subjects to use instead of the program's; opts.after(sec,label): extra work per new section (used by Duplicate). */
async function createSectionsInProgram(head,text,onStep,opts){
  head=String(head||'').trim();opts=opts||{};
  var step=onStep||function(){};
  if(!head)return {made:[],failed:[],skipped:[],error:'Choose a class / program first.'};
  var P=secCreateParse(head,text);
  if(!P.list.length)return {made:[],failed:[],skipped:P.exist,error:P.exist.length?'Already in '+head+': '+P.exist.map(function(v){return 'Section '+v;}).join(', ')+'.':'Enter a section name.'};
  var subs=opts.subs&&opts.subs.length?opts.subs:secSubjectsFor(head),made=[],failed=[],tot=P.list.length+1;
  for(var i=0;i<P.list.length;i++){
    var sec='Section '+P.list[i],lbl=P.list.length>1?(i+1)+' of '+P.list.length+': ':'';
    step({n:i,total:tot,text:'Creating '+lbl+sec+' with '+subs.length+' subject register'+(subs.length===1?'':'s')+'…'});
    var r=await sb.rpc('create_section',{p_name:(head+' · '+sec).slice(0,200),p_subjects:subs});
    if(r.error){failed.push(sec+': '+(r.error.message||'failed'));continue;}
    if(opts.after){
      try{await opts.after(sec,function(txt){step({n:i+0.5,total:tot,text:lbl+sec+': '+txt});});}
      catch(eA){console.error(eA);failed.push(sec+' (created, but copying stopped): '+(eA.message||'failed'));}
    }
    made.push(sec);
  }
  if(made.length){step({n:P.list.length,total:tot,text:made.length+' section'+(made.length===1?'':'s')+' created. Loading…'});await loadAll();}
  step({n:tot,total:tot,text:'Done.'});
  return {made:made,failed:failed,skipped:P.exist,error:failed.join('; ')};
}
async function renameSection(head,oldSec,newName,onStep){
  var step=onStep||function(){};
  var v=String(newName||'').trim().replace(/^section\s+/i,'');
  if(!v)return 'Enter a section name.';
  var ns='Section '+v;
  if(ns===oldSec)return '';
  if(regsOf(head).some(function(c){var s=splitName(c.name).sec;return s!==oldSec&&s.toLowerCase()===ns.toLowerCase();}))return ns+' already exists in '+head+'.';
  var oldNm=(head+' · '+oldSec).slice(0,200);
  var newNm=(head+' · '+ns).slice(0,200);
  step('Renaming to '+ns+'…');
  var r=await sb.rpc('rename_section',{p_old:oldNm,p_new:newNm});
  if(r.error)return r.error.message||'Could not rename section.';
  /* Point the page at the new name before reloading, so no redraw in between looks for the old one. */
  ui.secM.openSec=head+'|'+ns;
  step('Saved. Loading…');
  try{await loadAll();}catch(e){console.error(e);} /* the rename is saved; a failed reload only means the list is a moment stale */
  return '';
}
async function deleteSection(head,sec,onStep){
  var step=onStep||function(){},n=regsOf(head,sec).length;
  var nm=(head+' · '+sec).slice(0,200);
  step('Archiving '+n+' subject register'+(n===1?'':'s')+'…');
  var r=await sb.rpc('archive_section',{p_name:nm});
  if(r.error)throw r.error;
  step('Archived. Updating the list…');
  await loadAll();
  return true;
}
async function addStudentToSection(head,sec,roll,name){
  roll=String(roll||'').trim();
  name=String(name||'').trim();
  if(!roll)return 'Enter a roll number.';
  var nm=(head+' · '+sec).slice(0,200);
  var r=await sb.rpc('add_student',{p_section:nm,p_roll:roll,p_name:name});
  if(r.error)return r.error.message||'Could not add student.';
  await loadAll();
  return '';
}
/* Sort pasted lines into: new students to add, existing students whose name changes, and lines left alone.
   A roll already in the section is updated (its name), never added twice. A blank pasted name never wipes a saved one,
   and a roll the parser had to invent (line with no roll number) is never used to update anyone. */
function secBulkPlan(regs,text){
  var base=regs[0],ex={},P={add:[],upd:[],same:0,dup:0,noName:0};
  regs.forEach(function(c){c.students.forEach(function(s){var k=s.roll.toLowerCase();var e=ex[k]||(ex[k]={roll:s.roll,name:'',ids:[]});e.ids.push(s.id);if(s.name&&!e.name)e.name=s.name;});});
  var seen={};
  parseStudents(text||'',base?allOf(base):[]).forEach(function(s){
    var k=s.roll.toLowerCase();
    if(seen[k]){P.dup++;return;}seen[k]=1;
    var e=ex[k];
    if(!e){P.add.push({roll:s.roll,name:s.name});return;}
    if(s.auto){P.dup++;return;}
    var nn=String(s.name||'').trim();
    if(!nn){P.noName++;return;}
    if(nn===e.name){P.same++;return;}
    P.upd.push({roll:e.roll,name:nn,old:e.name,ids:e.ids});
  });
  return P;
}
async function bulkAddStudentsToSection(head,sec,text,onProgress){
  var regs=regsOf(head,sec);
  if(!regs.length)return {count:0,updated:0,skipped:0,error:'No registers in this section.'};
  var P=secBulkPlan(regs,text),skipped=P.same+P.dup+P.noName;
  if(!P.add.length&&!P.upd.length)return {count:0,updated:0,skipped:skipped,error:skipped?'Nothing to change: these students are already in this section with the same names.':'No students found to add.'};
  var nm=(head+' · '+sec).slice(0,200);
  var jobs=P.upd.map(function(u){return {kind:'upd',u:u,roll:u.roll,name:u.name};}).concat(P.add.map(function(a){return {kind:'add',roll:a.roll,name:a.name};}));
  var added=0,updated=0,failed=[],prog=onProgress||function(){};
  for(var i=0;i<jobs.length;i++){
    var j=jobs[i];
    prog({done:i,total:jobs.length,failed:failed.length,current:j});
    var r=j.kind==='add'
      ?await sb.rpc('add_student',{p_section:nm,p_roll:j.roll,p_name:j.name||''})
      :await sb.from('students').update({name:j.name}).in('id',j.u.ids);
    if(r.error)failed.push(j.roll+': '+(r.error.message||'failed'));
    else if(j.kind==='add')added++;else updated++;
  }
  prog({done:jobs.length,total:jobs.length,failed:failed.length,current:null});
  if(added||updated)await loadAll();
  return {count:added,updated:updated,skipped:skipped,error:failed.join('; ')};
}
function secBulkProgLabel(p){
  if(!p.total)return 'Preparing…';
  if(p.done>=p.total)return 'Saved '+(p.total-p.failed)+' of '+p.total+'. Refreshing the list…';
  return (p.current&&p.current.kind==='upd'?'Updating':'Adding')+' student '+(p.done+1)+' of '+p.total+(p.current?' — '+p.current.roll+(p.current.name?', '+p.current.name:''):'')+(p.failed?' ('+p.failed+' failed)':'');
}
function secBulkProgHtml(p){
  var pct=p.total?Math.round(p.done/p.total*100):0;
  return '<div id="secBulkProg" style="margin-top:8px">'+
    '<div class="bar" role="progressbar" aria-label="Adding students" aria-valuemin="0" aria-valuemax="'+p.total+'" aria-valuenow="'+p.done+'"><i class="P" id="secBulkBar" style="width:'+pct+'%;transition:width .2s"></i></div>'+
    '<p class="hint" id="secBulkProgTxt" aria-live="polite">'+esc(secBulkProgLabel(p))+'</p>'+
  '</div>';
}
function secBulkProgUpdate(p){
  ui.secM.bulkProg=p;
  var bar=document.getElementById('secBulkBar'),txt=document.getElementById('secBulkProgTxt');
  if(!bar||!txt)return render();
  bar.style.width=(p.total?Math.round(p.done/p.total*100):0)+'%';
  bar.parentNode.setAttribute('aria-valuenow',p.done);
  txt.textContent=secBulkProgLabel(p);
}
function secBulkPreviewText(regs,text){
  if(!text||!text.trim())return 'Paste one student per line (e.g. "101, Ali Ahmed"). New roll numbers are added; roll numbers already in this section get the pasted name.';
  if(!regs||!regs.length)return '';
  var P=secBulkPlan(regs,text),parts=[];
  if(P.add.length)parts.push(P.add.length+' new student'+(P.add.length===1?'':'s')+' will be added');
  if(P.upd.length)parts.push(P.upd.length+' existing student'+(P.upd.length===1?'':'s')+' will get a new name'+(P.upd.length<=3?' ('+P.upd.map(function(u){return u.roll+': '+(u.old||'no name')+' → '+u.name;}).join('; ')+')':''));
  var left=[];
  if(P.same)left.push(P.same+' already the same');
  if(P.noName)left.push(P.noName+' already here with no name given');
  if(P.dup)left.push(P.dup+' repeated or without a roll number');
  if(!parts.length)return left.length?'Nothing to change ('+left.join(', ')+').':'No valid lines recognized yet.';
  return parts.join('; ')+'.'+(left.length?' Left unchanged: '+left.join(', ')+'.':'');
}
/* ---------- Bulk edit: the section's students as lines "roll ⇥ name ⇥ father ⇥ phone ⇥ shift" (tab or comma
   separated, so it copies to and from Excel / Sheets). Rows are matched by roll number; only changed details are saved,
   on every subject register of the section. Roll numbers not in the section are skipped (use Bulk add for those). */
function secEditText(students){
  return students.map(function(s){return [s.roll,s.name||'',s.father||'',s.phone||'',s.shift==='Evening'?'Evening':'Morning'].join('\t');}).join('\n');
}
function secEditPlan(regs,text){
  var ex={},P={upd:[],same:0,missing:[],bad:[],dup:0};
  regs.forEach(function(c){allOf(c).forEach(function(s){var k=rkey(s.roll);var e=ex[k]||(ex[k]={roll:s.roll,cur:{name:s.name||'',father:s.father||'',phone:s.phone||'',shift:s.shift==='Evening'?'Evening':'Morning'},ids:[]});e.ids.push(s.id);});});
  var seen={};
  String(text||'').split(/\r?\n/).forEach(function(line,li){
    if(!line.trim())return;
    var f=(line.indexOf('\t')>=0?line.split('\t'):line.split(',')).map(function(x){return x.trim().replace(/\s+/g,' ');});
    var roll=f[0],k=rkey(roll);if(!k)return;
    if(seen[k]){P.dup++;return;}seen[k]=1;
    var e=ex[k];if(!e){P.missing.push(roll);return;}
    /* a column left out keeps its current value; a column given empty clears it (except shift) */
    var nv={name:f.length>1?f[1]:e.cur.name,father:f.length>2?f[2]:e.cur.father,phone:f.length>3?f[3]:e.cur.phone,shift:e.cur.shift};
    if(f.length>4&&f[4]){var sh=f[4].toLowerCase();if(/^(e|eve|evening)$/.test(sh))nv.shift='Evening';else if(/^(m|mor|morning)$/.test(sh))nv.shift='Morning';else{P.bad.push('Roll '+roll+': shift must be Morning or Evening');return;}}
    if(nv.name.length>100||nv.father.length>100){P.bad.push('Roll '+roll+': names can be 100 characters at most');return;}
    if(nv.phone&&!/^\+?[0-9][0-9 -]{6,18}$/.test(nv.phone)){P.bad.push('Roll '+roll+': phone should be digits, e.g. 03001234567');return;}
    var ch=['name','father','phone','shift'].filter(function(x){return nv[x]!==e.cur[x];});
    if(!ch.length){P.same++;return;}
    P.upd.push({roll:e.roll,ids:e.ids,nv:nv,cur:e.cur,ch:ch});
  });
  return P;
}
function secEditPreviewText(regs,text){
  if(!text||!text.trim())return 'Each line: roll, name, father name, father phone, shift (Morning or Evening). Edit the lines, or paste them back from Excel.';
  var P=secEditPlan(regs,text),parts=[];
  var lab={name:'name',father:'father name',phone:'phone',shift:'shift'};
  if(P.upd.length)parts.push(P.upd.length+' student'+(P.upd.length===1?'':'s')+' will be updated'+(P.upd.length<=3?' ('+P.upd.map(function(u){return u.roll+': '+u.ch.map(function(x){return lab[x]+' '+(u.cur[x]||'blank')+' → '+(u.nv[x]||'blank');}).join(', ');}).join('; ')+')':''));
  var left=[];
  if(P.same)left.push(P.same+' unchanged');
  if(P.missing.length)left.push(P.missing.length+' not in this section ('+P.missing.slice(0,5).join(', ')+(P.missing.length>5?'…':'')+'; use Bulk add)');
  if(P.dup)left.push(P.dup+' repeated');
  var s=(parts.length?parts.join('; ')+'.':'No changes yet.')+(left.length?' '+left.join(', ')+'.':'');
  if(P.bad.length)s+=' Fix first: '+P.bad.slice(0,3).join('; ')+(P.bad.length>3?' (and '+(P.bad.length-3)+' more)':'')+'.';
  return s;
}
async function bulkEditStudentsInSection(head,sec,text,onProgress){
  var regs=regsOf(head,sec);
  if(!regs.length)return {updated:0,error:'No registers in this section.'};
  var P=secEditPlan(regs,text);
  if(P.bad.length)return {updated:0,error:P.bad.slice(0,3).join('; ')+(P.bad.length>3?' (and '+(P.bad.length-3)+' more)':'')+'.'};
  if(!P.upd.length)return {updated:0,error:'Nothing to change: every line matches what is saved.'};
  var updated=0,failed=[],prog=onProgress||function(){},now=new Date().toISOString();
  for(var i=0;i<P.upd.length;i++){
    var u=P.upd[i];
    prog({done:i,total:P.upd.length,failed:failed.length,current:{kind:'upd',roll:u.roll,name:u.nv.name}});
    var r=await sb.from('students').update({name:u.nv.name,father_name:u.nv.father||null,father_phone:u.nv.phone||null,shift:u.nv.shift,info_updated_by:ui.email,info_updated_at:now}).in('id',u.ids);
    if(r.error){failed.push(u.roll+': '+(r.error.message||'failed'));continue;}
    updated++;
    regs.forEach(function(c){allOf(c).forEach(function(s){if(u.ids.indexOf(s.id)>=0){s.name=u.nv.name;s.father=u.nv.father;s.phone=u.nv.phone;s.shift=u.nv.shift;}});});
  }
  prog({done:P.upd.length,total:P.upd.length,failed:failed.length,current:null});
  return {updated:updated,skipped:P.same+P.missing.length+P.dup,missing:P.missing.length,error:failed.join('; ')};
}
/* Saves every detail of one student (roll, name, father name, father phone, shift) on all registers of the section. */
function editStudentInSection(head,sec,oldRoll,d){
  var regs=regsOf(head,sec);
  oldRoll=String(oldRoll).trim();
  var newRoll=String(d.roll||'').trim(),newName=String(d.name||'').trim().replace(/\s+/g,' ');
  var father=String(d.father||'').trim().replace(/\s+/g,' '),phone=String(d.phone||'').trim().replace(/\s+/g,' '),shift=d.shift==='Evening'?'Evening':'Morning';
  if(!newRoll)return 'Roll number cannot be empty.';
  if(newName.length>100||father.length>100)return 'Names can be 100 characters at most.';
  if(phone&&!/^\+?[0-9][0-9 -]{6,18}$/.test(phone))return 'Father phone should be digits only, for example 03001234567.';
  if(newRoll.toLowerCase()!==oldRoll.toLowerCase()){
    var clash=regs.some(function(c){
      return c.students.some(function(s){return s.roll.toLowerCase()===newRoll.toLowerCase();});
    });
    if(clash)return 'Roll number '+newRoll+' is already used in this section.';
  }
  regs.forEach(function(c){
    c.students.forEach(function(s){
      if(s.roll.toLowerCase()===oldRoll.toLowerCase()){
        s.roll=newRoll;
        s.name=newName;s.father=father;s.phone=phone;s.shift=shift;
        dbUpdateStudent(s,true);
      }
    });
  });
  return '';
}
// Note: Student removal preserves student idx positions for existing attendance marks, but removal drops the student from reports once attendance exists.
async function removeStudentFromSection(head,sec,roll){
  var nm=(head+' · '+sec).slice(0,200);
  var r=await sb.rpc('remove_student',{p_section:nm,p_roll:String(roll).trim()});
  if(r.error)throw r.error;
  await loadAll();
}
/* One teacher per register: before assigning, end every other current teacher of the matching registers
   (they stop yesterday, so past attendance keeps their name). */
async function endOtherTeachers(name,email,subs){
  var keep=String(email||'').toLowerCase().trim(),t=todayISO(),lk=name.toLowerCase().trim();
  var wantSub=subs?subs.map(function(s){return String(s).toLowerCase().trim();}):null;
  var done={};
  activeClasses().forEach(function(c){
    if(c.name.toLowerCase().trim()!==lk)return;
    if(wantSub&&wantSub.indexOf(String(c.subject||'').toLowerCase().trim())<0)return;
    (c.assign||[]).forEach(function(a){
      var em=String(a.email||'').toLowerCase().trim();
      if(em===keep||(a.to&&a.to<t))return;
      done[em+'|'+(c.subject||'')]={em:em,sub:c.subject||''};
    });
  });
  for(var k in done){
    var r=await sb.rpc('unassign_teacher',{p_section:name,p_email:done[k].em,p_subjects:[done[k].sub]});
    if(r.error)throw r.error;
  }
}
async function assignTeachersToSection(head,sec,emails,from,subjects){
  var nm=(head+' · '+sec).slice(0,200);
  var t=from||todayISO();
  var subs=(subjects&&subjects.length)?subjects:null;
  emails=emails.slice(0,1); /* one teacher per register */
  /* Who teaches these registers now, so the old and new teacher can be told about the change. */
  var regsN=activeClasses().filter(function(c){return c.name===nm&&(!subs||subs.indexOf(c.subject||'')>=0);}),
    prevT=regsN.map(function(c){return {c:c,prev:String(currentTeacher(c,t)||'').toLowerCase()};});
  await endOtherTeachers(nm,emails[0],subs);
  for(var i=0;i<emails.length;i++){
    var em=emails[i].toLowerCase().trim();
    var r=await sb.rpc('assign_teacher',{p_section:nm,p_email:em,p_from:t,p_subjects:subs});
    if(r.error)throw r.error;
  }
  await refreshAssignments();
  if(isMgr()&&emails[0])notifyAssigned(nm,emails[0].toLowerCase().trim(),prevT,t);
}
/* Registrar assigned a teacher: tell the new teacher (which subjects, which section, from when),
   and tell anyone who taught those registers before that someone else now does. */
function notifyAssigned(nm,em,prevT,from){
  if(ui.noNotif)return;
  var got=prevT.filter(function(x){return x.prev!==em;});if(!got.length)return;
  var where=dispName(nm),subj=function(list){return list.map(function(x){return x.c.subject||'Register';}).join(', ');};
  var notes=[];
  if(em!==ui.email)notes.push({recipient:em,kind:'assigned',created_by:ui.email,
    title:'New '+(got.length===1?'subject':'subjects')+': '+subj(got)+' · '+where,
    details:{cls:nm,section:where,subjects:got.map(function(x){return x.c.subject||'';}),class_ids:got.map(function(x){return x.c.id;}),from:from}});
  var olds={};got.forEach(function(x){if(x.prev&&x.prev!==ui.email)(olds[x.prev]||(olds[x.prev]=[])).push(x);});
  Object.keys(olds).forEach(function(o){notes.push({recipient:o,kind:'unassigned',created_by:ui.email,
    title:subj(olds[o])+' · '+where+' now taught by '+teacherLabel(em),
    details:{cls:nm,section:where,subjects:olds[o].map(function(x){return x.c.subject||'';}),to:em,to_name:teacherLabel(em),from:from}});});
  if(notes.length)run(async function(){chk(await sb.from('notifications').insert(notes));});
}
/* After assigning or removing a teacher only the assignments changed: reload that one small table (one request)
   instead of the whole database (classes, ~8,000 students, attendance, marks…), which took several seconds. */
async function refreshAssignments(){
  var rows=await fetchAll('class_teachers',['id']),by={};
  rows.forEach(function(a){(by[a.class_id]||(by[a.class_id]=[])).push({id:a.id,email:a.teacher_email,from:a.from_day,to:a.to_day||null});});
  Object.keys(S.classes).forEach(function(id){S.classes[id].assign=by[id]||[];});
}
async function removeTeacherFromSection(head,sec,email,subjects){
  var nm=(head+' · '+sec).slice(0,200);
  var subs=(subjects&&subjects.length)?subjects:null;
  var r=await sb.rpc('unassign_teacher',{p_section:nm,p_email:email.toLowerCase().trim(),p_subjects:subs});
  if(r.error)throw r.error;
  await refreshAssignments();
}
/* Student search on Sections: by college roll number or by name, in the program chosen in the
   Class / Program list, or in every program of both years when "All programs" is chosen. */
function secSearchHtml(){
  var S_sec=ui.secM,q=String(S_sec.q||'').trim().toLowerCase();
  if(!q)return '';
  var fProg=S_sec.filterProg||'all',isRoll=/^\d+$/.test(q),words=q.split(/\s+/),hits=[];
  allSections().forEach(function(s){
    if(fProg!=='all'&&s.head!==fProg)return;
    var seen={};
    s.regs.forEach(function(c){(c.students||[]).forEach(function(st){
      var r=String(st.roll||''),rk=r.toLowerCase();if(seen[rk])return;
      var nm=String(st.name||'').toLowerCase();
      var ok=isRoll?rk.indexOf(q)===0:(rk===q||words.every(function(w){return nm.indexOf(w)>=0;}));
      if(!ok)return;seen[rk]=1;
      hits.push({s:s,st:st,exact:rk===q});
    });});
  });
  hits.sort(function(a,b){return (b.exact-a.exact)||(String(a.st.roll).length-String(b.st.roll).length)||String(a.st.roll).localeCompare(String(b.st.roll),undefined,{numeric:true});});
  var where=fProg==='all'?'all programs of First and Second Year':esc(fProg);
  if(!hits.length)return '<p class="hint" role="status">No student '+(isRoll?'with college roll '+esc(q):'named “'+esc(S_sec.q.trim())+'”')+' in '+where+(SHIFT==='all'?'':' ('+esc(shiftWord().toLowerCase())+')')+'.</p>';
  var max=50;
  return '<p class="hint" role="status">'+hits.length+' student'+(hits.length===1?'':'s')+' found in '+where+(hits.length>max?', showing the first '+max:'')+'. Click one to open their section.</p>'+
    '<ul class="list sq-res">'+hits.slice(0,max).map(function(x){
      var st=x.st;
      return '<li><button type="button" class="sq-hit" data-act="secopenst" data-k="'+esc(x.s.key)+'" data-r="'+esc(st.roll)+'">'+
        '<span class="roll">'+esc(st.roll)+'</span>'+
        '<span><span class="sname" dir="auto">'+(st.name?esc(st.name):'<span class="muted">No name</span>')+'</span>'+(st.father?'<br><span class="hint" dir="auto">S/o '+esc(st.father)+'</span>':'')+'</span>'+
        '<span class="sq-where"><b>'+esc(x.s.sec)+'</b><br><span class="hint">'+esc(x.s.head)+'</span></span></button></li>';
    }).join('')+'</ul>';
}
function viewSections(){
  var mgr=isMgr(),h=topbar('Sections',mgr?'Create, manage rosters and assign teachers':'Sections list',false),wait=loadingBody();
  if(wait)return h+wait;
  if(!mgr)return h+'<section class="empty"><p class="muted">Only managers can manage sections.</p></section>';
  var S_sec=ui.secM,all=allSections();
  h+=shiftNote('sections');
  var headsSeen={},progOptions=[];
  allHeads().forEach(function(hd){if(hd&&!headsSeen[hd]){headsSeen[hd]=true;progOptions.push(hd);}});
  sortHeads(progOptions);
  /* Students in a program (or in a whole year when hd is empty), as counted on the section cards. */
  function progStu(hd,yr){return all.reduce(function(a,s){return a+((hd?s.head===hd:s.head.indexOf(yr)===0)?s.studentsCount:0);},0);}
  /* 'N sections · M students' for a program, or for the whole year when hd is empty. */
  function progCount(hd,yr){var n=all.filter(function(s){return hd?s.head===hd:s.head.indexOf(yr)===0;}).length,st=progStu(hd,yr);return n+' section'+(n===1?'':'s')+' · '+st+' student'+(st===1?'':'s');}

  var fYear=YEARS.indexOf(S_sec.filterYear)>=0?S_sec.filterYear:YEARS[0],fProg=S_sec.filterProg||'all';
  /* A program left over from the other year is not in this year's list: the dropdown would show
     "All programs" while the page filtered by the old one and found nothing. */
  if(fProg!=='all'&&fProg.indexOf(fYear+' · ')!==0)fProg=S_sec.filterProg='all';
  var list=all.filter(function(s){
    if(fYear!=='All'&&s.head.indexOf(fYear)!==0)return false;
    if(fProg!=='all'&&s.head!==fProg)return false;
    return true;
  });

  h+='<div class="stack">'+dupBlock();
  h+=yearTabs(fYear,'secfilteryear',function(y){
    var ys=all.filter(function(s){return yearOf(s.head)===y;}),st=ys.reduce(function(a,s){return a+s.studentsCount;},0);
    return ys.length+' section'+(ys.length===1?'':'s')+' · '+st+' student'+(st===1?'':'s');
  });

  h+='<div class="row" style="justify-content:space-between;align-items:flex-end">'+
    '<label class="lbl" style="flex:1;min-width:200px">Class / Program'+
    '<select class="field" id="secProgFilter"><option value="all"'+(fProg==='all'?' selected':'')+'>All programs ('+progCount('',fYear)+')</option>'+
    progOptions.filter(function(hd){return fYear==='All'||hd.indexOf(fYear)===0;}).map(function(hd){
      return '<option value="'+esc(hd)+'"'+(fProg===hd?' selected':'')+'>'+esc(hd)+' ('+progCount(hd)+')</option>';
    }).join('')+'</select></label>'+
    '<button class="btn primary icobtn" data-act="seccreateopen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/></svg>Create section</button>'+
    '</div>';

  h+='<div class="sq"><label class="lbl">Find a student'+
    '<input class="field" type="search" id="secQ" value="'+esc(S_sec.q||'')+'" placeholder="Type a name or college roll no., e.g. 1125 or Ahmed Mustafa" autocomplete="off" spellcheck="false"></label>'+
    '<p class="hint" style="margin:4px 0 0">Searches '+(fProg==='all'?'<b>all programs</b> of both years':'<b>'+esc(fProg)+'</b> only')+'. Choose a program in Class / Program above to search just that program.</p>'+
    '<div id="secQRes" aria-live="polite">'+secSearchHtml()+'</div></div>';

  if(S_sec.createOpen){
    var availHeads=progOptions.filter(function(hd){return fYear==='All'||hd.indexOf(fYear)===0;});
    if(!availHeads.length)availHeads=progOptions;
    /* Keep the saved program in step with what the dropdown shows: a program left over from another
       year or filter is not in this list, and the browser would show the first option while saving the old one. */
    if(availHeads.indexOf(S_sec.createHead)<0)S_sec.createHead=availHeads.indexOf(fProg)>=0?fProg:(availHeads[0]||'');
    var cSubs=S_sec.createHead?secSubjectsFor(S_sec.createHead):[];
    var cb=S_sec.createBusy,dis=cb?' disabled':'';
    h+='<section class="card"><h3>Create new section</h3>'+
      '<label class="lbl">Class / Program<select class="field" id="secCreateHead"'+dis+'>'+
      availHeads.map(function(hd){return '<option value="'+esc(hd)+'"'+(S_sec.createHead===hd?' selected':'')+'>'+esc(hd)+' ('+progCount(hd)+')</option>';}).join('')+
      '</select></label>'+
      '<label class="lbl">Section name(s)<input class="field" id="secCreateName" value="'+esc(S_sec.createName)+'" placeholder="e.g. IP3  or  IP3, IP4, IP5" autocomplete="off"'+dis+'></label>'+
      (cb?secCreateProgHtml(cb)
        :'<p class="hint" id="secCreateWhere">'+secCreateWhereText(S_sec.createHead,S_sec.createName,cSubs)+'</p>')+
      (S_sec.createMsg?'<p class="hint warn" role="alert">'+esc(S_sec.createMsg)+'</p>':'')+
      '<div class="row">'+(cb?'<button class="btn primary busy" disabled><span class="spin" aria-hidden="true"></span>Creating section…</button>'
        :'<button class="btn primary" data-act="seccreate">Create section</button><button class="btn" data-act="seccreatecancel">Cancel</button>')+'</div>'+
      '</section>';
  }

  if(!list.length){
    h+='<section class="empty"><h2>No sections found</h2><p class="muted">'+(all.length?'No sections match the current filter. Try changing the Year or Program above.':'No sections created yet. Click "Create section" above.')+'</p></section>';
  }else{
    h+='<ul class="classes">'+list.map(function(s){
      return '<li><div class="sec-card" role="button" tabindex="0" data-act="secopen" data-k="'+esc(s.key)+'" aria-label="Open '+esc(dispName(s.head+' · '+s.sec))+'">'+
        '<div class="sec-header"><h2 style="margin:0">'+esc(secShow(s.head,s.sec)||s.head.split(' · ').slice(1).join(' · ')||s.head)+' '+shiftTag(regsShift(s.regs))+'</h2><button type="button" class="chip stcount '+(s.studentsCount?'P':'')+'" data-act="secopenst" data-k="'+esc(s.key)+'" title="See the students of '+esc(s.sec)+'">'+s.studentsCount+' student'+(s.studentsCount===1?'':'s')+'</button></div>'+
        '<div class="cc-sub">'+esc(s.head)+' · '+s.regs.length+' subject register'+(s.regs.length===1?'':'s')+'</div>'+
        '<div class="subtch-list">'+secSubjectTeachers(s.regs).map(function(x){
          return '<button type="button" class="subtch" data-act="subtch" data-cid="'+esc(x.cid)+'" aria-haspopup="dialog" title="Change the '+esc(x.subject)+' teacher">'+
            '<span class="subtch-sub">'+esc(x.subject)+'</span>'+
            (x.teachers.length?x.teachers.map(function(em){return '<span class="chip blue">'+esc(teacherLabel(em))+'</span><span class="subtch-em">'+esc(em)+'</span>';}).join('')
              :'<span class="chip L">No teacher</span>')+'</button>';
        }).join('')+
        '</div>'+
        '</div></li>';
    }).join('')+'</ul>';
  }

  return h+'</div>';
}
function viewSectionDetail(){
  var mgr=isMgr();
  if(!mgr){ui.view='home';return viewHome();}
  var S_sec=ui.secM,k=S_sec.openSec;
  if(!k||k.indexOf('|')<0){ui.view='sections';return viewSections();}
  var parts=k.split('|'),head=parts[0],sec=parts[1];
  var regs=regsOf(head,sec);
  if(!regs.length){
    /* Same section saved with different capitals (or a rename the server stored slightly differently): open that one. */
    var alt=regsOf(head).filter(function(c){return splitName(c.name).sec.toLowerCase()===sec.toLowerCase();});
    if(alt.length){sec=splitName(alt[0].name).sec;S_sec.openSec=head+'|'+sec;regs=regsOf(head,sec);}
  }
  if(!regs.length){
    return topbar('Section not found','','sections')+'<div class="stack"><section class="empty"><p class="warn">This section has been deleted or archived.</p><div class="row"><button class="btn primary" data-act="nav" data-v="sections">Back to Sections</button></div></section></div>';
  }
  if(!regs.some(inShift)){
    var other=SHIFT==='Evening'?'Morning':'Evening';
    return topbar(sec,head,'sections')+'<div class="stack"><section class="empty"><h3>Not in the '+SHIFT.toLowerCase()+' shift</h3><p class="muted">'+esc(sec)+' has only '+other.toLowerCase()+' students.</p><div class="row"><button class="btn primary" data-act="shift" data-v="'+other+'">Switch to '+other+'</button><button class="btn" data-act="nav" data-v="sections">Back to Sections</button></div></section></div>';
  }
  var base=regs[0],students=base.students||[],tchs=sectionTeachers(head,sec);
  var h=topbar(sec,head+(regsShift(regs)?' · '+regsShift(regs)+' shift':''),'sections');
  h+='<div class="stack">';

  h+='<section class="card">'+
    '<div class="sec-header"><div><h3>'+esc(sec)+' Overview</h3><p class="hint">'+esc(head)+' · '+regs.length+' registers ('+esc(regs.map(function(r){return r.subject||'General';}).join(', '))+')</p></div>'+
    '<div class="row" style="gap:6px">'+
    '<button class="btn small" data-act="secrenameopen">Rename section</button>'+
    '<button class="btn small" data-act="secdupopen">Duplicate section</button>'+
    '<button class="btn small danger" data-act="secdelopen">Delete section</button>'+
    '</div></div>'+
    (S_sec.renameDone?'<p class="okmsg" role="status"><span aria-hidden="true">✓</span> '+esc(S_sec.renameDone)+' Teachers and students are unchanged.</p>':'');

  if(S_sec.dupOpen){
    var db=S_sec.dupBusy,dd=db?' disabled':'',dupSubs=regs.map(function(r){return r.subject||'General';});
    var nT=secSubjectTeachers(regs).filter(function(x){return x.teachers.length;}).length;
    var dP=secCreateParse(head,S_sec.dupName);
    h+='<div class="card" style="margin-top:10px;background:var(--surface2)">'+
      '<h3>Duplicate '+esc(sec)+'</h3>'+
      '<p class="hint">Makes a new section in <b>'+esc(head)+'</b> with the same '+dupSubs.length+' subjects ('+esc(dupSubs.join(', '))+'). Attendance and exam marks are not copied.</p>'+
      '<label class="lbl">New section name(s)<input class="field" id="secDupName" value="'+esc(S_sec.dupName)+'" placeholder="e.g. '+esc(sec.replace(/^Section /,''))+'-B  or  IP3, IP4" autocomplete="off"'+dd+'></label>'+
      '<label class="chk"><input type="checkbox" id="secDupT"'+(S_sec.dupTeachers?' checked':'')+dd+'><span>Copy teachers ('+nT+' of '+dupSubs.length+' subjects have one)</span></label>'+
      (db?secCreateProgHtml(db):(dP.exist.length?'<p class="hint warn">Already exist, will be skipped: '+esc(dP.exist.join(', '))+'.</p>':''))+
      (S_sec.dupMsg?'<p class="hint warn" role="alert">'+esc(S_sec.dupMsg)+'</p>':'')+
      '<div class="row" style="margin-top:8px">'+(db?'<button class="btn primary small busy" disabled><span class="spin" aria-hidden="true"></span>Duplicating…</button>'
        :'<button class="btn primary small" data-act="secdupdo">Duplicate</button><button class="btn small" data-act="secdupcancel">Cancel</button>')+'</div>'+
      '</div>';
  }

  if(S_sec.renameOpen){
    h+='<div class="card" style="margin-top:10px;background:var(--surface2)">'+
      '<h3>Rename '+esc(sec)+'</h3>'+
      '<label class="lbl">New section name<input class="field" id="secRenameVal" value="'+esc(S_sec.renameVal||sec.replace(/^Section /,''))+'" placeholder="e.g. M2" autocomplete="off"'+(S_sec.renameBusy?' disabled':'')+'></label>'+
      (S_sec.renameMsg?'<p class="hint warn" role="alert">'+esc(S_sec.renameMsg)+'</p>':'')+
      '<div class="row">'+(S_sec.renameBusy
        ?'<button class="btn primary small busy" disabled aria-live="polite"><span class="spin" aria-hidden="true"></span>'+esc(S_sec.renameBusy)+'</button>'
        :'<button class="btn primary small" data-act="secrenamesave">Save</button><button class="btn small" data-act="secrenamecancel">Cancel</button>')+'</div>'+
      '</div>';
  }

  if(S_sec.delConfirm){
    h+='<div class="card warn" style="margin-top:10px;border-color:var(--af)">'+
      '<h3>Delete '+esc(sec)+'?</h3>'+
      '<p class="hint">The section is removed from all lists, but nothing is erased: its '+regs.length+' subject registers are archived with every student, all attendance and all exam marks kept in the database, so it can be restored.</p>'+
      (S_sec.delMsg?'<p class="hint warn" role="alert">'+esc(S_sec.delMsg)+'</p>':'')+
      '<div class="row">'+(S_sec.delBusy
        ?'<button class="btn danger small armed busy" disabled aria-live="polite"><span class="spin" aria-hidden="true"></span>'+esc(S_sec.delBusy)+'</button>'
        :'<button class="btn danger small armed" data-act="secdeldo">Yes, delete section</button><button class="btn small" data-act="secdelcancel">Cancel</button>')+'</div>'+
      '</div>';
  }
  h+='</section>';

  h+='<section class="card">'+
    '<div class="sec-header"><div><h3>Subjects &amp; teachers</h3><p class="hint">Each subject of '+esc(sec)+' with the teacher who takes its attendance. Use Change or Assign to set a teacher.</p></div>'+
    (!S_sec.tPickOpen?'<button class="btn small primary icobtn" data-act="sectpickopen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/></svg>Assign teacher</button>':'')+
    '</div>';

  if(S_sec.tPickOpen){
    var availTchs=(ui.tp.list||[]).filter(function(x){return x.email;});
    h+='<div class="card" style="margin-top:10px;background:var(--surface2)">'+
      '<h3>Assign a teacher to '+esc(sec)+'</h3>'+
      '<p class="hint">Choose one teacher, then the subject they teach in this section.</p>';
    if(!availTchs.length){
      h+='<p class="muted">All listed teachers are already assigned to this section, or no teachers with email logins exist.</p>';
    }else{
      h+='<input class="field" type="search" id="secTQ" placeholder="Type a name or department to filter…" autocomplete="off" aria-label="Filter teachers" style="margin-bottom:6px">'+
        '<div class="checks" id="secTList" style="max-height:220px;overflow-y:auto;padding:4px 0">'+
        availTchs.map(function(tc){
          var isSel=!!S_sec.selectedTids[tc.email];
          return '<label class="chk" style="width:100%" data-q="'+esc((String(tc.name||'')+' '+String(tc.department||'')+' '+tc.email).toLowerCase())+'"><input type="radio" name="secTPick" data-act="sectchchk" data-em="'+esc(tc.email)+'"'+(isSel?' checked':'')+'><span><b>'+esc(tc.name||tc.email)+'</b> · <span class="hint">'+esc(tc.department||'General')+' ('+esc(tc.email)+')</span></span></label>';
        }).join('')+'</div>';
    }
    var subOptions=regs.map(function(c){return c.subject;}).filter(Boolean);
    h+='<div class="row" style="align-items:flex-end;margin-top:8px">'+
      '<label class="lbl" style="flex:1;min-width:180px">Subject<select class="field" id="secTSubs"><option value="">All subjects (default)</option>'+
      subOptions.map(function(sub){
        return '<option value="'+esc(sub)+'"'+(S_sec.subSel===sub?' selected':'')+'>'+esc(sub)+'</option>';
      }).join('')+'</select></label>'+
      '<label class="lbl" style="flex:1;min-width:140px">Teaches from<input class="field mono" id="secTFrom" type="date" value="'+esc(S_sec.tFrom||todayISO())+'"></label>'+
      '</div>';
    if(S_sec.tMsg)h+='<p class="hint warn" role="alert">'+esc(S_sec.tMsg)+'</p>';
    h+='<div class="row" style="margin-top:8px">'+
      '<button class="btn primary small" data-act="secassignsave"'+(!availTchs.length?' disabled':'')+'>Assign teacher</button>'+
      '<button class="btn small" data-act="sectpickcancel">Cancel</button>'+
      '</div></div>';
  }

  var subTs=secSubjectTeachers(regs),noT=subTs.filter(function(x){return !x.teachers.length;}).length;
  if(noT)h+='<p class="hint warn">'+noT+' of '+subTs.length+' subject'+(subTs.length===1?' has':'s have')+' no teacher.</p>';
  h+='<ul class="list"><li class="srow-edit sthead subt-row" aria-hidden="true"><span>Subject</span><span>Teacher</span><span></span></li>'+subTs.map(function(x){
    var who=x.teachers.length?x.teachers.map(function(em){
      var tObj=(ui.tp.list||[]).filter(function(y){return String(y.email).toLowerCase()===String(em).toLowerCase();})[0];
      return '<div><b>'+esc(teacherLabel(em))+'</b><br><span class="hint">'+esc(tObj&&tObj.department?tObj.department:'Teacher')+' · '+esc(em)+'</span></div>';
    }).join(''):'<span class="chip L">No teacher</span>';
    return '<li class="srow-edit subt-row"><b>'+esc(x.subject)+'</b><div class="stack" style="gap:6px">'+who+'</div>'+
      '<button type="button" class="btn small'+(x.teachers.length?'':' primary')+'" data-act="subtch" data-cid="'+esc(x.cid)+'" aria-haspopup="dialog">'+(x.teachers.length?'Change':'Assign')+'</button></li>';
  }).join('')+'</ul>';
  h+='</section>';

  h+='<section class="card" id="secStudents" tabindex="-1">'+
    '<div class="sec-header"><div><h3>Students ('+students.length+')</h3><p class="hint">Students enrolled in '+esc(sec)+'. Changes automatically apply across all subject registers.</p></div>'+
    '<div class="row" style="gap:6px">'+
    (!S_sec.stAddOpen?'<button class="btn small primary icobtn" data-act="secstaddopen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/></svg>Add student</button>':'')+
    (!S_sec.bulkOpen?'<button class="btn small" data-act="secbulkopen">Bulk add / Paste</button>':'')+
    (!S_sec.beOpen&&students.length?'<button class="btn small" data-act="secbeopen">Bulk edit / Paste</button>':'')+
    (!S_sec.rmAllOpen&&students.length?'<button class="btn small danger" data-act="secrmallopen"'+(S_sec.rmBusy?' disabled':'')+'>Remove all students</button>':'')+
    '</div></div>';

  if(S_sec.rmAllOpen&&students.length){
    var rb=S_sec.rmAllBusy,sw=SHIFT==='all'?'':' '+SHIFT.toLowerCase()+'-shift';
    h+='<div class="card warn" style="margin-top:10px;border-color:var(--af)" role="alertdialog" aria-label="Remove all students">'+
      '<h3>Remove all '+students.length+sw+' students from '+esc(sec)+'?</h3>'+
      '<p class="hint">They are removed from all '+regs.length+' subject registers of '+esc(sec)+'. Their attendance and marks in this section will no longer show.'+(sw?' Students of the other shift are not touched.':'')+' This cannot be undone here.</p>'+
      (S_sec.rmAllMsg?'<p class="hint warn" role="alert">'+esc(S_sec.rmAllMsg)+'</p>':'')+
      '<div class="row">'+(rb
        ?'<button class="btn danger small armed busy" disabled aria-live="polite"><span class="spin" aria-hidden="true"></span>'+esc(rb)+'</button>'
        :'<button class="btn danger small armed" data-act="secrmalldo">Yes, remove all '+students.length+'</button><button class="btn small" data-act="secrmallcancel">Cancel</button>')+'</div>'+
      '</div>';
  }

  if(S_sec.beOpen){
    h+='<div class="card" style="margin-top:10px;background:var(--surface2)">'+
      '<h3>Bulk edit students</h3>'+
      '<p class="hint">One student per line: <b>roll, name, father name, father phone, shift</b>. The box starts with everyone in '+esc(sec)+(SHIFT?' ('+esc(shiftWord().toLowerCase())+')':'')+', separated by tabs, so you can copy it to Excel or Google Sheets, edit it there and paste it back. Students are matched by roll number; only what you change is saved, in all '+regs.length+' subject registers. To change a roll number, use <b>Edit</b> on that student.</p>'+
      '<div class="row" style="gap:6px;margin-bottom:6px"><button class="btn small" data-act="secbecopy"'+(S_sec.bulkProg?' disabled':'')+'>Copy all</button><button class="btn small" data-act="secbereset"'+(S_sec.bulkProg?' disabled':'')+'>Start again from saved</button></div>'+
      '<textarea class="field mono" id="secBeIn" rows="10" spellcheck="false" style="white-space:pre;overflow-x:auto"'+(S_sec.bulkProg?' disabled':'')+'>'+esc(S_sec.beText)+'</textarea>'+
      (S_sec.bulkProg?secBulkProgHtml(S_sec.bulkProg):'<p class="hint" id="secBePreview">'+esc(secEditPreviewText(regs,S_sec.beText))+'</p>')+
      (S_sec.beMsg?'<p class="hint warn" role="alert">'+esc(S_sec.beMsg)+'</p>':'')+
      '<div class="row" style="margin-top:8px">'+
        (S_sec.bulkProg?'<button class="btn primary small busy" disabled><span class="spin" aria-hidden="true"></span>Saving changes…</button>'
          :'<button class="btn primary small" data-act="secbesave">Save changes</button><button class="btn small" data-act="secbecancel">Cancel</button>')+
      '</div>'+
      '</div>';
  }

  if(S_sec.stAddOpen){
    h+='<div class="card" style="margin-top:10px;background:var(--surface2)">'+
      '<h3>Add student to '+esc(sec)+'</h3>'+
      '<div class="row" style="align-items:flex-end">'+
      '<label class="lbl" style="flex:1;min-width:120px">Roll number<input class="field mono" id="secStRoll" value="'+esc(S_sec.stRoll)+'" placeholder="e.g. 101" autocomplete="off"></label>'+
      '<label class="lbl" style="flex:2;min-width:180px">Student name<input class="field" id="secStName" value="'+esc(S_sec.stName)+'" placeholder="e.g. Muhammad Ali" autocomplete="off"></label>'+
      '</div>'+
      (S_sec.stMsg?'<p class="hint warn" role="alert">'+esc(S_sec.stMsg)+'</p>':'')+
      '<div class="row" style="margin-top:8px"><button class="btn primary small" data-act="secstaddsave">Add student</button><button class="btn small" data-act="secstaddcancel">Cancel</button></div>'+
      '</div>';
  }

  if(S_sec.bulkOpen){
    h+='<div class="card" style="margin-top:10px;background:var(--surface2)">'+
      '<h3>Bulk add students</h3>'+
      '<p class="hint">Paste students one per line (e.g. "101, Muhammad Ali" or copy-pasted two columns from Excel/Google Sheets). If a roll number is already in this section, that student&#39;s name is updated instead of adding them again.</p>'+
      '<textarea class="field mono" id="secBulkIn" rows="6" placeholder="101, Muhammad Ali&#10;102, Usman Tariq"'+(S_sec.bulkProg?' disabled':'')+'>'+esc(S_sec.bulkText)+'</textarea>'+
      (S_sec.bulkProg?secBulkProgHtml(S_sec.bulkProg):'<p class="hint" id="secBulkPreview">'+esc(secBulkPreviewText(regs,S_sec.bulkText))+'</p>')+
      (S_sec.stMsg?'<p class="hint warn" role="alert">'+esc(S_sec.stMsg)+'</p>':'')+
      '<div class="row" style="margin-top:8px">'+
        (S_sec.bulkProg?'<button class="btn primary small busy" disabled><span class="spin" aria-hidden="true"></span>Adding students…</button>'
          :'<button class="btn primary small" data-act="secbulksave">Save students</button><button class="btn small" data-act="secbulkcancel">Cancel</button>')+
      '</div>'+
      '</div>';
  }

  if(!students.length){
    h+='<p class="muted">No students in this section yet. Use "+ Add student" or "Bulk add / Paste" above.</p>';
  }else{
    var named=students.filter(function(s){return s.name;}).length;
    if(named<students.length)h+='<p class="hint">'+(named?(students.length-named)+' of '+students.length+' students have no name yet.':'No names saved for these students yet.')+' Click <b>Edit</b> to add a name, or use <b>Bulk add / Paste</b> with "roll, name" lines.</p>';
    h+='<ul class="list"><li class="srow-edit sthead" aria-hidden="true"><span>Roll</span><span>Student · father · phone</span><span></span></li>'+students.map(function(st){
      var isEd=S_sec.editRoll===st.roll,armed=S_sec.armedRoll===st.roll;
      if(isEd){
        var shv=S_sec.editShift==='Evening'?'Evening':'Morning';
        return '<li class="stfull"><h3 style="margin:0 0 8px">Edit roll '+esc(st.roll)+'</h3>'+
          '<div class="row"><label class="lbl" style="flex:0 1 120px">Roll<input class="field mono" id="secEditRollVal" value="'+esc(S_sec.editRollVal)+'" placeholder="Roll" autocomplete="off"></label>'+
          '<label class="lbl" style="flex:2;min-width:180px">Student name<input class="field" id="secEditNameVal" value="'+esc(S_sec.editNameVal)+'" placeholder="Type the student name" dir="auto" maxlength="100" autocomplete="off"></label></div>'+
          '<div class="row"><label class="lbl" style="flex:2;min-width:180px">Father name<input class="field" id="secEditFather" value="'+esc(S_sec.editFather||'')+'" dir="auto" maxlength="100" autocomplete="off"></label>'+
          '<label class="lbl" style="flex:1;min-width:150px">Father phone<input class="field mono" id="secEditPhone" type="tel" inputmode="tel" maxlength="20" value="'+esc(S_sec.editPhone||'')+'" placeholder="03001234567" autocomplete="off"></label>'+
          '<div class="lbl" style="flex:0 1 200px">Shift<span class="seg shiftseg" role="group" aria-label="Shift">'+['Morning','Evening'].map(function(sh){return '<button type="button" data-act="shpick" data-k="sec" data-v="'+sh+'" aria-pressed="'+((shv==='Evening'?'Evening':'Morning')===sh)+'">'+sh+'</button>';}).join('')+'</span></div></div>'+
          '<p class="hint" style="margin:0 0 8px">Saved for this student in all '+regs.length+' subject registers of '+esc(sec)+'.</p>'+
          '<div class="row" style="gap:4px"><button class="btn small primary" data-act="secsteditsave">Save</button><button class="btn small" data-act="secsteditcancel">Cancel</button></div>'+
          '</li>';
      }
      if(armed){
        return '<li class="srow-edit" style="grid-template-columns:1fr auto;gap:8px;background:var(--warn-bg,#fff3cd);padding:8px 12px;border-radius:6px;border:1px solid #ffeeba">'+
          '<div><b>Remove roll '+esc(st.roll)+' ('+esc(st.name||'unnamed')+')?</b><br><span class="hint" style="color:#856404">This student will be removed from every subject register of this section.</span></div>'+
          (S_sec.rmBusy===st.roll
            ?'<span class="row" style="gap:4px;align-self:center"><button class="btn small danger armed busy" disabled aria-live="polite"><span class="spin" aria-hidden="true"></span>Removing…</button></span>'
            :'<span class="row" style="gap:4px;align-self:center"><button class="btn small danger armed" data-act="secstrm" data-r="'+esc(st.roll)+'">Confirm remove</button>'+
          '<button class="btn small" data-act="secstrmcancel">Cancel</button></span>')+
          '</li>';
      }
      var more=[st.father?'S/o '+st.father:'',st.phone||'',st.board?'Board roll '+st.board:'',st.shift==='Evening'?'Evening shift':''].filter(Boolean).join(' · ');
      return '<li class="srow-edit" data-roll="'+esc(st.roll)+'"><span class="roll">'+esc(st.roll)+'</span><span>'+(st.name?'<span class="sname" dir="auto">'+esc(st.name)+'</span>':'<span class="muted">No name</span>')+(more?'<br><span class="hint" dir="auto">'+esc(more)+'</span>':'')+'</span>'+
        '<span class="row" style="gap:4px"><button class="btn small" data-act="secstedit" data-r="'+esc(st.roll)+'">Edit</button>'+
        '<button class="btn small danger" data-act="secstrm" data-r="'+esc(st.roll)+'">Remove</button></span>'+
        '</li>';
    }).join('')+'</ul>';
  }
  h+='</section>';

  return h+'</div>';
}

/* ---------- teachers ---------- */
async function loadTeachers(){
  ui.tp.err='';
  try{var r=await sb.from('teachers').select('*').is('removed_at',null).order('department').order('sort_no',{nullsFirst:false}).order('name');
    if(r.error){ui.tp.list=[];ui.tp.err=/teachers|schema cache|PGRST205|42P01/.test((r.error.code||'')+' '+(r.error.message||''))?'setup':'load';}
    else{ui.tp.list=(r.data||[]).filter(function(x){return !x.removed_at;});ui.tp.gone=[];ui.tp.removed=[];}
  }catch(e){ui.tp.list=[];ui.tp.err='load';}
  applyTpRoute();
  render();
}
/* Extra words a register dropdown entry matches, so "1st"/"2nd" find the year. */
function regAlias(c){return /^First Year/.test(c.name)?'1st fy':/^Second Year/.test(c.name)?'2nd sy':/^\d(st|rd|th) Semester/.test(c.name)?'bs sem s'+c.name.charAt(0):'';}
function regPicks(regs,free){var t=todayISO();return regs.filter(function(c){return !free||!currentTeacher(c,t);});}
function tById(id){return (ui.tp.list||[]).filter(function(x){return x.id===id;})[0]||null;}
/* Put back a teacher removed this session, with the same id, email, designation and order. Their register assignments were kept, since those are stored by email. */
async function restoreTeacher(id){
  var g=(ui.tp.gone||[]).filter(function(r){return r.id===id;})[0],rm=ui.tp.removed||[],x=g||rm.filter(function(r){return r.id===id;})[0];if(!x)return;
  var r=g?await sb.from('teachers').update({removed_at:null}).eq('id',id):await sb.from('teachers').insert(x);
  if(r.error){console.error(r.error);toast('Could not restore '+x.name+'.');return;}
  if(!g)ui.tp.removed=rm.filter(function(r){return r.id!==id;});
  ui.tp.dopen=ui.tp.dopen||{};ui.tp.dopen[x.department||'Other']=true;
  toast('Restored '+x.name+' to '+(x.department||'the list')+'.');await loadTeachers();
}
/* Hide a teacher from the list (removed_at), keeping the row so they can be restored any time.
   Before the removed_at column exists, falls back to deleting, with Restore available until the page reloads. */
async function removeTeacher(id){
  var x=tById(id),r=await sb.from('teachers').update({removed_at:new Date().toISOString()}).eq('id',id),soft=true;
  if(r.error&&/removed_at|PGRST204|42703/.test((r.error.code||'')+' '+(r.error.message||''))){soft=false;r=await sb.from('teachers').delete().eq('id',id);}
  if(r.error){console.error(r.error);toast('Could not remove the teacher.');return;}
  if(!soft&&x)(ui.tp.removed||(ui.tp.removed=[])).unshift(Object.assign({},x));
  ui.tp.open='';
  toast('Removed '+(x?x.name:'the teacher')+(soft&&x?'. Restore them any time from '+(x.department||'Other')+' → Removed.':' from the list.'),x?function(){toastEl.hidden=true;restoreTeacher(id);}:null);
  await loadTeachers();
}
function depts(){var s={};(ui.tp.list||[]).forEach(function(x){if(x.department)s[x.department]=1;});if(!Object.keys(s).length)s['Computer Science']=1;return Object.keys(s).sort();}
function teacherRows(){
  var map={},t=todayISO(),out=[];
  (ui.tp.list||[]).forEach(function(x){
    var r={key:x.id,id:x.id,email:x.email||'',name:x.name||'',dept:x.department||'',des:x.designation||'',qual:x.qualification||'',phone:x.phone||'',regs:[]};
    out.push(r);if(r.email)map[r.email]=r;});
  activeClasses().forEach(function(c){(c.assign||[]).forEach(function(a){
    if(!(a.from<=t&&(!a.to||t<=a.to)))return;
    var r=map[a.email];
    if(!r){r=map[a.email]={key:'u:'+a.email,id:'',email:a.email,name:'',dept:'Not in the staff list',des:'',qual:'',regs:[],unlisted:true};out.push(r);}
    r.regs.push({c:c,a:a});});});
  return out;
}
function tName(r){return r.name||(r.email?r.email.split('@')[0]:'');}
function initialOf(n){return (n.replace(/^((mr|mrs|ms|mst|dr|rao|malik|syed|mian)\.?\s+)+/i,'').trim().charAt(0)||'?').toUpperCase();}
/* Every word typed must appear somewhere (name, department, email, designation, phone), so "ali physics" works. */
function tMatch(r,q){if(!q)return true;var s=(r.name+' '+r.dept+' '+r.email+' '+r.des+' '+(r.phone||'')).toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every(function(w){return s.indexOf(w)>=0;});}
/* Keyword match: every word typed must appear in the name, department, designation or email. */
function tKeys(x,q){var w=(q||'').toLowerCase().split(/\s+/).filter(Boolean),s=[x.name,x.department,x.designation,x.email].join(' ').toLowerCase();return w.every(function(k){return s.indexOf(k)>=0;});}
/* Emails of teachers who teach at least one active register today. */
function busyEmails(){var t=todayISO(),b={};activeClasses().forEach(function(c){(c.assign||[]).forEach(function(a){if(a.from<=t&&(!a.to||t<=a.to))b[a.email]=1;});});return b;}
function tFree(x,busy){return !x.email||!busy[x.email];}
function tPicks(q,byEmail){var busy=ui.tfree?busyEmails():null;return (ui.tp.list||[]).filter(function(x){return (!byEmail||x.email)&&tKeys(x,q)&&(!busy||tFree(x,busy));});}
/* "Only teachers not assigned" checkbox shown with a teacher dropdown. */
function teacherFreeBox(id,byEmail){
  ui.tfree=false;return ''; /* checkbox removed: every teacher is listed */
  var n=ui.tfree?tPicks('',byEmail).length:0;
  return '<label class="chk"><input type="checkbox" id="'+id+'Free"'+(ui.tfree?' checked':'')+'><span>Only teachers not assigned to any register</span></label>'+
    (ui.tfree?'<p class="hint'+(n?'':' warn')+'">'+(n?n+' teacher'+(n===1?'':'s')+' not assigned'+(n===1?' (selected)':'')+'.':'Every teacher is assigned to a register.')+'</p>':'');
}
/* Teacher dropdowns, grouped by department. byEmail: value is the email and only teachers with a login are listed.
   With "only not assigned" ticked, busy teachers are left out; the selected teacher always stays listed. */
function teacherOptions(sel,byEmail){
  var g={},busy=busyEmails();(ui.tp.list||[]).forEach(function(x){if(byEmail&&!x.email)return;if((byEmail?x.email:x.id)!==sel&&ui.tfree&&!tFree(x,busy))return;(g[x.department||'Other']||(g[x.department||'Other']=[])).push(x);});
  return Object.keys(g).sort().map(function(d){
    return '<optgroup label="'+esc(d)+'">'+g[d].map(function(x){var v=byEmail?x.email:x.id;
      return '<option value="'+esc(v)+'"'+(sel===v?' selected':'')+'>'+esc(x.name||x.email)+(x.designation?' — '+esc(x.designation):'')+(!byEmail&&!x.email?' (no login yet)':tFree(x,busy)?' (not assigned)':'')+'</option>';}).join('')+'</optgroup>';
  }).join('');
}
/* Designations are a fixed list. Old free-text values (Asstt.Prof, Asso. Prof./HOD …) map to the nearest one. */
var DESIGNATIONS=['Professor','Associate Professor','Assistant Professor','Lecturer','CTI'];
function normDes(v){
  var x=String(v||'').toLowerCase().replace(/[^a-z]/g,'');
  if(!x)return '';
  if(DESIGNATIONS.some(function(d){return d.toLowerCase().replace(/[^a-z]/g,'')===x;}))return DESIGNATIONS.filter(function(d){return d.toLowerCase().replace(/[^a-z]/g,'')===x;})[0];
  if(/^cti/.test(x))return 'CTI';
  if(/^lect/.test(x))return 'Lecturer';
  if(/^ass(t|istant)/.test(x))return 'Assistant Professor';
  if(/^asso/.test(x))return 'Associate Professor';
  if(/^prof/.test(x))return 'Professor';
  return '';
}
function desSelect(id,cur){
  var v=normDes(cur);
  return '<select class="field" id="'+id+'"><option value="">Choose…</option>'+DESIGNATIONS.map(function(d){return '<option'+(d===v?' selected':'')+'>'+esc(d)+'</option>';}).join('')+'</select>';
}
function teacherDatalists(){
  var des={},qual={};(ui.tp.list||[]).forEach(function(x){if(x.designation)des[x.designation]=1;if(x.qualification)qual[x.qualification]=1;});
  var o=function(m){return Object.keys(m).sort().map(function(v){return '<option value="'+esc(v)+'">';}).join('');};
  return '<datalist id="deptList">'+depts().map(function(d){return '<option value="'+esc(d)+'">';}).join('')+'</datalist><datalist id="desList">'+o(des)+'</datalist><datalist id="qualList">'+o(qual)+'</datalist>';
}
function loginFields(prefix,email,pass){
  return '<div class="row"><label class="lbl" style="flex:2;min-width:200px">College email<input class="field" id="'+prefix+'Email" type="email" inputmode="email" autocapitalize="off" value="'+esc(email||'')+'" placeholder="name@'+esc(DOMAIN)+'"></label>'+
    '<label class="lbl" style="flex:1;min-width:120px">Password<input class="field mono" id="'+prefix+'Pass" value="'+esc(pass==null?START_PW:pass)+'" autocomplete="off"></label></div>';
}
/* Registrar / super admin change a teacher's username (email) and/or password. A new email also moves their registers. */
async function changeTeacherLogin(id){
  var CL=ui.tp.cl;if(!CL||CL.id!==id||CL.busy)return;
  var x=tById(id),em=String(CL.email||'').trim().toLowerCase(),pw=String(CL.pass||''),sfx='@'+DOMAIN;
  CL.msg='';
  if(!collegeEmail(em)){CL.msg='Enter a full @'+DOMAIN+' email address.';return render();}
  if(pw&&pw.length<6){CL.msg='The password must be at least 6 characters.';return render();}
  var same=x&&String(x.email||'').toLowerCase()===em;
  if(same&&!pw){CL.msg='Change the username or enter a new password.';return render();}
  CL.busy=true;render();
  var r=await sb.rpc('change_teacher_login',{p_id:id,p_email:em,p_password:pw});
  CL.busy=false;
  if(r.error){CL.msg=r.error.message||'Could not change the login.';return render();}
  ui.tp.cl=null;
  toast((same?'Password changed':'Username changed to '+em+(pw?' and password changed':''))+' for '+(x?tName({name:x.name,email:em}):'the teacher')+'.');
  if(!same){if(x)x.email=em;try{await refreshAssignments();}catch(e){}lastLoad=0;}
  render();
}
/* Give a listed teacher an email; the database also creates their login (or links an existing one). */
async function setTeacherLogin(id,email,pass){
  var em=String(email||'').trim().toLowerCase(),sfx='@'+DOMAIN;
  if(!collegeEmail(em))throw new Error('Enter a full @'+DOMAIN+' email address.');
  if(String(pass||'').length<6)throw new Error('The password must be at least 6 characters.');
  var r=await sb.rpc('set_teacher_login',{p_id:id,p_email:em,p_password:pass});
  if(r.error)throw new Error(r.error.message||'Could not create the login.');
  var x=tById(id);if(x)x.email=em;
  return r.data;
}
function viewTeacherPage(){
  var P=ui.tp,h=topbar('Teachers','Staff list and who teaches which register',false),edit=isMgr();
  if(P.list===null)return h+'<p class="muted">Loading…</p>';
  if(P.err==='setup')return h+'<section class="empty"><h2>Teacher list not available yet</h2><p class="muted">The teacher list is being switched on for the college. Please check again shortly.</p><div class="row"><button class="btn" data-act="nav" data-v="teachers">Reload</button></div></section>';
  if(P.err)return h+'<section class="empty"><p class="warn">Could not load teachers.</p><div class="row"><button class="btn primary" data-act="nav" data-v="teachers">Try again</button></div></section>';
  var all=teacherRows(),regs=activeClasses().sort(function(a,b){return (a.name+a.subject).localeCompare(b.name+b.subject);});
  h+='<div class="stack">';
  /* Search first and large, so finding a teacher is the obvious thing to do on this page. */
  var q0=(P.q||'').trim(),nHit=q0?all.filter(function(r){return tMatch(r,q0);}).length:0;
  h+='<div class="bigsearch" role="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'+
    '<input id="tpQ" type="search" value="'+esc(P.q||'')+'" placeholder="Search teachers by name, department, email or phone" aria-label="Search teachers" autocomplete="off" enterkeyhint="search">'+
    (q0?'<button class="bsclear" data-act="tpqclear" aria-label="Clear search">✕</button>':'')+'</div>'+
    (q0?'<p class="hint" style="margin:-4px 0 0" role="status">'+(nHit?'<b>'+nHit+'</b> of '+all.length+' teacher'+(all.length===1?'':'s')+' match “'+esc(q0)+'”.':'<span class="warn">No teacher matches “'+esc(q0)+'”.</span>')+'</p>':'');
  /* How many teachers can sign in (a login = an email saved for the teacher). */
  var withLogin=all.filter(function(r){return r.email;}).length;
  h+='<div class="tally tiles"><div><b>'+all.length+'</b><small>Teachers</small></div><div><b class="done">'+withLogin+'</b><small>Have a login</small></div><div><b'+(all.length-withLogin?' class="short"':'')+'>'+(all.length-withLogin)+'</b><small>No login yet</small></div><div><b>'+(all.length?Math.round(withLogin/all.length*100):0)+'%</b><small>Can sign in</small></div></div>';
  if(edit&&!P.addOpen)h+='<div class="row"><button class="btn primary" data-act="tpaddopen">+ Add teacher</button></div>';
  if(edit&&P.addOpen)h+='<section class="card"><div class="row" style="justify-content:space-between"><h3>Add a teacher</h3><button class="btn small" data-act="tpaddclose">Close</button></div><div class="row"><label class="lbl" style="flex:1;min-width:180px">Name<input class="field" id="tpName" value="'+esc(P.name)+'" placeholder="Dr. Ahmad Ali" autocomplete="off"></label>'+
    '<label class="lbl" style="flex:1;min-width:160px">Department<input class="field" id="tpDept" value="'+esc(P.dept)+'" placeholder="Choose or type" list="deptList" autocomplete="off"></label></div>'+
    '<div class="row"><label class="lbl" style="flex:1;min-width:160px">Designation'+desSelect('tpDes',P.des||'')+'</label>'+
    '<label class="lbl" style="flex:1;min-width:120px">Qualification<input class="field" id="tpQual" value="'+esc(P.qual||'')+'" placeholder="M.Phil" list="qualList" autocomplete="off"></label></div>'+teacherDatalists()+
    '<div class="row"><label class="lbl" style="flex:1;min-width:180px">Phone <span class="hint" style="font-weight:400">(optional)</span><input class="field mono" id="tpPhone" type="tel" inputmode="tel" value="'+esc(P.phone||'')+'" placeholder="03001234567" autocomplete="off"></label></div>'+
    '<h3 style="margin-top:4px">Login <span class="hint" style="font-weight:400">(optional)</span></h3>'+
    '<div class="row"><label class="lbl" style="flex:2;min-width:200px">College email<input class="field" id="tpEmail" type="email" inputmode="email" autocapitalize="off" value="'+esc(P.email)+'" placeholder="Leave empty to add without a login"></label>'+
    '<label class="lbl" style="flex:1;min-width:120px">Password<input class="field mono" id="tpPass" value="'+esc(P.pass)+'" autocomplete="off"></label></div>'+
    '<p class="hint">Without an email the teacher is only added to the list. You can give them a login later, or when you assign them a register.</p>'+
    (P.msg?'<p class="hint warn" role="alert">'+esc(P.msg)+'</p>':'')+
    '<div class="row"><button class="btn primary" data-act="tpadd"'+(P.busy?' disabled':'')+'>'+(P.busy?'Adding…':'Add teacher')+'</button></div></section>';
  /* Intermediate / BS filter: only teachers with registers at that level, and only those registers. */
  var tlv=P.lv==='inter'||P.lv==='bs'?P.lv:'all',lvOf=function(x){return yearLevel(yearOf(splitName(x.c.name).head));},lvCnt={inter:0,bs:0};
  all.forEach(function(r){var k={};r.regs.forEach(function(x){k[lvOf(x)]=1;});if(k.inter)lvCnt.inter++;if(k.bs)lvCnt.bs++;});
  if(tlv!=='all')all=all.map(function(r){return Object.assign({},r,{regs:r.regs.filter(function(x){return lvOf(x)===tlv;})});}).filter(function(r){return r.regs.length;});
  var nOn=all.filter(function(r){return r.regs.length;}).length,nNo=all.filter(function(r){return !r.email;}).length,q=(P.q||'').trim();
  h+='<div class="seg" role="group" aria-label="Show teachers of">'+[['all','All'],['inter','Intermediate'],['bs','BS']].map(function(o){return '<button type="button" data-act="tplevel" data-v="'+o[0]+'" aria-pressed="'+(tlv===o[0])+'">'+o[1]+(o[0]==='all'?'':' ('+lvCnt[o[0]]+')')+'</button>';}).join('')+'</div>';
  var tAnim=ui.paneAnim==='teachers';if(tAnim)ui.paneAnim='';
  h+='<section'+(tAnim?' class="pane-in"':'')+'><h2 style="margin-bottom:6px">'+(tlv==='all'?'All teachers':LEVEL_LABEL[tlv]+' teachers')+' <span class="muted mono" style="font-weight:400;font-size:15px">'+all.length+'</span></h2>'+
    '<p class="legend"><span class="chip P">'+nOn+' assigned</span> '+(tlv==='all'?'<span class="chip L">'+(all.length-nOn)+' not assigned</span> ':'')+'<span class="chip">'+nNo+' without login</span></p>';
  var rows=all.filter(function(r){return tMatch(r,q);}); /* always every teacher; the search box narrows it */
  if(!rows.length){h+='<p class="muted">'+(all.length?'No teachers match.':'No teachers yet.')+'</p>';return h+'</section></div>';}
  var groups={};rows.forEach(function(r){(groups[r.dept||'Other']||(groups[r.dept||'Other']=[])).push(r);});
  var dOpen=P.dopen||{},forceAll=!!q;
  h+=Object.keys(groups).sort().map(function(d){
    var rs=groups[d],on=rs.filter(function(r){return r.regs.length;}).length,open=forceAll||dOpen[d]||rs.some(function(r){return r.key===P.open;});
    var s='<div class="card dgroup'+(open?'':' closed')+'"><button class="tog" data-act="tpdept" data-d="'+esc(d)+'" aria-expanded="'+open+'"><span class="chev" aria-hidden="true"></span><span><h3>'+esc(d)+'</h3><span class="hint">'+rs.length+' teacher'+(rs.length===1?'':'s')+' · '+teachChip(on,rs.length).replace('with a teacher','assigned')+'</span></span></button>';
    if(!open)return s+'</div>';
    return s+(rs.length?'<ul class="list tlist">'+rs.map(function(r){return teacherRow(r,edit,regs);}).join('')+'</ul>':'')+'</div>';
  }).join('');
  return h+'</section></div>';
}
/* A register's name on a teacher's card; BS ones say their shift, e.g. 1st Semester · AD Computer Science · Morning shift. */
function tRegLabel(n){return yearLevel(yearOf(n))==='bs'?yearOf(n)+' · '+shiftSecLabel(n):n;}
function teacherRow(r,edit,regs){
  var P=ui.tp,open=P.open===r.key,on=r.regs.length>0;
  var s='<li class="'+(on?'t-on':'t-off')+'"><div class="trow"><span class="avatar" aria-hidden="true">'+esc(initialOf(tName(r)))+'</span><button type="button" class="trow-main" data-act="tpclick" data-k="'+esc(r.key)+'"'+''+'><b>'+esc(tName(r))+'</b>'+(r.qual?' <span class="hint">('+esc(r.qual)+')</span>':'')+(r.unlisted?' <span class="chip">Not in list</span>':'')+
    '<br><span class="hint" style="overflow-wrap:anywhere">'+(r.dept?esc(r.dept)+' · ':'')+(r.des?esc(r.des)+' · ':'')+(r.email?esc(r.email):'<span class="nologin">No login yet</span>')+(r.phone?' · <span class="mono">'+esc(r.phone)+'</span>':'')+'</span></button>'+
    (on?'<span class="chip P">Assigned · '+r.regs.length+' register'+(r.regs.length===1?'':'s')+'</span>':'<span class="chip L">Not assigned</span>')+
    '<button class="btn small" data-act="tpopen" data-k="'+esc(r.key)+'" aria-expanded="'+open+'">'+(open?'Close':edit?'Manage':'View')+'</button></div>';
  if(!open)return s+'</li>';
  s+='<div class="tdetail">'+(r.regs.length?'<ul class="subrows">'+r.regs.map(function(x){return '<li><button data-act="open" data-cid="'+esc(x.c.id)+'"><span><b>'+esc(x.c.subject||'Register')+'</b><br><span class="hint">'+esc(tRegLabel(x.c.name))+' · since '+esc(fmtShortY(x.a.from))+'</span></span>'+(yearLevel(yearOf(x.c.name))==='bs'?shiftTag(regsShift([x.c]))+' ':'')+'<span class="chip P">Current</span></button></li>';}).join('')+'</ul>':'<p class="muted">Not teaching any register right now.</p>');
  if(edit&&r.id){
    var E=P.edit&&P.edit.id===r.id?P.edit:null;
    if(E)s+='<div class="assignbox"><h3>Edit details</h3>'+
      (r.email?'<div class="row"><label class="lbl" style="flex:1;min-width:200px">Username<input class="field mono" id="teUser" value="'+esc(r.email)+'" readonly aria-readonly="true" tabindex="-1" style="background:var(--surface2);color:var(--muted);cursor:default"></label></div>':'')+
      '<div class="row"><label class="lbl" style="flex:2;min-width:180px">Name<input class="field" id="teName" value="'+esc(E.name)+'"></label><label class="lbl" style="flex:1;min-width:160px">Department<input class="field" id="teDept" value="'+esc(E.dept)+'" list="deptList"></label></div>'+
      '<div class="row"><label class="lbl" style="flex:1;min-width:160px">Designation'+desSelect('teDes',E.des)+'</label><label class="lbl" style="flex:1;min-width:120px">Qualification<input class="field" id="teQual" value="'+esc(E.qual)+'" list="qualList"></label></div>'+teacherDatalists()+
      '<div class="row"><label class="lbl" style="flex:1;min-width:180px">Phone<input class="field mono" id="tePhone" type="tel" inputmode="tel" value="'+esc(E.phone||'')+'" placeholder="03001234567" autocomplete="off"></label></div>'+
      (P.emsg?'<p class="hint warn" role="alert">'+esc(P.emsg)+'</p>':'')+
      '<div class="row"><button class="btn primary small" data-act="tesave" data-id="'+esc(r.id)+'"'+(P.busy?' disabled':'')+'>Save</button><button class="btn small" data-act="tecancel">Cancel</button></div></div>';
  }
  if(edit&&!r.email&&r.id){
    s+='<div class="assignbox"><h3>Create a login</h3><p class="hint">'+esc(tName(r))+' needs a college email to sign in and to be assigned registers.</p>'+loginFields('tl',P.lEmail,P.lPass)+
      (P.lmsg?'<p class="hint warn" role="alert">'+esc(P.lmsg)+'</p>':'')+
      '<div class="row"><button class="btn primary small" data-act="tplogin" data-id="'+esc(r.id)+'"'+(P.busy?' disabled':'')+'>'+(P.busy?'Creating…':'Create login')+'</button></div></div>';
  }
  if(edit&&r.email&&r.id){
    var CL=P.cl&&P.cl.id===r.id?P.cl:null;
    if(CL)s+='<div class="assignbox"><h3>Change username or password</h3><p class="hint">'+esc(tName(r))+' signs in as <b>'+esc(r.email)+'</b>. Change either one, or both.</p>'+
      '<div class="row"><label class="lbl" style="flex:2;min-width:200px">Username (college email)<input class="field" id="clEmail" type="email" inputmode="email" autocapitalize="off" value="'+esc(CL.email)+'" placeholder="name@'+esc(DOMAIN)+'"></label>'+
      '<label class="lbl" style="flex:1;min-width:120px">New password<input class="field mono" id="clPass" value="'+esc(CL.pass)+'" autocomplete="off" placeholder="Leave empty to keep"></label></div>'+
      (CL.msg?'<p class="hint warn" role="alert">'+esc(CL.msg)+'</p>':'')+
      '<div class="row"><button class="btn primary small" data-act="clsave" data-id="'+esc(r.id)+'"'+(CL.busy?' disabled':'')+'>'+(CL.busy?'Saving…':'Save login')+'</button><button class="btn small" data-act="clcancel">Cancel</button></div></div>';
  }
  if(edit&&r.email)s+='<p class="hint">To give '+esc(tName(r))+' a subject, open <button type="button" class="linkbtn" data-act="nav" data-v="sections">Sections</button> and click the subject on the section card.</p>';
  /* Editing and removing are tucked away in a closed menu. Removing is blocked while the teacher has registers, and needs their name typed. */
  if(edit&&r.id)s+='<details class="dangerzone"><summary>More options</summary>'+
    '<div class="row">'+(P.edit&&P.edit.id===r.id?'':'<button class="btn small" data-act="teedit" data-id="'+esc(r.id)+'">Edit details</button>')+
      (r.email&&!(P.cl&&P.cl.id===r.id)?'<button class="btn small" data-act="clopen" data-id="'+esc(r.id)+'">Change username or password</button>':'')+'</div>'+
    '<h4 style="margin:12px 0 4px">Remove teacher</h4>'+(r.regs.length
      ?'<p class="hint">'+esc(tName(r))+' still teaches '+r.regs.length+' register'+(r.regs.length===1?'':'s')+'. Give '+(r.regs.length===1?'it':'them')+' to another teacher in <button type="button" class="linkbtn" data-act="nav" data-v="sections">Sections</button> before removing '+esc(tName(r))+' from the list.</p>'
      :'<p class="hint">Removing hides <b>'+esc(tName(r))+'</b> from the teacher list. To confirm, type their name exactly as shown.</p>'+
       '<div class="row"><input class="field" id="tpRmName" autocomplete="off" placeholder="'+esc(tName(r))+'" aria-label="Type the teacher name to confirm" style="flex:1;min-width:180px">'+
       '<button class="btn small danger" data-act="tpremove" data-k="'+esc(r.key)+'">Remove from list</button></div>')+'</details>';
  return s+'</div></li>';
}
/* ---------- class names (programmes) ---------- */
function progUses(name){var n=0,seen={};activeClasses().forEach(function(c){var h=splitName(c.name).head,p=h.split(' · ').slice(1).join(' · ');if(p===name&&!seen[h]){seen[h]=1;n++;}});return n;}
/* Older rows had "core" (English, Urdu, Islamiat added automatically); they are shown as ordinary subjects
   and saved that way the next time the class name is edited. */
function progSubs(p){var seen={},list=(p.core?['English','Urdu','Islamiat']:[]).concat(p.subjects||[]);return list.filter(function(x){var k=x.toLowerCase();if(seen[k])return false;seen[k]=1;return true;});}
function pgBlank(lv){return {mode:'add',id:'',name:'',subs:[],subIn:'',armed:'',level:lv==='bs'?'bs':'inter'};}
function viewPrograms(){
  var P=ui.pg||(ui.pg=pgBlank()),h=topbar('Class names','Choose from these when adding a class','progback');
  if(!isMgr())return h+'<p class="muted">Only managers can change class names.</p>';
  if(ui.noPrograms)return h+'<section class="empty"><h2>Class names</h2><p class="muted">Editing class names is not available yet. Add class uses the standard list for now.</p></section>';
  var edit=P.mode==='edit';
  h+='<div class="stack"><section class="card" id="pgForm"><h3>'+(edit?'Edit '+esc(P.orig||P.name):'Add a class name')+'</h3>'+
    (ui.progLevel?'<div class="lbl">For<div class="seg" role="group" aria-label="Class name is for">'+[['inter','Intermediate'],['bs','BS']].map(function(o){return '<button type="button" data-act="pglevel" data-v="'+o[0]+'" aria-pressed="'+(P.level===o[0])+'">'+o[1]+'</button>';}).join('')+'</div></div>':'')+
    '<label class="lbl">Name<input class="field" id="pgName" value="'+esc(P.name)+'" placeholder="e.g. '+(P.level==='bs'?'BS Sociology':'FSc Pre-Engineering')+'" autocomplete="off"></label>'+
    '<div class="lbl">Subjects'+
      (P.subs.length?'<ul class="picks">'+P.subs.map(function(x,i){return '<li><span>'+esc(x)+'</span><button type="button" data-act="pgsubdel" data-i="'+i+'" aria-label="Remove '+esc(x)+'">×</button></li>';}).join('')+'</ul>':'<p class="hint">No subjects yet.</p>')+
      '<div class="row"><input class="field" id="pgSubIn" style="flex:1;min-width:180px" value="'+esc(P.subIn)+'" placeholder="Type subjects, comma separated: English, Urdu, Physics" autocomplete="off"><button type="button" class="btn" data-act="pgsubadd">Add</button></div></div>'+
    '<div class="row"><button class="btn primary" data-act="pgsave">'+(edit?'Save changes':'Add class name')+'</button>'+(edit||P.name||P.subs.length?'<button class="btn" data-act="pgcancel">Cancel</button>':'')+'</div></section>';
  var list=progList();
  h+='<section><h3 style="margin-bottom:8px">'+list.length+' class name'+(list.length===1?'':'s')+'</h3><ul class="classes">'+list.map(function(p){
    var u=progUses(p.name),armed=P.armed===p.id,cur=edit&&P.id===p.id,subs=progSubs(p);
    return '<li class="card"'+(cur?' style="outline:2px solid var(--accent, #2443B5)"':'')+'><div class="row" style="justify-content:space-between;align-items:flex-start;gap:10px"><div style="flex:1;min-width:0"><h3 style="margin:0">'+esc(p.name)+(ui.progLevel?' <span class="chip lvchip'+(p.level==='bs'?' bs':'')+'">'+LEVEL_LABEL[p.level==='bs'?'bs':'inter']+'</span>':'')+'</h3>'+
      '<ul class="picks" style="margin:8px 0 4px">'+(subs.length?subs.map(function(x){return '<li style="padding:4px 12px">'+esc(x)+'</li>';}).join(''):'<li style="padding:4px 12px" class="muted">No subjects</li>')+'</ul>'+
      '<span class="hint">'+(u?'Used by '+u+' class'+(u===1?'':'es'):'Not used yet')+'</span></div>'+
      '<div class="row" style="gap:6px"><button class="btn small" data-act="pgedit" data-pid="'+esc(p.id)+'">Edit</button><button class="btn small danger'+(armed?' armed':'')+'" data-act="pgdel" data-pid="'+esc(p.id)+'">'+(armed?'Tap again':'Delete')+'</button></div></div></li>';
  }).join('')+'</ul></section></div>';
  return h;
}
function pgSubjects(v){var seen={};return String(v||'').split(',').map(function(x){return x.trim().slice(0,200);}).filter(function(x){var k=x.toLowerCase();if(!x||seen[k])return false;seen[k]=1;return true;});}
function pgNameTaken(n,exceptId){return progList().some(function(p){return p.id!==exceptId&&p.name.toLowerCase()===n.toLowerCase();});}
function pgAddSubs(){
  var P=ui.pg,have={};P.subs.forEach(function(x){have[x.toLowerCase()]=1;});
  var added=0;pgSubjects(P.subIn).forEach(function(x){if(!have[x.toLowerCase()]){have[x.toLowerCase()]=1;P.subs.push(x);added++;}});
  P.subIn='';render();var el=document.getElementById('pgSubIn');if(el)el.focus();
}
function pgEdit(id){
  var p=progList().filter(function(x){return x.id===id;})[0];if(!p)return;
  ui.pg={mode:'edit',id:p.id,orig:p.name,name:p.name,subs:progSubs(p),subIn:'',armed:'',level:p.level==='bs'?'bs':'inter'};render();
  var f=document.getElementById('pgForm');if(f)f.scrollIntoView({block:'start'});
}
function pgSave(){
  var P=ui.pg;if(P.subIn.trim())pgSubjects(P.subIn).forEach(function(x){if(!P.subs.some(function(y){return y.toLowerCase()===x.toLowerCase();}))P.subs.push(x);});P.subIn='';
  var n=P.name.trim().replace(/\s+/g,' ').slice(0,200);
  if(!n){toast('Enter the class name.');return;}
  if(n.indexOf(' · ')>=0){toast('A class name cannot contain " · ".');return;}
  if(pgNameTaken(n,P.mode==='edit'?P.id:null)){toast(n+' is already in the list.');return;}
  if(!P.subs.length){toast('Add at least one subject.');return;}
  var subs=P.subs.slice();
  if(P.mode==='edit'){
    var p=(S.programs||[]).filter(function(x){return x.id===P.id;})[0];if(!p)return;
    var up={name:n,subjects:subs,core:false};if(ui.progLevel){up.level=P.level;p.level=P.level;}
    p.name=n;p.subjects=subs;p.core=false;
    run(async function(){chk(await sb.from('programs').update(up).eq('id',p.id));});
    toast(n+' saved.');
  }else{
    var np={id:newId(),name:n,subjects:subs,core:false,sort_no:progList().reduce(function(m,x){return Math.max(m,x.sort_no||0);},0)+1,level:P.level==='bs'?'bs':'inter'};
    S.programs=(S.programs||[]).concat([np]);
    var ins={id:np.id,name:np.name,subjects:np.subjects,core:false,sort_no:np.sort_no};if(ui.progLevel)ins.level=np.level;
    run(async function(){chk(await sb.from('programs').insert(ins));});
    toast(n+' added.');
  }
  ui.pg=pgBlank(P.level);render();
}
function deleteProgram(id){
  var p=(S.programs||[]).filter(function(x){return x.id===id;})[0];if(!p)return;
  S.programs=S.programs.filter(function(x){return x.id!==id;});
  if(ui.pg.mode==='edit'&&ui.pg.id===id)ui.pg=pgBlank();else ui.pg.armed='';
  run(async function(){chk(await sb.from('programs').delete().eq('id',id));});
  render();toast(p.name+' deleted. Classes already created are not changed.');
}
function draftProgName(){return String(ui.draft.name||'').trim().replace(/s+/g,' ');}
function viewNew(){
  var d=ui.draft,ed=d.mode==='edit',busy=d.busy;
  /* What saving will change, so removing a subject is never a surprise. */
  var gone=ed?d.orig.subjects.filter(function(x){return !d.subjects.some(function(y){return y.toLowerCase()===x.toLowerCase();});}):[];
  var nSec=ed?nextSectionCount(d.head):0;
  return topbar(ed?'Edit class':'New class',ed?d.head:'Class name and subjects',true,true)+
  '<div class="card">'+
  '<div class="lbl">Year'+yearPills(d.year,'draftyear',busy)+'</div>'+
  '<label class="lbl">Class name<input class="field" id="draftName" list="draftNames" value="'+esc(d.name)+'" placeholder="Type or pick, e.g. '+(yearLevel(d.year)==='bs'?'BS Sociology':'FSc Pre-Engineering')+'" autocomplete="off"'+(busy?' disabled':'')+'></label>'+
  '<datalist id="draftNames">'+progNames(d.year).map(function(p){return '<option value="'+esc(p)+'">';}).join('')+'</datalist>'+
  (ed?'<p class="hint" style="margin-top:-4px">Type a new name to rename this class.</p>':'')+
  '<div class="lbl">Subjects'+
    (d.subjects.length?'<ul class="picks">'+d.subjects.map(function(x,i){return '<li><span>'+esc(x)+'</span>'+(busy?'':'<button type="button" data-act="subdel" data-i="'+i+'" aria-label="Remove '+esc(x)+'">×</button>')+'</li>';}).join('')+'</ul>':'<p class="hint">'+(d.name?'No subjects yet. Add one below.':'Pick a class name to fill in its usual subjects, or add them below.')+'</p>')+
    (busy?'':'<div class="row"><input class="field" id="subIn" style="flex:1;min-width:160px" value="'+esc(d.subIn)+'" placeholder="Add a subject, e.g. Computer Science" autocomplete="off"><button type="button" class="btn" data-act="subadd">Add</button></div>')+'</div>'+
  (ed&&nSec?'<p class="hint">This class has '+nSec+' section'+(nSec===1?'':'s')+'. A subject you add gets a register in each section, with the section&#39;s students in it.'+
    (gone.length?' <span class="warn">Removing '+esc(gone.join(', '))+' hides '+(gone.length===1?'its registers':'their registers')+' in every section. Attendance and marks are kept.</span>':'')+'</p>'
   :(ed?'':'<p class="hint">Add its sections afterwards on the <b>Sections</b> page.</p>'))+
  (busy?secCreateProgHtml(busy)+'<div class="row"><button class="btn primary busy" disabled><span class="spin" aria-hidden="true"></span>Saving…</button></div>':
  '<div class="row"><button class="btn primary" data-act="createclass">'+(ed?'Save changes':'Create class')+'</button><button class="btn" data-act="nav" data-v="classes">Cancel</button></div>')+'</div>';
}
function nextSectionCount(head){var seen={};regsOf(head).forEach(function(c){var x=splitName(c.name).sec;if(x)seen[x]=1;});return Object.keys(seen).length;}
/* Open the class page to edit a class: its year, name and subjects. */
function startEditClass(hd){
  var p=hd.split(' · '),yr=YEARS.indexOf(p[0])>=0?p[0]:'',rest=yr?p.slice(1).join(' · '):hd;
  var subs=classSubjects(hd).filter(Boolean);if(!subs.length&&classDef(hd))subs=(classDef(hd).subjects||[]).slice();
  var known=progNames().indexOf(rest)>=0;
  ui.draft={mode:'edit',head:hd,orig:{subjects:subs.slice()},year:yr,prog:'Other',name:rest,subjects:subs.slice(),subIn:'',sections:[]};
  ui.cdel='';ui.view='new';window.scrollTo(0,0);render();
}
/* Save the class page. New: saves the class (no sections yet). Edit: renames, adds and removes subjects. */
async function saveClassPage(d,nh){
  var ed=d.mode==='edit',oh=ed?d.head:nh,low=function(a){return a.map(function(x){return x.toLowerCase();});};
  var add=ed?d.subjects.filter(function(x){return low(d.orig.subjects).indexOf(x.toLowerCase())<0;}):[];
  var gone=ed?d.orig.subjects.filter(function(x){return low(d.subjects).indexOf(x.toLowerCase())<0;}):[];
  var hasSecs=ed&&regsOf(oh).length>0,tot=1+(hasSecs?add.length+(gone.length?1:0):0)+(ed&&nh!==oh?1:0),n=0,errs=[];
  function step(t){d.busy={n:n++,total:tot+1,text:t};render();}
  try{
    if(ed&&nh!==oh){
      step('Renaming to '+nh+'…');
      var rr=regsOf(oh);
      for(var i=0;i<rr.length;i++){var sp=splitName(rr[i].name);rr[i].name=(nh+(sp.sec?' · '+sp.sec:'')).slice(0,200);dbUpdateClass(rr[i]);}
      await chain;
    }
    if(hasSecs){
      for(var j=0;j<add.length;j++){
        step('Adding '+add[j]+' to every section ('+(j+1)+' of '+add.length+')…');
        var ra=await sb.rpc('add_subject_to_class',{p_head:nh,p_subject:add[j]});
        if(ra.error)errs.push(add[j]+': '+(ra.error.message||'failed'));
      }
      if(gone.length){
        step('Removing '+gone.join(', ')+'…');
        var rg=regsOf(nh).filter(function(c){return low(gone).indexOf(String(c.subject||'').toLowerCase())>=0;});
        if(rg.length&&!removeRegs(rg))errs.push('Could not remove '+gone.join(', ')+'.');
        await chain;
      }
    }
    step('Saving the class…');
    var defs=classDefs().filter(function(x){return x.head!==oh&&x.head!==nh;}).concat([{head:nh,subjects:d.subjects.slice()}]);
    await saveClassDefs(defs);
    /* A new name typed under Other joins the list of class names, so it can be picked next time. */
    if(d.prog==='Other'&&!ui.noPrograms&&!pgNameTaken(draftProgName(),null)){
      var nso=progList().reduce(function(m,x){return Math.max(m,x.sort_no||0);},0)+1;
      var prow={id:newId(),name:draftProgName(),subjects:d.subjects.slice(),core:false,sort_no:nso};if(ui.progLevel)prow.level=yearLevel(d.year);
      try{await sb.from('programs').insert(prow);}catch(eP){console.error(eP);}
    }
    step('Loading…');
    await loadAll();
  }catch(e){console.error(e);errs.push(e.message||'Could not save.');}
  d.busy=null;
  if(errs.length&&!ed){toast(errs.join(' '));return render();}
  ui.draft=null;ui.view='classes';ui.lastTop='classes';ui.cid=null;ui.cFilter=d.year;window.scrollTo(0,0);render();
  toast(errs.length?'Saved, but: '+errs.join(' '):(ed?nh+' saved.':nh+' created. Add its sections on the Sections page.'));
}
function nextSection(){var used={};ui.draft.sections.forEach(function(s){used[s.name.trim().toUpperCase()]=1;});for(var i=0;i<26;i++){var l=String.fromCharCode(65+i);if(!used[l])return l;}return '';}
function defaultSubjects(prog,year){
  var p=progByName(prog),core=yearLevel(year)==='bs'?[]:['English','Urdu',year==='Second Year'?'Pakistan Studies':'Islamiat'];
  var out=p&&!p.core?p.subjects.slice():(core).concat(p?p.subjects:[]),seen={};
  return out.filter(function(x){var k=x.toLowerCase();if(seen[k])return false;seen[k]=1;return true;});
}
function viewClass(){
  var c=cls();if(!c){ui.view='home';return viewHome();}
  var h=topbar(c.name,c.subject||(c.students.length+' students'),true);
  /* Attendance is entered as monthly totals: the old Daily tab (viewMark) is no longer offered.
     Monthly is shown only while attendance is on (and, for teachers, not hidden from them). */
  var att=!attHidden(),tabs=isMgr()?(att?['report','students','teachers']:['students','teachers']):(att?['report']:[]);
  if(tabs.indexOf(ui.tab)<0)ui.tab=tabs[0]||'';
  if(!tabs.length)return h+classRoster(c);
  if(tabs.length>1)h+='<nav class="seg" aria-label="Class sections" style="margin-bottom:16px">'+tabs.map(function(t){return '<button data-act="tab" data-tab="'+t+'" aria-pressed="'+(ui.tab===t)+'">'+{report:'Monthly',students:'Students',teachers:'Teachers'}[t]+'</button>';}).join('')+'</nav>';
  if(ui.tab==='report')return h+regMonthsView(c);
  if(ui.tab==='teachers')return h+viewTeachers(c);
  return h+viewStudents(c);
}
/* ---------- Teacher adds students by roll number only (and, on the marks page, their marks).
   Each roll is saved at once into every register of the section, and the table refreshes.
   Marks go into the marks table, to be submitted as usual. ---------- */
function dupFixHint(){return isMgr()?'Fix this under Sections → Students in more than one section.':'A student should be in one section only: ask the registrar to remove them from the wrong one.';}
function canAddSt(c){return !!c&&!c.archived&&(isMgr()||isMine(c));}
function taState(c){var T=ui.tadd;if(!T||T.cid!==c.id)T=ui.tadd={cid:c.id,roll:'',mark:'',open:false,busy:false,msg:'',bad:false};return T;}
function taFocus(id){setTimeout(function(){var el=document.getElementById(id);if(el)el.focus();},0);}
/* Marks mode: on the marks page of an exam this teacher can still enter. */
function taMarksMode(c){var E=ui.ee;return !!(ui.view==='examentry'&&E&&E.cid===c.id&&examById(E.eid)&&canEditExam(c,examById(E.eid)));}
function taTotal(){var E=ui.ee;return E&&eeTotalOk(E)?parseInt(E.total,10):0;}
/* Why this roll cannot be added, or '' if it can. */
function taClash(c,roll){
  var k=String(roll).trim().toLowerCase(),sp=splitName(c.name),hit=null;
  regsOf(sp.head,sp.sec).forEach(function(r){allOf(r).forEach(function(s){if(!hit&&String(s.roll).trim().toLowerCase()===k)hit=s;});});
  return hit?'Roll '+roll+' is already in this section'+(hit.name?' ('+hit.name+')':'')+'.':'';
}
/* Check one marks entry; returns {v} or {err}. */
function taMarkCheck(raw){
  var s=String(raw==null?'':raw).trim();if(!s)return {err:'Type the marks, or A for absent.'};
  var tot=taTotal(),p=parseMark(s,tot);
  if(p.err)return {err:p.err.indexOf('More')===0?'More than the total of '+tot+'.':p.err};
  return {v:p.v==='A'?'A':s};
}
function teacherAddBox(c,empty){
  /* Exam marks: teachers cannot add students there (the registrar still can). */
  if(ui.view==='examentry'&&!isMgr())return empty?'<section class="empty"><h2>No students yet</h2><p class="muted">Students are added by the registrar from Sections.</p></section>':'';
  if(!canAddSt(c))return empty?'<section class="empty"><h2>No students yet</h2><p class="muted">Students are added by the registrar from Sections.</p></section>':'';
  var T=taState(c),mk=taMarksMode(c),secName=splitName(c.name).sec||'this section',dis=T.busy?' disabled':'';
  if(!empty&&!T.open)return '<div class="row noprint"><button class="btn small" data-act="taopen">+ Add a student</button><span class="hint">Roll number missing from '+esc(secName)+'? Add it'+(mk?' with the marks':'')+'.</span></div>';
  var h='<section class="card noprint" id="taCard">'+
    '<div class="row" style="justify-content:space-between;align-items:center;margin:0 0 4px"><h3 style="margin:0">'+(empty?'No students yet. Add them here':'Add students')+'</h3>'+(empty?'':'<button class="btn small" data-act="taclose"'+dis+'>Close</button>')+'</div>'+
    '<p class="hint" style="margin:0 0 10px">'+(mk?'Type the roll number, press Enter, type the marks, press Enter.':'Type a roll number and press Enter.')+' It is added to every subject of '+esc(secName)+' and shows in the table straight away.</p>';
  if(mk&&empty)h+='<div class="row"><label class="lbl" style="width:220px">Total marks for '+esc(c.subject||'this subject')+'<input class="field mono" id="taTotal" type="number" inputmode="numeric" min="1" max="1000" value="'+esc(ui.ee.total==null?'':ui.ee.total)+'"'+dis+'></label></div>';
  h+='<div class="row" style="align-items:flex-end"><label class="lbl" style="width:140px">Roll no<input class="field mono" id="taRoll" autocomplete="off" value="'+esc(T.roll)+'"'+dis+'></label>'+
    (mk?'<label class="lbl" style="width:120px">Marks<input class="field mono" id="taMark" type="text" inputmode="decimal" autocomplete="off" value="'+esc(T.mark)+'"'+dis+'></label>':'')+
    '<button class="btn primary" data-act="taadd"'+dis+'>'+(T.busy?'Adding…':'Add')+'</button></div>'+
    (T.msg?'<p class="hint'+(T.bad?' warn':'')+'" role="status">'+esc(T.msg)+'</p>':'');
  if(mk&&T.rep&&!T.busy)h+='<div class="row" style="margin-top:6px"><button class="btn small" data-act="tarep">Report roll '+esc(T.rep.roll)+' to the registrar</button><span class="hint">Only if that section\'s teacher has marked them absent or not entered marks.</span></div>';
  if(mk)h+='<p class="hint">Marks you add here are not submitted yet. Check the table, then press Submit marks as usual.</p>';
  return h+'</section>';
}
/* The roll is in another section of the same year: tell that section's teacher of this subject, and say whom to contact. */
async function taClashMsg(c,roll,mk,fallback){
  var ex=mk&&ui.ee?examById(ui.ee.eid):null,d=null;
  try{var q=await sb.rpc('report_roll_clash',{p_class:c.id,p_roll:roll,p_exam:ex?ex.name:null});if(!q.error)d=q.data;else console.error(q.error);}catch(e){console.error(e);}
  if(!d||!d.section)return fallback;
  var where=String(d.section).slice(String(d.year||'').length+3)||d.section,ts=d.teachers||[];
  var msg='Roll '+roll+(d.student?' ('+d.student+')':'')+' is already in '+where+'. A student can be in one section only, so it was not added. ';
  if(ts.length){
    msg+='Their '+(d.subject||'subject')+' teacher there is '+ts.map(function(t){return (t.name||t.email)+(t.phone?' ('+t.phone+')':'');}).join(' and ')+
      '. We have let '+(ts.length===1?'them':'them all')+' know, so you can check the roll number together. If the student belongs here, ask the registrar to move them.';
  }else msg+='No '+(d.subject||'')+' teacher is assigned there, so check the roll number, or ask the registrar to move the student.';
  return msg;
}
/* Reload just this section's students (the ones this user can see), without a full reload. */
async function taReloadSection(c){
  var sp=splitName(c.name),regs=regsOf(sp.head,sp.sec),ids=regs.map(function(r){return r.id;});
  var r=await sb.from('students').select('*').in('class_id',ids).order('idx');if(r.error)throw r.error;
  var by={};ids.forEach(function(id){by[id]=[];});
  (r.data||[]).forEach(function(s){if(by[s.class_id])by[s.class_id].push({id:s.id,idx:s.idx,roll:s.roll,name:s.name||'',father:s.father_name||'',phone:s.father_phone||'',board:s.board_roll||'',shift:s.shift==='Evening'?'Evening':'Morning',pp:s.prior_present||0,ph:s.prior_held||0});});
  regs.forEach(function(k){setAll(k,by[k.id]);});
}
/* The roll is in another section: report this answer sheet (roll + marks) to the registrar. */
async function taReport(){
  var T=ui.tadd,c=T&&S.classes[T.cid],E=ui.ee,R=T&&T.rep;if(!c||!R||T.busy||!E)return;
  var tot=taTotal();if(!tot){T.msg='Enter the total marks first.';T.bad=true;return render();}
  T.busy=true;render();
  var r;try{r=await sb.rpc('report_paper',{p_class:c.id,p_exam:E.eid,p_roll:R.roll,p_name:null,p_marks:null,p_total:null,p_note:'Marks on the answer sheet: '+R.mark+' / '+tot});}catch(e){r={error:e};}
  T.busy=false;
  if(r.error){T.msg=r.error.message||'Could not send the report.';T.bad=true;T.rep=null;render();return taFocus('taRoll');}
  S.pr=[{id:r.data,class_id:c.id,exam_id:E.eid,roll:R.roll,name:null,marks:null,total:null,note:'Marks on the answer sheet: '+R.mark+' / '+tot,reported_by:ui.email,status:'pending',created_at:new Date().toISOString()}].concat(S.pr||[]);
  T.msg='Reported roll '+R.roll+' to the registrar (marks on the sheet: '+R.mark+' / '+tot+'). You will be told when it is dealt with.';T.bad=false;T.rep=null;T.roll='';T.mark='';
  render();taFocus('taRoll');
}
async function taAdd(){
  var T=ui.tadd,c=T&&S.classes[T.cid];if(!c||T.busy)return;
  var r=String(T.roll||'').trim(),mk=taMarksMode(c),m={};
  if(!r){T.msg='Type a roll number first.';T.bad=true;render();taFocus('taRoll');return;}
  var why=taClash(c,r);if(why){T.msg=why;T.bad=true;render();taFocus('taRoll');return;}
  if(mk){
    if(!taTotal()){T.msg='Enter the total marks first.';T.bad=true;render();taFocus(document.getElementById('taTotal')?'taTotal':'eeTotal');return;}
    m=taMarkCheck(T.mark);if(m.err){T.msg='Roll '+r+': '+m.err;T.bad=true;render();taFocus('taMark');return;}
  }
  T.busy=true;T.msg='';T.bad=false;T.open=true;T.rep=null;render();
  var res;
  try{res=await sb.rpc('teacher_add_students',{p_class:c.id,p_rows:[{roll:r,name:''}],p_shift:(SHIFT==='Morning'||SHIFT==='Evening')?SHIFT:null});}catch(e){res={error:e};}
  if(res.error){
    var em=String(res.error.message||'');
    if(/ is already in /.test(em)){T.msg=await taClashMsg(c,r,mk,em);if(mk&&m.v!=='A'&&!ui.noPr)T.rep={roll:r,mark:m.v};}
    else T.msg='Not added: '+(em||'check your connection and try again.');
    T.busy=false;T.bad=true;render();taFocus('taRoll');return;}
  try{await taReloadSection(c);}catch(e){console.error(e);try{await loadAll(true);}catch(e2){console.error(e2);}}
  var c2=S.classes[c.id],st=c2&&allOf(c2).filter(function(s){return String(s.roll).trim().toLowerCase()===r.toLowerCase();})[0];
  if(mk&&st&&ui.ee&&ui.ee.cid===c.id){ui.ee.marks[st.id]=m.v;ui.ee.dirty=true;ui.ee.warned=false;}
  T=ui.tadd;T.busy=false;T.roll='';T.mark='';T.bad=false;
  T.msg=(+res.data?'Added roll '+r:'Roll '+r+' was already in the section')+(mk?' with '+(m.v==='A'?'Absent':m.v+' marks'):'')+'.';
  render();taFocus('taRoll');
}
/* Teacher's class page when attendance is off: just the students in this subject, read-only. */
function classRoster(c){
  var n=c.students.length;
  if(!n)return teacherAddBox(c,true);
  return '<section class="card"><h3 style="margin:0 0 4px">Students</h3><p class="hint" style="margin:0 0 10px">'+n+' student'+(n===1?'':'s')+' in '+esc(c.subject||'this subject')+'.</p>'+
    '<div class="tbl-wrap"><table class="marks"><thead><tr><th>Roll</th><th>Student</th><th>Father name</th></tr></thead><tbody>'+c.students.map(function(s){
      return '<tr><td class="mono">'+esc(s.roll)+'</td><td class="nm" dir="auto">'+esc(s.name||'–')+'</td><td dir="auto">'+esc(s.father||'–')+'</td></tr>';
    }).join('')+'</tbody></table></div></section>'+teacherAddBox(c,false);
}
function viewMark(c){
  var m=dayOf(c.id,ui.date),k=dayCounts(c,ui.date),isToday=ui.date===todayISO(),ro=!canEdit(c,ui.date),mode=ro?'view':ui.mode;
  var h='<div class="stack">';
  h+='<div class="datebar"><button class="icon-btn" data-act="prevday" aria-label="Previous day">‹</button><input type="date" id="dateIn" value="'+esc(ui.date)+'" max="'+todayISO()+'"'+(!isMgr()&&teacherMinDate()?' min="'+teacherMinDate()+'"':'')+' aria-label="Date"><button class="icon-btn" data-act="nextday" aria-label="Next day"'+(isToday?' disabled':'')+'>›</button>'+(isToday?'':'<button class="btn small" data-act="today">Today</button>')+'</div>';
  h+='<p class="sub" style="margin-top:-8px">'+esc(fmtLong(ui.date))+'</p>';
  var by=dayBy(c.id,ui.date);if(by)h+='<p class="hint" style="margin-top:-4px">Last updated by '+esc(teacherLabel(by))+'</p>';
  if(!c.students.length){return h+'<section class="empty"><h2>No students yet</h2><p class="muted">Students for this section are added by the registrar from Sections. Once they are added, they appear here for marking.</p></section></div>';}
  h+='<div class="tally" style="grid-template-columns:repeat(3,1fr)"><div class="P"><b>'+k.P+'</b><small>Present</small></div><div class="A"><b>'+k.A+'</b><small>Absent</small></div><div><b>'+k.U+'</b><small>Unmarked</small></div></div>';
  if(ro)h+='<p class="hint warn" role="status">'+esc(isFuture(ui.date)?'Future dates cannot be marked.':lockReason(c,ui.date))+'</p>';
  if(!ro)h+='<div class="seg" role="group" aria-label="Marking method"><button data-act="mode" data-mode="tap" aria-pressed="'+(ui.mode==='tap')+'">Tap to mark</button><button data-act="mode" data-mode="paste" aria-pressed="'+(ui.mode==='paste')+'">Paste or speak</button></div>';
  if(mode==='paste'){
    var oppo=ui.qWho==='present'?'Absent':'Present';
    h+='<section class="card"><div><h3>Who is in your list?</h3><p class="hint">Give roll numbers only. Everyone else is updated for you.</p></div>'+
    '<div class="seg" role="group" aria-label="List contains"><button data-act="qwho" data-v="present" aria-pressed="'+(ui.qWho==='present')+'">Students present</button><button data-act="qwho" data-v="absent" aria-pressed="'+(ui.qWho==='absent')+'">Students absent</button></div>'+
    '<div class="row"><button class="btn small" data-act="dictate">Speak roll numbers</button><span class="hint" style="flex:1;min-width:200px">Opens your keyboard. Tap the microphone key on it and say the numbers, for example “one, four, seven to twelve”.</span></div>'+
    '<label class="lbl"><span class="sr">List</span><textarea id="quickIn" placeholder="1, 2, 4-9, 12&#10;15 16 21">'+esc(ui.quick)+'</textarea></label>'+
    '<label class="chk" for="qOthers" style="display:flex"><input type="checkbox" id="qOthers"'+(ui.qOthers?' checked':'')+'><span>Mark everyone not listed as <b>'+oppo+'</b>.</span></label>'+
    '<div class="preview" id="quickPreview"></div>'+
    '<div class="row"><button class="btn primary" id="applyQ" data-act="applyq" disabled>Apply to '+esc(fmtShort(ui.date))+'</button><button class="btn" data-act="clearquick">Clear list</button></div></section>';
  }else if(mode==='tap'){
    h+='<div class="row"><button class="btn small" data-act="allp">Mark all present</button><button class="btn small" data-act="clearday">Clear this day</button></div>';
  }
  h+='<ul class="list">'+c.students.map(function(s){
    var v=m[s.id];
    return '<li class="srow">'+rollBtn(c.id,s.roll)+'<span class="sname" dir="auto">'+esc(s.name)+'</span>'+
    (mode==='tap'?'<span class="stbtns" role="group" aria-label="Status for '+esc(s.name||s.roll)+'">'+['P','A'].map(function(x){return '<button class="st '+x+(v===x?' on':'')+'" data-act="mark" data-sid="'+esc(s.id)+'" data-v="'+x+'" aria-pressed="'+(v===x)+'" aria-label="'+NAMES[x]+'">'+x+'</button>';}).join('')+'</span>'
      :'<span class="chip '+(v||'')+'">'+(v?NAMES[v]:'—')+'</span>')+'</li>';
  }).join('')+'</ul></div>';
  return h;
}
function viewReport(c){
  var months=monthsOf(c);if(ui.period!=='all'&&months.indexOf(ui.period)===-1)ui.period='all';
  var dates=sessionDates(c,ui.period);ALLTIME=ui.period==='all';
  var h='<div class="stack">';
  h+='<div class="row"><label class="lbl" style="flex:1;min-width:160px"><span class="sr">Period</span><select class="field" id="periodSel"><option value="all"'+(ui.period==='all'?' selected':'')+'>All sessions</option>'+months.map(function(m){return '<option value="'+m+'"'+(ui.period===m?' selected':'')+'>'+esc(fmtMonth(m))+'</option>';}).join('')+'</select></label><button class="btn" data-act="exportcsv"'+(dates.length||(ALLTIME&&hasPrior(c))?'':' disabled')+'>Export CSV</button></div>';
  if((!dates.length&&!(ALLTIME&&hasPrior(c)))||!c.students.length){return h+'<section class="empty"><h2>Nothing to report yet</h2><p class="muted">Mark attendance for at least one day and the percentages appear here.</p></section></div>';}
  var rows=c.students.map(function(s){return {s:s,t:stats(c,dates,s.id)};});
  var withPct=rows.filter(function(r){return r.t.pct!=null;});
  var avg=withPct.length?withPct.reduce(function(a,r){return a+r.t.pct;},0)/withPct.length:null;
  var shortN=withPct.filter(function(r){return r.t.pct<c.threshold;}).length;
  h+='<div class="tally" style="grid-template-columns:repeat(3,1fr)"><div><b>'+(dates.length+(ALLTIME&&hasPrior(c)?'+':''))+'</b><small>Sessions'+(ALLTIME&&hasPrior(c)?' (+ imported)':'')+'</small></div><div><b>'+(avg==null?'–':Math.round(avg)+'%')+'</b><small>Class average</small></div><div class="A"><b>'+shortN+'</b><small>Below '+c.threshold+'%</small></div></div>';
  h+='<label class="chk"><input type="checkbox" id="shortOnly"'+(ui.shortOnly?' checked':'')+'><span>Show only students below '+c.threshold+'% (short attendance)</span></label>';
  var shown=rows.filter(function(r){return !ui.shortOnly||(r.t.pct!=null&&r.t.pct<c.threshold);});
  h+='<div class="tbl-wrap"><table><thead><tr><th>Student</th><th>P</th><th>A</th><th>Attendance</th></tr></thead><tbody>'+
  (shown.length?shown.map(function(r){
    var low=r.t.pct!=null&&r.t.pct<c.threshold;
    return '<tr><td class="nm" dir="auto">'+rollBtn(c.id,r.s.roll)+' '+esc(r.s.name)+'</td><td class="mono">'+r.t.P+'</td><td class="mono">'+r.t.A+'</td><td><span class="pct"><b class="'+(low?'short':'')+'">'+(r.t.pct==null?'–':Math.round(r.t.pct)+'%')+'</b><span class="bar"><i style="flex:'+(r.t.pct||0)+';background:'+(low?'var(--af)':'var(--pf)')+'"></i><i style="flex:'+(100-(r.t.pct||0))+'"></i></span></span></td></tr>';
  }).join(''):'<tr><td colspan="5" class="muted">Nobody is below the limit.</td></tr>')+'</tbody></table></div>';
  var last=dates.slice(-20),a=S.att[c.id]||{};
  h+='<div><h3 style="margin-bottom:8px">Register</h3><div class="tbl-wrap"><table><thead><tr><th>Student</th>'+last.map(function(d){var dt=parseISO(d);return '<th title="'+esc(fmtShort(d))+'">'+dt.getDate()+'<br>'+dt.toLocaleDateString('en-GB',{weekday:'short'}).slice(0,2)+'</th>';}).join('')+'</tr></thead><tbody>'+
  c.students.map(function(s){return '<tr><td class="nm" dir="auto">'+esc(s.name||s.roll)+'</td>'+last.map(function(d){var v=a[d]&&a[d][s.id];return '<td>'+(v?'<span class="cell '+v+'">'+v+'</span>':'<span class="muted">·</span>')+'</td>';}).join('')+'</tr>';}).join('')+
  '</tbody></table></div><p class="hint" style="margin-top:6px">Last '+last.length+' session'+(last.length===1?'':'s')+'. Export the CSV for every date.</p></div></div>';
  return h;
}
/* ---------- import attendance totals from Excel / CSV ---------- */
function colIndex(head,words){
  for(var i=0;i<head.length;i++){var h=String(head[i]==null?'':head[i]).toLowerCase();for(var k=0;k<words.length;k++)if(h.indexOf(words[k])>-1)return i;}
  return -1;
}
function parseTotals(c,rows){
  if(!rows.length)return {error:'The file is empty.'};
  var head=rows[0],start=1;
  var ri=colIndex(head,['roll','reg','id']),pi=colIndex(head,['attend','present']),hi=colIndex(head,['held','total','out of','classes','lectures','sessions']);
  if(pi===hi)hi=-1;
  if(ri<0||pi<0||hi<0){ri=0;pi=1;hi=2;start=/^\s*\d/.test(String(head[0]==null?'':head[0]))?0:1;}
  var byRoll={};c.students.forEach(function(x){byRoll[String(x.roll).trim().toLowerCase()]=x;});
  var ok=[],unmatched=[],bad=[];
  for(var r=start;r<rows.length;r++){
    var row=rows[r];if(!row||row[ri]==null||String(row[ri]).trim()==='')continue;
    var roll=String(row[ri]).trim(),pn=Number(row[pi]),hn=Number(row[hi]);
    if(!isFinite(pn)||!isFinite(hn)||pn<0||hn<0||pn>hn||Math.round(pn)!==pn||Math.round(hn)!==hn||hn>5000){bad.push(roll);continue;}
    var st=byRoll[roll.toLowerCase()];
    if(!st){unmatched.push(roll);continue;}
    ok.push({id:st.id,roll:st.roll,pp:pn,ph:hn});
  }
  return {ok:ok,unmatched:unmatched,bad:bad};
}
function readTotalsFile(file){
  var c=cls();if(!c||!file)return;
  if(!window.XLSX){ui.imp={error:'The Excel reader did not load. Reload the page.'};render();return;}
  var fr=new FileReader();
  fr.onload=function(){
    try{
      var wb=XLSX.read(new Uint8Array(fr.result),{type:'array'});
      var rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''});
      var res=parseTotals(c,rows);res.file=file.name;ui.imp=res;
    }catch(e){console.error(e);ui.imp={error:'Could not read that file. Use an .xlsx, .xls or .csv file.'};}
    render();
  };
  fr.onerror=function(){ui.imp={error:'Could not read that file.'};render();};
  fr.readAsArrayBuffer(file);
}
async function applyTotals(c){
  var I=ui.imp;if(!I||!I.ok||!I.ok.length)return;
  var by={};c.students.forEach(function(x){by[x.id]=x;});
  var payload=I.ok.map(function(o){var x=by[o.id];return {id:x.id,class_id:c.id,idx:x.idx,roll:x.roll,name:x.name||'',prior_present:o.pp,prior_held:o.ph};});
  run(async function(){
    for(var i=0;i<payload.length;i+=400)chk(await sb.from('students').upsert(payload.slice(i,i+400),{onConflict:'id'}));
  });
  I.ok.forEach(function(o){var x=by[o.id];x.pp=o.pp;x.ph=o.ph;});
  toast('Imported totals for '+I.ok.length+' student'+(I.ok.length===1?'':'s')+'.');
  ui.imp=null;render();
}
function importCard(c){
  var I=ui.imp,h='<section class="card"><h3>Import attendance totals</h3><p class="hint">Upload an Excel or CSV file for '+esc(c.name)+' with three columns: roll number, classes attended, and total classes held. Use this for attendance recorded before this app. The totals are added to the daily marks in reports.</p>'+
  '<label class="lbl"><span class="sr">Excel or CSV file</span><input class="field" id="totalsFile" type="file" accept=".xlsx,.xls,.csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>';
  if(I&&I.error)h+='<p class="hint warn" role="alert">'+esc(I.error)+'</p>';
  if(I&&I.ok){
    h+='<div class="preview"><p><b>'+esc(I.file||'File')+'</b>: '+I.ok.length+' student'+(I.ok.length===1?'':'s')+' matched.</p>'+
    (I.unmatched.length?'<p class="warn">Not in this class ('+I.unmatched.length+'): '+esc(I.unmatched.slice(0,15).join(', '))+(I.unmatched.length>15?'…':'')+'</p>':'')+
    (I.bad.length?'<p class="warn">Skipped, attended is more than held or not a whole number ('+I.bad.length+'): '+esc(I.bad.slice(0,15).join(', '))+(I.bad.length>15?'…':'')+'</p>':'')+'</div>'+
    '<div class="row"><button class="btn primary" data-act="applytotals"'+(I.ok.length?'':' disabled')+'>Apply to '+I.ok.length+' student'+(I.ok.length===1?'':'s')+'</button><button class="btn" data-act="canceltotals">Cancel</button></div>';
  }
  return h+'</section>';
}

function secOnlyNote(){return isMgr()?'<p class="hint" style="margin:0 0 8px">To add, change or remove students, use <button class="linkbtn" data-act="nav" data-v="sections">Sections</button>.</p>':'';}
function viewStudents(c){
  var h='<div class="stack">';
  h+=importCard(c);
  /* Read-only here: students are added, changed and removed only on the Sections page. */
  h+='<section><h3 style="margin-bottom:4px">'+c.students.length+' student'+(c.students.length===1?'':'s')+'</h3>'+secOnlyNote()+(c.students.length?'<ul class="list">'+c.students.map(function(s){
    return '<li><span class="mono" style="min-width:64px;display:inline-block">'+rollBtn(c.id,s.roll,'mono')+'</span> <span dir="auto">'+esc(s.name||'')+'</span>'+(s.shift?' <span class="hint">· '+esc(s.shift)+'</span>':'')+'</li>';
  }).join('')+'</ul>':'<p class="muted">No students yet.</p>')+'</section>';
  h+='<section class="card"><h3>Class settings</h3>'+
  '<label class="lbl">Class name<input class="field" data-field="cname" value="'+esc(c.name)+'"></label>'+
  '<label class="lbl">Subject<input class="field" data-field="csubject" value="'+esc(c.subject||'')+'"></label>'+
  '<label class="lbl">Minimum attendance (%)<input class="field mono" type="number" inputmode="numeric" min="0" max="100" data-field="cthreshold" value="'+esc(c.threshold)+'"></label>'+
  '<div class="row"><button class="btn danger'+(ui.confirm==='class'?' armed':'')+'" data-act="delclass">'+(ui.confirm==='class'?(c.students.length?'Tap again: hide this register, keep students':'Tap again to delete this register'):'Delete class')+'</button></div></section>';
  return h+'</div>';
}

function fmtRange(a){return fmtShortY(a.from)+' → '+(a.to?fmtShortY(a.to):'present');}
function fmtShortY(d){return d<'2001-01-01'?'the start':parseISO(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});}
function viewTeachers(c){
  var A=ui.asg,list=(c.assign||[]).slice().sort(function(a,b){return a.from<b.from?1:-1;}),t=todayISO();
  var h='<div class="stack"><section class="card"><h3>Assign a teacher</h3>'+
  ((ui.tp.list||[]).length?teacherFreeBox('asgQ',true)+'<label class="lbl">Teacher<select class="field" id="asgEmail" data-combo="Type a teacher’s name or department"><option value="">Choose a teacher…</option>'+teacherOptions(A.email,true)+'</select></label><p class="hint">Only teachers with a login are listed. Give a teacher a login from Classes → Assign teacher, or from the Teachers page.</p>':'<label class="lbl">Teacher email<input class="field" id="asgEmail" type="email" inputmode="email" autocapitalize="off" placeholder="name@'+esc(DOMAIN)+'" value="'+esc(A.email)+'"></label>')+
  '<label class="lbl">Teaches from<input class="field mono" id="asgFrom" type="date" value="'+esc(A.from||t)+'"></label>'+
  '<p class="hint">One teacher per register: assigning a new teacher ends the current teacher\'s assignment.</p>'+
  (A.msg?'<p class="hint warn" role="alert">'+esc(A.msg)+'</p>':'')+
  '<div class="row"><button class="btn primary" data-act="asgadd">Assign teacher</button></div></section>'+
  '<section><h3 style="margin-bottom:8px">Teaching history</h3>'+(list.length?'<ul class="list">'+list.map(function(a){
    var cur=a.from<=t&&(!a.to||t<=a.to);
    return '<li class="srow-edit" style="grid-template-columns:minmax(0,1fr) auto"><span style="overflow-wrap:anywhere">'+esc(a.email)+(cur?' <span class="chip P">Current</span>':'')+'<br><span class="hint">'+esc(fmtRange(a))+'</span></span>'+(!a.to?'<button class="btn small" data-act="asgend" data-aid="'+esc(a.id)+'">End today</button>':'')+'</li>';
  }).join('')+'</ul>':'<p class="muted">No teacher assigned yet.</p>')+'</section></div>';
  return h;
}
async function refreshAssign(c){
  var r=await sb.from('class_teachers').select('*').eq('class_id',c.id).order('from_day');
  if(r.error)throw r.error;
  c.assign=(r.data||[]).map(function(a){return {id:a.id,email:a.teacher_email,from:a.from_day,to:a.to_day||null};});
}
async function addAssignment(c){
  var A=ui.asg,em=String(A.email||'').trim().toLowerCase(),from=A.from||todayISO();
  var sfx='@'+DOMAIN;
  if(!collegeEmail(em)){A.msg='Enter a full @'+DOMAIN+' email address.';return render();}
  var subs=c.subject?[c.subject]:null;
  try{
    await endOtherTeachers(c.name,em,subs);
    var r=await sb.rpc('assign_teacher',{p_section:c.name,p_email:em,p_from:from,p_subjects:subs});
    if(r.error){A.msg=r.error.message||'Could not save assignment.';}
    else{A.email='';A.msg='';toast('Assigned '+teacherLabel(em)+' from '+fmtShort(from)+'.');await refreshAssign(c);}
  }catch(e){console.error(e);A.msg=(e&&e.message)||'Could not save assignment.';}
  render();
}
async function endAssignment(c,aid){
  try{
    var a=(c.assign||[]).filter(function(x){return x.id===aid;})[0];
    if(a){
      var subs=c.subject?[c.subject]:null;
      var r=await sb.rpc('unassign_teacher',{p_section:c.name,p_email:a.email,p_subjects:subs});
      if(r.error)throw r.error;
      await refreshAssign(c);toast('Assignment ended today.');
    }
  }catch(e){console.error(e);toast('Could not end the assignment: '+(e.message||''));}
  render();
}

/* ---------- admin (read-only reports across all teachers) ---------- */
async function checkAdmin(){
  try{
    var a=await sb.rpc('is_admin');if(a.error||!a.data){ui.admin=null;render();applyPendingRoute();return;}
    var b=await sb.rpc('is_super');
    var m=await sb.rpc('is_manager');
    var sup=!!(b&&b.data);
    ui.admin={super:sup,manager:sup||!!(m&&!m.error&&m.data)};render();if(ui.tp.list===null)loadTeachers();
    applyPendingRoute();
  }catch(e){ui.admin=null;applyPendingRoute();}
}
function tOf(r){return r.teacher||'Unassigned';}
function admPct(r){var h=r.p+r.a+r.l;return h?(r.p+(r.leave_as_present?r.l:0))/h*100:null;}
function pctText(v){return v==null?'–':Math.round(v)+'%';}
async function loadOverview(){
  ui.adm.loading=true;ui.adm.err='';render();
  try{
    var r=chk(await sb.rpc('admin_overview'));
    var ct={};
    try{var at=chk(await sb.from('class_teachers').select('*').range(0,4999)),td=todayISO();
      (at.data||[]).forEach(function(a){if(a.from_day<=td&&(!a.to_day||td<=a.to_day))ct[a.class_id]=a.teacher_email;});}catch(e){}
    ui.adm.rows=(r.data||[]).map(function(x){x.teacher=ct[x.class_id]||'';return x;});
  }catch(e){console.error(e);ui.adm.err='Could not load the overview. Check your connection and try again.';}
  ui.adm.loading=false;render();
}
async function openAdminClass(cid){
  var row=(ui.adm.rows||[]).filter(function(x){return x.class_id===cid;})[0];if(!row)return;
  ui.adm.loading=true;render();
  try{
    var st=chk(await sb.from('students').select('*').eq('class_id',cid).order('idx').range(0,2999));
    var at=[],from=0;
    for(;;){var q=chk(await sb.from('attendance_days').select('*').eq('class_id',cid).order('day').range(from,from+999));at=at.concat(q.data||[]);if(!q.data||q.data.length<1000)break;from+=1000;}
    var c={id:cid,name:row.class_name,subject:row.subject||'',threshold:row.threshold,leaveAsPresent:!!row.leave_as_present,nextIdx:0,owner:tOf(row),
      students:(st.data||[]).map(function(x){return {id:x.id,idx:x.idx,roll:x.roll,name:x.name||'',pp:x.prior_present||0,ph:x.prior_held||0};})};
    var m={};
    at.forEach(function(d){var o={};c.students.forEach(function(x){var ch=d.marks.charAt(x.idx);if(ch==='P'||ch==='A'||ch==='L')o[x.id]=ch;});if(Object.keys(o).length)m[d.day]=o;});
    S.att[cid]=m;ui.admC=c;ui.view='adminclass';ui.period='all';ui.shortOnly=false;
  }catch(e){console.error(e);ui.adm.err='Could not open that class.';}
  ui.adm.loading=false;render();
}
function viewAdminClass(){
  var c=ui.admC;if(!c){ui.view='admin';return viewAdmin();}
  return topbar(c.name,(c.subject?c.subject+' · ':'')+c.owner,'admin')+viewReport(c);
}
function viewAdmin(){
  var A=ui.adm,h=topbar('Reports','Monthly attendance across every class',false),wait=loadingBody();
  if(wait)return h+wait;
  if(!ui.mx)ui.mx=curMonth();
  var rows=monthRows(ui.mx),teachers=[];
  rows.forEach(function(r){if(teachers.indexOf(tOf(r))<0)teachers.push(tOf(r));});
  teachers.sort();
  var yr=A.year||YEARS[0];
  var shown=rows.filter(function(r){return (!A.teacher||tOf(r)===A.teacher)&&r.class_name.indexOf(yr)===0;});
  var tot={p:0,a:0,l:0};shown.forEach(function(r){var lp=r.leave_as_present?r.l:0;tot.p+=r.p+lp;tot.a+=r.a;tot.l+=r.leave_as_present?0:r.l;});
  var held=tot.p+tot.a+tot.l,overall=held?tot.p/held*100:null;
  h+='<div class="stack">';
  h+=monthExportCard();
  h+=yearTabs(yr,'admyear',function(y){return rows.filter(function(r){return yearOf(r.class_name)===y;}).length+' registers';});
  h+='<div class="tally" style="grid-template-columns:repeat(3,1fr)"><div><b>'+shown.length+'</b><small>Classes</small></div><div><b>'+new Set(shown.map(function(r){return tOf(r);})).size+'</b><small>Teachers</small></div><div><b>'+pctText(overall)+'</b><small>Overall</small></div></div>';
  h+='<div class="row"><div class="seg" role="group" aria-label="Group by" style="flex:1;min-width:200px"><button data-act="admgroup" data-v="section" aria-pressed="'+(A.group==='section')+'">By class</button><button data-act="admgroup" data-v="teacher" aria-pressed="'+(A.group==='teacher')+'">By teacher</button></div>'+
    '<label class="lbl" style="flex:1;min-width:200px"><span class="sr">Teacher</span><select class="field" id="admTeacher"><option value="">All teachers</option>'+teachers.map(function(t){return '<option value="'+esc(t)+'"'+(A.teacher===t?' selected':'')+'>'+esc(t)+'</option>';}).join('')+'</select></label></div>';
  if(shown.length)h+='<div class="card"><h3>'+esc(fmtMonth(ui.mx))+'</h3>'+admProgress(shown)+'</div>';
  if(shown.length)h+='<div class="row" style="justify-content:flex-end;gap:6px;margin-bottom:-6px"><button class="btn small" data-act="togall" data-v="1">Expand all</button><button class="btn small" data-act="togall" data-v="0">Collapse all</button></div>';
  if(!shown.length){h+='<section class="empty"><h2>No '+esc(yr)+' classes</h2><p class="muted">'+(rows.length?'Switch to the other year, or choose All teachers.':'Classes appear here once they are added.')+'</p></section>';}
  else if(A.group==='teacher'){
    var by={};shown.forEach(function(r){(by[tOf(r)]||(by[tOf(r)]=[])).push(r);});
    h+=Object.keys(by).sort().map(function(t){
      var rs=by[t],P=0,Ab=0;rs.forEach(function(r){P+=r.p+(r.leave_as_present?r.l:0);Ab+=r.a+(r.leave_as_present?0:r.l);});
      var pc=(P+Ab)?P/(P+Ab)*100:null;
      return admGroup('rt|'+t,t,rs.length+' register'+(rs.length===1?'':'s')+' · '+pctText(pc),rs.map(function(r){return admCard(r);}).join(''),rs);
    }).join('');
  }else{
    /* class → section → subject registers */
    var byC={},num=function(a,b){return a.localeCompare(b,undefined,{numeric:true});};
    shown.forEach(function(r){var sp=splitName(r.class_name),cg=byC[sp.head]||(byC[sp.head]={});(cg[sp.sec]||(cg[sp.sec]=[])).push(r);});
    h+=sortHeads(Object.keys(byC)).map(function(hd){
      var cg=byC[hd],secs=Object.keys(cg).sort(num),all=[].concat.apply([],secs.map(function(k){return cg[k];}));
      var inner=secs.map(function(sn){
        var rs=cg[sn].sort(function(a,b){return (a.subject||'').localeCompare(b.subject||'');});
        var cards=rs.map(function(r){return admCard(r,true,true);}).join('');
        if(!sn)return '<ul class="classes">'+cards+'</ul>';
        return admGroup('r|'+hd+'|'+sn,sn,rs.length+' subject'+(rs.length===1?'':'s')+' · '+pctText(admAvg(rs)),'<ul class="classes" style="margin-top:8px">'+cards+'</ul>',rs,true);
      }).join('');
      var nSec=secs.filter(Boolean).length;
      return admGroup('rc|'+hd,hd.indexOf(yr+' · ')===0?hd.slice(yr.length+3):hd,(nSec?nSec+' section'+(nSec===1?'':'s')+' · ':'')+all.length+' register'+(all.length===1?'':'s')+' · '+pctText(admAvg(all)),'<div class="stack" style="gap:10px;margin-top:10px">'+inner+'</div>',all);
    }).join('');
  }
  return h+'</div>';
}
/* Reports: a collapsible group (section or teacher), closed by default. */
function monthRows(m){
  var td=todayISO();
  return classList().map(function(c){
    var st=mtStatus(c,m);
    return {class_id:c.id,class_name:c.name,subject:c.subject||'',students:c.students.length,threshold:c.threshold==null?75:c.threshold,leave_as_present:false,
      p:st.P,a:st.H-st.P,l:0,done:st.state==='done',state:st.state,filled:st.filled,delivered:st.delivered||0,teacher:currentTeacher(c,td)};
  });
}
function admProgress(rs){
  var done=rs.filter(function(r){return r.done;}).length,all=rs.length;
  return '<span class="prog"><span class="'+(done===all?'t-yes':'t-no')+'">'+done+'/'+all+' entered</span><span class="bar"><i class="P" style="flex:'+done+'"></i><i class="U" style="flex:'+(all-done)+'"></i></span></span>';
}
function admAvg(rs){var P=0,H=0;rs.forEach(function(r){P+=r.p+(r.leave_as_present?r.l:0);H+=r.p+r.a+r.l;});return H?P/H*100:null;}
/* body is ready HTML when raw; otherwise a list of cards wrapped here. Nested (section) groups sit in a card. */
function admGroup(key,title,meta,body,rs,nested){
  var open=isOpen(key,false);meta+=admProgress(rs);
  var raw=body.indexOf('<ul')===0||body.indexOf('<div')===0;
  return '<section class="'+(nested?'card secbox':'cgroup')+'"><div class="headrow"'+(nested?' style="margin-bottom:0"':'')+'><button class="tog" data-act="tog" data-k="'+esc(key)+'" aria-expanded="'+open+'"><span class="chev" aria-hidden="true"></span><span>'+(nested?'<h3':'<h2')+' style="overflow-wrap:anywhere;margin:0">'+esc(title)+(nested?'</h3>':'</h2>')+'<span class="hint">'+meta+'</span></span></button></div>'+
    (open?(raw?body:'<ul class="classes" style="margin-top:8px">'+body+'</ul>'):'')+'</section>';
}
function admCard(r,showTeacher,subjectOnly){
  var pc=admPct(r),low=pc!=null&&pc<r.threshold;
  return '<li><button class="class-card" data-act="attopen" data-cid="'+esc(r.class_id)+'" data-m="'+esc(ui.mx)+'"><span class="cc-top"><span><span class="cc-name" dir="auto">'+esc(subjectOnly?(r.subject||'Register'):r.class_name+(r.subject?' · '+r.subject:''))+'</span><br><span class="cc-sub">'+(r.done?'<b class="done">✓ Entered</b> · '+r.delivered+' lectures · ':r.state==='part'?'Partly entered ('+r.filled+'/'+r.students+') · ':'Not entered · ')+(showTeacher?esc(tOf(r))+' · ':'')+r.students+' students'+'</span></span><span class="cc-status'+(low?' A':'')+'"><b class="'+(low?'short':'')+'">'+pctText(pc)+'</b></span></span><span class="bar"><i style="flex:'+(pc||0)+';background:'+(low?'var(--af)':'var(--pf)')+'"></i><i style="flex:'+(100-(pc||0))+'"></i></span></button></li>';
}
async function addTeacher(){
  var P=ui.tp,em=String(P.email||'').trim().toLowerCase(),sfx='@'+DOMAIN,nm=P.name.trim(),dept=P.dept.trim();
  if(!nm){P.msg='Enter the teacher’s name.';return render();}
  if(!dept){P.msg='Choose or type the department.';return render();}
  if(em&&!collegeEmail(em)){P.msg='Enter a full @'+DOMAIN+' email address, or leave it empty.';return render();}
  if(em&&String(P.pass||'').length<6){P.msg='The password must be at least 6 characters.';return render();}
  var ph=String(P.phone||'').trim();
  if(ph&&!phoneOk(ph)){P.msg='Enter a valid phone number, like 03001234567, or leave it empty.';return render();}
  var was=(ui.tp.gone||[]).filter(function(x){return em?x.email===em:(x.name||'').toLowerCase()===nm.toLowerCase()&&x.department===dept;})[0];
  if(was){P.name='';P.email='';P.des='';P.qual='';P.pass=START_PW;P.dupOk='';P.addOpen=false;P.msg='';return restoreTeacher(was.id);}
  var dup=(ui.tp.list||[]).filter(function(x){return (x.name||'').toLowerCase()===nm.toLowerCase()&&x.department===dept;})[0];
  if(dup&&P.dupOk!==nm){P.dupOk=nm;P.msg=nm+' is already in '+dept+'. Press Add teacher again to add another person with the same name.';return render();}
  P.msg='';P.busy=true;render();
  var extra={designation:(P.des||'').trim(),qualification:(P.qual||'').trim(),phone:ph||null},r,res='';
  if(em){
    r=await sb.rpc('add_teacher',{p_email:em,p_name:nm,p_department:dept,p_password:P.pass});
    if(!r.error){res=r.data;r=await sb.from('teachers').update(extra).eq('email',em);}
  }else{
    r=await sb.from('teachers').insert(Object.assign({name:nm,department:dept,added_by:ui.email},extra));
  }
  P.busy=false;
  if(r.error){console.error(r.error);P.msg=r.error.message||'Could not add the teacher.';return render();}
  toast(!em?'Added '+nm+' to '+dept+'. Give them a login when you assign a register.':res==='created'?'Added '+nm+'. They can sign in with '+em+'.':'Added '+nm+'. They already had a login, so their password was not changed.');
  P.name='';P.email='';P.des='';P.qual='';P.phone='';P.pass=START_PW;P.dupOk='';P.addOpen=false;
  P.dopen=P.dopen||{};P.dopen[dept]=true;
  await loadTeachers();
}
async function saveTeacherEdit(id){
  var P=ui.tp,E=P.edit,nm=(E.name||'').trim(),dept=(E.dept||'').trim();
  if(!nm||!dept){P.emsg='Name and department are required.';return render();}
  var ph=String(E.phone||'').trim();
  if(ph&&!phoneOk(ph)){P.emsg='Enter a valid phone number, like 03001234567, or leave it empty.';return render();}
  P.busy=true;render();
  var r=await sb.from('teachers').update({name:nm,department:dept,designation:(E.des||'').trim(),qualification:(E.qual||'').trim(),phone:ph||null}).eq('id',id);
  P.busy=false;
  if(r.error){P.emsg=r.error.message||'Could not save.';return render();}
  P.edit=null;P.emsg='';P.dopen=P.dopen||{};P.dopen[dept]=true;toast('Saved '+nm+(dept?' ('+dept+')':'')+'.');await loadTeachers();
}
async function loadAdmins(){
  try{var r=chk(await sb.from('admins').select('*').order('created_at'));ui.adm.list=r.data||[];}catch(e){ui.adm.msg='Could not load admins.';}
  render();
}
function viewManage(){
  var A=ui.adm,h=topbar('Admins','Who can manage classes and view reports',false);
  h+='<div class="stack">'+demoCard();
  h+='<section class="card"><h3>Add an admin</h3><label class="lbl">Role<select class="field" id="admRole"><option value="manager"'+(A.newRole!=='admin'?' selected':'')+'>Manager: adds classes, assigns teachers, edits any attendance</option><option value="admin"'+(A.newRole==='admin'?' selected':'')+'>Admin: views all reports only</option></select></label><label class="lbl">College email<input class="field" id="admEmail" type="email" inputmode="email" autocapitalize="off" placeholder="name@'+esc(DOMAIN)+'" value="'+esc(A.newEmail)+'"></label>'+(A.msg?'<p class="hint warn" role="alert">'+esc(A.msg)+'</p>':'')+'<div class="row"><button class="btn primary" data-act="admadd">Add admin</button></div></section>';
  h+='<section><h3 style="margin-bottom:8px">Current admins</h3>'+(A.list?'<ul class="list">'+A.list.map(function(a){
    return '<li class="srow-edit" style="grid-template-columns:minmax(0,1fr) auto"><span style="overflow-wrap:anywhere">'+esc(a.email)+(a.role==='super'?' <span class="chip">Super admin</span>':' <span class="chip">'+(a.role==='manager'?'Manager':'Admin')+'</span>')+'</span>'+(a.role==='super'?'':'<button class="btn small danger" data-act="admremove" data-email="'+esc(a.email)+'">Remove</button>')+'</li>';
  }).join('')+'</ul>':'<p class="muted">Loading…</p>')+'</section></div>';
  return h;
}

/* Demo mode (super admin): shows or stores away the test marks saved as dummy-test. */
/* ---------- Registrar: reset real data (exam marks of one exam or all, and/or monthly attendance).
   The server copies everything to backup tables first; students, classes, teachers and exams stay. ---------- */
function resetState(){return ui.rs||(ui.rs={open:false,exam:'',marks:true,att:false,notif:false,typed:'',busy:false,msg:''});}
function rsCounts(R){
  var sheets=0,marks=0,att=0;
  Object.keys(S.em||{}).forEach(function(cid){var m=S.em[cid];Object.keys(m).forEach(function(eid){if(R.exam!=='all'&&eid!==R.exam)return;var e=m[eid];if(e.by==='dummy-test')return;sheets++;marks+=Object.keys(e.marks||{}).length;});});
  Object.keys(S.mt||{}).forEach(function(cid){Object.keys(S.mt[cid]).forEach(function(mo){if(S.mt[cid][mo].by!=='dummy-test')att++;});});
  return {sheets:sheets,marks:marks,att:att};
}
function resetCard(){
  if(!isMgr())return '';
  var R=resetState(),exs=(S.exams||[]).slice().reverse();
  if(!R.exam||(R.exam!=='all'&&!examById(R.exam)))R.exam=exs[0]?exs[0].id:'all';
  var h='<section class="card"><h3 style="margin:0 0 4px" class="warn">Reset real data</h3><p class="hint" style="margin:0 0 8px">Clears real exam marks, attendance and/or notifications, for example after a trial run. Students, sections, teachers and exams stay. A backup copy is kept on the server.'+(S.demo?' Demo data is on: only real data is reset; demo data is left alone.':'')+'</p>';
  if(!R.open)return h+'<div class="row"><button class="btn small danger" data-act="rsopen">Reset real data…</button></div>'+(R.msg?'<p class="hint" role="status">'+esc(R.msg)+'</p>':'')+'</section>';
  var c=rsCounts(R),exName=R.exam==='all'?'all exams':(examById(R.exam)||{}).name||'';
  var parts=[];if(R.marks)parts.push(c.marks+' marks in '+c.sheets+' register'+(c.sheets===1?'':'s')+' for '+exName+' (open change requests and paper reports are closed)');if(R.att)parts.push('attendance in '+c.att+' register-month'+(c.att===1?'':'s'));if(R.notif)parts.push('every notification of every teacher and the registrar');
  var ready=(R.marks||R.att||R.notif)&&String(R.typed).trim().toUpperCase()==='RESET';
  h+='<div class="row" style="align-items:flex-end;gap:12px">'+
    '<label class="chk" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="rsMarks"'+(R.marks?' checked':'')+(R.busy?' disabled':'')+'><span>Exam marks of</span></label>'+
    '<select class="field" id="rsExam" style="max-width:240px"'+(R.marks&&!R.busy?'':' disabled')+'>'+exs.map(function(x){return '<option value="'+esc(x.id)+'"'+(R.exam===x.id?' selected':'')+'>'+esc(x.name)+'</option>';}).join('')+'<option value="all"'+(R.exam==='all'?' selected':'')+'>All exams</option></select></div>'+
    '<label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="rsAtt"'+(R.att?' checked':'')+(R.busy?' disabled':'')+'><span>Monthly attendance (all months)</span></label>'+
    '<label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="rsNotif"'+(R.notif?' checked':'')+(R.busy?' disabled':'')+'><span>All notifications (everyone&#39;s)</span></label>'+
    (parts.length?'<p class="hint warn" role="status" style="margin:10px 0 6px"><b>This removes</b> '+esc(parts.join(', and '))+(R.marks||R.att?'. Teachers will have to enter them again.':'.')+'</p>':'<p class="hint" style="margin:10px 0 6px">Choose what to reset.</p>')+
    '<label class="lbl" style="max-width:260px"><span>Type <b>RESET</b> to confirm</span><input class="field mono" id="rsTyped" autocomplete="off" value="'+esc(R.typed)+'"'+(R.busy?' disabled':'')+'></label>'+
    (R.msg?'<p class="hint'+(R.busy?'':' warn')+'" id="rsProg" role="status">'+esc(R.msg)+'</p>':'')+
    '<div class="row" style="gap:6px"><button class="btn danger" data-act="rsgo"'+(ready&&!R.busy?'':' disabled')+'>'+(R.busy?'Resetting…':'Reset now')+'</button><button class="btn" data-act="rsx"'+(R.busy?' disabled':'')+'>Cancel</button></div></section>';
  return h;
}
/* Reset in the registrar's own session (the registrar may delete exam marks and attendance):
   1) copy the rows to the backup tables, 2) remove them, 3) close open change requests and paper reports for the exam(s). */
async function rsGo(){
  var R=resetState();if(R.busy||!isMgr())return;
  if(String(R.typed).trim().toUpperCase()!=='RESET'){R.msg='Type RESET to confirm.';return render();}
  R.busy=true;R.msg='';render();
  var me=ui.email,real='updated_by.is.null,updated_by.neq.dummy-test',out={sheets:0,att:0,req:0,rep:0,notif:0},note='Marks for this exam were reset by the registrar.';
  var step=function(t){R.msg=t;var el=document.querySelector('#rsProg');if(el)el.textContent=t;else render();};
  async function moveAll(table,backup,filter,all){
    var q=sb.from(table).select('*');if(!all)q=q.or(real);if(filter)q=filter(q);
    var r=await q;if(r.error)throw r.error;var rows=r.data||[];
    for(var i=0;i<rows.length;i+=200){
      var part=rows.slice(i,i+200).map(function(x){var y=Object.assign({},x);y.reset_by=me;return y;});
      var ins=await sb.from(backup).insert(part);if(ins.error)throw ins.error;
    }
    if(rows.length){var d=sb.from(table).delete();if(!all)d=d.or(real);if(filter)d=filter(d);var dr=await d;if(dr.error)throw dr.error;}
    return rows.length;
  }
  try{
    if(R.marks){
      step('Backing up and removing exam marks…');
      out.sheets=await moveAll('exam_marks','reset_backup_exam_marks',R.exam==='all'?function(q){return q.not('exam_id','is',null);}:function(q){return q.eq('exam_id',R.exam);});
      var inEx=function(x){return R.exam==='all'||x.exam_id===R.exam;};
      var reqs=(S.mcr||[]).filter(function(x){return inEx(x)&&(x.status==='pending'||x.status==='approved');});
      for(var i=0;i<reqs.length;i++){step('Closing change requests… '+(i+1)+' of '+reqs.length);var q1=await sb.rpc('decide_marks_change',{p_id:reqs[i].id,p_approve:false,p_note:note});if(!q1.error)out.req++;}
      var reps=(S.pr||[]).filter(function(x){return inEx(x)&&x.status==='pending';});
      for(var j=0;j<reps.length;j++){step('Closing paper reports… '+(j+1)+' of '+reps.length);var q2=await sb.rpc('dismiss_paper_report',{p_id:reps[j].id,p_note:note});if(!q2.error)out.rep++;}
    }
    if(R.att){step('Backing up and removing attendance…');out.att=await moveAll('monthly_totals','reset_backup_monthly_totals',function(q){return q.not('class_id','is',null);});}
    /* last, so the notices sent while closing requests and reports above go too */
    if(R.notif){step('Backing up and removing notifications…');out.notif=await moveAll('notifications','reset_backup_notifications',function(q){return q.not('id','is',null);},true);S.notifs=[];}
  }catch(e){
    console.error(e);R.busy=false;R.msg='Stopped: '+((e&&e.message)||e)+'. Nothing after this step was changed; what was already removed is in the backup.';
    try{await loadAll(true);}catch(e2){}
    return render();
  }
  try{await loadAll(true);}catch(e){console.error(e);}
  var done=[];if(R.marks)done.push(out.sheets+' mark sheet'+(out.sheets===1?'':'s'));if(R.att)done.push(out.att+' attendance record'+(out.att===1?'':'s'));if(R.notif)done.push(out.notif+' notification'+(out.notif===1?'':'s'));
  ui.rs={open:false,exam:R.exam,marks:true,att:false,notif:false,typed:'',busy:false,
    msg:'Done. Removed '+done.join(', ')+(out.req||out.rep?'; closed '+out.req+' change request'+(out.req===1?'':'s')+' and '+out.rep+' paper report'+(out.rep===1?'':'s'):'')+'. A backup copy is kept on the server.'};
  render();toast('Real data reset.');
}
function demoCard(){
  if(!isMgr())return '';
  var on=!!S.demo,busy=!!ui.demoBusy;
  return '<section class="card demo-card"><div class="row" style="justify-content:space-between;align-items:center;gap:16px">'+
    '<div style="flex:1;min-width:220px"><h3 style="margin:0 0 4px">Demo data</h3><p class="hint" style="margin:0">'+(on?
      '<b>On.</b> Test exam marks and test attendance are shown in marks pages, attendance and reports for everyone, and a DEMO badge appears next to the app name.':
      '<b>Off.</b> Test exam marks and test attendance are stored away. Everyone sees real data only.')+'</p>'+
    (ui.demoMsg?'<p class="hint warn" role="status" style="margin:6px 0 0">'+esc(ui.demoMsg)+'</p>':'')+
    (ui.demoProg?'<div id="demoProg">'+demoProgHtml(ui.demoProg)+'</div>':'')+'</div>'+
    '<button type="button" class="switch" role="switch" aria-checked="'+on+'" aria-label="Demo data" data-act="demotoggle"'+(busy?' disabled':'')+'><span class="switch-knob"></span><span class="switch-txt">'+(busy?'…':on?'On':'Off')+'</span></button>'+
    '</div></section>';
}
/* Progress while switching: step 1 moves the test rows on the server (one call, 0–25%);
   step 2 reloads everything page by page (25–100%), keeping the current page on screen meanwhile. */
function demoProgHtml(p){
  var pct=Math.max(0,Math.min(100,Math.round(p.pct||0)));
  return '<div style="margin-top:10px"><div class="bar" role="progressbar" aria-label="Switching demo data" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><i class="P" style="width:'+pct+'%;transition:width .3s"></i></div>'+
    '<p class="hint" aria-live="polite" style="margin:6px 0 0">'+esc(p.text||'')+' <span class="mono">'+pct+'%</span></p></div>';
}
function demoProgSet(pct,text){
  ui.demoProg={pct:pct,text:text};
  /* Update the bar in place when the card is on screen; a full render otherwise. */
  var el=document.getElementById('demoProg');
  if(el)el.innerHTML=demoProgHtml(ui.demoProg);else render();
}
async function setDemo(on){
  if(ui.demoBusy)return;ui.demoBusy=true;ui.demoMsg='';ui.demoProg={pct:3,text:on?'Restoring test marks and attendance…':'Storing test marks and attendance away…'};render();
  var r;
  try{r=await sb.rpc('set_demo_mode',{p_on:on});}
  catch(e){console.error(e);ui.demoBusy=false;ui.demoProg=null;ui.demoMsg='Could not switch demo mode. Check your connection.';render();return;}
  if(r.error){console.error(r.error);ui.demoBusy=false;ui.demoProg=null;ui.demoMsg=/set_demo_mode|PGRST202/.test((r.error.code||'')+' '+(r.error.message||''))?'Demo mode is not set up yet. Run demo-mode.sql in Supabase first.':(r.error.message||'Could not switch demo mode. Try again.');render();return;}
  var n=r.data&&r.data.rows||0,a=r.data&&r.data.attendance_rows||0;
  var what=n+' test mark sheet'+(n===1?'':'s')+' and '+a+' test attendance register'+(a===1?'':'s');
  /* Expected pages: 11 tables (one page each, students one per 1,000 rows) + 2 small queries. */
  var nStu=0;Object.keys(S.classes||{}).forEach(function(k){nStu+=S.classes[k].students.length;});
  var expect=13+Math.floor(nStu/1000),got=0;
  demoProgSet(25,(on?'Restored ':'Stored away ')+what+'. Reloading data…');
  try{
    await loadAll(false,function(){got++;demoProgSet(25+75*Math.min(1,got/expect),'Reloading data… '+Math.min(got,expect)+' of '+expect+' parts');});
    demoProgSet(100,'Done.');
    toast(on?'Demo data is on. '+what+' restored.':'Demo data is off. '+what+' stored away.');
  }catch(e){
    console.error(e);ui.demoMsg='Demo data was switched, but reloading failed. Refresh the page.';
  }
  ui.demoBusy=false;ui.demoProg=null;render();
}
function body(){
  if(ui.auth==='loading')return '<main class="signin"><p class="muted">Opening…</p></main>';
  if(ui.auth==='out')return viewSignIn();
  if(ui.mustPw)return '<main class="main">'+viewPassword()+'</main>';
  return viewNav()+'<main class="main">'+(S.demo?'<div class="demo-banner" role="note"><span class="demo-word">DEMO</span> Demo mode is on: test marks and attendance are shown, not real data.</div>':'')+viewMain()+'</main>';
}
function viewMain(){
  if(attHidden()&&(ui.view==='att'||ui.view==='attmonth'||ui.view==='attentry'||ui.view==='attreport'||(attOff()&&(ui.view==='admin'||ui.view==='adminclass')))){ui.view='home';ui.ae=null;}
  if(ui.view==='exams')return viewExams();
  if(ui.view==='exam')return viewExam();
  if(ui.view==='examentry')return viewExamEntry();
  if(ui.view==='exreport')return viewExamReport();
  if(ui.view==='results')return viewResults();
  if(ui.view==='attreport')return viewAttReport();
  if(ui.view==='notifs')return viewNotifs();
  if(ui.view==='att')return viewAtt();
  if(ui.view==='attmonth')return viewAttMonth();
  if(ui.view==='attentry')return viewAttEntry();
  if(ui.view==='programs')return viewPrograms();
  if(ui.view==='admin')return viewAdmin();
  if(ui.view==='adminclass')return viewAdminClass();
  if(ui.view==='manage')return viewManage();
  if(ui.view==='settings')return viewSettings();
  if(ui.view==='new')return viewNew();
  if(ui.view==='class')return viewClass();
  if(ui.view==='classes')return viewClasses();
  if(ui.view==='sections')return viewSections();
  if(ui.view==='sectiondetail')return viewSectionDetail();
  if(ui.view==='teachers')return viewTeacherPage();
  if(ui.view==='assign')return viewQuickAssign();
  if(ui.view==='password')return viewPassword();
  return viewHome();
}
/* Every user changes their own password; the current one is checked by the database. */
function viewPassword(){
  var P=ui.pw||(ui.pw={cur:'',n1:'',n2:'',msg:'',busy:false}),must=!!ui.mustPw;
  return (must?'<header class="top"><div class="ttl"><h1>Choose your own password</h1><p class="sub">Signed in as '+esc(ui.email)+'</p></div></header>'+
      '<p class="hint warn" style="max-width:420px">You are still using the starting password, which every teacher knows. Choose a new password to continue.</p>'
      :topbar('Change password','Signed in as '+ui.email,'home'))+
    '<form class="card" id="pwForm" autocomplete="on" style="max-width:420px">'+
    '<input type="email" autocomplete="username" value="'+esc(ui.email)+'" hidden readonly>'+
    (must?'':'<label class="lbl">Current password<input class="field" id="pwCur" type="password" autocomplete="current-password" value="'+esc(P.cur)+'" required></label>')+
    '<label class="lbl">New password<input class="field" id="pwNew1" type="password" autocomplete="new-password" minlength="8" value="'+esc(P.n1)+'" required></label>'+
    '<label class="lbl">Type the new password again<input class="field" id="pwNew2" type="password" autocomplete="new-password" minlength="8" value="'+esc(P.n2)+'" required></label>'+
    '<p class="hint">At least 8 characters. Not Pakistan@1947, 12345678 or your name.</p>'+
    (P.msg?'<p class="hint warn" role="alert">'+esc(P.msg)+'</p>':'')+
    '<div class="row"><button class="btn primary" type="submit"'+(P.busy?' disabled':'')+'>'+(P.busy?'Saving…':must?'Save new password':'Change password')+'</button>'+
    (must?'<button class="btn" type="button" data-act="signout">Sign out</button>':'<button class="btn" type="button" data-act="home">Cancel</button>')+'</div></form>';
}
async function changeMyPassword(){
  var P=ui.pw;if(!P||P.busy)return;
  P.msg='';
  if(!P.cur){P.msg='Enter your current password.';return render();}
  if(String(P.n1).length<8){P.msg='The new password must be at least 8 characters.';return render();}
  if(P.n1!==P.n2){P.msg='The two new passwords do not match.';return render();}
  if(P.n1===P.cur){P.msg='The new password is the same as the current one.';return render();}
  P.busy=true;render();
  var r=await sb.rpc('change_my_password',{p_current:P.cur,p_new:P.n1});
  /* On the forced screen the current password is the starting one: a few accounts still have the older 123456. */
  if(r.error&&ui.mustPw&&/current password/i.test(r.error.message||''))r=await sb.rpc('change_my_password',{p_current:'123456',p_new:P.n1});
  P.busy=false;
  if(r.error){P.msg=r.error.message||'Could not change the password.';P.cur='';return render();}
  ui.pw=null;ui.mustPw=false;toast('Password changed. Use the new password next time you sign in.');goNav('home',true);
}
/* Date fields show and accept dd-mm-yyyy whatever the browser's locale. The native date input stays (hidden) for its
   calendar and keeps holding the ISO value, so existing handlers keep reading t.value as yyyy-mm-dd. */
function dmy(iso){var p=String(iso||'').split('-');return p.length===3?p[2]+'-'+p[1]+'-'+p[0]:'';}
function parseDmy(v){
  var m=String(v||'').trim().match(/^(\d{1,2})[-\/. ](\d{1,2})[-\/. ](\d{4})$/);if(!m)return null;
  var d=+m[1],mo=+m[2],y=+m[3],dt=new Date(y,mo-1,d);
  if(dt.getFullYear()!==y||dt.getMonth()!==mo-1||dt.getDate()!==d)return null;
  return y+'-'+('0'+mo).slice(-2)+'-'+('0'+d).slice(-2);
}
function enhanceDates(root){
  root.querySelectorAll('input[type=date]').forEach(function(n){
    var w=document.createElement('span'),tx=document.createElement('input'),b=document.createElement('button');
    w.className='dmy';n.parentNode.insertBefore(w,n);
    tx.type='text';tx.className=n.className;if(n.id)tx.id=n.id+'Dmy';tx.inputMode='numeric';tx.autocomplete='off';tx.placeholder='dd-mm-yyyy';tx.value=dmy(n.value);
    tx.setAttribute('aria-label',(n.getAttribute('aria-label')||'Date')+', dd-mm-yyyy');
    b.type='button';b.className='dmy-pick';b.setAttribute('aria-label','Open calendar');
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
    n.tabIndex=-1;n.setAttribute('aria-hidden','true');
    w.appendChild(tx);w.appendChild(n);w.appendChild(b);
    b.addEventListener('click',function(){try{n.showPicker();}catch(e){n.focus();}});
    n.addEventListener('change',function(){tx.value=dmy(n.value);});
    tx.addEventListener('change',function(e){
      e.stopPropagation();
      var iso=parseDmy(tx.value);
      if(!iso||(n.min&&iso<n.min)||(n.max&&iso>n.max)){toast(iso?'That date is outside the allowed range.':'Enter the date as dd-mm-yyyy, e.g. '+dmy(todayISO())+'.');tx.value=dmy(n.value);return;}
      tx.value=dmy(iso);if(iso===n.value)return;
      n.value=iso;n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}));
    });
    tx.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();tx.blur();}});
  });
}
/* select[data-combo] becomes a type-to-filter dropdown: typing keeps the options where every word typed starts a word
   of the option text, its group (department) or its data-k aliases. Picking sets the hidden select and fires its change event, so handlers are unchanged. */
function enhanceCombos(root){
  root.querySelectorAll('select[data-combo]').forEach(function(sel){
    var w=document.createElement('span'),inp=document.createElement('input'),ul=document.createElement('ul'),act=-1,shown=[];
    var items=[].slice.call(sel.options).filter(function(o){return o.value;}).map(function(o){
      var g=o.parentNode.tagName==='OPTGROUP'?o.parentNode.label:'';return {v:o.value,t:o.text,g:g,k:' '+(o.text+' '+g+' '+(o.getAttribute('data-k')||'')).toLowerCase().replace(/[^a-z0-9]+/g,' ')};});
    var curText=function(){var o=sel.options[sel.selectedIndex];return o&&o.value?o.text:'';};
    w.className='combo';sel.parentNode.insertBefore(w,sel);
    inp.type='text';inp.className=sel.className;inp.id=sel.id+'Cb';inp.autocomplete='off';inp.spellcheck=false;
    inp.placeholder=items.length?sel.getAttribute('data-combo'):(sel.options[0]?sel.options[0].text:'');inp.value=curText();inp.disabled=!items.length;
    inp.setAttribute('role','combobox');inp.setAttribute('aria-autocomplete','list');inp.setAttribute('aria-expanded','false');inp.setAttribute('aria-controls',sel.id+'Lb');
    ul.className='combo-list';ul.id=sel.id+'Lb';ul.setAttribute('role','listbox');ul.hidden=true;
    sel.hidden=true;sel.tabIndex=-1;
    w.appendChild(inp);w.appendChild(ul);w.appendChild(sel);
    function close(){ul.hidden=true;inp.setAttribute('aria-expanded','false');inp.removeAttribute('aria-activedescendant');}
    function mark(i){act=i;[].forEach.call(ul.querySelectorAll('.combo-opt'),function(li){var on=+li.getAttribute('data-i')===i;li.setAttribute('aria-selected',on?'true':'false');if(on){li.scrollIntoView({block:'nearest'});inp.setAttribute('aria-activedescendant',li.id);}});}
    function draw(q){
      var ws=String(q||'').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean),g=null,h='';
      shown=items.filter(function(it){return ws.every(function(k){return it.k.indexOf(' '+k)>=0;});});
      shown.forEach(function(it,i){if(it.g&&it.g!==g){g=it.g;h+='<li class="combo-grp" role="presentation">'+esc(g)+'</li>';}
        h+='<li class="combo-opt" role="option" id="'+sel.id+'Op'+i+'" data-i="'+i+'" aria-selected="false">'+esc(it.t)+'</li>';});
      ul.innerHTML=h||'<li class="combo-none">No match. Try fewer words.</li>';ul.hidden=false;inp.setAttribute('aria-expanded','true');
      var cur=shown.map(function(it){return it.v;}).indexOf(sel.value);mark(ws.length?0:cur);
    }
    function pick(i){var it=shown[i];if(!it)return;close();inp.value=it.t;if(sel.value===it.v)return;sel.value=it.v;sel.dispatchEvent(new Event('change',{bubbles:true}));}
    inp.addEventListener('focus',function(){inp.select();draw('');});
    inp.addEventListener('click',function(){if(ul.hidden)draw('');});
    inp.addEventListener('input',function(e){e.stopPropagation();draw(inp.value);});
    inp.addEventListener('change',function(e){e.stopPropagation();});
    inp.addEventListener('keydown',function(e){
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(ul.hidden)draw(inp.value);var n=shown.length;if(n)mark(((act<0?(e.key==='ArrowDown'?-1:0):act)+(e.key==='ArrowDown'?1:-1)+n)%n);}
      else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();if(!ul.hidden&&act>=0)pick(act);}
      else if(e.key==='Escape'){if(!ul.hidden){e.preventDefault();e.stopPropagation();close();inp.value=curText();}}
    });
    inp.addEventListener('blur',function(){setTimeout(function(){if(document.activeElement!==inp){close();inp.value=curText();}},120);});
    ul.addEventListener('mousedown',function(e){e.preventDefault();});
    ul.addEventListener('click',function(e){var li=e.target.closest('.combo-opt');if(li)pick(+li.getAttribute('data-i'));});
  });
}
function render(){
  if(ui.auth==='in')liveStart();else if(liveCh)liveStop();
  wrapAll();SHIFT_GEN++; /* new or reloaded classes get the shift view; edits to a student's shift show at once */
  var ae=document.activeElement,fid=ae&&ae.id?ae.id:null,ss=null,se=null;
  try{if(fid&&ae.selectionStart!=null){ss=ae.selectionStart;se=ae.selectionEnd;}}catch(e){}
  var key=ui.auth+'|'+ui.view+'|'+ui.cid+'|'+ui.tab,sy=window.scrollY;
  app.innerHTML=body();enhanceDates(app);enhanceCombos(app);
  if(key===ui.lastKey)window.scrollTo(0,sy);else window.scrollTo(0,0);
  ui.lastKey=key;
  if(fid){var el=document.getElementById(fid);if(el){try{el.focus({preventScroll:true});if(ss!=null)el.setSelectionRange(ss,se);}catch(e){}}}
  if(ui.auth==='in'&&ui.view==='class'&&ui.tab==='mark'&&ui.mode==='paste')updateQuickPreview();
  syncUrl(false);
}

/* ---------- URLs: every menu item has its own address, e.g. /#/exams. Pages opened from a menu
   item (a class, an exam) keep that item's address. Back/forward move between menu items. ---------- */
var ROUTES={home:'',att:'attendance',exams:'exams',notifs:'notifications',exreport:'exam-report',results:'results',attreport:'attendance-report',
  classes:'classes',sections:'sections',teachers:'teachers',assign:'assign',admin:'reports',manage:'admins',settings:'settings',password:'password'};
function routeFromUrl(){
  var h=location.hash;if(!/^#\//.test(h))return null; /* leave sign-in hashes (#access_token=…) alone */
  var parts=h.slice(2).replace(/\/+$/,'').split('/'),slug=parts[0].toLowerCase();
  /* #/teachers/<id> opens that teacher; #/teachers/<id>/edit opens their details form. */
  if(slug==='teachers'){var tid=parts[1]||'';ui.tpRoute=tid?{id:decodeURIComponent(tid),edit:(parts[2]||'').toLowerCase()==='edit'}:{id:'',edit:false};}
  for(var k in ROUTES)if(ROUTES[k]===slug)return k;
  return 'home';
}
function urlFor(v){
  var base=location.pathname+location.search+(ROUTES[v]?'#/'+ROUTES[v]:'');
  if(v==='teachers'&&ui.view==='teachers'&&ui.tp.open&&!/^u:/.test(ui.tp.open))return base+'/'+encodeURIComponent(ui.tp.open)+(ui.tp.edit&&ui.tp.edit.id===ui.tp.open?'/edit':'');
  return base;
}
/* Open the teacher named in the address (after the list has loaded). */
function applyTpRoute(){
  var R=ui.tpRoute;if(!R||ui.tp.list==null)return;ui.tpRoute=null;
  var x=R.id?tById(R.id):null;
  if(!x){ui.tp.open='';ui.tp.edit=null;return;}
  ui.tp.open=x.id;ui.tp.cl=null;ui.tp.emsg='';
  ui.tp.edit=R.edit&&isMgr()?{id:x.id,name:x.name||'',dept:x.department||'',des:normDes(x.designation),qual:x.qualification||'',phone:x.phone||''}:null;
  ui.tp.dopen=ui.tp.dopen||{};ui.tp.dopen[x.department||'Other']=true;
  setTimeout(function(){var el=R.edit?document.getElementById('teName'):null;el=el||document.querySelector('[data-act="tpclick"][data-k="'+x.id+'"]');if(el){el.scrollIntoView({block:'center'});if(el.id==='teName')el.focus();}},30);
}
function syncUrl(push){
  if(ui.auth!=='in'||ui.pendingRoute)return;
  var v=navSection();if(!(v in ROUTES))return;
  var want=urlFor(v),now=location.pathname+location.search+location.hash;
  if(/access_token=|error_description=/.test(location.hash))return;
  if(want===now)return;
  try{history[push?'pushState':'replaceState']({v:v},'',want);}catch(e){}
}
function goNav(nv,push){
  if(!(nv in ROUTES))nv='home';
  if(nv!=='password'&&!(nv==='exreport'&&isMgr())&&!navItems().some(function(n){return n.v===nv;}))nv='home'; /* not on this user's menu (everyone may change their password) */
  if(nv==='password')ui.pw={cur:'',n1:'',n2:'',msg:'',busy:false};
  ui.eeFrom=null;if(ui.rs2)ui.rs2.edit=null;
  ui.confirm=null;ui.ce=null;ui.cdel='';ui.as=null;ui.ns=null;ui.ta=null;ui.cid=null;ui.admC=null;
  if(nv==='home'||nv==='classes'||nv==='teachers')ui.lastTop=nv;
  if(nv==='notifs')openNotifs();
  ui.view=nv;window.scrollTo(0,0);
  if(push)syncUrl(true);
  render();
  quietRefresh(20000); /* opening a menu item shows what others have saved since */
  if(nv==='manage'){ui.adm.msg='';loadAdmins();}
  if(nv==='teachers'){ui.tp.list=null;ui.asg.msg='';loadTeachers();}
}
/* The address asked for at start-up is opened once we know whether the user is an admin (some items are admin-only). */
function applyPendingRoute(){
  var v=ui.pendingRoute;if(!v||ui.auth!=='in')return;
  ui.pendingRoute=null;goNav(v,false);
}
window.addEventListener('popstate',function(){
  if(ui.auth!=='in')return;
  var v=routeFromUrl();if(v==null)v='home';
  if(v!==navSection()||ui.view!==v)goNav(v,false);
  else if(v==='teachers'){applyTpRoute();render();}
});
window.addEventListener('hashchange',function(){
  if(ui.auth!=='in')return;
  var v=routeFromUrl();if(v!=null&&v!==navSection())goNav(v,false);
  else if(v==='teachers'){applyTpRoute();render();}
});

/* ---------- events ---------- */
function snapshotDay(c){return JSON.stringify(dayOf(c.id,ui.date));}
function restoreUndo(cid,date,prev){return function(){setDay(cid,date,JSON.parse(prev));toastEl.hidden=true;render();};}
function resetGen(){ui.gen={from:'',to:'',step:'1',skip:''};}
document.addEventListener('click',async function(e){
  var t=e.target.closest('[data-act]');if(!t)return;
  var act=t.getAttribute('data-act'),c=ui.cid?cls():null;
  switch(act){
    case 'stuinfo':stuInfoOpen(t.getAttribute('data-cid'),t.getAttribute('data-r'));break;
    case 'subtch':{var sameC=stMenu&&stMenu.dataset.cid===t.getAttribute('data-cid'),stCid=t.getAttribute('data-cid');subTchClose();if(sameC)break;
      /* The teacher list may not be loaded yet (e.g. opened from an exam): load it, then open the menu. */
      if(ui.tp.list==null)loadTeachers().then(function(){var nb=document.querySelector('[data-act="subtch"][data-cid="'+stCid+'"]');if(nb)subTchOpen(stCid,nb);});else subTchOpen(stCid,t);break;}
    case 'signin':signIn();break;
    case 'applytotals':if(c&&isMgr())applyTotals(c);break;
    case 'canceltotals':ui.imp=null;render();break;
    case 'asgadd':if(c)addAssignment(c);break;
    case 'asgend':if(c)endAssignment(c,t.getAttribute('data-aid'));break;
    case 'adminopen':ui.view='admin';ui.cid=null;render();if(!ui.adm.rows)loadOverview();break;
    case 'adminhome':ui.view='admin';ui.admC=null;render();break;
    case 'admload':loadOverview();break;
    case 'admyear':ui.adm.year=t.getAttribute('data-v');render();break;
    case 'admgroup':ui.adm.group=t.getAttribute('data-v');render();break;
    case 'admopen':openAdminClass(t.getAttribute('data-cid'));break;
    case 'admmanage':ui.view='manage';ui.adm.msg='';render();loadAdmins();break;
    case 'admadd':{
      var em=String(ui.adm.newEmail||'').trim().toLowerCase();
      if(!collegeEmail(em)){ui.adm.msg='Enter a full @'+DOMAIN+' email address.';render();break;}
      sb.from('admins').insert({email:em,role:ui.adm.newRole==='admin'?'admin':'manager',added_by:ui.email}).then(function(r){
        if(r.error){ui.adm.msg=/duplicate/i.test(r.error.message)?'That person is already an admin.':'Could not add the admin.';render();}
        else{ui.adm.newEmail='';ui.adm.msg='';loadAdmins();}
      });break;}
    case 'admremove':{
      var rem=t.getAttribute('data-email');
      sb.from('admins').delete().eq('email',rem).then(function(r){if(r.error){ui.adm.msg='Could not remove the admin.';render();}else{ui.adm.msg='';loadAdmins();}});break;}
    case 'signout':signOut();break;
    case 'reload':startLoad();break;
    case 'home':ui.view=ui.lastTop||'home';ui.confirm=null;render();break;
    case 'nav':goNav(t.getAttribute('data-v'),true);break;
    case 'sections':{ /* back from a section's page to the Sections list */
      if(typeof subTchClose==='function')subTchClose();
      ui.secM.openSec='';ui.secM.renameDone='';ui.secM.tPickOpen=false;ui.secM.stAddOpen=false;ui.secM.bulkOpen=false;ui.secM.renameOpen=false;ui.secM.delConfirm=false;ui.secM.editRoll=null;ui.secM.armedRoll=null;
      if(!ui.secM.dupBusy){ui.secM.dupOpen=false;ui.secM.dupMsg='';}
      ui.view='sections';window.scrollTo(0,0);render();break;}
    case 'tog':{var tk=t.getAttribute('data-k'),cur=t.getAttribute('aria-expanded')==='true';(ui.open||(ui.open={}))[tk]=!cur;render();break;}
    case 'togall':{var tv=t.getAttribute('data-v')==='1';ui.open=ui.open||{};document.querySelectorAll('[data-act=tog]').forEach(function(b){ui.open[b.getAttribute('data-k')]=tv;});
      activeClasses().forEach(function(cc){var sp=splitName(cc.name);ui.open['h|'+sp.head]=tv;ui.open['s|'+sp.head+'|'+sp.sec]=tv;});
      if(ui.view==='admin')(ui.adm.rows||[]).forEach(function(r){var sp=splitName(r.class_name);ui.open['rc|'+sp.head]=tv;ui.open['r|'+sp.head+'|'+sp.sec]=tv;ui.open['rt|'+tOf(r)]=tv;});render();break;}
    case 'cfilter':ui.cFilter=t.getAttribute('data-v');ui.cFilterSet=true;render();break;
    case 'ceh':if(isMgr())startEditClass(t.getAttribute('data-h'));break;
    case 'ces':if(isMgr()){ui.ce={kind:'sec',head:t.getAttribute('data-h'),sec:t.getAttribute('data-s'),val:t.getAttribute('data-s').replace(/^Section /,''),msg:''};ui.cdel='';render();var cs=document.getElementById('ceSec');if(cs){cs.focus();cs.select();}}break;
    case 'ceyear':if(ui.ce){ui.ce.year=t.getAttribute('data-v');render();}break;
    case 'cesave':saveClassEdit();break;
    case 'cecancel':ui.ce=null;render();break;
    case 'asopen':{if(!isMgr())break;var ah=t.getAttribute('data-h'),as0=t.getAttribute('data-s');var named=regsOf(ah).map(function(c){return splitName(c.name).sec;}).filter(function(s,i,a){return s&&a.indexOf(s)===i;});
      ui.as={head:ah,sec:as0!=null?as0:(named.length===1?named[0]:(named.length?'':'')),text:''};resetGen();ui.ce=null;ui.cdel='';ui.ns=null;ui.es=null;
      if(ui.view!=='classes'){ui.view='classes';ui.lastTop='classes';ui.cid=null;var ay=ah.split(' · ')[0];if(YEARS.indexOf(ay)>=0)ui.cFilter=ay;}render();
      var hdEl=document.querySelector('[data-act=asdo]');if(hdEl)hdEl.closest('.card').scrollIntoView({block:'start'});break;}
    case 'ascancel':ui.as=null;resetGen();render();break;
    case 'taopen':if(ui.tadd){ui.tadd.open=true;render();taFocus('taRoll');}break;
    case 'taclose':if(ui.tadd&&!ui.tadd.busy){ui.tadd.open=false;ui.tadd.roll='';ui.tadd.mark='';ui.tadd.msg='';render();}break;
    case 'taadd':taAdd();break;
    case 'tarep':taReport();break;
    case 'praddst':prAddStudent(t.getAttribute('data-id'));break;
    case 'asdo':if(ui.as)ui.as.decide='';addStudentsToSection();break;
    case 'asone':addOneStudent();break;
    case 'asmove':if(ui.as&&isMgr()){ui.as.decide='move';addStudentsToSection();}break;
    case 'asskip':if(ui.as){ui.as.decide='skip';addStudentsToSection();}break;
    case 'dupkeep':dupKeep(t.getAttribute('data-k'));break;
    case 'esopen':if(!isMgr())break;ui.es={head:t.getAttribute('data-h'),sec:t.getAttribute('data-s')||'',armed:''};ui.as=null;ui.ce=null;ui.cdel='';ui.ns=null;render();break;
    case 'escancel':ui.es=null;render();break;
    case 'esrm':{if(!isMgr()||!ui.es)break;var er=t.getAttribute('data-roll');if(ui.es.armed===er)esRemove(er);else ui.es.armed=er;render();break;}
    case 'taopen':{var tcid=t.getAttribute('data-cid');if(ui.ta&&ui.ta.cid===tcid){ui.ta=null;}else{ui.ta={cid:tcid,tid:'',from:todayISO(),busy:false,lEmail:'',lPass:START_PW};ui.asg.msg='';ui.ce=null;ui.cdel='';ui.as=null;}render();break;}
    case 'tacancel':ui.ta=null;ui.asg.msg='';render();break;
    case 'tado':doAssign();break;
    case 'qado':doQuickAssign();break;
    case 'qayear':{var qy=qaState();if(qy.year!==t.getAttribute('data-v')){qy.year=t.getAttribute('data-v');qy.secs={};qy.subs={};qy.msg='';}render();break;}
    case 'qasecall':{var qs=qaState();qaSections(qs.year).forEach(function(x){qs.secs[x.key]=1;});render();break;}
    case 'qasecnone':{var qn=qaState();qn.secs={};qn.subs={};render();break;}
    case 'qasuball':{var qb=qaState();qaSubjects(qb).forEach(function(x){qb.subs[x.toLowerCase()]=1;});render();break;}
    case 'qasubnone':qaState().subs={};render();break;
    case 'nsopen':{if(!isMgr())break;var nh=t.getAttribute('data-h');ui.ns={head:nh,name:nextSectionName(nh),text:'',skip:{},msg:''};ui.as=null;ui.ce=null;ui.cdel='';ui.ta=null;render();var ni=document.getElementById('nsName');if(ni){ni.focus();ni.select();}break;}
    case 'nscancel':ui.ns=null;render();break;
    case 'nsdo':createSection();break;
    case 'cdel':if(isMgr())deleteGroup(t.getAttribute('data-k'));break;
    case 'tpopen':{var te=t.getAttribute('data-k');ui.tp.open=ui.tp.open===te?'':te;ui.tp.edit=null;ui.tp.cl=null;ui.tp.cid='';ui.tp.armed='';ui.tp.lmsg='';ui.tp.lEmail='';ui.tp.lPass=START_PW;ui.asg.msg='';render();break;}
    case 'tplevel':{var tv=t.getAttribute('data-v'),nlv=tv==='inter'||tv==='bs'?tv:'all';if((ui.tp.lv||'all')!==nlv)ui.paneAnim='teachers';ui.tp.lv=nlv;render();break;}
    case 'tpdept':{var dd=t.getAttribute('data-d');ui.tp.dopen=ui.tp.dopen||{};ui.tp.dopen[dd]=t.getAttribute('aria-expanded')!=='true';render();break;}
    case 'tplogin':{var lid=t.getAttribute('data-id');ui.tp.busy=true;ui.tp.lmsg='';render();
      setTeacherLogin(lid,ui.tp.lEmail,ui.tp.lPass==null?START_PW:ui.tp.lPass).then(function(res){ui.tp.busy=false;var x=tById(lid);toast(res==='created'?'Login created for '+(x?x.name:'teacher')+'.':'Linked to their existing login.');render();},function(e){ui.tp.busy=false;ui.tp.lmsg=e.message;render();});break;}
    case 'tpadd':addTeacher();break;
    case 'tpclick':{
      /* Clicking a teacher's name opens them with the edit form (registrar); again closes. The address follows (#/teachers/<id>/edit). */
      var ck=t.getAttribute('data-k'),cx=isMgr()?tById(ck):null;
      if(ui.tp.open===ck){ui.tp.open='';ui.tp.edit=null;ui.tp.emsg='';syncUrl(true);render();break;}
      ui.tp.open=ck;ui.tp.cl=null;ui.tp.cid='';ui.tp.armed='';ui.tp.lmsg='';ui.tp.lEmail='';ui.tp.lPass=START_PW;ui.asg.msg='';ui.tp.emsg='';
      ui.tp.edit=cx?{id:cx.id,name:cx.name||'',dept:cx.department||'',des:normDes(cx.designation),qual:cx.qualification||'',phone:cx.phone||''}:null;
      syncUrl(true);render();
      var ten=document.getElementById('teName');if(ten){ten.focus();ten.scrollIntoView({block:'center',behavior:'smooth'});}
      break;}
    case 'tpqclear':{ui.tp.q='';render();var tq=document.getElementById('tpQ');if(tq)tq.focus();break;}
    case 'teedit':{var ex=tById(t.getAttribute('data-id'));if(ex){ui.tp.edit={id:ex.id,name:ex.name||'',dept:ex.department||'',des:normDes(ex.designation),qual:ex.qualification||'',phone:ex.phone||''};ui.tp.emsg='';render();}break;}
    case 'tesave':saveTeacherEdit(t.getAttribute('data-id'));break;
    case 'tecancel':ui.tp.edit=null;ui.tp.emsg='';render();break;
    case 'clopen':{var clx=tById(t.getAttribute('data-id'));if(clx&&isMgr()){ui.tp.cl={id:clx.id,email:clx.email||'',pass:'',msg:'',busy:false};render();var cle=document.getElementById('clEmail');if(cle)cle.focus();}break;}
    case 'clcancel':ui.tp.cl=null;render();break;
    case 'clsave':changeTeacherLogin(t.getAttribute('data-id'));break;
    case 'tpaddopen':ui.tp.addOpen=true;ui.tp.msg='';render();var tn=document.getElementById('tpName');if(tn)tn.focus();break;
    case 'tpaddclose':ui.tp.addOpen=false;ui.tp.msg='';render();break;
    case 'tpremove':{var tr=t.getAttribute('data-k'),trr=teacherRows().filter(function(r){return r.key===tr;})[0],tin=document.getElementById('tpRmName');
      if(!trr||trr.regs.length)break;
      var norm=function(v){return String(v||'').trim().replace(/\s+/g,' ').toLowerCase();};
      if(!tin||norm(tin.value)!==norm(tName(trr))){toast('Type the teacher’s name exactly to remove them.');if(tin)tin.focus();break;}
      removeTeacher(tr);break;}
    case 'tprestore':restoreTeacher(t.getAttribute('data-k'));break;
    case 'open':ui.view='class';ui.cid=t.getAttribute('data-cid');ui.tab='report';ui.mode='tap';ui.date=todayISO();ui.quick='';ui.confirm=null;render();break;
    case 'tab':ui.tab=t.getAttribute('data-tab');ui.confirm=null;render();break;
    case 'mode':ui.mode=t.getAttribute('data-mode');render();break;
    case 'prevday':{var pd=addDays(ui.date,-1);if(closedFor(pd)){toast(closedNote(pd));break;}ui.date=pd;render();break;}
    case 'nextday':if(!isFuture(addDays(ui.date,1))){ui.date=addDays(ui.date,1);render();}break;
    case 'today':ui.date=todayISO();render();break;
    case 'mark':{
      var sid=t.getAttribute('data-sid'),v=t.getAttribute('data-v'),day=Object.assign({},dayOf(c.id,ui.date));
      if(day[sid]===v)delete day[sid];else day[sid]=v;
      setDay(c.id,ui.date,day);render();break;}
    case 'allp':{
      var prev=snapshotDay(c),day2={};c.students.forEach(function(s){day2[s.id]='P';});
      setDay(c.id,ui.date,day2);render();toast('All '+c.students.length+' marked present.',restoreUndo(c.id,ui.date,prev));break;}
    case 'clearday':{
      var prev2=snapshotDay(c);setDay(c.id,ui.date,{});render();toast('Day cleared.',restoreUndo(c.id,ui.date,prev2));break;}
    case 'qwho':ui.qWho=t.getAttribute('data-v');render();break;
    case 'clearquick':ui.quick='';render();break;
    case 'dictate':{var qi=document.getElementById('quickIn');if(qi)qi.focus();break;}
    case 'applyq':{
      var r=parseQuick(c,ui.quick);if(!r.ids.size)break;
      var prev3=snapshotDay(c),nd=computeQuick(c,r),P=0,A=0;
      c.students.forEach(function(s){if(nd[s.id]==='P')P++;else if(nd[s.id]==='A')A++;});
      setDay(c.id,ui.date,nd);ui.quick='';ui.mode='tap';render();
      toast(P+' present, '+A+' absent for '+fmtShort(ui.date)+'.',restoreUndo(c.id,ui.date,prev3));break;}
    case 'toastundo':if(toastUndo){var f=toastUndo;toastUndo=null;f();}break;
    case 'attmonth':ui.am=t.getAttribute('data-m');ui.view='attmonth';ui.cid=null;window.scrollTo(0,0);render();break;
    case 'attmtog':toggleMonthOpen(t.getAttribute('data-m'));break;
    case 'atthide':setAttHidden(t.getAttribute('data-v')==='1');break;
    case 'attshow':setAttHidden(!S.attHidden);break;
    case 'attoff':setAttOff(!attOff());break;
    case 'marklock':setMarksLock(!marksLocked());break;
    case 'portal':setPortal(!S.portal);break;
    case 'collegesave':{var cIn=document.getElementById('setCollege');setCollegeName(cIn?cIn.value:'');break;}
    case 'waphone':{ui.waPh=t.getAttribute('data-em');ui.waPhVal='';ui.waPhMsg='';render();var wpi=document.getElementById('waPhIn');if(wpi){wpi.focus();wpi.scrollIntoView({block:'center',behavior:'smooth'});}break;}
    case 'waphsave':saveWaPhone();break;
    case 'waphcancel':ui.waPh=null;ui.waPhVal='';ui.waPhMsg='';render();break;
    case 'appurlsave':{var uIn=document.getElementById('setAppUrl');setAppUrl(uIn?uIn.value:'');break;}
    case 'theme':setTheme(t.getAttribute('data-v'));break;
    case 'shift':setShift(t.getAttribute('data-v'));break;
    case 'exadd':addExam();break;
    case 'exlevel':{var nl=t.getAttribute('data-v')==='bs'?'bs':'inter';if(ui.exLv!==nl)ui.paneAnim='exams';ui.exLv=nl;
      if(ui.exf){var nm=String(ui.exf.name||'').trim();ui.exf.del='';
        /* BS: suggest Midterm Exam as the name; switching back clears the suggestion if it was not changed. */
        if(nl==='bs'&&!nm)ui.exf.name='Midterm Exam';else if(nl==='inter'&&nm==='Midterm Exam')ui.exf.name='';
        ui.exf.level=nl;}
      render();}break;
    case 'extog':toggleExam(t.getAttribute('data-id'));break;
    case 'exdel':{if(!isMgr())break;var xd=t.getAttribute('data-id');ui.exf=ui.exf||{name:'',open:true,del:''};if(ui.exf.del===xd)deleteExam(xd);else{ui.exf.del=xd;render();}break;}
    case 'exopen':ui.ex=t.getAttribute('data-id');ui.view='exam';ui.cid=null;window.scrollTo(0,0);render();break;
    case 'exback':ui.view='exams';render();break;
    case 'exmode':ui.exMode=t.getAttribute('data-v');render();break;
    case 'exteach':ui.exMode='teacher';ui.exTF='all';ui.exTQ=t.getAttribute('data-v');window.scrollTo(0,0);render();break;
    case 'extf':ui.exTF=t.getAttribute('data-v');render();break;
    case 'rsyear':ui.rs2.year=t.getAttribute('data-v');ui.rs2.edit=null;render();break;
    case 'rssec':ui.rs2.sec=t.getAttribute('data-v');ui.rs2.edit=null;render();break;
    case 'rsf':ui.rs2.f=t.getAttribute('data-v');render();break;
    case 'rssort':ui.rs2.sort=t.getAttribute('data-v');render();break;
    case 'rsedit':rsEditStart(t.getAttribute('data-cid'),t.getAttribute('data-sid'));break;
    case 'rssave':rsSave();break;
    case 'rscancel':ui.rs2.edit=null;render();break;
    case 'rsmode':rsMode(t.getAttribute('data-v'));break;
    case 'rsee':ui.rs2.edit=null;startExamEntry(t.getAttribute('data-cid'),ui.erEx);if(ui.view==='examentry')ui.eeFrom='results';render();break;
    case 'rsrep':rsReport(t.getAttribute('data-r'));break;
    case 'exxl':exportExam(t.getAttribute('data-id'));break; /* teachers get only their own sections and subjects (classList) */
    case 'exrep':if(!ui.admin)break;ui.erEx=t.getAttribute('data-id');ui.view='exreport';ui.cid=null;window.scrollTo(0,0);render();break;
    case 'erstep':erStep(+t.getAttribute('data-v'));break;
    case 'ergo':erGo();break;
    case 'argo':arGo();break;
    case 'arstep':arStep(+t.getAttribute('data-v'));break;
    case 'aryear':if(ui.ar){ui.ar.year=t.getAttribute('data-v');if(ui.ar.roll)ui.ar.roll=String(ui.ar.q||'').trim();ui.ar.m='all';render();}break;
    case 'demotoggle':if(isMgr())setDemo(!S.demo);break;
    case 'rsopen':resetState().open=true;ui.rs.msg='';ui.rs.typed='';render();break;
    case 'rsx':if(ui.rs&&!ui.rs.busy){ui.rs.open=false;ui.rs.typed='';ui.rs.msg='';render();}break;
    case 'rsgo':rsGo();break;
    case 'erex':ui.erEx=t.getAttribute('data-v');render();break;
    case 'eryear':if(ui.er){ui.er.year=t.getAttribute('data-v');if(ui.er.roll)ui.er.roll=String(ui.er.q||'').trim();render();}break;
    case 'erprint':window.print();break;
    case 'eeopen':startExamEntry(t.getAttribute('data-cid'),ui.ex);break;
    case 'eesave':saveExamEntry();break;
    case 'mcrform':{ui.mcrf={key:t.getAttribute('data-cid')+'|'+t.getAttribute('data-eid'),reason:'',msg:'',busy:false};render();var mta=document.getElementById('mcrReason');if(mta)mta.focus();break;}
    case 'mcrformx':ui.mcrf=null;render();break;
    case 'mcrsend':mcrSend(t.getAttribute('data-cid'),t.getAttribute('data-eid'));break;
    case 'shpick':{var shk=t.getAttribute('data-k'),shp=t.getAttribute('data-v')==='Evening'?'Evening':'Morning';if(shk==='as'&&ui.as)ui.as.shift=shp;else if(shk==='sec'&&ui.secM)ui.secM.editShift=shp;render();break;}
    case 'esshift':{var shr=t.getAttribute('data-roll'),shv=t.getAttribute('data-v');if(!ui.es||!isMgr()||t.getAttribute('aria-pressed')==='true')break;esEdit(shr,'esshift',shv);render();toast('Roll '+shr+' is now '+shv+'.');break;}
    case 'prform':prOpenForm(t.getAttribute('data-cid'),t.getAttribute('data-eid'),t.getAttribute('data-roll')||'');break;
    case 'prformx':ui.prf=null;render();break;
    case 'prsend':prSend(t.getAttribute('data-cid'),t.getAttribute('data-eid'));break;
    case 'prapply':prApply(t.getAttribute('data-id'),t.getAttribute('data-sid'));break;
    case 'prdismiss':prDismiss(t.getAttribute('data-id'));break;
    case 'prdismissgo':prDismiss(t.getAttribute('data-id'));break;
    case 'prdismissx':ui.prArm=null;ui.prReason='';ui.prReasonMsg='';render();break;
    case 'mcrok':mcrDecide(t.getAttribute('data-id'),true);break;
    case 'mcrno':mcrDecide(t.getAttribute('data-id'),false);break;
    case 'notifopen':{var nex=t.getAttribute('data-eid');ui.ex=nex;startExamEntry(t.getAttribute('data-cid'),nex);break;}
    case 'expass':{var pe=examById(t.getAttribute('data-id'));if(!pe||!isMgr())break;ui.exf=ui.exf||{name:'',open:true,del:''};ui.exf.pe=ui.exf.pe===pe.id?'':pe.id;ui.exf.peVal=String(pe.pass);render();var pei=document.getElementById('exPassEdit');if(pei){pei.focus();pei.select();}break;}
    case 'expasssave':savePass(t.getAttribute('data-id'));break;
    case 'expasscancel':if(ui.exf){ui.exf.pe='';render();}break;
    case 'eecancel':if(ui.ee){ui.ee.confirm=false;render();}break;
    case 'eeprint':window.print();break;
    case 'qeadd':qeAdd();break;
    case 'qetoggle':{var qo=!qeOpen();try{localStorage.setItem('gcs-qe',qo?'1':'0');}catch(e2){}render();if(qo)qeFocus('qeRoll');break;}
    case 'qeundo':qeUndo(+t.getAttribute('data-i'));break;
    case 'eeabs':{var EA=ui.ee,sa=t.getAttribute('data-sid');if(!EA||!(sa in EA.marks))break;
      EA.marks[sa]=parseMark(EA.marks[sa],0).v==='A'?'':'A';EA.dirty=true;EA.warned=false;render();
      if(EA.marks[sa]===''){var ia=document.querySelector('[data-ee="'+sa+'"]');if(ia)ia.focus();}break;}
    case 'eeabsall':{var EB=ui.ee,cB=EB&&S.classes[EB.cid];if(!EB||!cB)break;var nb=0;
      /* only the students on screen (the chosen shift) */
      cB.students.forEach(function(st){var k=st.id;if(String(EB.marks[k]==null?'':EB.marks[k]).trim()===''){EB.marks[k]='A';nb++;}});
      if(!nb){toast('No blank students.');break;}EB.dirty=true;EB.warned=false;render();toast(nb+' student'+(nb===1?'':'s')+' marked absent. Press Save to keep it.');break;}
    case 'eeback':{var EE=ui.ee;if(EE&&EE.dirty&&!EE.warned){EE.warned=true;toast('You have unsaved changes. Tap Back again to discard them.');break;}ui.ee=null;ui.view=ui.eeFrom==='results'?'results':ui.ex?'exam':'exams';ui.eeFrom=null;render();break;}
    case 'amadd':addMonth();break;
    case 'amdel':{if(!isMgr())break;var dm=t.getAttribute('data-m');ui.amf=ui.amf||{m:'',open:true,del:''};if(ui.amf.del===dm)deleteMonth(dm);else{ui.amf.del=dm;render();}break;}
    case 'attback':ui.view='att';render();break;
    case 'attopen':if(attHidden())break;startEntry(t.getAttribute('data-cid'),t.getAttribute('data-m')||ui.am||curMonth());break;
    case 'aeback':{var AE=ui.ae;if(AE&&AE.dirty&&!AE.warned){AE.warned=true;toast('You have unsaved changes. Tap Back again to discard them.');break;}ui.ae=null;ui.view=ui.am?'attmonth':'att';render();break;}
    case 'aesave':saveEntry();break;
    case 'aefill':{var AF=ui.ae,cf=AF&&S.classes[AF.cid];var df=parseInt(AF&&AF.del,10);if(!cf)break;if(!(df>0)){toast('Enter the lectures delivered first.');break;}cf.students.forEach(function(st){AF.att[st.id]=String(df);});AF.dirty=true;AF.warned=false;render();break;}
    case 'programs':if(!isMgr())break;ui.pg=null;ui.view='programs';window.scrollTo(0,0);render();break;
    case 'progback':ui.view='classes';ui.lastTop='classes';render();break;
    case 'pgsave':if(isMgr())pgSave();break;
    case 'pgsubadd':pgAddSubs();break;
    case 'pgsubdel':ui.pg.subs.splice(+t.getAttribute('data-i'),1);render();break;
    case 'pgedit':if(isMgr())pgEdit(t.getAttribute('data-pid'));break;
    case 'pgcancel':ui.pg=pgBlank(ui.pg&&ui.pg.level);render();break;
    case 'pglevel':if(ui.pg){ui.pg.level=t.getAttribute('data-v')==='bs'?'bs':'inter';render();}break;
    case 'pgdel':{if(!isMgr())break;var pid=t.getAttribute('data-pid');if(ui.pg.armed===pid)deleteProgram(pid);else{ui.pg.armed=pid;render();}break;}
    case 'newclass':if(!isMgr()){toast('Only managers can add classes.');break;}ui.draft=blankDraft();if(ui.view==='classes'&&ui.cFilter)ui.draft.year=ui.cFilter;ui.view='new';render();break;
    case 'draftyear':{var dy=ui.draft,ny=t.getAttribute('data-v'),swap={'Islamiat':'Pakistan Studies','Pakistan Studies':'Islamiat'};
      if(dy.year&&dy.year!==ny&&INTER_YEARS.indexOf(dy.year)>=0&&INTER_YEARS.indexOf(ny)>=0)dy.subjects=dy.subjects.map(function(s){return swap[s]||s;});
      dy.year=ny;if(dy.prog&&!dy.subjects.length)dy.subjects=defaultSubjects(dy.prog,ny);render();break;}
    case 'subadd':addSubject();break;
    case 'subdel':ui.draft.subjects.splice(+t.getAttribute('data-i'),1);render();break;
    case 'newnext':case 'createclass':{var dn=ui.draft;if(!dn||dn.busy)break;
      if(!dn.year){toast('Choose the year or semester first.');break;}
      if(!draftProgName()){toast('Type the class name first.');var el1=document.getElementById('draftName');if(el1)el1.focus();break;}
      if(draftProgName().indexOf(' · ')>=0){toast('A class name cannot contain " · ".');break;}
      if(dn.subIn.trim())addSubject(true);
      if(!dn.subjects.length){toast('Add at least one subject.');var el2=document.getElementById('subIn');if(el2)el2.focus();break;}
      var nh=dn.year+' · '+draftProgName(),ed=dn.mode==='edit',oh=ed?dn.head:'';
      if(nh.toLowerCase()!==oh.toLowerCase()&&allHeads().some(function(x){return x.toLowerCase()===nh.toLowerCase();})){toast(nh+' already exists.');break;}
      await saveClassPage(dn,nh);break;}
    case 'sample':{if(!isMgr())break;
      var sample=['1, Ayesha Khan','2, Muhammad Hamza','3, Fatima Noor','4, Ali Raza','5, Hira Iqbal','6, Usman Tariq','7, Zainab Malik','8, Bilal Ahmed','9, Maryam Saeed','10, Hassan Javed'].join('\n');
      var sc=newClass('Example class (delete me)','Databases',sample);dbCreateClass(sc);
      ui.cid=sc.id;ui.view='class';ui.tab='mark';ui.mode='tap';ui.date=todayISO();render();break;}
    case 'addstudents':{
      var gr2=genResult(allOf(c));if(gr2.error){toast(gr2.msg);break;}
      var add=parseStudents(ui.addText,allOf(c)),have={};
      allOf(c).concat(add).forEach(function(s){have[s.roll]=1;});
      gr2.list.forEach(function(r2){if(!have[r2]){have[r2]=1;add.push({roll:r2,name:''});}});
      if(!add.length){toast('Type, paste or generate at least one student.');break;}
      var ridx=rollSections(yearOf(c.name)),clash=add.filter(function(s){return rollElsewhere(ridx,s.roll,c.name).length;});
      if(clash.length){toast('Roll number'+(clash.length===1?' ':'s ')+clash.slice(0,5).map(function(s){return s.roll;}).join(', ')+(clash.length>5?'…':'')+(clash.length===1?' is':' are')+' already in '+secLabel(rollElsewhere(ridx,clash[0].roll,c.name)[0])+'. To move students between sections, use the Sections page.');break;}
      add.forEach(function(s){s.idx=c.nextIdx++;});
      c.students=c.students.concat(add);dbAddStudents(c,add);ui.addText='';resetGen();render();
      toast(add.length+' student'+(add.length===1?'':'s')+' added.');break;}
    case 'rmstudent':{
      var key='s'+t.getAttribute('data-sid');
      if(ui.confirm===key){
        var rid=t.getAttribute('data-sid');
        var stObj=c.students.filter(function(s){return s.id===rid;})[0];
        if(stObj){
          try{
            var r=await sb.rpc('remove_student',{p_section:c.name,p_roll:stObj.roll});
            if(r.error)throw r.error;
            toast('Student '+stObj.roll+' removed from section.');
            await loadAll();
          }catch(e){
            console.error(e);
            toast('Could not remove student: '+(e.message||''));
          }
        }
        ui.confirm=null;
      }
      else ui.confirm=key;
      render();break;}
    case 'delclass':
      if(ui.confirm==='class'){ui.confirm=null;if(removeRegs([c])){ui.view=ui.lastTop||'home';ui.cid=null;render();toast('Register deleted.');}else render();}
      else{ui.confirm='class';render();}
      break;
    case 'exportcsv':exportCsv();break;
    case 'mxdo':if(!attHidden())exportMonth();break;
    case 'mxlock':toggleMonth();break;
    case 'secfilteryear':ui.secM.filterYear=t.getAttribute('data-v');render();break;
    case 'secopen':case 'secopenst':{
      ui.secM.openSec=t.getAttribute('data-k');ui.secM.renameDone='';
      ui.secM.renameOpen=false;ui.secM.delConfirm=false;ui.secM.stAddOpen=false;
      if(!ui.secM.dupBusy){ui.secM.dupOpen=false;ui.secM.dupMsg='';ui.secM.dupName='';}
      ui.secM.bulkOpen=false;ui.secM.tPickOpen=false;ui.secM.editRoll=null;ui.secM.armedRoll=null;
      if(!ui.secM.rmAllBusy){ui.secM.rmAllOpen=false;ui.secM.rmAllMsg='';}
      ui.view='sectiondetail';window.scrollTo(0,0);render();
      if(act==='secopenst'){
        var rGo=t.getAttribute('data-r'),stEl=document.getElementById('secStudents'),rowEl=null;
        if(rGo)document.querySelectorAll('#secStudents li[data-roll]').forEach(function(li){if(li.getAttribute('data-roll')===rGo)rowEl=li;});
        if(rowEl){rowEl.scrollIntoView({block:'center'});rowEl.classList.add('sq-flash');var fb=rowEl.querySelector('button');if(fb)fb.focus({preventScroll:true});}
        else if(stEl){stEl.scrollIntoView({block:'start'});stEl.focus({preventScroll:true});}
      }
      break;}
    case 'seccreateopen':
      ui.secM.createOpen=!ui.secM.createOpen;ui.secM.createMsg='';
      /* Start on the program the list is filtered to. */
      if(ui.secM.createOpen&&ui.secM.filterProg&&ui.secM.filterProg!=='all')ui.secM.createHead=ui.secM.filterProg;
      render();if(ui.secM.createOpen){var scn=document.getElementById('secCreateName');if(scn)scn.focus();}
      break;
    case 'seccreatecancel':ui.secM.createOpen=false;ui.secM.createMsg='';render();break;
    case 'seccreate':{
      if(ui.secM.createBusy)break;
      ui.secM.createMsg='';ui.secM.createBusy={n:0,text:'Checking…'};render();
      var cRes,hdC=ui.secM.createHead;
      try{cRes=await createSectionsInProgram(hdC,ui.secM.createName,function(p){ui.secM.createBusy=p;render();});}
      catch(eC){console.error(eC);cRes={made:[],failed:[],skipped:[],error:'Could not create the sections. Check your connection and try again.'};}
      finally{ui.secM.createBusy=null;}
      var mk=cRes.made,skipNote=cRes.skipped.length?' Skipped (already exist): '+cRes.skipped.join(', ')+'.':'';
      if(!mk.length){
        ui.secM.createMsg=cRes.error+(cRes.error.indexOf('Already in')===0?'':skipNote);render();
        var scn2=document.getElementById('secCreateName');if(scn2)scn2.focus();
      }else if(cRes.failed.length){
        /* Some made, some failed: keep the form open with only the failed names, so they can be retried. */
        toast(mk.length+' created: '+mk.join(', ')+'.');
        ui.secM.createName=cRes.failed.map(function(f){return f.split(':')[0].replace(/^Section /,'');}).join(', ');
        ui.secM.createMsg='Could not create: '+cRes.error+skipNote;ui.secM.filterProg=hdC;render();
      }else if(mk.length===1&&!cRes.skipped.length){
        toast(mk[0]+' created in '+hdC+' with '+regsOf(hdC,mk[0]).length+' subject registers. Add students and teachers below.');
        ui.secM.createOpen=false;ui.secM.createName='';ui.secM.createMsg='';
        ui.secM.openSec=hdC+'|'+mk[0];
        ui.view='sectiondetail';render();
      }else{
        /* Several made: stay on the list, filtered to that program, so they can all be seen. */
        toast(mk.length+' section'+(mk.length===1?'':'s')+' created in '+hdC+': '+mk.map(function(s){return s.replace(/^Section /,'');}).join(', ')+'.'+skipNote);
        ui.secM.createOpen=false;ui.secM.createName='';ui.secM.createMsg='';ui.secM.filterProg=hdC;render();
      }
      break;}
    case 'secrenameopen':ui.secM.renameDone='';ui.secM.renameOpen=true;ui.secM.renameVal='';ui.secM.renameMsg='';render();break;
    case 'secrenamecancel':ui.secM.renameOpen=false;ui.secM.renameMsg='';render();break;
    case 'secrenamesave':{
      if(ui.secM.renameBusy)break;
      var pRn=ui.secM.openSec.split('|'),hdRn=pRn[0],scRn=pRn[1];
      /* Use what the box shows: it starts filled with the current name, which is not in renameVal until typed over. */
      var rnIn=document.getElementById('secRenameVal');if(rnIn)ui.secM.renameVal=rnIn.value;
      ui.secM.renameMsg='';ui.secM.renameBusy='Renaming…';render();
      var rnErr;
      try{rnErr=await renameSection(hdRn,scRn,ui.secM.renameVal,function(txt){ui.secM.renameBusy=txt;render();});}
      catch(eRn){console.error(eRn);rnErr='Could not rename the section. Check your connection and try again.';}
      finally{ui.secM.renameBusy='';}
      if(rnErr){ui.secM.renameMsg=rnErr;render();var rn2=document.getElementById('secRenameVal');if(rn2)rn2.focus();}
      else{
        var newV='Section '+ui.secM.renameVal.trim().replace(/^section\s+/i,'');
        if(newV!==scRn){toast(scRn+' renamed to '+newV+'.');ui.secM.renameDone=scRn+' has been renamed to '+newV+'.';}
        ui.secM.openSec=hdRn+'|'+newV;
        ui.secM.renameOpen=false;ui.secM.renameMsg='';render();
      }
      break;}
    case 'secdelopen':ui.secM.delConfirm=true;ui.secM.delMsg='';ui.secM.dupOpen=false;render();break;
    case 'secdupopen':{
      ui.secM.dupOpen=true;ui.secM.dupMsg='';ui.secM.renameOpen=false;ui.secM.delConfirm=false;render();
      var dni=document.getElementById('secDupName');if(dni)dni.focus();break;}
    case 'secdupcancel':ui.secM.dupOpen=false;ui.secM.dupMsg='';render();break;
    case 'secdupdo':{
      if(ui.secM.dupBusy)break;
      var pDp=ui.secM.openSec.split('|'),hdDp=pDp[0],scDp=pDp[1],srcRegs=regsOf(hdDp,scDp);
      if(!srcRegs.length)break;
      var srcSubs=srcRegs.map(function(r){return r.subject||'General';});
      var srcT=secSubjectTeachers(srcRegs).filter(function(x){return x.teachers.length;});
      var srcS=(srcRegs[0].students||[]).map(function(s){return {roll:s.roll,name:s.name||''};});
      var wantT=ui.secM.dupTeachers,wantS=false;
      ui.secM.dupMsg='';ui.secM.dupBusy={n:0,total:1,text:'Checking…'};render();
      var dRes;
      try{
        dRes=await createSectionsInProgram(hdDp,ui.secM.dupName,function(p){ui.secM.dupBusy=p;render();},{subs:srcSubs,after:async function(sec,say){
          var nm=(hdDp+' · '+sec).slice(0,200),k,r;
          if(wantT)for(k=0;k<srcT.length;k++){
            say('copying teachers ('+(k+1)+' of '+srcT.length+')…');
            for(var e=0;e<srcT[k].teachers.length;e++){r=await sb.rpc('assign_teacher',{p_section:nm,p_email:String(srcT[k].teachers[e]).toLowerCase(),p_from:todayISO(),p_subjects:[srcT[k].subject]});if(r.error)throw r.error;}
          }
          if(wantS)for(k=0;k<srcS.length;k++){
            if(k%5===0)say('copying students ('+(k+1)+' of '+srcS.length+')…');
            r=await sb.rpc('add_student',{p_section:nm,p_roll:srcS[k].roll,p_name:srcS[k].name});if(r.error)throw r.error;
          }
        }});
      }catch(eD){console.error(eD);dRes={made:[],failed:[],skipped:[],error:'Could not duplicate. Check your connection and try again.'};}
      finally{ui.secM.dupBusy=null;}
      if(!dRes.made.length){ui.secM.dupMsg=dRes.error;render();break;}
      var extra=(wantT&&srcT.length?' with teachers':'')+(wantS&&srcS.length?(wantT&&srcT.length?' and ':' with ')+srcS.length+' students':'');
      toast('Duplicated '+scDp+' as '+dRes.made.join(', ')+extra+'.'+(dRes.skipped.length?' Skipped (already exist): '+dRes.skipped.join(', ')+'.':''));
      if(dRes.failed.length){ui.secM.dupMsg='Problems: '+dRes.error;ui.secM.dupName='';render();break;}
      ui.secM.dupOpen=false;ui.secM.dupName='';ui.secM.dupMsg='';
      if(dRes.made.length===1){ui.secM.openSec=hdDp+'|'+dRes.made[0];window.scrollTo(0,0);}
      render();break;}
    case 'secdelcancel':ui.secM.delConfirm=false;ui.secM.delMsg='';render();break;
    case 'secdeldo':{
      if(ui.secM.delBusy)break;
      var pDl=ui.secM.openSec.split('|'),hdDl=pDl[0],scDl=pDl[1],nDl=regsOf(hdDl,scDl).length;
      ui.secM.delMsg='';
      try{
        await deleteSection(hdDl,scDl,function(txt){ui.secM.delBusy=txt;render();});
        ui.secM.delBusy='';
        toast(scDl+' deleted ('+nDl+' subject register'+(nDl===1?'':'s')+' archived). Students, attendance and exam marks are kept.');
        ui.secM.delConfirm=false;ui.secM.openSec='';ui.view='sections';window.scrollTo(0,0);
      }catch(e){
        console.error(e);ui.secM.delBusy='';
        ui.secM.delMsg='Could not delete the section: '+(e.message||'check your connection and try again.');
      }
      render();break;}
    case 'secstaddopen':ui.secM.stAddOpen=true;ui.secM.bulkOpen=false;ui.secM.stMsg='';render();break;
    case 'secstaddcancel':ui.secM.stAddOpen=false;ui.secM.stMsg='';render();break;
    case 'secstaddsave':{
      var pSt=ui.secM.openSec.split('|'),hdSt=pSt[0],scSt=pSt[1];
      var stAddErr=await addStudentToSection(hdSt,scSt,ui.secM.stRoll,ui.secM.stName);
      if(stAddErr){ui.secM.stMsg=stAddErr;render();}
      else{
        toast('Student '+ui.secM.stRoll+' added.');
        ui.secM.stRoll='';ui.secM.stName='';ui.secM.stMsg='';ui.secM.stAddOpen=false;render();
      }
      break;}
    case 'secbulkopen':ui.secM.bulkOpen=true;ui.secM.stAddOpen=false;ui.secM.beOpen=false;ui.secM.stMsg='';render();break;
    case 'secbeopen':case 'secbereset':{
      var pBo=ui.secM.openSec.split('|'),rBo=regsOf(pBo[0],pBo[1]);
      ui.secM.beOpen=true;ui.secM.bulkOpen=false;ui.secM.stAddOpen=false;ui.secM.beMsg='';
      ui.secM.beText=secEditText(rBo.length?rBo[0].students:[]);render();
      var tBo=document.getElementById('secBeIn');if(tBo){tBo.focus();tBo.setSelectionRange(0,0);tBo.scrollTop=0;}break;}
    case 'secbecancel':ui.secM.beOpen=false;ui.secM.beMsg='';ui.secM.beText='';render();break;
    case 'secbecopy':{
      var txC=ui.secM.beText||'';
      (navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(txC):Promise.reject()).then(function(){toast('Copied. Paste it into Excel or Google Sheets.');},function(){var ta=document.getElementById('secBeIn');if(ta){ta.focus();ta.select();}toast('Press Ctrl+C to copy the selected text.');});
      break;}
    case 'secbesave':{
      var pBe=ui.secM.openSec.split('|');
      if(ui.secM.bulkProg)break;
      ui.secM.beMsg='';ui.secM.bulkProg={done:0,total:0,failed:0,current:null};render();
      var eRes;
      try{eRes=await bulkEditStudentsInSection(pBe[0],pBe[1],ui.secM.beText,secBulkProgUpdate);}
      catch(eBe){console.error(eBe);eRes={updated:0,error:'Could not save the changes. Check your connection and try again.'};}
      finally{ui.secM.bulkProg=null;}
      if(eRes.error){
        ui.secM.beMsg=(eRes.updated?eRes.updated+' updated. ':'')+eRes.error;
        if(eRes.updated)toast(eRes.updated+' student'+(eRes.updated===1?'':'s')+' updated, with errors.');
        render();
      }else{
        toast(eRes.updated+' student'+(eRes.updated===1?'':'s')+' updated in every subject register.'+(eRes.missing?' '+eRes.missing+' roll number'+(eRes.missing===1?' was':'s were')+' not in this section and skipped.':''));
        ui.secM.beOpen=false;ui.secM.beText='';ui.secM.beMsg='';render();
      }
      break;}
    case 'secbulkcancel':ui.secM.bulkOpen=false;ui.secM.stMsg='';render();break;
    case 'secbulksave':{
      var pBk=ui.secM.openSec.split('|'),hdBk=pBk[0],scBk=pBk[1];
      if(ui.secM.bulkProg)break;
      ui.secM.stMsg='';ui.secM.bulkProg={done:0,total:0,failed:0,current:null};render();
      var bRes;
      try{bRes=await bulkAddStudentsToSection(hdBk,scBk,ui.secM.bulkText,secBulkProgUpdate);}
      catch(eBk){console.error(eBk);bRes={count:0,skipped:0,error:'Could not add students. Check your connection and try again.'};}
      finally{ui.secM.bulkProg=null;}
      var bDone=[];
      if(bRes.count)bDone.push(bRes.count+' added');
      if(bRes.updated)bDone.push(bRes.updated+' updated');
      if(bRes.error){
        ui.secM.stMsg=(bDone.length?bDone.join(', ')+'. ':'')+bRes.error;
        if(bDone.length)toast('Students '+bDone.join(', ')+', with errors: '+bRes.error);
        render();
      }else{
        toast('Students '+bDone.join(', ')+'.'+(bRes.skipped?' ('+bRes.skipped+' left unchanged)':''));
        ui.secM.bulkText='';ui.secM.bulkOpen=false;ui.secM.stMsg='';render();
      }
      break;}
    case 'secstedit':{
      var stR=t.getAttribute('data-r');
      var pEd=ui.secM.openSec.split('|'),hdEd=pEd[0],scEd=pEd[1];
      var regsEd=regsOf(hdEd,scEd),baseEd=regsEd[0];
      var stEd=(baseEd.students||[]).filter(function(s){return s.roll===stR;})[0];
      if(stEd){ui.secM.editRoll=stR;ui.secM.editRollVal=stEd.roll;ui.secM.editNameVal=stEd.name||'';ui.secM.editFather=stEd.father||'';ui.secM.editPhone=stEd.phone||'';ui.secM.editShift=stEd.shift==='Evening'?'Evening':'Morning';}
      render();var fEd=document.getElementById('secEditNameVal');if(fEd)fEd.focus();break;}
    case 'secsteditcancel':ui.secM.editRoll=null;render();break;
    case 'secsteditsave':{
      var pSv=ui.secM.openSec.split('|'),hdSv=pSv[0],scSv=pSv[1];
      var edErr=editStudentInSection(hdSv,scSv,ui.secM.editRoll,{roll:ui.secM.editRollVal,name:ui.secM.editNameVal,father:ui.secM.editFather,phone:ui.secM.editPhone,shift:ui.secM.editShift});
      if(edErr){toast(edErr);}
      else{toast('Student updated.');ui.secM.editRoll=null;render();}
      break;}
    case 'secstrmcancel':if(!ui.secM.rmBusy){ui.secM.armedRoll=null;render();}break;
    case 'secstrm':{
      var rRm=t.getAttribute('data-r');
      if(ui.secM.rmBusy)break;
      if(ui.secM.armedRoll===rRm){
        var pRm=ui.secM.openSec.split('|'),hdRm=pRm[0],scRm=pRm[1];
        ui.secM.rmBusy=rRm;render();
        try{
          await removeStudentFromSection(hdRm,scRm,rRm);
          toast('Student '+rRm+' removed.');
        }catch(e){
          console.error(e);
          toast('Could not remove student: '+(e.message||''));
        }
        ui.secM.rmBusy=null;ui.secM.armedRoll=null;
      }else{ui.secM.armedRoll=rRm;}
      render();break;}
    case 'secrmallopen':ui.secM.rmAllOpen=true;ui.secM.rmAllMsg='';ui.secM.armedRoll=null;render();break;
    case 'secrmallcancel':if(!ui.secM.rmAllBusy){ui.secM.rmAllOpen=false;ui.secM.rmAllMsg='';render();}break;
    case 'secrmalldo':{
      if(ui.secM.rmAllBusy)break;
      var pRa=ui.secM.openSec.split('|'),nmRa=(pRa[0]+' · '+pRa[1]).slice(0,200);
      ui.secM.rmAllBusy='Removing students…';ui.secM.rmAllMsg='';render();
      try{
        var rRa=await sb.rpc('remove_all_students',{p_section:nmRa,p_shift:SHIFT==='all'?null:SHIFT});
        if(rRa.error)throw rRa.error;
        ui.secM.rmAllBusy='Refreshing the list…';render();
        await loadAll();
        ui.secM.rmAllOpen=false;
        toast((rRa.data||0)+' student'+(rRa.data===1?'':'s')+' removed from '+pRa[1]+'.');
      }catch(e){
        console.error(e);
        ui.secM.rmAllMsg='Could not remove the students: '+(e.message||'please try again.');
      }
      ui.secM.rmAllBusy='';render();break;}
    case 'sectpickopen':ui.secM.tPickOpen=true;ui.secM.selectedTids={};ui.secM.subSel='';ui.secM.tMsg='';render();break;
    case 'sectpickcancel':ui.secM.tPickOpen=false;ui.secM.selectedTids={};ui.secM.subSel='';ui.secM.tMsg='';render();break;
    case 'sectchchk':{
      var chkEm=t.getAttribute('data-em');
      ui.secM.selectedTids={};
      if(t.checked)ui.secM.selectedTids[chkEm]=true;
      break;}
    case 'secassignsave':{
      var emails=Object.keys(ui.secM.selectedTids).filter(function(em){return ui.secM.selectedTids[em];});
      if(!emails.length){ui.secM.tMsg='Choose a teacher.';render();break;}
      emails=emails.slice(0,1);
      var pAsg=ui.secM.openSec.split('|'),hdAsg=pAsg[0],scAsg=pAsg[1];
      var subSel=ui.secM.subSel?[ui.secM.subSel]:null;
      try{
        await assignTeachersToSection(hdAsg,scAsg,emails,ui.secM.tFrom,subSel);
        toast('Assigned '+teacherLabel(emails[0])+' to '+scAsg+(ui.secM.subSel?' ('+ui.secM.subSel+')':'')+'.');
        ui.secM.tPickOpen=false;ui.secM.selectedTids={};ui.secM.subSel='';ui.secM.tMsg='';
      }catch(e){
        console.error(e);
        ui.secM.tMsg=e.message||'Could not assign teacher.';
      }
      render();break;}
    case 'secunassign':{
      var unEm=t.getAttribute('data-em');
      var pUn=ui.secM.openSec.split('|'),hdUn=pUn[0],scUn=pUn[1];
      try{
        await removeTeacherFromSection(hdUn,scUn,unEm);
        toast('Removed '+teacherLabel(unEm)+' from '+scUn+'.');
      }catch(e){
        console.error(e);
        toast('Could not remove teacher: '+(e.message||''));
      }
      render();break;}
  }
});
document.addEventListener('keydown',function(e){
  if(e.target&&e.target.id==='rsIn'&&e.key==='Enter'){e.preventDefault();rsSave();return;}
  if(e.target&&e.target.id==='rsIn'&&e.key==='Escape'){e.preventDefault();ui.rs2.edit=null;render();return;}
  if(e.key==='Enter'&&e.target&&e.target.id==='setCollege'){e.preventDefault();setCollegeName(e.target.value);return;}
  if(e.key==='Enter'&&e.target&&e.target.id==='secRenameVal'&&!ui.secM.renameBusy){e.preventDefault();var srb=document.querySelector('[data-act="secrenamesave"]');if(srb)srb.click();}
  if(e.key==='Enter'&&e.target&&e.target.id==='secDupName'&&!ui.secM.dupBusy){e.preventDefault();var sdb=document.querySelector('[data-act="secdupdo"]');if(sdb)sdb.click();}
  if(e.key==='Enter'&&e.target&&e.target.id==='secCreateName'&&!ui.secM.createBusy){e.preventDefault();var scb=document.querySelector('[data-act="seccreate"]');if(scb)scb.click();}
  if(e.key==='Enter'&&e.target&&e.target.id==='subIn'&&ui.draft){e.preventDefault();addSubject();}
  if(e.key==='Enter'&&e.target&&e.target.id==='pgSubIn'&&ui.pg){e.preventDefault();pgAddSubs();}
  if(e.key==='Enter'&&e.target&&e.target.id==='pgName'&&ui.pg){e.preventDefault();pgSave();}
  if(e.key==='Enter'&&e.target&&(e.target.id==='ceSec'||e.target.id==='ceOther')&&ui.ce){e.preventDefault();saveClassEdit();}
  if(e.key==='Enter'&&e.target&&e.target.id==='erQ'&&ui.er){e.preventDefault();erGo();}
  if(e.key==='Enter'&&e.target&&(e.target.id==='asRoll'||e.target.id==='asName')&&ui.as){e.preventDefault();if(e.target.id==='asRoll'){var an=document.getElementById('asName');if(an)an.focus();}else addOneStudent();}
  if(e.key==='Enter'&&e.target&&e.target.id==='arQ'&&ui.ar){e.preventDefault();arGo();}
  if(e.key==='Enter'&&e.target&&(e.target.id==='taRoll'||e.target.id==='taMark'||e.target.id==='taTotal')&&ui.tadd){e.preventDefault();
    if(e.target.id==='taTotal'){taFocus('taRoll');}
    else if(e.target.id==='taRoll'&&document.getElementById('taMark')){if(String(ui.tadd.roll||'').trim())taFocus('taMark');}else taAdd();}
  if(e.key==='Escape'&&ui.ce){ui.ce=null;render();}
  /* Quick entry: Enter on the roll goes to the marks box (if the roll is found); Enter on the marks saves it into the list. */
  if(ui.ee&&e.target&&e.target.id==='qeRoll'&&e.key==='Enter'){e.preventDefault();var cq=S.classes[ui.ee.cid],fq=cq&&qeFind(cq,e.target.value);
    if(fq&&fq.st){var mq=document.getElementById('qeMark');var Qm=qeState(ui.ee);if(mq){var cur=String(ui.ee.marks[fq.st.id]==null?'':ui.ee.marks[fq.st.id]);if(!Qm.mark){Qm.mark=cur;mq.value=cur;}mq.focus();mq.select();}}
    else qeRefreshInfo();}
  if(ui.ee&&e.target&&e.target.id==='qeMark'&&e.key==='Enter'){e.preventDefault();qeAdd();}
  if(ui.prf&&ui.ee&&e.key==='Enter'&&e.target&&/^pr(Roll|Name|Marks|Note)$/.test(e.target.id)){e.preventDefault();prSend(ui.ee.cid,ui.ee.eid);}
  if(ui.ee&&e.target&&(e.target.id==='qeMark'||e.target.id==='qeRoll')&&e.key==='Escape'){e.preventDefault();var Qe=qeState(ui.ee);Qe.roll='';Qe.mark='';Qe.msg='';render();qeFocus('qeRoll');}
});
document.addEventListener('input',function(e){
  var t=e.target,si=t.getAttribute&&t.getAttribute('data-sec');
  if(t.id==='waPhIn'){ui.waPhVal=t.value;ui.waPhMsg='';return;}
  if(si!=null&&ui.draft){var sx=ui.draft.sections[+si];if(!sx)return;sx[t.getAttribute('data-f')]=t.value;return;}
  if(ui.ae&&t.getAttribute&&t.getAttribute('data-ae')!=null){ui.ae.att[t.getAttribute('data-ae')]=t.value;ui.ae.dirty=true;ui.ae.warned=false;aeRefresh();return;}
  if(t.id==='prReason'){ui.prReason=t.value;return;}
  if(t.id==='rsTyped'&&ui.rs){ui.rs.typed=t.value;var gb=document.querySelector('[data-act="rsgo"]');if(gb)gb.disabled=!(String(t.value).trim().toUpperCase()==='RESET'&&(ui.rs.marks||ui.rs.att||ui.rs.notif));return;}
  if(ui.tadd&&(t.id==='taRoll'||t.id==='taMark')){ui.tadd[t.id==='taRoll'?'roll':'mark']=t.value;return;}
  if(ui.ee&&t.id==='taTotal'){ui.ee.total=t.value;ui.ee.dirty=true;return;}
  if(ui.ae&&t.id==='aeDel'){ui.ae.del=t.value;ui.ae.dirty=true;ui.ae.warned=false;aeRefresh();return;}
  if(ui.ee&&t.getAttribute&&t.getAttribute('data-ee')!=null){ui.ee.marks[t.getAttribute('data-ee')]=t.value;ui.ee.dirty=true;ui.ee.warned=false;eeRefresh();return;}
  if(ui.ee&&t.id==='eeTotal'){ui.ee.total=t.value;ui.ee.dirty=true;ui.ee.warned=false;eeRefresh();return;}
  if(ui.ee&&t.id==='qeRoll'){var QR=qeState(ui.ee);QR.roll=t.value;QR.msg='';QR.bad=false;if(QR.mark){QR.mark='';var qm0=document.getElementById('qeMark');if(qm0)qm0.value='';}qeRefreshInfo();return;}
  if(ui.ee&&t.id==='qeMark'){qeState(ui.ee).mark=t.value;return;}
  if(ui.exf&&t.id==='exName'){ui.exf.name=t.value;return;}
  if(ui.exf&&t.id==='exPass'){ui.exf.pass=t.value;return;}
  if(ui.exf&&t.id==='exPassEdit'){ui.exf.peVal=t.value;return;}
  if(t.id==='exTQ'){ui.exTQ=t.value;exTQApply();return;}
  if(ui.er&&t.id==='erQ'){ui.er.q=t.value;return;}
  if(ui.rs2&&t.id==='rsHead'){ui.rs2.head=t.value;ui.rs2.sec=null;ui.rs2.edit=null;render();return;}
  if(ui.rs2&&t.id==='rsIn'&&ui.rs2.edit){ui.rs2.edit.v=t.value;return;}
  if(ui.rs2&&t.id==='rsQ'){ui.rs2.q=t.value;var pos=t.selectionStart;render();var q2=document.getElementById('rsQ');if(q2){q2.focus();try{q2.setSelectionRange(pos,pos);}catch(x){}}return;}
  if(ui.ar&&t.id==='arQ'){ui.ar.q=t.value;return;}
  if(ui.ar&&t.id==='arM'){ui.ar.m=t.value;render();return;}
  if(t.id==='erEx'){ui.erEx=t.value;render();return;}
  switch(t.id){
    case 'loginEmail':ui.loginEmail=t.value;break;
    case 'loginPass':ui.loginPass=t.value;break;
    case 'pwCur':if(ui.pw)ui.pw.cur=t.value;break;
    case 'mcrReason':if(ui.mcrf)ui.mcrf.reason=t.value;break;
    case 'prRoll':if(ui.prf)ui.prf.roll=t.value;break;
    case 'prName':if(ui.prf)ui.prf.name=t.value;break;
    case 'prMarks':if(ui.prf)ui.prf.marks=t.value;break;
    case 'prNote':if(ui.prf)ui.prf.note=t.value;break;
    case 'pwNew1':if(ui.pw)ui.pw.n1=t.value;break;
    case 'pwNew2':if(ui.pw)ui.pw.n2=t.value;break;
    case 'quickIn':ui.quick=t.value;updateQuickPreview();break;
    case 'asgEmail':ui.asg.email=t.value;break;
    case 'asgFrom':ui.asg.from=t.value;break;
    case 'admEmail':ui.adm.newEmail=t.value;break;
    case 'draftName':ui.draft.name=t.value;break;
    case 'draftSecs':ui.draft.secText=t.value;break;
    case 'subIn':ui.draft.subIn=t.value;break;
    case 'ceSec':if(ui.ce)ui.ce.val=t.value;break;
    case 'nsName':if(ui.ns){ui.ns.name=t.value;if(ui.ns.msg){ui.ns.msg='';var na=document.querySelector('.merge [role=alert]');if(na)na.remove();}}break;
    case 'nsIn':if(ui.ns){ui.ns.text=t.value;var nc=document.getElementById('nsCount');if(nc){var k=t.value.trim()?parseStudents(t.value,[]).length:0;nc.textContent=k?k+' student'+(k===1?'':'s')+' found.':'Pasting two columns from Excel or Sheets works too.';}}break;
    case 'pgName':if(ui.pg)ui.pg.name=t.value;break;
    case 'pgSubIn':if(ui.pg)ui.pg.subIn=t.value;break;
    case 'asRoll':if(ui.as)ui.as.roll=t.value;break;
    case 'asName':if(ui.as)ui.as.name=t.value;break;
    case 'asIn':if(ui.as){ui.as.text=t.value;if(ui.as.moves){ui.as.moves=null;var amb=document.getElementById('asMoves');if(amb)amb.remove();}var ac=document.getElementById('asCount');if(ac)ac.textContent=asCountText();}break;
    case 'ceOther':if(ui.ce)ui.ce.other=t.value;break;
    case 'tpName':ui.tp.name=t.value;break;
    case 'tpDes':ui.tp.des=t.value;break;
    case 'tpQual':ui.tp.qual=t.value;break;
    case 'tpPhone':ui.tp.phone=t.value;break;
    case 'tePhone':if(ui.tp.edit)ui.tp.edit.phone=t.value;break;
    case 'teName':if(ui.tp.edit)ui.tp.edit.name=t.value;break;
    case 'teDept':if(ui.tp.edit)ui.tp.edit.dept=t.value;break;
    case 'teDes':if(ui.tp.edit)ui.tp.edit.des=t.value;break;
    case 'teQual':if(ui.tp.edit)ui.tp.edit.qual=t.value;break;
    case 'tpQ':ui.tp.q=t.value;render();break;
    case 'tlEmail':ui.tp.lEmail=t.value;if(ui.tp.lmsg){ui.tp.lmsg='';var al2=document.querySelector('.tdetail [role=alert]');if(al2)al2.remove();}break;
    case 'tlPass':ui.tp.lPass=t.value;break;
    case 'clEmail':if(ui.tp.cl)ui.tp.cl.email=t.value;break;
    case 'clPass':if(ui.tp.cl)ui.tp.cl.pass=t.value;break;
    case 'taEmail':if(ui.ta){ui.ta.lEmail=t.value;if(ui.asg.msg){ui.asg.msg='';var al=document.querySelector('.assignbox [role=alert]');if(al)al.remove();}}break;
    case 'taPass':if(ui.ta)ui.ta.lPass=t.value;break;
    case 'qaEmail':qaState().lEmail=t.value;break;
    case 'qaPass':qaState().lPass=t.value;break;
    case 'tpDept':ui.tp.dept=t.value;break;
    case 'tpEmail':ui.tp.email=t.value;break;
    case 'tpPass':ui.tp.pass=t.value;break;
    case 'genFrom':case 'genTo':case 'genStep':case 'genSkip':{
      ui.gen[{genFrom:'from',genTo:'to',genStep:'step',genSkip:'skip'}[t.id]]=t.value;
      var gc=(ui.view==='class'&&ui.cid)?cls():(ui.as?asBase():null),gi=document.getElementById('genInfo'),gres=genResult(gc?allOf(gc):[]);
      if(gi){gi.textContent=gres.msg;gi.className='hint'+(gres.error?' warn':'');}
      break;}
    case 'addIn':{ui.addText=t.value;var c=cls(),el2=document.getElementById('addCount');if(c&&el2)el2.textContent=t.value.trim()?parseStudents(t.value,allOf(c)).length+' to add.':'Pasting two columns from Excel or Sheets works too.';}break;
    case 'secDupName':ui.secM.dupName=t.value;break;
    case 'secCreateName':{
      ui.secM.createName=t.value;
      var cw=document.getElementById('secCreateWhere');
      if(cw)cw.innerHTML=secCreateWhereText(ui.secM.createHead,t.value,ui.secM.createHead?classSubjects(ui.secM.createHead):[]);
      break;}
    case 'secRenameVal':ui.secM.renameVal=t.value;break;
    case 'secStRoll':ui.secM.stRoll=t.value;break;
    case 'secStName':ui.secM.stName=t.value;break;
    case 'secQ':{ui.secM.q=t.value;var qr=document.getElementById('secQRes');if(qr)qr.innerHTML=secSearchHtml();break;}
    case 'secTQ':{
      var wq=t.value.trim().toLowerCase().split(/\s+/).filter(Boolean),anyT=0;
      document.querySelectorAll('#secTList label[data-q]').forEach(function(l){var ok=wq.every(function(w){return l.getAttribute('data-q').indexOf(w)>=0;});l.style.display=ok?'':'none';if(ok)anyT++;});
      var nt=document.getElementById('secTNone');
      if(!anyT&&!nt){nt=document.createElement('p');nt.id='secTNone';nt.className='muted';document.getElementById('secTList').appendChild(nt);}
      if(nt){nt.textContent=anyT?'':'No teacher matches “'+t.value.trim()+'”.';nt.style.display=anyT?'none':'';}
      break;}
    case 'secBeIn':{
      ui.secM.beText=t.value;
      var elBe=document.getElementById('secBePreview');
      if(elBe&&ui.secM.openSec){var pBi=ui.secM.openSec.split('|');elBe.textContent=secEditPreviewText(regsOf(pBi[0],pBi[1]),t.value);}
      break;}
    case 'secBulkIn':{
      ui.secM.bulkText=t.value;
      var elPr=document.getElementById('secBulkPreview');
      if(elPr&&ui.secM.openSec){
        var pB2=ui.secM.openSec.split('|'),rB2=regsOf(pB2[0],pB2[1]);
        elPr.textContent=secBulkPreviewText(rB2,t.value);
      }
      break;}
    case 'secEditRollVal':ui.secM.editRollVal=t.value;break;
    case 'secEditNameVal':ui.secM.editNameVal=t.value;break;
    case 'secEditFather':ui.secM.editFather=t.value;break;
    case 'secEditPhone':ui.secM.editPhone=t.value;break;
    case 'secEditShift':ui.secM.editShift=t.value;break;
  }
});
document.addEventListener('change',function(e){
  var t=e.target,c=ui.cid?cls():null,f=t.getAttribute&&t.getAttribute('data-field');
  if(t.id==='secProgFilter'){ui.secM.filterProg=t.value;if(ui.secM.createOpen&&t.value!=='all')ui.secM.createHead=t.value;render();return;}
  if(t.id==='secCreateHead'){ui.secM.createHead=t.value;render();return;}
  if(ui.rs&&(t.id==='rsMarks'||t.id==='rsAtt'||t.id==='rsNotif'||t.id==='rsExam')){if(t.id==='rsExam')ui.rs.exam=t.value;else ui.rs[{rsMarks:'marks',rsAtt:'att',rsNotif:'notif'}[t.id]]=t.checked;render();return;}
  if(t.id==='secDupT'){ui.secM.dupTeachers=t.checked;return;}
  if(t.id==='secDupS'){ui.secM.dupStudents=t.checked;return;}
  if(t.id==='secTSubs'){ui.secM.subSel=t.value;return;}
  if(t.id==='secTFrom'){ui.secM.tFrom=t.value;return;}
  if(t.id==='dateIn'){var nd0=t.value||todayISO();if(isFuture(nd0)){nd0=todayISO();toast('Future dates cannot be marked.');}else if(closedFor(nd0)){toast(closedNote(nd0));nd0=closedFor(ui.date)?todayISO():ui.date;}ui.date=nd0;render();return;}
  if(t.id==='totalsFile'){if(isMgr()&&t.files&&t.files[0])readTotalsFile(t.files[0]);return;}
  if(t.id==='draftName'&&ui.draft&&ui.draft.mode!=='edit'){var kn=progNames().filter(function(p){return p.toLowerCase()===t.value.trim().toLowerCase();})[0];if(kn&&!ui.draft.subjects.length){ui.draft.name=kn;ui.draft.subjects=defaultSubjects(kn,ui.draft.year);render();}return;}
  if(t.id==='draftProg'){ui.draft.prog=t.value;if(ui.draft.mode!=='edit')ui.draft.subjects=t.value&&t.value!=='Other'?defaultSubjects(t.value,ui.draft.year):[];render();if(t.value==='Other'){var on=document.getElementById('draftName');if(on)on.focus();}return;}
  if(t.id==='taWho'&&ui.ta){ui.ta.tid=t.value;ui.asg.msg='';render();return;}
  if(t.id==='asgEmail'&&t.tagName==='SELECT'){ui.asg.email=t.value;return;}
  if(t.id==='taQFree'||t.id==='asgQFree'||t.id==='qaQFree'){ui.tfree=t.checked;var fp=tPicks('',t.id==='asgQFree');if(fp.length===1){if(t.id==='taQFree'&&ui.ta)ui.ta.tid=fp[0].id;else if(t.id==='qaQFree')qaState().tid=fp[0].id;else ui.asg.email=fp[0].email;}render();return;}
  if(t.id==='qaWho'){var qw=qaState();qw.tid=t.value;qw.msg='';render();return;}
  if(t.id==='qaFrom'){qaState().from=t.value;render();return;}
  if(t.getAttribute&&t.getAttribute('data-qsec')!=null){var qc=qaState();if(t.checked)qc.secs[t.getAttribute('data-qsec')]=1;else delete qc.secs[t.getAttribute('data-qsec')];render();return;}
  if(t.getAttribute&&t.getAttribute('data-qsub')!=null){var qd=qaState();if(t.checked)qd.subs[t.getAttribute('data-qsub')]=1;else delete qd.subs[t.getAttribute('data-qsub')];render();return;}
  if(t.id==='taFrom'&&ui.ta){ui.ta.from=t.value;return;}
  if(t.getAttribute&&t.getAttribute('data-nsub')!=null&&ui.ns){var sl=classSubjects(ui.ns.head)[+t.getAttribute('data-nsub')];if(sl!=null){ui.ns.skip[sl.toLowerCase()]=!t.checked;}return;}
  if(f==='esshift'&&ui.es&&isMgr()){esEdit(t.getAttribute('data-roll'),f,t.value);toast('Roll '+t.getAttribute('data-roll')+' is now '+t.value+'.');return;}
  if((f==='esroll'||f==='esname')&&ui.es&&isMgr()){var v0=t.value.trim();if(f==='esroll'&&!v0){t.value=t.getAttribute('data-roll');return;}if(esEdit(t.getAttribute('data-roll'),f,v0))render();return;}
  if(t.id==='asShift'&&ui.as){ui.as.shift=t.value;render();return;}
  if(t.id==='asSec'&&ui.as){ui.as.sec=t.value;ui.as.moves=null;resetGen();render();return;}
  if(t.id==='ceProg'&&ui.ce){ui.ce.prog=t.value;render();return;}
  if(t.id==='tpReg'){ui.tp.cid=t.value;return;}
  if(t.id==='tpRegFree'){ui.tp.rfree=t.checked;var rf=regPicks(activeClasses(),t.checked);if(rf.length===1)ui.tp.cid=rf[0].id;render();return;}
  if(t.id==='admRole'){ui.adm.newRole=t.value;return;}
  if(t.id==='admTeacher'){ui.adm.teacher=t.value;render();return;}
  if(t.id==='amNew'&&ui.amf){ui.amf.m=t.value;return;}
  if(t.id==='amOpen'&&ui.amf){ui.amf.open=t.checked;return;}
  if(t.id==='exOpen'&&ui.exf){ui.exf.open=t.checked;return;}
  if(t.id==='mxSel'){ui.mx=t.value;render();return;}
  if(t.id==='periodSel'){ui.period=t.value;render();return;}
  if(t.id==='shortOnly'){ui.shortOnly=t.checked;render();return;}
  if(t.id==='qOthers'){ui.qOthers=t.checked;updateQuickPreview();return;}
  if(!f||!c)return;
  if(f==='roll'||f==='sname'){
    var s=c.students.filter(function(x){return x.id===t.getAttribute('data-sid');})[0];if(!s)return;
    var val=t.value.trim();
    if(f==='roll'&&(!val||!isMgr())){t.value=s.roll;return;} /* only the registrar changes roll numbers */
    if(f==='roll')s.roll=val.slice(0,40);else s.name=val.slice(0,200);
    dbUpdateStudent(s);return;
  }
  if(f==='cname'){var n=t.value.trim();if(!n){t.value=c.name;return;}c.name=n.slice(0,200);dbUpdateClass(c);render();return;}
  if(f==='csubject'){c.subject=t.value.trim().slice(0,200);dbUpdateClass(c);return;}
  if(f==='cthreshold'){var v=Math.max(0,Math.min(100,parseInt(t.value,10)));if(isNaN(v)){t.value=c.threshold;return;}c.threshold=v;dbUpdateClass(c);return;}
  if(f==='cleave'){c.leaveAsPresent=t.checked;dbUpdateClass(c);return;}
});
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')flushDays();});
/* Student reports always print on one A4 page and use the full page width. If the report is too tall at print
   width, it is laid out wider (so it gets shorter) and then scaled down to exactly the page width: the smallest
   such layout width that fits the page height is found by bisection. Marks sheets and other pages print normally. */
var PRINT_W=718,PRINT_H=1040;
function fitPrint(){
  if(ui.view!=='exreport'&&ui.view!=='attreport')return;
  var m=document.querySelector('.main');if(!m)return;
  document.documentElement.classList.add('printfit');m.style.zoom='';
  var measure=function(w){m.style.width=w+'px';var sw=Math.max(w,m.scrollWidth),h=Math.max(1,m.scrollHeight);return {w:w,z:Math.min(PRINT_W/sw,PRINT_H/h),fits:h*PRINT_W/sw<=PRINT_H-10};};
  var best=measure(PRINT_W);
  if(!best.fits){
    var lo=PRINT_W,hi=PRINT_W*2.2,top=measure(hi);best=top;
    for(var i=0;i<8;i++){var mid=Math.round((lo+hi)/2),r=measure(mid);if(r.fits){best=r;hi=mid;}else lo=mid;}
    m.style.width=best.w+'px';
  }
  m.style.zoom=String(Math.floor(Math.min(1,best.z)*1000)/1000);
}
function unfitPrint(){var m=document.querySelector('.main');if(m){m.style.zoom='';m.style.width='';}document.documentElement.classList.remove('printfit');}
window.addEventListener('beforeprint',fitPrint);
window.addEventListener('afterprint',unfitPrint);
window.addEventListener('pagehide',flushDays);

/* ---------- start ---------- */
(function boot(){
  var qp=new URLSearchParams(location.search+'&'+location.hash.replace(/^#/,''));
  var err=qp.get('error_description');
  if(err)ui.authError=friendlyAuthError(err.replace(/\+/g,' '));
  /* the menu item in the address (or the one saved before Google sign-in) opens after sign-in */
  var rv=routeFromUrl();
  try{if(rv==null)rv=sessionStorage.getItem('hz-route');sessionStorage.removeItem('hz-route');}catch(e){}
  if(rv&&rv in ROUTES)ui.pendingRoute=rv;
  render();
  sb.auth.onAuthStateChange(function(ev,session){handleSession(session);});
  sb.auth.getSession().then(function(r){handleSession(r&&r.data?r.data.session:null);},function(){handleSession(null);});
})();

document.addEventListener('submit',function(e){
  if(e.target&&e.target.id==='pwForm'){e.preventDefault();changeMyPassword();return;}
  if(!e.target||e.target.id!=='loginForm')return;
  e.preventDefault();
  var em=String(ui.loginEmail||'').trim().toLowerCase(),pw=ui.loginPass||'';
  if(!em||!pw){ui.authError='Enter your username and password.';render();return;}
  ui.signingIn=true;ui.authError='';render();
  sb.auth.signInWithPassword({email:em,password:pw}).then(function(r){
    ui.signingIn=false;
    if(r.error){ui.authError='Wrong username or password.';ui.loginPass='';render();}
    else{ui.loginPass='';}
  },function(){ui.signingIn=false;ui.authError='Could not reach the server. Check your connection.';render();});
});
/* ---------- New version check: an open tab keeps running the old app, so tell the user when a newer one is live. ---------- */
var APP_V=(function(){var el=document.querySelector('script[src*="app.js?v="]');return el?String(el.getAttribute('src').split('v=')[1]||''):'';})();
function showNewVersion(){
  if(document.getElementById('newVerBar'))return;
  var d=document.createElement('div');d.id='newVerBar';d.setAttribute('role','status');
  d.style.cssText='position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;background:#1f2937;color:#fff;padding:10px 14px;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.25);display:flex;gap:12px;align-items:center;font:inherit;max-width:calc(100% - 24px)';
  d.innerHTML='<span>A new version of the register is available.</span><button type="button" style="background:#fff;color:#1f2937;border:0;border-radius:8px;padding:6px 12px;font:inherit;font-weight:600;cursor:pointer">Reload</button>';
  d.querySelector('button').addEventListener('click',function(){
    var busy=(ui.ee&&ui.ee.dirty)||(ui.ae&&ui.ae.dirty);
    if(busy&&!confirm('You have unsaved marks or attendance on this page. Reload anyway and lose them?'))return;
    location.reload();});
  document.body.appendChild(d);
}
async function checkNewVersion(){
  if(!APP_V||document.getElementById('newVerBar'))return;
  try{var r=await fetch('/?_='+Date.now(),{cache:'no-store'});if(!r.ok)return;var m=(await r.text()).match(/app\.js\?v=([0-9A-Za-z]+)/);if(m&&m[1]!==APP_V)showNewVersion();}catch(e){}
}
setInterval(checkNewVersion,3*60*1000);
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')checkNewVersion();});
})();
