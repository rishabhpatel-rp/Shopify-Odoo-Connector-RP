import type { ReactNode } from "react";

declare module "*.css";

// Wave F4/App Bridge: `s-app-nav` + nested `s-link` (App Bridge; not in @shopify/polaris-types).
declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "s-app-nav": { children?: ReactNode };
      "s-link": { key?: string | number; href?: string; rel?: string; target?: string; children?: ReactNode };
    }
  }
}
