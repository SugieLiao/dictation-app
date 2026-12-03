// 回归测试：把已过关的词重新加入待复习（streak 3→0）后，
// 同步合并不能再用旧的高 streak 版本把重置覆盖回去。
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'dictation-app.html'),'utf8');
const m=html.match(/<script>([\s\S]*?)<\/script>/);
if(!m)throw new Error('script block not found');

global.document={getElementById:()=>({classList:{add(){},remove(){},contains(){return false;},toggle(){}},style:{},dataset:{},children:[],querySelectorAll:()=>[],querySelector:()=>null,appendChild(){},addEventListener(){},removeEventListener(){}}),querySelector:()=>null,querySelectorAll:()=>[],createElement:()=>({classList:{add(){},remove(){},contains(){return false;},toggle(){}},style:{},dataset:{},children:[],appendChild(){},addEventListener(){}})};
global.window={scrollTo(){},addEventListener(){},visualViewport:null};
global.location={hash:'',replace(){}};
global.localStorage={getItem:(k)=>k.indexOf('dict_deleted_review')>=0?'[]':null,setItem(){},removeItem(){}};
global.sessionStorage={getItem:()=>null,setItem(){},removeItem(){}};
global.setTimeout=()=>0;global.clearTimeout=()=>{};
global.speechSynthesis={getVoices:()=>[],speak(){},cancel(){},addEventListener(){}};
global.SpeechSynthesisUtterance=function(t){this.text=t;};
global.alert=()=>{};global.prompt=()=>null;global.confirm=()=>true;

const {CloudSync}=new Function(m[1]+'\n;return {App,CloudSync};')();

// 用 gen_worker 模板里的真实服务端合并函数
const workerSrc=fs.readFileSync(path.join(root,'gen_worker.js'),'utf8');
const fnSrc=workerSrc.match(/function mergeReviewService\(oldR, newR\)[\s\S]*?\n\}/);
assert.ok(fnSrc,'mergeReviewService found');
const mergeReviewService=new Function(fnSrc[0]+'\nreturn mergeReviewService;')();

const OLD=1700000000000, NOW=OLD+1000*86400;

// 1) 客户端：本地刚重置(streak 0, updatedAt 新) vs 云端旧版本(streak 3) → 保留重置
let merged=CloudSync.mergeReviewBanks(
  {zh:[],en:[{text:'picnic',streak:0,nextReview:NOW,updatedAt:NOW}]},
  {zh:[],en:[{text:'picnic',streak:3,nextReview:0,updatedAt:OLD}]}
);
assert.strictEqual(merged.en[0].streak,0,'client merge: reset (newer updatedAt) must win');

// 2) 客户端：云端有更晚的更新(streak 3) → 云端版本胜
merged=CloudSync.mergeReviewBanks(
  {zh:[],en:[{text:'picnic',streak:0,nextReview:NOW,updatedAt:OLD}]},
  {zh:[],en:[{text:'picnic',streak:3,nextReview:0,updatedAt:NOW}]}
);
assert.strictEqual(merged.en[0].streak,3,'client merge: newer cloud wins');

// 3) 服务端：旧云端 streak 3 + 新推送 streak 0(updatedAt 更新) → 0
let out=mergeReviewService(
  {zh:[],en:[{text:'picnic',streak:3,updatedAt:OLD}]},
  {zh:[],en:[{text:'picnic',streak:0,updatedAt:NOW}]}
);
assert.strictEqual(out.en[0].streak,0,'server merge: reset must win');

// 4) 服务端：正常过关(3) 晚于旧版本(0) → 3，进度不丢
out=mergeReviewService(
  {zh:[],en:[{text:'picnic',streak:0,updatedAt:OLD}]},
  {zh:[],en:[{text:'picnic',streak:3,updatedAt:NOW}]}
);
assert.strictEqual(out.en[0].streak,3,'server merge: newer pass keeps streak 3');

console.log('review-reset-merge PASS');
