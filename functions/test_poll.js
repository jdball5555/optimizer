// The one every-minute job (pollCalendars): it's the only scheduled function,
// it runs both checks, and one failing doesn't stop the other. No network or
// Firebase: Firestore is a stand-in. Run with npm test.
const assert = require("assert");
const admin = require("firebase-admin/firestore");

let asked = [];
let failing = null;
const db = {
  collection: () => ({ doc: () => ({ collection: () => ({}), get: async () => ({ data: () => ({}) }) }) }),
  collectionGroup: (name) => ({
    get: async () => {
      asked.push(name);
      if (name === failing) throw new Error(`${name} is down`);
      return { docs: [] };
    },
  }),
};
Object.defineProperty(admin, "getFirestore", { value: () => db });

process.env.GCLOUD_PROJECT = "test";
process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: "test" });
const fns = require("./index");

(async () => {
  const scheduled = Object.keys(fns).filter((k) => fns[k].__endpoint && fns[k].__endpoint.scheduleTrigger);
  assert.deepStrictEqual(scheduled, ["pollCalendars"]);
  const secrets = fns.pollCalendars.__endpoint.secretEnvironmentVariables.map((s) => s.key);
  assert.deepStrictEqual(secrets, ["GOOGLE_OAUTH_CLIENT_SECRET"]);
  // The pieces it's made of aren't deployed on their own.
  assert.ok(!("checkGoogleCalendars" in fns) && !("googleSecrets" in fns));
  assert.ok(fns.deleteGoogleEvent && fns.refreshCanvasFeeds);

  const both = ["canvasFeeds", "googleAccounts"];
  await fns.pollCalendars.run({});
  assert.deepStrictEqual(asked.sort(), both);
  for (failing of both) {
    asked = [];
    await assert.rejects(fns.pollCalendars.run({}), new RegExp(`${failing} is down`));
    assert.deepStrictEqual(asked.sort(), both);
  }
  console.log("poll ok");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
