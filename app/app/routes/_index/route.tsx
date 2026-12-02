import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { redirect, Form, useActionData, useLoaderData } from "react-router";
import { login } from "../../shopify.server";
import { loginErrorMessage } from "./error.server";
import styles from "./styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }
  return { showForm: Boolean(login) };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const errors = loginErrorMessage(await login(request));
  return { errors };
};

export default function LandingPage() {
  const { showForm } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const errors = actionData?.errors;

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>Odoo ↔ Shopify Connector</h1>
        <p className={styles.text}>
          Two-way sync for products, inventory, orders, customers, fulfillment,
          and accounting between your Shopify store and Odoo ERP.
        </p>
        {showForm && (
          <Form className={styles.form} method="post">
            <label className={styles.label}>
              <span>Shop domain</span>
              <input className={styles.input} type="text" name="shop" />
              <span>{errors?.shop ?? "e.g: my-shop-domain.myshopify.com"}</span>
            </label>
            <button className={styles.button} type="submit">
              Log in
            </button>
          </Form>
        )}
        <ul className={styles.list}>
          <li>
            <strong>Products &amp; Inventory.</strong> Sync product catalogs, variants,
            images, and real-time stock levels across all locations.
          </li>
          <li>
            <strong>Orders &amp; Accounting.</strong> Shopify orders become Odoo sale
            orders and invoices; refunds become credit notes; payouts become journal entries.
          </li>
          <li>
            <strong>Customers &amp; Fulfillment.</strong> Two-way customer sync; delivery
            validated in Odoo automatically creates Shopify fulfillment with tracking.
          </li>
        </ul>
      </div>
    </div>
  );
}
