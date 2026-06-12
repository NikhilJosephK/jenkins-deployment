// app/api/slack/deploy/route.ts
// Receives the /deploy-staging slash command from Slack and triggers Jenkins.
//
// Slack sends an x-www-form-urlencoded POST. We must:
//   1. Verify the request really came from Slack (HMAC signature check)
//   2. Read the branch name from the "text" field
//   3. Trigger Jenkins and reply within 3 seconds (Slack's timeout)

import { createHmac, timingSafeEqual } from "node:crypto";
import { triggerDeploy } from "@/lib/jenkins";

export const runtime = "nodejs";

function verifySlackSignature(
  rawBody: string,
  timestamp: string | null,
  signature: string | null
): boolean {
  const secret = process.env.SLACK_SIGNING_SECRET;
  if (!secret || !timestamp || !signature) return false;

  // Reject requests older than 5 minutes (replay-attack protection)
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (Number.isNaN(age) || age > 60 * 5) return false;

  const base = `v0:${timestamp}:${rawBody}`;
  const expected =
    "v0=" + createHmac("sha256", secret).update(base).digest("hex");

  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false; // length mismatch
  }
}

export async function POST(req: Request) {
  const rawBody = await req.text();

  const isValid = verifySlackSignature(
    rawBody,
    req.headers.get("x-slack-request-timestamp"),
    req.headers.get("x-slack-signature")
  );
  if (!isValid) {
    return new Response("invalid signature", { status: 401 });
  }

  const form = new URLSearchParams(rawBody);
  const branch = (form.get("text") ?? "").trim();
  const user = form.get("user_name") ?? "someone";

  if (!branch) {
    return Response.json({
      response_type: "ephemeral", // only the requester sees this
      text: "Please provide a branch name, e.g. `/deploy-staging SM-345/revamp/competitor-page`",
    });
  }

  const result = await triggerDeploy(branch);

  if (result.ok) {
    return Response.json({
      response_type: "in_channel", // visible to the whole channel
      text: `🚀 *${user}* started a staging deployment of \`${branch}\`. Jenkins will post here when it finishes.`,
    });
  }

  return Response.json({
    response_type: "ephemeral",
    text: `❌ Could not trigger Jenkins (HTTP ${result.status}). Check the branch name or ask whoever owns the Jenkins credentials.`,
  });
}
