// Run with Playwright installed and the site served at TENZY_URL.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const page = await browser.newPage();
    const saved = { phone: "123", email: "a@example.org", address: "Home",
      company: "Example", title: "Writer", bm: "2", bd: "3", by: "1990" };
    await page.addInitScript(details => {
      localStorage.setItem("tenzy.mydetails", JSON.stringify(details));
      navigator.share = async ({ text }) => { window.shared = text; };
    }, saved);
    for (const fields of [[], ["phone"], ["work"], ["birthday", "email", "address"]]) {
      const ask = Buffer.from(JSON.stringify({ f: fields })).toString("base64url");
      await page.goto("about:blank");
      await page.goto(new URL("/d.html#a=" + ask, process.env.TENZY_URL).href);
      await page.fill("#name", "Sam");
      await page.evaluate(details => {
        for (const [key, value] of Object.entries(details)) {
          const input = document.getElementById(key);
          if (input.closest("[data-f]").hidden) {
            if (input.value || !input.disabled) throw Error("Hidden autofill: " + key);
            input.value = key === "email" ? "invalid" : value;
          }
        }
      }, saved);
      await page.click("#send");
      const messages = await page.evaluate(() => [window.shared, ...["mail", "sms", "wa"].map(id =>
        decodeURIComponent(document.getElementById(id).href))]);
      for (const message of messages) {
        const reply = JSON.parse(Buffer.from(message.split("#r=")[1], "base64url"));
        const expected = { v: 1, id: "", k: "personal", name: "Sam" };
        for (const field of fields) {
          if (field === "work") Object.assign(expected, { company: saved.company, title: saved.title });
          else expected[field] = field === "birthday" ? "1990-02-03" : saved[field];
        }
        assert.deepEqual(reply, expected);
      }
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("tenzy.mydetails"))), { ...saved, name: "Sam" });
    }
  } finally {
    await browser.close();
  }
})();
