# Jenkins Staging Deploy — MCP Server on Vercel (Next.js)

One Next.js API route that acts as a remote MCP server. Claude calls it to
trigger your Jenkins staging deployment.

- MCP endpoint after deploy: `https://<your-app>.vercel.app/api/mcp`
- Tools: `deploy_to_staging(branchName)`, `check_deployment_status()`
- Uses streamable HTTP only (`disableSse: true`) — no Redis needed

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in your real values
npm run dev
```

Test it:

```bash
curl -X POST http://localhost:3000/api/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

You should see both tools listed.

## Deploy to Vercel (free Hobby tier)

1. Push this folder to a **private** GitHub repo.
2. Go to vercel.com → Add New → Project → import that repo.
   Vercel auto-detects Next.js; no build settings needed.
3. Before deploying, add Environment Variables:
   - `JENKINS_USER` = nikhil.joseph@surveysparrow.com
   - `JENKINS_API_TOKEN` = your regenerated token
4. Deploy. Your MCP endpoint is `https://<your-app>.vercel.app/api/mcp`.

## Add to Claude

claude.ai → Settings → Connectors → Add custom connector
→ URL: `https://<your-app>.vercel.app/api/mcp`

Then enable it in a conversation from the tools (+) menu and say something
like: "deploy branch SM-345/revamp/competitor-page to staging".

## Make the URL harder to guess (recommended)

The endpoint is public, so add a secret to the path:

1. Rename the folder `app/api` → `app/api-<long-random-string>`
   (e.g. `app/api-9f3k2x8p1q/[transport]/route.ts`)
2. Update `basePath` in route.ts to match: `basePath: "/api-9f3k2x8p1q"`
3. Your connector URL becomes
   `https://<your-app>.vercel.app/api-9f3k2x8p1q/mcp`

For proper protection later, `mcp-handler` also supports OAuth via
`withMcpAuth` — see https://vercel.com/docs/mcp/deploy-mcp-servers-to-vercel

## Slack notification when the deploy finishes

Handled by Jenkins, not this server. In the job's Jenkinsfile:

```groovy
post {
  success { slackSend channel: '#deployments', message: "✅ Staging deploy of ${params.BranchName} succeeded" }
  failure { slackSend channel: '#deployments', message: "❌ Staging deploy of ${params.BranchName} failed" }
}
```

(Requires the Slack Notification plugin on the Jenkins instance.)
# jenkins-deployment
