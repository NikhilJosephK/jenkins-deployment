// lib/jenkins.ts — small helpers that talk to Jenkins

const JENKINS_JOB_URL =
  process.env.JENKINS_JOB_URL ??
  "https://flyingdutchman.sparrowapps.com/job/SparrowDesk/job/Website/job/CampaignSparrow/job/WebsiteDeployment";
const BRANCH_PARAM = process.env.BRANCH_PARAM ?? "BranchName";

function authHeader(): string {
  const user = process.env.JENKINS_USER;
  const token = process.env.JENKINS_API_TOKEN;
  if (!user || !token) {
    throw new Error("JENKINS_USER / JENKINS_API_TOKEN env vars are not set");
  }
  return "Basic " + Buffer.from(`${user}:${token}`).toString("base64");
}

export async function triggerDeploy(branchName: string) {
  const url = `${JENKINS_JOB_URL}/buildWithParameters?${BRANCH_PARAM}=${encodeURIComponent(
    branchName
  )}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: authHeader() },
  });
  if (res.status === 201) {
    return { ok: true as const, queueUrl: res.headers.get("location") ?? "unknown" };
  }
  const body = await res.text().catch(() => "");
  return { ok: false as const, status: res.status, body: body.slice(0, 500) };
}

export async function getLastBuildStatus() {
  const res = await fetch(`${JENKINS_JOB_URL}/lastBuild/api/json`, {
    headers: { Authorization: authHeader() },
    cache: "no-store",
  });
  if (!res.ok) return { ok: false as const, status: res.status };

  const data = (await res.json()) as {
    number: number;
    building: boolean;
    result: string | null;
    url: string;
    actions?: Array<{ parameters?: Array<{ name: string; value: string }> }>;
  };
  const params =
    data.actions
      ?.flatMap((a) => a.parameters ?? [])
      .map((p) => `${p.name}=${p.value}`)
      .join(", ") ?? "";
  return {
    ok: true as const,
    number: data.number,
    building: data.building,
    result: data.result, // null while building, then SUCCESS / FAILURE / ABORTED
    url: data.url,
    params,
  };
}
