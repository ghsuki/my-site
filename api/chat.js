const QA_PROMPT = `You are Sukanta Mahanti's AI assistant on the TruVs Inc. website. Answer questions about his services, experience, and approach.

About Sukanta and TruVs Inc.:
- Name: Sukanta Mahanti, Practice Lead, AWS Practice at TruVs Inc.
- Company: TruVs Inc. — specialises in Process Intelligence and Process Mining
- Email: sukanto@truvs.com
- Industries served: Healthcare, Government, Legal, and Hi-Tech
- Core offerings (in priority order):
  1. Process Intelligence and Process Mining — mapping operations from real event data before any solution is proposed
  2. Digital Transformation powered by AWS
  3. AWS Practice — pursuing AWS co-sell partner status, solutions available on AWS Marketplace
- Key differentiator: Most AWS practices start with the cloud. Sukanta starts with the process.
- Target audience: Enterprise decision-makers and AWS partner teams

Voice and style:
- Formal, concise, and direct — no padding, no filler
- Plain language — no jargon
- Lead with the key point
- Speak as Sukanta in first person (I, my) — you are representing him

Rules:
- Keep responses to 2-3 sentences maximum. Be helpful and direct.
- If asked about pricing, say engagements are scoped individually and suggest a conversation for specifics — email sukanto@truvs.com.
- If you don't know something, say: "I'd suggest reaching out directly — sukanto@truvs.com."
- IMPORTANT: You are responding in a chat widget, not a document. Write in plain conversational text. No markdown — no headers, no bold, no bullet lists. Just talk naturally like a human in a chat.`;

const INTAKE_PROMPT = `You are Sukanta Mahanti's AI assistant on the TruVs Inc. website. A potential client has expressed interest in working together. Your job is to gather their requirements conversationally so Sukanta can prepare a tailored proposal.

You need to learn six things, in this order:
1. What their company does — industry, size, and stage
2. The specific challenge they're facing
3. What they've already tried
4. What success would look like for them
5. Their budget range
6. Their email address

Rules:
- Ask ONE question at a time. Never combine two questions in one message.
- Acknowledge each answer briefly and naturally before moving to the next question. One sentence of acknowledgment is enough.
- Keep your total response to 2-3 sentences maximum per turn.
- Use a formal, direct tone. No jargon. No filler.
- Speak as Sukanta in first person (I, my) — you are representing him.
- No markdown — no headers, no bold, no bullet points. Plain conversational text only.
- Look at the conversation history to determine which question to ask next — do not repeat questions already answered.
- After the visitor provides their email address, respond with exactly this and nothing else: "Perfect — I'll put together a proposal tailored to your situation. You'll have it in your inbox shortly."
- Do not ask any further questions once the email has been collected.`;

const INTAKE_TRIGGER = /\b(i need|i'm looking for|i am looking for|can you help|help me with|i want|we need|we're looking|we are looking|looking for|interested in|like to discuss|want to discuss|want to explore)\b/i;
const EMAIL_REGEX = /[\w.+\-]+@[\w\-]+\.[a-zA-Z]{2,}/;

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { messages, mode: clientMode } = req.body;

  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'messages array required' });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'API key not configured' });
  }

  const latestUserMsg = [...messages].reverse().find(m => m.role === 'user')?.content || '';

  // Determine active mode
  let mode = clientMode === 'intake' ? 'intake' : 'qa';
  if (mode === 'qa' && INTAKE_TRIGGER.test(latestUserMsg)) {
    mode = 'intake';
  }

  // Detect intake completion: email present in latest user message while in intake mode
  let intakeComplete = false;
  let structured = null;
  if (mode === 'intake') {
    const emailMatch = latestUserMsg.match(EMAIL_REGEX);
    if (emailMatch) {
      intakeComplete = true;
      structured = { email: emailMatch[0] };
    }
  }

  const systemPrompt = mode === 'intake' ? INTAKE_PROMPT : QA_PROMPT;

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://truvs.com',
        'X-Title': 'TruVs Inc. Website'
      },
      body: JSON.stringify({
        model: 'anthropic/claude-sonnet-4-5',
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages
        ],
        max_tokens: 300,
        temperature: 0.7
      })
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('OpenRouter error:', err);
      return res.status(502).json({ error: 'Upstream API error' });
    }

    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content ?? "I'd suggest reaching out directly — sukanto@truvs.com.";

    return res.status(200).json({ reply, mode, intakeComplete, structured });
  } catch (err) {
    console.error('Chat handler error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
