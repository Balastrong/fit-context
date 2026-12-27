const API = "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
export const MAX_ACTIVITY_BYTES = 32 * 1024 * 1024;

export class GarminApiError extends Error {}

type Token = { value: string; expiresAt: number };

function retryDelay(response: Response, retry: number): number {
  const retryAfter = response.headers.get("retry-after");
  const seconds = retryAfter === null ? undefined : Number(retryAfter);
  if (Number.isFinite(seconds) && seconds !== undefined && seconds >= 0) {
    return Math.min(seconds * 1000, 30_000);
  }
  return Math.min(1000 * 2 ** retry, 30_000);
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export class GarminApiClient {
  #token?: Token;
  #exchange?: Promise<Token>;
  readonly #apiKey?: string;

  constructor(apiKey?: string) {
    this.#apiKey = apiKey?.trim();
  }

  async get<T>(path: string): Promise<T> {
    return (await (await this.#request(path, "application/json")).json()) as T;
  }

  async getOptional<T>(path: string): Promise<T | undefined> {
    const response = await this.#request(path, "application/json", true);
    return response ? ((await response.json()) as T | null) ?? undefined : undefined;
  }

  async downloadActivity(id: string): Promise<Uint8Array | undefined> {
    if (!/^\d+$/.test(id) || /^0+$/.test(id)) throw new GarminApiError("Invalid Garmin activity ID for FIT download");
    const response = await this.#request(
      `/download-service/files/activity/${id}`,
      "application/zip, application/x-zip-compressed, application/octet-stream",
      true,
    );
    if (!response) return undefined;
    if (Number(response.headers.get("content-length")) > MAX_ACTIVITY_BYTES) {
      await response.body?.cancel();
      throw new GarminApiError("Garmin activity download is too large");
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > MAX_ACTIVITY_BYTES) {
      throw new GarminApiError("Garmin activity download is too large");
    }
    return bytes;
  }

  async #request(path: string, accept: string, optional: true): Promise<Response | undefined>;
  async #request(path: string, accept: string): Promise<Response>;
  async #request(path: string, accept: string, optional = false): Promise<Response | undefined> {
    const send = (token: Token) =>
      fetch(`${API}${path}`, {
        headers: { Authorization: `Bearer ${token.value}`, Accept: accept },
        signal: AbortSignal.timeout(30_000),
      });

    const token = await this.#getToken();
    let response = await send(token);
    if (response.status === 401) {
      await response.body?.cancel();
      if (this.#token === token) this.#token = undefined;
      response = await send(await this.#getToken());
    }
    for (let retry = 0; response.status === 429 && retry < 3; retry++) {
      await response.body?.cancel();
      await delay(retryDelay(response, retry));
      response = await send(await this.#getToken());
    }
    if (optional && (response.status === 404 || response.status === 204)) {
      await response.body?.cancel();
      return undefined;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new GarminApiError(`Garmin Personal API request failed (HTTP ${response.status})`);
    }
    return response;
  }

  #getToken(): Promise<Token> {
    if (this.#token && this.#token.expiresAt > Date.now() + 60_000) {
      return Promise.resolve(this.#token);
    }
    return (this.#exchange ??= this.#obtainToken().finally(() => {
      this.#exchange = undefined;
    }));
  }

  async #obtainToken(): Promise<Token> {
    if (!this.#apiKey) throw new GarminApiError("Set GARMIN_PERSONAL_API_KEY to use Garmin Connect");
    const response = await fetch(`${API}${TOKEN_PATH}`, {
      method: "POST",
      headers: { Authorization: `ApiKey ${this.#apiKey}`, Accept: "*/*" },
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new GarminApiError(
        `Garmin Personal API token exchange failed (HTTP ${response.status}). Check or rotate GARMIN_PERSONAL_API_KEY.`,
      );
    }
    const value = (await response.text()).trim();
    const parts = /^[\w-]+\.([\w-]+)\.[\w-]+$/.exec(value);
    if (parts?.[1]) {
      try {
        const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as
          { exp?: unknown } | null;
        if (typeof claims?.exp === "number" && Number.isFinite(claims.exp) && claims.exp * 1000 > Date.now()) {
          return (this.#token = { value, expiresAt: claims.exp * 1000 });
        }
      } catch (error) {
        throw new GarminApiError("Garmin Personal API returned an invalid access token", { cause: error });
      }
    }
    throw new GarminApiError("Garmin Personal API returned an invalid or expired access token");
  }
}
