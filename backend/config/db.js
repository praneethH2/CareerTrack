
const mongoose = require("mongoose");

const connectDB = async (uri = process.env.MONGO_URI) => {
    try {
        await mongoose.connect(uri);

        console.log("MongoDB connected successfully");
    } catch (error) {
        throw new Error("MongoDB connection failed");
    }
};

module.exports = connectDB;
