"use strict";

const fs = require("node:fs");
const { GoogleAuth } = require("../functions/node_modules/google-auth-library");

async function stageLiveCatalogQuotaRules() {
  const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] });
  const client = await auth.getClient();
  const project = "eldalel-elshamel";
  const base = "https://firebaserules.googleapis.com/v1/";
  const releaseName = `projects/${project}/releases/cloud.firestore`;
  const { data: release } = await client.request({ url: base + releaseName });
  if (!release.rulesetName?.startsWith(`projects/${project}/rulesets/`)) {
    throw Error("Unexpected production Firestore ruleset");
  }
  const { data: ruleset } = await client.request({ url: base + release.rulesetName });
  const files = ruleset.source?.files;
  if (files?.length !== 1 || typeof files[0].content !== "string") {
    throw Error("Expected a single production Firestore rules file");
  }
  const live = files[0].content;
  const start = live.indexOf("match /catalogProducts/{productId}");
  const end = live.indexOf("\n    match /", start + 1);
  if (start < 0 || end <= start || !live.includes("function memberDoc(")) {
    throw Error("Unexpected production catalog rules structure");
  }
  const block = live.slice(start, end);
  const condition = "&& !(get(memberDoc(request.auth.uid)).data.get('plan',\n            get(memberDoc(request.auth.uid)).data.get('type', 'starter')) in ['company', 'elite'])";
  if (block.includes(condition)) {
    fs.writeFileSync("firestore.rules", live);
    console.log("Live catalog create rule already includes the quota gate");
    return;
  }
  const create = /allow create:\s*if isAdmin\(\)\s*\|\|\s*\(signedIn\(\) && catalogEligible\(\)(\s+&& request.resource.data.ownerId == request.auth.uid)/g;
  if ([...block.matchAll(create)].length !== 1) {
    throw Error("Live catalog create rule differs from the reviewed owner authorization path");
  }
  const updated = block.replace(create, (match, ownership) =>
    match.slice(0, -ownership.length) + "\n          " + condition + ownership
  );
  fs.writeFileSync("firestore.rules", live.slice(0, start) + updated + live.slice(end));
  console.log("Staged the quota condition on the live catalog create rule. Other production rules were preserved.");
}

stageLiveCatalogQuotaRules().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
