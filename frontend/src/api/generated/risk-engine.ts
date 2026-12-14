// Generated from contracts/openapi-risk-engine-v1.yaml by `npm run generate:api`. Do not edit by hand.

export interface paths {
    "/api/v1/risk-assessments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Search assessments (paged) */
        get: operations["listRiskAssessments"];
        put?: never;
        /**
         * Assess the risk of a transaction
         * @description Browser access requires analyst/admin. Gateway creation and LLM detail reads need
         *     service authentication; Q12 is deferred until RISK-111. They must not use user
         *     tokens, bypass JWT validation or expose anonymous access to compensate.
         *     Runs Java rules and the ML scorer, combines the scores and returns a decision.
         *     **Idempotent on `transactionId`:** re-sending the same payload returns the original
         *     assessment (200). Same `transactionId` with a different payload returns 409.
         *     If the ML scorer is unavailable, the decision is made on rules only and `degraded = true`.
         */
        post: operations["createRiskAssessment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/risk-assessments/{assessmentId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get one assessment */
        get: operations["getRiskAssessment"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/risk-assessments/{assessmentId}/review": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Record an analyst decision on a REVIEW case
         * @description Only allowed when `status = PENDING_REVIEW`. Moves status to `REVIEWED`.
         */
        post: operations["reviewRiskAssessment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/risk-assessments/{assessmentId}/audit-events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Audit trail of one assessment (oldest first) */
        get: operations["listAuditEvents"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/stats/summary": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** KPI summary for the dashboard */
        get: operations["getStatsSummary"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/blocklist": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List blocklist entries (Should-have) */
        get: operations["listBlocklistEntries"];
        put?: never;
        /** Add a customer or merchant to the blocklist (Should-have) */
        post: operations["createBlocklistEntry"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/blocklist/{entryId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Remove a blocklist entry (Should-have) */
        delete: operations["deleteBlocklistEntry"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/actuator/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Health check */
        get: operations["getHealth"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** @enum {string} */
        RiskDecision: "APPROVE" | "REVIEW" | "DECLINE";
        /**
         * @description - `AUTO_DECIDED` — engine decided APPROVE or DECLINE
         *     - `PENDING_REVIEW` — engine decided REVIEW; waiting for an analyst
         *     - `REVIEWED` — analyst recorded a final decision
         * @enum {string}
         */
        AssessmentStatus: "AUTO_DECIDED" | "PENDING_REVIEW" | "REVIEWED";
        RiskAssessmentRequest: {
            /** @example tx-001 */
            transactionId: string;
            /** @example cust-001 */
            customerId: string;
            /** @example merch-001 */
            merchantId: string;
            /**
             * @description Major units. Max 12 integer digits, 2 decimals.
             * @example 49.99
             */
            amount: number;
            /** @example EUR */
            currency: string;
            /** @example IE */
            countryCode: string;
            /**
             * Format: date-time
             * @description Must not be in the future.
             */
            transactionTime: string;
        };
        RuleHit: {
            /** @example AMOUNT_ABOVE_THRESHOLD */
            code: string;
            /** @example Amount 7,500.00 EUR is above the 5,000.00 threshold */
            description: string;
            /** @example 40 */
            scoreImpact: number;
            /** @description If true, decision is DECLINE regardless of score. */
            hardDecline: boolean;
        };
        MlFactor: {
            /** @example amountToAvgRatio */
            feature: string;
            /** @example Amount is 12.4x the customer 30-day average */
            description: string;
            /**
             * @description Positive = increases risk, negative = decreases risk.
             * @example 0.42
             */
            contribution: number;
        };
        Review: {
            /** @enum {string} */
            decision: "APPROVE" | "DECLINE";
            reviewer: string;
            note?: string | null;
            /** Format: date-time */
            reviewedAt: string;
        };
        RiskAssessment: {
            /** Format: uuid */
            assessmentId: string;
            transactionId: string;
            customerId: string;
            merchantId: string;
            amount: number;
            currency: string;
            countryCode: string;
            /** Format: date-time */
            transactionTime: string;
            decision: components["schemas"]["RiskDecision"];
            /** @description Equals `decision` when AUTO_DECIDED, the analyst's decision when REVIEWED, null while PENDING_REVIEW. */
            finalDecision?: ("APPROVE" | "DECLINE") | null;
            status: components["schemas"]["AssessmentStatus"];
            /** @description Final combined score. */
            riskScore: number;
            ruleScore: number;
            /** @description Null when degraded. */
            mlScore?: number | null;
            /** @example hgb-1.0.0 */
            modelVersion?: string | null;
            /** @description True when the ML scorer was unavailable. */
            degraded: boolean;
            /** @description Reason codes (rule codes plus ML_HIGH_RISK / ML_UNAVAILABLE). Kept for backward compatibility with the Sprint 1 contract. */
            reasons: string[];
            ruleHits: components["schemas"]["RuleHit"][];
            mlFactors: components["schemas"]["MlFactor"][];
            review?: components["schemas"]["Review"] | null;
            /** Format: date-time */
            assessedAt: string;
            /**
             * @description (1.1.0) Latest payment status from the gateway's events; null if not a gateway payment or no event yet.
             * @example CAPTURED
             */
            paymentStatus?: string | null;
            /**
             * @description (1.1.0) True once a FRAUDULENT refund event is received for this payment (ground-truth label).
             * @default false
             */
            fraudConfirmed: boolean;
        };
        ReviewRequest: {
            /** @enum {string} */
            decision: "APPROVE" | "DECLINE";
            reviewer: string;
            note?: string;
        };
        AuditEvent: {
            /** Format: int64 */
            id: number;
            /** @enum {string} */
            eventType: "ASSESSED" | "IDEMPOTENT_REPLAY" | "REVIEWED";
            /** @description 'system' or the reviewer name */
            actor: string;
            details?: {
                [key: string]: unknown;
            };
            /** Format: date-time */
            createdAt: string;
        };
        PageMetadata: {
            /** @description Zero-based page index. */
            number: number;
            size: number;
            /** Format: int64 */
            totalElements: number;
            totalPages: number;
        };
        AssessmentPage: {
            content: components["schemas"]["RiskAssessment"][];
            page: components["schemas"]["PageMetadata"];
        };
        StatsSummary: {
            /** Format: date-time */
            from: string;
            /** Format: date-time */
            to: string;
            /** Format: int64 */
            totalAssessments: number;
            decisions: {
                /** Format: int64 */
                APPROVE: number;
                /** Format: int64 */
                REVIEW: number;
                /** Format: int64 */
                DECLINE: number;
            };
            /** Format: int64 */
            pendingReview: number;
            averageRiskScore: number;
            /** Format: int64 */
            degradedCount: number;
            /** @description 10 buckets — 0-9, 10-19, …, 90-100. */
            scoreHistogram: {
                bucketStart: number;
                /** Format: int64 */
                count: number;
            }[];
        };
        /** @enum {string} */
        BlocklistType: "CUSTOMER" | "MERCHANT";
        BlocklistEntryRequest: {
            type: components["schemas"]["BlocklistType"];
            value: string;
            reason?: string;
            createdBy?: string;
        };
        BlocklistEntry: components["schemas"]["BlocklistEntryRequest"] & {
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            createdAt: string;
        };
        ProblemDetail: {
            /** @default about:blank */
            type: string;
            title?: string;
            status?: number;
            detail?: string;
            instance?: string;
            /** @description Machine-readable error code, e.g. IDEMPOTENCY_CONFLICT, INVALID_STATUS_TRANSITION. */
            code?: string;
        };
        ValidationProblem: components["schemas"]["ProblemDetail"] & {
            errors?: {
                [key: string]: string;
            };
        };
    };
    responses: {
        /** @description Missing or invalid Cognito access token. */
        Unauthorized: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
        /** @description Authenticated caller lacks a required group. */
        Forbidden: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
        /** @description Error. */
        Problem: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
        /** @description Malformed body or field validation failure. */
        ValidationError: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "about:blank",
                 *       "title": "Validation failed",
                 *       "status": 400,
                 *       "detail": "One or more fields are invalid.",
                 *       "errors": {
                 *         "amount": "must be greater than 0"
                 *       }
                 *     }
                 */
                "application/problem+json": components["schemas"]["ValidationProblem"];
            };
        };
        /** @description Resource not found. */
        NotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
        /** @description Idempotency conflict, duplicate blocklist entry, or invalid status transition. */
        Conflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "about:blank",
                 *       "title": "Conflict",
                 *       "status": 409,
                 *       "detail": "Assessment is not pending review.",
                 *       "code": "INVALID_STATUS_TRANSITION"
                 *     }
                 */
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
    };
    parameters: {
        AssessmentId: string;
        /** @description Correlation ID. Generated by the backend if absent and forwarded to the ML scorer. */
        RequestId: string;
    };
    requestBodies: never;
    headers: {
        /** @description Correlation ID echoed back. */
        RequestId: string;
    };
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    listRiskAssessments: {
        parameters: {
            query?: {
                decision?: components["schemas"]["RiskDecision"];
                status?: components["schemas"]["AssessmentStatus"];
                customerId?: string;
                minScore?: number;
                /** @description Inclusive lower bound on assessedAt. */
                from?: string;
                /** @description Exclusive upper bound on assessedAt. */
                to?: string;
                page?: number;
                size?: number;
                /** @description Field and direction. Allowed fields: assessedAt, riskScore, amount. */
                sort?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page of results. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AssessmentPage"];
                };
            };
            400: components["responses"]["Problem"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    createRiskAssessment: {
        parameters: {
            query?: never;
            header?: {
                /** @description Correlation ID. Generated by the backend if absent and forwarded to the ML scorer. */
                "X-Request-Id"?: components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RiskAssessmentRequest"];
            };
        };
        responses: {
            /** @description Assessment completed (or idempotent replay). */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["RequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RiskAssessment"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
            500: components["responses"]["Problem"];
        };
    };
    getRiskAssessment: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                assessmentId: components["parameters"]["AssessmentId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The assessment. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RiskAssessment"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    reviewRiskAssessment: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                assessmentId: components["parameters"]["AssessmentId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReviewRequest"];
            };
        };
        responses: {
            /** @description Updated assessment. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RiskAssessment"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
        };
    };
    listAuditEvents: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                assessmentId: components["parameters"]["AssessmentId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Audit events. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AuditEvent"][];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    getStatsSummary: {
        parameters: {
            query?: {
                /** @description Defaults to 24 hours before `to`. */
                from?: string;
                /** @description Defaults to now. */
                to?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Summary. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StatsSummary"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    listBlocklistEntries: {
        parameters: {
            query?: {
                type?: components["schemas"]["BlocklistType"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description All matching entries. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BlocklistEntry"][];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    createBlocklistEntry: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BlocklistEntryRequest"];
            };
        };
        responses: {
            /** @description Created. */
            201: {
                headers: {
                    Location?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BlocklistEntry"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
        };
    };
    deleteBlocklistEntry: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                entryId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Deleted. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    getHealth: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Service is up. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {string} */
                        status?: "UP" | "DOWN" | "OUT_OF_SERVICE" | "UNKNOWN";
                    };
                };
            };
        };
    };
}
