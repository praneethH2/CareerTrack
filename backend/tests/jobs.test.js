const assert = require("node:assert/strict");
const { after, before, beforeEach, test } = require("node:test");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const request = require("supertest");
const Job = require("../models/Job");
const createApp = require("../app");

const app = createApp();
const TEST_SECRET = "isolated-job-test-secret-at-least-32-bytes";
const OWNER_A = "507f1f77bcf86cd799439011";
const OWNER_B = "507f1f77bcf86cd799439012";
const jobs = new Map();
const originalJwtSecret = process.env.JWT_SECRET;
const originalMethods = {
    create: Job.create,
    find: Job.find,
    findOne: Job.findOne,
    findOneAndUpdate: Job.findOneAndUpdate,
    findOneAndDelete: Job.findOneAndDelete,
    countDocuments: Job.countDocuments,
    aggregate: Job.aggregate
};

const clone = (job) => (job ? { ...job } : null);

const matches = (job, filter) => {
    for (const [field, expected] of Object.entries(filter)) {
        if (field === "$or") {
            if (!expected.some((clause) => matches(job, clause))) {
                return false;
            }
            continue;
        }

        const actual = job[field];
        if (field === "applicationDate" && expected && typeof expected === "object") {
            if (expected.$gte && actual < expected.$gte) {
                return false;
            }
            if (expected.$lte && actual > expected.$lte) {
                return false;
            }
        } else if (expected instanceof RegExp) {
            if (!expected.test(actual || "")) {
                return false;
            }
        } else if (String(actual) !== String(expected)) {
            return false;
        }
    }

    return true;
};

const findOne = (filter) => clone([...jobs.values()].find((job) => matches(job, filter)));

const tokenFor = (userId) => jwt.sign(
    { id: userId },
    TEST_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
);

const authenticated = (userId = OWNER_A) => ({
    Authorization: `Bearer ${tokenFor(userId)}`
});

const seedJob = async (userId, values) => {
    const job = new Job({ user: userId, ...values });
    await job.validate();
    const record = job.toObject();
    jobs.set(String(record._id), record);
    return record;
};

before(() => {
    process.env.JWT_SECRET = TEST_SECRET;

    Job.create = async (input) => {
        const job = new Job(input);
        await job.validate();
        const record = job.toObject();
        jobs.set(String(record._id), record);
        return clone(record);
    };

    Job.find = (filter) => {
        let sortSpec = {};
        let offset = 0;
        let maxResults = Number.MAX_SAFE_INTEGER;
        const query = {
            sort(value) {
                sortSpec = value;
                return this;
            },
            skip(value) {
                offset = value;
                return this;
            },
            limit(value) {
                maxResults = value;
                return this;
            },
            lean() {
                const [field, direction] = Object.entries(sortSpec)[0] || [];
                const results = [...jobs.values()].filter((job) => matches(job, filter));
                if (field) {
                    results.sort((left, right) => {
                        const a = left[field];
                        const b = right[field];
                        if (a == null || b == null) {
                            return a == null ? (b == null ? 0 : -direction) : direction;
                        }
                        return (a < b ? -1 : a > b ? 1 : 0) * direction;
                    });
                }
                return Promise.resolve(results.slice(offset, offset + maxResults).map(clone));
            }
        };
        return query;
    };

    Job.findOne = (filter) => ({
        lean: async () => findOne(filter)
    });

    Job.findOneAndUpdate = (filter, update) => ({
        lean: async () => {
            const job = [...jobs.values()].find((entry) => matches(entry, filter));
            if (!job) {
                return null;
            }
            Object.assign(job, update.$set);
            return clone(job);
        }
    });

    Job.findOneAndDelete = async (filter) => {
        const job = [...jobs.values()].find((entry) => matches(entry, filter));
        if (!job) {
            return null;
        }
        jobs.delete(String(job._id));
        return clone(job);
    };

    Job.countDocuments = async (filter) => (
        [...jobs.values()].filter((job) => matches(job, filter)).length
    );

    Job.aggregate = async (pipeline) => {
        const filter = pipeline[0].$match;
        const ownedJobs = [...jobs.values()].filter((job) => matches(job, filter));
        const counts = new Map();
        for (const job of ownedJobs) {
            counts.set(job.status, (counts.get(job.status) || 0) + 1);
        }
        return [...counts].map(([_id, count]) => ({ _id, count }));
    };
});

beforeEach(() => {
    jobs.clear();
});

after(() => {
    Object.assign(Job, originalMethods);
    if (originalJwtSecret === undefined) {
        delete process.env.JWT_SECRET;
    } else {
        process.env.JWT_SECRET = originalJwtSecret;
    }
});

test("job endpoints require a valid Bearer token", async () => {
    const list = await request(app).get("/api/jobs");
    const stats = await request(app).get("/api/jobs/stats");
    const create = await request(app)
        .post("/api/jobs")
        .send({ companyName: "Example", jobTitle: "Engineer" });

    assert.equal(list.status, 401);
    assert.equal(stats.status, 401);
    assert.equal(create.status, 401);
});

test("creates a job with default status/date and excludes owner from response", async () => {
    const response = await request(app)
        .post("/api/jobs")
        .set(authenticated())
        .send({ companyName: "Northwind", jobTitle: "Engineer" });

    assert.equal(response.status, 201);
    assert.equal(response.body.job.companyName, "Northwind");
    assert.equal(response.body.job.jobTitle, "Engineer");
    assert.equal(response.body.job.status, "Applied");
    assert.equal(Number.isNaN(Date.parse(response.body.job.applicationDate)), false);
    assert.equal("user" in response.body.job, false);
});

test("rejects malformed IDs, invalid fields, URLs, dates, and mass assignment", async () => {
    const invalidUrl = await request(app)
        .post("/api/jobs")
        .set(authenticated())
        .send({
            companyName: "Northwind",
            jobTitle: "Engineer",
            jobUrl: "javascript:alert(1)"
        });
    const invalidDate = await request(app)
        .post("/api/jobs")
        .set(authenticated())
        .send({
            companyName: "Northwind",
            jobTitle: "Engineer",
            applicationDate: "2025-02-31T10:00:00Z"
        });
    const invalidStatus = await request(app)
        .post("/api/jobs")
        .set(authenticated())
        .send({
            companyName: "Northwind",
            jobTitle: "Engineer",
            status: "Hired"
        });
    const massAssignment = await request(app)
        .post("/api/jobs")
        .set(authenticated())
        .send({
            companyName: "Northwind",
            jobTitle: "Engineer",
            user: OWNER_B
        });
    const badId = await request(app)
        .get("/api/jobs/not-an-object-id")
        .set(authenticated());

    assert.equal(invalidUrl.status, 400);
    assert.equal(invalidDate.status, 400);
    assert.equal(invalidStatus.status, 400);
    assert.equal(massAssignment.status, 400);
    assert.equal(badId.status, 400);
});

test("CRUD operations are restricted to the owning user", async () => {
    const owned = await seedJob(OWNER_A, {
        companyName: "Northwind",
        jobTitle: "Engineer",
        applicationDate: "2025-01-15",
        status: "Applied"
    });
    const id = String(owned._id);

    const ownerRead = await request(app)
        .get(`/api/jobs/${id}`)
        .set(authenticated(OWNER_A));
    const otherRead = await request(app)
        .get(`/api/jobs/${id}`)
        .set(authenticated(OWNER_B));
    const otherUpdate = await request(app)
        .patch(`/api/jobs/${id}`)
        .set(authenticated(OWNER_B))
        .send({ status: "Offer" });
    const otherDelete = await request(app)
        .delete(`/api/jobs/${id}`)
        .set(authenticated(OWNER_B));
    const otherList = await request(app)
        .get("/api/jobs")
        .set(authenticated(OWNER_B));
    const otherStats = await request(app)
        .get("/api/jobs/stats")
        .set(authenticated(OWNER_B));
    const ownerUpdate = await request(app)
        .patch(`/api/jobs/${id}`)
        .set(authenticated(OWNER_A))
        .send({ status: "Interview" });
    const ownerDelete = await request(app)
        .delete(`/api/jobs/${id}`)
        .set(authenticated(OWNER_A));

    assert.equal(ownerRead.status, 200);
    assert.equal(otherRead.status, 404);
    assert.equal(otherUpdate.status, 404);
    assert.equal(otherDelete.status, 404);
    assert.deepEqual(otherList.body.jobs, []);
    assert.equal(otherList.body.pagination.total, 0);
    assert.equal(otherStats.body.total, 0);
    assert.equal(ownerUpdate.status, 200);
    assert.equal(ownerUpdate.body.job.status, "Interview");
    assert.equal(ownerDelete.status, 204);
    assert.equal(jobs.has(id), false);
});

test("search, filters, date ranges, sorting, and pagination are user-scoped", async () => {
    const first = await seedJob(OWNER_A, {
        companyName: "Northwind",
        jobTitle: "Engineer I",
        location: "Remote",
        jobType: "Full-time",
        applicationDate: "2025-01-10",
        status: "Applied"
    });
    const second = await seedJob(OWNER_A, {
        companyName: "Contoso",
        jobTitle: "Engineer II",
        location: "Remote",
        jobType: "Contract",
        applicationDate: "2025-02-10",
        status: "Interview"
    });
    await seedJob(OWNER_A, {
        companyName: "Fabrikam",
        jobTitle: "Designer",
        location: "Onsite",
        jobType: "Full-time",
        applicationDate: "2025-03-10",
        status: "Rejected"
    });
    await seedJob(OWNER_B, {
        companyName: "Other User",
        jobTitle: "Engineer",
        location: "Remote",
        applicationDate: "2025-01-12",
        status: "Offer"
    });

    const pageOne = await request(app)
        .get("/api/jobs")
        .query({
            search: "Engineer",
            location: "remote",
            applicationDateFrom: "2025-01-01",
            applicationDateTo: "2025-02-28",
            sortBy: "applicationDate",
            sortOrder: "asc",
            page: "1",
            limit: "1"
        })
        .set(authenticated(OWNER_A));
    const pageTwo = await request(app)
        .get("/api/jobs")
        .query({
            search: "Engineer",
            location: "remote",
            applicationDateFrom: "2025-01-01",
            applicationDateTo: "2025-02-28",
            sortBy: "applicationDate",
            sortOrder: "asc",
            page: "2",
            limit: "1"
        })
        .set(authenticated(OWNER_A));
    const filtered = await request(app)
        .get("/api/jobs")
        .query({ status: "Interview", jobType: "Contract" })
        .set(authenticated(OWNER_A));
    const escapedSearch = await request(app)
        .get("/api/jobs")
        .query({ search: ".*" })
        .set(authenticated(OWNER_A));
    const invalidSort = await request(app)
        .get("/api/jobs")
        .query({ sortBy: "user" })
        .set(authenticated(OWNER_A));
    const invalidLimit = await request(app)
        .get("/api/jobs")
        .query({ limit: "1000" })
        .set(authenticated(OWNER_A));

    assert.equal(pageOne.status, 200);
    assert.equal(pageOne.body.pagination.total, 2);
    assert.equal(pageOne.body.pagination.totalPages, 2);
    assert.equal(pageOne.body.jobs[0].id, String(first._id));
    assert.equal(pageTwo.body.jobs[0].id, String(second._id));
    assert.equal(filtered.body.pagination.total, 1);
    assert.equal(filtered.body.jobs[0].id, String(second._id));
    assert.equal(escapedSearch.body.jobs.length, 0);
    assert.equal(invalidSort.status, 400);
    assert.equal(invalidLimit.status, 400);
});

test("dashboard counts include only the authenticated user's applications", async () => {
    await seedJob(OWNER_A, { companyName: "A", jobTitle: "One", status: "Applied" });
    await seedJob(OWNER_A, { companyName: "B", jobTitle: "Two", status: "Applied" });
    await seedJob(OWNER_A, { companyName: "C", jobTitle: "Three", status: "Offer" });
    await seedJob(OWNER_B, { companyName: "D", jobTitle: "Four", status: "Rejected" });

    const response = await request(app)
        .get("/api/jobs/stats")
        .set(authenticated(OWNER_A));

    assert.equal(response.status, 200);
    assert.equal(response.body.total, 3);
    assert.deepEqual(response.body.byStatus, {
        Applied: 2,
        Interview: 0,
        Offer: 1,
        Rejected: 0
    });
});

test("unexpected database errors return a generic response", async () => {
    const originalFindOne = Job.findOne;
    Job.findOne = () => ({
        lean: async () => {
            throw new Error("sensitive database detail");
        }
    });
    const originalConsoleError = console.error;
    console.error = () => {};

    try {
        const response = await request(app)
            .get(`/api/jobs/${new mongoose.Types.ObjectId()}`)
            .set(authenticated());

        assert.equal(response.status, 500);
        assert.equal(response.body.message, "Unable to process job application request");
        assert.equal(JSON.stringify(response.body).includes("sensitive"), false);
    } finally {
        Job.findOne = originalFindOne;
        console.error = originalConsoleError;
    }
});
