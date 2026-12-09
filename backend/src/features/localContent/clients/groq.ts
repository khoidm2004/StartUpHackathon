import { readVendorError } from "./httpError.js";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

function groqKey(): string {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY missing");
  return key;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

async function chatOnce(
  model: string,
  prompt: string,
  jsonMode: boolean,
): Promise<{ content: string }> {
  const body: Record<string, unknown> = {
    model,
    messages: [{ role: "user", content: prompt }],
    reasoning_effort: "medium",
  };
  if (jsonMode) body.response_format = { type: "json_object" };

  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${groqKey()}`,
    },
    body: JSON.stringify(body),
  });

  if (res.status === 429 || res.status === 500) {
    await sleep(20_000);
    const retry = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${groqKey()}`,
      },
      body: JSON.stringify(body),
    });
    if (!retry.ok) throw await readVendorError("groq", retry);
    const data = (await retry.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return { content: data.choices?.[0]?.message?.content ?? "" };
  }

  if (!res.ok) throw await readVendorError("groq", res);

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return { content: data.choices?.[0]?.message?.content ?? "" };
}

export async function chatJson(model: string, prompt: string): Promise<unknown> {
  const { content } = await chatOnce(model, prompt, true);
  try {
    return JSON.parse(content);
  } catch {
    throw new Error(`groq json parse failed: ${content.slice(0, 300)}`);
  }
}

export async function chatText(model: string, prompt: string): Promise<string> {
  const { content } = await chatOnce(model, prompt, false);
  return content;
}
