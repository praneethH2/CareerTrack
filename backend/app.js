const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const createAuthRouter = require("./routes/authRoutes");
const jobRoutes = require("./routes/jobRoutes");

const createApp = () => {
    const app = express();

    app.use(helmet());
    app.use(cors({
        origin: process.env.CLIENT_URL || "http://localhost:5173"
    }));
    app.use(express.json({ limit: "16kb" }));

    app.get("/", (req, res) => {
        res.json({
            message: "Welcome to CareerTrack API",
            status: "Success"
        });
    });

    app.use("/api/auth", createAuthRouter());
    app.use("/api/jobs", jobRoutes);

    app.use((error, req, res, next) => {
        if (error.type === "entity.parse.failed") {
            return res.status(400).json({ message: "Malformed JSON request body" });
        }

        if (error.type === "entity.too.large") {
            return res.status(413).json({ message: "Request body too large" });
        }

        console.error("Request failed:", error.name || "Error");
        return res.status(500).json({ message: "Internal server error" });
    });

    return app;
};

module.exports = createApp;
