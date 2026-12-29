# How is my website doing?

Ask your agent:

> How is the Escape the Office site doing?

## For the agent

Run these with the `posthog` MCP server's `execute-sql` tool, in project `548763`. They are read-only, and the owner does not need to open PostHog. All of the owner's sites share the project, so keep the `$host` filter.

Visitors and page views:

```sql
SELECT
    uniq(person_id) AS visitors,
    count() AS pageviews
FROM events
WHERE event = '$pageview'
  AND properties.$host = 'escape-the-office.pages.dev'
  AND NOT properties.$virt_is_bot
  AND timestamp >= now() - INTERVAL 30 DAY
```

Top links:

```sql
SELECT
    properties.link AS link,
    count() AS opens
FROM events
WHERE event = 'link_opened'
  AND properties.$host = 'escape-the-office.pages.dev'
  AND NOT properties.$virt_is_bot
  AND timestamp >= now() - INTERVAL 30 DAY
GROUP BY link
ORDER BY opens DESC
LIMIT 5
```

Answer in this form, then stop. Add days, countries, pages or referrers only if asked.

> **Last 30 days:** X visitors, Y page views.
> **Top links:** github A, github profile B

Good to know:

- The game at `/play/` is its own page, so someone who starts a game adds two page views.
- Each browser counts as one visitor. Browsers where the owner opened `/?me` are not counted until they open `/?me=off`.
- Opening a link from the right-click menu is not recorded.
- If the site moves to another address, change `$host` here.
- If a query fails, say so. Do not report it as zero.
