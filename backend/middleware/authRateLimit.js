const { rateLimit } = require("express-rate-limit");

const createAuthRateLimit = () => rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many authentication attempts. Try again later." }
});

module.exports = createAuthRateLimit;
