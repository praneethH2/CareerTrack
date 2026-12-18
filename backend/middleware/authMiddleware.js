const jwt = require("jsonwebtoken");

const authMiddleware = (req, res, next) => {
    const authorization = req.get("Authorization");
    const match = authorization && authorization.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
        return res.status(401).json({ message: "Authentication required" });
    }

    try {
        const payload = jwt.verify(
            match[1],
            process.env.JWT_SECRET,
            { algorithms: ["HS256"] }
        );

        if (!payload || typeof payload.id !== "string") {
            return res.status(401).json({ message: "Invalid or expired token" });
        }

        req.userId = payload.id;
        return next();
    } catch (error) {
        return res.status(401).json({ message: "Invalid or expired token" });
    }
};

module.exports = authMiddleware;
