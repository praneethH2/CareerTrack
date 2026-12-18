const express = require("express");
const { registerUser, loginUser } = require("../controllers/authController");
const createAuthRateLimit = require("../middleware/authRateLimit");

const createAuthRouter = () => {
    const router = express.Router();
    const authRateLimit = createAuthRateLimit();

    router.post("/register", authRateLimit, registerUser);
    router.post("/login", authRateLimit, loginUser);

    return router;
};

module.exports = createAuthRouter;
