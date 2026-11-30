// CloudFront Function (cloudfront-js-2.0) — Free Tier edge protection.
// Blocks common vulnerability scanners and non-Next.js exploit probes at the
// CloudFront edge before they invoke Lambda or wake the Neon database.

const BLOCKED_PREFIXES = [
  "/wp-admin",
  "/wp-login",
  "/wp-content",
  "/wp-includes",
  "/wp-json",
  "/wordpress",
  "/xmlrpc",
  "/phpmyadmin",
  "/pma",
  "/adminer",
  "/cgi-bin",
  "/vendor/phpunit",
  "/boaform",
  "/actuator",
  "/server-status",
  "/telescope",
];

const BLOCKED_EXTENSION_RE =
  /\.(php[0-9]?|phtml|aspx?|jspx?|cgi|pl|sql|bak|old|orig|swp|ini|env)$/;

function handler(event) {
  const request = event.request;
  const uri = request.uri.toLowerCase();

  // Block hidden dotfiles/directories (e.g. /.env, /.git/config, /.aws),
  // while still permitting RFC 8615 /.well-known/ paths.
  if (uri.indexOf("/.") !== -1 && !uri.startsWith("/.well-known/")) {
    return notFoundResponse();
  }

  if (BLOCKED_EXTENSION_RE.test(uri)) {
    return notFoundResponse();
  }

  for (let i = 0; i < BLOCKED_PREFIXES.length; i++) {
    const prefix = BLOCKED_PREFIXES[i];
    if (uri === prefix || uri.startsWith(prefix + "/")) {
      return notFoundResponse();
    }
  }

  return request;
}

function notFoundResponse() {
  return {
    statusCode: 404,
    statusDescription: "Not Found",
    headers: {
      "cache-control": { value: "public, max-age=300" },
      "content-type": { value: "text/plain; charset=utf-8" },
    },
    body: "Not Found",
  };
}
