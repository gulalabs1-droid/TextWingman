import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { threadSchema, getVerdict, DRY_TEXT_VERDICTS, type DryTextResult, type TextFlag } from '@/lib/viral-tools';
import { rateLimit, tooManyRequests } from '@/lib/api-guards';

function getOpenAI() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OpenAI API key not configured');
  return new OpenAI({ apiKey });
}

const SYSTEM_PROMPT = `You are a dating text analyzer specializing in detecting interest levels and red/green flags.

Score text threads on a 0-100 "Interest/Effort" scale:
- 80-100: High interest - enthusiastic replies, asking questions, making plans
- 60-79: Cautiously warm - interested but holding back
- 40-59: Mixed signals - inconsistent effort or unclear intent
- 20-39: Low effort - short replies, no questions, slow responses implied
- 0-19: Sahara dry - one word replies, "lol", "k", clear disinterest

Identify 2-3 specific flags (green for good signs, red for warning signs, yellow for mixed/unclear).

Respond in this exact JSON format:
{
  "score": <number 0-100>,
  "flags": [
    {"type": "green"|"red"|"yellow", "label": "<2-4 word label>", "detail": "<one short sentence>"},
    {"type": "green"|"red"|"yellow", "label": "<2-4 word label>", "detail": "<one short sentence>"}
  ],
  "summary": "<one sentence overall assessment>"
}

Be specific about what you see in the actual messages. No generic advice.`;

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const limit = rateLimit(`dry-text:${ip}`, 20, 60_000);
    if (!limit.ok) return tooManyRequests(limit.retryAfter);

    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const parsed = threadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ 
        error: 'Invalid thread format. Need 2-6 messages with role (them/you) and text.' 
      }, { status: 400 });
    }

    const { messages } = parsed.data;
    const formattedThread = messages
      .map(m => `${m.role === 'them' ? 'Them' : 'You'}: ${m.text}`)
      .join('\n');

    const openai = getOpenAI();
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `Analyze this text thread for interest level and flags:\n\n${formattedThread}` },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.7,
      max_tokens: 400,
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      return NextResponse.json({ error: 'Failed to analyze thread' }, { status: 500 });
    }

    const analysis = JSON.parse(content);
    const score = Math.max(0, Math.min(100, Math.round(analysis.score)));
    const { label: verdict, emoji } = getVerdict(score, DRY_TEXT_VERDICTS);

    const flags: TextFlag[] = (analysis.flags || []).slice(0, 3).map((f: { type?: string; label?: string; detail?: string }) => ({
      type: ['green', 'red', 'yellow'].includes(f.type || '') ? f.type as 'green' | 'red' | 'yellow' : 'yellow',
      label: String(f.label || 'Signal').slice(0, 50),
      detail: String(f.detail || '').slice(0, 150),
    }));

    const result: DryTextResult = {
      score,
      verdict,
      emoji,
      flags,
      summary: String(analysis.summary || 'Analysis complete.').slice(0, 200),
      timestamp: Date.now(),
    };

    return NextResponse.json(result);
  } catch (error) {
    console.error('Dry Text API error:', error);
    return NextResponse.json({ error: 'Failed to analyze thread' }, { status: 500 });
  }
}
