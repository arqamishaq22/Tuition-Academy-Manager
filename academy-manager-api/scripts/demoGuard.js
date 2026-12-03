/**
 * Shared safety guard for local QA and demonstration scripts.
 * Refuses execution outside local test/development environments and reads demo passwords from env.
 */
export function assertLocalDemoEnvironment(targetApiUrl) {
  const nodeEnv = process.env.NODE_ENV;
  if (nodeEnv !== "test" && nodeEnv !== "development") {
    throw new Error(
      `Refusing to run demo/QA script: NODE_ENV must be "test" or "development" (received "${nodeEnv || "undefined"}").`
    );
  }

  let parsed;
  try {
    parsed = new URL(targetApiUrl);
  } catch {
    throw new Error(`Refusing to run demo/QA script: invalid target API URL "${targetApiUrl}".`);
  }

  const hostname = parsed.hostname.toLowerCase();
  const isLocalhost = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
  if (!isLocalhost) {
    throw new Error(
      `Refusing to run demo/QA script: target API URL host must be localhost (received "${parsed.hostname}").`
    );
  }
}

export function getDemoPassword(roleSpecificEnvVar = null) {
  const value =
    (roleSpecificEnvVar ? process.env[roleSpecificEnvVar] : null) ||
    process.env.DEMO_PASSWORD;

  if (!value || !String(value).trim()) {
    throw new Error(
      `Missing demo password: set DEMO_PASSWORD${roleSpecificEnvVar ? ` (or ${roleSpecificEnvVar})` : ""} in the environment before running this script.`
    );
  }

  return value;
}
