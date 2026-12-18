const mongoose = require("mongoose");
const Job = require("../models/Job");

const STATUSES = ["Applied", "Interview", "Offer", "Rejected"];
const WRITABLE_FIELDS = new Set([
    "companyName",
    "jobTitle",
    "location",
    "jobType",
    "applicationDate",
    "interviewDate",
    "jobUrl",
    "notes",
    "status"
]);
const SORT_FIELDS = new Set([
    "applicationDate",
    "interviewDate",
    "companyName",
    "jobTitle",
    "createdAt"
]);
const QUERY_FIELDS = new Set([
    "search",
    "status",
    "jobType",
    "location",
    "applicationDateFrom",
    "applicationDateTo",
    "page",
    "limit",
    "sortBy",
    "sortOrder"
]);
const STRING_FIELDS = {
    companyName: { max: 150, required: true },
    jobTitle: { max: 150, required: true },
    location: { max: 150 },
    jobType: { max: 80 },
    notes: { max: 5000 }
};

const isObjectId = (value) => (
    typeof value === "string" && /^[a-f\d]{24}$/i.test(value)
);

const getOwnerId = (req, res) => {
    if (!isObjectId(req.userId)) {
        res.status(401).json({ message: "Authentication required" });
        return null;
    }

    return new mongoose.Types.ObjectId(req.userId);
};

const parseDate = (value) => {
    if (typeof value !== "string") {
        return null;
    }

    const datePart = value.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
        return null;
    }

    const calendarDate = new Date(`${datePart}T00:00:00.000Z`);
    if (
        Number.isNaN(calendarDate.getTime()) ||
        calendarDate.toISOString().slice(0, 10) !== datePart
    ) {
        return null;
    }

    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (dateOnly) {
        return calendarDate;
    }

    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
        return null;
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
};

const parseDateFilter = (value, endOfDate = false) => {
    const date = parseDate(value);
    if (date && endOfDate && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        date.setUTCHours(23, 59, 59, 999);
    }
    return date;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const validatePayload = (body, partial) => {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return { error: "Request body must be an object" };
    }

    const keys = Object.keys(body);
    if (keys.some((key) => !WRITABLE_FIELDS.has(key))) {
        return { error: "Request contains unsupported fields" };
    }
    if (partial && keys.length === 0) {
        return { error: "At least one field is required" };
    }
    if (!partial && (!("companyName" in body) || !("jobTitle" in body))) {
        return { error: "Company name and job title are required" };
    }

    const payload = {};
    for (const [field, rules] of Object.entries(STRING_FIELDS)) {
        if (!(field in body)) {
            continue;
        }

        const value = body[field];
        if (value === null && !rules.required) {
            payload[field] = null;
            continue;
        }
        if (typeof value !== "string") {
            return { error: `${field} must be a string` };
        }

        const trimmed = value.trim();
        if ((rules.required && !trimmed) || trimmed.length > rules.max) {
            return { error: `${field} is invalid` };
        }
        payload[field] = trimmed;
    }

    for (const field of ["applicationDate", "interviewDate"]) {
        if (!(field in body)) {
            continue;
        }
        if (body[field] === null && field === "interviewDate") {
            payload[field] = null;
            continue;
        }
        const date = parseDate(body[field]);
        if (!date) {
            return { error: `${field} must be a valid ISO date` };
        }
        payload[field] = date;
    }

    if ("jobUrl" in body) {
        if (body.jobUrl === null || body.jobUrl === "") {
            payload.jobUrl = null;
        } else if (typeof body.jobUrl !== "string" || body.jobUrl.length > 2048) {
            return { error: "jobUrl must be an HTTP or HTTPS URL" };
        } else {
            try {
                const url = new URL(body.jobUrl.trim());
                if (!["http:", "https:"].includes(url.protocol)) {
                    return { error: "jobUrl must be an HTTP or HTTPS URL" };
                }
                payload.jobUrl = url.toString();
            } catch (error) {
                return { error: "jobUrl must be an HTTP or HTTPS URL" };
            }
        }
    }

    if ("status" in body) {
        if (typeof body.status !== "string" || !STATUSES.includes(body.status.trim())) {
            return { error: "status is invalid" };
        }
        payload.status = body.status.trim();
    }

    return { payload };
};

const parsePositiveInteger = (value, fallback, max) => {
    if (value === undefined) {
        return fallback;
    }
    if (typeof value !== "string" || !/^\d+$/.test(value)) {
        return null;
    }

    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
        return null;
    }
    return parsed;
};

const validateListQuery = (query) => {
    if (Object.keys(query).some((key) => !QUERY_FIELDS.has(key))) {
        return { error: "Query contains unsupported fields" };
    }

    const page = parsePositiveInteger(query.page, 1, 100000);
    const limit = parsePositiveInteger(query.limit, 20, 100);
    if (!page || !limit) {
        return { error: "Page or limit is invalid" };
    }

    if (query.status !== undefined && !STATUSES.includes(query.status)) {
        return { error: "status is invalid" };
    }
    if (query.jobType !== undefined && (
        typeof query.jobType !== "string" || query.jobType.trim().length > 80
    )) {
        return { error: "jobType is invalid" };
    }
    if (query.location !== undefined && (
        typeof query.location !== "string" || query.location.trim().length > 150
    )) {
        return { error: "location is invalid" };
    }
    if (query.search !== undefined && (
        typeof query.search !== "string" || query.search.trim().length > 100
    )) {
        return { error: "search is invalid" };
    }
    if (query.sortBy !== undefined && !SORT_FIELDS.has(query.sortBy)) {
        return { error: "sortBy is invalid" };
    }
    if (query.sortOrder !== undefined && !["asc", "desc"].includes(query.sortOrder)) {
        return { error: "sortOrder is invalid" };
    }

    const applicationDateFrom = query.applicationDateFrom === undefined
        ? null
        : parseDateFilter(query.applicationDateFrom);
    const applicationDateTo = query.applicationDateTo === undefined
        ? null
        : parseDateFilter(query.applicationDateTo, true);
    if (
        (query.applicationDateFrom !== undefined && !applicationDateFrom) ||
        (query.applicationDateTo !== undefined && !applicationDateTo) ||
        (applicationDateFrom && applicationDateTo && applicationDateFrom > applicationDateTo)
    ) {
        return { error: "Application date range is invalid" };
    }

    return {
        page,
        limit,
        sortBy: query.sortBy || "applicationDate",
        sortOrder: query.sortOrder || "desc",
        applicationDateFrom,
        applicationDateTo
    };
};

const serializeJob = (job) => ({
    id: String(job._id),
    companyName: job.companyName,
    jobTitle: job.jobTitle,
    location: job.location ?? null,
    jobType: job.jobType ?? null,
    applicationDate: job.applicationDate,
    interviewDate: job.interviewDate ?? null,
    jobUrl: job.jobUrl ?? null,
    notes: job.notes ?? null,
    status: job.status,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt
});

const handleError = (res, error, operation) => {
    if (error.name === "ValidationError" || error.name === "CastError") {
        return res.status(400).json({ message: "Invalid job application data" });
    }

    console.error(`Job ${operation} failed:`, error.name || "Error");
    return res.status(500).json({ message: "Unable to process job application request" });
};

const createJob = async (req, res) => {
    const ownerId = getOwnerId(req, res);
    if (!ownerId) {
        return;
    }

    const { error, payload } = validatePayload(req.body, false);
    if (error) {
        return res.status(400).json({ message: error });
    }

    try {
        const job = await Job.create({ ...payload, user: ownerId });
        return res.status(201).json({ job: serializeJob(job) });
    } catch (createError) {
        return handleError(res, createError, "create");
    }
};

const listJobs = async (req, res) => {
    const ownerId = getOwnerId(req, res);
    if (!ownerId) {
        return;
    }

    const parsed = validateListQuery(req.query);
    if (parsed.error) {
        return res.status(400).json({ message: parsed.error });
    }

    const filter = { user: ownerId };
    if (req.query.status !== undefined) {
        filter.status = req.query.status;
    }
    if (req.query.jobType !== undefined) {
        filter.jobType = req.query.jobType.trim();
    }
    if (req.query.location !== undefined) {
        filter.location = new RegExp(escapeRegex(req.query.location.trim()), "i");
    }
    if (req.query.search !== undefined && req.query.search.trim()) {
        const expression = new RegExp(escapeRegex(req.query.search.trim()), "i");
        filter.$or = [
            { companyName: expression },
            { jobTitle: expression },
            { location: expression }
        ];
    }
    if (parsed.applicationDateFrom || parsed.applicationDateTo) {
        filter.applicationDate = {};
        if (parsed.applicationDateFrom) {
            filter.applicationDate.$gte = parsed.applicationDateFrom;
        }
        if (parsed.applicationDateTo) {
            filter.applicationDate.$lte = parsed.applicationDateTo;
        }
    }

    const direction = parsed.sortOrder === "asc" ? 1 : -1;
    try {
        const [jobs, total] = await Promise.all([
            Job.find(filter)
                .sort({ [parsed.sortBy]: direction })
                .skip((parsed.page - 1) * parsed.limit)
                .limit(parsed.limit)
                .lean(),
            Job.countDocuments(filter)
        ]);

        return res.status(200).json({
            jobs: jobs.map(serializeJob),
            pagination: {
                page: parsed.page,
                limit: parsed.limit,
                total,
                totalPages: Math.ceil(total / parsed.limit)
            }
        });
    } catch (error) {
        return handleError(res, error, "list");
    }
};

const getJob = async (req, res) => {
    const ownerId = getOwnerId(req, res);
    if (!ownerId) {
        return;
    }
    if (!isObjectId(req.params.id)) {
        return res.status(400).json({ message: "Job ID is invalid" });
    }

    try {
        const job = await Job.findOne({
            _id: new mongoose.Types.ObjectId(req.params.id),
            user: ownerId
        }).lean();
        if (!job) {
            return res.status(404).json({ message: "Job application not found" });
        }
        return res.status(200).json({ job: serializeJob(job) });
    } catch (error) {
        return handleError(res, error, "read");
    }
};

const updateJob = async (req, res) => {
    const ownerId = getOwnerId(req, res);
    if (!ownerId) {
        return;
    }
    if (!isObjectId(req.params.id)) {
        return res.status(400).json({ message: "Job ID is invalid" });
    }

    const { error, payload } = validatePayload(req.body, true);
    if (error) {
        return res.status(400).json({ message: error });
    }

    try {
        const job = await Job.findOneAndUpdate(
            {
                _id: new mongoose.Types.ObjectId(req.params.id),
                user: ownerId
            },
            { $set: payload },
            { new: true, runValidators: true }
        ).lean();
        if (!job) {
            return res.status(404).json({ message: "Job application not found" });
        }
        return res.status(200).json({ job: serializeJob(job) });
    } catch (updateError) {
        return handleError(res, updateError, "update");
    }
};

const deleteJob = async (req, res) => {
    const ownerId = getOwnerId(req, res);
    if (!ownerId) {
        return;
    }
    if (!isObjectId(req.params.id)) {
        return res.status(400).json({ message: "Job ID is invalid" });
    }

    try {
        const job = await Job.findOneAndDelete({
            _id: new mongoose.Types.ObjectId(req.params.id),
            user: ownerId
        });
        if (!job) {
            return res.status(404).json({ message: "Job application not found" });
        }
        return res.status(204).end();
    } catch (error) {
        return handleError(res, error, "delete");
    }
};

const getDashboardStats = async (req, res) => {
    const ownerId = getOwnerId(req, res);
    if (!ownerId) {
        return;
    }

    try {
        const [total, counts] = await Promise.all([
            Job.countDocuments({ user: ownerId }),
            Job.aggregate([
                { $match: { user: ownerId } },
                { $group: { _id: "$status", count: { $sum: 1 } } }
            ])
        ]);
        const byStatus = Object.fromEntries(STATUSES.map((status) => [status, 0]));
        for (const count of counts) {
            if (STATUSES.includes(count._id)) {
                byStatus[count._id] = count.count;
            }
        }

        return res.status(200).json({
            total,
            byStatus
        });
    } catch (error) {
        return handleError(res, error, "dashboard statistics");
    }
};

module.exports = {
    createJob,
    listJobs,
    getJob,
    updateJob,
    deleteJob,
    getDashboardStats
};
