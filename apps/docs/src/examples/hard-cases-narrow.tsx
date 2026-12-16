import HardCases from "./hard-cases.js";

export default function Narrow() {
  return (
    <div style={{ maxWidth: 300, marginInline: "auto" }}>
      <HardCases caption="Accounts, in a narrow column" limit="Credit limit, in a narrow column" />
    </div>
  );
}
