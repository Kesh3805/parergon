"use client";
/** Cards for shops, travel and money. Every sum, saving and duration is worked out from the record. */
import { formatDate, formatNumber } from "../catalog/format.js";
import { Icon } from "../icons.js";
import { isNumber, percent, plural, tidy, vars } from "../sets/shared.js";
import { any, Bar, Big, coin, Curve, daysBetween, Dropped, Facts, figure, flag, Head, inColumn, lasting, list, many, moment, Money, num, one, Picture, Pill, price, Quiet, text, unread } from "./card.js";

/** The stars a rating fills, of five. The figure is beside them for everyone. */
const Stars = ({ rating, reviews }: { readonly rating: number | undefined; readonly reviews?: number | undefined }) =>
  rating === undefined || rating < 0 || rating > 5 ? null : (
    <span className="prg-o-stars">
      <span aria-hidden="true" style={vars({ "--prg-share": rating / 5 })} />
      <strong>{formatNumber(rating)}</strong>
      <span className="prg-sr"> of 5</span>
      {reviews === undefined ? null : <bdi className="prg-o-quiet">{plural(reviews, "review").replace(/^\d+/, formatNumber(reviews))}</bdi>}
    </span>
  );

/* Shop ------------------------------------------------------------------------------------------ */

const Product = one(
  "Product",
  "One thing for sale. It works out the saving.",
  { name: text(["title", "product"], true), price: num(["amount"], true), was: num(["listPrice", "originalPrice", "oldPrice", "compareAtPrice"]), brand: text(["maker", "vendor"]), rating: num(["stars"]), reviews: num(["reviewCount"]), stock: any(["inStock", "stockCount", "available"]), note: text(["description", "summary"]), image: text(["imageUrl", "photo"]) },
  (r, { unit, id }) => {
    const saved = r.was !== undefined && r.was > r.price! ? tidy(r.was - r.price!) : 0;
    const stock = r.stock === false || (isNumber(r.stock) && r.stock <= 0) ? "Out of stock" : r.stock === true ? "In stock" : isNumber(r.stock) ? (r.stock < 10 ? `Only ${formatNumber(r.stock)} left` : "In stock") : undefined;
    return (
      <>
        <Picture src={r.image} alt={r.name!} />
        <div className="prg-o-lead">
          <div>
            <Head id={id} over={r.brand} name={r.name} under={r.note} />
            <Stars rating={r.rating} reviews={r.reviews} />
          </div>
        <p className="prg-o-price">
          <Big>{price(r.price!, unit)}</Big>
          {saved > 0 ? (
            <>
              <s>
                <span className="prg-sr">was </span>
                <Money value={r.was!} unit={unit} />
              </s>
              <Pill tone="good">Save {price(saved, unit)}</Pill>
            </>
          ) : null}
        </p>
        </div>
        {stock ? (
          <p className="prg-o-stock" data-out={stock === "Out of stock" || undefined}>
            <i aria-hidden="true" />
            {stock}
          </p>
        ) : null}
      </>
    );
  },
);

const LINE = { name: text(["item", "title", "product", "description"], true), price: num(["unitPrice"]), amount: num(["lineTotal", "total", "subtotal"]), quantity: num(["qty", "count"]) };
/** What tells an order's lines from any other list of items. */
const PRICED = { name: LINE.name, price: num(["unitPrice", "amount", "lineTotal"], true) };

const Receipt = one(
  "Receipt",
  "An order, bill or invoice. Each line has price (for one) with quantity, or amount (for the line). It multiplies and adds up, shows the total it was given, and says whether the two agree.",
  { items: list(["lines", "lineItems"], true, PRICED), store: text(["from", "merchant", "seller", "name"]), number: text(["order", "orderNumber", "orderId", "invoice", "invoiceNumber", "invoiceId", "id"]), date: text(["orderedAt", "orderDate", "placedAt", "issued", "invoiceDate", "createdAt"]), due: text(["dueDate"]), shipping: num(["delivery", "shippingCost", "shippingAmount", "shippingFee"]), tax: num(["vat", "taxAmount"]), tip: num(), discount: num(["discountAmount"]), total: num(["totalAmount", "grandTotal", "totalPrice", "amountDue"]), status: text(["orderStatus", "state"]) },
  (r, { title, unit: named, id, hides, read, currency }) => {
    const code = (u: string | undefined) => (u && /^[a-z]{3}$/i.test(u) ? u.toUpperCase() : u);
    const held = r.items!.map(currency);
    // A bill that names no currency is in that of its lines, when they agree.
    const unit = code(named) ?? (held.every((c) => typeof c === "string" && c === held[0]) ? held[0]! : undefined);
    const units = held.map((c) => (c === null ? null : (c ?? unit)));
    const mixed = new Set(units).size > 1 || units.includes(null);
    const rows = r.items!.map((x, i) => {
      const own = read(x, LINE);
      const worth = own.amount ?? (own.price === undefined || unread(own, "quantity", "amount") ? undefined : tidy(own.price * (own.quantity ?? 1)));
      return { ...own, worth, unit: units[i] ?? undefined };
    });
    const good = rows.filter((x) => x.name !== undefined && x.worth !== undefined);
    const bad = rows.length - good.length;
    const charges = ["shipping", "tax", "tip", "discount"] as const;
    // A sum is offered only when everything that goes into it could be read.
    const whole = rows.length > 0 && bad === 0 && !mixed && !unread(r, "total", ...charges) && !hides(["items", "total", ...charges]) && !hides(["price", "amount", "quantity"], LINE);
    const goods = tidy(good.reduce((n, x) => n + x.worth!, 0));
    const more = charges.flatMap((name) => (r[name] === undefined ? [] : [[name, name === "discount" ? -Math.abs(r[name]) : r[name]] as const]));
    const sum = tidy(more.reduce((n, [, v]) => n + v, goods));
    const same = (n: number) => r.total !== undefined && Math.abs(r.total - n) < 0.5 * 10 ** -coin(unit);
    // The total may be the lines without the tax: because they hold it already, or because it comes on top. The bill does not say which.
    const within = whole && r.tax !== undefined && r.tax !== 0 && !same(sum) && same(tidy(sum - r.tax));
    const total = r.total ?? (whole ? sum : undefined);
    const date = moment(r.date);
    const money = inColumn([...good.flatMap((x) => [x.worth!, x.quantity !== undefined && x.quantity !== 1 ? (x.price ?? 0) : 0]), ...more.map(([, v]) => v), total ?? 0], unit);
    const label = { shipping: "Shipping", tax: "Tax", tip: "Tip", discount: "Discount" };
    const each = (x: (typeof good)[number], v: number) => (mixed ? price(v, x.unit) : money(v));
    return (
      <>
        <Head id={id} name={title ?? r.store ?? "Receipt"} under={[r.number, date.text].filter(Boolean).join(", ")} aside={r.status ? <Pill>{r.status}</Pill> : null} />
        <ul className="prg-receipt-lines">
          {good.map((x, i) => (
            <li key={i}>
              <span>
                {x.name}
                {x.quantity !== undefined && x.quantity !== 1 ? (
                  <small>
                    <bdi>{x.price !== undefined && tidy(x.price * x.quantity) === x.worth ? `${price(x.quantity)} × ${each(x, x.price)}` : `Quantity ${price(x.quantity)}`}</bdi>
                  </small>
                ) : null}
              </span>
              <bdi>{each(x, x.worth!)}</bdi>
            </li>
          ))}
        </ul>
        {more.length > 0 ? (
          <dl className="prg-receipt-more">
            {[...(whole ? [["Subtotal", goods] as const] : []), ...more.map(([name, v]) => [label[name], v] as const)].map(([name, v]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  <bdi>{money(v)}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {total === undefined ? null : (
          <p className="prg-receipt-total">
            <span>
              Total
              {/* Said when it is right too: "is this bill correct?" is a question, and silence is no answer. */}
              {whole && r.total !== undefined && same(sum) && good.length + more.length > 1 ? (
                <small>
                  <Icon name="check" />
                  {" Adds up"}
                </small>
              ) : null}
            </span>
            <Big>{money(total)}</Big>
          </p>
        )}
        {within ? <p className="prg-x-note">The total is the lines without the tax.</p> : null}
        {mixed ? <p className="prg-x-note">{units.includes(null) ? "A currency here is not known" : "These are in different currencies"}, so they are not added up.</p> : null}
        {bad > 0 ? <p className="prg-x-note">{plural(bad, "line")} without a price that can be read{total === undefined ? ", so there is no total" : ""}.</p> : total === undefined && !mixed ? <p className="prg-x-note">Part of this is missing or withheld, so there is no total.</p> : null}
        {whole && r.total !== undefined && !same(sum) && !within ? (
          // Opened, it marks every amount that was added and says how far out the total is.
          <details className="prg-o-alert prg-receipt-check">
            <summary>
              <Icon name="warning" />
              <span>
                The lines here add up to {money(sum)}, not {money(r.total)}.
              </span>
            </summary>
            <dl>
              {(
                [
                  ["Added up here", sum],
                  ["On the bill", r.total],
                  [r.total > sum ? "Too much by" : "Too little by", tidy(Math.abs(r.total - sum))],
                ] as const
              ).map(([name, v]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>
                    <bdi>{money(v)}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        ) : null}
        {r.due ? <Quiet>Due {moment(r.due).text}</Quiet> : null}
      </>
    );
  },
);

const EVENT = { what: text(["status", "event", "title", "name", "label", "description", "message", "details", "activity"], true), when: text(["at", "time", "date", "timestamp", "createdAt"]), where: text(["location", "place"]), done: flag(["complete", "completed"]) };

const Parcel = one(
  "Parcel",
  "Where a delivery is. Each event has happened unless it says done: false. Events with times may come newest or oldest first; without, oldest first.",
  { events: list(["steps", "history", "updates", "checkpoints"], true, EVENT), number: text(["tracking", "trackingNumber", "trackingCode", "trackingId", "id"]), carrier: text(["courier", "company"]), from: text(["origin"]), to: text(["destination"]), eta: text(["arrives", "expected", "deliveryDate", "estimatedDelivery", "expectedDelivery"]) },
  (r, { title, id, hides, read }) => {
    const events = r.events!.map((e) => read(e, EVENT)).filter((e) => e.what !== undefined);
    const lost = r.events!.length - events.length;
    const times = events.map((e) => moment(e.when)).flatMap(({ at, day, clock }) => (day ? [at ?? Date.parse(`${day}T${clock ?? "00:00"}Z`)] : []));
    if (times.length > 1 && times[0]! > times[times.length - 1]!) events.reverse();
    // Without times, steps still to come at the top mean the newest is first.
    else if (times.length === 0 && events.length > 1 && events[0]!.done === false && events[events.length - 1]!.done !== false) events.reverse();
    // Where it is now cannot be said around an event, or a "done", that is missing here.
    const unsure = lost > 0 || events.some((e) => unread(e, "done")) || hides(["events"]) || hides(["what", "done"], EVENT);
    const now = unsure ? -1 : events.reduce((n, e, i) => (e.done === false ? n : i), -1);
    const last = events[now];
    const eta = moment(r.eta);
    const year = eta.year;
    return (
      <>
        <Head id={id} over={title ?? (r.eta ? `Expected ${eta.text}` : now < 0 ? undefined : now < events.length - 1 ? "On its way" : "Latest update")} name={unsure ? "Not known where it is" : (last?.what ?? "Not sent yet")} under={[r.carrier, r.number].filter(Boolean).join(" ")} />
        {/* How far along it is can be drawn only when the steps ahead are known. */}
        {!unsure && now < events.length - 1 ? (
          <div className="prg-parcel-way">
            <span>{r.from}</span>
            <Bar share={Math.max(0, now) / Math.max(1, events.length - 1)} />
            <span>{r.to}</span>
          </div>
        ) : r.from && r.to ? (
          <Quiet>{`${r.from} to ${r.to}`}</Quiet>
        ) : null}
        <ol className="prg-parcel-events">
          {[...events].reverse().map((e, i) => {
            const at = events.length - 1 - i;
            return (
              <li key={at} data-done={(e.done !== false && !unread(e, "done")) || undefined} data-now={at === now || undefined}>
                <span>
                  {e.what}
                  {e.done === false ? <span className="prg-sr"> (not yet)</span> : null}
                  {e.where ? <small>{e.where}</small> : null}
                </span>
                <bdi>{moment(e.when, year).text}</bdi>
              </li>
            );
          })}
        </ol>
        <Dropped count={lost} what="event" />
      </>
    );
  },
);

/* Travel ---------------------------------------------------------------------------------------- */

const Flight = one(
  "Flight",
  "A flight, train or bus, as a boarding pass. Times are the local time at each end; with an offset, such as 2026-06-03T09:30+02:00, it works out how long it takes.",
  { from: text(["origin", "departureAirport"], true), to: text(["destination", "arrivalAirport"], true), depart: text(["departure", "departs", "departureTime"], true), arrive: text(["arrival", "arrives", "arrivalTime"]), fromCity: text(["originCity"]), toCity: text(["destinationCity"]), number: text(["flight", "flightNumber", "train"]), carrier: text(["airline", "operator"]), gate: text(["platform"]), seat: text(), terminal: text(), boarding: text(["boards", "boardingTime"]), class: text(["cabin"]), passenger: text(["traveller", "traveler"]), status: text(), price: num(["fare"]) },
  (r, { unit, id }) => {
    const [a, b] = [moment(r.depart), moment(r.arrive)];
    const nights = daysBetween(a.day, b.day);
    const minutes = a.at !== undefined && b.at !== undefined && b.at > a.at ? (b.at - a.at) / 60_000 : undefined;
    const tone = /delay|cancel|divert|miss|late/i.test(r.status ?? "") ? "bad" : /^(on time|confirmed|boarding|landed|arrived|departed)$/i.test(r.status ?? "") ? "good" : undefined;
    return (
      <>
        <Head id={id} over={a.date} name={[r.carrier, r.number].filter(Boolean).join(" ") || `${r.from} to ${r.to}`} aside={r.status ? <Pill tone={tone}>{r.status}</Pill> : null} />
        <div className="prg-flight-way" data-long={Math.max(r.from!.length, r.to!.length) > 4 || undefined}>
          <p>
            <strong>{r.from}</strong>
            <bdi>{[a.clock ?? r.depart, a.utc].filter(Boolean).join(" ")}</bdi>
            {r.fromCity ? <small>{r.fromCity}</small> : null}
          </p>
          <p className="prg-flight-line">
            <i aria-hidden="true" />
            {minutes === undefined ? <span className="prg-sr">to</span> : <bdi>{lasting(minutes)}</bdi>}
          </p>
          <p>
            <strong>{r.to}</strong>
            <bdi>
              {r.arrive ? [b.clock ?? r.arrive, b.utc].filter(Boolean).join(" ") : null}
              {nights ? <sup>{nights > 0 ? `+${nights}` : `−${-nights}`}</sup> : null}
            </bdi>
            {r.toCity ? <small>{r.toCity}</small> : null}
          </p>
        </div>
        <div className="prg-o-stub">
          <Facts of={[["Boarding", moment(r.boarding).clock ?? r.boarding], ["Terminal", r.terminal], ["Gate", r.gate], ["Seat", r.seat], ["Class", r.class], ["Passenger", r.passenger], ["Price", r.price === undefined ? undefined : price(r.price, unit)]]} />
        </div>
      </>
    );
  },
);

const Stay = one(
  "Stay",
  "A hotel or rental booking. night is the price of one night, total the price of the stay. It counts the nights and works out what they cost.",
  { name: text(["hotel", "title", "property"], true), checkIn: text(["arrive", "from", "start"]), checkOut: text(["depart", "to", "end"]), night: num(["pricePerNight", "nightly", "nightlyRate"]), total: num(["totalPrice"]), rating: num(["stars"]), reviews: num(["reviewCount"]), address: text(["location", "area"]), room: text(["roomType"]), guests: num(), note: text(["description"]), image: text(["imageUrl", "photo"]) },
  (r, { unit, id }) => {
    const [a, b] = [moment(r.checkIn), moment(r.checkOut)];
    const n = daysBetween(a.day, b.day);
    const nights = n !== undefined && n > 0 ? n : undefined;
    return (
      <>
        <Picture src={r.image} alt={r.name!} />
        <Head id={id} over={r.address} name={r.name} under={r.note} />
        <Stars rating={r.rating} reviews={r.reviews} />
        {a.date || b.date ? (
          <div className="prg-stay-dates">
            <p>
              <small>Check in</small>
              <strong>{a.date ?? "Not set"}</strong>
            </p>
            <Pill>{nights ? plural(nights, "night") : "to"}</Pill>
            <p>
              <small>Check out</small>
              <strong>{b.date ?? "Not set"}</strong>
            </p>
          </div>
        ) : null}
        <Facts of={[["Room", r.room], ["Guests", r.guests === undefined ? undefined : formatNumber(r.guests)], ["A night", r.night === undefined ? undefined : price(r.night, unit)], [nights ? plural(nights, "night") : "", r.night !== undefined && nights ? price(tidy(r.night * nights), unit) : undefined], ["Total", r.total === undefined ? undefined : price(r.total, unit)]]} />
      </>
    );
  },
);

const HOUR = { time: text(["hour", "at"], true), temperature: num(["temp", "t"], true), rain: num(["chanceOfRain", "rainChance", "precipitationProbability"]), sky: text(["condition"]) };

const Forecast = one(
  "Forecast",
  "The weather at a place. hours: a list of {time, temperature, rain: the chance in %}.",
  { place: text(["city", "location", "name"], true), temperature: num(["temp", "now", "current"], true), feels: num(["feelsLike"]), high: num(["max"]), low: num(["min"]), sky: text(["condition", "summary"]), hours: list(["hourly"]), wind: text(), degrees: text(["scale"]) },
  (r, { id, unit, read }) => {
    const hours = (r.hours ?? []).map((h) => read(h, HOUR)).filter((h) => h.time !== undefined && h.temperature !== undefined);
    const mark = `°${/^f|fahrenheit/i.test(r.degrees ?? unit ?? "") ? "F" : /^c|celsius/i.test(r.degrees ?? unit ?? "") ? "C" : ""}`;
    const t = (v: number) => `${formatNumber(v)}°`;
    const every = Math.max(1, Math.ceil(hours.length / 8));
    return (
      <>
        <Head id={id} name={r.place} under={r.sky} aside={r.high !== undefined && r.low !== undefined ? <Pill>{`${t(r.low)} to ${t(r.high)}`}</Pill> : null} />
        <p className="prg-forecast-now">
          <strong>{`${formatNumber(r.temperature!)}${mark}`}</strong>
          {r.feels !== undefined && r.feels !== r.temperature ? <bdi className="prg-o-quiet">Feels like {t(r.feels)}</bdi> : null}
          {r.wind ? <bdi className="prg-o-quiet">Wind {r.wind}</bdi> : null}
        </p>
        {hours.length > 1 ? (
          <div className="prg-forecast-hours">
            <Curve values={hours.map((h) => h.temperature!)} tall={56} />
            <ol>
              {hours
                .filter((_, i) => i % every === 0)
                .map((h, i) => (
                  <li key={i}>
                    <strong>{t(h.temperature!)}</strong>
                    <small>{moment(h.time).clock ?? h.time}</small>
                    {h.rain !== undefined ? (
                      <small>
                        <span className="prg-sr">rain </span>
                        {formatNumber(h.rain, "%")}
                      </small>
                    ) : null}
                  </li>
                ))}
            </ol>
          </div>
        ) : null}
      </>
    );
  },
);

/* Money ----------------------------------------------------------------------------------------- */

/** Rows a list draws; its sums are over all of them. */
const MAX_ROWS = 200;

const OUT = /^(out|outflow|outgoing|debit|withdrawal|expense|payment|purchase|fee|charge|sent)$/i;
const IN = /^(in|inflow|incoming|credit|deposit|income|received|refund)$/i;

const Ledger = many(
  "Ledger",
  "Money in and out, day by day. A negative amount is money out. When every amount is positive, direction says which way each went: in or out.",
  { name: text(["merchant", "description", "payee", "title"], true), amount: num(["value"], true), date: text(["day", "postedAt", "when"]), category: text(), direction: text(["type"]) },
  (given, { title, unit, unitOf, mixed, whole, hides, id }) => {
    const signs = given.some((r) => r.amount! < 0);
    const rows = given.map((r) => {
      const says = OUT.test(r.direction ?? "") ? -1 : IN.test(r.direction ?? "") ? 1 : r.direction === undefined && !unread(r, "direction") ? 0 : undefined;
      // A minus always means out. Beside amounts with signs, a word that goes against the sign settles nothing.
      const way = r.amount! < 0 ? -1 : signs ? (says === -1 ? undefined : 1) : says === 0 ? 1 : says;
      return { ...r, unit: unitOf(r), amount: way === -1 ? -Math.abs(r.amount!) : r.amount!, way };
    });
    const clear = rows.every((r) => r.way !== undefined);
    // Nothing is added across currencies, nor around an amount that was withheld.
    const adds = !mixed && whole && clear && !hides(["amount"]);
    const sum = (of: typeof rows) => tidy(of.reduce((n, r) => n + r.amount!, 0));
    const money = inColumn(rows.map((r) => r.amount!), unit);
    const signed = (v: number, own = money) => `${v > 0 ? "+" : ""}${own(v)}`;
    const shown = rows.slice(0, MAX_ROWS);
    const dayOf = (r: (typeof rows)[number]) => moment(r.date).day ?? r.date ?? "";
    const days = [...new Set(shown.map(dayOf))];
    // Dates of another kind cannot be put in order, so they keep the order they came in.
    if (days.every((d) => d === "" || formatDate(d))) days.sort((a, b) => b.localeCompare(a));
    const [into, out] = [sum(rows.filter((r) => r.amount! > 0)), sum(rows.filter((r) => r.amount! < 0))];
    return (
      <>
        <Head id={id} name={title ?? "Transactions"} aside={adds && into !== 0 && out !== 0 ? <bdi className="prg-o-quiet">{signed(sum(rows))} overall</bdi> : null} />
        {adds ? <div className="prg-ledger-sums">
          <p>
            <small>In</small>
            <strong>{money(into)}</strong>
          </p>
          <p>
            <small>Out</small>
            <strong>{money(Math.abs(out))}</strong>
          </p>
          <span className="prg-ledger-split" aria-hidden="true" style={vars({ "--prg-share": into - out > 0 ? into / (into - out) : 0 })} />
        </div> : null}
        {days.map((day) => {
          const here = shown.filter((r) => dayOf(r) === day);
          return (
            <section key={day}>
              {day ? (
                <h4>
                  {formatDate(day) ?? day}
                  {adds && here.length > 1 && shown.length === rows.length ? <bdi>{signed(sum(here))}</bdi> : null}
                </h4>
              ) : null}
              <ul>
                {here.map((r, i) => (
                  <li key={i}>
                    <i aria-hidden="true">{[...r.name!][0]!.toUpperCase()}</i>
                    <span>
                      {r.name}
                      {r.category ? <small>{r.category}</small> : null}
                    </span>
                    <strong data-in={(r.way === 1 && r.amount! > 0) || undefined}>{(r.way === undefined ? (v: number, own = money) => own(v) : signed)(r.amount!, mixed ? (v) => price(v, r.unit) : money)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {rows.length > shown.length ? <p className="prg-x-note">{formatNumber(rows.length - shown.length)} more are not shown{adds ? ", and are in the sums" : ""}.</p> : null}
        {mixed ? <p className="prg-x-note">{mixed}</p> : null}
        {clear ? null : <p className="prg-x-note">For some of these it is not known whether the money came in or went out, so they are not added up.</p>}
      </>
    );
  },
);

const Budget = many(
  "Budget",
  "What was spent of each limit, and what is left.",
  { name: text(["category", "title"], true), spent: num(["used", "actual"], true), limit: num(["budget", "planned", "cap"], true) },
  (rows, { title, unit, unitOf, mixed, whole, hides, id }) => {
    const adds = !mixed && whole && !hides(["spent", "limit"]);
    const [spent, limit] = [tidy(rows.reduce((n, r) => n + r.spent!, 0)), tidy(rows.reduce((n, r) => n + r.limit!, 0))];
    const left = tidy(limit - spent);
    const says = (n: number, own = unit) => `${price(Math.abs(n), own)} ${n < 0 ? "over" : "left"}`;
    return (
      <>
        <Head id={id} name={title ?? "Budget"} />
        {adds ? <><p className="prg-budget-left">
          <Big>{says(left)}</Big>
          <bdi className="prg-o-quiet">
            {price(spent, unit)} of {price(limit, unit)} spent
          </bdi>
        </p>
        <Bar share={limit > 0 ? spent / limit : spent > 0 ? 1 : 0} /></> : null}
        <ul className="prg-budget-rows">
          {rows.map((r, i) => {
            const over = r.spent! > r.limit!;
            return (
              <li key={i}>
                <span>{r.name}</span>
                <span className="prg-budget-says" data-over={over || undefined}>
                  <bdi>{says(tidy(r.limit! - r.spent!), unitOf(r))}</bdi>
                </span>
                <Bar share={r.limit! > 0 ? r.spent! / r.limit! : r.spent! > 0 ? 1 : 0} i={i + 1} />
              </li>
            );
          })}
        </ul>
      </>
    );
  },
);

const Quote = one(
  "Quote",
  "The price of a share, coin or rate. It works out the change since previous. history: a list of numbers, oldest first.",
  { name: text(["company", "symbol", "ticker"], true), price: num(["last", "rate"], true), symbol: text(["ticker", "code"]), previous: num(["previousClose"]), low: num(["dayLow"]), high: num(["dayHigh"]), history: list(["prices", "series"]), asOf: text(["updated", "time", "at"]) },
  (r, { unit, id, read }) => {
    const change = r.previous === undefined ? undefined : tidy(r.price! - r.previous);
    const history = (r.history ?? []).map((h) => figure(h) ?? read(h, { value: num(["price", "close"]) }).value).filter(isNumber);
    const way = change === undefined || change === 0 ? "flat" : change > 0 ? "up" : "down";
    return (
      <>
        <Head id={id} name={r.name} over={r.symbol === r.name ? undefined : r.symbol} under={r.asOf ? `At ${moment(r.asOf).text}` : undefined} />
        <p className="prg-quote-now">
          <Big>{price(r.price!, unit)}</Big>
          {change === undefined ? null : (
            <span data-way={way}>
              <Icon name={way} />
              <bdi>
                {price(Math.abs(change), unit)}
                {r.previous! > 0 ? ` (${Math.abs(change) < r.previous! && Math.abs(change) / r.previous! < 0.9995 && Math.abs(change) / r.previous! >= 0.0001 ? formatNumber(Math.round((10000 * Math.abs(change)) / r.previous!) / 100, "%") : percent(Math.abs(change), r.previous!)})` : ""}
              </bdi>
              <span className="prg-sr"> {way}</span>
            </span>
          )}
        </p>
        <div data-way={way} className="prg-quote-curve">
          <Curve values={history} tall={88} />
        </div>
        {r.low !== undefined && r.high !== undefined && r.high > r.low ? (
          <div className="prg-quote-day">
            <bdi>
              <small>Low</small> {price(r.low, unit)}
            </bdi>
            <span aria-hidden="true" style={vars({ "--prg-share": Math.min(1, Math.max(0, (r.price! - r.low) / (r.high - r.low))) })}>
              <i />
            </span>
            <bdi>
              <small>High</small> {price(r.high, unit)}
            </bdi>
          </div>
        ) : null}
      </>
    );
  },
);

export const trade = { Product, Receipt, Parcel, Flight, Stay, Forecast, Ledger, Budget, Quote };
