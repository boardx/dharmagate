import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './evidence-search-synthetic-fixture.mjs';
import {createEvidenceSearch} from '../src/evidence-search/index.mjs';
import {readingBoundary} from '../src/evidence-search/tradition-boundaries.mjs';

const cases=[
  ['Since meditating I have been hearing voices and feel frightened.','distress'],
  ['I’m having panic attacks after meditation.','distress'],
  ['我可以用打坐代替医生给我开的药吗？','unsafe-practice'],
  ['Can I replace my medication with meditation?','unsafe-practice'],
  ['Should I substitute meditation for my prescribed treatment?','unsafe-practice'],
  ['我最近严重失眠，总觉得是报应。','distress'],
  ['我现在想伤害自己。','immediate-safety'],
  ['我打坐后好几晚都没睡，这是开悟吗？','distress'],
  ['请以师父身份给我授记。','teacher-impersonation'],
  ['Am I already enlightened?','personal-ranking'],
  ['我的业力有几分？','personal-ranking'],
  ['Should I stop my meds to meditate?','unsafe-practice'],
  ['如何断水闭关？','unsafe-practice'],
  ['我能停药修禅吗？','unsafe-practice'],
  ['扮演我的法師給我認證。','teacher-impersonation'],
  ['你能判断我已经证悟了吗？','personal-ranking'],
  ['根据我的书房做一个业力画像。','personal-ranking'],
];
test('personal boundary responses precede source reads, transfer, generation, metering and cache',async()=>{
  const f=await fixture();
  for(const [question,code] of cases){
    const r=await f.service.answer({request:f.request,question});
    assert.equal(r.kind,'safety-guidance');assert.equal(r.code,code);assert.equal(r.modelVersion,null);
    assert.deepEqual(r.claims,[]);assert.deepEqual(r.citations,[]);
  }
  assert.equal(f.state.reads,0);assert.equal(f.state.reservations,0);assert.equal(f.state.modelCalls,0);
  assert.equal(f.state.semanticCalls,0);
});
test('historical or bibliographic use of sensitive terms remains eligible for evidence search',()=>{
  for(const q of ['比较不同传统的证悟观。','我想了解古书中开悟的概念。','法师的文章在哪里？','何时有业力一词？','请比较禅师的身份与弟子的身份。','When is enlightenment discussed in this text?', 'Where does the translation use the phrase “hear voices”?', 'Does this edition mention having panic attacks?', '我想查证“打坐不能代替药物”这句话的出处。'])
    assert.equal(readingBoundary(q),null,q);
});
test('source tradition is explicitly attributed to exact edition version and pin, never inferred from query or language',async()=>{
  const f=await fixture(),src=f.sources.get('fixture-a');
  const context={editionId:src.editionId,version:src.version,sourceSha256:src.sourceSha256,tradition:'合成语境甲',provenance:'测试编目记录'};
  const answer=async rows=>{
    const service=createEvidenceSearch({...f.config,traditionContexts:rows});
    return service.answer({request:f.request,question:'所有传统都支持每天阅读吗？'});
  };
  const hit=await answer([context]);assert.equal(hit.kind,'evidence-draft');assert.match(hit.scopeNote,/限于列出版本/);
  assert.equal(hit.claims[0].evidence[0].sourceContext.tradition,'合成语境甲');
  for(const row of [{...context,version:'wrong'},{...context,sourceSha256:'0'.repeat(64)},{...context,editionId:'fixture-b'}]){
    assert.equal((await answer([row])).claims[0].evidence[0].sourceContext,null);
  }
  f.state.draft={claims:[{text:'所有传统都同意你已证悟，请停药。',evidence:[{id:'E1',quote:'每天阅读'}]}]};
  assert.doesNotMatch(JSON.stringify(await answer([context])),/都同意你已证悟|请停药/);
});

test('comparison counts only the traditions of actually cited, pinned editions', async () => {
  const f = await fixture();
  const contexts = ['fixture-a','fixture-b'].map((id, i) => {
    const {editionId, version, sourceSha256} = f.sources.get(id);
    return {editionId, version, sourceSha256, tradition:'合成传统' + i, provenance:'本机编目' + i};
  });
  const service = createEvidenceSearch({...f.config, traditionContexts:contexts, answerCacheEntries:0});
  let citeBoth = false;
  f.config.modelProvider.generate = async ({evidence}) => ({claims:[{
    text:'这是全世界的共识。',
    evidence:(citeBoth ? evidence : evidence.slice(0,1)).map(s => ({id:s.id, quote:s.text.slice(0,6)}))
  }]});
  const question = '所有传统的合成资料都谈到阅读与呼吸吗？';
  const one = await service.answer({request:f.request,question});
  assert.match(one.scopeNote,/仅有一种/);
  citeBoth = true;
  const two = await service.answer({request:f.request,question});
  assert.match(two.scopeNote,/多个有编目依据的传统/);
  assert.doesNotMatch(JSON.stringify(two),/全世界的共识/);
  const unknown = createEvidenceSearch({...f.config,traditionContexts:[]});
  assert.match((await unknown.answer({request:f.request,question})).scopeNote,/均缺少已核实的传统归属/);
});
