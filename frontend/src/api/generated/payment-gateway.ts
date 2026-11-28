// Generated from contracts/openapi-payment-gateway-v1.yaml by `npm run generate:api`. Do not edit by hand.

export interface paths {
    "/api/v1/merchants/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Create or return the caller's merchant
         * @description Idempotent on the verified JWT sub, including concurrent calls. No request body: identity and tenant are derived on the server. Return 201 on creation, 200 on an existing link. Never return an API key, accept a caller-supplied subject, or provision a merchant for a token without the merchant group.
         */
        post: operations["provisionCurrentMerchant"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/payments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List this merchant's payments (paged) */
        get: operations["listMerchantPayments"];
        put?: never;
        /**
         * Create and authorise a payment
         * @description Runs a synchronous risk check against the Risk Engine, then authorises with the (simulated) acquirer.
         *     With `captureMethod = AUTOMATIC` the payment is captured immediately after authorisation.
         *
         *     Possible resulting statuses: `CAPTURED`, `AUTHORIZED`, `PENDING_RISK_REVIEW`, `DECLINED`, `FAILED`.
         *
         *     Replaying the same `Idempotency-Key` with the same body returns the original response with header
         *     `Idempotent-Replayed: true`. Same key with a different body → 409 `IDEMPOTENCY_KEY_REUSED`.
         */
        post: operations["createPayment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/payments/{paymentId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get a payment */
        get: operations["getPayment"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/payments/{paymentId}/capture": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Capture an AUTHORIZED payment (full or partial) */
        post: operations["capturePayment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/payments/{paymentId}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cancel (void) an AUTHORIZED or PENDING_RISK_REVIEW payment */
        post: operations["cancelPayment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/payments/{paymentId}/refunds": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Refund a CAPTURED / PARTIALLY_REFUNDED payment */
        post: operations["createRefund"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/ops/payments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Search all payments across merchants (ops UI) */
        get: operations["opsListPayments"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/ops/payments/{paymentId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Payment detail incl. status history and ledger entries (ops UI) */
        get: operations["opsGetPayment"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/ops/stats/summary": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Payment KPIs for the dashboard */
        get: operations["opsPaymentStats"];
        put?: never;
        post?: never;
        delete?: never;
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
        /**
         * @example {
         *       "merchantId": "merch-demo",
         *       "createdAt": "2026-11-20T10:00:00Z"
         *     }
         */
        CurrentMerchant: {
            merchantId: string;
            /** Format: date-time */
            createdAt: string;
        };
        /** @enum {string} */
        PaymentStatus: "RISK_CHECKING" | "PENDING_RISK_REVIEW" | "AUTHORIZING" | "AUTHORIZED" | "CAPTURED" | "PARTIALLY_REFUNDED" | "REFUNDED" | "CANCELED" | "DECLINED" | "FAILED";
        /** @enum {string} */
        DeclineReason: "RISK_DECLINED" | "RISK_REVIEW_REJECTED" | "RISK_REVIEW_TIMEOUT" | "RISK_UNAVAILABLE" | "INSUFFICIENT_FUNDS" | "CARD_DECLINED" | "EXPIRED_CARD";
        /**
         * @description Test tokens understood by the simulated acquirer:
         *     - `tok_visa_success`, `tok_mastercard_success` — approved
         *     - `tok_insufficient_funds` — declined, INSUFFICIENT_FUNDS
         *     - `tok_card_declined` — declined, CARD_DECLINED
         *     - `tok_expired_card` — declined, EXPIRED_CARD
         *     - `tok_acquirer_timeout` — acquirer times out → FAILED
         * @enum {string}
         */
        PaymentMethodToken: "tok_visa_success" | "tok_mastercard_success" | "tok_insufficient_funds" | "tok_card_declined" | "tok_expired_card" | "tok_acquirer_timeout";
        CreatePaymentRequest: {
            /** @example 49.99 */
            amount: number;
            /** @example EUR */
            currency: string;
            customerId: string;
            /** @example IE */
            countryCode: string;
            paymentMethodToken: components["schemas"]["PaymentMethodToken"];
            /**
             * @default AUTOMATIC
             * @enum {string}
             */
            captureMethod: "AUTOMATIC" | "MANUAL";
            description?: string;
            /** @description Merchant's own order ID. */
            merchantReference?: string;
        };
        /** @description Snapshot of the Risk Engine result for this payment. */
        RiskSummary: {
            /** Format: uuid */
            assessmentId?: string | null;
            /** @enum {string|null} */
            decision?: "APPROVE" | "REVIEW" | "DECLINE" | null;
            riskScore?: number | null;
            /** @description True if the Risk Engine was unreachable and the fallback policy decided. */
            fallbackApplied?: boolean;
        };
        Payment: {
            /** @example pay_01JD3K8X9Q2V7M4N6P8R */
            id: string;
            merchantId: string;
            merchantReference?: string | null;
            amount: number;
            currency: string;
            customerId: string;
            countryCode: string;
            /** @enum {string} */
            paymentMethodBrand?: "VISA" | "MASTERCARD" | "UNKNOWN";
            /** @enum {string} */
            captureMethod: "AUTOMATIC" | "MANUAL";
            status: components["schemas"]["PaymentStatus"];
            declineReason?: components["schemas"]["DeclineReason"] | null;
            amountCaptured: number;
            amountRefunded: number;
            /** @description From the simulated acquirer. */
            authorizationCode?: string | null;
            risk?: components["schemas"]["RiskSummary"];
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        StatusChange: {
            fromStatus?: components["schemas"]["PaymentStatus"] | null;
            status: components["schemas"]["PaymentStatus"];
            reason?: string | null;
            /** @example system */
            actor?: string;
            /** Format: date-time */
            occurredAt: string;
        };
        LedgerEntry: {
            /** Format: uuid */
            entryId: string;
            /**
             * Format: uuid
             * @description All lines of one double-entry journal share this ID.
             */
            journalId?: string;
            /** @enum {string} */
            account: "ACQUIRER_RECEIVABLE" | "MERCHANT_PAYABLE" | "FEE_REVENUE";
            /** @enum {string} */
            direction: "DEBIT" | "CREDIT";
            amount: number;
            currency: string;
            /** @enum {string} */
            entryType: "CAPTURE" | "FEE" | "REFUND" | "FEE_REVERSAL";
            /** Format: date-time */
            createdAt: string;
        };
        PaymentDetail: components["schemas"]["Payment"] & {
            statusHistory: components["schemas"]["StatusChange"][];
            refunds: components["schemas"]["Refund"][];
            /** @description Should-have; empty list if the ledger is not implemented. */
            ledgerEntries: components["schemas"]["LedgerEntry"][];
        };
        CreateRefundRequest: {
            /** @description ≤ amountCaptured − amountRefunded */
            amount: number;
            /** @enum {string} */
            reason: "REQUESTED_BY_CUSTOMER" | "DUPLICATE" | "FRAUDULENT";
            note?: string;
        };
        Refund: {
            /** @example re_01JD3M2A7B9C4D6E8F0G */
            id: string;
            paymentId: string;
            amount: number;
            currency: string;
            /** @enum {string} */
            reason: "REQUESTED_BY_CUSTOMER" | "DUPLICATE" | "FRAUDULENT";
            /** @enum {string} */
            status: "SUCCEEDED" | "FAILED";
            /** Format: date-time */
            createdAt: string;
        };
        PaymentPage: {
            content: components["schemas"]["Payment"][];
            page: {
                number: number;
                size: number;
                /** Format: int64 */
                totalElements: number;
                totalPages: number;
            };
        };
        PaymentStats: {
            /** Format: date-time */
            from: string;
            /** Format: date-time */
            to: string;
            /** Format: int64 */
            totalPayments: number;
            byStatus: {
                [key: string]: number;
            };
            /** @description (AUTHORIZED+CAPTURED+refunded states) / total */
            approvalRate: number;
            /** @description Per currency, e.g. {"EUR": 12345.60} */
            capturedVolume: {
                [key: string]: number;
            };
            refundedVolume: {
                [key: string]: number;
            };
            /** Format: int64 */
            pendingRiskReview: number;
        };
        ProblemDetail: {
            /** @default about:blank */
            type: string;
            title?: string;
            status?: number;
            detail?: string;
            instance?: string;
            /** @description e.g. IDEMPOTENCY_KEY_REUSED, IDEMPOTENCY_REQUEST_IN_PROGRESS, INVALID_PAYMENT_STATE, REFUND_EXCEEDS_CAPTURED, CAPTURE_EXCEEDS_AUTHORIZED, MISSING_IDEMPOTENCY_KEY */
            code?: string;
            errors?: {
                [key: string]: string;
            };
        };
    };
    responses: {
        /** @description Authenticated caller lacks a required group. */
        Forbidden: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
        /** @description Validation failure (or missing Idempotency-Key). */
        ValidationError: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
        /** @description Missing or invalid API key or Cognito access token. */
        Unauthorized: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
        /** @description Not found (or belongs to another merchant). */
        NotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
        /** @description Idempotency key reuse or invalid state transition. */
        Conflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "title": "Conflict",
                 *       "status": 409,
                 *       "detail": "Payment pay_01JD3K8X9Q2V7M4N6P8R is CAPTURED and cannot be canceled.",
                 *       "code": "INVALID_PAYMENT_STATE"
                 *     }
                 */
                "application/problem+json": components["schemas"]["ProblemDetail"];
            };
        };
    };
    parameters: {
        PaymentId: string;
        /** @description Client-generated unique key (UUID recommended). Stored for 24 h per merchant. */
        IdempotencyKey: string;
        RequestId: string;
        Page: number;
        Size: number;
    };
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    provisionCurrentMerchant: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Existing merchant linked to this subject. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CurrentMerchant"];
                };
            };
            /** @description Merchant created and linked atomically. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CurrentMerchant"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    listMerchantPayments: {
        parameters: {
            query?: {
                status?: components["schemas"]["PaymentStatus"];
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaymentPage"];
                };
            };
            401: components["responses"]["Unauthorized"];
        };
    };
    createPayment: {
        parameters: {
            query?: never;
            header: {
                /** @description Client-generated unique key (UUID recommended). Stored for 24 h per merchant. */
                "Idempotency-Key": components["parameters"]["IdempotencyKey"];
                "X-Request-Id"?: components["parameters"]["RequestId"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreatePaymentRequest"];
            };
        };
        responses: {
            /** @description Payment created (check `status` for the outcome — a declined payment is still a created resource). */
            201: {
                headers: {
                    Location?: string;
                    "Idempotent-Replayed"?: boolean;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Payment"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            409: components["responses"]["Conflict"];
        };
    };
    getPayment: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                paymentId: components["parameters"]["PaymentId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The payment. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Payment"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
        };
    };
    capturePayment: {
        parameters: {
            query?: never;
            header: {
                /** @description Client-generated unique key (UUID recommended). Stored for 24 h per merchant. */
                "Idempotency-Key": components["parameters"]["IdempotencyKey"];
            };
            path: {
                paymentId: components["parameters"]["PaymentId"];
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": {
                    /** @description Defaults to the full authorised amount. Must be ≤ authorised amount. */
                    amount?: number;
                };
            };
        };
        responses: {
            /** @description Captured. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Payment"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
        };
    };
    cancelPayment: {
        parameters: {
            query?: never;
            header: {
                /** @description Client-generated unique key (UUID recommended). Stored for 24 h per merchant. */
                "Idempotency-Key": components["parameters"]["IdempotencyKey"];
            };
            path: {
                paymentId: components["parameters"]["PaymentId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Canceled. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Payment"];
                };
            };
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
        };
    };
    createRefund: {
        parameters: {
            query?: never;
            header: {
                /** @description Client-generated unique key (UUID recommended). Stored for 24 h per merchant. */
                "Idempotency-Key": components["parameters"]["IdempotencyKey"];
            };
            path: {
                paymentId: components["parameters"]["PaymentId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateRefundRequest"];
            };
        };
        responses: {
            /** @description Refund created. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Refund"];
                };
            };
            400: components["responses"]["ValidationError"];
            401: components["responses"]["Unauthorized"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
        };
    };
    opsListPayments: {
        parameters: {
            query?: {
                status?: components["schemas"]["PaymentStatus"];
                merchantId?: string;
                customerId?: string;
                from?: string;
                to?: string;
                page?: components["parameters"]["Page"];
                size?: components["parameters"]["Size"];
                sort?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaymentPage"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    opsGetPayment: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                paymentId: components["parameters"]["PaymentId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Payment with history. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaymentDetail"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    opsPaymentStats: {
        parameters: {
            query?: {
                from?: string;
                to?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description KPIs. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaymentStats"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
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
            /** @description Up. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        status?: string;
                    };
                };
            };
        };
    };
}
