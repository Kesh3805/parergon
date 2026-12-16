"use client";
/** Cards for shops, travel and money. Every sum, saving and duration is worked out from the record. */
import { formatDate, formatNumber } from "../catalog/format.js";
import { Icon } from "../icons.js";
import { isNumber, percent, plural, tidy, vars } from "../sets/shared.js";
import { any, Bar, Curve, daysBetween, Facts, Head, inColumn, lasting, list, many, moment, Money, num, one, Picture, Pill, price, Quiet, read, text } from "./card.js";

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
  { name: text(["title", "product"], true), price: num(["amount"], true), was: num(["listPrice", "originalPrice", "oldPrice", "compareAtPrice"]), brand: text(["maker", "vendor"]), rating: num(["stars"]), reviews: num(["reviewCount"]), stock: any(["inStock", "quantity", "available"]), note: text(["description", "summary"]), image: text(["imageUrl", "photo"]) },
  (r, { unit, id }) => {
    const saved = r.was !== undefined && r.was > r.price! ? tidy(r.was - r.price!) : 0;
    const stock = r.stock === false || r.stock === 0 ? "Out of stock" : r.stock === true ? "In stock" : isNumber(r.stock) ? (r.stock < 10 ? `Only ${formatNumber(r.stock)} left` : "In stock") : undefined;
    return (
      <>
        <Picture src={r.image} alt={r.name!} />
        <div className="prg-o-lead">
          <div>
            <Head id={id} over={r.brand} name={r.name} under={r.note} />
            <Stars rating={r.rating} reviews={r.reviews} />
          </div>
        <p className="prg-o-price">
          <strong className="prg-o-big">
            <Money value={r.price!} unit={unit} />
          </strong>
          {saved > 0 ? (
            <>
              <s>
                <span className="prg-sr">was </span>
                <Money value={r.was!} unit={unit} />
              </s>
              <Pill tone="good">Save {formatNumber(saved, unit)}</Pill>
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

const LINE = { name: text(["item", "title", "product", "description"], true), price: num(["unitPrice", "amount"], true), quantity: num(["qty", "count"]) };

const Receipt = one(
  "Receipt",
  "An order, bill or invoice. It multiplies, adds up, and says when a total it was given does not match.",
  { items: list(["lines", "lineItems"], true), store: text(["from", "merchant", "seller", "name"]), number: text(["order", "orderNumber", "invoice", "id"]), date: text(["orderedAt", "issued"]), due: text(["dueDate"]), shipping: num(["delivery"]), tax: num(["vat"]), tip: num(), discount: num(), total: num(["amountDue"]), status: text() },
  (r, { title, unit, id }) => {
    const lines = r.items!.map((x) => read(x, LINE));
    const good = lines.filter((x) => x.name !== undefined && x.price !== undefined);
    const bad = lines.length - good.length;
    const goods = tidy(good.reduce((n, x) => n + x.price! * (x.quantity ?? 1), 0));
    const extra: readonly (readonly [string, number | undefined])[] = [["Shipping", r.shipping], ["Tax", r.tax], ["Tip", r.tip], ["Discount", r.discount === undefined ? undefined : -Math.abs(r.discount)]];
    const more = extra.flatMap(([name, v]) => (v === undefined ? [] : [[name, v] as const]));
    const sum = Math.round(100 * more.reduce((n, [, v]) => n + v, goods)) / 100;
    const date = moment(r.date);
    const money = inColumn([goods, sum, ...good.map((x) => x.price!), ...more.map(([, v]) => v), r.total ?? 0], unit);
    return (
      <>
        <Head id={id} name={title ?? r.store ?? "Receipt"} under={[r.number, date.date ?? date.text].filter(Boolean).join(", ")} aside={r.status ? <Pill>{r.status}</Pill> : null} />
        <ul className="prg-receipt-lines">
          {good.map((x, i) => (
            <li key={i}>
              <span>
                {x.name}
                {(x.quantity ?? 1) !== 1 ? (
                  <small>
                    <bdi>
                      {formatNumber(x.quantity!)} × {money(x.price!)}
                    </bdi>
                  </small>
                ) : null}
              </span>
              <bdi>{money(tidy(x.price! * (x.quantity ?? 1)))}</bdi>
            </li>
          ))}
        </ul>
        {more.length > 0 ? (
          <dl className="prg-receipt-more">
            {([["Subtotal", goods], ...more] as const).map(([name, v]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  <bdi>{money(v)}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {bad > 0 ? (
          <p className="prg-x-note">{plural(bad, "line")} without a price, so there is no total.</p>
        ) : (
          <p className="prg-receipt-total">
            <span>Total</span>
            <strong className="prg-o-big">
              <bdi>{money(sum)}</bdi>
            </strong>
          </p>
        )}
        {bad === 0 && r.total !== undefined && Math.abs(r.total - sum) > 0.005 ? (
          <p className="prg-o-alert">
            <Icon name="warning" />
            The total given was {money(r.total)}. The lines add up to {money(sum)}.
          </p>
        ) : null}
        {r.due ? <Quiet>Due {moment(r.due).date ?? r.due}</Quiet> : null}
      </>
    );
  },
);

const EVENT = { what: text(["status", "event", "title", "name", "label"], true), when: text(["at", "time", "date", "timestamp"]), where: text(["location", "place"]), done: any(["complete", "completed"]) };

const Parcel = one(
  "Parcel",
  "Where a delivery is. Each event has happened unless it says done: false. Events with times may come newest or oldest first; without, oldest first.",
  { events: list(["steps", "history", "updates"], true), number: text(["tracking", "trackingNumber", "id"]), carrier: text(["courier", "company"]), from: text(["origin"]), to: text(["destination"]), eta: text(["arrives", "expected", "deliveryDate"]) },
  (r, { title, id }) => {
    const events = r.events!.map((e) => read(e, EVENT)).filter((e) => e.what !== undefined);
    const times = events.map((e) => moment(e.when)).flatMap(({ at, day, clock }) => (day ? [at ?? Date.parse(`${day}T${clock ?? "00:00"}Z`)] : []));
    if (times.length > 1 && times[0]! > times[times.length - 1]!) events.reverse();
    const done = events.filter((e) => e.done !== false).length;
    const last = events[done - 1];
    const eta = moment(r.eta);
    return (
      <>
        <Head id={id} over={title ?? (r.eta ? `Expected ${eta.text}` : done === 0 ? undefined : done < events.length ? "On its way" : "Latest update")} name={last?.what ?? "Not sent yet"} under={[r.carrier, r.number].filter(Boolean).join(" ")} />
        {/* How far along it is can be drawn only when the steps ahead are known. */}
        {done < events.length ? (
          <div className="prg-parcel-way">
            <span>{r.from}</span>
            <Bar share={Math.max(0, done - 1) / Math.max(1, events.length - 1)} />
            <span>{r.to}</span>
          </div>
        ) : r.from && r.to ? (
          <Quiet>{`${r.from} to ${r.to}`}</Quiet>
        ) : null}
        <ol className="prg-parcel-events">
          {[...events].reverse().map((e, i) => {
            const at = events.length - 1 - i;
            return (
              <li key={at} data-done={at < done || undefined} data-now={at === done - 1 || undefined}>
                <span>
                  {e.what}
                  {at < done ? null : <span className="prg-sr"> (not yet)</span>}
                  {e.where ? <small>{e.where}</small> : null}
                </span>
                <bdi>{moment(e.when).text}</bdi>
              </li>
            );
          })}
        </ol>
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
    const late = r.status && /delay|cancel|divert/i.test(r.status);
    return (
      <>
        <Head id={id} over={a.date} name={[r.carrier, r.number].filter(Boolean).join(" ") || `${r.from} to ${r.to}`} aside={r.status ? <Pill tone={late ? "bad" : "good"}>{r.status}</Pill> : null} />
        <div className="prg-flight-way" data-long={Math.max(r.from!.length, r.to!.length) > 4 || undefined}>
          <p>
            <strong>{r.from}</strong>
            <bdi>{a.clock ?? r.depart}</bdi>
            {r.fromCity ? <small>{r.fromCity}</small> : null}
          </p>
          <p className="prg-flight-line">
            <i aria-hidden="true" />
            {minutes === undefined ? <span className="prg-sr">to</span> : <bdi>{lasting(minutes)}</bdi>}
          </p>
          <p>
            <strong>{r.to}</strong>
            <bdi>
              {r.arrive ? (b.clock ?? r.arrive) : null}
              {nights ? <sup>{nights > 0 ? `+${nights}` : `−${-nights}`}</sup> : null}
            </bdi>
            {r.toCity ? <small>{r.toCity}</small> : null}
          </p>
        </div>
        <div className="prg-o-stub">
          <Facts of={[["Boarding", moment(r.boarding).clock ?? r.boarding], ["Terminal", r.terminal], ["Gate", r.gate], ["Seat", r.seat], ["Class", r.class], ["Passenger", r.passenger], ["Price", r.price === undefined ? undefined : formatNumber(r.price, unit)]]} />
        </div>
      </>
    );
  },
);

const Stay = one(
  "Stay",
  "A hotel or rental booking. It counts the nights and works out what they cost.",
  { name: text(["hotel", "title", "property"], true), checkIn: text(["arrive", "from", "start"]), checkOut: text(["depart", "to", "end"]), night: num(["pricePerNight", "nightly", "rate", "price"]), rating: num(["stars"]), reviews: num(["reviewCount"]), address: text(["location", "area"]), room: text(["roomType"]), guests: num(), note: text(["description"]), image: text(["imageUrl", "photo"]) },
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
        <Facts of={[["Room", r.room], ["Guests", r.guests === undefined ? undefined : formatNumber(r.guests)], ["A night", r.night === undefined ? undefined : formatNumber(r.night, unit)], [nights ? plural(nights, "night") : "In all", r.night !== undefined && nights ? <b key="t">{formatNumber(tidy(r.night * nights), unit)}</b> : undefined]]} />
      </>
    );
  },
);

const HOUR = { time: text(["hour", "at"], true), temperature: num(["temp", "t"], true), rain: num(["precipitation", "chanceOfRain", "pop"]), sky: text(["condition"]) };

const Forecast = one(
  "Forecast",
  "The weather at a place. hours: a list of {time, temperature, rain in %}.",
  { place: text(["city", "location", "name"], true), temperature: num(["temp", "now", "current"], true), feels: num(["feelsLike"]), high: num(["max"]), low: num(["min"]), sky: text(["condition", "summary"]), hours: list(["hourly"]), wind: text(), degrees: text(["scale"]) },
  (r, { id, unit }) => {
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

const Ledger = many(
  "Ledger",
  "Money in and out, day by day. A negative amount is money out.",
  { name: text(["merchant", "description", "payee", "title"], true), amount: num(["value"], true), date: text(["day", "postedAt", "when"]), category: text(["type"]) },
  (rows, { title, unit, id }) => {
    const sum = (of: typeof rows) => tidy(of.reduce((n, r) => n + r.amount!, 0));
    const money = inColumn(rows.map((r) => r.amount!), unit);
    const signed = (v: number) => `${v > 0 ? "+" : ""}${money(v)}`;
    const dayOf = (r: (typeof rows)[number]) => moment(r.date).day ?? r.date ?? "";
    const days = [...new Set(rows.map(dayOf))].sort((a, b) => b.localeCompare(a));
    const [into, out] = [sum(rows.filter((r) => r.amount! > 0)), sum(rows.filter((r) => r.amount! < 0))];
    return (
      <>
        <Head id={id} name={title ?? "Transactions"} aside={into !== 0 && out !== 0 ? <bdi className="prg-o-quiet">{signed(sum(rows))} overall</bdi> : null} />
        <div className="prg-ledger-sums">
          <p>
            <small>In</small>
            <strong>{money(into)}</strong>
          </p>
          <p>
            <small>Out</small>
            <strong>{money(Math.abs(out))}</strong>
          </p>
          <span className="prg-ledger-split" aria-hidden="true" style={vars({ "--prg-share": into - out > 0 ? into / (into - out) : 0 })} />
        </div>
        {days.map((day) => {
          const here = rows.filter((r) => dayOf(r) === day);
          return (
            <section key={day}>
              {day ? (
                <h4>
                  {formatDate(day) ?? day}
                  {here.length > 1 ? <bdi>{signed(sum(here))}</bdi> : null}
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
                    <strong data-in={r.amount! > 0 || undefined}>{signed(r.amount!)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </>
    );
  },
);

const Budget = many(
  "Budget",
  "What was spent of each limit, and what is left.",
  { name: text(["category", "title"], true), spent: num(["used", "actual"], true), limit: num(["budget", "planned", "cap"], true) },
  (rows, { title, unit, id }) => {
    const [spent, limit] = [tidy(rows.reduce((n, r) => n + r.spent!, 0)), tidy(rows.reduce((n, r) => n + r.limit!, 0))];
    const left = tidy(limit - spent);
    const says = (n: number) => `${formatNumber(Math.abs(n), unit)} ${n < 0 ? "over" : "left"}`;
    return (
      <>
        <Head id={id} name={title ?? "Budget"} />
        <p className="prg-budget-left">
          <strong className="prg-o-big">{says(left)}</strong>
          <bdi className="prg-o-quiet">
            {formatNumber(spent, unit)} of {formatNumber(limit, unit)} spent
          </bdi>
        </p>
        <Bar share={limit > 0 ? spent / limit : spent > 0 ? 1 : 0} />
        <ul className="prg-budget-rows">
          {rows.map((r, i) => {
            const over = r.spent! > r.limit!;
            return (
              <li key={i}>
                <span>{r.name}</span>
                <span className="prg-budget-says" data-over={over || undefined}>
                  <bdi>{says(tidy(r.limit! - r.spent!))}</bdi>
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
  { name: text(["company", "symbol", "ticker"], true), price: num(["last", "value", "rate"], true), symbol: text(["ticker", "code"]), previous: num(["previousClose", "open"]), low: num(["dayLow"]), high: num(["dayHigh"]), history: list(["prices", "series"]), asOf: text(["updated", "time", "at"]) },
  (r, { unit, id }) => {
    const change = r.previous === undefined ? undefined : tidy(r.price! - r.previous);
    const history = (r.history ?? []).map((h) => (isNumber(h) ? h : read(h, { value: num(["price", "close"]) }).value)).filter(isNumber);
    const way = change === undefined || change === 0 ? "flat" : change > 0 ? "up" : "down";
    return (
      <>
        <Head id={id} name={r.name} over={r.symbol === r.name ? undefined : r.symbol} under={r.asOf ? `At ${moment(r.asOf).text}` : undefined} />
        <p className="prg-quote-now">
          <strong className="prg-o-big">
            <Money value={r.price!} unit={unit} />
          </strong>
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
