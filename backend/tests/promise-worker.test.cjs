const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const Feedback = require("../models/Feedback");
const Project = require("../models/Project");
const User = require("../models/User");
const { runPromises } = require("../services/promise-worker");

let mongo, project, owner;
const now = new Date("2027-01-01T12:00:00Z");
const dueAt = new Date("2027-01-03");
const create = (date = dueAt, state = "planned") => Feedback.create({
  projectId: project._id, formAnswers: { text: "secret" },
  outcome: { state, dueAt: date, decidedAt: now, note: "secret", ownerId: new mongoose.Types.ObjectId() },
});

test.before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  owner = await User.create({ email: "owner@example.invalid", firebaseUid: "owner" });
});
test.beforeEach(async () => {
  Object.assign(process.env, { EMAIL_TRANSPORT: "resend", RESEND_API_KEY: "fake",
    FROM_EMAIL: "sender@example.invalid", FRONTEND_URL: "https://example.invalid/" });
  project = await Project.create({ name: "Example", userId: owner._id, fields: [{ type: "text", label: "Message" }] });
});
test.afterEach(async () => { await Feedback.deleteMany({}); });
test.after(async () => { await mongoose.disconnect(); await mongo?.stop(); });

test("one owner reminder per date and stage across workers, with no feedback content", async () => {
  const row = await create();
  await create();
  await create(dueAt, "fixed");
  await create(new Date("2027-02-01"));
  const mail = [], send = async message => mail.push(message);
  process.env.RESEND_API_KEY = "";
  await runPromises(now, send);
  assert.equal(mail.length, 0);
  process.env.RESEND_API_KEY = "fake";
  await Promise.all([runPromises(now, send), runPromises(now, send)]);
  await runPromises(new Date("2027-01-03T23:59:59Z"), send);
  assert.equal(mail.length, 1);
  assert.equal(mail[0].recipient, owner.email);
  assert.equal(mail[0].text, `Example · 2 planned answers due soon\n\nhttps://example.invalid/dashboard/answers?project=${project._id}&filter=overdue`);
  assert.doesNotMatch(JSON.stringify(mail), /secret/);
  const later = new Date("2027-01-04");
  await runPromises(later, send);
  await runPromises(later, send);
  assert.equal(mail.length, 2);
  assert.match(mail[1].subject, /2 planned answers overdue/);
  await Feedback.updateOne({ _id: row._id }, { $set: { "outcome.dueAt": new Date("2027-01-05") } });
  await runPromises(later, send);
  assert.equal(mail.length, 3);
  assert.match(mail[2].subject, /1 planned answer due soon/);
});

test("only a definitive rejection allows a retry", async () => {
  await create();
  let attempts = 0;
  const send = async () => { throw Object.assign(new Error("Failure"), { deliveryRejected: ++attempts === 1 }); };
  for (let i = 0; i < 3; i++) await runPromises(now, send);
  assert.equal(attempts, 2);
});
