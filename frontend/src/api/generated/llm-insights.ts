// Generated from contracts/openapi-llm-insights-v1.yaml by `npm run generate:api`. Do not edit by hand.

export interface paths {
    "/api/v1/insights/{assessmentId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get the latest valid insight for an assessment
         * @description Returns only a SUCCESS invocation's validated parsed output; 404 if no valid insight exists.
         */
        get: operations["getLatestInsight"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/llm/invocations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Search invocation metadata without raw prompts
         * @description Zero-based pages, ordered by createdAt descending then invocationId ascending.
         *     Filters are combined with AND; from is inclusive and to is exclusive. from >= to is invalid.
         *     Defaults to the last 24 hours ending now. Raw prompt/response content requires the detail endpoint.
         */
        get: operations["listInvocations"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/llm/invocations/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Inspect an invocation, its output and feedback
         * @description Developer/admin only. Includes stored rendered prompt, raw provider response and validation errors.
         *     Never return these fields from the analyst insight endpoint or write them to request logs.
         */
        get: operations["getInvocation"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/llm/stats": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get invocation, latency, token, cost and feedback aggregates
         * @description Defaults to the last 24 hours. Uses terminal invocation rows; budget skips that did not call the
         *     provider are excluded. Q14's storage choice for budget skips remains open.
         *     Counts are zero for an empty interval; ratios/percentiles without observations are null.
         */
        get: operations["getInvocationStats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/llm/invocations/{id}/feedback": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Record an analyst rating and optional comment
         * @description The userId comes from the verified JWT sub, never the request body. Each submission is a feedback
         *     record. Comments must contain no personal/payment data. Feedback cannot alter a risk decision.
         */
        post: operations["recordInsightFeedback"];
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
        InsightOutput: {
            /** @description Two to four sentences for the analyst. */
            summary: string;
            keySignals: string[];
            /**
             * @description Advisory only.
             * @enum {string}
             */
            suggestedAction: "APPROVE" | "DECLINE" | "NEEDS_MORE_INFO";
            /**
             * @description Model self-report, not calibrated probability.
             * @enum {string}
             */
            confidence: "LOW" | "MEDIUM" | "HIGH";
            caveats: string[];
        };
        /**
         * @example {
         *       "assessmentId": "11111111-1111-4111-8111-111111111111",
         *       "invocationId": "22222222-2222-4222-8222-222222222222",
         *       "generatedAt": "2026-11-19T12:00:00Z",
         *       "model": "stub-v1",
         *       "promptName": "case_summary",
         *       "promptVersion": "v1",
         *       "advisory": true,
         *       "summary": "The transaction is much larger than the historical average. An analyst should review the available evidence.",
         *       "keySignals": [
         *         "Amount exceeds the historical average"
         *       ],
         *       "suggestedAction": "NEEDS_MORE_INFO",
         *       "confidence": "MEDIUM",
         *       "caveats": [
         *         "Synthetic portfolio data"
         *       ]
         *     }
         */
        Insight: components["schemas"]["InsightOutput"] & {
            /** Format: uuid */
            assessmentId: string;
            /** Format: uuid */
            invocationId: string;
            /** Format: date-time */
            generatedAt: string;
            model: string;
            promptName: string;
            promptVersion: string;
            /** @constant */
            advisory: true;
        };
        /** @enum {string} */
        InvocationStatus: "SUCCESS" | "INVALID_OUTPUT" | "ERROR";
        InvocationSummary: {
            /** Format: uuid */
            invocationId: string;
            /** Format: uuid */
            assessmentId: string;
            model: string;
            promptName: string;
            promptVersion: string;
            status: components["schemas"]["InvocationStatus"];
            latencyMs: number | null;
            inputTokens: number | null;
            outputTokens: number | null;
            /** @description Estimate only; null when usage is unknown. */
            estCostUsd: number | null;
            /** Format: date-time */
            createdAt: string;
        };
        /**
         * @example {
         *       "content": [],
         *       "page": 0,
         *       "size": 20,
         *       "totalElements": 0,
         *       "totalPages": 0
         *     }
         */
        InvocationPage: {
            content: components["schemas"]["InvocationSummary"][];
            page: number;
            size: number;
            totalElements: number;
            totalPages: number;
        };
        /**
         * @example {
         *       "invocationId": "22222222-2222-4222-8222-222222222222",
         *       "assessmentId": "11111111-1111-4111-8111-111111111111",
         *       "model": "stub-v1",
         *       "promptName": "case_summary",
         *       "promptVersion": "v1",
         *       "status": "ERROR",
         *       "latencyMs": 100,
         *       "inputTokens": null,
         *       "outputTokens": null,
         *       "estCostUsd": null,
         *       "createdAt": "2026-11-19T12:00:00Z",
         *       "renderedPrompt": null,
         *       "rawResponse": null,
         *       "parsedOutput": null,
         *       "validationErrors": [],
         *       "errorMessage": "Provider unavailable",
         *       "feedback": []
         *     }
         */
        InvocationDetail: {
            [key: string]: unknown;
        } & (components["schemas"]["InvocationSummary"] & {
            renderedPrompt: string | null;
            rawResponse: string | null;
            /** @description Validated output for SUCCESS only; null for errors or invalid output. */
            parsedOutput: components["schemas"]["InsightOutput"] | null;
            validationErrors: string[];
            errorMessage: string | null;
            feedback: components["schemas"]["Feedback"][];
        } & (({
            /** @enum {string} */
            status: "SUCCESS";
            parsedOutput: components["schemas"]["InsightOutput"];
        } & {
            [key: string]: unknown;
        }) | ({
            /** @enum {string} */
            status: "INVALID_OUTPUT" | "ERROR";
            parsedOutput: null;
        } & {
            [key: string]: unknown;
        })));
        FeedbackRequest: {
            /** @enum {string} */
            rating: "UP" | "DOWN";
            comment?: string;
        };
        /**
         * @example {
         *       "id": "44444444-4444-4444-8444-444444444444",
         *       "invocationId": "22222222-2222-4222-8222-222222222222",
         *       "userId": "analyst-sub-001",
         *       "rating": "UP",
         *       "comment": "Useful explanation of the amount spike.",
         *       "createdAt": "2026-11-19T12:05:00Z"
         *     }
         */
        Feedback: components["schemas"]["FeedbackRequest"] & {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            invocationId: string;
            /** @description Verified Cognito sub, not a name or email. */
            userId: string;
            /** Format: date-time */
            createdAt: string;
        };
        /**
         * @example {
         *       "from": "2026-11-18T12:00:00Z",
         *       "to": "2026-11-19T12:00:00Z",
         *       "totalCalls": 0,
         *       "statusCounts": {
         *         "SUCCESS": 0,
         *         "INVALID_OUTPUT": 0,
         *         "ERROR": 0
         *       },
         *       "successRate": null,
         *       "invalidOutputRate": null,
         *       "errorRate": null,
         *       "latencyMs": {
         *         "p50": null,
         *         "p95": null
         *       },
         *       "inputTokens": 0,
         *       "outputTokens": 0,
         *       "estCostUsd": 0,
         *       "feedback": {
         *         "up": 0,
         *         "down": 0,
         *         "positiveRatio": null
         *       },
         *       "breakdowns": []
         *     }
         */
        InvocationStats: {
            /** Format: date-time */
            from: string;
            /** Format: date-time */
            to: string;
            totalCalls: number;
            statusCounts: {
                SUCCESS: number;
                INVALID_OUTPUT: number;
                ERROR: number;
            };
            successRate: components["schemas"]["NullableRatio"];
            invalidOutputRate: components["schemas"]["NullableRatio"];
            errorRate: components["schemas"]["NullableRatio"];
            latencyMs: {
                p50: number | null;
                p95: number | null;
            };
            inputTokens: number;
            outputTokens: number;
            /** @description Sum of known estimates; unknown usage is not billed as measured usage. */
            estCostUsd: number;
            feedback: {
                up: number;
                down: number;
                positiveRatio: components["schemas"]["NullableRatio"];
            };
            breakdowns: {
                /** @enum {string} */
                dimension: "DAY" | "MODEL" | "PROMPT";
                /** @description UTC YYYY-MM-DD, model ID, or promptName/promptVersion. */
                key: string;
                calls: number;
                inputTokens: number;
                outputTokens: number;
                estCostUsd: number;
            }[];
        };
        NullableRatio: number | null;
        ProblemDetail: {
            /** @default about:blank */
            type: string;
            title: string;
            status: number;
            detail?: string;
            instance?: string;
            code?: string;
        };
        ValidationProblem: components["schemas"]["ProblemDetail"] & {
            /** @description Field paths mapped to messages; never echo input values. */
            errors?: {
                [key: string]: string;
            };
        };
    };
    responses: {
        /** @description JWT missing, expired or invalid. */
        Unauthorized: {
            headers: {
                "WWW-Authenticate"?: string;
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
        /** @description Valid JWT without an allowed group. */
        Forbidden: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
        /** @description Invocation not found, or assessment has no valid SUCCESS insight. */
        NotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
        /** @description Unexpected service error; never includes raw prompts, responses or credentials. */
        Problem: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
        /** @description Invalid path/query/body or interval (from must be earlier than to); map FastAPI validation failures to public API Problem Details. */
        ValidationError: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ValidationProblem"];
            };
        };
    };
    parameters: {
        /** @description Correlation ID; generated if absent, echoed on responses. */
        RequestId: string;
        AssessmentId: string;
        InvocationId: string;
        /** @description Inclusive UTC lower bound; defaults to 24 hours before to. */
        From: string;
        /** @description Exclusive UTC upper bound; defaults to now. Must be later than from. */
        To: string;
    };
    requestBodies: never;
    headers: {
        /** @description Request correlation ID. */
        RequestId: string;
    };
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    getLatestInsight: {
        parameters: {
            query?: never;
            header?: {
                /** @description Correlation ID; generated if absent, echoed on responses. */
                "X-Request-Id"?: components["parameters"]["RequestId"];
            };
            path: {
                assessmentId: components["parameters"]["AssessmentId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Latest valid advisory insight. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["RequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Insight"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            500: components["responses"]["Problem"];
        };
    };
    listInvocations: {
        parameters: {
            query?: {
                /** @description Inclusive UTC lower bound; defaults to 24 hours before to. */
                from?: components["parameters"]["From"];
                /** @description Exclusive UTC upper bound; defaults to now. Must be later than from. */
                to?: components["parameters"]["To"];
                page?: number;
                size?: number;
                assessmentId?: string;
                status?: components["schemas"]["InvocationStatus"];
                model?: string;
                promptName?: string;
                promptVersion?: string;
            };
            header?: {
                /** @description Correlation ID; generated if absent, echoed on responses. */
                "X-Request-Id"?: components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Metadata page; an empty result has content [] and totalElements 0. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["RequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvocationPage"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            500: components["responses"]["Problem"];
        };
    };
    getInvocation: {
        parameters: {
            query?: never;
            header?: {
                /** @description Correlation ID; generated if absent, echoed on responses. */
                "X-Request-Id"?: components["parameters"]["RequestId"];
            };
            path: {
                id: components["parameters"]["InvocationId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Invocation detail, including failures. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["RequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvocationDetail"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            500: components["responses"]["Problem"];
        };
    };
    getInvocationStats: {
        parameters: {
            query?: {
                /** @description Inclusive UTC lower bound; defaults to 24 hours before to. */
                from?: components["parameters"]["From"];
                /** @description Exclusive UTC upper bound; defaults to now. Must be later than from. */
                to?: components["parameters"]["To"];
            };
            header?: {
                /** @description Correlation ID; generated if absent, echoed on responses. */
                "X-Request-Id"?: components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Aggregates and grouped breakdowns for the requested interval. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["RequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvocationStats"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            500: components["responses"]["Problem"];
        };
    };
    recordInsightFeedback: {
        parameters: {
            query?: never;
            header?: {
                /** @description Correlation ID; generated if absent, echoed on responses. */
                "X-Request-Id"?: components["parameters"]["RequestId"];
            };
            path: {
                id: components["parameters"]["InvocationId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                /**
                 * @example {
                 *       "rating": "UP",
                 *       "comment": "Useful explanation of the amount spike."
                 *     }
                 */
                "application/json": components["schemas"]["FeedbackRequest"];
            };
        };
        responses: {
            /** @description Feedback recorded. */
            201: {
                headers: {
                    "X-Request-Id": components["headers"]["RequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Feedback"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            /** @description The invocation has no valid SUCCESS insight to rate. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetail"];
                };
            };
            500: components["responses"]["Problem"];
        };
    };
}
