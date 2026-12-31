# Parergon Review

An assistant that changes forty things asks forty times, or not at all. Here it proposes all of them as one list, in the chat. You take labels off, add others, leave issues out, and sign. Only what you signed is carried out, and each change ends with a receipt. What was signed can be undone the same way.

It works for one kind of change so far: labels on GitHub issues. This is an experiment, and it has only been tried with the made-up repository that comes with it.

## Try it

```
pnpm --filter @parergon/review build
npx @anthropic-ai/mcpb pack experiments/review/dist/pack experiments/review/dist/parergon-review.mcpb
```

Open the file with Claude Desktop, or choose it under Settings, Extensions, Install Extension. Then ask:

> Sort the open issues of harbour-notes/app with labels, and mark what is urgent.

The repository is made up and kept in `.parergon-review` in your own folder. No account is needed.

## How it works

It stands between the chat app and a server with the tools of [GitHub's own](https://github.com/github/github-mcp-server).

- The assistant gets the tools that read labels and issues, and `propose_changes`, `propose_undo` and `check_changes`. Every other tool of the server is kept back and refused.
- The labels as they are now are read from the server, and not taken from the assistant.
- Signing takes a key. It is given to the page only, in the part of the answer that is not for the assistant.
- An issue is read again right before it is written. If somebody changed its labels meanwhile, it is left alone.
- After a write it is read once more. "Changed" means that the server then held the signed labels.
- A write that got no answer is not tried again. If reading does not settle it, the receipt says "Not known".
- An undo turns round only the labels that were changed, on the issue as it is today.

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
