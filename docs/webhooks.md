# outgoing webhooks

as project owner, add a public https endpoint on port 443 in integrations. select `feedback.created`, `feedback.answered`, `feedback.reopened` or `feedback.confirmed`. a reporter saying a fix still fails reopens the report. the test button queues a sample `feedback.created`.

save the signing secret when you connect. rotating it replaces it immediately, including for retries. disconnecting removes the secret and queued deliveries.

## verify in node

use the raw request bytes before parsing json. the signature covers the unix timestamp, a dot and those bytes. reject stale requests and compare the signatures in constant time.

```js
const { createHmac, timingSafeEqual } = require("node:crypto");

function verify(rawBody, headers, secret) {
  const match = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(headers["x-unified-signature"]);
  if (!match || Math.abs(Date.now() / 1000 - Number(match[1])) > 300) return false;
  const expected = createHmac("sha256", secret).update(match[1] + ".").update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(match[2], "hex"));
}
```

after verification, use the signed body’s `id` to ignore duplicates and `type` to route events. these match `X-Unified-Delivery` and `X-Unified-Event`. the body also includes `createdAt`, `project` (id and name) and `feedback` (id, redacted text, outcome state or null, and a dashboard url). treat text as untrusted.

return a 2xx response within 10 seconds. failures retry after 1, 2, 4, 8 and 16 minutes with the same delivery id. redirects are never followed.
