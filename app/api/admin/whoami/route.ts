// app/api/admin/whoami/route.ts
import { NextResponse } from "next/server";
import { requireAdminRoleFromRequest } from "@/lib/adminGuard";

export async function GET(req: Request) {
  try {
    const { userId, admin } = await requireAdminRoleFromRequest(req);
    return NextResponse.json({ userId, admin }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "권한 확인 실패" }, { status: 401 });
  }
}
