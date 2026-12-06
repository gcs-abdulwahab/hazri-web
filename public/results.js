/* Student results page: open to students without signing in. A student picks shift and year, types their
   roll number and sees their own exam marks. The database only answers while the registrar has switched
   this page on (Settings → Student results page), and only with that one student's marks. */
(function(){
'use strict';
var CFG={url:'https://egsdpjwcihfbqqciiwpt.supabase.co',key:'sb_publishable_4AcL7ZCJ7W42TFQVJGfoSA_CLG07nUO'};
var sb=window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
var root=document.getElementById('rs');
var st={year:'',shift:'',roll:'',section:'',busy:false,msg:'',res:null,choose:null,off:false,last:0,college:'Govt. Graduate College of Science, Wahdat Road, Lahore'};

function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function seg(name,val,opts){
  return '<div class="seg" role="group" aria-label="'+name+'">'+opts.map(function(o){
    return '<button type="button" data-k="'+name+'" data-v="'+o+'" aria-pressed="'+(val===o)+'">'+o+'</button>';}).join('')+'</div>';
}
function markText(m){if(m==null||m==='')return '—';if(m==='A'||m==='a')return 'Absent';return String(m);}
function num(m){var n=Number(m);return (m===''||m==null||isNaN(n))?null:n;}
function pct(a,b){return b?Math.round(a/b*1000)/10:0;}

/* Column chart: one bar per subject, height = the student's percentage (0–100%), dashed line at the pass mark.
   Each bar also carries two markers: a short dark line for the section average and a ring for the class average
   (all sections of the same programme and year). The legend above names them; the table below has the numbers. */
function avgOf(v){return v==null||v===''||isNaN(Number(v))?null:Math.round(Number(v)*10)/10;}
function examChart(ex,pass){
  var subs=ex.subjects,n=subs.length;if(!n)return '';
  var W=440,H=230,L=34,R=58,T=16,B=44,pw=W-L-R,ph=H-T-B,slot=pw/n,bw=Math.max(12,Math.min(40,slot*0.55));
  function y(p){return T+ph-(Math.max(0,Math.min(100,p))/100)*ph;}
  var g='';
  [0,25,50,75,100].forEach(function(v){g+='<line class="rc-grid" x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'"/><text class="rc-ax" x="'+(L-6)+'" y="'+(y(v)+4)+'" text-anchor="end">'+v+'%</text>';});
  var showVals=subs.some(function(s){return avgOf(s.sec_avg)!=null||avgOf(s.class_avg)!=null;});
  var bars=subs.map(function(s,i){
    var m=num(s.mark),t=Number(s.total)||0,p=m==null?null:pct(m,t),cx=L+slot*i+slot/2,x=cx-bw/2,
        words=String(s.subject).split(' '),lab=words.length>1?[words.slice(0,Math.ceil(words.length/2)).join(' '),words.slice(Math.ceil(words.length/2)).join(' ')]:[s.subject],
        sa=avgOf(s.sec_avg),ca=avgOf(s.class_avg),
        tip=s.subject+': '+(p==null?markText(s.mark):m+' out of '+t+' ('+p+'%)')+(sa==null?'':' · Section average '+sa+'%')+(ca==null?'':' · Class average '+ca+'%'),out='<g class="rc-bar" tabindex="0"><title>'+esc(tip)+'</title>';
    out+='<rect class="rc-hit" x="'+(cx-slot/2)+'" y="'+T+'" width="'+slot+'" height="'+(ph+B)+'"/>';
    if(p!=null&&p>0){var top=y(p),h=y(0)-top,r=Math.min(4,h);
      out+='<path class="rc-col'+(p<pass?' low':'')+'" d="M'+x+','+y(0)+'V'+(top+r)+'Q'+x+','+top+' '+(x+r)+','+top+'H'+(x+bw-r)+'Q'+(x+bw)+','+top+' '+(x+bw)+','+(top+r)+'V'+y(0)+'Z"/>';}
    /* The percentage goes on the bar only when there are no average markers to collide with; the table has every number. */
    if(p==null||!showVals)out+='<text class="rc-val" x="'+cx+'" y="'+(p==null?y(0)-6:y(p)-6)+'" text-anchor="middle">'+(p==null?esc(markText(s.mark)):p+'%')+'</text>';
    if(sa!=null)out+='<line class="rc-sec" x1="'+(x-5)+'" x2="'+(x+bw+5)+'" y1="'+y(sa)+'" y2="'+y(sa)+'"/>';
    if(ca!=null)out+='<circle class="rc-cls" cx="'+cx+'" cy="'+y(ca)+'" r="4.5"/>';
    lab.forEach(function(w,k){out+='<text class="rc-ax" x="'+cx+'" y="'+(H-B+16+k*14)+'" text-anchor="middle">'+esc(w)+'</text>';});
    return out+'</g>';
  }).join('');
  var py=y(pass);
  var anyAvg=subs.some(function(s){return avgOf(s.sec_avg)!=null||avgOf(s.class_avg)!=null;});
  return '<figure class="rs-chart">'+(anyAvg?'<figcaption class="rc-legend"><span><i class="lg-bar"></i>Your marks</span><span><i class="lg-sec"></i>Section average</span><span><i class="lg-cls"></i>Class average</span></figcaption>':'')+'<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(ex.exam)+' marks by subject, as a percentage">'+g+
    '<line class="rc-base" x1="'+L+'" x2="'+(W-R)+'" y1="'+y(0)+'" y2="'+y(0)+'"/>'+bars+
    '<line class="rc-pass" x1="'+L+'" x2="'+(W-R)+'" y1="'+py+'" y2="'+py+'"/><text class="rc-passlab" x="'+(W-R+6)+'" y="'+(py+4)+'">Pass '+esc(pass)+'%</text>'+
    '</svg></figure>';
}
/* "Printed on 6 December 2026 at 10:42 am", refreshed just before printing so the time is the real print time. */
function printedText(){var d=new Date();return 'Printed on '+d.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})+' at '+d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}).toLowerCase()+'.';}
window.addEventListener('beforeprint',function(){var el=document.getElementById('rsPrinted');if(el)el.textContent=printedText();});
function ordinal(n){var s=['th','st','nd','rd'],v=n%100;return n+(s[(v-20)%10]||s[v]||s[0]);}
/* Grade from the overall percentage, on the usual board scale. */
function gradeOf(p){return p>=80?'A1':p>=70?'A':p>=60?'B':p>=50?'C':p>=40?'D':p>=33?'E':'F';}
function signed(v){v=Math.round(v*10)/10;return (v>0?'+':v<0?'−':'')+Math.abs(v);}
/* Result analytics: a row of figures above the chart, worked out from this student's marks, the section and class
   averages and the position the database sends (ranks only). */
function examStats(ex,pass,tp,secAvg,clsAvg){
  var subs=ex.subjects.map(function(s){var m=num(s.mark),t=Number(s.total)||0;return {name:s.subject,p:m==null?null:pct(m,t),absent:m==null&&String(s.mark).toUpperCase()==='A',sa:avgOf(s.sec_avg)};}),
      marked=subs.filter(function(x){return x.p!=null;}),passed=subs.filter(function(x){return x.p!=null&&x.p>=pass;}).length,
      best=marked.slice().sort(function(a,b){return b.p-a.p;})[0],worst=subs.filter(function(x){return x.absent;})[0]||marked.slice().sort(function(a,b){return a.p-b.p;})[0],
      above=subs.filter(function(x){return x.p!=null&&x.sa!=null&&x.p>=x.sa;}).length,withAvg=subs.filter(function(x){return x.p!=null&&x.sa!=null;}).length,
      pos=ex.position||{},tiles=[];
  function tile(label,big,small,cls){tiles.push('<div class="rs-stat'+(cls?' '+cls:'')+'"><span class="rs-stat-l">'+label+'</span><span class="rs-stat-v">'+big+'</span>'+(small?'<span class="rs-stat-s">'+small+'</span>':'')+'</div>');}
  tile('Overall',tp+'%','Grade '+gradeOf(tp));
  if(pos.sec_rank)tile('Position in section',ordinal(pos.sec_rank),'out of '+pos.sec_count+' students');
  if(pos.class_rank)tile('Position in class',ordinal(pos.class_rank),'out of '+pos.class_count+' students');
  tile('Subjects passed',passed+' of '+subs.length,passed===subs.length?'All passed':(subs.length-passed)+' to improve',passed===subs.length?'ok':'bad');
  if(secAvg!=null)tile('Compared with section',signed(tp-secAvg)+' points',(tp>=secAvg?'Above':'Below')+' the section average of '+secAvg+'%');
  if(clsAvg!=null)tile('Compared with class',signed(tp-clsAvg)+' points',(tp>=clsAvg?'Above':'Below')+' the class average of '+clsAvg+'%');
  if(best)tile('Best subject',esc(best.name),best.p+'%');
  if(worst&&subs.length>1&&worst!==best)tile('Needs most work',esc(worst.name),worst.absent?'Absent':worst.p+'%');
  if(withAvg)tile('Above section average',above+' of '+withAvg,'subjects');
  return '<div class="rs-stats">'+tiles.join('')+'</div>';
}
/* One line on where this result points for the board exam. A rough guide from this exam alone, worded as such. */
function boardLine(ex,pass,tp){
  var subs=ex.subjects.map(function(s){var m=num(s.mark),t=Number(s.total)||0;return {name:s.subject,p:m==null?null:pct(m,t),absent:m==null&&String(s.mark).toUpperCase()==='A'};}),
      weak=subs.filter(function(x){return x.absent||(x.p!=null&&x.p<pass);}).map(function(x){return x.name;}),
      low=subs.filter(function(x){return x.p!=null;}).sort(function(a,b){return a.p-b.p;})[0],g=gradeOf(tp),
      list=function(a){return a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];},msg;
  if(weak.length)msg='At this level you would be at risk of failing '+list(weak)+' in the board exam; regular work on '+(weak.length>1?'these subjects':'it')+' now can turn this around.';
  else if(g==='A1')msg='If you keep up this level, you are on course for an A1 grade in the board exam.';
  else if(g==='E'||g==='D')msg='You are passing, but only just: at this level a board grade of '+g+' is likely, and steady work'+(low?' especially in '+low.name:'')+' can lift it.';
  else msg='If you keep up this level, you are on course for about a grade '+g+' in the board exam'+(low?'; more work in '+low.name+' could lift it higher':'')+'.';
  return '<p class="rs-board"><b>Board outlook:</b> '+esc(msg)+'</p>';
}
function examCard(ex){
  var pass=Number(ex.pass_pct)||33,got=0,out=0,anyFail=false,sW=0,sT=0,cW=0,cT=0,rows=ex.subjects.map(function(s){
    var n=num(s.mark),t=Number(s.total)||0,p=n==null?null:pct(n,t),fail=(n==null&&String(s.mark).toUpperCase()==='A')||(p!=null&&p<pass);
    if(t){out+=t;got+=n||0;}if(fail)anyFail=true;
    var sa=avgOf(s.sec_avg),ca=avgOf(s.class_avg);if(sa!=null&&t){sW+=sa*t;sT+=t;}if(ca!=null&&t){cW+=ca*t;cT+=t;}
    var mixed=ex.demo&&!ex.subjects.every(function(x){return x.demo;});
    return '<tr><td>'+esc(s.subject)+(mixed&&s.demo?' <span class="rs-tag demo">DEMO</span>':'')+'</td><td class="num">'+esc(markText(s.mark))+'</td><td class="num">'+esc(t||'—')+'</td>'+
      '<td class="num">'+(p==null?'—':p+'%')+'</td><td class="num avg">'+(sa==null?'—':sa+'%')+'</td><td class="num avg">'+(ca==null?'—':ca+'%')+'</td><td>'+(fail?'<span class="rs-tag bad">Fail</span>':(p==null?'':'<span class="rs-tag ok">Pass</span>'))+'</td></tr>';
  }).join('');
  var tp=pct(got,out);
  return '<section class="card rs-exam'+(ex.demo?' is-demo':'')+'"><div class="rs-exhead"><h3>'+esc(ex.exam)+(ex.demo?' <span class="rs-tag demo">DEMO</span>':'')+'</h3>'+
    '<p class="hint">Pass mark '+esc(pass)+'% in each subject</p></div>'+examStats(ex,pass,tp,sT?Math.round(sW/sT*10)/10:null,cT?Math.round(cW/cT*10)/10:null)+boardLine(ex,pass,tp)+examChart(ex,pass)+
    '<div class="rs-tablewrap"><table class="rs-table"><thead><tr><th>Subject</th><th class="num">Marks</th><th class="num">Out of</th><th class="num">%</th><th class="num">Section avg</th><th class="num">Class avg</th><th>Result</th></tr></thead><tbody>'+rows+'</tbody>'+
    (ex.subjects.length>1?'<tfoot><tr><td>Total</td><td class="num">'+got+'</td><td class="num">'+out+'</td><td class="num">'+tp+'%</td><td class="num avg">'+(sT?Math.round(sW/sT*10)/10+'%':'—')+'</td><td class="num avg">'+(cT?Math.round(cW/cT*10)/10+'%':'—')+'</td><td>'+(anyFail?'<span class="rs-tag bad">Fail</span>':'<span class="rs-tag ok">Pass</span>')+'</td></tr></tfoot>':'')+
    '</table></div></section>';
}

function view(){
  var h='<header class="rs-head"><h1 class="rs-college">'+esc(st.college)+'</h1></header>';
  if(st.demo)h+='<div class="rs-demo demo-banner" role="note"><span class="demo-word">DEMO</span> These marks are test data, not real results.</div>';
  if(st.res){
    var r=st.res;
    h+='<section class="card rs-who"><div><p class="hint">'+esc(r.shift)+' · '+esc(r.year)+' · '+esc(r.section)+'</p>'+
      '<h2>'+(r.name?esc(r.name):'Roll '+esc(r.roll))+'</h2>'+(r.name?'<p class="muted">Roll no. '+esc(r.roll)+'</p>':'')+'</div>'+
      '<div class="row rs-actions"><button class="btn primary" type="button" data-act="print">Print result</button>'+
      '<button class="btn" type="button" data-act="back">Look up another roll number</button></div></section>';
    h+=r.exams&&r.exams.length?r.exams.map(examCard).join(''):'<section class="card"><p class="muted">No exam marks have been entered for this roll number yet.</p></section>';
    h+='<p class="rs-disclaimer"><b>Disclaimer:</b> Errors and omissions excepted (E&amp;OE). This result is for information only and is not an official document. In case of any difference, the college'+"'"+'s official record will prevail.</p>';
    h+='<p class="rs-printdate" id="rsPrinted">'+esc(printedText())+'</p>';
    h+='<p class="hint rs-foot">If something looks wrong, speak to your subject teacher.</p>';
    return h;
  }
  var dis=st.busy?' disabled':'';
  h+='<form class="card rs-form" id="rsForm" autocomplete="off">'+
    '<div class="lbl">Shift'+seg('shift',st.shift,['Morning','Evening'])+'</div>'+
    '<div class="lbl">Year'+seg('year',st.year,['First Year','Second Year'])+'</div>'+
    '<label class="lbl">Roll no.<input class="field" id="rsRoll" inputmode="numeric" maxlength="20" placeholder="Your college roll number (CR#)" value="'+esc(st.roll)+'"'+dis+'></label>'+
    (st.choose?'<div class="lbl">This roll number is in more than one section. Choose yours:'+
      '<div class="rs-choose">'+st.choose.map(function(s){return '<button type="button" class="btn small" data-act="sec" data-v="'+esc(s)+'"'+dis+'>'+esc(s)+'</button>';}).join('')+'</div></div>':'')+
    (st.msg?'<p class="hint warn" role="alert">'+esc(st.msg)+'</p>':'')+
    '<button class="btn primary" type="submit"'+dis+'>'+(st.busy?'Looking up…':'View result')+'</button>'+
    '</form>';
  return h;
}
function render(){
  var a=document.activeElement,fid=a&&a.id;
  root.innerHTML=view();
  if(fid){var el=document.getElementById(fid);if(el){el.focus();try{el.setSelectionRange(el.value.length,el.value.length);}catch(e){}}}
}

async function lookup(section){
  if(st.busy)return;
  st.msg='';
  if(!st.shift){st.msg='Choose your shift.';return render();}
  if(!st.year){st.msg='Choose your year.';return render();}
  var roll=String(st.roll||'').trim();
  if(!roll){st.msg='Enter your roll number.';return render();}
  if(!/^[A-Za-z0-9-]{1,20}$/.test(roll)){st.msg='Roll number should be letters and digits only.';return render();}
  /* A short pause between look-ups so the page cannot be used to run through every roll number quickly. */
  var wait=st.last+1500-Date.now();if(wait>0)await new Promise(function(r){setTimeout(r,wait);});
  st.busy=true;render();
  var r;
  try{r=await sb.rpc('public_student_result',{p_year:st.year,p_shift:st.shift,p_roll:roll,p_section:section||null});}
  catch(e){r={error:e};}
  st.busy=false;st.last=Date.now();
  if(r.error){console.error(r.error);st.msg='Could not look up the result. Check your internet connection and try again.';return render();}
  var d=r.data||{};
  st.demo=d.demo===true;
  if(d.enabled===false){st.msg='Results are not open right now. Please check again later.';return render();}
  if(d.choose){st.choose=d.choose;st.msg='';return render();}
  if(!d.found){st.choose=null;st.msg='No student with roll number '+roll+' in '+st.year+', '+st.shift+' shift. Check the year, shift and roll number.';return render();}
  st.choose=null;st.res=d;render();window.scrollTo(0,0);
}

root.addEventListener('click',function(e){
  var t=e.target.closest('button');if(!t)return;
  var k=t.getAttribute('data-k'),act=t.getAttribute('data-act');
  if(k){st[k]=t.getAttribute('data-v');st.choose=null;st.msg='';render();return;}
  if(act==='sec'){lookup(t.getAttribute('data-v'));return;}
  if(act==='print'){window.print();return;}
  if(act==='back'){st.res=null;st.choose=null;st.msg='';render();var i=document.getElementById('rsRoll');if(i){i.focus();i.select();}}
});
root.addEventListener('input',function(e){if(e.target.id==='rsRoll'){st.roll=e.target.value;if(st.choose){st.choose=null;render();}}});
root.addEventListener('submit',function(e){e.preventDefault();lookup(null);});
render();
/* The college name is set by the registrar in Settings. */
sb.rpc('public_college_name').then(function(r){if(r&&!r.error&&r.data){st.college=r.data;document.title=r.data;render();}},function(){});
/* A look-up with no roll number only reports whether the page is open and whether demo mode is on. */
sb.rpc('public_student_result',{p_year:'',p_shift:'',p_roll:''}).then(function(r){
  var d=r&&r.data;if(!d||st.res)return;
  if(d.enabled===false&&!st.msg)st.msg='Results are not open right now. Please check again later.';
  st.demo=d.demo===true;render();
},function(){});
})();
