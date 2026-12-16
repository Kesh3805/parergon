import { brands, ParergonMessage, ParergonProvider, type Brand, type NormalizedMessageInput } from "@parergon/react";
import { checkBrand } from "@parergon/react/brand";
import { useState } from "react";

const acme: Brand = {
  ...brands.harbor,
  name: "Acme",
  radius: "12px",
  light: { ...brands.harbor.light, accent: "#7a1fa2", series: ["#7a1fa2", "#c2410c"] },
  dark: { ...brands.harbor.dark, accent: "#d9a3ee", accentContrast: "#2b0a3a", series: ["#b565d8", "#e46f24"] },
};
console.log(checkBrand(acme)); // [] when nothing is too faint to read

const all: Brand[] = [brands.gallery, brands.harbor, brands.ember, brands.graphite, acme];

const message: NormalizedMessageInput = {
  id: "brand",
  parts: [
    {
      type: "surface",
      id: "brand",
      surface: {
        id: "brand",
        revision: 0,
        rootId: "card",
        nodes: {
          card: { id: "card", type: "Card", props: {}, children: ["used", "warn"] },
          used: { id: "used", type: "Gauge", props: { label: "Seats used", value: { path: "/used" }, max: { path: "/seats" } } },
          warn: { id: "warn", type: "Slider", props: { label: "Warn me at", unit: "%", stateKey: "warn", min: 50, max: 100, defaultValue: 90 } },
        },
      },
    },
  ],
};

export default function Theming() {
  const [brand, setBrand] = useState<Brand>(acme);
  return (
    <ParergonProvider brand={brand}>
      <ParergonMessage message={message} data={{ used: 31, seats: 40 }} />
      <p className="picks" role="group" aria-label="Brand">
        {all.map((b) => (
          <button key={b.name} type="button" aria-pressed={b === brand} onClick={() => setBrand(b)}>
            {b.name}
          </button>
        ))}
      </p>
    </ParergonProvider>
  );
}
