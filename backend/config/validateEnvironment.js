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

    if (
        env.PORT !== undefined &&
        (
            typeof env.PORT !== "string" ||
            !/^\d+$/.test(env.PORT) ||
            Number(env.PORT) < 1 ||
            Number(env.PORT) > 65535
        )
    ) {
        throw new Error("PORT must be an integer between 1 and 65535");
    }
};

module.exports = validateEnvironment;
