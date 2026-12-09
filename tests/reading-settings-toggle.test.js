const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'dictation-app.html'), 'utf8');
const appStart = html.indexOf('const App={');
const appEnd = html.indexOf('\n};\n\n/* ============ 云端同步模块', appStart);
assert(appStart >= 0 && appEnd > appStart, '无法读取 App');

const card = {classList:{values:new Set(['card-collapsed']), toggle(name, force){if(force)this.values.add(name);else this.values.delete(name);}, contains(name){return this.values.has(name);}}};
const body = {style:{display:'none'}};
const arrow = {textContent:'▸'};
const nodes = {'reading-settings-card':card, 'reading-settings-body':body, 'rs-arrow':arrow};
const sandbox = {
  console, setTimeout, clearTimeout,
  window: {}, document: {getElementById(id){return nodes[id] || null;}},
  localStorage: {getItem(){return null;}, setItem(){}, removeItem(){}},
  CloudSync: {}, PRESET: {zh:{}, en:{}}
};
const App = vm.runInNewContext(html.slice(appStart, appEnd + 3) + '\nApp;', sandbox);
let voiceRefreshes = 0;
App.initVoicePicker = () => { voiceRefreshes++; };

assert.strictEqual(typeof App.toggleReadingSettings, 'function', '朗读设置按钮所需方法必须存在');
App.toggleReadingSettings();
assert.strictEqual(body.style.display, 'block', '第一次点击应展开');
assert.strictEqual(arrow.textContent, '▾');
assert.strictEqual(card.classList.contains('card-collapsed'), false);
assert.strictEqual(voiceRefreshes, 1, '展开时应刷新语音列表');

App.toggleReadingSettings();
assert.strictEqual(body.style.display, 'none', '第二次点击应收起');
assert.strictEqual(arrow.textContent, '▸');
assert.strictEqual(card.classList.contains('card-collapsed'), true);
assert.strictEqual(voiceRefreshes, 1, '收起时不需要重复刷新语音');

App.toggleReadingSettings();
assert.strictEqual(body.style.display, 'block');
assert.strictEqual(voiceRefreshes, 2, '再次展开应重新刷新语音');

delete nodes['reading-settings-body'];
assert.doesNotThrow(() => App.toggleReadingSettings(), '节点缺失时不能影响页面其他功能');

console.log('reading settings toggle tests passed');
