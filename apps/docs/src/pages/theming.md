## Pass a brand

Answers take on your page's font by themselves. A brand sets the rest, for light and dark separately.

::example theming

Start from one of the four in `brands`, from `@parergon/react/brand`, or write your own. Anything you leave out keeps the default.

| Field | What it sets |
|---|---|
| `font`, `fontDisplay` | Text, and headings with large figures |
| `radius` | The corner of a card. Smaller corners follow from it |
| `light`, `dark` | `text`, `muted`, `surface`, `border`, `accent` and the others |
| `accentFill` | Filled controls, when the accent is too bright for them |
| `series` | Up to six chart colours, in order. The accent does not colour charts, so set your own colour here as well |

## Check it

`checkBrand(brand)`, from `@parergon/react/brand`, returns what is hard to read: text below 4.5 to 1, and control edges below 3 to 1. It also lists values it ignored. An empty list is a pass for hex colours. Other ways of writing a colour are not measured.

It does not check that chart colours are distinct for people with colour blindness. Do that before you ship new ones.

## Light, dark or the reader's choice

`theme` on the provider is `"light"`, `"dark"` or `"system"`, which follows the reader's device and is the default.

## Beside your own styles

Rules of yours for plain elements, such as `section { padding: 16px }` or `button { background: purple }`, do not reach into our cards, charts and tables. Your own components inside an answer keep them. A rule with a class in it, such as `.bubble p { margin: 6px 0 }`, can still reach in: write `.bubble > p` where you mean your own paragraphs. `@parergon/react/tool-answer.css`, the one stylesheet for `ToolAnswer`, is strong enough that these do not reach in either.

## With Tailwind CSS

Parergon does not need Tailwind, and works beside it. Import both in your stylesheet:

```css app.css
@import "tailwindcss";
@import "@parergon/react/styles.css" layer(components);
```

`layer(components)` lets a Tailwind class on an answer win over our styles, as it does on your own components. Without it, classes for spacing and width still work, but text size and colour stay ours.

```tsx
<ParergonMessage className="mt-8 max-w-md text-lg" message={text} data={data} descriptors={descriptors} />
```

Tailwind's reset leaves answers alone: lists keep their bullets, headings their sizes and links their underline.

If you switch Tailwind's dark mode with a class, pass the same choice to `theme` on the provider. Parergon does not read the class.

### Tailwind 3

Import our styles straight after Tailwind's base:

```css app.css
@import "tailwindcss/base";
@import "@parergon/react/styles.css";
@import "tailwindcss/components";
@import "tailwindcss/utilities";
```

The order matters. If the base comes after our styles, filled buttons lose their colour in some versions, 3.3 among them.

Tried with Tailwind 4.3, 3.4 and 3.3.

## Go further with CSS

Everything is drawn from `--prg-*` properties on `.prg-message`. Set sizes and spacing in your own stylesheet. Leave colours, fonts and corners to `brand`, which handles light and dark and wins over a stylesheet:

```css theme.css
.prg-message {
  --prg-size-kpi: 2.25rem;
  --prg-pad: 20px;
}
```

Styles stay inside `.prg-message`, so nothing on your page changes. Components size themselves to the space they are in, not the window, so they work in a narrow chat panel.
