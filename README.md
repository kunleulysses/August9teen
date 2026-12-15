# Featherweight journal · August9teen

Featherweight is a journaling application. In the local version, a writer can save a reflection, sign out, and return to the original text. The browser, API, historical core, and PostgreSQL run together on the writer's machine.

## Try a private journal

Follow the [local journal guide](docs/local-journal.md) with Docker Compose v2 and Node.js 20 or newer. Open the journal, enter a title and reflection, and choose **Read emotional cues** to see the local keyword classifier respond to the draft. Save the entry, then reopen it from **Recent entries** to compare the stored text and encoded sequence. The example runs with model providers disabled.

## Follow one entry

| Step | Implementation or check |
| --- | --- |
| Start the system | The [Compose definition](compose.journal.yml) puts the API, core, and database on an internal network and publishes the web port on loopback. |
| Check account isolation | The [API test runner](scripts/test-journal-api.sh) exercises the Express routes with independently issued tokens for two users. |
| Check what a writer sees | The [browser test](tests/journal/browser.mjs) signs in, checks the classifier, saves a reflection, and signs in again to compare the reopened entry with the original. The [guide](docs/local-journal.md) includes the command and explains how to keep the journal volume between restarts. |

## Product history

The [historical conversation service](FlappyJournal/server/consciousness-conversations.js) is part of the broader Featherweight project. The [original product overview](https://github.com/kunleulysses/August9teen/blob/0e6927caf9bf20765d0649b91fb27177a68415c8/README.md) records the earlier work on conversation, SMS, and email, together with the roadmap for mobile and physical companions.

The original project identifies the open-source logic as MIT and the Flappy character and plush designs as proprietary to August9teen.
