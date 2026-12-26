# 66. One component takes the chat, and packing is one command

Accepted, 26 December 2026

**Context.** An agent that had never seen Parergon added it to a small AI SDK chat, with the public guide and nothing else. It got there, and wrote down where it stopped: no way to install outside our repository, about fifteen lines of plumbing on the page, an answer one letter wide in a bubble that fits its text, and a dark card on a light page. An agent is not a developer. It is a cheap way to find what would stop one.

**Decision.**

- **`AskPart` takes a part and what `useChat()` gave back.** It finds the rows, writes what an answer was changed to back into the messages, and says so when no answer came. Angular has `<parergon-ask-part>`. `AskAnswer` stays for apps that keep their messages elsewhere.
- **`createDesk({ messages })`** reads the questions itself.
- **`pnpm packs react`** builds, packs and prints the line that installs. It goes away when the packages are on npm.
- **An answer has a natural width of 640 px** and gives way to less. `ParergonMessage` by itself still has none, so a bubble round it needs a width.
- The guide starts from a chat somebody has, and not from one of ours.

What it costs: 0.3 KB compressed on the page, in place of what each app wrote. The limit is 47.5 KB.

**Not done.** A hand-over in which a strong model answers first and Parergon makes that answer editable waits until a developer asks for it.
