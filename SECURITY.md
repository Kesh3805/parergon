# Security

Parergon draws answers that a model wrote, so a way past its checks is a security problem. Examples: a figure the model made up appearing in a KPI, chart or table; script running from an answer; a value you marked `suppressed` reaching the page; or your data leaving through a link or an image.

## Report a problem

If GitHub shows **Report a vulnerability** on this repository's [Security tab](https://github.com/Kesh3805/parergon/security), use it: the report stays private. If it does not, open an [issue](https://github.com/Kesh3805/parergon/issues) that says you have found a security problem and which area it is in, without the steps, and ask for a private way to send them.

Please include the smallest answer (JSON) that shows it. This is a young project with one maintainer, and it makes no promise about response times.

## What is in scope

The [threat model](docs/genesis/THREAT_MODEL.md) lists each threat with its test, and the [security page](https://kesh3805.github.io/parergon/docs/security/) says what is not checked: false sentences, a pointer to the wrong field, and permissions, which belong on your server.

Only the latest `main` is supported. No one outside the project has audited it.
