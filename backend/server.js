const dotenv = require("dotenv");
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const validateEnvironment = require("./config/validateEnvironment");

dotenv.config();

const createApp = require("./app");
const app = createApp();

const startServer = async ({
    validate = validateEnvironment,
    connect = connectDB,
    serverApp = app,
    port = process.env.PORT === undefined ? 5000 : Number(process.env.PORT)
} = {}) => {
    let stage = "environment validation";

    try {
        validate();
        stage = "MongoDB connection";
        await connect();

        stage = "HTTP listener";
        const server = await new Promise((resolve, reject) => {
            const listeningServer = serverApp.listen(port, "0.0.0.0", () => {
                resolve(listeningServer);
            });
            listeningServer.once("error", reject);
        });

        console.log(`CareerTrack server running on port ${port}`);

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
    } catch (error) {
        console.error(`CareerTrack startup failed during ${stage}.`);
        throw error;
    }
};

if (require.main === module) {
    startServer().catch(() => {
        process.exitCode = 1;
    });
}

module.exports = { startServer };
