const mongoose = require("mongoose");

const connectDB = async (uri = process.env.MONGO_URI) => {
    try {
        await mongoose.connect(uri, {
            serverSelectionTimeoutMS: 10000
        });

        console.log("MongoDB connected successfully");

    } catch (error) {
        console.error("MongoDB error type:", error.name);
        console.error("MongoDB error code:", error.code || "Unavailable");

        throw new Error("MongoDB connection failed");
    }
};

module.exports = connectDB;