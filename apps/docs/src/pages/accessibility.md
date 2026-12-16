## What components do

- **Keyboard.** Everything works without a mouse. Tabs, choices and sliders use the arrow keys, and focus is always visible.
- **Screen readers.** Every control has a name, every chart has a text summary, and states such as "in progress" are said, not only coloured.
- **Charts have tables.** "Data" on a chart opens the same figures as a table.
- **Colour is never alone.** Changes have arrows, steps have marks, and series have names.
- **Contrast.** Text is at least 4.5 to 1 and the edges of controls at least 3 to 1, in the default look and the four brands.
- **Touch.** Controls are 44 pixels tall for a finger.
- **Motion.** Reduced motion is respected everywhere. Figures never count up.
- **High contrast.** Windows high contrast mode keeps marks, focus and lines.
- **Right to left.** Layout, sliders and bars follow the page's direction. Figures keep their signs in place.

## What has been tested

Automated checks with axe run on every component in light and dark, and on this site. Keyboard use, narrow screens, large text, high contrast and right to left were checked by script in Microsoft Edge.

## What has not

No person has used it with a screen reader yet. Automated checks find only part of what can go wrong, so please test with your own readers, and [tell us](https://github.com/Kesh3805/parergon/issues) what you find.

## What you need to do

- Put `ParergonMessage` at a sensible place in your headings. Headings inside an answer start at level 2.
- Announce new answers in your chat log. Parergon does not know where one conversation turn ends.
- Give your own components a name, with `a11y.nameProp`.
