const fs = require("fs"),
  path = require("path");
const pdf = require("../src/pdf");
const c = {
  name: "Willow Family Clinic",
  provider: "Dr Mira Shah, MBBS",
  specialty: "Family medicine",
  license: "DEMO-001",
  phone: "+91 00000 00000",
  address: "14 Park Road, Kolkata",
};
const row = { name: "Alex Morgan (sample)", created: "2026-12-30", id: 123 };
function sample(kind, body) {
  const out = fs.createWriteStream(
    path.join(__dirname, "../../docs/examples", kind + ".pdf"),
  );
  out.type = out.set = () => out;
  pdf(out, { ...row, kind, body }, c);
}
sample("record", {
  diagnosis: "Routine follow-up (fictional example)",
  treatment: "Reviewed the visit summary and discussed the follow-up plan.",
  age: "35 years",
  prescription: "Example only — no medication prescribed.",
  notes: "Bring the visit summary to the next appointment.",
  review: "13 January 2027",
});
sample("invoice", {
  lines: [
    { label: "Consultation", qty: 1, price: 75000 },
    { label: "Clinical assessment", qty: 1, price: 35000 },
    { label: "Follow-up session", qty: 2, price: 25000 },
  ],
  subtotal: 160000,
  discount: 10000,
  tax: 7500,
  total: 157500,
  currency: "INR",
  status: "Due",
});
