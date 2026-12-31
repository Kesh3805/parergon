# Parergon Review

An assistant that changes forty things asks forty times, or not at all. Here it proposes all of them as one list, in the chat. You take labels off, add others, leave issues out, and sign. Only what you signed is carried out, and each change ends with a receipt. What was signed can be undone the same way.

It works for two kinds of change so far, both on GitHub issues: their labels, and closing them. This is an experiment. It has been tried with the made-up repository that comes with it, and once with a small private repository on GitHub: signing, the receipt, an edit by somebody else, closing, and undo. There a script did the signing, not a person in a chat app.

## Try it

In the browser, with nothing to install: [parergon.ostriumlabs.org/showcase/review](https://parergon.ostriumlabs.org/showcase/review/). Claude's proposal is recorded there. The rest is this code.

In Claude Desktop:

```
pnpm --filter @parergon/review build
npx @anthropic-ai/mcpb pack experiments/review/dist/practice experiments/review/dist/parergon-review-practice.mcpb
```

Open the file with Claude Desktop, or choose it under Settings, Extensions, Install Extension. Then ask:

> Sort the open issues of harbour-notes/app with labels, and mark what is urgent.

The repository is made up and kept in `.parergon-review` in your own folder. No account is needed.

## With GitHub

```
npx @anthropic-ai/mcpb pack experiments/review/dist/github experiments/review/dist/parergon-review-github.mcpb
```

It goes through [GitHub's own server](https://github.com/github/github-mcp-server), where GitHub runs it. The extension asks for two things:

- a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for the repositories you choose, with Issues: read and write, and Contents: read
- the repositories it may change. Any other is refused, whatever the token allows.

## The next day

> Anything new in owner/name? Sort it with labels.

- `whats_new` gives the open issues that were in no signed list yet, or that were rewritten or commented on since.
- What you turned down or undid is not proposed again until the issue says something new, or you ask for it. The list says what was left out.
- A list you did not sign can be opened again from another chat, for as long as it can be signed. A receipt can be opened at any time.

All of this comes from the files of signed lists on your computer. Another computer does not know of them.

## Old issues

> Which old issues in owner/name can be closed?

- `whats_quiet` gives the open issues where nothing happened for 90 days, or as many as you say, with the last comment. GitHub counts a new label as something.
- That an issue is quiet does not close it. The assistant proposes, with "completed" or "not planned" as the reason, and you sign.
- The list warns you where the reporter wrote last, where somebody has the issue, where it is in a milestone, and where a pull request is linked. Such a closing is not chosen by itself: you choose it.
- When something happened on an issue after the list was made, such as an edited comment or somebody who took it on, it is not closed.
- Labels that were proposed together with a closing do not come without it.
- A closing that is out of view because of a filter is shown before you can sign.
- A pull request is not closed or labelled through this.
- An issue with a protected label is not closed through this. No comment is written on an issue that is closed.
- To undo it is to open the issue again. If people opened and closed it again meanwhile, it stays closed. The people who follow it have had their mail by then.

## Rules of a repository

Put `.parergon.yml` on the default branch, and it holds for everybody who proposes changes through this:

```yaml
version: 1
limits:
  changes: 40          # in one proposal, 50 at most
protect:
  labels: [security]   # only people add or remove these
new_labels: false      # only labels the repository has
closing: true          # false: no issue is closed through this
review:
  expires_in: 8h       # an old proposal cannot be signed, 24h at most
```

All but `version` can be left out. What the rules forbid is taken out of a proposal and told. They are read again when you sign. A file with a mistake in it, or one that cannot be read, stops every change until it is put right.

The rules bind this tool. They do not bind somebody who changes labels on GitHub itself.

## How it works

It stands between the chat app and a server with the tools of [GitHub's own](https://github.com/github/github-mcp-server).

- The assistant gets the tools that read labels and issues, and those named here: `whats_new`, `whats_quiet`, `propose_changes`, `propose_undo`, `open_changes` and `check_changes`. Every other tool of the server is kept back and refused.
- The labels as they are now are read from the server, and not taken from the assistant.
- Signing takes a key. It is given to the page only, in the part of the answer that is not for the assistant.
- An issue is read again right before it is written. If somebody changed its labels, closed it or opened it again meanwhile, it is left alone.
- After a write it is read once more. "Changed" means that the server then held what was signed.
- A label put in place of another is one change. If the new one may not come, the old one stays, and one for one also the other way round.
- An issue that was rewritten or commented on since the proposal is left alone, and is new again. An edited comment stops a closing, but not a change of labels.
- What failed, was left alone or is not known is new again the next time. What was undone once is not undone a second time.
- What you edit is kept while the list waits. With nothing chosen you can turn the whole list down, and it is remembered as a no.
- A write that got no answer is not tried again. If reading does not settle it, the receipt says "Not known". If the issue is then as you signed it, the receipt says "Changed" and that no answer came.
- An undo turns round only what was changed, on the issue as it is today.

## What it does not do

- A chat app that shows the hidden part of an answer to the assistant gives it the key. The protocol tells apps to keep the two apart, and this cannot check it.
- An assistant with another way to GitHub, such as a shell or a second server, can go round it.
- Between the last look at an issue and the write there is a moment in which somebody else's change can be lost. GitHub has no way to write labels only if they are unchanged.
- Undo gives labels back. It does not undo what was set off by them, such as a mail or a workflow.

## Tests

```
pnpm --filter @parergon/review test
node experiments/review/host/look.mjs <folder for pictures>
```

The second goes through the packed server in a frame like that of a chat app: it edits, signs, checks the repository, copies the receipt and asks for the undo.
