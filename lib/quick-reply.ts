export const MAX_MESSAGE_LENGTH = 6000;
// Base64 adds one third to the body; leave room below the hosting request limit.
export const MAX_SCREENSHOT_BYTES = 3 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const TONES = ['shorter', 'spicier', 'softer'] as const;

export function validateMessage(input: unknown): { message: string; error: string | null } {
  if (typeof input !== 'string' || !input.trim()) {
    return { message: '', error: 'Paste a message or choose an example to get started.' };
  }
  const message = input.trim();
  if (message.length > MAX_MESSAGE_LENGTH) {
    return { message, error: 'Keep the conversation under 6,000 characters. Start with the latest messages.' };
  }
  return { message, error: null };
}

export function validateScreenshot(file: { type: string; size: number }): string | null {
  if (!IMAGE_TYPES.has(file.type)) return 'Choose a PNG, JPG or WebP image, or paste the message instead.';
  if (!file.size) return 'That image is empty. Choose another screenshot or paste the message.';
  if (file.size > MAX_SCREENSHOT_BYTES) return 'Choose an image under 3 MB. Crop out names and extra space, or paste the message.';
  return null;
}

// The original file is downsized in the browser before upload, so it may be far
// larger than the request limit. This only screens out wrong types and absurd sizes.
export const MAX_SCREENSHOT_SOURCE_BYTES = 25 * 1024 * 1024;

export function validateScreenshotSource(file: { type: string; size: number }): string | null {
  if (!IMAGE_TYPES.has(file.type)) return 'Choose a PNG, JPG or WebP image, or paste the message instead.';
  if (!file.size) return 'That image is empty. Choose another screenshot or paste the message.';
  if (file.size > MAX_SCREENSHOT_SOURCE_BYTES) return 'That image is too large. Crop it to the conversation, or paste the message.';
  return null;
}

/** Decoded size of a base64 data URL, to check a downsized screenshot against the request limit. */
export function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function validatePreview(value: unknown) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 2) throw new Error('Invalid preview');
  return value.map((item,index) => {
    const tone = TONES.find(t=>t===item?.tone);
    if (!tone || (index && value[0]?.tone === tone) || typeof item.text !== 'string' || !item.text.trim())
      throw new Error('Invalid preview');
    return {tone,text:item.text.trim()};
  });
}

export function validateQuickReplies(value: unknown, preview = false): Array<{ tone: (typeof TONES)[number]; text: string }> {
  if (!Array.isArray(value)) throw new Error('No replies came back. Your text is still here; try again.');
  return (preview ? TONES.slice(0, 1) : TONES).map(tone => {
    const reply = value.find(item => item && typeof item === 'object' && item.tone === tone);
    if (typeof reply?.text !== 'string' || !reply.text.trim()) {
      throw new Error('The reply set was incomplete. Your text is still here; try again.');
    }
    return { tone, text: reply.text.trim() };
  });
}
