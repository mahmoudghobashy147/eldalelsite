const PAGE_SIZE = 500;
const MULTICAST_LIMIT = 500;
const AUDIENCES = new Set(["all", "elite", "company", "vip", "premium", "basic", "starter"]);

async function sendBroadcastPush({ db, messaging, notification }) {
  const { target, recipientId } = notification;
  if (recipientId !== null || !AUDIENCES.has(target)) return null;

  const members = db.collection("members")
    .select("plan", "type", "fcmTokens")
    .orderBy("__name__")
    .limit(PAGE_SIZE);
  const seenTokens = new Set();
  const counts = { accepted: 0, failed: 0 };
  let batch = [];
  let cursor;
  const title = typeof notification.title === "string" ? notification.title.trim() : "";
  const body = notification.body || notification.text || "";
  const message = {
    notification: {
      title: title && title !== "إشعار من الإدارة" ? title : "الدليل الشامل",
      body: typeof body === "string" ? body.trim() : "",
    },
    data: { url: "/" },
    android: { notification: { channelId: "default_channel", color: "#174632" } },
  };

  async function flush() {
    if (!batch.length) return;
    const tokens = batch;
    batch = [];
    try {
      const result = await messaging.sendEachForMulticast({ ...message, tokens });
      counts.accepted += result.successCount;
      counts.failed += result.failureCount;
    } catch (error) {
      counts.failed += tokens.length;
      console.error("Broadcast push batch failed:", error.code || error.name);
    }
  }

  do {
    const page = await (cursor ? members.startAfter(cursor) : members).get();
    for (const document of page.docs) {
      const member = document.data();
      if (target !== "all" && (member.plan || member.type || "starter") !== target) continue;
      if (!Array.isArray(member.fcmTokens)) continue;
      for (const token of member.fcmTokens) {
        if (typeof token !== "string" || !token.trim() || seenTokens.has(token)) continue;
        seenTokens.add(token);
        batch.push(token);
        if (batch.length === MULTICAST_LIMIT) await flush();
      }
    }
    cursor = page.size === PAGE_SIZE ? page.docs.at(-1) : null;
  } while (cursor);

  await flush();
  return counts;
}

module.exports = { sendBroadcastPush };
