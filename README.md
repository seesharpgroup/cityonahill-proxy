# cityonahill-proxy

Netlify Function that proxies Church Center session-token requests for cityonahill.com.au.

- Endpoint: `https://proxy.cityonahill.com.au/proxy?targetUrl=https://cityonahill.churchcenter.com/sessions/tokens`
- Allowed upstream URLs and calling sites are listed at the top of `netlify/functions/proxy.mjs`.
- No build command; Netlify deploys the function from `netlify/functions`.
