# Security

## Reporting a problem

Please report a suspected vulnerability privately, not in a public issue:

1. Open https://github.com/ToddGBenson/studio/security/advisories/new
2. Say what you found, how to reproduce it, and what it lets someone do.

You should get an answer within seven days. Please allow time for a fix before you publish details.

## What is in scope

- The code in this repository.
- The site it is built into, https://studio.toddbenson.net.

Studio is static files. It has no server code, no accounts and no database, and it sends nothing anywhere: what a
visitor saves stays in their own browser. The most useful reports are ways to run script in the page, to get past its
content security policy, or to tamper with what is built and deployed.

## Supported versions

Only the current `main` branch, which is what the site serves.
