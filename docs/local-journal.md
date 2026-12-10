# Run the Featherweight journal

The web client can save a private reflection, display its encoded sequence and reopen the original text. “Read emotional cues” sends the draft to the core's keyword classifier. This path runs locally with the model providers disabled. It stores journal entries in PostgreSQL and keeps the browser's access token in memory.

## Start a fresh journal

Install Docker with Compose v2 and Node.js 20 or newer. From the root of a fresh checkout, run these commands in Bash. Choose a password you will remember for the journal. Save the generated database password in your password manager before closing the shell so you can reconnect to the same database later.

```bash
export API_OPERATOR_USER=journal
read -rsp 'Choose a journal password: ' journal_password
echo
export API_OPERATOR_PASSWORD_HASH="$(printf '%s' "$journal_password" | node scripts/journal-password.mjs)"
unset journal_password
export JOURNAL_DB_PASSWORD="$(openssl rand -hex 24)"
docker compose -f compose.journal.yml up --build --wait
```

Open **http://127.0.0.1:3080**, sign in, type a title and reflection, and click **Save entry**. Open the entry under **Recent entries** to see the original reflection and its encoded sequence. Select **Read emotional cues** before saving to classify the draft.

`docker compose -f compose.journal.yml down` stops the services and retains the journal volume. Reuse the database password on the next start. Operator sessions last up to one hour. A new API process creates a fresh signing key by default and requires signing in again.

The default core runs the historical conversation service. Its journal classifier uses the same context modules as the smaller service. For a journal-only process, set `JOURNAL_CORE_DOCKERFILE=Dockerfile.journal-core` before starting Compose. The core and database share an internal network with the API. Only the web port is published.

## Bring an existing identity provider

The standalone API in `docker-compose.api.yml` uses external RS256 tokens. Set `API_JWT_PUBLIC_KEY` to the issuer's public PEM, `API_JWT_ISSUER`, `API_JWT_AUDIENCE`, and the PostgreSQL settings in the Compose file. Existing tokens must carry the expected issuer and audience, an expiry, and a subject. The web client can use these tokens when pointed at this API. Databases from earlier releases may contain records without an owning identity. Those records are preserved and require an explicit ownership migration before they can appear in a personal journal. Back up an existing database before changing deployments.

## Run the local checks

The API suite installs locked dependencies in a temporary directory and exercises the real Express routes, including two users with independently issued tokens.

```bash
bash scripts/test-journal-api.sh
```

For the browser journey, start a disposable operator-mode journal, then run the following in Bash. The test writes a real reflection and leaves it in this test journal.

```bash
cd tests/journal
npm ci
npx playwright install chromium
export JOURNAL_USER="$API_OPERATOR_USER"
read -rsp 'Test journal password: ' JOURNAL_PASSWORD
echo
export JOURNAL_PASSWORD
npm test
unset JOURNAL_PASSWORD
```

Use `JOURNAL_BASE_URL` for another local port, or `BROWSER_CHANNEL=chrome` for an existing Chrome installation. The test signs in through the page, checks the core's response, saves the reflection, signs out, signs back in and compares the reloaded text and sequence.
