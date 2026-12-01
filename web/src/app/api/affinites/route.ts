import { SIMILARITIES } from "@bpmap/shared/vectors";

export const dynamic = "force-static";
export const revalidate = 86400;

export function GET() {
  return Response.json(SIMILARITIES, {
    headers: {
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
