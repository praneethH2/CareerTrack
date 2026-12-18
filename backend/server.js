const dotenv = require("dotenv");
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const validateEnvironment = require("./config/validateEnvironment");

dotenv.config();

const createApp = require("./app");
const app = createApp();
const PORT = process.env.PORT || 5000;

const startServer = async () => {
    validateEnvironment();
    await connectDB();

    const server = app.listen(PORT, () => {
        console.log(`CareerTrack server running on port ${PORT}`);
    });

    const shutdown = () => {
        server.close(async () => {
            try {
                await mongoose.disconnect();
                process.exitCode = 0;
            } catch (error) {
                console.error("MongoDB shutdown failed");
                process.exitCode = 1;
            }
        });
    };

    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);

    return server;
};

if (require.main === module) {
    startServer().catch(() => {
        console.error("CareerTrack startup failed; check configuration and MongoDB availability.");
        process.exitCode = 1;
    });
}

module.exports = { startServer };
