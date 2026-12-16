import assert from 'node:assert/strict';
import test from 'node:test';
import { introKeys, reserveIntro, introUsed, releaseIntro } from '../lib/intro-use';
import { validateQuickReplies } from '../lib/quick-reply';

test('preview cannot send premium drafts, paid output still requires all three', () => {
  const values = ['shorter','spicier','softer'].map(tone => ({tone, text:tone}));
  assert.deepEqual(validateQuickReplies(values,true), values.slice(0,1));
  assert.deepEqual(validateQuickReplies(values),values);
  assert.throws(() => validateQuickReplies(values.slice(0,1)));
  assert.throws(() => validateQuickReplies([],true));
});

test('one atomic claim across Coach, guest, login and retries', async () => {
  const req = new Request('https://example.com', {headers:{cookie:'tw_vid=abc'}});
  const other = new Request('https://example.com', {headers:{cookie:'tw_vid=xyz'}});
  const ids = new Set<string>();
  const db = { from: () => ({
    insert(rows: {id:string}[]) {
      if (rows.some(row => ids.has(row.id))) return {error:{code:'23505'}};
      rows.forEach(row => ids.add(row.id));
      return {error:null};
    },
    select: () => ({in: (_: string, keys:string[]) => ({limit: () => ({data:keys.filter(k=>ids.has(k))})})}),
    delete: () => ({in: (_:string,keys:string[])=>({eq:()=>{keys.forEach(k=>ids.delete(k));return {error:null}}})}),
  }) } as unknown as Parameters<typeof reserveIntro>[0];
  assert.notDeepEqual(introKeys(req,null),introKeys(other,null));
  const claims = await Promise.all([reserveIntro(db,req,null,{}),reserveIntro(db,req,'alice',{})]);
  assert.equal(claims.filter(Boolean).length,1);
  assert.equal(await introUsed(db,req,'alice'),true);
  await releaseIntro(db,req,null);
  assert.ok(await reserveIntro(db,req,'alice',{}));
  assert.equal(await reserveIntro(db,other,'alice',{}),null);
  assert.equal(await reserveIntro(db,req,null,{}),null);
  assert.ok(await reserveIntro(db,other,'bob',{}));
});
