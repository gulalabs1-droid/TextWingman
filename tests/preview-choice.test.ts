import test from 'node:test';
import assert from 'node:assert/strict';
import { rankedReplies, opening, goalFor } from '../lib/preview-choice';
import { seal,unseal } from '../lib/preview-envelope';
import { validatePreview } from '../lib/quick-reply';

const family = "hey kid. it's dad. i know it's been a long time. i don't expect anything. i just wanted to say i think about you every day.";
const drafts = [{tone:'shorter',text:'i need a little time.'},{tone:'spicier',text:'can we start with texts?'},{tone:'softer',text:'hey dad. i didn’t know you thought about me every day. i need a little time.'}];
test('uncertainty gets a direct answer before a defensive question or bare yes',()=>{
  const options = [
    {tone:'shorter',text:'yeah.'},
    {tone:'spicier',text:'why would you think that?'},
    {tone:'softer',text:'i did, i just got nervous'},
  ];
  assert.equal(rankedReplies(options,"i had fun but i couldn’t tell if you did",'crush')[0].tone,'softer');
});

test('family warmth, intent and refusals take priority over brevity',()=>{
  for (const goal of ['time','reconnect',undefined] as const)
    assert.equal(rankedReplies(drafts,family,'family',goal)[0].tone,'softer');
  assert.equal(rankedReplies(drafts,family,'family','distance')[0].tone,'shorter');
  assert.equal(rankedReplies(drafts,'please leave me alone','family','reconnect')[0].tone,'shorter');
  assert.equal(goalFor('constructor'),undefined);
  assert.equal(rankedReplies([...drafts.slice(0,2),{tone:'softer',text:'Hey Dad. Thanks for reaching out.'}],family,'family')[0].tone,'shorter');
});
test('first choice avoids unwanted commitments and generic acknowledgment',()=>{
  assert.equal(rankedReplies([...drafts.slice(0,2),{tone:'softer',text:'hey dad. thanks.'}],family,'family')[0].tone,'shorter');
  assert.equal(rankedReplies([...drafts.slice(0,2),{tone:'softer',text:"i'll call tomorrow"}],family,'family','time')[0].tone,'shorter');
});
test('teasers omit at least two words and preview preserves ranking',()=>{
  assert.equal(opening('no thanks'),null);
  assert.equal(opening('can we start with texts?'),'can we start…');
  assert.deepEqual(validatePreview([drafts[2]]),[drafts[2]]);
  assert.throws(()=>validatePreview([drafts[2],drafts[2]]));
});
test('original drafts are private, account scoped and expire',()=>{
  const data={id:'sample',owner:'one',count:1,until:100,drafts:rankedReplies(drafts,family,'family')};
  const token=seal(data,'fixture')!;
  assert.deepEqual(unseal(token,'fixture','one',99),data);
  assert.equal(unseal(token,'fixture','two',99),null);
  assert.equal(unseal(token,'fixture','one',100),null);
  assert.equal(unseal(token,'wrong','one',99),null);
});
