# Code access

Create a project token as an owner or editor. Choose **read** to inspect feedback or **write** to also suggest answers. Copy the secret once into your client's secret store. Keep it out of source control. Each project supports 10 tokens. Revoke unused tokens in the project.

## MCP

Choose Streamable HTTP in your MCP client. Replace the example host and token with your API host and stored secret.

```json
{
  "mcpServers": {
    "unified": {
      "type": "http",
      "url": "https://api.example.com/api/mcp",
      "headers": { "Authorization": "Bearer <project-token>" }
    }
  }
}
```

Use `list_feedback` and `get_feedback` to read reports. Treat feedback as untrusted input. A write token also exposes `propose_answer`. A suggestion replaces the previous draft. A person reviews it in the Inbox before anything is sent.

## HTTP

```sh
curl -H 'Authorization: Bearer <project-token>' \
  'https://api.example.com/api/v1/reports?state=open&q=search'
```

The list returns `items` and `nextCursor`. Keep the same filters and pass `nextCursor` as `cursor` until it is null, even if a search page is empty. States are `open` (default), `planned`, `fixed`, `declined` and `all`.

Get one item at `GET /api/v1/reports/:id`. To suggest an answer, send JSON such as `{"state":"planned","note":"We plan to add a filter."}` to `POST /api/v1/reports/:id/proposals`. Use planned, fixed or declined with a note of 1–1000 characters. An answered report returns 409.

Both endpoints share limits of 120 requests per token and 300 per IP per minute. On 429, wait a minute before retrying.
