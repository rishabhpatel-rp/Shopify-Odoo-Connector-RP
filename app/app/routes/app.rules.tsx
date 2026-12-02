import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

/** R10 + R12: /app/rules — config-over-code sync rules (SyncSetting + mappings). */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const settings = await prisma.syncSetting.findMany({ where: { shopId: session.shop }, orderBy: { entity: "asc" } });
  return { settings };
};

export default function Rules() {
  const { settings } = useLoaderData<typeof loader>();
  return (
    <s-page heading="Rules">
      <s-section heading="Sync rules">
        {settings.length === 0 ? <s-paragraph>No rules set; defaults apply. See Settings.</s-paragraph> : null}
        {settings.map((s) => (
          <s-paragraph key={s.id}>{s.entity} · {s.enabled ? "on" : "off"} · {s.direction} · {s.schedule}</s-paragraph>
        ))}
      </s-section>
    </s-page>
  );
}
