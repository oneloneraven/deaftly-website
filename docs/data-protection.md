# Data protection: record of processing

What personal data Deaftly website processes, why, where it goes and how long it's
kept. Keep this current: a change that collects new data or adds a processor
updates it in the same PR.

## Controller

One Lone Raven. Contact: support@deaftly.com, as published on the privacy page.

## Processors

| Processor | What it receives | Purpose | Location |
|---|---|---|---|
| Cloudflare (hosting, Workers, Web Analytics, Workers Analytics Engine) | Visitors' IP addresses and request details; the Turnstile bot check on the feedback and Alpha tester pages; cookie-free page analytics; download counts (version, source page, country, device class); request logs and metrics | Serving the site, protecting it from attacks, checking submissions aren't from bots, counting visits and downloads, spotting problems with the site | Global edge network |

## Processing activities

| Data | Purpose | Lawful basis | Retention | Who can see it |
|---|---|---|---|---|
| IP address and request details | Delivering pages and protecting the site | Legitimate interests | The hosting provider's short-lived security logs only; the project keeps none | Cloudflare |
| Request logs and metrics: route template, method, status, duration, release and environment, plus the country and ray id in the logs, never the IP address, raw path or user-agent | Spotting and fixing problems with the site | Legitimate interests, for every visitor | Logs within the platform's few-day window; request metrics about three months in Analytics Engine | The owner |
| Visit counts (page, referring site, country, device and browser type) from Web Analytics, and download counts (app version, source page, country, device class) | Understanding how the site is used and how many people download the app | Legitimate interests, for every visitor (assessment in the vault's ADR-0006) | Web Analytics' fixed retention; raw download counts about three months in Analytics Engine; daily totals indefinitely in Engage | The owner |

The site sets no cookies and does no tracking. It counts visits and downloads without identifying anyone: no IP address, user-agent string or identifier is kept, and nothing is stored on or read from the visitor's device beyond what Web Analytics' cookie-free beacon measures about the page load.

The feedback form posts straight to Engage (ADR-0005), and Email Routing hands mail for `hello@`, `support@` and Engage's signed `reply+…@` addresses to Engage's Worker; anything else sent to deaftly.com is dropped. Engage replies from `hello@deaftly.com` through Cloudflare Email Sending. Engage's own record of processing covers what it stores, for how long and who sees it. Deaftly's product settings use the default 12-month retention.

The Alpha tester form also posts straight to Engage: the tester's Google account address and, if they give one, a different contact address. The owner adds the Google address to the tester list in Play Console, so Google receives it. Sign-ups are kept until the tester leaves or Alpha testing ends, or for 7 days if they never confirm. If a tester leaves after being added, only the Google address stays, until the owner has taken it off the list. The emailed confirm and leave links carry their token after the `#`, so it reaches no server until the button is pressed, and those two pages load no analytics. The lawful basis is consent, given by signing up and withdrawn by leaving.

## Gaps to settle


## Security measures

See the threat model (in the vault) and [privacy rules](privacy.md).
