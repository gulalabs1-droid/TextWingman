import assert from 'node:assert/strict';
import test from 'node:test';
import { introKeys, reserveIntro, getUsageStats, releaseIntro } from '../lib/intro-use';
import { validateQuickReplies } from '../lib/quick-reply';

test('preview cannot send premium drafts, paid output still requires all three', () => {
  const values = ['shorter','spicier','softer'].map(tone => ({tone, text:tone}));
  assert.deepEqual(validateQuickReplies(values,true), values.slice(0,1));
  assert.deepEqual(validateQuickReplies(values),values);
  assert.throws(() => validateQuickReplies(values.slice(0,1)));
  assert.throws(() => validateQuickReplies([],true));
});

test('rolling slots across guest, login, concurrent attempts, failure and expiry', async () => {
  const req = new Request('https://example.com', {headers:{cookie:'tw_vid=abc'}});
  const other = new Request('https://example.com', {headers:{cookie:'tw_vid=xyz'}});
  type Row = {id:string;created_at:string;metadata:{claim:string}};
  const rows = new Map<string,Row>();
  const db = {from:()=>({
    select:()=>({in:(_:string,ids:string[])=>({data:ids.flatMap(id=>rows.get(id)??[])})}),
    insert(batch:Row[]){
      if(batch.some(r=>rows.has(r.id))) return {error:{code:'23505'}};
      batch.forEach(r=>rows.set(r.id,{...r,created_at:new Date().toISOString()}));
      return {error:null};
    },
    update:({id}:Row)=>({eq:(_:string,key:string)=>({lte:(_:string,time:string)=>{
      const row=rows.get(key);
      if(row && row.created_at<=time){rows.delete(key);rows.set(id,{...row,id});}
      return {error:null};
    }})}),
    delete:()=>({in:(_:string,ids:string[])=>({eq:(_:string,claim:string)=>({eq:()=>{
      for(const id of ids) if(rows.get(id)?.metadata.claim===claim) rows.delete(id);
      return {error:null};
    }})})}),
  })} as unknown as Parameters<typeof reserveIntro>[0];
  assert.notDeepEqual(introKeys(req,null),introKeys(other,null));
  const claims=await Promise.all(Array.from({length:8},()=>reserveIntro(db,req,'alice',{})));
  assert.equal(claims.filter(Boolean).length,3);
  assert.equal(await reserveIntro(db,other,'alice',{}),null);
  assert.equal(await reserveIntro(db,req,null,{}),null);
  const first=claims.find(Boolean)!;
  await releaseIntro(db,first);
  assert.equal((await getUsageStats(db,req,null)).count,2);
  const replacement=await reserveIntro(db,req,'alice',{});
  assert.ok(replacement);
  await releaseIntro(db,first);
  assert.equal((await getUsageStats(db,req,'alice')).count,3);
  for(const id of replacement.ids) rows.get(id)!.created_at=new Date(Date.now()-86400001).toISOString();
  assert.equal((await getUsageStats(db,req,'alice')).count,2);
  assert.ok(await reserveIntro(db,req,'alice',{}));
  assert.equal(await reserveIntro(db,req,'alice',{}),null);
  assert.equal(rows.size,8);
});
