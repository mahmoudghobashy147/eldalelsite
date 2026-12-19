const assert = require("node:assert/strict");
const { test } = require("node:test");
const { sendBroadcastPush } = require("./broadcast-push.cjs");

function fixture() {
  const docs = Array.from({ length: 502 }, (_, index) => ({
    index,
    data: () => ({
      plan: index === 0 ? "vip" : "basic",
      fcmTokens: ["device-" + index, "shared-device"],
    }),
  }));
  const batches = [];
  let reads = 0;

  function query(after = -1, limit = 500) {
    return {
      select: () => query(after, limit),
      orderBy: () => query(after, limit),
      limit: size => query(after, size),
      startAfter: doc => query(doc.index, limit),
      async get() {
        reads += 1;
        const page = docs.slice(after + 1, after + limit + 1);
        return { docs: page, size: page.length };
      },
    };
  }

  return {
    db: { collection: () => query() },
    messaging: {
      async sendEachForMulticast(message) {
        batches.push(message.tokens);
        return { successCount: message.tokens.length - 1, failureCount: 1 };
      },
    },
    batches,
    reads: () => reads,
  };
}

test("all-user broadcast scans pages and sends once per device in batches of 500", async () => {
  const context = fixture();
  const counts = await sendBroadcastPush({
    ...context,
    notification: { recipientId: null, target: "all" },
  });
  assert.deepEqual(counts, { accepted: 501, failed: 2 });
  assert.deepEqual(context.batches.map(batch => batch.length), [500, 3]);
  assert.equal(new Set(context.batches.flat()).size, 503);
  assert.equal(context.reads(), 2);
});

test("a subscription broadcast includes devices from its selected audience", async () => {
  const context = fixture();
  await sendBroadcastPush({
    ...context,
    notification: { recipientId: null, target: "vip" },
  });
  assert.deepEqual(context.batches, [["device-0", "shared-device"]]);
});

test("personal notifications and unknown broadcast targets never fan out", async () => {
  const context = fixture();
  for (const notification of [
    { recipientId: "member", target: "all" },
    { recipientId: null, target: "unknown" },
    { target: "all" },
  ]) {
    assert.equal(await sendBroadcastPush({ ...context, notification }), null);
  }
  assert.equal(context.reads(), 0);
});
