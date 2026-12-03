import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";

export default function App() {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <link rel="preconnect" href="https://cdn.shopify.com/" />
        <link
          rel="stylesheet"
          href="https://cdn.shopify.com/static/fonts/inter/v4/styles.css"
        />
        <Meta />
        <Links />
        {/* Owner rule: every screen (incl. Dashboard) ≤ 966px. Never use s-page inlineSize="large". */}
        <style>{`
          :root {
            --connector-page-max: 966px;
            --p-page-container-max-inline-size: 966px;
            --pc-page-container-max-inline-size: 966px;
          }
          s-page {
            --pc-page-container-max-inline-size: var(--connector-page-max);
            max-inline-size: var(--connector-page-max);
            margin-inline: auto;
            box-sizing: border-box;
          }
          .connector-page-shell {
            max-width: 966px;
            margin-inline: auto;
            width: 100%;
          }
        `}</style>
      </head>
      <body>
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
