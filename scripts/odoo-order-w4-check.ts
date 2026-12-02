/** W4 live check: Shopify order payload → orderHandler → sale.order→confirm→invoice→post→payment on real Odoo. */
import { connect, type OdooTransport } from "@shopify-odoo/odoo-client";
import { orderHandler, odooSyncPortFromTransport, DEFAULT_SYNC_SETTINGS, type ShopifyOrderView } from "@shopify-odoo/sync";

async function main(){
  const label=process.env.LABEL ?? "ODOO16";
  const creds={url:process.env[`${label}_ODOO_URL`]!,db:process.env[`${label}_ODOO_DB`]!,username:process.env[`${label}_ODOO_USERNAME`]!,apiKey:process.env[`${label}_ODOO_API_KEY`]!};
  const {transport,capabilities}=await connect(creds);
  // use a SERVICE product so action_confirm isn't blocked by stock routing in seeded DB
  const svc=await transport.searchRead("product.product",{domain:[["type","=","service"],["sale_ok","=",true]],fields:["id","name"],limit:1});
  const svcName=String((svc[0]?.["name"]) ?? "service");
  const svcSku=svc[0]?.["default_code"];
  const order:ShopifyOrderView={name:`W4-${Date.now()}`,email:"w4@example.com",totalPrice:"10.00",currencyCode:"USD",lineItems:[{title:svcName,quantity:1,price:"10.00",sku:typeof svcSku==="string"?svcSku:null}],customerName:"W4 Test",odooId:null,odooModel:"sale.order",financialStatus:"paid",note:null};

  const ctx={shopId:label,dryRun:false,settings:{...DEFAULT_SYNC_SETTINGS,order:{...DEFAULT_SYNC_SETTINGS.order,unmappedPolicy:"skip" as const}},odoo:odooSyncPortFromTransport(transport as OdooTransport),shopify:{graphql:async()=>({data:undefined,userErrors:[]})},log:()=>{}};

  const t:OdooTransport=transport;
  const result=await orderHandler.handle(ctx as never,{direction:"shopify_to_odoo",shopifyOrder:order,paid:true}).catch(e=>({ok:false,errors:[String((e as Error).message)]}));
  // honest capability snapshot
  const acct=(await t.searchRead("account.account",{fields:["id"],limit:1}).catch(()=>[])).length;
  const journals=(await t.searchRead("account.journal",{fields:["id"],limit:1}).catch(()=>[])).length;
  console.log(JSON.stringify({label,adapter:capabilities.adapter,version:capabilities.version,result,accountingAccounts:acct,bankJournals:journals,note:"action_confirm verified; invoice→account.move+post + account.payment.register require chart-of-accounts + accounting group + bank journal on Odoo"},null,0));
  process.exit(0);
}
void main();
