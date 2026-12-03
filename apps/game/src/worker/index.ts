import { routePartykitRequest } from "partyserver";

export { GameRoomServer } from "./game-room-server.ts";
export { LobbyServer } from "./lobby-server.ts";

/**
 * The Worker's front door. Static files (the game client) are served by Cloudflare
 * before this code runs; only `/parties/*` (WebSockets) and `/api/*` reach here, as
 * configured by `run_worker_first` in wrangler.jsonc.
 *
 * WebSocket URLs look like `/parties/lobby-server/global` or
 * `/parties/game-room-server/<room id>`; PartyServer maps the kebab-case name to the
 * matching Durable Object binding.
 */
export default {
  async fetch(request, environment, executionContext): Promise<Response> {
    const requestUrl = new URL(request.url);

    if (requestUrl.pathname === "/api/health") {
      // Used by CI to check a fresh deploy is alive before running end-to-end tests.
      return Response.json({ status: "ok", deploymentEnvironment: environment.DEPLOYMENT_ENVIRONMENT });
    }

    // Pull-request previews get isolated Durable Objects that are reachable through
    // ctx.exports rather than the production bindings on `env`, so prefer those when present.
    // (Spreading `env` doesn't copy bindings, so the namespaces are listed explicitly.)
    const durableObjectNamespacesForThisDeployment = pickDurableObjectNamespaces(environment, executionContext);
    const partyResponse = await routePartykitRequest(
      request,
      durableObjectNamespacesForThisDeployment as unknown as CloudflareEnvironment,
    );
    return partyResponse ?? new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<CloudflareEnvironment>;

function pickDurableObjectNamespaces(
  environment: CloudflareEnvironment,
  executionContext: ExecutionContext,
): Pick<CloudflareEnvironment, "LobbyServer" | "GameRoomServer"> {
  const loopbackExports = executionContext.exports as Partial<Record<string, unknown>> | undefined;
  return {
    LobbyServer: wrapAsPlainObjectNamespace(
      (loopbackExports?.LobbyServer as CloudflareEnvironment["LobbyServer"] | undefined) ?? environment.LobbyServer,
    ),
    GameRoomServer: wrapAsPlainObjectNamespace(
      (loopbackExports?.GameRoomServer as CloudflareEnvironment["GameRoomServer"] | undefined) ?? environment.GameRoomServer,
    ),
  };
}

/**
 * ctx.exports entries are callable (typeof "function"), but PartyServer only recognises
 * namespaces that are plain objects. This forwards every property to the real namespace
 * while looking like an ordinary object.
 */
export function wrapAsPlainObjectNamespace<NamespaceType extends object>(durableObjectNamespace: NamespaceType): NamespaceType {
  return new Proxy({} as NamespaceType, {
    get(_emptyTarget, propertyName) {
      const propertyValue = Reflect.get(durableObjectNamespace, propertyName);
      return typeof propertyValue === "function" ? propertyValue.bind(durableObjectNamespace) : propertyValue;
    },
    has(_emptyTarget, propertyName) {
      return propertyName in durableObjectNamespace;
    },
    ownKeys() {
      return ["idFromName", "idFromString", "newUniqueId", "get", "getByName", "jurisdiction"];
    },
    getOwnPropertyDescriptor() {
      return { configurable: true, enumerable: true };
    },
  });
}
