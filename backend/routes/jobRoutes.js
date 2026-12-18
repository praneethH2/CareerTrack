const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const {
    createJob,
    listJobs,
    getJob,
    updateJob,
    deleteJob,
    getDashboardStats
} = require("../controllers/jobController");

const router = express.Router();

router.use(authMiddleware);

router.post("/", createJob);
router.get("/", listJobs);
router.get("/stats", getDashboardStats);
router.get("/:id", getJob);
router.patch("/:id", updateJob);
router.delete("/:id", deleteJob);

module.exports = router;
