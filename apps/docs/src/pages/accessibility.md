## What components do

- **Keyboard.** Everything works without a mouse. Tabs, choices and sliders use the arrow keys, and focus is always visible.
- **Screen readers.** Every control has a name, every chart has a text summary, every row of a table has a name, and states such as "in progress" are said, not only coloured.
- **Charts have tables.** "Data" on a line, bar or donut chart opens the same figures as a table.
- **Colour is never alone.** Changes have arrows, steps have marks, and series have names.
- **Contrast.** Text is at least 4.5 to 1 and the edges of text fields, lists and checkboxes at least 3 to 1, in the default look and the four brands.
- **Touch.** Form controls and buttons are 44 pixels tall for a finger.
- **Motion.** Reduced motion is respected everywhere. Figures never count up.
- **High contrast.** Windows high contrast mode keeps marks, focus and lines.
- **Right to left.** Layout, sliders, bars and tab keys follow the page's direction, set with `dir`. Charts still read left to right. Figures keep their signs in place.

## What has been tested

Automated checks with axe run on every component in light and dark, and on this site. Keyboard use, narrow screens, large text, high contrast and right to left were tried by script and by looking at pictures, in Microsoft Edge. That is not a test that runs on every change.

## What has not

No person has used it with a screen reader yet. Automated checks find only part of what can go wrong, so please test with your own readers, and [tell us](https://github.com/Kesh3805/parergon/issues) what you find.

## What you need to do

- Put `ParergonMessage` at a sensible place in your headings. Headings in components start at level 2. A `#` in the model's Markdown becomes level 1, so ask it to start at `##`.
- Announce new answers in your chat log. Parergon does not know where one conversation turn ends.
- Say when a figure changed because of a control, if it matters. Only the control itself is read out.
- Give your own components a name, on the element itself.
