import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import type { rankedReplies } from './preview-choice';

export const previewCookie = 'tw_reply_preview';
export const lifetime = 86400;
type Envelope = { id:string; owner:string|null; drafts:ReturnType<typeof rankedReplies>; count:number; until:number };
function key(secret:string) {
  return Buffer.from(hkdfSync('sha256',secret,'textwingman','preview-v1',32));
}
export function seal(data:Envelope, secret:string) {
  const nonce=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key(secret),nonce);
  const bytes=Buffer.concat([nonce,cipher.update(JSON.stringify(data)),cipher.final(),cipher.getAuthTag()]);
  return bytes.length < 2800 ? bytes.toString('base64url') : null;
}
export function unseal(value:string,secret:string,owner:string|null,now=Date.now()):Envelope|null {
  try {
    const bytes=Buffer.from(value,'base64url');
    const cipher=createDecipheriv('aes-256-gcm',key(secret),bytes.subarray(0,12));
    cipher.setAuthTag(bytes.subarray(-16));
    const data=JSON.parse(Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString());
    return data.until>now && (!data.owner || owner===data.owner) ? data : null;
  } catch { return null; }
}
