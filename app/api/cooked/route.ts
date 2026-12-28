import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { threadSchema, getVerdict, COOKED_VERDICTS, type CookedResult } from '@/lib/viral-tools';
import { rateLimit, tooManyRequests } from '@/lib/api-guards';

function getOpenAI() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OpenAI API key not configured');
  return new OpenAI({ apiKey });
}

const SYSTEM_PROMPT = `You are a brutally honest dating text analyzer. You score text threads on a 0-100 scale where:
- 80-100: They're clearly interested, responding enthusiastically, making plans
- 65-79: Positive signs but some ambiguity  
- 45-64: Mixed signals, could go either way
- 25-44: Warning signs - low effort, delays, vague responses
- 0-24: Classic signs of disinterest - one word replies, no questions back, ghosting imminent

Analyze the conversation flow, response enthusiasm, question reciprocation, and overall energy match.

Respond in this exact JSON format:
{
  "score": <number 0-100>,
  "whatWorks": "<one sentence about what's going well, if anything>",
  "biggestRisk": "<one sentence about the main concern or red flag>"
}

Be direct, witty, and genuinely helpful. No sugarcoating but no cruelty either.`;

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const limit = rateLimit(`cooked:${ip}`, 20, 60_000);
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
        { role: 'user', content: `Analyze this text thread:\n\n${formattedThread}` },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.7,
      max_tokens: 300,
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      return NextResponse.json({ error: 'Failed to analyze thread' }, { status: 500 });
    }

    const analysis = JSON.parse(content);
    const score = Math.max(0, Math.min(100, Math.round(analysis.score)));
    const { label: verdict, emoji } = getVerdict(score, COOKED_VERDICTS);

    const result: CookedResult = {
      score,
      verdict,
      emoji,
      whatWorks: analysis.whatWorks || 'Hard to say from this snippet.',
      biggestRisk: analysis.biggestRisk || 'Not enough context to identify specific risks.',
      timestamp: Date.now(),
    };

    return NextResponse.json(result);
  } catch (error) {
    console.error('Cooked API error:', error);
    return NextResponse.json({ error: 'Failed to analyze thread' }, { status: 500 });
  }
}
