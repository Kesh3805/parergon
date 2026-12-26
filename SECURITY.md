# Security

Parergon draws answers that a model wrote, so a way past its checks is a security problem. Examples: a figure the model made up appearing in a KPI, chart or table; script running from an answer; a value you marked `suppressed` reaching the page; or your data leaving through a link or an image.

## Report a problem

Use the [private report form](https://github.com/Kesh3805/parergon/security/advisories/new). Only the maintainer reads it. Please do not open a public issue.

Please include the smallest answer (JSON) that shows it. This is a young project with one maintainer, and it makes no promise about response times.

## What is in scope

The [threat model](docs/threat-model.md) lists each threat with its test, and the [security page](https://parergon.ostriumlabs.org/docs/security/) says what is not checked: false sentences, a pointer to the wrong field, and permissions, which belong on your server.

Only the latest `main` is supported. No one outside the project has audited it.
