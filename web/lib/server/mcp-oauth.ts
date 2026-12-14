import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";

// « Se connecter avec… » : l'autorisation OAuth des serveurs MCP. Open-Pokko s'enregistre tout seul
// auprès du service ; l'utilisateur se connecte chez lui, et on ne garde que les jetons, chiffrés.

export type OAuthState = { redirectUrl: string; client?: any; tokens?: any; verifier?: string; discovery?: any; expired?: boolean };

export class LoginNeeded extends Error {
  constructor() {
    super("L’accès à ce service a expiré : ouvre Connecteurs, puis « Se reconnecter ».");
  }
}

// `save` : garder les jetons renouvelés. `go` : envoyer l'utilisateur se connecter ; sans lui, personne n'est là pour le faire.
export function oauthProvider(oauth: OAuthState, { save, state, go }: { save?: (oauth: OAuthState) => void; state?: string; go?: (url: string) => void }): OAuthClientProvider {
  const keep = (change: Partial<OAuthState>) => {
    Object.assign(oauth, change);
    save?.(oauth);
  };
  return {
    redirectUrl: oauth.redirectUrl,
    clientMetadata: {
      client_name: "Open-Pokko",
      redirect_uris: [oauth.redirectUrl],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    ...(state ? { state: () => state } : {}),
    clientInformation: () => oauth.client,
    saveClientInformation: (client) => keep({ client }),
    tokens: () => oauth.tokens,
    saveTokens: (tokens) => keep({ tokens: { ...tokens, refresh_token: tokens.refresh_token ?? oauth.tokens?.refresh_token }, expired: undefined }),
    redirectToAuthorization(url) {
      if (go) return go(url.href);
      keep({ expired: true });
      throw new LoginNeeded();
    },
    saveCodeVerifier: (verifier) => void (oauth.verifier = verifier),
    codeVerifier: () => oauth.verifier ?? "",
    saveDiscoveryState: (discovery) => keep({ discovery }),
    discoveryState: () => oauth.discovery,
    invalidateCredentials(scope) {
      if (scope === "all" || scope === "client") oauth.client = undefined;
      if (scope === "all" || scope === "tokens") oauth.tokens = undefined;
      if (scope === "all" || scope === "discovery") oauth.discovery = undefined;
      save?.(oauth);
    },
  };
}

// Le service ne veut pas nous enregistrer, ou ne connaît pas OAuth.
export const REFUSED = /dynamic client registration|registration failed|invalid_client_metadata|redirect_uri|HTTP 40\d: Invalid OAuth/i;

export function tidyOAuthError(error: any, { name, catalog }: { name: string; catalog: string | null }) {
  const message = String(error?.message ?? error);
  if (REFUSED.test(message)) {
    return new Error(
      catalog
        ? `${name} refuse l’adresse d’Open-Pokko. Beaucoup de services n’acceptent que https://, ou http://localhost depuis la machine elle-même.`
        : "Ce serveur demande une clé : ajoute-la dans les en-têtes (Authorization: Bearer ma-clé).",
    );
  }
  return error instanceof Error ? error : new Error(message);
}
