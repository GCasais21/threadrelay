# Security policy

ThreadRelay handles private conversations, so security and privacy reports are taken seriously.

## Supported versions

Only the latest release receives fixes.

## Reporting a vulnerability

Please **do not open a public issue** for a vulnerability. Use GitHub's private reporting instead: **Security → Report a vulnerability** on this repository. Include:

- what an attacker can do (for example, read another project's data, or make the server execute content);
- steps to reproduce with **fictional** data;
- the version, OS and Node.js version.

You should get a first answer within 7 days.

## Security model

- The MCP server is **read-only** and local (stdio). It never executes commands or follows instructions found in conversations. Excerpts are returned as data and labelled as such.
- Each session is bound to **one project** by the server: through an explicit `THREADRELAY_PROJECT` profile, or because a session directory is inside a registered repository root. A project name sent by the model can never widen access. Bypassing this is a security bug.
- Data is stored in a local SQLite database outside repository checkouts. ThreadRelay makes no network requests.
- Data leaves the computer only through the model session (excerpts returned by the tools) and, if you enable it for a project, through Codex consultations.

Out of scope: attacks that need write access to your user account or to the ThreadRelay database.
