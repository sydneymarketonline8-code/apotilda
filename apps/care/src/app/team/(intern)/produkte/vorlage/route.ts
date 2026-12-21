import { productCsvTemplate } from "@pharmacy/core/product-csv";
import { requireStaff } from "@/server/auth";

/** Example file for the bulk upload, with the documented columns (D33). */
export async function GET() {
  await requireStaff("products.edit");
  return new Response(productCsvTemplate(), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="produkte-vorlage.csv"',
      "cache-control": "no-store",
    },
  });
}
