const PDF = require("pdfkit");
const ink = "#142d43",
  teal = "#086c62",
  slate = "#526879",
  pale = "#eaf5f1",
  rule = "#cddedc";
const regular = "Helvetica",
  bold = "Helvetica-Bold",
  serif = "Times-Roman";
module.exports = function document(res, row, c) {
  const invoice = row.kind === "invoice",
    b = row.body,
    title = invoice ? "Invoice" : "Prescription";
  const ref = (invoice ? "INV-" : "RX-") + String(row.id).padStart(6, "0");
  const date = new Date(row.created).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const doc = new PDF({
    size: "A4",
    margin: 0,
    bufferPages: true,
    info: { Title: title + " " + ref, Author: c.name },
  });
  res
    .type("pdf")
    .set(
      "Content-Disposition",
      'attachment; filename="' + title + "-" + row.id + '.pdf"',
    );
  doc.pipe(res);
  let y = 0;
  const box = (x, y, w, h, color) => doc.rect(x, y, w, h).fill(color);
  const text = (
    value,
    x,
    y,
    width,
    size = 11,
    font = regular,
    color = ink,
    align = "left",
  ) => {
    doc
      .font(font)
      .fontSize(size)
      .fillColor(color)
      .text(String(value), x, y, { width, align, lineGap: 2 });
    return doc.y;
  };
  const height = (value, width, size = 11, font = regular) =>
    doc.font(font).fontSize(size).heightOfString(value, { width, lineGap: 2 });
  const label = (v, x, y, w) =>
    text(v, x, y, w, 8, bold, invoice ? slate : teal);
  function logo(x, y) {
    if (c.logo)
      try {
        doc.image(Buffer.from(c.logo.split(",")[1], "base64"), x, y, {
          fit: [46, 46],
          align: "center",
          valign: "center",
        });
        return;
      } catch {}
    doc.circle(x + 23, y + 23, 22).fill(invoice ? ink : teal);
    box(x + 19, y + 10, 8, 26, "white");
    box(x + 10, y + 19, 26, 8, "white");
  }
  function next() {
    doc.addPage();
    box(0, 0, 596, 5, invoice ? ink : teal);
    label(
      title.toUpperCase() + "   /   " + ref + "   /   CONTINUED",
      42,
      34,
      345,
    );
    text(date, 395, 34, 158, 10, bold, slate, "right");
    y = text(row.name, 42, 53, 511, 13, bold) + 16;
    box(42, y - 9, 511, 1, rule);
  }
  function space(h) {
    if (y + h > 765) next();
  }
  // Wrap even long unbroken text. Preserve supplied line breaks and never truncate instructions.
  function section(title, value, size = 11, font = regular, indent = 0) {
    if (!value) return;
    const width = 511 - indent;
    function start() {
      label(title, 42 + indent, y, width);
      y += 18;
    }
    space(58);
    start();
    for (let line of value.replace(/\r/g, "").split("\n")) {
      if (!line) {
        y += 8;
        continue;
      }
      while (line) {
        if (y > 735) {
          next();
          start();
        }
        let count = line.length;
        if (height(line, width, size, font) > 758 - y) {
          let lo = 1,
            hi = count;
          while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2);
            if (height(line.slice(0, mid), width, size, font) <= 758 - y)
              lo = mid;
            else hi = mid - 1;
          }
          count = lo;
          const last = line.lastIndexOf(" ", count);
          if (last > 0) count = last;
        }
        y = text(line.slice(0, count), 42 + indent, y, width, size, font) + 5;
        line = line.slice(count).trimStart();
        if (line) {
          next();
          start();
        }
      }
    }
    y += 13;
  }
  function prescription() {
    box(0, 0, 596, 7, teal);
    logo(42, 38);
    const left = text(c.name, 100, 38, 254, 22, "Times-Bold", teal);
    const right = text(c.provider, 365, 40, 188, 12, bold, ink, "right");
    const details = [c.specialty, c.license ? "Reg. " + c.license : ""]
      .filter(Boolean)
      .join("\n");
    y =
      Math.max(
        text(
          [c.address, c.phone].join("   /   "),
          100,
          left + 2,
          254,
          9,
          regular,
          slate,
        ),
        text(details, 365, right + 2, 188, 10, regular, slate, "right"),
        92,
      ) + 16;
    box(42, y, 511, 1.5, teal);
    y += 16;
    text("Prescription", 42, y, 250, 21, serif);
    text(ref + "     /     " + date, 293, y + 5, 260, 10, bold, teal, "right");
    y += 37;
    const h = Math.max(
      60,
      height(row.name, 346, 14, bold) + 38,
      b.age ? height(b.age, 118, 13) + 38 : 0,
    );
    box(42, y, 511, h, pale);
    label("PATIENT", 56, y + 12, 270);
    text(row.name, 56, y + 28, 346, 14, bold);
    if (b.age) {
      label("AGE AT VISIT", 420, y + 12, 118);
      text(b.age, 420, y + 28, 118, 13);
    }
    y += h + 24;
    section("DIAGNOSIS", b.diagnosis);
    section("TREATMENT", b.treatment);
    space(105);
    box(42, y, 511, 1, rule);
    y += 14;
    text("R", 42, y - 3, 40, 36, "Times-BoldItalic", teal);
    text("x", 59, y + 15, 24, 23, "Times-BoldItalic", teal);
    section("MEDICATION & DIRECTIONS", b.prescription, 14, serif, 52);
    section("PATIENT INSTRUCTIONS", b.notes);
    section("NEXT REVIEW", b.review);
    const sign = height(c.provider, 232, 11, bold) + 58;
    space(sign);
    y = Math.max(y, 760 - sign);
    box(321, y + 29, 232, 1, slate);
    text("Prescriber signature", 321, y + 36, 232, 9, regular, slate);
    text(c.provider, 321, y + 50, 232, 11, bold);
  }
  function billing() {
    const money = (n) =>
      (n / 100).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    const paid = b.status === "Paid";
    box(0, 0, 596, 8, ink);
    logo(42, 40);
    const clinicEnd = text(c.name, 100, 42, 268, 17, bold);
    y = text(
      c.address + "\n" + c.phone,
      100,
      clinicEnd + 4,
      268,
      10,
      regular,
      slate,
    );
    text("INVOICE", 372, 38, 181, 29, bold, ink, "right");
    text(ref, 371, 77, 182, 11, bold, slate, "right");
    y = Math.max(y, 100) + 24;
    box(42, y, 511, 1, rule);
    y += 20;
    label("BILL TO", 42, y, 220);
    label("ISSUED", 305, y, 110);
    label("PAYMENT", 456, y, 95);
    text(date, 305, y + 18, 124, 11, bold);
    box(456, y + 13, 97, 23, paid ? pale : "#fff0d6");
    text(
      paid ? "PAID" : "DUE",
      456,
      y + 20,
      97,
      9,
      bold,
      paid ? teal : "#905008",
      "center",
    );
    y = Math.max(y + 40, text(row.name, 42, y + 17, 244, 14, bold)) + 22;
    function heading() {
      box(42, y, 511, 32, ink);
      for (const [v, x, w, align] of [
        ["SERVICE", 54, 208, "left"],
        ["QTY", 274, 43, "right"],
        ["RATE", 321, 102, "right"],
        ["AMOUNT (" + b.currency + ")", 430, 111, "right"],
      ])
        text(v, x, y + 11, w, 8, bold, "white", align);
      y += 32;
    }
    space(100);
    heading();
    b.lines.forEach((l, i) => {
      const h = Math.max(36, height(l.label, 211) + 21);
      if (y + h > 758) {
        next();
        heading();
      }
      if (i % 2 === 0) box(42, y, 511, h, "#f2f6f9");
      text(l.label, 54, y + 12, 211);
      text(l.qty, 274, y + 12, 43, 10, regular, ink, "right");
      text(money(l.price), 321, y + 12, 102, 10, regular, ink, "right");
      text(money(l.qty * l.price), 430, y + 12, 111, 10, bold, ink, "right");
      y += h;
      box(42, y, 511, 0.6, rule);
    });
    space(199);
    y += 23;
    label("PAYMENT REFERENCE", 42, y, 206);
    text(ref, 42, y + 17, 206, 12, bold);
    text(
      paid
        ? "Payment received in full."
        : "Please quote this number when paying the clinic.",
      42,
      y + 42,
      185,
      10,
      regular,
      slate,
    );
    for (const [key, val] of [
      ["Subtotal", b.subtotal],
      ["Discount", -b.discount],
      ["Tax", b.tax],
      ["Invoice total", b.total],
      ["Paid", paid ? b.total : 0],
    ]) {
      text(
        key,
        276,
        y,
        110,
        10,
        key === "Invoice total" ? bold : regular,
        slate,
      );
      text(money(val || 0), 385, y, 156, 11, bold, ink, "right");
      y += 24;
    }
    box(264, y, 289, 47, ink);
    text("Balance due", 276, y + 17, 95, 11, bold, "white");
    text(
      b.currency + " " + money(paid ? 0 : b.total),
      367,
      y + 16,
      174,
      13,
      bold,
      "white",
      "right",
    );
  }
  if (invoice) billing();
  else prescription();
  const pages = doc.bufferedPageRange().count;
  for (let i = 0; i < pages; i++) {
    doc.switchToPage(i);
    box(42, 786, 511, 0.8, rule);
    text(
      (invoice ? "BILLING" : "CONFIDENTIAL") +
        "    /    " +
        ref +
        "    /    rxclic",
      42,
      799,
      390,
      8,
      bold,
      slate,
    );
    text(
      "Page " + (i + 1) + " of " + pages,
      445,
      799,
      108,
      9,
      regular,
      slate,
      "right",
    );
  }
  doc.end();
};
