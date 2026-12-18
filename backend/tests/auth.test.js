const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { after, before, beforeEach, test } = require("node:test");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const request = require("supertest");
const User = require("../models/User");
const createApp = require("../app");
const app = createApp();
const authMiddleware = require("../middleware/authMiddleware");
const connectDB = require("../config/db");
const validateEnvironment = require("../config/validateEnvironment");
const { startServer } = require("../server");

const testSecret = "test-only-jwt-secret-with-at-least-32-bytes";
const users = new Map();
const originalFindOne = User.findOne;
const originalCreate = User.create;
const originalCompare = bcrypt.compare;
const originalJwtSecret = process.env.JWT_SECRET;

const makeUserQuery = (email) => ({
    select() {
        return this;
    },
    then(resolve, reject) {
        return Promise.resolve(users.get(email) || null).then(resolve, reject);
    }
});

before(() => {
    process.env.JWT_SECRET = testSecret;
    User.findOne = ({ email }) => makeUserQuery(email);
    User.create = async (input) => {
        if (users.has(input.email)) {
            const error = new Error("Duplicate key");
            error.code = 11000;
            throw error;
        }

        const user = {
            ...input,
            _id: "507f1f77bcf86cd799439011"
        };
        users.set(input.email, user);
        return user;
    };
});

beforeEach(() => {
    users.clear();
});

after(() => {
    User.findOne = originalFindOne;
    User.create = originalCreate;
    bcrypt.compare = originalCompare;

    if (originalJwtSecret === undefined) {
        delete process.env.JWT_SECRET;
    } else {
        process.env.JWT_SECRET = originalJwtSecret;
    }
});

test("registration creates a bcrypt-backed user and HS256 token", async () => {
    const response = await request(app)
        .post("/api/auth/register")
        .send({ name: "Test User", email: "test@example.com", password: "passphrase123" });

    assert.equal(response.status, 201);
    assert.equal(response.body.user.email, "test@example.com");
    assert.equal(typeof response.body.token, "string");
    assert.equal(users.get("test@example.com").password.startsWith("$2"), true);
    assert.equal(jwt.decode(response.body.token, { complete: true }).header.alg, "HS256");
    assert.equal("password" in response.body.user, false);
});

test("login accepts correct credentials and rejects incorrect credentials", async () => {
    users.set("login@example.com", {
        _id: "507f1f77bcf86cd799439012",
        name: "Login User",
        email: "login@example.com",
        password: await bcrypt.hash("correct-password", 4)
    });

    const success = await request(app)
        .post("/api/auth/login")
        .send({ email: "login@example.com", password: "correct-password" });
    const failure = await request(app)
        .post("/api/auth/login")
        .send({ email: "login@example.com", password: "wrong-password" });

    assert.equal(success.status, 200);
    assert.equal(success.body.user.email, "login@example.com");
    assert.equal(failure.status, 401);
    assert.equal(failure.body.message, "Invalid email or password");
});

test("registration rejects duplicate email and invalid input", async () => {
    users.set("existing@example.com", { email: "existing@example.com" });

    const duplicate = await request(app)
        .post("/api/auth/register")
        .send({ name: "Existing", email: "existing@example.com", password: "passphrase123" });
    const invalid = await request(app)
        .post("/api/auth/register")
        .send({ name: "", email: "not-an-email", password: "short" });
    const invalidShape = await request(app)
        .post("/api/auth/register")
        .set("Content-Type", "application/json")
        .send("null");

    assert.equal(duplicate.status, 409);
    assert.equal(invalid.status, 400);
    assert.equal(invalidShape.status, 400);
});

test("login rejects invalid input and unknown credentials", async () => {
    const invalid = await request(app)
        .post("/api/auth/login")
        .send({ email: "bad-email", password: "passphrase123" });
    let compareCalls = 0;
    bcrypt.compare = async (...args) => {
        compareCalls += 1;
        return originalCompare(...args);
    };

    let unknownUser;
    try {
        unknownUser = await request(app)
            .post("/api/auth/login")
            .send({ email: "missing@example.com", password: "passphrase123" });
    } finally {
        bcrypt.compare = originalCompare;
    }

    assert.equal(invalid.status, 400);
    assert.equal(unknownUser.status, 401);
    assert.equal(compareCalls, 1);
});

test("auth middleware accepts HS256 and rejects missing, invalid, expired, and other-algorithm tokens", () => {
    const invoke = (authorization) => {
        const req = { get: () => authorization };
        const result = { status: 200, body: undefined };
        const res = {
            status(code) {
                result.status = code;
                return this;
            },
            json(body) {
                result.body = body;
                return this;
            }
        };
        let nextCalled = false;
        authMiddleware(req, res, () => {
            nextCalled = true;
        });
        return { req, result, nextCalled };
    };

    const valid = jwt.sign({ id: "user-1" }, testSecret, {
        algorithm: "HS256",
        expiresIn: "1h"
    });
    const expired = jwt.sign({ id: "user-1" }, testSecret, {
        algorithm: "HS256",
        expiresIn: -1
    });
    const otherAlgorithm = jwt.sign({ id: "user-1" }, testSecret, {
        algorithm: "HS384",
        expiresIn: "1h"
    });

    const accepted = invoke(`Bearer ${valid}`);
    assert.equal(accepted.nextCalled, true);
    assert.equal(accepted.req.userId, "user-1");

    for (const header of [
        undefined,
        "Bearer invalid.token.value",
        `Bearer ${expired}`,
        `Bearer ${otherAlgorithm}`
    ]) {
        const rejected = invoke(header);
        assert.equal(rejected.nextCalled, false);
        assert.equal(rejected.result.status, 401);
    }
});

test("app safely rejects malformed and oversized JSON and includes Helmet headers", async () => {
    const malformed = await request(app)
        .post("/api/auth/login")
        .set("Content-Type", "application/json")
        .send('{"email":');
    const oversized = await request(app)
        .post("/api/auth/login")
        .set("Content-Type", "application/json")
        .send(JSON.stringify({ value: "x".repeat(17 * 1024) }));
    const root = await request(app).get("/");

    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.message, "Malformed JSON request body");
    assert.equal(oversized.status, 413);
    assert.equal(oversized.body.message, "Request body too large");
    assert.equal(root.headers["x-powered-by"], undefined);
});

test("environment validation requires the Mongo URI and a 32-byte JWT secret", () => {
    assert.throws(
        () => validateEnvironment({ MONGO_URI: "", JWT_SECRET: testSecret }),
        /MONGO_URI is required/
    );
    assert.throws(
        () => validateEnvironment({ MONGO_URI: "mongodb://test", JWT_SECRET: "short" }),
        /JWT_SECRET must be set/
    );
    assert.doesNotThrow(() => validateEnvironment({
        MONGO_URI: "mongodb://test",
        JWT_SECRET: testSecret
    }));
});

test("environment validation accepts Render ports and rejects invalid ports", () => {
    assert.doesNotThrow(() => validateEnvironment({
        MONGO_URI: "mongodb://test",
        JWT_SECRET: testSecret,
        PORT: "10000"
    }));

    for (const PORT of ["", "0", "65536", "5000/tcp", " 5000"]) {
        assert.throws(
            () => validateEnvironment({
                MONGO_URI: "mongodb://test",
                JWT_SECRET: testSecret,
                PORT
            }),
            /PORT must be an integer/
        );
    }
});

test("startup logs only the failed stage and listens on the Render interface", async () => {
    const logs = [];
    const startupError = new Error("mongodb://username:secret@private-host");
    const fakeServer = new EventEmitter();
    const originalPort = process.env.PORT;
    let listenArguments;

    const originalConsoleError = console.error;
    console.error = (message) => logs.push(message);
    process.env.PORT = "10000";
    try {
        await assert.rejects(startServer({
            validate: () => {},
            connect: async () => {},
            serverApp: {
                listen(...args) {
                    listenArguments = args;
                    process.nextTick(() => fakeServer.emit("error", startupError));
                    return fakeServer;
                }
            }
        }), startupError);

        await assert.rejects(startServer({
            validate: () => { throw startupError; },
            connect: async () => {},
            serverApp: { listen() { throw new Error("should not listen"); } }
        }), startupError);

        await assert.rejects(startServer({
            validate: () => {},
            connect: async () => { throw startupError; },
            serverApp: { listen() { throw new Error("should not listen"); } }
        }), startupError);
    } finally {
        console.error = originalConsoleError;
        if (originalPort === undefined) {
            delete process.env.PORT;
        } else {
            process.env.PORT = originalPort;
        }
    }

    assert.deepEqual(listenArguments.slice(0, 2), [10000, "0.0.0.0"]);
    assert.deepEqual(logs, [
        "CareerTrack startup failed during HTTP listener.",
        "CareerTrack startup failed during environment validation.",
        "CareerTrack startup failed during MongoDB connection."
    ]);
    assert.equal(logs.join(" ").includes("secret"), false);
});

test("MongoDB connection failures are sanitized and propagated", async () => {
    const originalConnect = mongoose.connect;
    const sensitiveMessage = "mongodb://username:secret@private-host";
    mongoose.connect = async () => {
        throw new Error(sensitiveMessage);
    };

    try {
        await assert.rejects(connectDB("mongodb://test-only"), (error) => {
            assert.equal(error.message, "MongoDB connection failed");
            assert.equal(error.message.includes("secret"), false);
            return true;
        });
    } finally {
        mongoose.connect = originalConnect;
    }
});

test("authentication rate limiter returns 429 after the configured threshold", async () => {
    const isolatedApp = createApp();
    const statuses = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
        const response = await request(isolatedApp)
            .post("/api/auth/login")
            .send({ email: "not-an-email", password: "passphrase123" });
        statuses.push(response.status);
    }

    assert.deepEqual(statuses.slice(0, 10), Array(10).fill(400));
    assert.equal(statuses[10], 429);
});
