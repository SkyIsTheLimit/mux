import { createRemoteJWKSet, errors, jwtVerify } from "jose";
import { getHubDatabase } from "./db/local.server.ts";
import { listWorkspaces } from "./db/workspace.server.ts";

export type WorkspaceAccount = { workspaceId: string; humanId: string };

export function createWorkspaceResolver(
  webPort: number,
  owner: { userId: string; actorId: string },
) {
  const keys = createRemoteJWKSet(
    new URL(`http://127.0.0.1:${webPort}/api/auth/jwks`),
    { timeoutDuration: 2000 },
  );

  return async function resolveWorkspace(request: Request) {
    const token = request.headers
      .get("authorization")
      ?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return { status: 401 } as const;
    try {
      await jwtVerify(token, keys, {
        algorithms: ["EdDSA"],
        issuer: "mux-web",
        audience: "mux-hub",
        subject: owner.userId,
        requiredClaims: ["exp", "iat"],
      });
    } catch (error) {
      return {
        status:
          error instanceof errors.JOSEError &&
          !(error instanceof errors.JWKSTimeout)
            ? 401
            : 503,
      } as const;
    }

    const workspaces = await listWorkspaces(await getHubDatabase());
    const selected = request.headers
      .get("cookie")
      ?.match(/(?:^|;\s*)mux_workspace=([\w-]+)/)?.[1];
    const workspace =
      workspaces.find(({ id }) => id === selected) ?? workspaces.at(0);
    if (!workspace) return { status: 503 } as const;
    return {
      status: 200,
      workspaces,
      account: {
        workspaceId: workspace.id,
        humanId: owner.actorId,
      } satisfies WorkspaceAccount,
    } as const;
  };
}
