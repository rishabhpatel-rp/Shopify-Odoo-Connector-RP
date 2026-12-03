export interface WebhookSubscription {
    topic: string;
    callbackUrl: string;
    apiVersion?: string;
}
export interface RegisteredWebhook extends WebhookSubscription {
    id: string;
}
export type WebhookChange = {
    action: "create";
    subscription: WebhookSubscription;
} | {
    action: "update";
    id: string;
    subscription: WebhookSubscription;
} | {
    action: "delete";
    id: string;
};
export declare const COMPLIANCE_TOPICS: readonly ["customers/data_request", "customers/redact", "shop/redact"];
/** Slash-form topics as used in shopify.app.toml / WebhookSubscriptionTopic. */
export declare const APP_TOPICS: readonly ["app/uninstalled", "app/scopes_update", "app/subscriptions/update", "shop/update"];
export declare class WebhookManager {
    private apiVersion;
    private canonical;
    constructor(apiVersion?: string);
    setCanonical(topic: string, callbackUrl: string, apiVersion?: string): void;
    canonicalList(): WebhookSubscription[];
    diff(current: RegisteredWebhook[]): WebhookChange[];
    sync(deps: {
        listCurrent: () => Promise<RegisteredWebhook[]>;
        create: (s: WebhookSubscription) => Promise<void>;
        update: (id: string, s: WebhookSubscription) => Promise<void>;
        remove: (id: string) => Promise<void>;
        log?: (change: WebhookChange) => void;
    }): Promise<WebhookChange[]>;
}
//# sourceMappingURL=webhook-manager.d.ts.map