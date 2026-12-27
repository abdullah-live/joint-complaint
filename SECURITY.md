# Security

## Report a problem

Please do not open a public issue. Use **Security > Report a vulnerability** in this repository. Only the latest version is supported. Never include real signatures or passwords in a report.

## Protections

| Risk | Protection |
|---|---|
| Stolen settings or password | Only a scrypt hash of the password is stored; there are no default passwords |
| Password guessing | 8 wrong passwords per 15 minutes and connection. Browsers that have never signed in also share a limit of 100 |
| Stolen session | Signed cookie, `HttpOnly`, `SameSite=Strict`, `Secure` on HTTPS, valid for 8 hours. Signing out ends the session on the server, so copies of the cookie stop working. Changing the password or `SESSION_SECRET` ends all sessions |
| Requests from other sites | Every change must come from `APP_URL` |
| Script injection | React escaping and a Content-Security-Policy with a nonce per request |
| Harmful uploads | Only canvas-style PNG files; at most 900 x 360 pixels; structure, size and checksums are verified and metadata is removed |
| Mass signing | 30 stored signatures per hour and connection, 500 per hour and complaint, 200 in total per complaint (`MAX_SIGNATURES`); at most 100 KB per drawing. Refused attempts have a separate limit of 60 per hour and connection |
| Floods of requests | 300 pages and photos per minute and connection, and 60 attempts to sign. Bodies sent to pages are cut off at 16 KB |
| Text changed after signing | The first signature locks the text; signatures for an older version are refused |
| Data kept too long | MongoDB expiry indexes delete complaints and signatures |
| Withdrawal links | Only a hash is stored. The secret follows `#` in the link, so it does not reach server logs. 20 wrong codes per hour and connection; a valid code always works |

An IPv4 address counts as one connection, and so does an IPv6 /64 network. The wider IPv6 ranges count as well, with 5 times (/56) and 20 times (/48) the limit, because some providers put many customers into one range. IP addresses are not stored in the database: rate limits use a keyed hash that expires with its time window. Page views and attempts to sign are counted in memory for one minute. Error logs contain only the type of an error.

## Known limits

- Anyone who has a complaint link can read the complaint and sign it, under any name. Someone could use up a complaint's `MAX_SIGNATURES` with fake entries. Real signers are then refused until the organiser deletes fakes, one at a time, or raises the limit.
- Withdrawn and deleted signatures still count towards the limit of 500 signatures per hour and complaint. Someone who signs and withdraws again and again, from many connections or a very large IPv6 range, could use up this limit. Real signers are then refused until the next full hour. Deleting entries or raising `MAX_SIGNATURES` does not help, but signing works again by itself once this stops.
- Someone who attacks from many connections can use up the 100 shared sign-in attempts in every 15-minute window. For as long as that continues, nobody can sign in from a new browser. A browser that has signed in within the past year is not affected: a signed cookie, which gives no access by itself, exempts it from the shared limit. Changing the password or `SESSION_SECRET` ends this exemption.
- Someone on the organiser's own connection, such as shared Wi-Fi, can use up its 8 attempts in the same way. Signing in from another connection still works.
- Every withdrawal request looks up its code in the database, so that valid codes always work. Against floods of such requests, add a rate limit in your proxy or hosting firewall.
- Page views and attempts to sign are counted separately by each server. When hosting on several servers, as Vercel does, add a rate limit in the hosting firewall.
- Rate limits depend on a trustworthy client address. See `TRUSTED_IP_HEADER` in the README. On your own server, close port 3000 to the outside: anyone who reaches the app without going through the proxy can fake their address.
- The CSP allows inline styles.
- Signatures are not encrypted by the app. Use a database that encrypts its storage, as MongoDB Atlas does.
- Downloaded PDFs are not password-protected. Store and send them carefully.
