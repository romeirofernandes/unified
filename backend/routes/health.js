const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

// Uptime checks call this, so it says only whether the API can reach its database.
router.get("/", (req, res) => {
  const ok = mongoose.connection.readyState === 1;
  res.set("Cache-Control", "no-store").status(ok ? 200 : 503).json({ ok });
});

module.exports = router;
