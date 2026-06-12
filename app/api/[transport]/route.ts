// app/api/[transport]/route.ts
// This single file IS your MCP server on Vercel.
// Endpoint after deploy: https://<your-app>.vercel.app/api/mcp

import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { triggerDeploy, getLastBuildStatus } from "@/lib/jenkins";

const handler = createMcpHandler(
  (server) => {
    server.registerTool(
      "deploy_to_staging",
      {
        title: "Deploy branch to staging",
        description:
          "Triggers the Jenkins WebsiteDeployment job for a given git branch. " +
          "Pass the branch name exactly as it appears in GitHub (e.g. SM-345/revamp/competitor-page).",
        inputSchema: { branchName: z.string().min(1) },
      },
      async ({ branchName }) => {
        const result = await triggerDeploy(branchName);
        if (result.ok) {
          return {
            content: [
              {
                type: "text",
                text:
                  `Staging deployment started for branch "${branchName}". ` +
                  `Queue item: ${result.queueUrl}. ` +
                  `Jenkins will notify Slack when it finishes.`,
              },
            ],
          };
        }
        return {
          content: [
            {
              type: "text",
              text:
                `Failed to trigger deployment (HTTP ${result.status}). ` +
                `Check the branch name and Jenkins credentials. Details: ${result.body}`,
            },
          ],
          isError: true,
        };
      }
    );

    server.registerTool(
      "check_deployment_status",
      {
        title: "Check latest staging deployment status",
        description:
          "Returns the status of the most recent WebsiteDeployment build " +
          "(building / SUCCESS / FAILURE) and which branch it deployed.",
        inputSchema: {},
      },
      async () => {
        const s = await getLastBuildStatus();
        if (!s.ok) {
          return {
            content: [
              { type: "text", text: `Could not fetch build status (HTTP ${s.status}).` },
            ],
            isError: true,
          };
        }
        const state = s.building ? "still running" : `finished with result ${s.result}`;
        return {
          content: [
            {
              type: "text",
              text: `Build #${s.number} (${s.params}) is ${state}. Details: ${s.url}`,
            },
          ],
        };
      }
    );
  },
  {},
  {
    basePath: "/api", // must match this file's folder location
    maxDuration: 60,
    disableSse: true, // streamable HTTP only — no Redis needed
  }
);

export { handler as GET, handler as POST };
