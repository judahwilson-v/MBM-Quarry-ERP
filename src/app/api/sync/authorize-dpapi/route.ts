import { NextRequest, NextResponse } from "next/server";
import { isEnrollmentComplete, requirePrivilegedActor } from "@/app/actions/auth";
import { verifySetupBootToken } from "@/lib/identity/service";

export const dynamic = "force-dynamic";

/**
 * Localhost verification endpoint used exclusively by Electron main process
 * before storing encrypted MBM_SYNC_* credentials in Windows DPAPI storage.
 * Refuses outside first-run bootstrap (without bootToken) or post-enrollment
 * without an authenticated owner control principal session.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      bootToken?: string | null;
      sessionToken?: string | null;
    };

    const enrolled = await isEnrollmentComplete();
    if (!enrolled) {
      if (!verifySetupBootToken(body.bootToken)) {
        return NextResponse.json(
          { authorized: false, message: "Valid setup bootstrap token required." },
          { status: 403 }
        );
      }
      return NextResponse.json({ authorized: true, mode: "first-run" });
    }

    const actor = await requirePrivilegedActor(body.sessionToken);
    return NextResponse.json({ authorized: true, mode: "owner-session", actorName: actor.name });
  } catch (err: any) {
    return NextResponse.json(
      { authorized: false, message: err?.message || "Authorization denied." },
      { status: 403 }
    );
  }
}
