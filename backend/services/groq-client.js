const { createHash } = require("node:crypto");
let nextKey = 0;
// Paid plans accept far more per minute than the free one, so its size is a setting.
function contextBytes() {
  const value = Number(process.env.GROQ_CONTEXT_BYTES);
  return Number.isFinite(value) && value > 0 ? Math.min(200000, Math.max(20000, value)) : 0;
}

async function groqRequest(path, { headers = {}, body, signal }) {
  const keys = [
    ...new Set(
      (process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY || "")
        .split(/[\s,]+/)
        .filter(Boolean),
    ),
  ];
  if (!keys.length) {
    const error = new Error(
      "AI generation is not configured for this environment.",
    );
    error.status = 503;
    throw error;
  }
  const start = nextKey++ % keys.length;
  const timeout = AbortSignal.timeout(45000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  for (let attempt = 0; attempt < keys.length; attempt++) {
    const response = await fetch(`https://api.groq.com/openai/v1/${path}`, {
      method: "POST",
      signal: requestSignal,
      headers: {
        ...headers,
        Authorization: `Bearer ${keys[(start + attempt) % keys.length]}`,
      },
      body,
    });
    if (!response.ok) {
      const details = await response.clone().json().catch(() => null);
      const keyFingerprint = createHash("sha256").update(keys[(start + attempt) % keys.length]).digest("hex").slice(0, 12);
      console.warn("Groq request failed", {
        keyFingerprint, status: response.status,
        code: /^[a-zA-Z0-9_-]{1,80}$/.test(details?.error?.code || "") ? details.error.code : null,
        retryAfter: response.headers.get("retry-after"),
        remainingRequests: response.headers.get("x-ratelimit-remaining-requests"),
        remainingTokens: response.headers.get("x-ratelimit-remaining-tokens"),
        requestId: response.headers.get("x-request-id"),
      });
    }
    if (
      [401, 429, 500, 502, 503, 504].includes(response.status) &&
      attempt + 1 < keys.length
    ) {
      await response.body?.cancel();
      continue;
    }
    if (!response.ok) {
      if (response.status === 400) {
        const details = await response.json().catch(() => null);
        if (details?.error?.code === "json_validate_failed") {
          const error = new Error("Groq could not produce the required structured response. Try the assessment again.");
          error.status = 502;
          error.code = "json_validate_failed";
          throw error;
        }
      }
      const guidance = {
        400: "Groq rejected the AI request. Check the model and request limits.",
        401: "Groq rejected the API key. Update the backend AI credentials.",
        403: "Groq denied access to this model. Check the account permissions.",
        413: "The repository context exceeded Groq’s request limit. Narrow the issue to a smaller component.",
        429: "Groq’s rate limit was reached. Wait a minute before assessing again.",
      };
      const requestId = response.headers.get("x-request-id");
      const reference = requestId && /^[a-zA-Z0-9_-]{1,100}$/.test(requestId) ? ` Request: ${requestId}.` : "";
      if (!response.bodyUsed) await response.body?.cancel();
      const error = new Error(`${guidance[response.status] || "Groq is temporarily unavailable. Try again shortly."} (HTTP ${response.status}).${reference}`);
      error.status = 502;
      if (response.status === 413) error.code = "too_large";
      if (response.status === 429) {
        const delay = Number(response.headers.get("retry-after")) || 60;
        error.retryAfterMs = Math.min(3600, Math.max(1, delay)) * 1000;
      }
      throw error;
    }
    return response.json();
  }
}

function matchesSchema(value, schema) {
  const type = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
  if (!(Array.isArray(schema.type) ? schema.type : [schema.type]).includes(type)) return false;
  if (schema.enum && !schema.enum.includes(value)) return false;
  if (type === "array") return value.every(item => matchesSchema(item, schema.items));
  if (type === "object") return (schema.required || []).every(key => Object.hasOwn(value, key))
    && Object.entries(value).every(([key, item]) => schema.properties?.[key] ? matchesSchema(item, schema.properties[key]) : schema.additionalProperties !== false);
  return true;
}
async function groqJson({ messages, maxTokens = 4096, signal, schema, onRetry, model = process.env.GROQ_MODEL || "qwen/qwen3.8-27b" }) {
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 8192 || Buffer.byteLength(JSON.stringify(messages), "utf8") > Math.max(64000, contextBytes())) {
    throw Object.assign(new Error("This AI request exceeds the supported context or output budget. Narrow the request."), { status: 422 });
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await groqRequest("chat/completions", {
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          ...(schema ? { temperature: 0, ...(model === "qwen/qwen3.8-27b" ? { reasoning_effort: "none" } : {}) } : {}),
          max_completion_tokens: Math.min(8192, maxTokens * (attempt + 1)),
          response_format: schema ? { type: "json_schema", json_schema: { name: "response", strict: true, schema } } : { type: "json_object" },
          messages: attempt ? [...messages, { role: "user", content: "The previous response was incomplete or failed JSON validation. Return a concise JSON object matching the required schema exactly. Include every required field, no markdown or extra fields. Use short exact replacements for code edits." }] : messages,
        }),
      });
      const choice = result.choices?.[0];
      if (choice?.finish_reason === "length") throw Object.assign(new Error("The AI response exceeded its output budget. Narrow the issue and retry."), { status: 502, code: "output_limit" });
      let value;
      try { value = JSON.parse(choice?.message?.content); }
      catch { throw Object.assign(new Error("The AI response was invalid. Please try again."), { code: "json_validate_failed" }); }
      if (schema && !matchesSchema(value, schema)) throw Object.assign(new Error("The AI response was invalid. Please try again."), { code: "json_validate_failed" });
      return value;
    } catch (error) {
      if (attempt || !["json_validate_failed", "output_limit"].includes(error.code)) throw error;
      await onRetry?.("AI output was incomplete or malformed. Retrying once with correction instructions and a larger output budget.");
    }
  }
}
module.exports = { contextBytes, groqJson, groqRequest };
