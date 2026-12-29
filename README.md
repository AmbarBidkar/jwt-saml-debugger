# JWT and SAML debugger

Decodes JWTs and SAML messages in the browser. There is no backend, and in production a Content Security Policy with `connect-src 'none'` stops scripts from opening any connection.

- **JWT:** color-coded parts, claims with explanations, readable dates, live expiry countdown, notes on risky tokens (`alg: none`, missing `exp`, milliseconds)
- **SAML:** raw XML, Base64, form bodies, and DEFLATE-compressed redirect URLs; a summary of issuer, NameID, audience, ACS URL, validity window and attributes; a collapsible XML view

Signatures are displayed, not verified.

```sh
npm install
npm run dev        # http://localhost:3000
npm test
npm run build
npx vercel --prod  # deploy this folder
```
