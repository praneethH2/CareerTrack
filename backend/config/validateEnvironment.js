const validateEnvironment = (env = process.env) => {
    if (typeof env.MONGO_URI !== "string" || !env.MONGO_URI.trim()) {
        throw new Error("MONGO_URI is required");
    }

    if (
        typeof env.JWT_SECRET !== "string" ||
        Buffer.byteLength(env.JWT_SECRET, "utf8") < 32
    ) {
        throw new Error("JWT_SECRET must be set to at least 32 bytes");
    }
};

module.exports = validateEnvironment;
