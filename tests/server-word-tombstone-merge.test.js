// 服务端（Worker）词库合并回归：词级墓碑不能被折叠，且旧副本的已删词不能复活
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert');
const {pathToFileURL}=require('url');
(async()=>{
  const src=fs.readFileSync(path.join(__dirname,'..','worker.js'),'utf8')+'\nexport { mergeBankStoresService };\n';
  const tmp=path.join(os.tmpdir(),'dictation-worker-merge-'+process.pid+'.mjs');
  fs.writeFileSync(tmp,src);
  try{
    const {mergeBankStoresService}=await import(pathToFileURL(tmp).href);
    const now=Date.now();
    const words=['一','二','三','四','五','六','七','八','九','十'];
    const oldStore={version:2,catalogVersions:{},deleted:[],zh:[{id:'bank_x',name:'测试库',source:'custom',updatedAt:now,other:[],lessons:[{id:'lesson_1',name:'第1课',updatedAt:now,words:words.map(t=>({text:t,hint:''}))}]}],en:[]};
    const removed=['八','九','十'];
    const newWords=words.filter(t=>!removed.includes(t));
    const incoming={version:2,catalogVersions:{},deleted:removed.map(t=>({lang:'zh',bankId:'bank_x',lessonId:'lesson_1',text:t,ts:now})),
      zh:[{id:'bank_x',name:'测试库',source:'custom',updatedAt:now,other:[],lessons:[{id:'lesson_1',name:'第1课',updatedAt:now,words:newWords.map(t=>({text:t,hint:''}))}]}],en:[]};
    const pick=m=>m.zh[0].lessons[0].words.map(w=>w.text);
    const m1=mergeBankStoresService(oldStore,incoming);
    assert.strictEqual(pick(m1).length,7,'第一次合并应为 7 词');
    assert.strictEqual(m1.deleted.filter(d=>d.bankId&&d.text).length,3,'第一次合并应保留 3 条词级墓碑');
    const m2=mergeBankStoresService(m1,oldStore);
    assert.strictEqual(pick(m2).length,7,'旧副本再次提交后仍应为 7 词');
    assert.strictEqual(m2.deleted.filter(d=>d.bankId&&d.text).length,3,'二次合并仍应保留 3 条词级墓碑');
    for(const t of removed)assert.ok(!pick(m2).includes(t),'被删词不应复活: '+t);
    console.log('服务端词级墓碑合并 PASS');

    // 本地重新添加会清除本地墓碑，但服务端 m1 仍留有旧墓碑；词级 updatedAt 必须让显式恢复生效
    const restored=JSON.parse(JSON.stringify(incoming));
    restored.deleted=restored.deleted.filter(d=>d.text!=='八');
    restored.zh[0].updatedAt=now+1000;
    restored.zh[0].lessons[0].updatedAt=now+1000;
    restored.zh[0].lessons[0].words.push({text:'八',hint:'',updatedAt:now+1000});
    const m3=mergeBankStoresService(m1,restored);
    assert.strictEqual(pick(m3).length,8,'服务端旧墓碑不应过滤重新录入的词');
    assert.ok(pick(m3).includes('八'),'重新录入的词应恢复');
    assert.ok(!m3.deleted.some(d=>d.text==='八'),'恢复后应移除该词旧墓碑');
    assert.strictEqual(m3.deleted.filter(d=>d.bankId&&d.text).length,2,'其余两个墓碑仍应保留');
    const m4=mergeBankStoresService(m3,oldStore);
    assert.strictEqual(pick(m4).length,8,'旧副本再次提交也不应删掉恢复词');

    // 只有课文时间变新、词本身没有重新写入时，不允许已删词复活
    const unrelated=JSON.parse(JSON.stringify(incoming));
    unrelated.zh[0].updatedAt=now+2000;
    unrelated.zh[0].lessons[0].updatedAt=now+2000;
    const m5=mergeBankStoresService(oldStore,unrelated);
    assert.strictEqual(pick(m5).length,7,'无关编辑不得复活已删词');
    console.log('服务端重新录入与旧墓碑合并 PASS');
  }finally{try{fs.unlinkSync(tmp);}catch(e){}}
})().catch(e=>{console.error(e);process.exit(1);});
