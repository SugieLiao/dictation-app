// 全部模式询问「是否混入复习词」回归测试
// 规则：听写/复习的「全部」模式，范围词数 > 20 时先弹窗询问；不混入则只出范围内词，混入则按 10:3 追加到期复习词
const fs=require('fs'),path=require('path'),assert=require('assert');
const html=fs.readFileSync(path.join(__dirname,'..','dictation-app.html'),'utf8');
const m=html.match(/<script>([\s\S]*?)<\/script>/);
if(!m)throw new Error('script block not found');

const els={};
function mkClassList(){
  let s=new Set();
  return {add(c){s.add(c);},remove(c){s.delete(c);},contains(c){return s.has(c);},
    toggle(c,on){if(on===undefined){s.has(c)?s.delete(c):s.add(c);}else if(on){s.add(c);}else{s.delete(c);}},
    _sync(cls){s=new Set(String(cls||'').trim().split(/\s+/).filter(Boolean));},
    _raw:s};
}
function getEl(id){
  if(!els[id])els[id]={id,classList:mkClassList(),style:{},dataset:{},innerHTML:'',textContent:'',
    disabled:false,value:'',checked:false,onclick:null,children:[],
    focus(){},querySelectorAll:()=>[],querySelector:()=>null,
    appendChild(c){els[id].children.push(c);},removeEventListener(){},addEventListener(){}};
  return els[id];
}
global.document={
  getElementById:getEl,
  querySelector:()=>null,
  querySelectorAll:()=>[],
  createElement:()=>{const b={classList:mkClassList(),style:{},dataset:{},innerHTML:'',
    disabled:false,value:'',onclick:null,children:[],appendChild(c){this.children.push(c);}};
    let text='';
    Object.defineProperty(b,'textContent',{get(){return text;},set(v){text=String(v);b.innerHTML=text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}});
    return b;}
};
global.window={scrollTo(){},addEventListener(){}};
global.location={hash:'',replace(){}};
global.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
global.sessionStorage={getItem:()=>null,setItem(){},removeItem(){}};
global.setTimeout=()=>0;
global.speechSynthesis={getVoices:()=>[],speak(){},cancel(){},addEventListener(){}};
global.SpeechSynthesisUtterance=function(t){this.text=t;};
global.alert=()=>{};
global.prompt=()=>null;
global.confirm=()=>true;

const loaded=new Function(m[1]+'\n;return {App};')();
const App=loaded.App;

const now=Date.now(),DAY=86400000;
const storage={};
storage['dict_users']=JSON.stringify([{id:'u_test',name:'测试',avatar:'👨',createdAt:now}]);
global.localStorage.getItem=(k)=>storage[k]||null;
global.localStorage.setItem=(k,v)=>{storage[k]=String(v);};
global.localStorage.removeItem=(k)=>{delete storage[k];};
App.currentUserId='u_test';
App.mode='zh';
App.cloudSyncReady=true;

// 记录 startSession 的入参，不真正开课
let lastSession=null;
App.startSession=(words,source)=>{lastSession={words,source};};

function clickModalBtn(label){
  const foot=getEl('bm-modal-foot');
  const btn=[...foot.children].reverse().find(b=>b.textContent===label);
  assert.ok(btn,'modal button exists: '+label+' / got: '+foot.children.map(b=>b.textContent).join(','));
  btn.onclick();
}

// ===== 场景 1：听写「全部」30 词、5 个已过关 → 本次实际 25 词 >20 → 先询问 =====
const words=[];
for(let i=1;i<=30;i++)words.push({text:'词'+i,hint:''});
const store={version:2,catalogVersions:{},deleted:[],zh:[{
  id:'b_zh',name:'语文测试',source:'custom',
  lessons:[{id:'l1',name:'第1课',words}],other:[],createdAt:now,updatedAt:now
}],en:[]};
storage[App.userKey('dict_word_banks')]=JSON.stringify(store);
storage[App.userKey('dict_review')]=JSON.stringify({zh:[
  {text:'复习甲',hint:'',streak:1,last:'2026-01-01',nextReview:now-DAY,addedAt:now-DAY*9},
  {text:'复习乙',hint:'',streak:1,last:'2026-01-01',nextReview:now-DAY,addedAt:now-DAY*9},
  {text:'复习丙',hint:'',streak:1,last:'2026-01-01',nextReview:now-DAY,addedAt:now-DAY*9}
],en:[]});
storage[App.userKey('dict_passed')]=JSON.stringify({});
storage[App.userKey('dict_log')]=JSON.stringify([]);
App.zhSettings={currentBankId:'b_zh',selectedLessonKeys:['bank::b_zh::l1'],dailyCount:0,dictOrder:'seq'};

// 标记 5 个词已过关
['词1','词2','词3','词4','词5'].forEach(t=>App.markWordPassed('zh',t));

lastSession=null;
const modalMask=getEl('bm-modal-mask');
modalMask.classList.remove('show');
App.beginDictation('');
assert.ok(!lastSession,'本次实际 25 词 >20 不应直接开课');
assert.ok(modalMask.classList.contains('show'),'应弹出询问框');
assert.ok(getEl('bm-modal-title').textContent.includes('混入复习词'),'弹窗标题: '+getEl('bm-modal-title').textContent);
assert.ok(getEl('bm-modal-body').innerHTML.includes('实际要听写 <b>25</b> 个词'),'弹窗应说明本次实际词数: '+getEl('bm-modal-body').innerHTML);
assert.ok(getEl('bm-modal-body').innerHTML.includes('语文测试·第1课'),'弹窗应列出选中的课文名: '+getEl('bm-modal-body').innerHTML);
assert.ok(getEl('bm-modal-body').innerHTML.includes('30 词'),'弹窗应列出该课原始词数');

clickModalBtn('不混入');
assert.ok(lastSession,'点不混入后应开课');
assert.strictEqual(lastSession.words.length,25,'不混入：只出 30-5=25 个未过关词，实际 '+lastSession.words.length);
assert.ok(!lastSession.words.some(w=>w.text.startsWith('复习')),'不混入：不应出现复习词');

// ===== 场景 2：同一范围选「混入复习词」→ 25 + 7 个到期复习词 =====
lastSession=null;
modalMask.classList.remove('show');
App.beginDictation('');
assert.ok(modalMask.classList.contains('show'),'再次询问');
clickModalBtn('混入复习词');
assert.ok(lastSession,'点混入后应开课');
const mixN=App.calculateAllReviewCount(25);
// 复习池只有 3 个到期词，按比例要 8 个也只能给 3 个
assert.strictEqual(lastSession.words.length,28,'混入：25 + 池中实际可用的 3 个复习词，实际 '+lastSession.words.length);
assert.strictEqual(lastSession.words.filter(w=>w.text.startsWith('复习')).length,3,'含 3 个复习词（池上限）');

// ===== 场景 3：36 词里 18 词已过关 → 本次实际只有 18 词 ≤20，不打扰 =====
const words36=[];
for(let i=1;i<=36;i++)words36.push({text:'课'+i,hint:''});
store.zh[0].lessons[0].words=words36;
storage[App.userKey('dict_word_banks')]=JSON.stringify(store);
storage[App.userKey('dict_passed')]=JSON.stringify({});
for(let i=1;i<=18;i++)App.markWordPassed('zh','课'+i);
lastSession=null;
modalMask.classList.remove('show');
App.beginDictation('');
assert.ok(lastSession,'实际 18 词 ≤20 应直接开课，不弹窗');
assert.ok(!modalMask.classList.contains('show'),'实际 18 词不应弹窗');
assert.strictEqual(lastSession.words.filter(w=>!w.text.startsWith('复习')).length,18,'本次未过关词 18 个，实际 '+(lastSession.words.filter(w=>!w.text.startsWith('复习')).length));

// ===== 场景 3b：≤20 词不询问，直接开课 =====
const small=[];
for(let i=1;i<=12;i++)small.push({text:'小'+i,hint:''});
store.zh[0].lessons[0].words=small;
storage[App.userKey('dict_word_banks')]=JSON.stringify(store);
lastSession=null;
modalMask.classList.remove('show');
App.beginDictation('');
assert.ok(lastSession,'≤20 词应直接开课，不弹窗');
assert.ok(!modalMask.classList.contains('show'),'≤20 词不应弹窗');
assert.ok(lastSession.words.length>=12,'词数不小于范围内词数');

// ===== 场景 3c：同时选中两课时，弹窗必须分别列出课文名和原始词数 =====
store.zh[0].lessons=[
  {id:'l1',name:'六单元复习',words:Array.from({length:12},(_,i)=>({text:'六单元'+i,hint:''}))},
  {id:'l2',name:'第21课',words:Array.from({length:11},(_,i)=>({text:'二十一课'+i,hint:''}))}
];
storage[App.userKey('dict_word_banks')]=JSON.stringify(store);
storage[App.userKey('dict_passed')]=JSON.stringify({});
App.zhSettings={currentBankId:'b_zh',selectedLessonKeys:['bank::b_zh::l1','bank::b_zh::l2'],dailyCount:0,dictOrder:'seq'};
lastSession=null;
modalMask.classList.remove('show');
App.beginDictation('');
assert.ok(modalMask.classList.contains('show'),'两课合计 23 词应弹窗');
const multiScopeHtml=getEl('bm-modal-body').innerHTML;
assert.ok(multiScopeHtml.includes('实际要听写 <b>23</b> 个词'),'两课应显示去重后的实际词数');
assert.ok(multiScopeHtml.includes('语文测试·六单元复习'),'应列出六单元复习');
assert.ok(multiScopeHtml.includes('语文测试·第21课'),'应列出第21课');
assert.ok(multiScopeHtml.includes('12 词')&&multiScopeHtml.includes('11 词'),'应分别显示两课原始词数');
clickModalBtn('不混入');
assert.ok(lastSession,'两课不混入后应开课');
assert.strictEqual(lastSession.words.length,23,'两课不混入：只出 23 个范围内词');

// ===== 场景 4：复习「全部」>20 → 先询问；不混入则只出范围内词 =====
App._bankReviewMode='auto';
App._bankReviewCount='all';
App._bankReviewOrder='seq';
App._bankReviewScored=Array.from({length:22},(_,i)=>({w:{text:'复'+i,hint:''}}));
lastSession=null;
modalMask.classList.remove('show');
App.startBankReviewFromModal();
assert.ok(!lastSession,'复习全部 >20 词不应直接开课');
assert.ok(modalMask.classList.contains('show'),'复习模式应弹询问框');
assert.ok(getEl('bm-modal-title').textContent.includes('混入复习词'),'复习弹窗标题');
clickModalBtn('不混入');
assert.ok(lastSession,'复习不混入后应开课');
assert.strictEqual(lastSession.words.length,22,'复习不混入：只出范围内 22 词，实际 '+lastSession.words.length);

// ===== 场景 5：复习「全部」≤20 不询问 =====
App._bankReviewScored=Array.from({length:15},(_,i)=>({w:{text:'少'+i,hint:''}}));
lastSession=null;
modalMask.classList.remove('show');
App.startBankReviewFromModal();
assert.ok(lastSession,'复习 ≤20 词应直接开课');
assert.strictEqual(lastSession.words.length,18,'复习 ≤20 词：15 个范围内词 + 原逻辑混入的 3 个到期复习词，实际 '+lastSession.words.length);

// ===== 场景 6：课文范围内的词本身在复习库里（streak<3），选「不混入」时不能被标成复习词 =====
// 真实案例：六单元复习里剩「栏杆」「金碧辉煌」+ 第21课共 24 个待听写词，这两个词在复习库中，
// 用户选了不混入却看到「🔁复习」徽标 —— 徽标必须只表示“真的被混入”，不能用 fromReview 判断
const words21=[];
for(let i=1;i<=21;i++)words21.push({text:'课文'+i,hint:''});
words21[0].text='栏杆';words21[1].text='金碧辉煌';
store.zh[0].lessons[0].words=words21;
storage[App.userKey('dict_word_banks')]=JSON.stringify(store);
storage[App.userKey('dict_review')]=JSON.stringify({zh:[
  {text:'栏杆',hint:'',streak:2,last:'2026-12-02',nextReview:now-DAY,addedAt:now-DAY*5},
  {text:'金碧辉煌',hint:'',streak:2,last:'2026-11-30',nextReview:now-DAY,addedAt:now-DAY*7}
],en:[]});
storage[App.userKey('dict_passed')]=JSON.stringify({});
App.zhSettings={currentBankId:'b_zh',selectedLessonKeys:['bank::b_zh::l1'],dailyCount:0,dictOrder:'seq'};
lastSession=null;
modalMask.classList.remove('show');
App.beginDictation('');
assert.ok(modalMask.classList.contains('show'),'21 词 >20 应弹窗');
clickModalBtn('不混入');
assert.ok(lastSession,'不混入后应开课');
assert.strictEqual(lastSession.words.length,21,'不混入：范围 21 词全出，实际 '+lastSession.words.length);
assert.strictEqual(lastSession.words.filter(w=>w.mixedIn).length,0,'不混入：没有任何词被标记为混入');
const railWord=lastSession.words.find(w=>w.text==='栏杆');
assert.ok(railWord,'课文词「栏杆」应在本次听写中');
assert.strictEqual(railWord.fromReview,true,'课文词在复习库中：仍沿用复习库进度');
assert.strictEqual(railWord.mixedIn,false,'课文词在复习库中：但不是混入词，不能显示🔁复习');
// 静态校验：徽标只看 mixedIn
assert.ok(/const reviewBadge=w\.mixedIn\?/.test(html),'复习徽标必须用 mixedIn 判断');

console.log('all-mode-mix-prompt.test.js PASS');
