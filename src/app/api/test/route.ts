import { NextResponse } from "next/server";

// P2.5: This diagnostic endpoint has been retired.
// Previously exposed listVehicles() unauthenticated and leaked e.stack.
export async function GET() {
  return NextResponse.json(
    { error: "This diagnostic endpoint has been retired." },
    { status: 410 }
  );
}
