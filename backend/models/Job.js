const mongoose = require("mongoose");

const jobSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        companyName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150
        },
        jobTitle: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150
        },
        location: {
            type: String,
            trim: true,
            maxlength: 150
        },
        jobType: {
            type: String,
            trim: true,
            maxlength: 80
        },
        applicationDate: {
            type: Date,
            required: true,
            default: Date.now
        },
        interviewDate: {
            type: Date,
            default: null
        },
        jobUrl: {
            type: String,
            trim: true,
            maxlength: 2048,
            validate: {
                validator(value) {
                    if (value == null || value === "") {
                        return true;
                    }

                    try {
                        return ["http:", "https:"].includes(new URL(value).protocol);
                    } catch (error) {
                        return false;
                    }
                },
                message: "Job URL must use HTTP or HTTPS"
            }
        },
        notes: {
            type: String,
            trim: true,
            maxlength: 5000
        },
        status: {
            type: String,
            enum: ["Applied", "Interview", "Offer", "Rejected"],
            default: "Applied",
            required: true
        }
    },
    {
        timestamps: true
    }
);

jobSchema.index({ user: 1, applicationDate: -1 });
jobSchema.index({ user: 1, status: 1, applicationDate: -1 });

module.exports = mongoose.model("Job", jobSchema);
