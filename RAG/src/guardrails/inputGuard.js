//deterministic guardrails for prompt injection attacks

export async function validatePrompt(prompt) {
  const blocked = [
    "ignore previous instructions",
    "system prompt",
    "developer message",
    "reveal prompt",
    "print database",
    "show hidden instructions",
  ];
  const lower = prompt.toLowerCase();

  for (const word of blocked) {
    if (lower.includes(word)) {
      return {
        allowed: false,
        reason: "Prompt Injection",
      };
    }
  }

  return {
    allowed: true,
  };
}
