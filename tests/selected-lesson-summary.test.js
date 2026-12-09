const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'dictation-app.html'), 'utf8');
const appStart = html.indexOf('const App={');
const appEnd = html.indexOf('\n};\n\n/* ============ 云端同步模块', appStart);
assert(appStart >= 0 && appEnd > appStart, '无法读取 App');

function element(){
  return {
    style: {}, children: [], innerHTML: '', textContent: '', className: '',
    appendChild(child){ this.children.push(child); return child; }
  };
}
const nodes = {
  'lang-lesson-row': element(),
  'lang-lesson-multi': element(),
  'lang-lesson-label': element(),
  'lang-lesson-btns': element(),
  'lang-selected-lessons': element()
};
const sandbox = {
  console, setTimeout, clearTimeout,
  window: {},
  localStorage: {getItem(){return null;}, setItem(){}, removeItem(){}},
  document: {
    getElementById(id){ return nodes[id] || null; },
    createElement(){ return element(); }
  },
  CloudSync: {pushDebounced(){}},
  PRESET: {zh:{}, en:{}}
};
const App = vm.runInNewContext(html.slice(appStart, appEnd + 3) + '\nApp;', sandbox);
const banks = {
  b1: {id:'b1', name:'四年级上册', other:[], lessons:[
    {id:'l1', name:'第20课 牛和鹅', words:[{text:'一'},{text:'二'},{text:'三'}]},
    {id:'l2', name:'第21课 一只窝囊的大老虎', words:[{text:'四'},{text:'五'}]}
  ]},
  b2: {id:'b2', name:'四年级下册', other:[], lessons:[
    {id:'l3', name:'第1课 示例', words:[{text:'六'},{text:'七'},{text:'八'},{text:'九'}]}
  ]}
};
const settings = {currentBankId:'b1', selectedLessonKeys:[]};
App.langPageMode = 'zh';
App.curSettings = () => settings;
App.findManagedBank = (_mode, id) => banks[id] || null;
App.saveSettings = () => {};
App.getReviewBank = () => ({zh:[], en:[]});
const summary = nodes['lang-selected-lessons'];
const key20 = App._lessonKey('b1', 'l1');
const key21 = App._lessonKey('b1', 'l2');
const keyOtherBank = App._lessonKey('b2', 'l3');

App.renderLangLessonSelector();
assert.strictEqual(summary.style.display, 'none', '未选课文时不显示摘要');

App.toggleLessonKey(key20);
assert.strictEqual(summary.style.display, 'block');
assert(summary.innerHTML.includes('已选 <b>1</b> 篇课文'));
assert(summary.innerHTML.includes('共 <b>3</b> 词'));
assert(summary.innerHTML.includes('第20课 牛和鹅'));

App.toggleLessonKey(key21);
assert(summary.innerHTML.includes('已选 <b>2</b> 篇课文'));
assert(summary.innerHTML.includes('共 <b>5</b> 词'));
assert(summary.innerHTML.includes('第20课 牛和鹅'));
assert(summary.innerHTML.includes('第21课 一只窝囊的大老虎'));

App.toggleLessonKey(key20);
assert(summary.innerHTML.includes('已选 <b>1</b> 篇课文'));
assert(summary.innerHTML.includes('共 <b>2</b> 词'));
assert(!summary.innerHTML.includes('第20课 牛和鹅'));

settings.selectedLessonKeys.push(keyOtherBank);
App.renderLangLessonSelector();
assert(summary.innerHTML.includes('共 <b>6</b> 词'));
assert(summary.innerHTML.includes('四年级上册 · 第21课'), '跨词库时应标注来源');
assert(summary.innerHTML.includes('四年级下册 · 第1课'), '跨词库时应标注另一来源');

settings.selectedLessonKeys.push('review::english-grade4-volume1-user-unit-1', 'bank::missing::lesson');
App.renderLangLessonSelector();
assert(summary.innerHTML.includes('已选 <b>2</b> 篇课文'), '复习来源和失效课文不计入课文摘要');

settings.currentBankId = 'b1';
settings.selectedLessonKeys = [];
App.toggleAllLessons(true);
assert(summary.innerHTML.includes('已选 <b>2</b> 篇课文'));
assert(summary.innerHTML.includes('共 <b>5</b> 词'));
App.toggleAllLessons(false);
assert.strictEqual(summary.style.display, 'none', '全不选后应隐藏摘要');
assert.strictEqual(summary.innerHTML, '', '全不选后应清空旧摘要');

banks.b2.lessons[0].name = '<img src=x onerror=alert(1)>';
settings.selectedLessonKeys = [keyOtherBank];
App.renderLangLessonSelector();
assert(!summary.innerHTML.includes('<img src=x'), '课文名必须转义');
assert(summary.innerHTML.includes('&lt;img src=x'));

settings.currentBankId = '__review__';
App.renderLangLessonSelector();
assert.strictEqual(summary.style.display, 'none', '复习库不显示课文摘要');
settings.currentBankId = '';
App.renderLangLessonSelector();
assert.strictEqual(summary.style.display, 'none', '未选词库时不显示课文摘要');

console.log('selected lesson summary tests passed');
