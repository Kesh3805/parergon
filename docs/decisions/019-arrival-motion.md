# 19. Arrival motion belongs to the SDK

Accepted, 15 December 2026

**Context.** Each site had its own animation CSS, so a host that installed the package got none of it; those rules also replayed when a conversation was reopened.

**Decision.** Blocks that land *while a message streams* settle in, at most seven steps of 60 ms apart; a card and its contents arrive as one piece; lines draw, bars rise and rings turn. When data changes, marks glide to their new values (bars in every current browser; lines only where CSS can animate `d`, which Safari cannot, so there they jump). Placeholders for charts and tables reserve room.

**Rules.** What was already there never animates: first render, server HTML, a reopened conversation. Arrivals move only opacity, transform and clip-path. Numbers never count up, because every figure shown must be a real one. `prefers-reduced-motion` turns it all off, and so does `<ParergonProvider motion="none">`.

**How.** `arrival.ts` marks DOM nodes in layout effects and adds no React renders; a mark is removed once it has played. No animation library.

**Rejected.** An animation library (size, for four keyframes). Counting numbers up (shows false values). Fading each word of text (a DOM node per word, and copying or searching text mid-stream suffers).
