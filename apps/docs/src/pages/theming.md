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
| `series` | Up to six chart colours, in order |

## Check it

`checkBrand(brand)`, from `@parergon/react/brand`, returns what is hard to read: text below 4.5 to 1, and control edges below 3 to 1. It also lists values it ignored. An empty list is a pass for hex colours. Other ways of writing a colour are not measured.

It does not check that chart colours are distinct for people with colour blindness. Do that before you ship new ones.

## Light, dark or the reader's choice

`theme` on the provider is `"light"`, `"dark"` or `"system"`, which follows the reader's device and is the default.

## Go further with CSS

Everything is drawn from `--prg-*` properties on `.prg-message`. Set sizes and spacing in your own stylesheet. Leave colours, fonts and corners to `brand`, which handles light and dark and wins over a stylesheet:

```css theme.css
.prg-message {
  --prg-size-kpi: 2.25rem;
  --prg-pad: 20px;
}
```

Styles stay inside `.prg-message`, so nothing on your page changes. Components size themselves to the space they are in, not the window, so they work in a narrow chat panel.
