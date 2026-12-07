import { NextResponse } from "next/server";
import { handleRouteError } from "@/lib/api-helpers";
import { getRepository, requireAuthUser } from "@/lib/db";

export async function GET() {
  try {
    const user = await requireAuthUser();
    const repo = getRepository();
    const bundle = await repo.exportUserBundle(user.userId);
    return new NextResponse(JSON.stringify(bundle, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="niva-export-${new Date().toISOString().slice(0, 10)}.json"`,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
