// Only carry a draft across a client-side navigation. Never put messages in URLs.
let draft = '';
let expires = 0;
export function stageDraft(text: string) {
  draft = text;
  expires = Date.now() + 60000;
  setTimeout(() => { if (Date.now() >= expires) draft = ''; }, 60001);
}
export function takeDraft() {
  const value = Date.now() < expires ? draft : '';
  draft = '';
  return value;
}
