const router = require("express").Router();
const api = require("../services/api-token");

router.use(api.authenticate);
router.get("/reports", async (req, res) => res.json(await api.list(req.access, req.query)));
router.get("/reports/:id", async (req, res) => res.json(await api.get(req.access, req.params.id)));
router.post("/reports/:id/proposals", async (req, res) => {
  res.json(await api.propose(req.access, req.params.id, req.body));
});
router.use((error, req, res, next) => {
  if (error instanceof api.ReportError) return res.status(error.status).json({ message: error.message });
  api.failure(error, req, res, next);
});
module.exports = router;
