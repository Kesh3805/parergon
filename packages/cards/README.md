# @parergon/cards

Turn AI responses into interfaces. An SDK for React and Angular that draws charts, tables, cards and forms from your app's own data, in answers people can edit.

Install it with `npm install @parergon/cards@alpha`. It is an alpha: names and props may still change.

The cards beside Parergon's built-in catalog, for renderers other than React: seven sets of figures and charts, 26 business cards, a card a model can design, and the agent cards. `@parergon/angular` uses them, and an Angular app needs only `@parergon/angular/extras`, `/packs` and `/agents`.

They are drawn from the source of `@parergon/react`, bundled with a small renderer (Preact), so a card is the same everywhere. There is no React in them. To draw one yourself:

```ts
import { mount } from "@parergon/cards";
import { extraCatalog } from "@parergon/cards/extras";

const card = mount(extraCatalog.Total.component, element, (error) => console.warn(error));
card.draw(view); // again whenever its data changes
card.remove();
```

Apache-2.0. Preact is under the MIT License; see NOTICE.
